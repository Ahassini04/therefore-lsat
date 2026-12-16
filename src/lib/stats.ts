import { Bank } from './bank'
import type { TestRecord } from './exam'
import { readLog } from './log'
import { toScaled } from './scoring'
import { Store } from './storage'
import { TYPES, TYPE_CODES, type FamCode, type TagCode, type TypeCode } from './taxonomy'
import { REVIEW_DAYS } from './review'
import { addDays, dayKey, parseDay, pct } from './util'

const DAY = 864e5

export interface Agg {
  n: number
  c: number
  sec: number
  /** results in order, 1 = right */
  r: number[]
}
export interface QuestionStat {
  seen: number
  n: number
  c: number
  last: number
  /** result of the latest answer (null if only ever left blank) */
  ok: boolean | null
  sec: number
  /** ever answered wrong */
  miss: boolean
  /** review step: 0 = not in review, 1 = first comeback, 2 = second */
  step: number
  /** when it's next due back (ms) */
  due: number
}
export interface TypeRow {
  t: TypeCode
  n: number
  c: number
  acc: number | null
  sec: number
  /** estimated questions of this type missed per test */
  lost: number
  /** accuracy of the last 10 minus the earlier ones */
  trend: number | null
}
export interface StatsData {
  q: Record<string, QuestionStat>
  type: Partial<Record<TypeCode, Agg>>
  tag: Partial<Record<TagCode, Agg>>
  diff: Record<number, Agg>
  fam: Partial<Record<FamCode, Agg>>
  day: Record<string, { n: number; c: number }>
  /** LR pace buckets outside sprints: <45s, 45-90s, 90-150s, >150s */
  tb: Agg[]
  lr: Agg
  rc: Agg
  n: number
  c: number
  mistakes: string[]
  first: number
  last: number
  rows: TypeRow[]
  est: { score: number; band: number } | null
  tests: TestRecord[]
  /** review schedule for missed questions */
  rev: { due: string[]; tomorrow: number; week: number; active: number; fixed: number }
}

const agg = (): Agg => ({ n: 0, c: 0, sec: 0, r: [] })
/** accuracy shrunk toward 60% so a type with two answers doesn't swing the numbers */
const smooth = (s?: Agg) => ((s ? s.c : 0) + 0.6 * 3) / ((s ? s.n : 0) + 3)

let cache: { v: number; b: number; s: StatsData } | null = null

export function getStats(): StatsData {
  const v = Store.getVersion()
  if (cache && cache.v === v && cache.b === Bank.qs.length) return cache.s
  const S: StatsData = {
    q: {}, type: {}, tag: {}, diff: {}, fam: {}, day: {},
    tb: [agg(), agg(), agg(), agg()], lr: agg(), rc: agg(),
    n: 0, c: 0, mistakes: [], first: 0, last: 0, rows: [], est: null, tests: [],
    rev: { due: [], tomorrow: 0, week: 0, active: 0, fixed: 0 },
  }
  for (const [id, mode, ch, ok, sec, ts] of readLog()) {
    const Q = Bank.byId[id]
    if (!Q) continue
    S.first ||= ts
    S.last = ts
    const qs = (S.q[id] ??= { seen: 0, n: 0, c: 0, last: 0, ok: null, sec: 0, miss: false, step: 0, due: 0 })
    qs.seen++
    qs.last = ts
    // "Show answer" in practice means you didn't know it: that goes into review too
    if (ch < 0 && mode === 'p') {
      qs.miss = true
      qs.step = 1
      qs.due = ts + REVIEW_DAYS[0] * DAY
    }
    if (ch < 0) continue
    qs.n++
    qs.c += ok
    qs.ok = !!ok
    qs.sec += sec
    // a miss starts (or restarts) the review cycle; a right answer once it's due moves it on
    if (!ok) {
      qs.miss = true
      qs.step = 1
      qs.due = ts + REVIEW_DAYS[0] * DAY
    } else if (qs.step && ts >= qs.due - DAY / 2) {
      qs.step = qs.step < REVIEW_DAYS.length ? qs.step + 1 : 0
      qs.due = qs.step ? ts + REVIEW_DAYS[qs.step - 1] * DAY : 0
    }
    const add = <K extends string | number>(o: Partial<Record<K, Agg>>, k: K) => {
      const s = (o[k] ??= agg())
      s.n++
      s.c += ok
      s.sec += sec
      s.r.push(ok)
    }
    add(S.type, Q.t)
    add(S.fam, TYPES[Q.t].f)
    add(S.diff, Q.d)
    if (Q.g) add(S.tag, Q.g)
    const d = (S.day[dayKey(new Date(ts))] ??= { n: 0, c: 0 })
    d.n++
    d.c += ok
    S.n++
    S.c += ok
    const k = Q.k === 'rc' ? S.rc : S.lr
    k.n++
    k.c += ok
    k.sec += sec
    if (Q.k === 'lr' && mode !== 'd' && mode !== 's') {
      const b = S.tb[sec < 45 ? 0 : sec < 90 ? 1 : sec < 150 ? 2 : 3]
      b.n++
      b.c += ok
    }
  }
  for (const id in S.q) if (S.q[id].ok === false) S.mistakes.push(id)
  const endToday = +parseDay(addDays(dayKey(), 1))
  for (const [id, qs] of Object.entries(S.q)) {
    if (!qs.miss) continue
    if (!qs.step) S.rev.fixed++
    else {
      S.rev.active++
      if (qs.due < endToday) S.rev.due.push(id)
      else if (qs.due < endToday + DAY) S.rev.tomorrow++
      if (qs.due < endToday + 7 * DAY) S.rev.week++
    }
  }
  S.rev.due.sort((a, b) => S.q[a].due - S.q[b].due)
  S.rows = TYPE_CODES.map((t) => {
    const s = S.type[t] ?? agg()
    const recent = s.r.slice(-10)
    const before = s.r.slice(0, -10)
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    return {
      t, n: s.n, c: s.c,
      acc: s.n ? s.c / s.n : null,
      sec: s.n ? s.sec / s.n : 0,
      lost: TYPES[t].w * (1 - smooth(s)),
      trend: before.length >= 5 && recent.length >= 5 ? mean(recent) - mean(before) : null,
    }
  })
  let tw = 0
  let acc = 0
  for (const r of S.rows) {
    tw += TYPES[r.t].w
    acc += TYPES[r.t].w * smooth(S.type[r.t])
  }
  S.est = S.n >= 25 ? { score: toScaled(acc / tw), band: Math.max(2, Math.round(14 / Math.sqrt(S.n / 10))) } : null
  S.tests = Object.keys(Store.docs)
    .filter((n) => n.startsWith('test-'))
    .map((n) => (Store.docs[n] as { r?: TestRecord }).r)
    .filter((r): r is TestRecord => !!r?.secs)
    .sort((a, b) => a.at - b.at)
  cache = { v, b: Bank.qs.length, s: S }
  return S
}

export interface FocusItem extends TypeRow {
  why: string
}

/** The types costing the most points, topped up with untried high-frequency types. */
export function focusTypes(k = 3): FocusItem[] {
  const S = getStats()
  const out: FocusItem[] = S.rows
    .filter((r) => r.n >= 3)
    .sort((a, b) => b.lost - a.lost)
    .slice(0, k)
    .map((r) => ({ ...r, why: `${pct(r.c, r.n)}% right over ${r.n} · about ${r.lost.toFixed(1)} missed per test` }))
  for (const r of S.rows.filter((x) => x.n < 3 && Bank.qs.some((q) => q.t === x.t)).sort((a, b) => TYPES[b.t].w - TYPES[a.t].w)) {
    if (out.length >= k) break
    out.push({ ...r, why: `Not tried yet · about ${Math.round(TYPES[r.t].w)} per test` })
  }
  return out
}

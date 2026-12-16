/**
 * Development only: fills this browser with about five weeks of believable progress (practice,
 * daily sprints and three timed tests) so the Stats and Tests pages have something to show.
 * Accuracy climbs over the weeks, a few question types are clearly weak, and today's sprint is left open.
 */
import { Bank, type Question } from './bank'
import { SPRINT_MS, SPRINT_N, type DailyRecord } from './daily'
import type { TestRecord } from './exam'
import type { LogEntry, Mode } from './log'
import { REVIEW_DAYS, type WhyCode } from './review'
import { toScaled } from './scoring'
import { Store, type Doc } from './storage'
import type { SectionKind, TypeCode } from './taxonomy'
import { addDays, dayKey, monthKey, parseDay, seeded, shuffle } from './util'

const DAYS = 35
/** how much better or worse than average the demo student is on each type */
const SKILL: Partial<Record<TypeCode, number>> = {
  SA: -0.2,
  PF: -0.16,
  PR: -0.1,
  FL: -0.06,
  RI: -0.08,
  EV: -0.08,
  MC: 0.14,
  MBT: 0.1,
  RD: 0.12,
  RL: 0.06,
  WK: 0.04,
}

export function loadDemo(): void {
  const r = seeded('therefore-demo')
  const docs: Record<string, Doc> = {}
  const doc = (n: string) => (docs[n] ??= {})
  let seq = 0
  const back: { id: string; day: number; step: number }[] = []
  const today = dayKey()
  const start = addDays(today, -DAYS)

  /** chance of a right answer on day `i` (0 = five weeks ago) */
  const pRight = (q: Question, i: number) => {
    const base = 0.44 + 0.32 * (i / DAYS)
    return Math.min(0.95, Math.max(0.12, base + (SKILL[q.t] ?? 0) + (3 - q.d) * 0.08))
  }
  const answer = (q: Question, i: number, blankRate = 0, boost = 0) => {
    if (r() < blankRate) return { ch: -1, ok: false }
    if (r() < pRight(q, i) + boost) return { ch: q.a, ok: true }
    const wrong = [0, 1, 2, 3, 4].filter((x) => x !== q.a)
    return { ch: wrong[Math.floor(r() * 4)], ok: false }
  }
  const secsFor = (q: Question, pace = 1) => {
    const base = q.k === 'rc' ? 55 : 70 + q.d * 9
    return Math.round(base * pace * (0.4 + r() * 1.3))
  }
  const log = (id: string, mode: Mode, ch: number, ok: boolean, sec: number, ts: number) => {
    const e: LogEntry = [id, mode, ch, ok ? 1 : 0, sec, ts]
    doc('log-' + monthKey(ts))[ts.toString(36) + (seq++).toString(36)] = e
    // every miss comes back on schedule (see review.ts)
    if (!ok && !back.some((b) => b.id === id))
      back.push({
        id,
        day: Math.floor((ts - +parseDay(start)) / 864e5) + REVIEW_DAYS[0],
        step: 1,
      })
  }
  const at = (k: string, hour: number) => {
    const d = parseDay(k)
    d.setHours(hour, Math.floor(r() * 60), 0, 0)
    return d.getTime()
  }

  const lr = shuffle(Bank.lr, r)
  const passages = shuffle(
    Object.values(Bank.ps).filter((p) => p.qs.length),
    r,
  )
  let li = 0
  let pi = 0
  const nextLR = () => lr[li++ % lr.length]

  // practice misses get a reason tagged about half the time
  const WHYS: [WhyCode, number][] = [
    ['trap', 0.35],
    ['concept', 0.25],
    ['misread', 0.2],
    ['time', 0.12],
    ['changed', 0.08],
  ]
  const pickWhy = () => {
    let x = r()
    for (const [c, w] of WHYS) if ((x -= w) < 0) return c
    return 'trap' as WhyCode
  }
  const practise = (q: Question, i: number, ts: number) => {
    const sec = secsFor(q)
    const { ch, ok } = answer(q, i)
    log(q.id, 'p', ch, ok, sec, ts + sec * 1000)
    if (!ok && ch >= 0 && r() < 0.55) doc('why')[q.id] = { r: pickWhy(), u: ts }
    return sec * 1000
  }

  // three timed tests: a full test early on, an LR section, and a recent full test
  const plans: [number, 'full' | 'lr'][] = [
    [9, 'full'],
    [22, 'lr'],
    [32, 'full'],
  ]
  const takeTest = (i: number, kind: 'full' | 'lr') => {
    const k = addDays(start, i)
    const begin = at(k, 13)
    const kinds: SectionKind[] = kind === 'full' ? ['LR', 'RC', 'LR'] : ['LR']
    let ts = begin
    let raw = 0
    let tot = 0
    const secs = kinds.map((sk) => {
      const qs: Question[] = sk === 'LR' ? Array.from({ length: 25 }, nextLR) : passages.slice(pi, (pi += 4)).flatMap((p) => p.qs.map((id) => Bank.byId[id]))
      const ans: number[] = []
      const tm: number[] = []
      let c = 0
      for (const q of qs) {
        const late = ans.length > qs.length - 3 && r() < 0.5
        const { ch, ok } = late ? { ch: -1, ok: false } : answer(q, i)
        const sec = late ? 0 : secsFor(q, 0.95)
        ans.push(ch)
        tm.push(sec)
        if (ok) c++
        log(q.id, 't', ch, ok, sec, ts)
      }
      const used = Math.min(
        35 * 60,
        tm.reduce((a, b) => a + b, 0),
      )
      ts += 35 * 60_000
      raw += c
      tot += qs.length
      return {
        kind: sk,
        scored: true,
        qs: qs.map((q) => q.id),
        ans,
        fl: qs.map(() => (r() < 0.12 ? 1 : 0) as 0 | 1),
        tm,
        used,
        min: 35,
        c,
      }
    })
    const id = 'demo' + i
    const rec: TestRecord = {
      id,
      kind,
      title: kind === 'full' ? 'Practice test' : 'Timed section · Logical Reasoning',
      at: begin,
      end: ts,
      secs,
      raw,
      tot,
      scaled: toScaled(raw / tot),
      u: ts,
    }
    doc('test-' + id).r = rec
  }

  for (let i = 0; i < DAYS; i++) {
    const k = addDays(start, i)
    for (const [d, kind] of plans) if (d === i) takeTest(i, kind)

    // daily sprint: most days, and every day of the last nine (a live streak; today stays open)
    if (r() < 0.62 || i >= DAYS - 9) {
      const qs = Array.from({ length: SPRINT_N }, nextLR)
      const s = at(k, 8)
      let t = 0
      const a: DailyRecord['a'] = []
      for (let j = 0; j < qs.length; j++) {
        const sec = Math.round(14 + r() * 26)
        if (t + sec > SPRINT_MS / 1000) break
        t += sec
        const { ch, ok } = answer(qs[j], i, 0.05)
        a.push([j, ch, ok ? 1 : 0, sec])
        log(qs[j].id, 'd', ch, ok, sec, s + t * 1000)
      }
      const rec: DailyRecord = {
        s,
        qs: qs.map((q) => q.id),
        a,
        done: true,
        sc: a.filter((x) => x[2]).length,
        at: a.filter((x) => x[1] >= 0).length,
        u: s + SPRINT_MS,
      }
      doc('daily-' + k.slice(0, 4))[k] = rec
    }

    // reviews that are due, most days, a little easier the second time round
    let rts = at(k, 18)
    if (i < DAYS - 1 && r() < 0.95)
      for (const b of back.filter((x) => x.day <= i).slice(0, 30)) {
        back.splice(back.indexOf(b), 1)
        const q = Bank.byId[b.id]
        const sec = secsFor(q, 0.8)
        const { ch, ok } = answer(q, i, 0, 0.18)
        rts += sec * 1000
        log(q.id, 'p', ch, ok, sec, rts)
        if (ok && b.step < REVIEW_DAYS.length)
          back.push({
            id: b.id,
            day: i + REVIEW_DAYS[b.step],
            step: b.step + 1,
          })
      }

    // practice: a set on about two days in three, sometimes a reading passage
    if (r() < 0.68) {
      let ts = at(k, 19)
      const n = 6 + Math.floor(r() * 14)
      for (let j = 0; j < n; j++) ts += practise(nextLR(), i, ts)
      if (r() < 0.35) {
        const p = passages[pi++ % passages.length]
        ts += 180_000
        for (const id of p.qs) ts += practise(Bank.byId[id], i, ts)
      }
    }
  }

  // replace what's here; quiet so none of it is uploaded to a signed-in account
  Store.wipe()
  for (const [name, d] of Object.entries(docs)) {
    Store.docs[name] = d
    Store.persist(name, { quiet: true })
  }
}

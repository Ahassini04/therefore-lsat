import { Bank } from './bank'
import { getStats } from './stats'
import { Store } from './storage'
import { addDays, dayKey, seeded, shuffle } from './util'

export const SPRINT_MS = 5 * 60 * 1000
export const SPRINT_N = 15

/** One day's sprint. a = answers: [question index, choice (-1 skipped), right 1/0, seconds]. */
export interface DailyRecord {
  s: number
  qs: string[]
  a: [number, number, 0 | 1, number][]
  done?: boolean
  sc?: number
  at?: number
  e?: number
  u?: number
}

const docName = (k: string) => 'daily-' + k.slice(0, 4)

/** points for a right answer and for a wrong one; skips score nothing */
export const PTS_RIGHT = 4
export const PTS_WRONG = -1

export interface SprintScore {
  pts: number
  right: number
  wrong: number
  skipped: number
  total: number
  /** seconds left when the last question was reached (0 if time ran out) */
  left: number
  bonus: number
}

/**
 * Sprint points. A right answer is +4 and a wrong one −1, so random guessing on five choices averages
 * zero and spamming doesn't pay, while answering more questions well does. Reaching the end of the set
 * early earns a time bonus: a point per 10 seconds left, scaled by (right − wrong) out of the whole set,
 * so racing through carelessly earns no bonus.
 */
/** `clock`: seconds actually left on the clock at the finish, when known (time away from the sprint still runs). */
export function sprintScore(a: DailyRecord['a'] = [], total = SPRINT_N, clock = Infinity): SprintScore {
  const right = a.filter((x) => x[2]).length
  const wrong = a.filter((x) => x[1] >= 0 && !x[2]).length
  const skipped = a.length - right - wrong
  const used = a.reduce((s, x) => s + (x[3] || 0), 0)
  const left = a.length >= total ? Math.max(0, Math.round(Math.min(SPRINT_MS / 1000 - used, clock))) : 0
  const net = Math.max(0, right - wrong) / total
  const bonus = Math.round((left / 10) * net)
  return { pts: Math.max(0, PTS_RIGHT * right + PTS_WRONG * wrong + bonus), right, wrong, skipped, total, left, bonus }
}

export const Daily = {
  get(k = dayKey()): DailyRecord | null {
    return ((Store.docs[docName(k)] ?? {}) as Record<string, DailyRecord>)[k] ?? null
  },
  put(k: string, rec: DailyRecord) {
    Store.doc(docName(k))[k] = { ...rec, u: Date.now() }
    Store.persist(docName(k))
  },
  history(): (DailyRecord & { k: string })[] {
    const out: (DailyRecord & { k: string })[] = []
    for (const n in Store.docs) {
      if (!n.startsWith('daily-')) continue
      for (const [k, r] of Object.entries(Store.docs[n] as Record<string, DailyRecord>)) if (r?.s) out.push({ ...r, k })
    }
    return out.sort((a, b) => (a.k < b.k ? -1 : 1))
  },
  left: (rec: DailyRecord, now = Date.now()) => rec.s + SPRINT_MS - now,
  score(rec: DailyRecord) {
    const a = rec.a ?? []
    return { sc: a.filter((x) => x[2]).length, at: a.filter((x) => x[1] >= 0).length }
  },
  /** Close out sprints whose clock ran out while the page was closed. Returns true if anything changed. */
  settle(): boolean {
    let changed = false
    for (const r of this.history()) {
      if (r.done || this.left(r) >= -1500) continue
      const rec = this.get(r.k)
      if (!rec) continue
      this.put(r.k, { ...rec, ...this.score(rec), done: true })
      changed = true
    }
    return changed
  },
  streak(): number {
    const done = new Set(this.history().filter((r) => r.done).map((r) => r.k))
    let k = dayKey()
    let n = 0
    if (!done.has(k)) k = addDays(k, -1)
    while (done.has(k)) {
      n++
      k = addDays(k, -1)
    }
    return n
  },
  /** a finished sprint's points */
  points: (rec: DailyRecord) => sprintScore(rec.a, rec.qs?.length || SPRINT_N, rec.e ? (rec.s + SPRINT_MS - rec.e) / 1000 : Infinity).pts,
  best(except?: string): number {
    return this.history()
      .filter((r) => r.done && r.k !== except)
      .reduce((m, r) => Math.max(m, this.points(r)), 0)
  },
  /** Today's questions: seeded by date, unseen first, at most two per type, easier first. */
  pick(k: string): string[] {
    const r = seeded('daily:' + k)
    const S = getStats()
    let pool = Bank.lr.filter((q) => !S.q[q.id])
    if (pool.length < SPRINT_N)
      pool = Bank.lr
        .slice()
        .sort((a, b) => (S.q[a.id]?.last ?? 0) - (S.q[b.id]?.last ?? 0))
        .slice(0, Math.max(SPRINT_N * 3, 45))
    const cand = shuffle(pool, r)
    const out: typeof cand = []
    const per: Record<string, number> = {}
    for (const q of cand) {
      if (out.length >= SPRINT_N) break
      if ((per[q.t] ?? 0) >= 2 || q.d >= 5) continue
      out.push(q)
      per[q.t] = (per[q.t] ?? 0) + 1
    }
    for (const q of cand) {
      if (out.length >= SPRINT_N) break
      if (!out.includes(q)) out.push(q)
    }
    const key = new Map(out.map((q) => [q.id, q.d + r() * 1.8]))
    return out.sort((a, b) => (key.get(a.id) ?? 0) - (key.get(b.id) ?? 0)).map((q) => q.id)
  },
}

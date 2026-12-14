import { Store } from './storage'
import { monthKey } from './util'

/** d = daily sprint, p = practice, t = timed test, s = speed round */
export type Mode = 'd' | 'p' | 't' | 's'
/** [question id, mode, choice (-1 = blank), correct (1/0), seconds, timestamp] */
export type LogEntry = [string, Mode, number, 0 | 1, number, number]

export function logAnswers(rows: [qid: string, mode: Mode, choice: number, ok: boolean, sec: number, ts: number][]) {
  const touched = new Set<string>()
  rows.forEach((r, i) => {
    const m = 'log-' + monthKey(r[5])
    const key = r[5].toString(36) + i.toString(36) + Math.random().toString(36).slice(2, 5)
    const entry: LogEntry = [r[0], r[1], r[2], r[3] ? 1 : 0, Math.round(r[4] || 0), r[5]]
    Store.doc(m)[key] = entry
    touched.add(m)
  })
  touched.forEach((m) => Store.persist(m))
}

export const logAnswer = (qid: string, mode: Mode, choice: number, ok: boolean, sec: number) =>
  logAnswers([[qid, mode, choice, ok, sec, Date.now()]])

/** Every logged answer, oldest first. */
export function readLog(): LogEntry[] {
  const out: LogEntry[] = []
  for (const n in Store.docs) {
    if (!n.startsWith('log-')) continue
    for (const e of Object.values(Store.docs[n])) if (Array.isArray(e) && e.length >= 6) out.push(e as LogEntry)
  }
  return out.sort((a, b) => a[5] - b[5])
}

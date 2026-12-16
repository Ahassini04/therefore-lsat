/**
 * Full-screen activities (practice sets, sprints, the test simulator, results, review) are stacked
 * over the page. Anything can open one; OverlayHost renders the stack.
 */
import type { DailyRecord, SprintScore } from '../lib/daily'
import type { TestRecord } from '../lib/exam'

/** One answered question in a result list. */
export interface Res {
  id: string
  /** chosen index, -1 = skipped or blank */
  ch: number
  ok: boolean
  sec: number
}
export interface ReviewItem {
  id: string
  ch: number
  sec?: number
  label?: string
}

export type OverlaySpec =
  | { kind: 'learn'; title: string; sub?: string; ids: string[]; again?: () => void }
  | { kind: 'sprint'; day: string | null; ids: string[]; start: number; a?: DailyRecord['a'] }
  | { kind: 'exam' }
  | { kind: 'review'; items: ReviewItem[]; title: string; start?: number }
  | { kind: 'sessionResult'; title: string; sub?: string; res: Res[]; again?: () => void }
  | { kind: 'sprintResult'; day: string | null; score: SprintScore; res: Res[]; prevBest: number }
  | { kind: 'testResult'; rec: TestRecord }

export interface OverlayEntry {
  id: number
  spec: OverlaySpec
}

let entries: OverlayEntry[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const Overlays = {
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
  get: () => entries,
  open(spec: OverlaySpec): number {
    const id = ++seq
    entries = [...entries, { id, spec }]
    emit()
    return id
  },
  close(id: number) {
    entries = entries.filter((e) => e.id !== id)
    emit()
  },
  /** Swap one overlay for another in place (a finished set becomes its results). */
  replace(id: number, spec: OverlaySpec) {
    entries = entries.map((e) => (e.id === id ? { id: ++seq, spec } : e))
    emit()
  },
  has(kind: OverlaySpec['kind']) {
    return entries.some((e) => e.spec.kind === kind)
  },
}

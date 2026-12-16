/** Everything that starts an activity: the daily sprint, drills, practice sets, timed tests. */
import { toast } from './components/notify'
import { Overlays } from './components/overlays'
import { Bank } from './lib/bank'
import { Daily, SPRINT_N } from './lib/daily'
import { loadExam, newExam, saveExam, type ComposeOptions, type ExamKind } from './lib/exam'
import { freshFirst, groupPassages, poolFor, smartMix } from './lib/pick'
import { Prefs } from './lib/settings'
import { getStats } from './lib/stats'
import { typeName, type TypeCode } from './lib/taxonomy'
import { dayKey, fmtDay, shuffle } from './lib/util'

export function startDaily() {
  const k = dayKey()
  let rec = Daily.get(k)
  if (rec?.done) return
  if (!rec) {
    rec = { s: Date.now(), qs: Daily.pick(k), a: [] }
    if (!rec.qs.length) return toast('No questions available yet.')
    Daily.put(k, rec)
  }
  Overlays.open({ kind: 'sprint', day: k, ids: rec.qs, start: rec.s, a: rec.a })
}

export function reviewDaily(k = dayKey()) {
  const rec = Daily.get(k)
  if (!rec?.a?.length) return toast('No answers to review.')
  Overlays.open({
    kind: 'review',
    title: 'Daily sprint · ' + fmtDay(k),
    items: rec.a.map((a) => ({ id: rec.qs[a[0]], ch: a[1], sec: a[3], label: `Question ${a[0] + 1}` })),
  })
}

export function speedRound() {
  const ids = freshFirst(Bank.lr.filter((q) => q.d <= 4))
    .slice(0, SPRINT_N)
    .sort((a, b) => a.d - b.d)
    .map((q) => q.id)
  if (!ids.length) return toast('No questions available yet.')
  Overlays.open({ kind: 'sprint', day: null, ids, start: Date.now() })
}

export function drill(t: TypeCode, n = 10) {
  const list = groupPassages(freshFirst(Bank.qs.filter((q) => q.t === t)).slice(0, n))
  if (!list.length) return toast('No questions of that type yet.')
  Overlays.open({ kind: 'learn', title: typeName(t), sub: 'Drill', ids: list.map((q) => q.id), again: () => drill(t, n) })
}

export function smartSet() {
  const list = smartMix(10)
  if (!list.length) return toast('No questions available yet.')
  Overlays.open({ kind: 'learn', title: 'Smart mix', sub: 'Weighted toward the types costing you the most points', ids: list.map((q) => q.id), again: smartSet })
}

/** Missed questions whose comeback date has arrived, oldest first (at most 20 at a time). */
export function reviewDue() {
  const ids = getStats().rev.due.slice(0, 20)
  if (!ids.length) return toast('Nothing due for review today.')
  Overlays.open({
    kind: 'learn',
    title: 'Review',
    sub: 'Questions you missed, back on schedule',
    ids: groupPassages(ids.map((id) => Bank.byId[id])).map((q) => q.id),
    again: reviewDue,
  })
}

export function mistakes() {
  const ids = shuffle(getStats().mistakes).slice(0, 20)
  if (!ids.length) return toast('No missed questions to review right now.')
  Overlays.open({
    kind: 'learn',
    title: 'Mistakes',
    sub: 'Questions you got wrong last time',
    ids: groupPassages(ids.map((id) => Bank.byId[id])).map((q) => q.id),
    again: mistakes,
  })
}

export function startPractice() {
  const P = Prefs.practice()
  const pool = poolFor({ types: new Set(P.types), src: P.src, diff: P.diff })
  if (!pool.length) return toast('No questions match those choices.')
  const list = groupPassages(freshFirst(pool).slice(0, P.n === 'all' ? pool.length : Math.min(P.n, pool.length)))
  const names = [...new Set(list.map((q) => q.t))].map(typeName)
  const sub = names.length > 3 ? `${names.length} question types` : names.join(', ')
  if (P.mode === 'timed') {
    const lr = list.filter((q) => q.k === 'lr').length
    const rc = list.filter((q) => q.k === 'rc')
    const np = new Set(rc.map((q) => q.p)).size
    startExam('custom', {
      ids: list.map((q) => q.id),
      min: Math.max(2, Math.round(lr * 1.4 + np * 3 + rc.length * 0.9)),
      title: 'Timed set · ' + sub,
      secKind: lr && rc.length ? 'MIX' : rc.length ? 'RC' : 'LR',
    })
  } else Overlays.open({ kind: 'learn', title: 'Practice', sub, ids: list.map((q) => q.id), again: startPractice })
}

export function practicePassage(pid: string, timed: boolean) {
  const p = Bank.ps[pid]
  if (!p) return
  if (timed) startExam('custom', { ids: p.qs.slice(), min: Math.round(3 + p.qs.length * 0.95), title: 'Timed passage · ' + p.title, secKind: 'RC' })
  else Overlays.open({ kind: 'learn', title: p.title, sub: p.topic + ' passage', ids: p.qs.slice() })
}

/** Opens the test in progress if there is one. */
export function resumeExam(): boolean {
  if (!loadExam()) return false
  if (!Overlays.has('exam')) Overlays.open({ kind: 'exam' })
  return true
}

export function startExam(kind: ExamKind, opts: ComposeOptions = {}) {
  if (resumeExam()) return
  const s = newExam(kind, kind === 'full' ? { ...opts, unscored: Prefs.unscored() } : opts)
  if (!s) return toast('There aren’t enough questions for that yet.')
  saveExam(s)
  Overlays.open({ kind: 'exam' })
}

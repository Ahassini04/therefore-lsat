/**
 * Timed tests laid out like the digital LSAT: 35-minute sections, an intermission after section two,
 * and an optional unscored section. State is a plain object persisted on every change, so a test
 * survives a reload, and the clock keeps running while the page is closed, as on the real test.
 */
import { Bank } from './bank'
import { logAnswers, type Mode } from './log'
import { toScaled } from './scoring'
import { Settings, TEXT_SIZES } from './settings'
import { getStats } from './stats'
import { Store } from './storage'
import { LR_TYPES, TYPES, type SectionKind, type TypeCode } from './taxonomy'
import { clamp, newId, seeded, shuffle } from './util'

export const SECTION_MIN = 35
export const BREAK_MIN = 10

export const DIRECTIONS: Record<'LR' | 'RC' | 'ALL', string[]> = {
  LR: [
    'Each question in this section is based on a short argument or a set of statements. Choose the best answer. More than one choice may seem reasonable, but only one answers the question most accurately and completely.',
    'Rely only on the information given and on ordinary common sense. Do not bring in assumptions that the passage does not support or that most people would find implausible.',
  ],
  RC: [
    'Each passage or pair of passages in this section is followed by questions about its content, structure and point of view. Answer each question on the basis of what the passage states or implies.',
    'For some questions more than one choice could be defended. Choose the one that most accurately and completely answers the question.',
  ],
  ALL: ['Unanswered questions are scored as wrong, and there is no penalty for guessing, so answer every question before time runs out.'],
}
export const directionsFor = (kind: SectionKind) => [...(kind === 'MIX' ? [...DIRECTIONS.LR, ...DIRECTIONS.RC] : DIRECTIONS[kind]), ...DIRECTIONS.ALL]

export type ExamKind = 'full' | 'lr' | 'rc' | 'custom'

export interface Section {
  kind: SectionKind
  scored: boolean
  qs: string[]
  min: number
  /** chosen index per question, -1 = blank */
  ans: number[]
  fl: (0 | 1)[]
  /** crossed-out choices per question */
  out: number[][]
  /** seconds spent per question */
  tm: number[]
  /** seconds used in the section */
  used: number
  start: number
}

export interface ExamState {
  id: string
  kind: ExamKind
  title: string
  created: number
  /** current section and question */
  si: number
  qi: number
  /** when the current question was opened (for per-question time) */
  qt?: number
  phase: 'intro' | 'dir' | 'sec' | 'break' | 'done'
  /** end of the running section or break */
  ends: number
  /** saved highlight markup per stimulus/stem key */
  hl: Record<string, string>
  hide: boolean
  tool: 'hl' | 'erase' | null
  color: number
  size: number
  mode: Mode
  warned: boolean
  note?: string
  secs: Section[]
}

export interface TestRecord {
  id: string
  kind: ExamKind
  title: string
  at: number
  end: number
  secs: { kind: SectionKind; scored: boolean; qs: string[]; ans: number[]; fl: (0 | 1)[]; tm: number[]; used: number; min: number; c: number }[]
  raw: number
  tot: number
  scaled: number
  u: number
}

/* ---------- composing a test ---------- */

/** Integer counts per LR type for an n-question section, proportional to how often each type appears. */
export function lrTargets(n: number): { t: TypeCode; k: number }[] {
  const tw = LR_TYPES.reduce((s, t) => s + TYPES[t].w, 0)
  const raw = LR_TYPES.map((t) => {
    const x = (TYPES[t].w / tw) * n
    return { t, x, k: Math.floor(x) }
  })
  const left = n - raw.reduce((s, r) => s + r.k, 0)
  raw
    .slice()
    .sort((a, b) => b.x - b.k - (a.x - a.k))
    .slice(0, left)
    .forEach((r) => r.k++)
  return raw.map(({ t, k }) => ({ t, k }))
}

function buildLR(n: number, used: Set<string>, r: () => number): string[] {
  const S = getStats()
  const avail = Bank.lr.filter((q) => !used.has(q.id))
  const rank = new Map(avail.map((q) => [q.id, S.q[q.id] ? S.q[q.id].last : -1 - r()]))
  const rk = (id: string) => rank.get(id) ?? 0
  avail.sort((a, b) => rk(a.id) - rk(b.id))
  const byT: Partial<Record<TypeCode, typeof avail>> = {}
  for (const q of avail) (byT[q.t] ??= []).push(q)
  const out: typeof avail = []
  for (const { t, k } of lrTargets(n)) for (let j = 0; j < k && byT[t]?.length; j++) out.push(byT[t]!.shift()!)
  if (out.length < n) {
    const rest = Object.values(byT)
      .flat()
      .sort((a, b) => rk(a.id) - rk(b.id))
    while (out.length < n && rest.length) out.push(rest.shift()!)
  }
  out.forEach((q) => used.add(q.id))
  const key = new Map(out.map((q) => [q.id, q.d + r() * 2.4]))
  return out.sort((a, b) => (key.get(a.id) ?? 0) - (key.get(b.id) ?? 0)).map((q) => q.id)
}

function buildRC(used: Set<string>, r: () => number): string[] {
  const S = getStats()
  const ps = Object.values(Bank.ps).filter((p) => p.qs.length && !p.qs.some((id) => used.has(id)))
  const rank = new Map(
    ps.map((p) => {
      const last = Math.max(0, ...p.qs.map((id) => S.q[id]?.last ?? 0))
      return [p.id, last || -1 - r()]
    }),
  )
  ps.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
  const comp = ps.filter((p) => p.comp)
  const reg = ps.filter((p) => !p.comp)
  const pick = reg.slice(0, comp.length ? 3 : 4).concat(comp.slice(0, 1))
  for (const p of ps) {
    if (pick.length >= 4) break
    if (!pick.includes(p)) pick.push(p)
  }
  const qs = shuffle(pick, r).flatMap((p) => p.qs)
  qs.forEach((id) => used.add(id))
  return qs
}

export interface ComposeOptions {
  unscored?: boolean
  ids?: string[]
  min?: number
  secKind?: SectionKind
  title?: string
}

type SectionPlan = Pick<Section, 'kind' | 'scored' | 'qs'> & { min?: number }

export function composeTest(kind: ExamKind, opts: ComposeOptions = {}): SectionPlan[] {
  const r = seeded(`test:${Date.now()}:${Math.random()}`)
  const used = new Set<string>()
  if (kind === 'lr') return [{ kind: 'LR', scored: true, qs: buildLR(25, used, r) }]
  if (kind === 'rc') return [{ kind: 'RC', scored: true, qs: buildRC(used, r) }]
  if (kind === 'custom') return [{ kind: opts.secKind ?? 'LR', scored: true, qs: opts.ids ?? [], min: opts.min }]
  const secs: SectionPlan[] = shuffle(
    [
      { kind: 'LR', scored: true, qs: buildLR(25, used, r) },
      { kind: 'RC', scored: true, qs: buildRC(used, r) },
      { kind: 'LR', scored: true, qs: buildLR(25, used, r) },
    ],
    r,
  )
  if (opts.unscored) {
    const lrLeft = Bank.lr.filter((q) => !used.has(q.id)).length
    const freshPassages = Object.values(Bank.ps).filter((p) => p.qs.length && !p.qs.some((id) => used.has(id))).length
    const extra: SectionPlan =
      lrLeft >= 25 && (r() < 0.6 || freshPassages < 4)
        ? { kind: 'LR', scored: false, qs: buildLR(25, used, r) }
        : { kind: 'RC', scored: false, qs: buildRC(used, r) }
    secs.splice(Math.floor(r() * 4), 0, extra)
  }
  return secs
}

const TITLES: Record<Exclude<ExamKind, 'custom'>, string> = {
  full: 'Practice test',
  lr: 'Timed section · Logical Reasoning',
  rc: 'Timed section · Reading Comprehension',
}

/** A fresh exam, or null when the bank can't fill it. */
export function newExam(kind: ExamKind, opts: ComposeOptions = {}): ExamState | null {
  const plans = composeTest(kind, opts).filter((x) => x.qs.length)
  if (!plans.length) return null
  return {
    id: newId(),
    kind,
    title: kind === 'custom' ? (opts.title ?? 'Timed set') : TITLES[kind],
    created: Date.now(),
    si: 0,
    qi: 0,
    phase: kind === 'full' ? 'intro' : 'dir',
    ends: 0,
    hl: {},
    hide: false,
    tool: null,
    color: 1,
    size: Settings.get().size,
    mode: kind === 'custom' ? 'p' : 't',
    warned: false,
    secs: plans.map((x) => ({
      kind: x.kind,
      scored: x.scored,
      qs: x.qs,
      min: x.min ?? SECTION_MIN,
      ans: x.qs.map(() => -1),
      fl: x.qs.map(() => 0 as const),
      out: x.qs.map(() => []),
      tm: x.qs.map(() => 0),
      used: 0,
      start: 0,
    })),
  }
}

/* ---------- persistence ---------- */

export const loadExam = () => {
  const s = Store.local<ExamState>('exam')
  return s?.secs?.length ? s : null
}
export const saveExam = (s: ExamState) => Store.setLocal('exam', s)
export const clearExam = () => Store.setLocal('exam', null)

/* ---------- state transitions (pure) ---------- */

export type ExamAction =
  | { type: 'begin' }
  | { type: 'startSection'; now: number }
  | { type: 'endSection'; now: number; auto: boolean }
  | { type: 'endBreak' }
  | { type: 'go'; i: number; now: number }
  | { type: 'answer'; i: number }
  | { type: 'strike'; i: number }
  | { type: 'flag' }
  | { type: 'tool'; tool: 'hl' | 'erase' }
  | { type: 'color'; color: number }
  | { type: 'hide' }
  | { type: 'size'; delta: number }
  | { type: 'highlight'; key: string; html: string }
  | { type: 'warned' }

function markTime(s: ExamState, now: number) {
  if (s.phase !== 'sec') return
  const x = s.secs[s.si]
  x.tm[s.qi] = (x.tm[s.qi] || 0) + Math.max(0, (now - (s.qt ?? now)) / 1000)
  s.qt = now
}

export function examReducer(state: ExamState, a: ExamAction): ExamState {
  const s = structuredClone(state)
  const x = s.secs[s.si]
  switch (a.type) {
    case 'begin':
      s.phase = 'dir'
      break
    case 'startSection':
      Object.assign(s, { phase: 'sec', qi: 0, qt: a.now, warned: false, note: '' })
      x.start = a.now
      s.ends = a.now + x.min * 60000
      break
    case 'endSection':
      if (s.phase !== 'sec') return state
      markTime(s, a.now)
      x.used = Math.round(Math.min(x.min * 60, (a.now - x.start) / 1000))
      s.note = a.auto ? `Time ran out for section ${s.si + 1}.` : ''
      if (s.si + 1 >= s.secs.length) {
        s.phase = 'done'
        break
      }
      s.si++
      s.qi = 0
      s.warned = false
      if (s.kind === 'full' && s.si === 2) {
        s.phase = 'break'
        s.ends = a.now + BREAK_MIN * 60000
      } else s.phase = 'dir'
      break
    case 'endBreak':
      if (s.phase !== 'break') return state
      s.phase = 'dir'
      break
    case 'go':
      if (s.phase !== 'sec' || a.i < 0 || a.i >= x.qs.length || a.i === s.qi) return state
      markTime(s, a.now)
      s.qi = a.i
      break
    case 'answer':
      if (s.phase !== 'sec') return state
      x.ans[s.qi] = a.i
      break
    case 'strike': {
      if (s.phase !== 'sec') return state
      const o = x.out[s.qi]
      x.out[s.qi] = o.includes(a.i) ? o.filter((i) => i !== a.i) : [...o, a.i]
      break
    }
    case 'flag':
      if (s.phase !== 'sec') return state
      x.fl[s.qi] = x.fl[s.qi] ? 0 : 1
      break
    case 'tool':
      s.tool = s.tool === a.tool ? null : a.tool
      break
    case 'color':
      s.color = a.color
      s.tool = 'hl'
      break
    case 'hide':
      s.hide = !s.hide
      break
    case 'size':
      s.size = clamp(s.size + a.delta, 0, TEXT_SIZES.length - 1)
      break
    case 'highlight':
      s.hl[a.key] = a.html
      break
    case 'warned':
      s.warned = true
      break
  }
  return s
}

/* ---------- finishing ---------- */

export function buildRecord(s: ExamState, now = Date.now()): TestRecord {
  let raw = 0
  let tot = 0
  const secs = s.secs.map((x) => {
    const c = x.qs.filter((id, i) => Bank.byId[id] && x.ans[i] === Bank.byId[id].a).length
    if (x.scored) {
      raw += c
      tot += x.qs.length
    }
    return { kind: x.kind, scored: x.scored, qs: x.qs, ans: x.ans, fl: x.fl, tm: x.tm.map((t) => Math.round(t)), used: x.used, min: x.min, c }
  })
  return { id: s.id, kind: s.kind, title: s.title, at: s.created, end: now, secs, raw, tot, scaled: toScaled(tot ? raw / tot : 0), u: now }
}

/** Logs every answer, saves the record (except for custom practice sets) and clears the exam in progress. */
export function finishExam(s: ExamState): TestRecord {
  const rows: Parameters<typeof logAnswers>[0] = []
  for (const x of s.secs)
    x.qs.forEach((id, i) => {
      const q = Bank.byId[id]
      if (q) rows.push([id, s.mode, x.ans[i], x.ans[i] === q.a, x.tm[i] || 0, x.start || Date.now()])
    })
  logAnswers(rows)
  const rec = buildRecord(s)
  if (s.kind !== 'custom') {
    Store.doc('test-' + s.id).r = rec
    Store.persist('test-' + s.id)
  }
  clearExam()
  return rec
}

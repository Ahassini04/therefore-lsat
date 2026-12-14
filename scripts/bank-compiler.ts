/**
 * Compiles the plain-text question bank in content/*.txt. Format (see content/README.md):
 *
 *   ### rc01 | Law | Passage title | comp     passage header (comp = paired passages, optional)
 *   === fl-001 | FL | 3 | CAU                 question: id | type | difficulty 1-5 | tag (optional)
 *   stimulus (LR only)
 *   ? stem
 *   A) ... E) choices
 *   * C                                       correct letter
 *   > explanation
 *   - A: why A is wrong                       one per wrong choice
 */
import { LR_TYPES, RC_TYPES, isTagCode, isTypeCode, type TagCode, type TypeCode } from '../src/lib/taxonomy.ts'

const LET = 'ABCDE'

export interface BankQuestion {
  id: string
  k: 'lr' | 'rc'
  t: TypeCode
  d: number
  g?: TagCode
  p?: string
  s?: string
  q: string
  c: string[]
  a: number
  x: string
  w: string[]
}

export interface BankPassage {
  id: string
  topic: string
  title: string
  comp: boolean
  text: string
}

export interface CompileResult {
  questions: BankQuestion[]
  passages: BankPassage[]
  errors: string[]
  warnings: string[]
}

/** Blank lines separate paragraphs; single line breaks inside a paragraph become spaces. */
export function paras(lines: string[]): string {
  return lines
    .join('\n')
    .trim()
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean)
    .join('\n')
}

function parseQuestion(header: string, body: string[], passage: string | null, src: string, res: CompileResult): BankQuestion {
  const bits = header.split('|').map((b) => b.trim())
  const id = bits[0]
  const typ = bits[1] ?? ''
  const diff = /^\d+$/.test(bits[2] ?? '') ? Number(bits[2]) : 0
  const tag = bits[3] ?? ''
  const stim: string[] = []
  const stem: string[] = []
  const choices: string[] = []
  const expl: string[] = []
  const rat: Record<string, string> = {}
  let ans: string | null = null
  let state: 'stim' | 'stem' | 'choice' | 'ans' | 'x' | 'r' = 'stim'
  let last = ''

  for (const raw of body) {
    const line = raw.trimEnd()
    const mc = /^([A-E])\) (.*)$/.exec(line)
    const mr = /^- ([A-E]): (.*)$/.exec(line)
    if (line.startsWith('? ')) {
      state = 'stem'
      stem.push(line.slice(2))
    } else if (mc && (state === 'stem' || state === 'choice')) {
      state = 'choice'
      choices.push(mc[2].trim())
    } else if (line.startsWith('* ')) {
      state = 'ans'
      ans = line.slice(2).trim()
    } else if (line.startsWith('> ')) {
      state = 'x'
      expl.push(line.slice(2))
    } else if (mr && (state === 'x' || state === 'ans' || state === 'r')) {
      state = 'r'
      last = mr[1]
      rat[last] = mr[2].trim()
    } else if (state === 'stim') stim.push(line)
    else if (state === 'stem') stem.push(line)
    else if (state === 'choice' && line.trim()) choices[choices.length - 1] += ' ' + line.trim()
    else if (state === 'x') expl.push(line)
    else if (state === 'r' && line.trim()) rat[last] += ' ' + line.trim()
  }

  const where = `${src}:${id}`
  const err = (m: string) => res.errors.push(`${where}: ${m}`)
  const known = isTypeCode(typ)
  const isRC = known && (RC_TYPES as string[]).includes(typ)
  if (!known) err(`unknown type "${typ}" (expected one of ${[...LR_TYPES, ...RC_TYPES].join(' ')})`)
  if (diff < 1 || diff > 5) err('difficulty must be 1-5')
  if (tag && !isTagCode(tag)) err(`unknown tag "${tag}"`)
  if (choices.length !== 5) err(`${choices.length} choices`)
  const a = ans !== null && ans.length === 1 ? LET.indexOf(ans) : -1
  if (a < 0) err(`bad answer "${ans ?? ''}"`)
  if (!stem.length) err('no stem')
  if (!expl.length) err('no explanation')
  if (isRC && !passage) err('RC question outside a passage')
  if (!isRC && !paras(stim)) err('LR question with no stimulus')
  if (a >= 0) for (const L of LET) if (L !== ans && !rat[L]) res.warnings.push(`${where}: no rationale for ${L}`)

  const q: BankQuestion = {
    id,
    k: isRC ? 'rc' : 'lr',
    t: (known ? typ : 'FL') as TypeCode,
    d: diff,
    q: paras(stem),
    c: choices,
    a,
    x: paras(expl),
    w: [...LET].map((L) => (L === ans ? '' : (rat[L] ?? ''))),
  }
  if (tag && isTagCode(tag)) q.g = tag
  if (isRC && passage) q.p = passage
  else q.s = paras(stim)
  return q
}

function parseFile(text: string, src: string, res: CompileResult) {
  const blocks: { kind: 'p' | 'q'; header: string; body: string[] }[] = []
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith('### ')) blocks.push({ kind: 'p', header: line.slice(4), body: [] })
    else if (line.startsWith('=== ')) blocks.push({ kind: 'q', header: line.slice(4), body: [] })
    else blocks.at(-1)?.body.push(line)
  }
  let passage: string | null = null
  for (const b of blocks) {
    if (b.kind === 'p') {
      const bits = b.header.split('|').map((x) => x.trim())
      passage = bits[0]
      res.passages.push({ id: passage, topic: bits[1] ?? '', title: bits[2] ?? '', comp: bits[3] === 'comp', text: paras(b.body) })
    } else res.questions.push(parseQuestion(b.header, b.body, passage, src, res))
  }
}

export function compile(files: { name: string; text: string }[]): CompileResult {
  const res: CompileResult = { questions: [], passages: [], errors: [], warnings: [] }
  for (const f of files) parseFile(f.text, f.name, res)
  const seen = new Map<string, number>()
  for (const id of [...res.questions.map((q) => q.id), ...res.passages.map((p) => p.id)]) seen.set(id, (seen.get(id) ?? 0) + 1)
  for (const [id, n] of seen) if (n > 1) res.errors.push(`duplicate id ${id}`)
  for (const p of res.passages) {
    const n = res.questions.filter((q) => q.p === p.id).length
    if (n < 4) res.warnings.push(`passage ${p.id} has only ${n} questions`)
  }
  return res
}

export function summary(res: CompileResult): string {
  const { questions: qs, passages: ps } = res
  const count = <T,>(xs: T[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>())
  const byType = count(qs.map((q) => q.t))
  const byAns = count(qs.filter((q) => q.a >= 0).map((q) => LET[q.a]))
  const byDiff = count(qs.map((q) => q.d))
  const lr = qs.filter((q) => q.k === 'lr').length
  return [
    `${qs.length} questions (${lr} LR, ${qs.length - lr} RC), ${ps.length} passages`,
    'types: ' + [...LR_TYPES, ...RC_TYPES].map((t) => `${t}=${byType.get(t) ?? 0}`).join(' '),
    'answers: ' + [...LET].map((L) => `${L}=${byAns.get(L) ?? 0}`).join(' '),
    'difficulty: ' + [1, 2, 3, 4, 5].map((d) => `${d}=${byDiff.get(d) ?? 0}`).join(' '),
  ].join('\n')
}

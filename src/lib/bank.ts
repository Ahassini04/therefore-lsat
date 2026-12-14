import bankUrl from '../data/bank.json?url'
import { isTypeCode, type TagCode, type TypeCode } from './taxonomy'

export interface Question {
  id: string
  /** lr = Logical Reasoning, rc = Reading Comprehension */
  k: 'lr' | 'rc'
  t: TypeCode
  /** difficulty 1-5 */
  d: number
  /** reasoning-pattern tag */
  g?: TagCode
  /** passage id (RC) */
  p?: string
  /** stimulus (LR); paragraphs separated by \n */
  s?: string
  /** stem */
  q: string
  /** five choices */
  c: string[]
  /** index of the correct choice */
  a: number
  /** explanation */
  x: string
  /** why each wrong choice is wrong ('' for the right one) */
  w: string[]
}

export interface Passage {
  id: string
  topic: string
  title: string
  /** paired passages (Passage A / Passage B) */
  comp: boolean
  text: string
  /** question ids, in order */
  qs: string[]
}

/** The loaded question bank. Filled once at startup by loadBank(). */
export const Bank = {
  qs: [] as Question[],
  lr: [] as Question[],
  rc: [] as Question[],
  byId: {} as Record<string, Question>,
  ps: {} as Record<string, Passage>,
}

export function addToBank(questions: Question[], passages: Omit<Passage, 'qs'>[]) {
  for (const p of passages) if (!Bank.ps[p.id]) Bank.ps[p.id] = { ...p, qs: [] }
  for (const q of questions) {
    if (!q?.id || Bank.byId[q.id] || !isTypeCode(q.t)) continue
    if (q.k === 'rc' && !(q.p && Bank.ps[q.p])) continue
    Bank.byId[q.id] = q
    Bank.qs.push(q)
    if (q.k === 'rc') {
      Bank.rc.push(q)
      Bank.ps[q.p as string].qs.push(q.id)
    } else Bank.lr.push(q)
  }
}

/** Downloads the compiled bank (a hashed, long-cached asset), reporting bytes received. */
export async function loadBank(onProgress?: (bytes: number) => void): Promise<void> {
  const r = await fetch(bankUrl)
  if (!r.ok) throw new Error(`The question bank returned ${r.status}`)
  let text: string
  if (onProgress && r.body) {
    const reader = r.body.getReader()
    const parts: Uint8Array[] = []
    let n = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      n += value.length
      onProgress(n)
    }
    const buf = new Uint8Array(n)
    let o = 0
    for (const p of parts) {
      buf.set(p, o)
      o += p.length
    }
    text = new TextDecoder().decode(buf)
  } else text = await r.text()
  const data = JSON.parse(text) as { questions: Question[]; passages: Omit<Passage, 'qs'>[] }
  addToBank(data.questions, data.passages)
}

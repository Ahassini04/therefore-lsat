/**
 * Two ways of learning from mistakes:
 *  - why you missed a question, tagged by hand after seeing the explanation (saved in the "why" document)
 *  - when a missed question comes back: 2 days later, then 7 days after that. Get it right both
 *    times and it's fixed. The schedule is worked out from the answer log (see stats.ts), so it
 *    needs no storage of its own and works for answers given before this existed.
 */
import { Store } from './storage'

export const WHY = {
  misread: { n: 'Misread it', d: 'Misread the question or the passage', fix: 'Slow down on the question stem. Say in your own words what it asks before reading the choices.' },
  trap: { n: 'Fell for a trap', d: 'Picked a tempting wrong answer', fix: 'Predict the answer before reading the choices, and check every word of the one you pick. Traps are usually almost right.' },
  concept: { n: 'Didn’t know how', d: 'Wasn’t sure how to approach this kind of question', fix: 'Drill the type in Explain mode and read why each wrong choice is wrong, not just why the right one is right.' },
  time: { n: 'Rushed', d: 'Went too fast or ran short of time', fix: 'Practise timed sets and skip anything that stalls you; come back to it instead of sinking time.' },
  changed: { n: 'Changed my answer', d: 'Had the right answer, then switched', fix: 'Trust your first read unless you can point to a specific word that makes it wrong.' },
} as const
export type WhyCode = keyof typeof WHY
export const WHY_CODES = Object.keys(WHY) as WhyCode[]

/** Days until a missed question comes back, for each step. */
export const REVIEW_DAYS = [2, 7]

interface WhyEntry {
  r: WhyCode | ''
  u: number
}

export const Why = {
  get(qid: string): WhyCode | null {
    const e = (Store.docs.why as Record<string, WhyEntry> | undefined)?.[qid]
    return e?.r || null
  },
  set(qid: string, r: WhyCode | null) {
    Store.doc('why')[qid] = { r: r ?? '', u: Date.now() } satisfies WhyEntry
    Store.persist('why')
  },
  /** How many questions carry each reason. */
  counts(): Record<WhyCode, number> {
    const out = Object.fromEntries(WHY_CODES.map((c) => [c, 0])) as Record<WhyCode, number>
    for (const e of Object.values((Store.docs.why ?? {}) as Record<string, WhyEntry>)) if (e?.r && e.r in out) out[e.r]++
    return out
  },
}

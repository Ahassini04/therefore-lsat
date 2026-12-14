/**
 * Reading text as escaped HTML strings. The exam highlighter edits this markup in place and saves it,
 * so stimuli and passages are rendered from strings everywhere for consistency.
 */
import { Bank, type Question } from './bank'
import { esc } from './util'

/** LR stimulus: one <p> per paragraph; "Speaker:" prefixes in dialogues are bolded. */
export function paraHTML(text: string): string {
  return text
    .split('\n')
    .map((p) => {
      const m = /^([A-Z][\w.'’ -]{1,34}):\s+(.+)$/.exec(p)
      return m ? `<p><b>${esc(m[1])}:</b> ${esc(m[2])}</p>` : `<p>${esc(p)}</p>`
    })
    .join('')
}

/** RC passage: "Passage A" / "Passage B" lines become sub-headings. */
export function passageHTML(text: string): string {
  return text
    .split('\n')
    .map((x) => (/^Passage [AB]$/.test(x) ? `<h4>${esc(x)}</h4>` : `<p>${esc(x)}</p>`))
    .join('')
}

export const stimHTML = (q: Question) => (q.k === 'rc' && q.p ? passageHTML(Bank.ps[q.p]?.text ?? '') : paraHTML(q.s ?? ''))

/** Questions that share a passage share a key, so the passage pane doesn't jump between them. */
export const stimKey = (q: Question) => (q.k === 'rc' ? 'p:' + q.p : 'q:' + q.id)

/** Building blocks shared by every screen that shows a question. */
import type { Question } from '../lib/bank'
import { TYPES, typeName } from '../lib/taxonomy'
import { LET } from '../lib/util'
import { Icon } from './Icon'

/** Pre-escaped reading text (see lib/render.ts). */
export function Html({ html, className, dataKey }: { html: string; className: string; dataKey?: string }) {
  return <div className={className} data-key={dataKey} dangerouslySetInnerHTML={{ __html: html }} />
}

export function DiffDots({ d }: { d: number }) {
  return (
    <span className="tag" data-tip={`Difficulty ${d} of 5`}>
      {'●'.repeat(d)}
      {'○'.repeat(5 - d)}
    </span>
  )
}

export interface ChoicesProps {
  q: Question
  sel: number | null
  out?: number[]
  /** show the answer, the explanation of each choice, and lock the list */
  reveal?: boolean
  noOut?: boolean
  onPick?: (i: number) => void
  onStrike?: (i: number) => void
}

export function Choices({ q, sel, out = [], reveal = false, noOut = false, onPick, onStrike }: ChoicesProps) {
  return (
    <ol className="choices">
      {q.c.map((text, i) => {
        const cls = ['choice']
        if (sel === i) cls.push('sel')
        if (out.includes(i)) cls.push('out')
        if (reveal) {
          cls.push('locked')
          if (i === q.a) cls.push('right')
          else if (sel === i) cls.push('wrong')
        }
        return (
          <li key={i} className={cls.join(' ')}>
            <button type="button" className="pick" aria-pressed={sel === i} onClick={reveal ? undefined : () => onPick?.(i)}>
              <span className="let">{LET[i]}</span>
              <span className="ct">
                {text}
                {reveal && i === q.a && (
                  <span className="mark">
                    <Icon name="check" plain />
                    Correct answer
                  </span>
                )}
                {reveal && i !== q.a && sel === i && (
                  <span className="mark">
                    <Icon name="cross" plain />
                    Your answer
                  </span>
                )}
                {reveal && q.w[i] && (
                  <span className="why">
                    <b>Why not:</b> {q.w[i]}
                  </span>
                )}
              </span>
            </button>
            {!reveal && !noOut && (
              <button type="button" className="x" aria-label={`Cross out ${LET[i]}`} data-tip={`Cross out ${LET[i]} (Shift+${LET[i]})`} onClick={() => onStrike?.(i)}>
                <Icon name="strike" />
              </button>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function Explanation({ q, sel }: { q: Question; sel: number | null }) {
  const skipped = sel == null || sel < 0
  const ok = sel === q.a
  const head = skipped ? `Skipped. The answer is ${LET[q.a]}.` : ok ? 'Correct.' : `Not quite. The answer is ${LET[q.a]}.`
  return (
    <div className={'fb ' + (ok ? 'ok' : 'no')}>
      <div className="h">
        <Icon name={ok ? 'check' : 'cross'} plain />
        {head}
      </div>
      {!skipped && !ok && q.w[sel] && (
        <p className="fbwhy">
          <b>Why {LET[sel]} doesn’t work:</b> {q.w[sel]}
        </p>
      )}
      <p className="fbwhy">
        <b>Why {LET[q.a]} is right:</b> {q.x}
      </p>
      <p className="tip">
        <b>{typeName(q.t)}.</b> {TYPES[q.t].tip}
      </p>
    </div>
  )
}

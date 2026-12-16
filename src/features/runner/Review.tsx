import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Overlays, type ReviewItem } from '../../components/overlays'
import { Choices, DiffDots, Explanation, Html } from '../../components/question'
import { WhyMissed } from '../../components/WhyMissed'
import { useKeys } from '../../hooks'
import { Bank } from '../../lib/bank'
import { stimHTML, stimKey } from '../../lib/render'
import { typeName } from '../../lib/taxonomy'
import { mmss } from '../../lib/util'

/** Step through answered questions with the answer and explanations showing. */
export function Review({ id, items, title, start = 0 }: { id: number; items: ReviewItem[]; title: string; start?: number }) {
  const [i, setI] = useState(start)
  const stimRef = useRef<HTMLElement>(null)
  const qRef = useRef<HTMLElement>(null)
  const it = items[i]
  const q = it ? Bank.byId[it.id] : undefined
  const key = q ? stimKey(q) : ''
  useEffect(() => {
    stimRef.current?.scrollTo(0, 0)
  }, [key])
  useEffect(() => {
    qRef.current?.scrollTo(0, 0)
  }, [i])
  const go = (d: number) => setI((x) => Math.min(items.length - 1, Math.max(0, x + d)))
  const close = () => Overlays.close(id)
  useKeys((e) => {
    if (e.key === 'ArrowLeft') go(-1)
    else if (e.key === 'ArrowRight') go(1)
    else if (e.key === 'Escape') close()
  })
  if (!q || !it) return null
  const ch = it.ch ?? -1
  return (
    <div className="run" role="dialog" aria-label="Review">
      <div className="run-top">
        <div className="ttl">
          <b>{title}</b>
          <span>{it.label}</span>
        </div>
        <div className="mid">
          <button className="btn sm" disabled={i === 0} onClick={() => go(-1)}>
            <Icon name="left" />
            Previous
          </button>
          <span className="small tnum">
            {i + 1} of {items.length}
          </span>
          <button className="btn sm" disabled={i === items.length - 1} onClick={() => go(1)}>
            Next
            <Icon name="right" />
          </button>
        </div>
        <div className="right">
          <button className="btn sm" onClick={close}>
            Close
          </button>
        </div>
      </div>
      <div className="qgrid">
        <section className="stim" ref={stimRef}>
          <Html className="reading" html={stimHTML(q)} />
        </section>
        <section className="qpane" ref={qRef}>
          <div className="qmeta">
            <span className="tag">{typeName(q.t)}</span>
            <DiffDots d={q.d} />
            {it.sec != null && (
              <span className="tag" data-tip="Time you spent">
                {mmss(it.sec)}
              </span>
            )}
          </div>
          <div className="stem">{q.q}</div>
          <Choices q={q} sel={ch < 0 ? null : ch} reveal />
          <Explanation q={q} sel={ch} />
          {ch >= 0 && ch !== q.a && <WhyMissed qid={q.id} />}
        </section>
      </div>
    </div>
  )
}

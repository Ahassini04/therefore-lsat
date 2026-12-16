import { useEffect, useRef, useState } from 'react'
import { ask } from '../../components/notify'
import { Overlays, type Res } from '../../components/overlays'
import { Choices, DiffDots, Explanation, Html } from '../../components/question'
import { WhyMissed } from '../../components/WhyMissed'
import { keyChoice, useKeys, useNow } from '../../hooks'
import { Bank } from '../../lib/bank'
import { logAnswer } from '../../lib/log'
import { stimHTML, stimKey } from '../../lib/render'
import { Settings } from '../../lib/settings'
import { typeName } from '../../lib/taxonomy'
import { mmss } from '../../lib/util'

interface Props {
  id: number
  title: string
  sub?: string
  ids: string[]
  again?: () => void
}

/** Practice with feedback: answer, check, read why every choice is right or wrong. */
export function Learn({ id, title, sub, ids, again }: Props) {
  const [i, setI] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [out, setOut] = useState<number[]>([])
  const [reveal, setReveal] = useState(false)
  const [t0, setT0] = useState(() => Date.now())
  const [sec, setSec] = useState(0)
  const [res, setRes] = useState<Res[]>([])
  const now = useNow(1000, !reveal)
  const stimRef = useRef<HTMLElement>(null)
  const qRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)

  const q = Bank.byId[ids[i]]
  const key = q ? stimKey(q) : ''
  useEffect(() => {
    stimRef.current?.scrollTo(0, 0)
  }, [key])
  useEffect(() => {
    qRef.current?.scrollTo(0, 0)
    if (innerWidth <= 860) gridRef.current?.scrollTo(0, 0)
  }, [i])
  useEffect(() => {
    if (reveal && innerWidth > 860) qRef.current?.querySelector('.fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [reveal])

  const finish = (list: Res[]) => Overlays.replace(id, { kind: 'sessionResult', title, sub, res: list, again })
  const choose = (k: number) => !reveal && setSel((s) => (s === k ? null : k))
  const strike = (k: number) => !reveal && setOut((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]))
  const check = (skip: boolean) => {
    if (reveal || (!skip && sel == null)) return
    const ch = skip || sel == null ? -1 : sel
    const s = (Date.now() - t0) / 1000
    if (skip) setSel(null)
    setReveal(true)
    setSec(s)
    logAnswer(q.id, 'p', ch, ch === q.a, s)
    setRes((r) => [...r, { id: q.id, ch, ok: ch === q.a, sec: s }])
  }
  const next = () => {
    if (i + 1 >= ids.length) return finish(res)
    setI(i + 1)
    setSel(null)
    setOut([])
    setReveal(false)
    setT0(Date.now())
    setSec(0)
  }
  const end = async () => {
    if (res.length && !(await ask('End this set?', 'Your answers so far are saved and count toward your stats.', 'End set', 'Keep going'))) return
    if (res.length) finish(res)
    else Overlays.close(id)
  }

  useKeys((e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (reveal) next()
      else check(false)
      return
    }
    if (e.key === 'Escape') return void end()
    const k = keyChoice(e)
    if (k < 0) return
    e.preventDefault()
    if (e.shiftKey) strike(k)
    else choose(k)
  })

  if (!q) return null
  const pace = reveal ? sec : Math.max(0, (now - t0) / 1000)
  const showType = Settings.get().showType || reveal
  const last = i + 1 >= ids.length
  return (
    <div className="run" role="dialog" aria-label="Practice">
      <div className="run-top">
        <div className="ttl">
          <b>{title}</b>
          <span>{sub}</span>
        </div>
        <div className="mid">
          <span className="small tnum">
            Question {i + 1} of {ids.length}
          </span>
          <div className="meter">
            <i style={{ width: `${(100 * i) / ids.length}%` }} />
          </div>
        </div>
        <div className="right">
          <span className={'pace' + (q.k === 'lr' && pace > 85 ? ' over' : '')} data-tip="Time on this question. Test pace is about 1:25.">
            {mmss(pace)}
          </span>
          <button className="btn sm" onClick={end}>
            End
          </button>
        </div>
      </div>
      <div className="qgrid" ref={gridRef}>
        <section className="stim" ref={stimRef}>
          <Html className="reading" html={stimHTML(q)} />
        </section>
        <section className="qpane" ref={qRef}>
          <div className="qmeta">
            {showType && <span className="tag">{typeName(q.t)}</span>}
            <DiffDots d={q.d} />
          </div>
          <div className="stem">{q.q}</div>
          <Choices q={q} sel={sel} out={out} reveal={reveal} onPick={choose} onStrike={strike} />
          {reveal && <Explanation q={q} sel={sel} />}
          {reveal && sel !== q.a && <WhyMissed qid={q.id} />}
          <div className="acts">
            {reveal ? (
              <>
                <button className="btn pri" onClick={next}>
                  {last ? 'See results' : 'Next question'}
                </button>
                <span className="keys">Enter to continue</span>
              </>
            ) : (
              <>
                <button className="btn pri" disabled={sel == null} onClick={() => check(false)}>
                  Check answer
                </button>
                <button className="btn ghost" onClick={() => check(true)}>
                  Show answer
                </button>
                <span className="keys">A–E to choose · Enter to check</span>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

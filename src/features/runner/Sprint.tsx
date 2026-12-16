import { useEffect, useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { ask, flashResult } from '../../components/notify'
import { Overlays } from '../../components/overlays'
import { Choices, Html } from '../../components/question'
import { keyChoice, useKeys, useNow } from '../../hooks'
import { Bank } from '../../lib/bank'
import { Daily, SPRINT_MS, sprintScore, type DailyRecord } from '../../lib/daily'
import { logAnswer } from '../../lib/log'
import { stimHTML, stimKey } from '../../lib/render'
import { fmtDay, mmss } from '../../lib/util'

type Answer = DailyRecord['a'][number]

interface Props {
  id: number
  /** the day for a daily sprint; null for an unranked speed round */
  day: string | null
  ids: string[]
  start: number
  a?: Answer[]
}

/** Five minutes on the clock: as many right as possible. No feedback beyond right or wrong until the end. */
export function Sprint({ id, day, ids, start, a }: Props) {
  const ends = start + SPRINT_MS
  const [ans, setAns] = useState<Answer[]>(() => (a ?? []).slice())
  const [sel, setSel] = useState<number | null>(null)
  const [out, setOut] = useState<number[]>([])
  const [t0, setT0] = useState(() => Date.now())
  const done = useRef(false)
  const now = useNow(250)
  const stimRef = useRef<HTMLElement>(null)
  const qRef = useRef<HTMLElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const i = ans.length
  const q = Bank.byId[ids[i]]
  const key = q ? stimKey(q) : ''

  const finish = (list: Answer[]) => {
    if (done.current) return
    done.current = true
    const sc = list.filter((x) => x[2]).length
    const at = list.filter((x) => x[1] >= 0).length
    let prevBest = 0
    if (day) {
      prevBest = Daily.best(day)
      const rec = Daily.get(day)
      if (rec) Daily.put(day, { ...rec, a: list, sc, at, done: true, e: Date.now() })
    }
    const res = list.map((x) => ({ id: ids[x[0]], ch: x[1], ok: !!x[2], sec: x[3] }))
    Overlays.replace(id, { kind: 'sprintResult', day, score: sprintScore(list, ids.length, (ends - Date.now()) / 1000), res, prevBest })
  }

  // time up, or every question answered (also covers reopening a finished sprint)
  useEffect(() => {
    if (!done.current && (now >= ends || i >= ids.length)) finish(ans)
  })

  useEffect(() => {
    stimRef.current?.scrollTo(0, 0)
  }, [key])
  useEffect(() => {
    qRef.current?.scrollTo(0, 0)
    if (innerWidth <= 860) gridRef.current?.scrollTo(0, 0)
  }, [i])

  const record = (ch: number) => {
    if (done.current || !q) return
    const ok = ch === q.a
    const sec = (Date.now() - t0) / 1000
    const list: Answer[] = [...ans, [i, ch, ok ? 1 : 0, Math.round(sec)]]
    logAnswer(q.id, day ? 'd' : 's', ch, ok, sec)
    if (day) {
      const rec = Daily.get(day)
      if (rec) Daily.put(day, { ...rec, a: list })
    }
    if (ch >= 0) flashResult(ok)
    setAns(list)
    setSel(null)
    setOut([])
    setT0(Date.now())
  }
  const strike = (k: number) => setOut((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]))
  const leave = async () => {
    const ok = day
      ? await ask('Leave the sprint?', 'The clock keeps running while you are away. You can come back to it from the Today page until time is up.', 'Leave', 'Stay')
      : await ask('Leave the speed round?', 'Speed rounds aren’t saved, so this one ends here. Your answers so far still count toward your stats.', 'Leave', 'Stay')
    if (ok) {
      done.current = true
      Overlays.close(id)
    }
  }

  useKeys((e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (sel != null) record(sel)
      return
    }
    const k = keyChoice(e)
    if (k < 0) return
    e.preventDefault()
    if (e.shiftKey) strike(k)
    else setSel(k)
  })

  const left = ends - now
  const right = ans.filter((x) => x[2]).length
  return (
    <div className="run" role="dialog" aria-label={day ? 'Daily sprint' : 'Speed round'}>
      <div className="run-top">
        <div className="ttl">
          <b>{day ? 'Daily sprint' : 'Speed round'}</b>
          <span>{day ? fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Unranked practice'}</span>
        </div>
        <div className="mid">
          <div className="dots">
            {ans.map((x, j) =>
              x[1] < 0 ? (
                <i key={j} className="sk" data-tip="Skipped">
                  <Icon name="dash" plain />
                </i>
              ) : x[2] ? (
                <i key={j} className="ok" data-tip="Right">
                  <Icon name="check" plain />
                </i>
              ) : (
                <i key={j} className="no" data-tip="Wrong">
                  <Icon name="cross" plain />
                </i>
              ),
            )}
            <i className="cur" data-tip="Current question" />
            <span className="small tnum" style={{ marginLeft: 6 }}>
              {right} right
            </span>
          </div>
        </div>
        <div className="right">
          <span className={'clock big' + (left < 30000 ? ' warn' : '')} aria-live="off">
            {mmss(Math.ceil(left / 1000))}
          </span>
          <button className="btn sm" onClick={leave}>
            Leave
          </button>
        </div>
      </div>
      {q && (
        <div className="qgrid" ref={gridRef}>
          <section className="stim" ref={stimRef}>
            <Html className="reading" html={stimHTML(q)} />
          </section>
          <section className="qpane" ref={qRef}>
            <div className="qmeta">
              <span className="tag">Question {i + 1}</span>
            </div>
            <div className="stem">{q.q}</div>
            <Choices q={q} sel={sel} out={out} onPick={setSel} onStrike={strike} />
            <div className="acts">
              <button className="btn pri" disabled={sel == null} onClick={() => sel != null && record(sel)}>
                Submit
              </button>
              <button className="btn ghost" onClick={() => record(-1)}>
                Skip
              </button>
              <span className="keys">A–E, then Enter</span>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

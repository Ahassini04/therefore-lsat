/**
 * The test simulator, laid out like the digital LSAT: passage on the left, question on the right,
 * toolbar with highlighter / eraser / text size / directions / timer, question bar along the bottom.
 */
import { Fragment, useEffect, useReducer, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { Dialog } from '../../components/Dialog'
import { Icon } from '../../components/Icon'
import { ask } from '../../components/notify'
import { Overlays } from '../../components/overlays'
import { Choices, Html } from '../../components/question'
import { keyChoice, useKeys, useNow } from '../../hooks'
import { Bank } from '../../lib/bank'
import { BREAK_MIN, SECTION_MIN, clearExam, directionsFor, examReducer, finishExam, loadExam, saveExam, type ExamState } from '../../lib/exam'
import { highlightSelection, selectionRoot, unwrapMark } from '../../lib/highlight'
import { stimHTML, stimKey } from '../../lib/render'
import { TEXT_SIZES } from '../../lib/settings'
import { SECTION_NAME } from '../../lib/taxonomy'
import { LET, esc, mmss } from '../../lib/util'

const WARN_MS = 5 * 60000

export function Exam({ id }: { id: number }) {
  const [initial] = useState(loadExam)
  useEffect(() => {
    if (!initial) Overlays.close(id)
  }, [initial, id])
  return initial ? <ExamRunner id={id} initial={initial} /> : null
}

function ExamRunner({ id, initial }: { id: number; initial: ExamState }) {
  const [s, dispatch] = useReducer(examReducer, initial)
  const [gridOpen, setGridOpen] = useState(false)
  const [dirsOpen, setDirsOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const stimRef = useRef<HTMLElement>(null)
  const qRef = useRef<HTMLElement>(null)
  const bubsRef = useRef<HTMLDivElement>(null)
  const timed = s.phase === 'sec' || s.phase === 'break'
  const now = useNow(500, timed)
  // never show more than the full section or break, even for the instant before the clock catches up
  const left = Math.min(s.ends - now, s.phase === 'break' ? BREAK_MIN * 60000 : (s.secs[s.si]?.min ?? SECTION_MIN) * 60000)
  const x = s.secs[s.si]

  // save every change; hand over to the results when the last section ends
  useEffect(() => {
    if (s.phase === 'done') Overlays.replace(id, { kind: 'testResult', rec: finishExam(s) })
    else saveExam(s)
  }, [s, id])

  // the clock: end the section or the break when time runs out, warn at five minutes
  useEffect(() => {
    if (s.phase === 'sec') {
      if (left <= 0) dispatch({ type: 'endSection', now: Date.now(), auto: true })
      else if (left <= WARN_MS && !s.warned && x.min > 6) dispatch({ type: 'warned' })
    } else if (s.phase === 'break' && left <= 0) dispatch({ type: 'endBreak' })
  }, [left, s.phase, s.warned, x.min])

  const q = s.phase === 'sec' ? Bank.byId[x.qs[s.qi]] : undefined
  const key = q ? stimKey(q) : ''
  useEffect(() => {
    stimRef.current?.scrollTo(0, 0)
  }, [key])
  useEffect(() => {
    qRef.current?.scrollTo(0, 0)
    bubsRef.current?.querySelector('.cur')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [s.si, s.qi])

  const go = (i: number) => dispatch({ type: 'go', i, now: Date.now() })
  const quit = async () => {
    const done = s.secs.reduce((n, sec) => n + sec.ans.filter((a) => a >= 0).length, 0)
    if (!(await ask('Quit this test?', 'You can stop now, but the test ends for good: it can’t be resumed later.', 'Quit test', 'Keep going', true))) return
    const lost = done
      ? `${done === 1 ? 'Your one answer' : `All ${done} of your answers`} will be thrown away. Nothing from this test counts toward your stats or score history.`
      : 'Nothing from this test will be saved.'
    if (!(await ask('Are you sure?', lost, 'Yes, quit and discard', 'Go back to the test', true))) return
    clearExam()
    Overlays.close(id)
  }
  const confirmEnd = async () => {
    const un = x.ans.filter((a) => a < 0).length
    const body = `${un ? `You have ${un} unanswered question${un > 1 ? 's' : ''}. ` : ''}You can’t come back to this section once it ends.`
    if (await ask('End this section?', body, 'End section', 'Go back')) dispatch({ type: 'endSection', now: Date.now(), auto: false })
  }

  useKeys(
    (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        go(s.qi + 1)
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        go(s.qi - 1)
      } else if ((e.key === 'f' || e.key === 'F') && !e.shiftKey) dispatch({ type: 'flag' })
      else {
        const k = keyChoice(e)
        if (k < 0) return
        e.preventDefault()
        dispatch(e.shiftKey ? { type: 'strike', i: k } : { type: 'answer', i: k })
      }
    },
    s.phase === 'sec',
  )

  const onPointerUp = (e: PointerEvent) => {
    if (s.phase !== 'sec' || s.tool !== 'hl') return
    const target = e.target
    setTimeout(() => {
      const el = root.current && selectionRoot(root.current, target)
      if (el?.dataset.key && highlightSelection(el, s.color)) dispatch({ type: 'highlight', key: el.dataset.key, html: el.innerHTML })
    }, 0)
  }
  const onClick = (e: MouseEvent) => {
    if (s.phase !== 'sec' || s.tool !== 'erase') return
    const m = (e.target as Element).closest<HTMLElement>('mark.hl')
    if (!m) return
    const el = unwrapMark(m)
    if (el?.dataset.key) dispatch({ type: 'highlight', key: el.dataset.key, html: el.innerHTML })
  }

  const style = { '--qs': TEXT_SIZES[s.size] ?? TEXT_SIZES[1] } as CSSProperties

  if (s.phase !== 'sec' || !q) {
    return (
      <div className="ex" role="dialog" aria-label="Timed test" style={style}>
        <div className="ex-top">
          <div className="ex-sec">
            <b>{s.title}</b>
            <span>{s.secs.length > 1 ? `${s.secs.length} sections` : SECTION_NAME[s.secs[0].kind]}</span>
          </div>
          <div />
          <div className="ex-time">
            <button className="tool" onClick={quit}>
              <Icon name="close" />
              <span className="lbl">Quit</span>
            </button>
          </div>
        </div>
        <div className="screen" style={{ gridRow: '2/4' }}>
          {s.phase === 'intro' && <Intro s={s} onBegin={() => dispatch({ type: 'begin' })} onQuit={quit} />}
          {s.phase === 'dir' && (
            <div className="inner">
              {s.note && <p className="note">{s.note}</p>}
              <p className="sub">
                Section {s.si + 1} of {s.secs.length}
              </p>
              <h1>{SECTION_NAME[x.kind]}</h1>
              <p className="lead">
                {x.qs.length} questions · {x.min} minutes
              </p>
              <div className="directions">
                {directionsFor(x.kind).map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </div>
              <div className="btns">
                <button className="btn pri big" autoFocus onClick={() => dispatch({ type: 'startSection', now: Date.now() })}>
                  Start section
                </button>
              </div>
            </div>
          )}
          {s.phase === 'break' && (
            <div className="inner" style={{ textAlign: 'center', justifyItems: 'center' }}>
              <p className="sub">Intermission</p>
              <div className="bigtime">{mmss(Math.ceil(left / 1000))}</div>
              <p className="lead">Stand up, stretch, get some water. Section {s.si + 1} starts when the timer runs out, or now if you’re ready.</p>
              <div className="btns">
                <button className="btn pri big" onClick={() => dispatch({ type: 'endBreak' })}>
                  Resume now
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  const sk = 's:' + q.id
  const flagged = !!x.fl[s.qi]
  const lastQ = s.qi === x.qs.length - 1
  const notice = s.warned && left <= WARN_MS && left > WARN_MS - 6000
  return (
    <div className="ex" role="dialog" aria-label="Timed test" style={style} data-tool={s.tool ?? ''} ref={root} onPointerUp={onPointerUp} onClick={onClick}>
      <div className="ex-top">
        <div className="ex-sec">
          <b>
            Section {s.si + 1} of {s.secs.length}
          </b>
          <span>{SECTION_NAME[x.kind]}</span>
        </div>
        <div className="ex-tools">
          <button className="tool" aria-pressed={s.tool === 'hl'} data-tip="Highlighter" onClick={() => dispatch({ type: 'tool', tool: 'hl' })}>
            <Icon name="pen" />
            <span className="lbl">Highlight</span>
          </button>
          {[1, 2, 3].map((c) => (
            <button
              key={c}
              className={'sw c' + c}
              aria-pressed={s.tool === 'hl' && s.color === c}
              aria-label={['Yellow', 'Blue', 'Pink'][c - 1] + ' highlighter'}
              onClick={() => dispatch({ type: 'color', color: c })}
            />
          ))}
          <button className="tool" aria-pressed={s.tool === 'erase'} data-tip="Remove highlights" onClick={() => dispatch({ type: 'tool', tool: 'erase' })}>
            <Icon name="erase" />
            <span className="lbl">Erase</span>
          </button>
          <span className="vsep" />
          <button className="tool" aria-label="Smaller text" data-tip="Smaller text" onClick={() => dispatch({ type: 'size', delta: -1 })}>
            A−
          </button>
          <button className="tool" aria-label="Larger text" data-tip="Larger text" onClick={() => dispatch({ type: 'size', delta: 1 })}>
            A+
          </button>
          <span className="vsep" />
          <button className="tool" onClick={() => setDirsOpen(true)}>
            <Icon name="dirs" />
            <span className="lbl">Directions</span>
          </button>
        </div>
        <div className="ex-time">
          <span className={'clock' + (left < WARN_MS ? ' warn' : '')} role="timer">
            {s.hide ? '' : mmss(Math.ceil(left / 1000))}
          </span>
          <button className="tool" onClick={() => dispatch({ type: 'hide' })}>
            <Icon name="eye" />
            <span className="lbl">{s.hide ? 'Show time' : 'Hide time'}</span>
          </button>
          <button className="tool" onClick={quit} data-tip="Quit the test">
            <Icon name="close" />
            <span className="lbl">Quit</span>
          </button>
        </div>
      </div>
      <div className="ex-body">
        <section className="stim" ref={stimRef}>
          <Html className="reading hlroot" dataKey={key} html={s.hl[key] ?? stimHTML(q)} />
        </section>
        <section className="qpane" ref={qRef}>
          <div className="ex-qhead">
            <b>Question {s.qi + 1}</b>
            <button className="tool flagbtn" aria-pressed={flagged} onClick={() => dispatch({ type: 'flag' })}>
              <Icon name="flag" />
              <span>{flagged ? 'Flagged' : 'Flag'}</span>
            </button>
          </div>
          <Html className="stem hlroot" dataKey={sk} html={s.hl[sk] ?? esc(q.q)} />
          <Choices
            q={q}
            sel={x.ans[s.qi] < 0 ? null : x.ans[s.qi]}
            out={x.out[s.qi]}
            onPick={(i) => dispatch({ type: 'answer', i })}
            onStrike={(i) => dispatch({ type: 'strike', i })}
          />
        </section>
      </div>
      <div className="ex-bot">
        <button className="tool" onClick={() => setGridOpen(true)}>
          <Icon name="grid" />
          <span className="lbl">Review</span>
        </button>
        <div className="bubbles" ref={bubsRef} role="navigation" aria-label="Questions">
          {x.qs.map((_, i) => (
            <button
              key={i}
              className={'bub' + (x.ans[i] >= 0 ? ' ans' : '') + (x.fl[i] ? ' fl' : '') + (i === s.qi ? ' cur' : '')}
              aria-label={`Question ${i + 1}${x.ans[i] >= 0 ? ', answered' : ''}${x.fl[i] ? ', flagged' : ''}`}
              aria-current={i === s.qi ? 'true' : undefined}
              onClick={() => go(i)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <button className="btn" disabled={s.qi === 0} onClick={() => go(s.qi - 1)}>
          <Icon name="left" />
          <span className="lbl">Back</span>
        </button>
        <button className="btn pri" onClick={() => (lastQ ? setGridOpen(true) : go(s.qi + 1))}>
          <span>{lastQ ? 'Review section' : 'Next'}</span>
          <Icon name="right" />
        </button>
      </div>
      {notice && (
        <div className="toast" role="alert">
          5 minutes remaining in this section
        </div>
      )}
      {gridOpen && (
        <Dialog wide onClose={() => setGridOpen(false)} label={`Section ${s.si + 1} review`}>
          <h2>Section {s.si + 1} review</h2>
          <p className="sub">
            {x.ans.filter((a) => a < 0).length} unanswered · {x.fl.filter(Boolean).length} flagged
            {s.hide ? '' : ` · ${mmss(left / 1000)} left`}
          </p>
          <div className="grid-q">
            {x.qs.map((_, i) => (
              <button
                key={i}
                className={'gq' + (x.ans[i] < 0 ? ' un' : '')}
                onClick={() => {
                  setGridOpen(false)
                  go(i)
                }}
              >
                <b>Question {i + 1}</b>
                <span>{x.ans[i] < 0 ? 'Unanswered' : 'Answered ' + LET[x.ans[i]]}</span>
                {x.fl[i] ? <span className="fl">Flagged</span> : null}
              </button>
            ))}
          </div>
          <div className="row">
            <button
              className="btn"
              style={{ marginRight: 'auto' }}
              onClick={() => {
                setGridOpen(false)
                quit()
              }}
            >
              Quit test
            </button>
            <button className="btn" data-close>
              Back to questions
            </button>
            <button
              className="btn ink"
              onClick={() => {
                setGridOpen(false)
                confirmEnd()
              }}
            >
              End section
            </button>
          </div>
        </Dialog>
      )}
      {dirsOpen && (
        <Dialog onClose={() => setDirsOpen(false)} label="Directions">
          <h2>Directions</h2>
          <div className="directions">
            {directionsFor(x.kind).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          <div className="row">
            <button className="btn pri" data-close>
              Close
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function Intro({ s, onBegin, onQuit }: { s: ExamState; onBegin: () => void; onQuit: () => void }) {
  const unscored = s.secs.some((x) => !x.scored)
  return (
    <div className="inner">
      <h1>Practice test</h1>
      <p className="lead">
        {s.secs.length} sections of {SECTION_MIN} minutes
        {s.secs.length > 2 ? ` with a ${BREAK_MIN}-minute break after the second` : ''}
        {unscored ? '. One section is unscored, as on the real test; you’ll find out which in your results' : ''}. Questions come from ones you haven’t
        seen yet whenever possible.
      </p>
      <div className="steps">
        {s.secs.map((x, i) => (
          <Fragment key={i}>
            <div className="step">
              <span className="k">Section {i + 1}</span>
              <span className="s">
                {x.min} minutes · {x.qs.length} questions
              </span>
              <span className="s">Type shown when it starts</span>
            </div>
            {s.kind === 'full' && i === 1 && s.secs.length > 2 && (
              <div className="step">
                <span className="k">Intermission</span>
                <span className="s">{BREAK_MIN} minutes</span>
                <span />
              </div>
            )}
          </Fragment>
        ))}
      </div>
      <h2>Tools</h2>
      <div className="rows" style={{ gap: 8 }}>
        <p>
          <b>Highlighter.</b> Choose a colour, then drag across text in the passage or question.
        </p>
        <p>
          <b>Eraser.</b> Turn it on, then click a highlight to remove it.
        </p>
        <p>
          <b>Cross out.</b> The struck-through S beside each answer greys it out (or press Shift and the letter).
        </p>
        <p>
          <b>Flag.</b> Marks a question to revisit. Flags show in the question bar along the bottom.
        </p>
        <p>
          <b>Keys.</b> A–E answer, ← and → move between questions, F flags.
        </p>
      </div>
      <p className="note">The clock keeps running if you close the page, like the real test. Open the site again to pick up where you were.</p>
      <div className="btns">
        <button className="btn pri big" autoFocus onClick={onBegin}>
          Begin test
        </button>
        <button className="btn" onClick={onQuit}>
          Not now
        </button>
      </div>
    </div>
  )
}

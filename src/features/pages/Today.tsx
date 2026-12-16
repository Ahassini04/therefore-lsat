import { drill, reviewDaily, reviewDue, smartSet, speedRound, startDaily, startExam } from '../../actions'
import { Heatmap } from '../../components/charts'
import { ScoreInfo } from '../../components/ScoreInfo'
import { useNow, useStoreVersion } from '../../hooks'
import { Daily, SPRINT_MS } from '../../lib/daily'
import { Prefs } from '../../lib/settings'
import { focusTypes, getStats } from '../../lib/stats'
import { typeName } from '../../lib/taxonomy'
import { addDays, dayKey, dur, fmtDay, mmss, parseDay, plural } from '../../lib/util'
import { Link } from 'react-router'

export function Today() {
  useStoreVersion()
  const S = getStats()
  const k = dayKey()
  const rec = Daily.get(k)
  const done = Daily.history().filter((r) => r.done)
  const best = Daily.best()
  const streak = Daily.streak()
  const now = useNow(1000, !!rec)
  const running = !!rec && !rec.done && Daily.left(rec, now) > 0
  const last7 = done.filter((r) => r.k > addDays(k, -7))
  const avg7 = last7.length ? Math.round(last7.reduce((s, r) => s + Daily.points(r), 0) / last7.length) : '–'
  const midnight = +parseDay(addDays(k, 1))

  let action
  let face
  let cap
  if (!rec) {
    action = (
      <>
        <div className="btns">
          <button className="btn pri big" onClick={startDaily}>
            Start today’s sprint <span className="arr">→</span>
          </button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          The clock starts the moment you press start.
        </p>
      </>
    )
    face = '5:00'
    cap = 'on the clock'
  } else if (running) {
    action = (
      <>
        <div className="btns">
          <button className="btn pri big" onClick={startDaily}>
            Resume sprint <span className="arr">→</span>
          </button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          {plural(rec.a?.length ?? 0, 'question')} answered so far. The clock is still running.
        </p>
      </>
    )
    face = mmss(Math.ceil((rec.s + SPRINT_MS - now) / 1000))
    cap = 'left on today’s clock'
  } else {
    action = (
      <>
        <div className="btns">
          <button className="btn pri big" onClick={() => reviewDaily()}>
            Review today’s answers
          </button>
          <button className="btn big" onClick={speedRound}>
            Unranked speed round
          </button>
        </div>
        <p className="hint" style={{ marginTop: 12 }}>
          Next sprint unlocks in <b>{dur(midnight - now)}</b>.
        </p>
      </>
    )
    const p = Daily.points(rec)
    face = String(p)
    cap = `points today${p && p >= best ? ' · your best yet' : ''} · ${rec.sc ?? 0} right of ${rec.at ?? 0} answered`
  }

  const days = Array.from({ length: 14 }, (_, i) => addDays(k, i - 13)).map((d) => {
    const r = Daily.get(d)
    const v = r?.done ? (r.sc ?? 0) : null
    const p = r?.done ? Daily.points(r) : null
    const tip = `${fmtDay(d)}: ${v == null ? (r ? 'in progress' : 'no sprint') : `${p} points · ${v} right of ${r?.at ?? 0} answered`}`
    return { d, v, p, tip }
  })
  const lastTest = S.tests.filter((t) => t.kind === 'full').at(-1)
  const nd = S.rev.due.length
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="date">
              <span className="pno">p. {pageNo(k)}</span>
              <span>{new Date(now).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</span>
            </p>
            <h1>
              Daily sprint<span className="dot">.</span>
            </h1>
            <p className="lede">
              Five minutes, 15 Logical Reasoning questions. Right answers earn points, wrong ones cost a little, so be quick but careful. One attempt a day, and a fresh set unlocks at midnight.
            </p>
            {action}
            <dl className="hero-stats">
              <div>
                <dt>Best score</dt>
                <dd>{best}</dd>
              </div>
              <div>
                <dt>Day streak</dt>
                <dd>{streak}</dd>
              </div>
              <div>
                <dt>7-day average</dt>
                <dd>{avg7}</dd>
              </div>
              <div>
                <dt>Sprints done</dt>
                <dd>{done.length}</dd>
              </div>
            </dl>
            <ScoreInfo />
          </div>
          <div className="sheet" aria-label="Today’s sprint">
            <div>
              <div className="clockface">{face}</div>
              <p className="clockcap">{cap}</p>
            </div>
            <div className="dotweek" role="img" aria-label="Daily scores for the last 7 days">
              {days.slice(-7).map(({ d, v, p, tip }) => (
                <div key={d} className={'dw' + (d === k ? ' today' : '')} data-tip={tip}>
                  <span className="lab">{parseDay(d).toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2).toLowerCase()}</span>
                  <span className="pips">
                    {v == null ? <i className="none" /> : v === 0 ? <i className="zero" /> : Array.from({ length: Math.min(v, 20) }, (_, i) => <i key={i} />)}
                  </span>
                  <span className="n">{p ?? ''}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="wrap sect">
        <div className="cols">
          <article className="card">
            <div className="head">
              <h3>Mistakes to review</h3>
              <Link className="small" to="/stats#mistakes">
                Details
              </Link>
            </div>
            {nd ? (
              <div className="kpi" style={{ padding: 0 }}>
                <span className="v">{nd}</span>
                <span className="l">{nd === 1 ? 'question is' : 'questions are'} due back today</span>
              </div>
            ) : (
              <p className="sub">{S.rev.active ? 'Nothing due today.' : 'Nothing yet. Questions you miss will show up here.'}</p>
            )}
            <p className="small">
              Every question you miss comes back 2 days later, then a week after that. Get it right both times and it counts as fixed.
              {S.rev.tomorrow ? ` ${S.rev.tomorrow} due tomorrow.` : ''}
              {S.rev.fixed ? ` ${S.rev.fixed} fixed so far.` : ''}
            </p>
            {nd > 0 && (
              <button className="btn pri" style={{ justifySelf: 'start' }} onClick={reviewDue}>
                Review {Math.min(nd, 20)} now
              </button>
            )}
          </article>
          <article className="card">
            <div className="head">
              <h3>Focus next</h3>
              <Link className="small" to="/stats">
                All stats
              </Link>
            </div>
            <div className="focus">
              {focusTypes(3).map((r) => (
                <div key={r.t} className="fitem">
                  <span className="nm">{typeName(r.t)}</span>
                  <span className="why">{r.why}</span>
                  <button className="btn sm" onClick={() => drill(r.t)}>
                    Drill 10
                  </button>
                </div>
              ))}
            </div>
          </article>
          <article className="card">
            <div className="head">
              <h3>Score estimate</h3>
              {lastTest && <span className="small">Last test {lastTest.scaled}</span>}
            </div>
            {S.est ? (
              <div className="kpi" style={{ padding: 0 }}>
                <span className="v">
                  {S.est.score}
                  <small> ±{S.est.band}</small>
                </span>
                <span className="l">From {S.n} answers, weighted by how often each type appears on the test</span>
              </div>
            ) : (
              <>
                <p className="sub">Answer {plural(25 - S.n, 'more question')} to unlock a score estimate.</p>
                <div className="meter">
                  <i style={{ width: `${4 * S.n}%` }} />
                </div>
              </>
            )}
            <p className="small">Practice tests give the most reliable number. Untimed practice usually runs a few points high.</p>
          </article>
          <article className="card">
            <div className="head">
              <h3>Keep practicing</h3>
            </div>
            <div className="presets">
              <button className="preset" onClick={smartSet}>
                <b>Smart mix</b>
                <span>10 questions, weighted to weak spots</span>
              </button>
              <button className="preset" onClick={reviewDue} disabled={!nd}>
                <b>Review</b>
                <span>{nd ? plural(nd, 'missed question') + ' due' : 'Nothing due today'}</span>
              </button>
              <button className="preset" onClick={() => startExam('lr')}>
                <b>Timed section</b>
                <span>25 questions, 35 minutes</span>
              </button>
              <button className="preset" onClick={() => startExam('full')}>
                <b>Practice test</b>
                <span>{Prefs.unscored() ? 'Four sections, about 2h 30m' : 'Three sections, about 1h 55m'}</span>
              </button>
            </div>
          </article>
        </div>
      </section>
      <section className="wrap sect">
        <h2>Activity</h2>
        <p className="sub">Questions answered per day over the last six months · {S.n} in total.</p>
        <Heatmap days={S.day} />
      </section>
    </>
  )
}

/** Day of the year, shown as the binder's page number. */
function pageNo(k: string) {
  const d = parseDay(k)
  return Math.round((+d - +new Date(d.getFullYear(), 0, 0)) / 864e5)
}

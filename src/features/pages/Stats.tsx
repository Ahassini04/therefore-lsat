import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { drill, reviewDue } from '../../actions'
import { BarChart, Bars, Heatmap, LineChart, type BarRow } from '../../components/charts'
import { useStoreVersion } from '../../hooks'
import { Daily } from '../../lib/daily'
import { REVIEW_DAYS, WHY, WHY_CODES, Why } from '../../lib/review'
import { focusTypes, getStats, type StatsData, type TypeRow } from '../../lib/stats'
import { FAMS, TAGS, TYPES, typeName, type TagCode } from '../../lib/taxonomy'
import { accClass, addDays, dayKey, fmtDay, fmtTs, mmss, parseDay, pct, plural } from '../../lib/util'

const PACE = ['Under 45 seconds', '45 to 90 seconds', '90 seconds to 2:30', 'Over 2:30']
/** a Logical Reasoning question should take about this long on the real test */
const LR_PACE = 85

/** Right/answered over the `len` days ending `end` days ago. */
function windowAcc(S: StatsData, end: number, len: number) {
  const k = dayKey()
  let n = 0
  let c = 0
  for (let i = end; i < end + len; i++) {
    const d = S.day[addDays(k, -i)]
    if (d) {
      n += d.n
      c += d.c
    }
  }
  return { n, c, acc: n ? c / n : null }
}

/** Accuracy before and after the last ten answers of a type. */
function split(S: StatsData, r: TypeRow) {
  const xs = S.type[r.t]?.r ?? []
  const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0)
  return { before: mean(xs.slice(0, -10)), recent: mean(xs.slice(-10)) }
}

const signed = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '±') + Math.abs(Math.round(x))

const JUMP: [string, string][] = [
  ['weak', 'Weak spots'],
  ['mistakes', 'Mistakes'],
  ['progress', 'Progress'],
  ['types', 'All types'],
  ['patterns', 'Patterns'],
]

export function Stats() {
  useStoreVersion()
  const S = getStats()
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash])
  if (!S.n)
    return (
      <div className="wrap page">
        <div className="pagehead">
          <div>
            <h1>Stats</h1>
            <p>Your accuracy, pace and weak spots will show up here once you start answering.</p>
          </div>
        </div>
        <p className="empty">
          Nothing yet. Start with today’s sprint or a practice set. <Link to="/">Go to Today</Link>
        </p>
      </div>
    )

  const best = Daily.best()
  const full = S.tests.filter((t) => t.kind === 'full')

  // ---- this week against last week, and the weekly trend
  const wk = windowAcc(S, 0, 7)
  const prev = windowAcc(S, 7, 7)
  const weekDelta = wk.acc != null && prev.acc != null ? 100 * (wk.acc - prev.acc) : null
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const w = windowAcc(S, 7 * (7 - i), 7)
    const from = addDays(dayKey(), -7 * (7 - i) - 6)
    return { ...w, from }
  })
  while (weeks.length && !weeks[0].n) weeks.shift()
  const weekPts = weeks
    .filter((w) => w.n)
    .map((w) => ({ v: Math.round(100 * (w.acc ?? 0)), lab: fmtDay(w.from, { month: 'short', day: 'numeric' }), tip: `Week of ${fmtDay(w.from)}: ${pct(w.c, w.n)}% right of ${w.n}` }))
  const growth = weekPts.length > 1 ? weekPts[weekPts.length - 1].v - weekPts[0].v : null

  // ---- what to work on, and what is moving
  const focus = focusTypes(3)
  const moving = S.rows
    .filter((r) => r.trend != null)
    .map((r) => ({ r, ...split(S, r) }))
  const up = moving.filter((m) => m.recent - m.before >= 0.1).sort((a, b) => b.recent - b.before - (a.recent - a.before)).slice(0, 4)
  const down = moving.filter((m) => m.recent - m.before <= -0.1).sort((a, b) => a.recent - a.before - (b.recent - b.before)).slice(0, 4)
  const typeRows = S.rows.filter((r) => r.n).sort((a, b) => (a.acc ?? 0) - (b.acc ?? 0))

  // ---- mistakes: why they happen, and the review schedule
  const whyN = Why.counts()
  const tagged = WHY_CODES.reduce((s, c) => s + whyN[c], 0)
  const whyRows: BarRow[] = WHY_CODES.filter((c) => whyN[c])
    .sort((a, b) => whyN[b] - whyN[a])
    .map((c) => ({ nm: WHY[c].n, sub: WHY[c].d, v: whyN[c] / tagged, val: pct(whyN[c], tagged) + '%' }))
  const topWhy = WHY_CODES.filter((c) => whyN[c]).sort((a, b) => whyN[b] - whyN[a])[0]
  const R = S.rev

  // ---- deeper patterns, each with a one-line takeaway
  const tagRows: BarRow[] = (Object.keys(TAGS) as TagCode[])
    .filter((g) => S.tag[g])
    .map((g) => ({ nm: TAGS[g], sub: `${S.tag[g]!.n} answered`, v: S.tag[g]!.c / S.tag[g]!.n, val: pct(S.tag[g]!.c, S.tag[g]!.n) + '%' }))
    .sort((a, b) => a.v - b.v)
  const diffRows: BarRow[] = [1, 2, 3, 4, 5]
    .filter((d) => S.diff[d])
    .map((d) => ({ nm: `Level ${d}`, sub: `${S.diff[d].n} answered`, v: S.diff[d].c / S.diff[d].n, val: pct(S.diff[d].c, S.diff[d].n) + '%' }))
  const paceRows: BarRow[] = S.tb.map((b, i) => ({ nm: PACE[i], sub: `${b.n} answered`, v: b.n ? b.c / b.n : 0, val: b.n ? pct(b.c, b.n) + '%' : '–' }))
  const bestPace = S.tb.map((b, i) => ({ i, n: b.n, a: b.n ? b.c / b.n : 0 })).filter((b) => b.n >= 10).sort((a, b) => b.a - a.a)[0]
  const avgLR = S.lr.n ? S.lr.sec / S.lr.n : 0

  const k = dayKey()
  const daily = Array.from({ length: 30 }, (_, i) => addDays(k, i - 29)).map((d) => {
    const r = Daily.get(d)
    const v = r?.done ? Daily.points(r) : 0
    return {
      v,
      lab: parseDay(d).getDate() === 1 || d === addDays(k, -29) ? fmtDay(d, { month: 'short', day: 'numeric' }) : '',
      tip: `${fmtDay(d)}: ${r?.done ? `${v} points · ${r.sc ?? 0} right of ${r.at ?? 0} answered` : 'no sprint'}`,
      hot: !!r?.done && v === best && v > 0,
    }
  })

  // ---- the summary sentence at the top
  const summary: string[] = []
  if (wk.acc != null) summary.push(`This week you’re getting ${pct(wk.c, wk.n)}% right`)
  if (growth != null && Math.abs(growth) >= 3) summary.push(`${growth > 0 ? 'up' : 'down'} ${Math.abs(growth)} points since your first week`)
  const lead = summary.length ? summary.join(', ') + '.' : `You’ve answered ${S.n} questions so far.`
  const next = focus.length ? ` Biggest opportunity: ${focus.map((f) => typeName(f.t)).join(', ')}.` : ''

  return (
    <div className="wrap page stats">
      <div className="pagehead">
        <div>
          <h1>Stats</h1>
          <p className="lede">
            {lead}
            {next}
          </p>
        </div>
        <div className="btns">
          {R.due.length > 0 && (
            <button className="btn pri" onClick={reviewDue}>
              Review {plural(R.due.length, 'missed question')}
            </button>
          )}
        </div>
      </div>

      <div className="kpis">
        <div className="kpi">
          <span className="v accent">{S.est ? S.est.score : '–'}</span>
          <span className="l">{S.est ? `estimated score, give or take ${S.est.band}` : 'score estimate after 25 answers'}</span>
        </div>
        <div className="kpi">
          <span className="v">{wk.acc == null ? '–' : pct(wk.c, wk.n) + '%'}</span>
          <span className="l">
            right in the last 7 days
            {weekDelta != null && Math.round(weekDelta) !== 0 && <b className={weekDelta > 0 ? 'up' : 'down'}> {signed(weekDelta)} vs week before</b>}
          </span>
        </div>
        <div className="kpi">
          <span className="v">{full.length ? full[full.length - 1].scaled : '–'}</span>
          <span className="l">
            {full.length ? 'latest practice test' : 'no practice test yet'}
            {full.length > 1 && <b className={full[full.length - 1].scaled >= full[0].scaled ? 'up' : 'down'}> {signed(full[full.length - 1].scaled - full[0].scaled)} since first</b>}
          </span>
        </div>
        <div className="kpi">
          <span className="v">{R.fixed}</span>
          <span className="l">mistakes fixed · {R.active} still in review</span>
        </div>
      </div>

      <nav className="jump" aria-label="Sections of this page">
        {JUMP.map(([id, nm]) => (
          <a key={id} href={'#' + id}>
            {nm}
          </a>
        ))}
      </nav>

      <section className="sect" id="weak">
        <h2>Focus on these next</h2>
        <p className="sub">
          The question types costing you the most points on a real test. That depends on two things: how often you miss them, and how often they appear. Fixing one of these
          is worth more than polishing a type you already do well on.
        </p>
        <div className="focusgrid">
          {focus.map((f, i) => (
            <div key={f.t} className="fcard">
              <span className="rank">{i + 1}</span>
              <h3>{typeName(f.t)}</h3>
              <p className="ffam">{FAMS[TYPES[f.t].f].n}</p>
              {f.n >= 3 ? (
                <p className="why">
                  You get <b className={accClass(f.acc)}>{pct(f.c, f.n)}%</b> right ({f.c} of {f.n}). It shows up about {Math.round(TYPES[f.t].w)} times a test, so it costs you
                  about <b>{f.lost.toFixed(1)}</b> questions each time.
                </p>
              ) : (
                <p className="why">Not tried yet, and it appears about {Math.round(TYPES[f.t].w)} times a test.</p>
              )}
              <p className="tip">{TYPES[f.t].tip}</p>
              <button className="btn pri" onClick={() => drill(f.t)}>
                Practice 10
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="sect" id="mistakes">
        <h2>Your mistakes</h2>
        <p className="sub">
          Every question you miss comes back {REVIEW_DAYS[0]} days later, then {REVIEW_DAYS[1]} days after that. Get it right both times and it counts as fixed. After a
          miss, tag why it happened: the pattern tells you what to change.
        </p>
        <div className="card revstrip">
          <div className="pipe">
            <div>
              <span className="v">{R.due.length}</span>
              <span className="l">due today</span>
            </div>
            <div>
              <span className="v">{Math.max(0, R.week - R.due.length)}</span>
              <span className="l">due later this week</span>
            </div>
            <div>
              <span className="v">{R.active}</span>
              <span className="l">still in review</span>
            </div>
            <div>
              <span className="v up">{R.fixed}</span>
              <span className="l">fixed</span>
            </div>
            {R.due.length > 0 ? (
              <button className="btn pri" onClick={reviewDue}>
                Review {Math.min(R.due.length, 20)} now
              </button>
            ) : (
              <span className="small">{R.active ? `Nothing due today.${R.tomorrow ? ` ${R.tomorrow} due tomorrow.` : ''}` : 'Nothing in review yet.'}</span>
            )}
          </div>
          {R.active + R.fixed > 0 && (
            <div className="fixbar" data-tip={`${R.fixed} of ${R.active + R.fixed} missed questions fixed`}>
              <div className="meter">
                <i style={{ width: `${(100 * R.fixed) / (R.active + R.fixed)}%` }} />
              </div>
              <span className="small">
                {pct(R.fixed, R.active + R.fixed)}% of the questions you’ve missed are fixed
              </span>
            </div>
          )}
        </div>
        <div className="card whycard">
          <h3>Why you miss</h3>
          {tagged ? (
            <div className="whygrid">
              <div className="whyrows">
                {whyRows.map((w) => (
                  <div key={w.nm} className="wrow" data-tip={w.sub}>
                    <span className="nm">{w.nm}</span>
                    <div className="track">
                      <div className={'fill' + (w.nm === WHY[topWhy].n ? ' hot' : '')} style={{ width: `${100 * w.v}%` }} />
                    </div>
                    <span className="val">{w.val}</span>
                  </div>
                ))}
                <p className="small">From {tagged} tagged {tagged === 1 ? 'miss' : 'misses'}.</p>
              </div>
              <div className="whyfix">
                <span className="l">Your most common mistake</span>
                <b>{WHY[topWhy].n}</b>
                <p className="small">
                  {pct(whyN[topWhy], tagged)}% of tagged misses · {WHY[topWhy].d.toLowerCase()}
                </p>
                <p>
                  <b>Try this:</b> {WHY[topWhy].fix}
                </p>
              </div>
            </div>
          ) : (
            <p className="small">
              After a wrong answer in practice or review, pick a reason under “Why did you miss it?”. Once a few are tagged, this shows your most common kind of mistake and
              how to fix it.
            </p>
          )}
        </div>
      </section>

      <section className="sect cols" id="progress">
        <div>
          <h2>Are you improving?</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            {growth == null
              ? 'Your weekly accuracy shows up here after a second week of practice.'
              : growth > 0
                ? `Yes. Weekly accuracy is up ${growth} points since your first week.`
                : growth < 0
                  ? `Weekly accuracy is down ${-growth} points since your first week. Harder questions can do this; check the difficulty chart below.`
                  : 'Weekly accuracy is flat so far.'}
          </p>
          {weekPts.length > 1 ? <LineChart pts={weekPts} lo={0} hi={100} label="Percent right each week" /> : <p className="empty">Keep going: one more week to show a trend.</p>}
          <p className="small">Percent right each week, across everything you answered.</p>
        </div>
        <div>
          <h2>Practice tests</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            {full.length
              ? `${plural(full.length, 'full test')} · latest ${full[full.length - 1].scaled} · best ${Math.max(...full.map((t) => t.scaled))}. The most reliable measure of where you are.`
              : 'The most reliable measure of where you are.'}
          </p>
          {full.length > 1 ? (
            <LineChart label="Practice test scores" pts={full.map((t, i) => ({ v: t.scaled, lab: fmtTs(t.at), tip: `Test ${i + 1}, ${fmtTs(t.at)}: ${t.scaled}` }))} />
          ) : (
            <p className="empty">
              {full.length ? 'Take another to see a trend.' : 'Take one to get a score on the 120–180 scale.'} <Link to="/tests">Go to Tests</Link>
            </p>
          )}
        </div>
      </section>

      <section className="sect">
        <h2>What’s changing</h2>
        <p className="sub">Your last 10 answers of each type compared with the ones before. Types need about 15 answers before they show up here.</p>
        <div className="cols moves">
          <div>
            <h3 className="up">Getting better</h3>
            {up.length ? (
              up.map((m) => (
                <button key={m.r.t} className="move" onClick={() => drill(m.r.t)}>
                  <span>{typeName(m.r.t)}</span>
                  <span className="ft">
                    {Math.round(100 * m.before)}% → <b className="up">{Math.round(100 * m.recent)}%</b>
                  </span>
                </button>
              ))
            ) : (
              <p className="empty">Nothing has clearly improved yet.</p>
            )}
          </div>
          <div>
            <h3 className="down">Slipping</h3>
            {down.length ? (
              down.map((m) => (
                <button key={m.r.t} className="move" onClick={() => drill(m.r.t)}>
                  <span>{typeName(m.r.t)}</span>
                  <span className="ft">
                    {Math.round(100 * m.before)}% → <b className="down">{Math.round(100 * m.recent)}%</b>
                  </span>
                </button>
              ))
            ) : (
              <p className="empty">Nothing is slipping. Nice.</p>
            )}
          </div>
        </div>
      </section>

      <section className="sect cols">
        <div>
          <h2>Daily sprint</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            Sprint points each day, last 30 days. Your best is in red.
          </p>
          <BarChart data={daily} label="Daily sprint scores, last 30 days" />
        </div>
        <div>
          <h2>Activity</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            {S.n} answers since {fmtTs(S.first, { month: 'long', day: 'numeric' })}. Questions per day, last six months.
          </p>
          <Heatmap days={S.day} />
        </div>
      </section>

      <section className="sect" id="types">
        <h2>Every question type</h2>
        <p className="sub">
          Weakest first. <span className="acc-good">Green</span> is 75% or better, <span className="acc-mid">amber</span> 55–74%, <span className="acc-bad">red</span> below
          55%. Aim for about {mmss(LR_PACE)} per Logical Reasoning question. Click a row to practise that type.
        </p>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Question type</th>
                <th>Right</th>
                <th className="n">Answered</th>
                <th className="n">Recent change</th>
                <th className="n">Time each</th>
              </tr>
            </thead>
            <tbody>
              {typeRows.map((r) => {
                const a = r.c / r.n
                const slow = TYPES[r.t].f !== 'rc' && r.sec > LR_PACE * 1.2
                return (
                  <tr key={r.t} className="click" onClick={() => drill(r.t)} data-tip={`Practise ${typeName(r.t)}`}>
                    <td data-l="Type">
                      {typeName(r.t)}
                      <div className="small">{FAMS[TYPES[r.t].f].n}</div>
                    </td>
                    <td data-l="Right">
                      <span className="mini">
                        <i style={{ width: `${Math.round(100 * a)}%` }} />
                      </span>
                      <b className={accClass(a)}>{Math.round(100 * a)}%</b>
                    </td>
                    <td className="n" data-l="Answered">
                      {r.n}
                    </td>
                    <td className="n" data-l="Recent change">
                      {r.trend == null ? <span className="small">needs more</span> : <b className={r.trend > 0.05 ? 'up' : r.trend < -0.05 ? 'down' : ''}>{signed(100 * r.trend)}</b>}
                    </td>
                    <td className="n" data-l="Time each">
                      {mmss(r.sec)}
                      {slow && <span className="tag bad slow">slow</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sect" id="patterns">
        <h2>Deeper patterns</h2>
        <p className="sub">Weak spots that cut across question types.</p>
        <div className="cols">
          <div>
            <h3>Kinds of reasoning</h3>
            <p className="take">{tagRows.length ? `Hardest for you: ${tagRows[0].nm.toLowerCase()} (${tagRows[0].val}).` : 'Answer a few more questions.'}</p>
            {tagRows.length > 0 && <Bars rows={tagRows} />}
          </div>
          <div>
            <h3>Difficulty</h3>
            <p className="take">
              {diffRows.length > 1 ? `${diffRows[0].val} right on the easiest questions, ${diffRows[diffRows.length - 1].val} on the hardest.` : 'Answer a few more questions.'}
            </p>
            <Bars rows={diffRows} />
          </div>
          <div>
            <h3>Pacing</h3>
            <p className="take">
              {bestPace ? `You’re most accurate when you spend ${PACE[bestPace.i].toLowerCase()} (${Math.round(bestPace.a * 100)}%). Average: ${mmss(avgLR)}.` : `Average: ${mmss(avgLR)} per question.`}
            </p>
            <Bars rows={paceRows} />
            <p className="small">Logical Reasoning outside sprints. Low accuracy when fast means rushing; when slow, getting stuck.</p>
          </div>
        </div>
      </section>

    </div>
  )
}

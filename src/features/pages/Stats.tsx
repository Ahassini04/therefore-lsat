import { Link } from 'react-router'
import { drill, mistakes } from '../../actions'
import { BarChart, Bars, Heatmap, LineChart, type BarRow } from '../../components/charts'
import { useStoreVersion } from '../../hooks'
import { Daily } from '../../lib/daily'
import { getStats } from '../../lib/stats'
import { FAMS, TAGS, TYPES, typeName, type TagCode, type TypeCode } from '../../lib/taxonomy'
import { accClass, addDays, dayKey, fmtDay, fmtTs, mmss, parseDay, pct, plural } from '../../lib/util'

const PACE = ['Under 45 seconds', '45 to 90 seconds', '90 seconds to 2:30', 'Over 2:30']

export function Stats() {
  useStoreVersion()
  const S = getStats()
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
  const pick = (t: string) => drill(t as TypeCode)
  const lost = S.rows.filter((r) => r.n >= 1).sort((a, b) => b.lost - a.lost)
  const maxLost = Math.max(...lost.map((r) => r.lost), 0.1)
  const lostRows: BarRow[] = lost.slice(0, 10).map((r, i) => ({
    nm: typeName(r.t), sub: `${pct(r.c, r.n)}% of ${r.n}`, v: r.lost / maxLost, val: r.lost.toFixed(1), hot: i < 3 && r.n >= 3, act: r.t,
  }))
  const typeRows = S.rows.filter((r) => r.n).sort((a, b) => (TYPES[a.t].f + a.t).localeCompare(TYPES[b.t].f + b.t))
  const tagRows: BarRow[] = (Object.keys(TAGS) as TagCode[])
    .filter((g) => S.tag[g])
    .map((g) => {
      const s = S.tag[g]!
      return { nm: TAGS[g], sub: `${s.n} answered`, v: s.c / s.n, val: pct(s.c, s.n) + '%' }
    })
    .sort((a, b) => a.v - b.v)
  const diffRows: BarRow[] = [1, 2, 3, 4, 5]
    .filter((d) => S.diff[d])
    .map((d) => ({ nm: `Level ${d}`, sub: `${S.diff[d].n} answered`, v: S.diff[d].c / S.diff[d].n, val: pct(S.diff[d].c, S.diff[d].n) + '%' }))
  const paceRows: BarRow[] = S.tb.map((b, i) => ({ nm: PACE[i], sub: `${b.n} answered`, v: b.n ? b.c / b.n : 0, val: b.n ? pct(b.c, b.n) + '%' : '–' }))
  const k = dayKey()
  const daily = Array.from({ length: 30 }, (_, i) => addDays(k, i - 29)).map((d) => {
    const r = Daily.get(d)
    const v = r?.done ? (r.sc ?? 0) : 0
    return {
      v,
      lab: parseDay(d).getDate() === 1 || d === addDays(k, -29) ? fmtDay(d, { month: 'short', day: 'numeric' }) : '',
      tip: `${fmtDay(d)}: ${r?.done ? `${v} correct of ${r.at ?? 0}` : 'no sprint'}`,
      hot: !!r?.done && v === best && v > 0,
    }
  })
  const full = S.tests.filter((t) => t.kind === 'full')
  const avgLR = S.lr.n ? S.lr.sec / S.lr.n : 0

  return (
    <div className="wrap page">
      <div className="pagehead">
        <div>
          <h1>Stats</h1>
          <p>
            {S.n} answers since {fmtTs(S.first, { month: 'long', day: 'numeric' })}. Click any question type to drill it.
          </p>
        </div>
        <div className="btns">
          <button className="btn" onClick={mistakes} disabled={!S.mistakes.length}>
            Retry {plural(S.mistakes.length, 'missed question')}
          </button>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi">
          <span className="v">{S.n}</span>
          <span className="l">Questions answered</span>
        </div>
        <div className="kpi">
          <span className="v">{pct(S.c, S.n)}%</span>
          <span className="l">Answered correctly</span>
        </div>
        <div className="kpi">
          <span className="v">{mmss(avgLR)}</span>
          <span className="l">Average per LR question</span>
        </div>
        <div className="kpi">
          <span className="v accent">{S.est ? S.est.score : '–'}</span>
          <span className="l">{S.est ? 'Score estimate ±' + S.est.band : 'Estimate after 25 answers'}</span>
        </div>
        <div className="kpi">
          <span className="v">{best}</span>
          <span className="l">Best daily sprint</span>
        </div>
        <div className="kpi">
          <span className="v">{Daily.streak()}</span>
          <span className="l">Day streak</span>
        </div>
      </div>
      <section className="sect">
        <h2>Where you’re losing points</h2>
        <p className="sub">
          Estimated questions missed per test for each type: how often the type appears times how often you miss it. The top three are your best use of study time.
        </p>
        <Bars rows={lostRows} onPick={pick} />
      </section>
      <section className="sect">
        <h2>Accuracy by question type</h2>
        <p className="sub">Pace target is about 1:25 per Logical Reasoning question. The last column compares your last ten answers with your earlier ones.</p>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Question type</th>
                <th className="n">Answered</th>
                <th>Accuracy</th>
                <th className="n">Avg time</th>
                <th className="n">Last 10 vs before</th>
              </tr>
            </thead>
            <tbody>
              {typeRows.map((r) => {
                const a = r.c / r.n
                const tr = r.trend == null ? '–' : (r.trend >= 0 ? '+' : '−') + Math.abs(Math.round(100 * r.trend)) + ' pts'
                return (
                  <tr key={r.t} className="click" onClick={() => drill(r.t)} data-tip={`Drill ${typeName(r.t)}`}>
                    <td data-l="Type">
                      {typeName(r.t)}
                      <div className="small">{FAMS[TYPES[r.t].f].n}</div>
                    </td>
                    <td className="n" data-l="Answered">
                      {r.n}
                    </td>
                    <td data-l="Accuracy">
                      <span className="mini">
                        <i style={{ width: `${Math.round(100 * a)}%` }} />
                      </span>
                      <b className={accClass(a)}>{Math.round(100 * a)}%</b>
                    </td>
                    <td className="n" data-l="Avg time">
                      {mmss(r.sec)}
                    </td>
                    <td className="n" data-l="Last 10 vs before">
                      {tr}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="sect cols">
        <div>
          <h2>Reasoning patterns</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            The logic underneath the question, across every type. Weakest first.
          </p>
          {tagRows.length ? <Bars rows={tagRows} /> : <p className="empty">Answer a few more questions.</p>}
        </div>
        <div>
          <h2>Difficulty</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            Accuracy at each difficulty level.
          </p>
          <Bars rows={diffRows} />
        </div>
      </section>
      <section className="sect cols">
        <div>
          <h2>Pacing</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            Accuracy by time spent on Logical Reasoning outside of sprints. Low accuracy on fast answers means rushing; on slow ones, getting stuck.
          </p>
          <Bars rows={paceRows} />
        </div>
        <div>
          <h2>Daily sprint</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            Correct answers each day, last 30 days. Best in red.
          </p>
          <BarChart data={daily} label="Daily sprint scores, last 30 days" />
        </div>
      </section>
      <section className="sect">
        <h2>Practice tests</h2>
        <p className="sub">
          {full.length
            ? `${plural(full.length, 'test')} taken · latest ${full[full.length - 1].scaled} · best ${Math.max(...full.map((t) => t.scaled))}`
            : 'No full practice tests yet.'}
        </p>
        {full.length > 1 && <LineChart label="Practice test scores" pts={full.map((t, i) => ({ v: t.scaled, lab: fmtTs(t.at), tip: `Test ${i + 1}, ${fmtTs(t.at)}: ${t.scaled}` }))} />}
        {!full.length && (
          <p className="empty">
            Take one from the Tests page to see your score on the 120–180 scale. <Link to="/tests">Go to Tests</Link>
          </p>
        )}
      </section>
      <section className="sect">
        <h2>Activity</h2>
        <p className="sub">Questions answered per day, last six months.</p>
        <Heatmap days={S.day} />
      </section>
    </div>
  )
}

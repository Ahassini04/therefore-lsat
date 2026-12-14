import { resumeExam, startExam } from '../../actions'
import { LineChart } from '../../components/charts'
import { Overlays } from '../../components/overlays'
import { useStoreVersion } from '../../hooks'
import { loadExam } from '../../lib/exam'
import { Prefs } from '../../lib/settings'
import { getStats } from '../../lib/stats'
import { SECTION_NAME } from '../../lib/taxonomy'
import { fmtTs, pct, plural } from '../../lib/util'

export function Tests() {
  useStoreVersion()
  const S = getStats()
  const active = loadExam()
  const full = S.tests.filter((t) => t.kind === 'full')
  const unscored = Prefs.unscored()
  const segs: [string, number][] = [['Section 1', 35], ['Section 2', 35], ['Break', 10], ['Section 3', 35], ...(unscored ? [['Section 4', 35] as [string, number]] : [])]
  const tot = segs.reduce((s, x) => s + x[1], 0)
  const hist = S.tests.slice().reverse()
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <p className="date">Full-length practice</p>
            <h1>Practice test</h1>
            <p className="lede">
              Real test conditions: {unscored ? 'four' : 'three'} 35-minute sections in the split-screen layout of the digital LSAT, with a highlighter, flags,
              cross-outs and a 10-minute intermission. Scored on the 120–180 scale. This is the format the LSAT uses through June 2027.
            </p>
            <div className="btns">
              {active ? (
                <button className="btn pri big" onClick={resumeExam}>
                  Resume test in progress
                </button>
              ) : (
                <button className="btn pri big" onClick={() => startExam('full')}>
                  Start practice test
                </button>
              )}
            </div>
            <label className="hint" style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 16, cursor: 'pointer' }}>
              <input type="checkbox" checked={unscored} onChange={(e) => Prefs.setUnscored(e.target.checked)} />
              Include an unscored section, as on the real test (adds 35 minutes)
            </label>
          </div>
          <div className="sheet">
            <div>
              <div className="clockface" style={{ fontSize: 'clamp(64px,10vw,120px)' }}>
                {Math.floor(tot / 60)}h {tot % 60}m
              </div>
              <p className="clockcap">total time</p>
            </div>
            <div className="timeline">
              {segs.map(([l, m]) => (
                <div key={l} style={{ flex: m }}>
                  <div className={'seg-bar' + (l === 'Break' ? ' brk' : '')} />
                  <div className="small seg-lab">
                    {l} · {m}m
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      <section className="wrap sect">
        <h2>Single sections</h2>
        <p className="sub">One timed section when you don’t have three hours.</p>
        <div className="cols">
          <article className="card">
            <h3>Logical Reasoning</h3>
            <p className="sub">25 questions in 35 minutes, mixed like a real section, easier questions first.</p>
            <div className="btns">
              <button className="btn pri" onClick={() => startExam('lr')}>
                Start section
              </button>
            </div>
          </article>
          <article className="card">
            <h3>Reading Comprehension</h3>
            <p className="sub">Four passages, one of them a paired set, in 35 minutes.</p>
            <div className="btns">
              <button className="btn pri" onClick={() => startExam('rc')}>
                Start section
              </button>
            </div>
          </article>
        </div>
      </section>
      <section className="wrap sect">
        <h2>Score history</h2>
        <p className="sub">
          {full.length ? `${plural(full.length, 'practice test')} · best ${Math.max(...full.map((t) => t.scaled))}` : 'Take a practice test to start your score history.'}
        </p>
        {full.length > 1 && (
          <LineChart
            label="Practice test scores over time"
            pts={full.map((t, i) => ({ v: t.scaled, lab: fmtTs(t.at), tip: `Test ${i + 1}, ${fmtTs(t.at)}: ${t.scaled} (${t.raw}/${t.tot})` }))}
          />
        )}
        {hist.length ? (
          <div className="scroll" style={{ marginTop: 18 }}>
            <table className="stack">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Kind</th>
                  <th className="n">Score</th>
                  <th className="n">Correct</th>
                  <th className="n">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {hist.map((t) => (
                  <tr key={t.id} className="click" onClick={() => Overlays.open({ kind: 'testResult', rec: t })}>
                    <td data-l="Date">{fmtTs(t.at, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                    <td data-l="Kind">{t.kind === 'full' ? 'Practice test' : SECTION_NAME[t.secs[0].kind] + ' section'}</td>
                    <td className="n" data-l="Score">
                      {t.kind === 'full' ? t.scaled : '–'}
                    </td>
                    <td className="n" data-l="Correct">
                      {t.raw}/{t.tot}
                    </td>
                    <td className="n" data-l="Accuracy">
                      {pct(t.raw, t.tot)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Finished tests and timed sections show up here. Click one to see the breakdown and review every question.</p>
        )}
      </section>
    </>
  )
}

import { practicePassage, reviewDue, smartSet, speedRound, startExam, startPractice } from '../../actions'
import { useStoreVersion } from '../../hooks'
import { Bank } from '../../lib/bank'
import { poolFor } from '../../lib/pick'
import { Prefs, type PracticePrefs } from '../../lib/settings'
import { getStats } from '../../lib/stats'
import { FAMS, TYPES, TYPE_CODES, typeName, type FamCode, type TypeCode } from '../../lib/taxonomy'
import { accClass, pct, plural } from '../../lib/util'

export function Seg<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" aria-pressed={String(value) === String(v)} onClick={() => onChange(v)}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function Practice() {
  useStoreVersion()
  const S = getStats()
  const P = Prefs.practice()
  const sel = new Set(P.types)
  const total: Partial<Record<TypeCode, number>> = {}
  const seen: Partial<Record<TypeCode, number>> = {}
  for (const q of Bank.qs) total[q.t] = (total[q.t] ?? 0) + 1
  for (const id in S.q) {
    const t = Bank.byId[id]?.t
    if (t) seen[t] = (seen[t] ?? 0) + 1
  }
  const pool = poolFor({ types: sel, src: P.src, diff: P.diff })
  const set = (p: Partial<PracticePrefs>) => Prefs.setPractice(p)
  const toggle = (ts: TypeCode[], on: boolean) => {
    const next = new Set(sel)
    for (const t of ts) {
      if (on) next.add(t)
      else next.delete(t)
    }
    set({ types: [...next] })
  }
  const passages = Object.values(Bank.ps).filter((p) => p.qs.length)

  return (
    <div className="wrap page">
      <div className="pagehead">
        <div>
          <h1>Practice</h1>
          <p>
            {Bank.qs.length} original questions · {Object.keys(S.q).length} seen · {S.n ? pct(S.c, S.n) + '% right overall' : 'no answers yet'}
          </p>
        </div>
      </div>
      <div className="prac">
        <div>
          {(Object.keys(FAMS) as FamCode[]).map((f) => {
            const ts = TYPE_CODES.filter((t) => TYPES[t].f === f && total[t])
            if (!ts.length) return null
            const on = ts.filter((t) => sel.has(t)).length
            return (
              <div key={f} className="fam">
                <div className="famhead">
                  <label>
                    <input
                      type="checkbox"
                      checked={on === ts.length}
                      ref={(el) => {
                        if (el) el.indeterminate = on > 0 && on < ts.length
                      }}
                      onChange={(e) => toggle(ts, e.target.checked)}
                    />
                    <span>
                      <span className="t">{FAMS[f].n}</span>
                      <br />
                      <span className="s">{FAMS[f].d}</span>
                    </span>
                  </label>
                </div>
                {ts.map((t) => {
                  const s = S.type[t]
                  const a = s?.n ? s.c / s.n : null
                  return (
                    <label key={t} className="trow">
                      <input type="checkbox" checked={sel.has(t)} onChange={(e) => toggle([t], e.target.checked)} />
                      <span>
                        <span className="nm">{typeName(t)}</span>
                        <span className="st">
                          <span className="meter">
                            <i style={{ width: `${pct(seen[t] ?? 0, total[t] ?? 0)}%` }} />
                          </span>
                          {seen[t] ?? 0} of {total[t]} seen
                        </span>
                      </span>
                      <span className={'acc ' + accClass(a)}>
                        {a == null ? '–' : Math.round(100 * a) + '%'}
                        <small>{s?.n ? 'of ' + s.n : 'no answers'}</small>
                      </span>
                    </label>
                  )
                })}
              </div>
            )
          })}
        </div>
        <aside className="setup" aria-label="Set up a practice set">
          <p className="avail">
            <b>{pool.length}</b> question{pool.length === 1 ? '' : 's'} match
          </p>
          <div className="field">
            <span>Quick start</span>
            <div className="presets">
              <button className="preset" onClick={smartSet}>
                <b>Smart mix</b>
                <span>Weighted to weak spots</span>
              </button>
              <button className="preset" onClick={reviewDue} disabled={!S.rev.due.length}>
                <b>Review due</b>
                <span>{S.rev.due.length ? plural(S.rev.due.length, 'missed question') : 'Nothing due today'}</span>
              </button>
              <button className="preset" onClick={speedRound}>
                <b>Speed round</b>
                <span>5 minutes, unranked</span>
              </button>
              <button className="preset" onClick={() => startExam('lr')}>
                <b>Timed section</b>
                <span>25 questions, 35 min</span>
              </button>
            </div>
          </div>
          <div className="field">
            <span>How many</span>
            <Seg<number | 'all'> label="How many" value={P.n} onChange={(n) => set({ n })} options={[[5, '5'], [10, '10'], [20, '20'], ['all', 'All']]} />
          </div>
          <div className="field">
            <span>Mode</span>
            <Seg label="Mode" value={P.mode} onChange={(mode) => set({ mode })} options={[['learn', 'Explain as I go'], ['timed', 'Timed, review at end']]} />
          </div>
          <div className="field">
            <span>Which questions</span>
            <Seg label="Which questions" value={P.src} onChange={(src) => set({ src })} options={[['any', 'Any (new first)'], ['unseen', 'Unseen only'], ['missed', 'Missed before']]} />
          </div>
          <div className="field">
            <span>Difficulty</span>
            <Seg label="Difficulty" value={P.diff} onChange={(diff) => set({ diff })} options={[['any', 'Any'], ['easy', 'Easier'], ['med', 'Medium'], ['hard', 'Harder']]} />
          </div>
          <button className="btn pri big" disabled={!pool.length} onClick={startPractice}>
            Start practice
          </button>
          <p className="small">
            {P.mode === 'timed'
              ? 'Timed sets use the test screen: highlighter, flags, cross-outs, and explanations at the end.'
              : 'You’ll see the answer and an explanation of every choice after each question.'}
          </p>
        </aside>
      </div>
      <section className="sect">
        <h2>Reading Comprehension passages</h2>
        <p className="sub">Each passage with all of its questions. Timed mode allows about 8–9 minutes, the pace of a real section.</p>
        <div className="plist">
          {passages.length ? (
            passages.map((p) => {
              const ans = p.qs.map((id) => S.q[id]).filter((x) => x?.n)
              const c = ans.reduce((s, x) => s + (x.ok ? 1 : 0), 0)
              return (
                <div key={p.id} className="pitem">
                  <span className="t">{p.title}</span>
                  <span className="s">
                    {p.topic}
                    {p.comp ? ' · paired passages' : ''} · {plural(p.qs.length, 'question')}
                    {ans.length ? ` · last attempt ${c}/${ans.length}` : ''}
                  </span>
                  <div className="btns">
                    <button className="btn sm" onClick={() => practicePassage(p.id, false)}>
                      Practice
                    </button>
                    <button className="btn sm" onClick={() => practicePassage(p.id, true)}>
                      Timed
                    </button>
                  </div>
                </div>
              )
            })
          ) : (
            <p className="empty">No passages yet.</p>
          )}
        </div>
      </section>
    </div>
  )
}

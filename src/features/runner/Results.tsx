import { useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { toast } from '../../components/notify'
import { Overlays, type Res, type ReviewItem } from '../../components/overlays'
import { useKeys } from '../../hooks'
import { Bank } from '../../lib/bank'
import { ScoreInfo } from '../../components/ScoreInfo'
import { Daily, PTS_RIGHT, PTS_WRONG, type SprintScore } from '../../lib/daily'
import type { TestRecord } from '../../lib/exam'
import { pctlText } from '../../lib/scoring'
import { SECTION_NAME, typeName, type TypeCode } from '../../lib/taxonomy'
import { addDays, dayKey, dur, fmtDay, fmtTs, mmss, parseDay, pct, plural } from '../../lib/util'

function Frame({ id, children }: { id: number; children: ReactNode }) {
  const close = () => Overlays.close(id)
  useKeys((e) => {
    if (e.key === 'Escape') close()
  })
  return (
    <div className="run" role="dialog" aria-label="Results">
      <div className="run-top">
        <div className="ttl">
          <b>Results</b>
        </div>
        <div className="right">
          <button className="btn sm" onClick={close}>
            Close
          </button>
        </div>
      </div>
      <div className="result">
        <div className="inner">{children}</div>
      </div>
    </div>
  )
}

function Badge({ r }: { r: Res }) {
  if (r.ch < 0)
    return (
      <span className="badge sk">
        <Icon name="dash" plain />
        <span className="sr">Skipped</span>
      </span>
    )
  return r.ok ? (
    <span className="badge ok">
      <Icon name="check" plain />
      <span className="sr">Right</span>
    </span>
  ) : (
    <span className="badge no">
      <Icon name="cross" plain />
      <span className="sr">Wrong</span>
    </span>
  )
}

const reviewItems = (res: Res[]): ReviewItem[] => res.map((r, i) => ({ id: r.id, ch: r.ch, sec: r.sec, label: `Question ${i + 1}` }))
const openReview = (items: ReviewItem[], title: string, start = 0) => {
  if (items.length) Overlays.open({ kind: 'review', items, title, start })
}

function QList({ res, title }: { res: Res[]; title: string }) {
  const items = reviewItems(res)
  return (
    <div className="qlist">
      {res.map((r, i) => {
        const q = Bank.byId[r.id]
        if (!q) return null
        return (
          <button key={i} className="qli" onClick={() => openReview(items, title, i)}>
            <Badge r={r} />
            <span className="q">
              <b>{typeName(q.t)}</b> · {q.q}
            </span>
            <span className="small tnum">{mmss(r.sec)}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Accuracy per question type, weakest first. On tests, blanks count as wrong. */
function TypeRows({ res, blanks = false }: { res: Res[]; blanks?: boolean }) {
  const by = new Map<TypeCode, { n: number; c: number }>()
  for (const r of res) {
    if (r.ch < 0 && !blanks) continue
    const t = Bank.byId[r.id]?.t
    if (!t) continue
    const s = by.get(t) ?? { n: 0, c: 0 }
    s.n++
    if (r.ok) s.c++
    by.set(t, s)
  }
  const rows = [...by].sort((a, b) => a[1].c / a[1].n - b[1].c / b[1].n)
  if (!rows.length) return null
  return (
    <div>
      <h2 style={{ marginBottom: 10 }}>By question type</h2>
      <div className="rows">
        {rows.map(([t, s]) => (
          <div key={t} className="brow">
            <span className="nm">{typeName(t)}</span>
            <div className="track">
              <div className="fill" style={{ width: `${pct(s.c, s.n)}%` }} />
            </div>
            <span className="val">
              {s.c}/{s.n}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

const Of = ({ n }: { n: number }) => <small style={{ fontSize: '.4em', color: 'var(--ink2)' }}>/{n}</small>

export function SessionResult({ id, title, sub, res, again }: { id: number; title: string; sub?: string; res: Res[]; again?: () => void }) {
  const n = res.filter((r) => r.ch >= 0).length
  const c = res.filter((r) => r.ok).length
  const t = res.reduce((s, r) => s + r.sec, 0)
  const missed = reviewItems(res).filter((_, i) => !res[i].ok)
  return (
    <Frame id={id}>
      <div>
        <p className="sub">
          {title}
          {sub ? ' · ' + sub : ''}
        </p>
        <div className="big-score">
          <span className="v">
            {c}
            <Of n={res.length} />
          </span>
          <span className="l">correct</span>
        </div>
      </div>
      <div className="kpis">
        <div className="kpi">
          <span className="v">{pct(c, n)}%</span>
          <span className="l">Accuracy on answered</span>
        </div>
        <div className="kpi">
          <span className="v">{mmss(res.length ? t / res.length : 0)}</span>
          <span className="l">Average per question</span>
        </div>
        <div className="kpi">
          <span className="v">{res.length - n}</span>
          <span className="l">Shown without answering</span>
        </div>
      </div>
      <TypeRows res={res} />
      <div className="btns">
        <button className="btn pri" disabled={!missed.length} onClick={() => openReview(missed, title + ': missed')}>
          Review missed
        </button>
        {again && (
          <button
            className="btn"
            onClick={() => {
              Overlays.close(id)
              again()
            }}
          >
            Practice the same types again
          </button>
        )}
        <button className="btn" onClick={() => Overlays.close(id)}>
          Done
        </button>
      </div>
      <div>
        <h2 style={{ marginBottom: 10 }}>Every question</h2>
        <QList res={res} title={title} />
      </div>
    </Frame>
  )
}

export function SprintResult({ id, day, score, res, prevBest }: { id: number; day: string | null; score: SprintScore; res: Res[]; prevBest: number }) {
  const t = res.reduce((s, r) => s + r.sec, 0)
  const { pts, right, wrong, skipped, bonus, left } = score
  const best = !!day && pts > prevBest && pts > 0
  const title = day ? 'Daily sprint' : 'Speed round'
  const missed = reviewItems(res).filter((_, i) => !res[i].ok)
  const streak = Daily.streak()
  const [shownAt] = useState(() => Date.now())
  const sum = [`${right} right × ${PTS_RIGHT}`, wrong ? `${wrong} wrong × −${Math.abs(PTS_WRONG)}` : '', bonus ? `${bonus} time bonus (${mmss(left)} left)` : ''].filter(Boolean).join('  ·  ')
  return (
    <Frame id={id}>
      <div>
        <p className="sub">{day ? 'Daily sprint · ' + fmtDay(day, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Speed round'}</p>
        <div className="big-score">
          <span className="v">{pts}</span>
          <span className="l">
            points
            {best && (
              <>
                {' · '}
                <span style={{ color: 'var(--margin)' }}>new personal best</span>
              </>
            )}
          </span>
        </div>
        <p className="small tnum">{sum}</p>
      </div>
      <div className="kpis">
        <div className="kpi">
          <span className="v">
            {right}
            <small> / {right + wrong}</small>
          </span>
          <span className="l">Right of answered{skipped ? ` · ${skipped} skipped` : ''}</span>
        </div>
        <div className="kpi">
          <span className="v">{pct(right, right + wrong)}%</span>
          <span className="l">Accuracy</span>
        </div>
        <div className="kpi">
          <span className="v">{mmss(res.length ? t / res.length : 0)}</span>
          <span className="l">Average per question</span>
        </div>
        <div className="kpi">
          <span className="v">{day ? Math.max(prevBest, pts) : '–'}</span>
          <span className="l">Best daily score</span>
        </div>
      </div>
      <ScoreInfo />
      {day && (
        <p className="note">
          Next sprint unlocks at midnight, in about {dur(+parseDay(addDays(dayKey(), 1)) - shownAt)}. Current streak: {plural(streak, 'day')}.
        </p>
      )}
      <div className="btns">
        <button className="btn pri" disabled={!missed.length} onClick={() => openReview(missed, title + ': missed')}>
          Review missed
        </button>
        <button className="btn" onClick={() => Overlays.close(id)}>
          Done
        </button>
      </div>
      <div>
        <h2 style={{ marginBottom: 10 }}>Your sprint</h2>
        {res.length ? <QList res={res} title={title} /> : <p className="empty">No questions answered.</p>}
      </div>
    </Frame>
  )
}

export function TestResult({ id, rec }: { id: number; rec: TestRecord }) {
  const full = rec.kind === 'full'
  const res: Res[] = []
  const items: (ReviewItem & { ok: boolean })[] = []
  let blank = 0
  let tsum = 0
  let tn = 0
  rec.secs.forEach((x, si) =>
    x.qs.forEach((qid, i) => {
      const q = Bank.byId[qid]
      if (!q) return
      const ch = x.ans[i]
      if (ch < 0) blank++
      tsum += x.tm[i] || 0
      tn++
      if (x.scored) res.push({ id: qid, ch, ok: ch === q.a, sec: x.tm[i] || 0 })
      items.push({ id: qid, ch, sec: x.tm[i] || 0, ok: ch === q.a, label: `Section ${si + 1}${x.scored ? '' : ' (unscored)'} · Question ${i + 1}` })
    }),
  )
  return (
    <Frame id={id}>
      <div>
        <p className="sub">
          {rec.title} · {fmtTs(rec.at, { weekday: 'short', month: 'short', day: 'numeric' })}
        </p>
        <div className="big-score">
          <span className="v">
            {full ? (
              rec.scaled
            ) : (
              <>
                {rec.raw}
                <Of n={rec.tot} />
              </>
            )}
          </span>
          <span className="l">{full ? 'estimated score' : 'correct'}</span>
        </div>
      </div>
      <div className="kpis">
        {full ? (
          <div className="kpi">
            <span className="v">
              {rec.raw}
              <small>/{rec.tot}</small>
            </span>
            <span className="l">Correct in scored sections</span>
          </div>
        ) : (
          <div className="kpi">
            <span className="v">{rec.scaled}</span>
            <span className="l">Score at this accuracy</span>
          </div>
        )}
        <div className="kpi">
          <span className="v">{pctlText(rec.scaled)}</span>
          <span className="l">Approximate percentile</span>
        </div>
        <div className="kpi">
          <span className="v">{mmss(tn ? tsum / tn : 0)}</span>
          <span className="l">Average per question</span>
        </div>
        <div className="kpi">
          <span className="v">{blank}</span>
          <span className="l">Left blank</span>
        </div>
      </div>
      <div className="scroll">
        <table className="stack">
          <thead>
            <tr>
              <th>Section</th>
              <th>Type</th>
              <th className="n">Correct</th>
              <th className="n">Time used</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rec.secs.map((x, i) => (
              <tr key={i}>
                <td data-l="Section">{i + 1}</td>
                <td data-l="Type">{SECTION_NAME[x.kind]}</td>
                <td className="n" data-l="Correct">
                  {x.c}/{x.qs.length}
                </td>
                <td className="n" data-l="Time used">
                  {mmss(x.used)} of {x.min}:00
                </td>
                <td data-l="Scored">{x.scored ? 'Scored' : 'Unscored'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <TypeRows res={res} blanks />
      <div className="btns">
        <button
          className="btn pri"
          onClick={() => {
            const m = items.filter((x) => !x.ok)
            if (m.length) openReview(m, rec.title + ': missed')
            else toast('Nothing missed. Nice work.')
          }}
        >
          Review missed
        </button>
        <button className="btn" onClick={() => openReview(items, rec.title)}>
          Review every question
        </button>
        <button className="btn" onClick={() => Overlays.close(id)}>
          Close
        </button>
      </div>
      <p className="small">
        Scores are estimates based on a typical LSAT conversion table.
        {rec.secs.some((x) => !x.scored) ? ' The unscored section is left out of the score but still counts in your stats.' : ''}
      </p>
    </Frame>
  )
}

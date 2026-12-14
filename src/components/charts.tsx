/** Small single-series SVG charts drawn at the element's width, plus bar rows and the activity heatmap. */
import { useWidth } from '../hooks'
import { addDays, dayKey, fmtDay, parseDay, pct } from '../lib/util'

const H = 220

function niceMax(v: number): number {
  if (v <= 5) return 5
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const m = v / p
  return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * p
}

/** A bar with rounded top corners, anchored to the baseline. */
function barPath(x: number, y: number, w: number, h: number, r: number): string {
  r = Math.min(r, h, w / 2)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

export interface BarDatum {
  v: number
  lab?: string
  tip: string
  hot?: boolean
}

export function BarChart({ data, min = 5, label }: { data: BarDatum[]; min?: number; label: string }) {
  const [ref, measured] = useWidth<SVGSVGElement>()
  const W = measured || 600
  const L = 30
  const B = 26
  const T = 10
  const top = niceMax(Math.max(min, ...data.map((d) => d.v)))
  const step = top <= 5 ? 1 : top / 5
  const y = (v: number) => T + (H - T - B) * (1 - v / top)
  const ticks: number[] = []
  for (let t = 0; t <= top + 1e-9; t += step) ticks.push(t)
  const bw = (W - L) / Math.max(1, data.length)
  const gap = Math.max(2, Math.min(8, bw * 0.28))
  const every = Math.ceil(data.length / Math.max(1, Math.floor((W - L) / 34)))
  return (
    <svg ref={ref} className="chart" role="img" aria-label={label}>
      <g className="grid">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W} y1={y(t)} y2={y(t)} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end">
              {Math.round(t)}
            </text>
          </g>
        ))}
      </g>
      {data.map((d, i) => {
        const x = L + i * bw + gap / 2
        const w = bw - gap
        return (
          <g key={i}>
            {d.v > 0 && <path className={'bar' + (d.hot ? ' best' : '')} d={barPath(x, y(d.v), w, H - B - y(d.v), 4)} />}
            <rect className="hit" x={L + i * bw} y={T} width={bw} height={H - T - B} data-tip={d.tip} />
            {d.lab && i % every === 0 && (
              <text x={x + w / 2} y={H - 7} textAnchor="middle">
                {d.lab}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export interface LinePoint {
  v: number
  lab: string
  tip: string
}

export function LineChart({ pts, lo = 120, hi = 180, label }: { pts: LinePoint[]; lo?: number; hi?: number; label: string }) {
  const [ref, measured] = useWidth<SVGSVGElement>()
  const W = measured || 600
  const L = 38
  const R = 16
  const B = 26
  const T = 14
  const vs = pts.map((p) => p.v)
  const a = Math.max(lo, Math.floor((Math.min(...vs) - 6) / 5) * 5)
  let b = Math.min(hi, Math.ceil((Math.max(...vs) + 6) / 5) * 5)
  if (b - a < 10) b = Math.min(hi, a + 10)
  const x = (i: number) => (pts.length === 1 ? L + (W - L - R) / 2 : L + ((W - L - R) * i) / (pts.length - 1))
  const y = (v: number) => T + (H - T - B) * (1 - (v - a) / (b - a))
  const step = b - a > 30 ? 10 : 5
  const ticks: number[] = []
  for (let t = a; t <= b; t += step) ticks.push(t)
  const every = Math.ceil(pts.length / Math.max(1, Math.floor((W - L) / 60)))
  const last = pts.at(-1)
  return (
    <svg ref={ref} className="chart" role="img" aria-label={label}>
      <g className="grid">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
      </g>
      {pts.length > 1 && <path className="ln" d={pts.map((p, i) => (i ? 'L' : 'M') + x(i) + ',' + y(p.v)).join('')} />}
      {pts.map((p, i) => (
        <g key={i}>
          <circle className="dot" cx={x(i)} cy={y(p.v)} r={5} />
          <circle className="hit" cx={x(i)} cy={y(p.v)} r={14} data-tip={p.tip} />
          {(i % every === 0 || i === pts.length - 1) && (
            <text x={x(i)} y={H - 7} textAnchor="middle">
              {p.lab}
            </text>
          )}
        </g>
      ))}
      {last && (
        <text x={Math.min(x(pts.length - 1) + 9, W - 4)} y={y(last.v) - 10} textAnchor={pts.length > 1 ? 'end' : 'middle'} style={{ fontWeight: 700, fill: 'var(--ink)' }}>
          {last.v}
        </text>
      )}
    </svg>
  )
}

export interface BarRow {
  nm: string
  sub?: string
  /** 0-1, share of the track to fill */
  v: number
  val: string
  hot?: boolean
  /** a question type to drill on click */
  act?: string
}

/** Labelled horizontal bars. */
export function Bars({ rows, onPick }: { rows: BarRow[]; onPick?: (t: string) => void }) {
  return (
    <div className="rows">
      {rows.map((r) => (
        <div
          key={r.nm}
          className={'brow' + (r.act && onPick ? ' click' : '')}
          data-tip={r.act && onPick ? `Drill ${r.nm}` : undefined}
          onClick={r.act && onPick ? () => onPick(r.act as string) : undefined}
        >
          <span className="nm">
            {r.nm}
            {r.sub && <small>{r.sub}</small>}
          </span>
          <div className="track">
            <div className={'fill' + (r.hot ? ' hot' : '')} style={{ width: `${Math.max(1, 100 * r.v)}%` }} />
          </div>
          <span className="val">{r.val}</span>
        </div>
      ))}
    </div>
  )
}

/** Questions answered per day, as a GitHub-style grid. */
export function Heatmap({ days, weeks = 26 }: { days: Record<string, { n: number; c: number }>; weeks?: number }) {
  const today = dayKey()
  const first = addDays(today, -(weeks * 7 - 1))
  const start = addDays(first, -parseDay(first).getDay())
  const cells: { k: string; lv: string; tip: string }[] = []
  for (let k = start; k <= today; k = addDays(k, 1)) {
    const d = days[k]
    const n = d ? d.n : 0
    const lv = n === 0 ? '' : n < 5 ? 'l1' : n < 10 ? 'l2' : n < 20 ? 'l3' : 'l4'
    cells.push({ k, lv, tip: `${fmtDay(k)}: ${n && d ? `${n} answered, ${pct(d.c, n)}% right` : 'no practice'}` })
  }
  return (
    <>
      <div className="heat" role="img" aria-label={`Questions answered per day over the last ${weeks} weeks`}>
        {cells.map((c) => (
          <i key={c.k} className={c.lv || undefined} data-tip={c.tip} />
        ))}
      </div>
      <div className="legend">
        Fewer <i style={{ background: 'var(--heat0)' }} />
        <i style={{ background: 'var(--heat1)' }} />
        <i style={{ background: 'var(--heat2)' }} />
        <i style={{ background: 'var(--heat3)' }} />
        <i style={{ background: 'var(--heat4)' }} /> More
      </div>
    </>
  )
}


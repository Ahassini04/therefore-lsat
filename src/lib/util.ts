export const LET = 'ABCDE'

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
export const pct = (c: number, n: number) => (n ? Math.round((100 * c) / n) : 0)
export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
const pad2 = (n: number) => String(n).padStart(2, '0')

/** Seconds as m:ss. */
export function mmss(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`
}

/** Milliseconds as "2h 5m", "4m 10s" or "9s". */
export function dur(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`
}

/** Local calendar day as YYYY-MM-DD. */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export function parseDay(k: string): Date {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function addDays(k: string, n: number): string {
  const d = parseDay(k)
  d.setDate(d.getDate() + n)
  return dayKey(d)
}
export function monthKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}
export const fmtDay = (k: string, o: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  parseDay(k).toLocaleDateString(undefined, o)
export const fmtTs = (ts: number, o: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(ts).toLocaleDateString(undefined, o)
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

/** Small deterministic PRNG (string seed), so a given day's sprint is the same on every device. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(arr: readonly T[], r: () => number = Math.random): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
}

/** CSS class for an accuracy figure. */
export const accClass = (a: number | null) => (a == null ? '' : a >= 0.75 ? 'acc-good' : a >= 0.55 ? 'acc-mid' : 'acc-bad')

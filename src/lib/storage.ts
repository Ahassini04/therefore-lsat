/**
 * Progress lives in localStorage, split into small documents:
 *   meta            settings
 *   daily-YYYY      dayKey -> daily sprint record
 *   log-YYYY-MM     entry id -> [qid, mode, choice, ok, seconds, timestamp]
 *   test-<id>       { r: finished test record }
 * Keys starting with "~" are device-only scratch (an exam in progress, practice picks).
 * A backup code is the JSON of every document; restoring merges it in (see mergeDoc).
 */

// The app was first called Therefore; these ids stay so saved progress and old backup codes keep working.
const NS = 'therefore.v1:'
export type Doc = Record<string, unknown>

const clone = <T,>(v: T): T => (v == null ? v : (JSON.parse(JSON.stringify(v)) as T))

/** Merge b into a, per key: a missing key is taken; for objects the newer `u` wins; arrays are immutable records. */
export function mergeDoc(a: Doc | undefined, b: Doc | undefined): [Doc, boolean] {
  const out: Doc = { ...a }
  let changed = false
  for (const k of Object.keys(b ?? {})) {
    const x = a?.[k]
    const y = (b as Doc)[k]
    if (y === undefined) continue
    if (x === undefined) {
      out[k] = clone(y)
      changed = true
    } else if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x)) {
      const ux = (x as { u?: number }).u ?? 0
      const uy = (y as { u?: number }).u ?? 0
      if (uy > ux) {
        out[k] = clone(y)
        changed = true
      }
    }
  }
  return [out, changed]
}

type Listener = () => void

class ProgressStore {
  docs: Record<string, Doc> = {}
  canLocal = true
  private version = 0
  private listeners = new Set<Listener>()
  /** Told the name of every synced document that changes here (used for cloud sync). */
  private writers = new Set<(name: string) => void>()
  private wipers = new Set<() => void>()

  init() {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (!k || !k.startsWith(NS) || k[NS.length] === '~') continue
        try {
          this.docs[k.slice(NS.length)] = JSON.parse(localStorage.getItem(k) ?? '{}') ?? {}
        } catch {
          /* skip a damaged entry */
        }
      }
      // keep several open tabs in step
      window.addEventListener('storage', (e) => {
        if (!e.key?.startsWith(NS)) return
        const name = e.key.slice(NS.length)
        if (!name.startsWith('~')) {
          if (e.newValue == null) delete this.docs[name]
          else
            try {
              this.docs[name] = JSON.parse(e.newValue)
            } catch {
              return
            }
        }
        this.bump()
      })
    } catch {
      this.canLocal = false
    }
  }

  subscribe = (fn: Listener) => {
    this.listeners.add(fn)
    return () => {
      this.listeners.delete(fn)
    }
  }
  onWrite(fn: (name: string) => void) {
    this.writers.add(fn)
    return () => this.writers.delete(fn)
  }
  onWipe(fn: () => void) {
    this.wipers.add(fn)
    return () => this.wipers.delete(fn)
  }
  getVersion = () => this.version
  private bump() {
    this.version++
    for (const l of this.listeners) l()
  }

  doc<T extends Doc = Doc>(name: string): T {
    return (this.docs[name] ??= {}) as T
  }

  persist(name: string, { quiet = false } = {}) {
    try {
      localStorage.setItem(NS + name, JSON.stringify(this.docs[name] ?? {}))
    } catch {
      this.canLocal = false
    }
    if (!quiet) for (const w of this.writers) w(name)
    this.bump()
  }

  /** Merge a copy of a document from elsewhere (the cloud). Returns true if anything here changed. */
  mergeIn(name: string, d: Doc): boolean {
    if (!/^[A-Za-z0-9_.:@+-]+$/.test(name) || !d || typeof d !== 'object') return false
    const [m, changed] = mergeDoc(this.doc(name), d)
    if (changed) {
      this.docs[name] = m
      this.persist(name, { quiet: true })
    }
    return changed
  }

  /** Device-only scratch values. */
  local<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(NS + '~' + key) ?? 'null') as T | null
    } catch {
      return null
    }
  }
  setLocal(key: string, value: unknown) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(NS + '~' + key)
      else localStorage.setItem(NS + '~' + key, JSON.stringify(value))
    } catch {
      /* storage full or blocked */
    }
    this.bump()
  }

  wipe() {
    for (const w of this.wipers) w()
    this.docs = {}
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith(NS)) localStorage.removeItem(k)
    } catch {
      /* ignore */
    }
    this.bump()
  }

  backup(): string {
    return JSON.stringify({ app: 'therefore', v: 1, at: Date.now(), docs: this.docs })
  }

  /** Merge a backup code into the current progress. Returns how many documents it held. */
  restore(code: string): number {
    const o = JSON.parse(code) as { app?: string; docs?: Record<string, unknown> }
    if (!o || o.app !== 'therefore' || typeof o.docs !== 'object' || !o.docs) throw new Error('That isn’t a Lock In backup.')
    let n = 0
    for (const [name, d] of Object.entries(o.docs)) {
      if (!/^[A-Za-z0-9_.:@+-]+$/.test(name) || !d || typeof d !== 'object') continue
      const [m] = mergeDoc(this.doc(name), d as Doc)
      this.docs[name] = m
      this.persist(name)
      n++
    }
    return n
  }

  label(): string {
    return this.canLocal
      ? 'Saved in this browser. To move your progress to another device, copy a backup code here and restore it there.'
      : 'This browser is blocking storage, so progress lasts only until you close the page.'
  }
}

export const Store = new ProgressStore()

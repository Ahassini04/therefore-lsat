import { Sync } from './lib/sync'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Store } from './lib/storage'

/** Re-renders the caller whenever saved progress changes; returns a version number. */
export function useStoreVersion(): number {
  return useSyncExternalStore(Store.subscribe, Store.getVersion)
}

/** The current time, refreshed every `ms` while active. */
export function useNow(ms: number, active = true): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0) // catch up straight away after being paused
    const t = setInterval(tick, ms)
    return () => {
      clearTimeout(first)
      clearInterval(t)
    }
  }, [ms, active])
  return now
}

/** Width of an element, tracked with a ResizeObserver. */
export function useWidth<T extends Element>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/* ---------- keyboard: only the top-most screen or dialog receives keys ---------- */

type KeyHandler = (e: KeyboardEvent) => void
const keyStack: { current: KeyHandler }[] = []
let keysInstalled = false

function installKeys() {
  if (keysInstalled) return
  keysInstalled = true
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
    const t = e.target as HTMLElement | null
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
    keyStack.at(-1)?.current(e)
  })
}

export function useKeys(handler: KeyHandler, active = true) {
  const ref = useRef(handler)
  useLayoutEffect(() => {
    ref.current = handler
  })
  useEffect(() => {
    if (!active) return
    installKeys()
    const entry = { current: (e: KeyboardEvent) => ref.current(e) }
    keyStack.push(entry)
    return () => {
      const i = keyStack.indexOf(entry)
      if (i >= 0) keyStack.splice(i, 1)
    }
  }, [active])
}

/** A–E or 1–5 → 0–4; anything else → -1. */
export function keyChoice(e: KeyboardEvent): number {
  const k = e.key.toUpperCase()
  if (k.length === 1 && 'ABCDE'.includes(k)) return 'ABCDE'.indexOf(k)
  if (/^[1-5]$/.test(e.key)) return Number(e.key) - 1
  return -1
}

/** Live cloud-sync state (signed in, syncing, synced). */
export function useSync() {
  return useSyncExternalStore(Sync.subscribe, Sync.get)
}

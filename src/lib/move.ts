/**
 * The site moved from therefore-lsat.pages.dev to lock-in-lsat.pages.dev. Progress lives in each
 * address's own browser storage, so the old address hands it to the new one: the old page opens the
 * new one, which says it's ready, and the old page posts it a backup code. Nothing goes in the URL,
 * and each side only accepts messages from the other's exact origin.
 */
import { Store } from './storage'

const env = import.meta.env as Record<string, string | undefined>
export const OLD_ORIGIN = env.VITE_MOVE_OLD_ORIGIN || 'https://therefore-lsat.pages.dev'
export const NEW_ORIGIN = env.VITE_MOVE_NEW_ORIGIN || 'https://lock-in-lsat.pages.dev'
const FLAG = 'from-old-site'

type Msg = { type: 'lockin-ready' } | { type: 'lockin-backup'; code: string } | { type: 'lockin-done'; ok: boolean }

export const isOldSite = () => location.origin === OLD_ORIGIN

export const hasProgress = () => Object.keys(Store.docs).some((n) => /^(log-|daily-|test-)/.test(n))

const target = () => NEW_ORIGIN + location.pathname + location.hash

/** Old site, nothing saved here: just go. */
export function redirectToNew() {
  location.replace(target())
}

/** Old site: open the new address and hand it this browser's progress. Resolves when it has been saved there. */
export function moveWithProgress(): Promise<'done' | 'failed' | 'blocked'> {
  const url = new URL(target())
  url.searchParams.set(FLAG, '1')
  const w = window.open(url, '_blank')
  // a blocked tab: stay here, so the progress isn't left behind
  if (!w) return Promise.resolve('blocked')
  const code = Store.backup()
  return new Promise((resolve) => {
    const end = (r: 'done' | 'failed') => {
      clearTimeout(timer)
      removeEventListener('message', onMsg)
      resolve(r)
    }
    const onMsg = (e: MessageEvent<Msg>) => {
      if (e.origin !== NEW_ORIGIN || e.source !== w) return
      if (e.data?.type === 'lockin-ready') w.postMessage({ type: 'lockin-backup', code } satisfies Msg, NEW_ORIGIN)
      if (e.data?.type === 'lockin-done') end(e.data.ok ? 'done' : 'failed')
    }
    // the new tab never answered (closed, or still on an old version)
    const timer = setTimeout(() => end('failed'), 20_000)
    addEventListener('message', onMsg)
  })
}

/** New site: if the old address opened this page, take the progress it sends. */
export function receiveFromOldSite(onDone: (ok: boolean) => void) {
  const params = new URLSearchParams(location.search)
  if (!params.has(FLAG)) return
  params.delete(FLAG)
  history.replaceState(history.state, '', location.pathname + (params.size ? '?' + params : '') + location.hash)
  const opener = window.opener as Window | null
  if (!opener) return
  const onMsg = (e: MessageEvent<Msg>) => {
    if (e.origin !== OLD_ORIGIN || e.source !== opener || e.data?.type !== 'lockin-backup') return
    removeEventListener('message', onMsg)
    let ok = false
    try {
      Store.restore(e.data.code)
      ok = true
    } catch {
      /* not a backup: ignore */
    }
    opener.postMessage({ type: 'lockin-done', ok } satisfies Msg, OLD_ORIGIN)
    onDone(ok)
  }
  addEventListener('message', onMsg)
  opener.postMessage({ type: 'lockin-ready' } satisfies Msg, OLD_ORIGIN)
}

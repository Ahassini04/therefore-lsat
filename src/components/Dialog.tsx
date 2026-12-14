import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useKeys } from '../hooks'
import { Icon } from './Icon'
import { Notify } from './notify'

/** Modal dialog. Escape, the backdrop, or any [data-close] button closes it; focus returns afterwards. */
export function Dialog({ children, onClose, wide = false, label }: { children: ReactNode; onClose: () => void; wide?: boolean; label?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useKeys((e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  })
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    const el = box.current
    const f = el?.querySelector<HTMLElement>('[autofocus],[data-autofocus]') ?? el?.querySelector<HTMLElement>('button.pri') ?? el?.querySelector<HTMLElement>('button')
    f?.focus()
    return () => prev?.focus?.()
  }, [])
  return createPortal(
    <div
      className="dlg-back"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('[data-close]')) onClose()
      }}
    >
      <div ref={box} className={'dlg' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>,
    document.body,
  )
}

/** Renders pending ask() confirmations. */
export function ConfirmHost() {
  const list = useSyncExternalStore(Notify.subscribe, Notify.confirms)
  const c = list.at(-1)
  if (!c) return null
  const done = (ok: boolean) => Notify.dismissConfirm(c.id, ok)
  return (
    <Dialog key={c.id} onClose={() => done(false)} label={c.title}>
      <h2>{c.title}</h2>
      <p className="sub">{c.body}</p>
      <div className="row">
        <button className="btn" onClick={() => done(false)}>
          {c.no}
        </button>
        <button className={'btn ' + (c.danger ? 'ink' : 'pri')} data-autofocus onClick={() => done(true)}>
          {c.yes}
        </button>
      </div>
    </Dialog>
  )
}

/** Toasts and the Right/Wrong flash. */
export function FlashHost() {
  const list = useSyncExternalStore(Notify.subscribe, Notify.flashes)
  return (
    <>
      {list.map((f) =>
        f.tone === 'ink' ? (
          <div key={f.id} className="flash" style={{ background: 'var(--ink)', color: 'var(--bg)' }} role="status">
            {f.text}
          </div>
        ) : (
          <div key={f.id} className={'flash ' + f.tone} role="status">
            <span className="flash-i">
              <Icon name={f.tone === 'ok' ? 'check' : 'cross'} plain />
            </span>
            {f.text}
          </div>
        ),
      )}
    </>
  )
}

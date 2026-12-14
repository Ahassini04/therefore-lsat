/** Transient messages: toasts, the Right/Wrong flash in sprints, and yes/no confirmations. */

export interface Flash {
  id: number
  text: string
  tone: 'ink' | 'ok' | 'no'
}
export interface Confirm {
  id: number
  title: string
  body: string
  yes: string
  no: string
  danger: boolean
  resolve: (ok: boolean) => void
}

let flashes: Flash[] = []
let confirms: Confirm[] = []
let seq = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export const Notify = {
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
  flashes: () => flashes,
  confirms: () => confirms,
  dismissConfirm(id: number, ok: boolean) {
    const c = confirms.find((x) => x.id === id)
    confirms = confirms.filter((x) => x.id !== id)
    emit()
    c?.resolve(ok)
  },
}

function show(text: string, tone: Flash['tone'], ms: number) {
  const id = ++seq
  flashes = [...flashes, { id, text, tone }]
  emit()
  setTimeout(() => {
    flashes = flashes.filter((f) => f.id !== id)
    emit()
  }, ms)
}

export const toast = (text: string, ms = 2600) => show(text, 'ink', ms)
export const flashResult = (ok: boolean) => show(ok ? 'Right' : 'Wrong', ok ? 'ok' : 'no', 650)

/** In-page yes/no dialog. Resolves true for yes; Escape, Cancel or a click outside resolve false. */
export function ask(title: string, body: string, yes = 'Continue', no = 'Cancel', danger = false): Promise<boolean> {
  return new Promise((resolve) => {
    confirms = [...confirms, { id: ++seq, title, body, yes, no, danger, resolve }]
    emit()
  })
}

import { Store } from './storage'
import type { TypeCode } from './taxonomy'

export const TEXT_SIZES = ['15px', '17px', '19px', '22px'] as const
export type Theme = 'system' | 'light' | 'dark'

export interface SettingsValue {
  /** index into TEXT_SIZES for passages, stimuli and choices */
  size: number
  /** show the question type while practicing */
  showType: boolean
  theme: Theme
}

const DEFAULTS: SettingsValue = { size: 2, showType: true, theme: 'system' }

export const Settings = {
  get(): SettingsValue {
    return { ...DEFAULTS, ...(Store.doc<{ settings?: Partial<SettingsValue> }>('meta').settings ?? {}) }
  },
  set(patch: Partial<SettingsValue>) {
    Store.doc('meta').settings = { ...this.get(), ...patch, u: Date.now() }
    Store.persist('meta')
    applySettings()
  },
}

/** Pushes text size and theme onto <html>. */
export function applySettings() {
  const s = Settings.get()
  const root = document.documentElement
  root.style.setProperty('--qs', TEXT_SIZES[s.size] ?? TEXT_SIZES[1])
  if (s.theme === 'system') delete root.dataset.theme
  else root.dataset.theme = s.theme
}

/** Practice-set choices, remembered on this device. */
export interface PracticePrefs {
  types: TypeCode[]
  n: number | 'all'
  mode: 'learn' | 'timed'
  src: 'any' | 'unseen' | 'missed'
  diff: 'any' | 'easy' | 'med' | 'hard'
}
const PRAC_DEFAULTS: PracticePrefs = { types: ['FL', 'NA', 'ST', 'WK'], n: 10, mode: 'learn', src: 'any', diff: 'any' }

export const Prefs = {
  practice(): PracticePrefs {
    return { ...PRAC_DEFAULTS, ...(Store.local<Partial<PracticePrefs>>('prac') ?? {}) }
  },
  setPractice(p: Partial<PracticePrefs>) {
    Store.setLocal('prac', { ...this.practice(), ...p })
  },
  /** include the unscored section in full practice tests */
  unscored(): boolean {
    return Store.local<boolean>('unscored') !== false
  },
  setUnscored(v: boolean) {
    Store.setLocal('unscored', v)
  },
}

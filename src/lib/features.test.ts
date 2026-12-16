import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import bankJson from '../data/bank.json?raw'
import { Bank, addToBank, type Passage, type Question } from './bank'
import { Daily, type DailyRecord } from './daily'
import { logAnswers, type Mode } from './log'
import { groupPassages, smartMix } from './pick'
import { Why, WHY_CODES } from './review'
import { getStats } from './stats'
import { Store } from './storage'
import { addDays, dayKey } from './util'

const DAY = 864e5
/** "now" for every test: midday, so day boundaries are unambiguous */
const NOW = new Date(2026, 5, 15, 12, 0, 0).getTime()

beforeAll(() => {
  const raw = JSON.parse(bankJson) as { questions: Question[]; passages: Omit<Passage, 'qs'>[] }
  addToBank(raw.questions, raw.passages)
})
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  Store.wipe()
})
afterEach(() => vi.useRealTimers())

const lr = () => Bank.lr
/** log one answer `daysAgo` days before now (fractions allowed) */
const ans = (id: string, daysAgo: number, ok: boolean, mode: Mode = 'p', ch = ok ? Bank.byId[id].a : (Bank.byId[id].a + 1) % 5) =>
  logAnswers([[id, mode, ch, ok, 60, NOW - daysAgo * DAY]])

describe('bank', () => {
  it('loads every question with a valid answer and passage', () => {
    expect(Bank.qs.length).toBeGreaterThan(700)
    expect(Bank.rc.length).toBeGreaterThan(100)
    for (const q of Bank.qs) {
      expect(q.a).toBeGreaterThanOrEqual(0)
      expect(q.a).toBeLessThan(5)
      if (q.k === 'rc') expect(Bank.ps[q.p as string].qs).toContain(q.id)
    }
    expect(new Set(Bank.qs.map((q) => q.id)).size).toBe(Bank.qs.length)
  })
})

describe('review schedule', () => {
  it('brings a miss back two days later', () => {
    const [a, b] = lr()
    ans(a.id, 3, false)
    ans(b.id, 1, false)
    const R = getStats().rev
    expect(R.due).toEqual([a.id])
    expect(R.tomorrow).toBe(1)
    expect(R.active).toBe(2)
    expect(R.fixed).toBe(0)
  })
  it('counts a question fixed after two right answers on schedule', () => {
    const q = lr()[0]
    ans(q.id, 10, false) // due 8 days ago
    ans(q.id, 8, true) // step 2, due 1 day ago
    ans(q.id, 1, true) // fixed
    const S = getStats()
    expect(S.rev.fixed).toBe(1)
    expect(S.rev.active).toBe(0)
    expect(S.rev.due).toEqual([])
  })
  it('ignores a right answer given before the question is due', () => {
    const q = lr()[0]
    ans(q.id, 3, false) // due 1 day ago
    ans(q.id, 2.9, true) // too early to count
    const R = getStats().rev
    expect(R.due).toEqual([q.id])
    expect(R.fixed).toBe(0)
  })
  it('starts over when a reviewed question is missed again', () => {
    const q = lr()[0]
    ans(q.id, 10, false)
    ans(q.id, 8, true) // step 2, due a week later
    ans(q.id, 1.5, false) // missed again: due in half a day
    const S = getStats()
    expect(S.q[q.id].step).toBe(1)
    expect(S.rev.fixed).toBe(0)
  })
  it('puts "Show answer" in practice into review, but not a blank on a timed test', () => {
    const [a, b] = lr()
    ans(a.id, 3, false, 'p', -1)
    ans(b.id, 3, false, 't', -1)
    const R = getStats().rev
    expect(R.due).toEqual([a.id])
  })
  it('includes misses from sprints, tests and speed rounds', () => {
    const qs = lr().slice(0, 4)
    ;(['d', 't', 's', 'p'] as Mode[]).forEach((m, i) => ans(qs[i].id, 5, false, m))
    expect(getStats().rev.due.length).toBe(4)
  })
  it('never counts a question that was always right', () => {
    ans(lr()[0].id, 5, true)
    const R = getStats().rev
    expect(R.active + R.fixed).toBe(0)
  })
})

describe('miss reasons', () => {
  it('saves, replaces, clears and counts reasons', () => {
    const [a, b, c] = lr()
    Why.set(a.id, 'trap')
    Why.set(b.id, 'trap')
    Why.set(c.id, 'misread')
    expect(Why.get(a.id)).toBe('trap')
    Why.set(a.id, 'time')
    Why.set(c.id, null)
    expect(Why.get(c.id)).toBeNull()
    const n = Why.counts()
    expect(n).toMatchObject({ trap: 1, time: 1, misread: 0 })
    expect(Object.keys(n).sort()).toEqual([...WHY_CODES].sort())
  })
})

describe('smart mix', () => {
  it('gives n distinct questions, includes reading, and keeps passages together', () => {
    // a weak reading record makes reading types worth practising
    Bank.rc.slice(0, 20).forEach((q, i) => ans(q.id, 2, i % 3 === 0))
    let withRC = 0
    for (let k = 0; k < 60; k++) {
      const mix = smartMix(10)
      expect(mix.length).toBe(10)
      expect(new Set(mix.map((q) => q.id)).size).toBe(10)
      const ps = mix.filter((q) => q.k === 'rc').map((q) => q.p)
      if (ps.length) withRC++
      expect(new Set(ps).size).toBeLessThanOrEqual(2)
      // each passage's questions sit next to each other
      const order = ps.filter((p, i) => p !== ps[i - 1])
      expect(new Set(order).size).toBe(order.length)
    }
    expect(withRC).toBeGreaterThan(30)
  })
  it('works with no history at all', () => {
    expect(smartMix(10).length).toBe(10)
  })
  it('groupPassages keeps passage order', () => {
    const p = Object.values(Bank.ps).find((x) => x.qs.length >= 3) as Passage
    const qs = [Bank.byId[p.qs[2]], Bank.lr[0], Bank.byId[p.qs[0]]]
    expect(groupPassages(qs).map((q) => q.id)).toEqual([p.qs[0], p.qs[2], Bank.lr[0].id])
  })
})

describe('daily sprint records', () => {
  const rec = (pattern: string): DailyRecord => ({
    s: NOW,
    qs: lr()
      .slice(0, 15)
      .map((q) => q.id),
    a: [...pattern].map((c, i) => [i, c === 's' ? -1 : 0, c === 'r' ? 1 : 0, 20] as [number, number, 0 | 1, number]),
    done: true,
    u: NOW,
  })
  it('scores points and finds the best day, optionally leaving one out', () => {
    const y = addDays(dayKey(), -1)
    Store.doc('daily-2026')[y] = rec('rrrrrrrr') // 32
    Store.doc('daily-2026')[dayKey()] = rec('rrrrw') // 15
    Store.persist('daily-2026')
    expect(Daily.points(Daily.get(y) as DailyRecord)).toBe(32)
    expect(Daily.best()).toBe(32)
    expect(Daily.best(y)).toBe(15)
  })
})

describe('backup codes', () => {
  it('round-trips progress and rejects anything else', () => {
    ans(lr()[0].id, 3, false)
    Why.set(lr()[0].id, 'concept')
    const code = Store.backup()
    Store.wipe()
    expect(getStats().n).toBe(0)
    expect(Store.restore(code)).toBeGreaterThan(0)
    expect(getStats().rev.due).toEqual([lr()[0].id])
    expect(Why.get(lr()[0].id)).toBe('concept')
    expect(() => Store.restore('{"app":"other"}')).toThrow()
    expect(() => Store.restore('not json')).toThrow()
  })
})

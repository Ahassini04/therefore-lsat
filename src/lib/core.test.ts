import { describe, expect, it } from 'vitest'
import { sprintScore, type DailyRecord } from './daily'
import { BREAK_MIN, SECTION_MIN, examReducer, lrTargets, type ExamState } from './exam'
import { pctlText, toScaled } from './scoring'
import { mergeDoc } from './storage'
import { LR_TYPES } from './taxonomy'
import { addDays, dayKey, mmss, seeded, shuffle } from './util'

describe('scoring', () => {
  it('maps accuracy onto 120-180 and never goes backwards', () => {
    expect(toScaled(0)).toBe(120)
    expect(toScaled(1)).toBe(180)
    let prev = 0
    for (let p = 0; p <= 1.0001; p += 0.01) {
      const s = toScaled(Math.min(1, p))
      expect(s).toBeGreaterThanOrEqual(prev)
      prev = s
    }
  })
  it('describes percentiles', () => {
    expect(pctlText(120)).toBe('below 1st')
    expect(pctlText(152)).toBe('50th')
    expect(pctlText(180)).toBe('top 0.2%')
  })
})

describe('progress merging', () => {
  it('takes missing keys, keeps arrays, prefers newer objects', () => {
    const a = { x: [1, 'a'], o: { v: 1, u: 10 } }
    const b = { x: [2, 'b'], y: [3], o: { v: 2, u: 20 } }
    const [m, changed] = mergeDoc(a, b)
    expect(changed).toBe(true)
    expect(m).toEqual({ x: [1, 'a'], y: [3], o: { v: 2, u: 20 } })
    expect(mergeDoc(m, a)[1]).toBe(false)
  })
})

describe('utilities', () => {
  it('formats clocks and walks days', () => {
    expect(mmss(65)).toBe('1:05')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
  it('shuffles deterministically with a seed', () => {
    const a = shuffle([1, 2, 3, 4, 5, 6], seeded('x'))
    expect(shuffle([1, 2, 3, 4, 5, 6], seeded('x'))).toEqual(a)
    expect([...a].sort()).toEqual([1, 2, 3, 4, 5, 6])
  })
})

describe('section composition', () => {
  it('fills a 25-question LR section in proportion to type frequency', () => {
    const t = lrTargets(25)
    expect(t.reduce((s, x) => s + x.k, 0)).toBe(25)
    expect(t.map((x) => x.t).sort()).toEqual([...LR_TYPES].sort())
    expect(t.find((x) => x.t === 'FL')!.k).toBeGreaterThanOrEqual(3)
  })
})

const exam = (n: number, kind: ExamState['kind'] = 'full'): ExamState => ({
  id: 't', kind, title: 'T', created: 0, si: 0, qi: 0, phase: 'dir', ends: 0, hl: {}, hide: false, tool: null, color: 1, size: 1, mode: 't', warned: false,
  secs: Array.from({ length: n }, () => ({ kind: 'LR' as const, scored: true, qs: ['a', 'b', 'c'], min: SECTION_MIN, ans: [-1, -1, -1], fl: [0, 0, 0] as (0 | 1)[], out: [[], [], []], tm: [0, 0, 0], used: 0, start: 0 })),
})

describe('exam state', () => {
  it('runs the section clock and records time per question', () => {
    let s = examReducer(exam(3), { type: 'startSection', now: 1000 })
    expect(s.phase).toBe('sec')
    expect(s.ends).toBe(1000 + SECTION_MIN * 60000)
    s = examReducer(s, { type: 'answer', i: 2 })
    s = examReducer(s, { type: 'go', i: 1, now: 31000 })
    expect(s.secs[0].ans[0]).toBe(2)
    expect(s.secs[0].tm[0]).toBe(30)
    expect(s.qi).toBe(1)
  })

  it('toggles cross-outs and flags without mutating the old state', () => {
    const s0 = examReducer(exam(1), { type: 'startSection', now: 0 })
    const s1 = examReducer(s0, { type: 'strike', i: 3 })
    expect(s1.secs[0].out[0]).toEqual([3])
    expect(s0.secs[0].out[0]).toEqual([])
    expect(examReducer(s1, { type: 'strike', i: 3 }).secs[0].out[0]).toEqual([])
    expect(examReducer(s1, { type: 'flag' }).secs[0].fl[0]).toBe(1)
  })

  it('breaks after the second section of a full test and finishes after the last', () => {
    let s = exam(3)
    s = examReducer(examReducer(s, { type: 'startSection', now: 0 }), { type: 'endSection', now: 60000, auto: false })
    expect(s.phase).toBe('dir')
    s = examReducer(examReducer(s, { type: 'startSection', now: 70000 }), { type: 'endSection', now: 80000, auto: true })
    expect(s.phase).toBe('break')
    expect(s.ends).toBe(80000 + BREAK_MIN * 60000)
    expect(s.note).toMatch(/Time ran out/)
    s = examReducer(s, { type: 'endBreak' })
    s = examReducer(examReducer(s, { type: 'startSection', now: 90000 }), { type: 'endSection', now: 95000, auto: false })
    expect(s.phase).toBe('done')
    expect(s.secs[2].used).toBe(5)
  })

  it('ignores answers outside a running section', () => {
    const s = exam(1)
    expect(examReducer(s, { type: 'answer', i: 1 })).toBe(s)
  })
})

describe('sprint score', () => {
  /** answers: 'r' right, 'w' wrong, 's' skipped, each taking `sec` seconds */
  const run = (pattern: string, sec = 20): DailyRecord['a'] =>
    [...pattern].map((c, i) => [i, c === 's' ? -1 : 0, c === 'r' ? 1 : 0, sec] as [number, number, 0 | 1, number])

  it('rewards right answers and charges a little for wrong ones', () => {
    expect(sprintScore(run('rrrrr')).pts).toBe(20)
    expect(sprintScore(run('rrrrrwwwwwwwwww')).pts).toBe(10)
    expect(sprintScore(run('rrrrrrrrrrrwwws')).pts).toBe(41)
  })
  it('makes random guessing worth about nothing, even when fast', () => {
    expect(sprintScore(run('rrrwwwwwwwwwwww', 2)).pts).toBe(0)
  })
  it('gives a time bonus only for reaching the end, scaled by how well it went', () => {
    const all = sprintScore(run('r'.repeat(15), 16))
    expect(all.left).toBe(60)
    expect(all.bonus).toBe(6)
    expect(all.pts).toBe(66)
    expect(sprintScore(run('r'.repeat(10), 16)).bonus).toBe(0)
    expect(sprintScore(run('rsssssssssssssss'.slice(0, 15), 1)).bonus).toBeLessThanOrEqual(2)
  })
  it('counts time spent away from the sprint against the bonus', () => {
    // 15 right in 4 minutes of answering, but only 10 seconds really left on the clock
    expect(sprintScore(run('r'.repeat(15), 16), 15, 10).left).toBe(10)
    expect(sprintScore(run('r'.repeat(15), 16), 15, 10).bonus).toBe(1)
  })
})

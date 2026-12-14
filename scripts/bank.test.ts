import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { compile, paras } from './bank-compiler.ts'

const dir = join(import.meta.dirname, '..', 'content')
const files = readdirSync(dir)
  .filter((f) => f.endsWith('.txt'))
  .map((name) => ({ name, text: readFileSync(join(dir, name), 'utf8') }))

describe('question bank', () => {
  const res = compile(files)

  it('compiles without errors', () => {
    expect(res.errors).toEqual([])
    expect(res.questions.length).toBeGreaterThan(0)
  })

  it('gives every question five choices, a valid answer and an explanation', () => {
    for (const q of res.questions) {
      expect(q.c, q.id).toHaveLength(5)
      expect(q.a, q.id).toBeGreaterThanOrEqual(0)
      expect(q.a, q.id).toBeLessThan(5)
      expect(q.x.length, q.id).toBeGreaterThan(20)
      expect(q.w[q.a], q.id).toBe('')
    }
  })

  it('attaches reading questions to a passage and LR questions to a stimulus', () => {
    const ps = new Set(res.passages.map((p) => p.id))
    for (const q of res.questions) {
      if (q.k === 'rc') expect(ps.has(q.p ?? ''), q.id).toBe(true)
      else expect(q.s?.length, q.id).toBeGreaterThan(0)
    }
  })

  it('has no duplicate choices within a question', () => {
    for (const q of res.questions) expect(new Set(q.c).size, q.id).toBe(5)
  })
})

describe('compiler', () => {
  it('joins wrapped lines and keeps paragraphs', () => {
    expect(paras(['one', 'two', '', 'three'])).toBe('one two\nthree')
  })

  it('parses a question block', () => {
    const text = [
      '=== x-1 | FL | 2 | CAU',
      'Stimulus line one',
      'continues here.',
      '? The reasoning is flawed because it',
      'A) a',
      'B) b',
      'C) c',
      'D) d',
      'E) e',
      '* C',
      '> Because c.',
      '- A: not a',
      '- B: not b',
      '- D: not d',
      '- E: not e',
    ].join('\n')
    const r = compile([{ name: 't.txt', text }])
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect(r.questions[0]).toMatchObject({ id: 'x-1', k: 'lr', t: 'FL', d: 2, g: 'CAU', s: 'Stimulus line one continues here.', a: 2, w: ['not a', 'not b', '', 'not d', 'not e'] })
  })

  it('reports malformed questions', () => {
    const r = compile([{ name: 't.txt', text: '=== bad | ZZ | 9\nstim\n? stem\nA) a\n* F' }])
    expect(r.errors.join(' ')).toMatch(/unknown type/)
    expect(r.errors.join(' ')).toMatch(/difficulty/)
    expect(r.errors.join(' ')).toMatch(/1 choices/)
    expect(r.errors.join(' ')).toMatch(/bad answer/)
  })
})

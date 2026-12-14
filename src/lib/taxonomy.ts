/**
 * Question taxonomy. Shared by the app and the bank compiler (scripts/), so keep it free of DOM code.
 * `w` is roughly how many questions of the type appear among the ~76 scored questions of one LSAT;
 * it drives the "points lost per test" numbers and the mix of generated sections.
 */

export const FAMS = {
  gap: { n: 'Argument analysis', d: 'Assumptions, strengthen, weaken, flaw' },
  inf: { n: 'Inference', d: 'Draw conclusions and explain discrepancies' },
  str: { n: 'Structure', d: 'Describe and match how arguments work' },
  rc: { n: 'Reading comprehension', d: 'Passages with five to eight questions each' },
} as const
export type FamCode = keyof typeof FAMS

export interface TypeInfo {
  n: string
  f: FamCode
  w: number
  tip: string
}

export const TYPES = {
  FL: { n: 'Flaw', f: 'gap', w: 7, tip: 'Name the gap before reading the choices. Watch for causation, reversed conditionals, bad samples and shifting terms.' },
  NA: { n: 'Necessary assumption', f: 'gap', w: 4.5, tip: 'Negate each choice. If the negation wrecks the argument, the argument needs that choice.' },
  SA: { n: 'Sufficient assumption', f: 'gap', w: 2.5, tip: 'Pick the choice that, added to the premises, guarantees the conclusion. Bridge the new term in the conclusion.' },
  ST: { n: 'Strengthen', f: 'gap', w: 4, tip: 'Find the gap, then pick the fact that makes the conclusion more likely. It does not have to prove it.' },
  WK: { n: 'Weaken', f: 'gap', w: 4.5, tip: 'Look for an alternative explanation, or a reason the evidence does not reach the conclusion.' },
  EV: { n: 'Evaluate', f: 'gap', w: 0.8, tip: 'Pick the question whose answer cuts both ways: one answer helps the argument, the other hurts it.' },
  PJ: { n: 'Principle: justify', f: 'gap', w: 2.5, tip: 'The right principle links the premises to the conclusion, usually as a rule whose condition the facts meet.' },
  MBT: { n: 'Must be true', f: 'inf', w: 3, tip: 'Use only what is stated. Chain the conditionals and reject anything that goes beyond the facts.' },
  MSS: { n: 'Most strongly supported', f: 'inf', w: 4, tip: 'Prefer the modest claim the facts firmly back over the bold claim they only hint at.' },
  MBF: { n: 'Cannot be true', f: 'inf', w: 0.8, tip: 'Four choices could be true. Find the one the statements rule out.' },
  PX: { n: 'Explain a discrepancy', f: 'inf', w: 3, tip: 'Accept both facts as true, then find the one that lets them sit together.' },
  PA: { n: 'Principle: apply', f: 'inf', w: 1.5, tip: 'Check that the situation meets every condition of the principle, then check the outcome it requires.' },
  MC: { n: 'Main conclusion', f: 'str', w: 2.5, tip: 'Ask which claim the others support. Watch for intermediate conclusions and opposing views.' },
  RL: { n: 'Role of a statement', f: 'str', w: 2.5, tip: 'Find the main conclusion first, then decide whether the statement supports it, opposes it, or is it.' },
  MR: { n: 'Method of reasoning', f: 'str', w: 1.5, tip: 'Describe what the argument does, step by step, in abstract terms, then match the description.' },
  PI: { n: 'Point at issue', f: 'str', w: 1.5, tip: 'The answer is a claim one speaker affirms and the other denies. Both must have an opinion on it.' },
  PR: { n: 'Parallel reasoning', f: 'str', w: 1.5, tip: 'Match the form and the strength of the conclusion, not the topic.' },
  PF: { n: 'Parallel flaw', f: 'str', w: 1.5, tip: 'Name the flaw first, then find the choice that commits the same flaw.' },
  RMP: { n: 'Main point and purpose', f: 'rc', w: 3, tip: 'The main point covers the whole passage, not one paragraph.' },
  RD: { n: 'Stated detail', f: 'rc', w: 4, tip: 'Go back to the text. The answer is stated, usually in different words.' },
  RI: { n: 'Inference', f: 'rc', w: 8, tip: 'Stay close to the text. The right answer follows with very little extrapolation.' },
  RF: { n: 'Function of a part', f: 'rc', w: 3, tip: 'Ask why the author included it: an example, an objection, support, or a contrast.' },
  RA: { n: 'Author’s attitude', f: 'rc', w: 2, tip: 'Track the author’s own word choices. LSAT authors are rarely extreme.' },
  RN: { n: 'Analogy and application', f: 'rc', w: 2, tip: 'State the relationship in the passage abstractly, then find the same relationship.' },
  RS: { n: 'Strengthen or weaken', f: 'rc', w: 1.5, tip: 'Treat it like a Logical Reasoning question: identify the claim, then test each choice against it.' },
  RO: { n: 'Organization', f: 'rc', w: 1.5, tip: 'Map what each paragraph does, in order, before reading the choices.' },
  RX: { n: 'Comparing passages', f: 'rc', w: 2, tip: 'Ask what each passage says about the same issue, and where they agree or split.' },
} as const satisfies Record<string, TypeInfo>

export type TypeCode = keyof typeof TYPES
export const TYPE_CODES = Object.keys(TYPES) as TypeCode[]
export const LR_TYPES = TYPE_CODES.filter((t) => TYPES[t].f !== 'rc')
export const RC_TYPES = TYPE_CODES.filter((t) => TYPES[t].f === 'rc')

export const TAGS = {
  CAU: 'Cause and effect',
  CON: 'Conditional logic',
  NUM: 'Numbers and percentages',
  SAM: 'Samples and surveys',
  ANA: 'Analogies and comparisons',
  TERM: 'Shifting terms',
  SRC: 'Sources and attacks',
  PLAN: 'Plans and predictions',
  VAL: 'Values and principles',
} as const
export type TagCode = keyof typeof TAGS

export const isTypeCode = (t: string): t is TypeCode => Object.hasOwn(TYPES, t)
export const isTagCode = (t: string): t is TagCode => Object.hasOwn(TAGS, t)
export const typeName = (t: string): string => (isTypeCode(t) ? TYPES[t].n : t)
export const typeInfo = (t: TypeCode): TypeInfo => TYPES[t]

export const SECTION_NAME = {
  LR: 'Logical Reasoning',
  RC: 'Reading Comprehension',
  MIX: 'Mixed practice set',
} as const
export type SectionKind = keyof typeof SECTION_NAME

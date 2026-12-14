import { ordinal } from './util'

/** Fraction correct -> 120-180 scaled score. Approximate, based on typical recent conversion tables. */
export const SCALE: [number, number][] = [
  [0, 120], [0.1, 120], [0.16, 125], [0.22, 130], [0.29, 135], [0.36, 140], [0.44, 145], [0.53, 150], [0.62, 155],
  [0.71, 160], [0.8, 165], [0.87, 170], [0.9, 172], [0.94, 175], [0.96, 177], [0.985, 179], [1, 180],
]
/** Scaled score -> approximate percentile. */
export const PCTL: [number, number][] = [
  [120, 0], [125, 0.5], [130, 2], [135, 5], [140, 12], [145, 25], [148, 35], [150, 43], [152, 50], [155, 61],
  [158, 72], [160, 79], [163, 87], [165, 91], [168, 95], [170, 97], [172, 98.4], [175, 99.4], [180, 99.9],
]

export function interp(t: [number, number][], x: number): number {
  if (x <= t[0][0]) return t[0][1]
  for (let i = 1; i < t.length; i++) {
    if (x <= t[i][0]) {
      const [x0, y0] = t[i - 1]
      const [x1, y1] = t[i]
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
    }
  }
  return t[t.length - 1][1]
}

export const toScaled = (fraction: number) => Math.round(interp(SCALE, fraction))
export const percentile = (score: number) => interp(PCTL, score)
export function pctlText(score: number): string {
  const p = percentile(score)
  if (p >= 99) return p >= 99.8 ? 'top 0.2%' : '99th'
  return p < 1 ? 'below 1st' : ordinal(Math.round(p))
}

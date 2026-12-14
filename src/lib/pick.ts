import { Bank, type Question } from './bank'
import type { PracticePrefs } from './settings'
import { getStats } from './stats'
import type { TypeCode } from './taxonomy'
import { shuffle } from './util'

export function poolFor({ types, src = 'any', diff = 'any' }: { types: Set<TypeCode>; src?: PracticePrefs['src']; diff?: PracticePrefs['diff'] }) {
  const S = getStats()
  return Bank.qs.filter(
    (q) =>
      types.has(q.t) &&
      (diff === 'any' || (diff === 'easy' ? q.d <= 2 : diff === 'med' ? q.d === 3 : q.d >= 4)) &&
      (src === 'any' || (src === 'unseen' ? !S.q[q.id] : S.q[q.id]?.ok === false)),
  )
}

/** Unseen questions (shuffled) first, then the least recently seen. */
export function freshFirst(list: Question[], r: () => number = Math.random): Question[] {
  const S = getStats()
  const unseen = shuffle(
    list.filter((q) => !S.q[q.id]),
    r,
  )
  const seen = list.filter((q) => S.q[q.id]).sort((a, b) => S.q[a.id].last - S.q[b.id].last)
  return unseen.concat(seen)
}

/** Keep each passage's questions together, in passage order. */
export function groupPassages(list: Question[]): Question[] {
  const out: Question[] = []
  const done = new Set<string>()
  for (const q of list) {
    if (q.k !== 'rc' || !q.p) {
      out.push(q)
      continue
    }
    if (done.has(q.p)) continue
    done.add(q.p)
    const ids = new Set(list.filter((x) => x.p === q.p).map((x) => x.id))
    for (const id of Bank.ps[q.p].qs) if (ids.has(id)) out.push(Bank.byId[id])
  }
  return out
}

/** n LR questions, each type drawn in proportion to the points it currently costs. */
export function smartMix(n: number): Question[] {
  const S = getStats()
  const byT: Partial<Record<TypeCode, Question[]>> = {}
  for (const q of freshFirst(Bank.lr)) (byT[q.t] ??= []).push(q)
  const rows = S.rows.filter((r) => byT[r.t])
  const out: Question[] = []
  for (let i = 0; i < n && rows.length; i++) {
    const tot = rows.reduce((s, r) => s + r.lost + 0.2, 0)
    let x = Math.random() * tot
    let pick = rows[0]
    for (const r of rows) {
      x -= r.lost + 0.2
      if (x <= 0) {
        pick = r
        break
      }
    }
    const list = byT[pick.t] as Question[]
    const q = list.shift()
    if (q) out.push(q)
    if (!list.length) rows.splice(rows.indexOf(pick), 1)
  }
  return out
}

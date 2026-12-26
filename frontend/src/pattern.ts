import type { Category, Judgement, JudgedUnit } from './types.ts'

export interface Tally { category: Category; kept: number; lost: number }

export const CATEGORY_NAME: Record<Category, string> = {
  number: 'Numbers',
  negation: 'The word “not”',
  timing: 'Timing',
  condition: 'Ifs and unlesses',
  sensitive: 'What feels embarrassing',
  detail: 'Small details',
}
const IN_SENTENCE: Record<Category, string> = {
  number: 'numbers',
  negation: 'the word “not”',
  timing: 'the timing',
  condition: 'the ifs and unlesses',
  sensitive: 'what feels embarrassing',
  detail: 'small details',
}

// Breaks ties between tips: what is most dangerous to get wrong comes first.
const TIP_ORDER: Category[] = ['negation', 'number', 'condition', 'timing', 'sensitive', 'detail']

// Below this many facts, one slip would swing the verdict, so we don't call it a pattern.
const ENOUGH = 3
const ENOUGH_IN_SCENE = 8
const NEARLY_ALL = 0.75

export function tally(units: JudgedUnit[]): Tally[] {
  return (Object.keys(CATEGORY_NAME) as Category[])
    .map((category) => {
      const judged = units.filter((u) => u.category === category && u.status !== 'unclear')
      const kept = judged.filter((u) => u.status === 'intact').length
      return { category, kept, lost: judged.length - kept }
    })
    .filter((t) => t.kept + t.lost > 0)
}

export function mostLost(units: JudgedUnit[]): Category | null {
  const worst = tally(units)
    .filter((t) => t.lost > 0)
    .sort((a, b) => b.lost - a.lost || TIP_ORDER.indexOf(a.category) - TIP_ORDER.indexOf(b.category))[0]
  return worst?.category ?? null
}

/** First try against last try, over the retried turns. Counts only facts judged both times, so the totals match. */
export function improvement(turns: Judgement[][]): { first: number; last: number; total: number } | null {
  const pairs = turns.filter((tries) => tries.length > 1).flatMap((tries) =>
    tries[0].units.flatMap((first) => {
      const last = tries[tries.length - 1].units.find((u) => u.id === first.id)
      return last && first.status !== 'unclear' && last.status !== 'unclear' ? [{ first, last }] : []
    }),
  )
  if (!pairs.length) return null
  return {
    first: pairs.filter((p) => p.first.status === 'intact').length,
    last: pairs.filter((p) => p.last.status === 'intact').length,
    total: pairs.length,
  }
}

export function patternSentence(tallies: Tally[]): { headline: string; caveat: string | null; weak?: Category } {
  const lostTotal = tallies.reduce((n, t) => n + t.lost, 0)
  const total = tallies.reduce((n, t) => n + t.kept + t.lost, 0)
  if (total === 0) return { headline: 'Nothing here was clear enough to count.', caveat: 'So there is no pattern to show.' }
  if (total < ENOUGH_IN_SCENE) return { headline: `${total - lostTotal} of ${total} crossed.`, caveat: 'That’s too few facts to call a pattern.' }
  if (lostTotal === 0) return { headline: 'Everything we could judge crossed.', caveat: 'This is one scene. A harder one may show more.' }

  const enough = tallies.filter((t) => t.kept + t.lost >= ENOUGH)
  const rate = (t: Tally) => t.lost / (t.kept + t.lost)
  const weak = enough.filter((t) => t.lost >= 2 && rate(t) >= 0.4).sort((a, b) => rate(b) - rate(a) || b.lost - a.lost)[0]
  const strong = enough.filter((t) => rate(t) <= 0.2).sort((a, b) => b.kept - a.kept)[0]

  if (!strong && lostTotal / total >= NEARLY_ALL) {
    return {
      headline: lostTotal === total ? 'Nothing crossed intact this time.' : `Only ${total - lostTotal} of ${total} facts crossed.`,
      caveat: 'That’s too much to put down to one kind of fact.',
    }
  }

  const caveat = 'This is one scene, so treat it as a hint.'
  if (weak && strong) return { headline: `You carried ${IN_SENTENCE[strong.category]}. You lost ${IN_SENTENCE[weak.category]}.`, caveat, weak: weak.category }
  if (weak) return { headline: `You lost ${IN_SENTENCE[weak.category]}.`, caveat, weak: weak.category }
  if (strong) return { headline: `You carried ${IN_SENTENCE[strong.category]}.`, caveat: 'What you lost was scattered, with no clear pattern.' }
  return { headline: `${total - lostTotal} of ${total} facts crossed.`, caveat: 'What you lost was too scattered, or too little, to call a pattern.' }
}

export function resultSentence({ units }: Pick<Judgement, 'units'>): string {
  const n = (s: JudgedUnit['status']) => units.filter((u) => u.status === s).length
  const missing = n('missing'), changed = n('changed'), unclear = n('unclear')
  const parts: string[] = []
  if (missing) parts.push(`${missing} fell.`)
  if (changed) parts.push(`${changed} arrived changed.`)
  if (!parts.length) {
    parts.push(unclear === units.length ? 'We couldn’t tell what crossed.' : unclear ? 'Everything we could judge crossed.' : 'Every fact crossed.')
  } else {
    parts.unshift(`${n('intact')} of ${units.length - unclear} crossed.`)
  }
  return parts.join(' ')
}

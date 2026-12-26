import assert from 'node:assert/strict'
import test from 'node:test'
import { improvement, mostLost, patternSentence, resultSentence, tally } from './pattern.ts'
import type { Category, JudgedUnit, Status } from './types.ts'

const unit = (category: Category, status: Status): JudgedUnit => ({ id: Math.random().toString(), label: '', category, status, confidence: 1 })
const units = (category: Category, ...s: Status[]) => s.map((x) => unit(category, x))

test('unclear facts are not counted', () => {
  assert.deepEqual(tally(units('number', 'intact', 'unclear', 'missing')), [{ category: 'number', kept: 1, lost: 1 }])
  assert.equal(tally(units('number', 'unclear')).length, 0)
})

test('names a pattern only with three or more facts in a category', () => {
  const thin = patternSentence(tally([...units('sensitive', 'missing', 'missing'), ...units('number', 'intact', 'intact'), ...units('timing', 'intact', 'intact'), ...units('detail', 'intact', 'intact')]))
  assert.equal(thin.headline, '6 of 8 facts crossed.')
  const enough = patternSentence(tally([...units('sensitive', 'missing', 'changed', 'intact'), ...units('number', 'intact', 'intact', 'intact', 'intact', 'intact')]))
  assert.equal(enough.headline, 'You carried numbers. You lost what feels embarrassing.')
})

test('a handful of facts draws no conclusion', () => {
  assert.match(patternSentence(tally(units('number', 'missing', 'missing', 'intact'))).caveat!, /too few/)
  assert.match(patternSentence(tally(units('number', 'missing'))).caveat!, /too few/)
  assert.match(patternSentence([]).headline, /clear enough/)
})

test('result sentence never blames the user for unclear facts', () => {
  const j = (u: JudgedUnit[]) => resultSentence({ units: u })
  assert.equal(j(units('number', 'intact', 'unclear')), 'Everything we could judge crossed.')
  assert.equal(j(units('number', 'unclear')), 'We couldn’t tell what crossed.')
  assert.equal(j(units('number', 'intact', 'missing', 'unclear', 'changed')), '1 of 3 crossed. 1 fell. 1 arrived changed.')
})

test('a tie on loss rate names the kind with more facts lost', () => {
  const tied = [...units('number', 'missing', 'missing', 'missing'), ...units('sensitive', 'missing', 'missing', 'missing', 'changed'), ...units('detail', 'intact', 'intact', 'intact')]
  const { headline, weak } = patternSentence(tally(tied))
  assert.equal(headline, 'You carried small details. You lost what feels embarrassing.')
  assert.equal(weak, 'sensitive')
})

test('losing nearly everything is not called a pattern', () => {
  const all = [...units('number', 'missing', 'missing', 'missing'), ...units('sensitive', 'missing', 'missing', 'missing'), ...units('timing', 'missing', 'changed', 'missing')]
  assert.equal(patternSentence(tally(all)).headline, 'Nothing crossed intact this time.')
  const nearly = patternSentence(tally([...all, unit('detail', 'intact')]))
  assert.equal(nearly.headline, 'Only 1 of 10 facts crossed.')
  assert.equal(nearly.weak, undefined)
})

test('the tip follows the kind lost most, with a fixed order for ties', () => {
  assert.equal(mostLost([...units('detail', 'missing', 'changed'), ...units('negation', 'missing')]), 'detail')
  assert.equal(mostLost([...units('detail', 'missing'), ...units('negation', 'changed')]), 'negation')
  assert.equal(mostLost(units('number', 'intact', 'unclear')), null)
})

test('improvement compares the first and last try over the same facts', () => {
  const judged = (...s: Status[]) => ({ source_text: '', source_text_en: null, additions: [], units: s.map((x, i) => ({ ...unit('detail', x), id: `u${i}` })) })
  const retried = [judged('missing', 'changed', 'intact', 'unclear'), judged('missing', 'missing', 'missing', 'missing'), judged('intact', 'missing', 'unclear', 'intact')]
  assert.deepEqual(improvement([retried, [judged('missing', 'missing')]]), { first: 0, last: 1, total: 2 })
  assert.equal(improvement([[judged('missing')]]), null)
  assert.equal(improvement([[judged('unclear'), judged('intact')]]), null)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import { patternSentence, resultSentence, tally } from './pattern.ts'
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

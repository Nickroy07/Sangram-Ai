import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from '../.smoke/replay-fixture.js'
import {decisionBrief} from '../src/pages/app/decisionBrief.js'
import {reviewPositions} from '../src/pages/app/reviewPositions.js'

test('repetition and a response are separate from evidence',()=>{
  const {completed:b}=fixture()
  const falsePremise='The Moon is a star.'
  b.messages[0].text=b.messages[1].text=b.messages[6].text=falsePremise
  b.messages[3].text='The Moon is a satellite.'
  b.messages[3].challenges=falsePremise
  b.messages[2].challenges='This quote is missing.'
  const r=reviewPositions(decisionBrief(b))
  assert(r[0].repeated && r[0].carried)
  assert.deepEqual(r[0].replies.map(m=>m.id),['luma-2B'])
  assert.equal(r[1].replies.length,0)
  assert.equal(r[0].source.text,falsePremise)
  assert.equal(r[0].replies[0].text,'The Moon is a satellite.')
  assert(!JSON.stringify(r).includes('https://'))
  assert(!('verified' in r[0]))
})

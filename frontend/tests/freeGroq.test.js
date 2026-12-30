import test from 'node:test'
import assert from 'node:assert/strict'
import { freePair } from '../src/pages/app/arenaPolicy.js'

test('Groq preview requires exactly the two project models, both available', () => {
  const a = { provider: 'Groq', id: 'oss120', apiModel: 'openai/gpt-oss-120b', is_available: true }
  const b = { ...a, id: 'oss20', apiModel: 'openai/gpt-oss-20b' }
  assert.deepEqual(freePair([b, a]), [a, b])
  for (const list of [[a], [a,a], [a,b,b], [a,{...b,is_available:false}], [a,{...b,apiModel:'other'}]]) {
    assert.deepEqual(freePair(list), [])
  }
})

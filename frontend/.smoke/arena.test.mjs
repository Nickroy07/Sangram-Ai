import test from 'node:test'
import assert from 'node:assert/strict'
import { freePair, chooseModel, initialOrder, draftLimits } from '../src/pages/app/arenaPolicy.js'

import { normalizeWorkspaceReturn } from '../src/utils/workspaceReturn.js'

const gemma = { id: 'gemma', apiModel: 'google/gemma-4-26b-a4b-it:free', provider: 'OpenRouter', is_available: true }
const nemotron_lightning = { ...gemma, id: 'nemotron_lightning', apiModel: 'nvidia/nemotron-3.5-lightning:free' }
const pair = [gemma, nemotron_lightning]
const normal = ['gemma','nemotron_lightning']
const reversed = ['nemotron_lightning','gemma']

test('free aliases require unique exact available OpenRouter records', () => {
  assert.deepEqual(freePair([nemotron_lightning, gemma]), pair)
  for (const list of [
    [{...gemma, id:'ember'}, {...nemotron_lightning, id:'nemotron'}],
    [], null, [gemma], [gemma, gemma], [gemma, gemma, nemotron_lightning],
    [{...gemma,provider:'Meta'}, nemotron_lightning], [gemma, {...nemotron_lightning,apiModel:nemotron_lightning.apiModel.slice(0,-5)}],
    [gemma, {...nemotron_lightning,apiModel:gemma.apiModel}], pair.map(m => ({...m,is_available:false})),
    [gemma, {...nemotron_lightning, is_available: 'true'}], [gemma, {...nemotron_lightning, id:'paid'}],
  ]) assert.deepEqual(freePair(list), [])
})

test('each selector swaps either way and never duplicates', () => {
  for (const i of [0,1]) {
    assert.deepEqual(chooseModel(normal,i,reversed[i]),reversed)
    assert.deepEqual(chooseModel(reversed,i,normal[i]),normal)
    assert.deepEqual(chooseModel(normal,i,'paid'),normal)
  }
})
test('draft before preferences, partial and duplicate selections', () => {
  assert.deepEqual(initialOrder(pair, reversed, normal), reversed)
  assert.deepEqual(initialOrder(pair, ['invalid','gemma'], normal), reversed)
  assert.deepEqual(initialOrder(pair, ['gemma','gemma'], reversed), normal)
  assert.deepEqual(initialOrder(pair, [], reversed), reversed)
  assert.deepEqual(initialOrder([], [], normal), [])
})
test('question counts trimmed Unicode code points including Hindi, emoji and newlines', () => {
  for (const length of [9,10,1000,1001]) {
    const sample = 'नमस्ते\n🙂'
    const question = '  ' + sample + '🙂'.repeat(length - Array.from(sample).length) + ' \n'
    const result = draftLimits(question, '')
    assert.equal(result.length, length)
    assert.equal(result.valid, [10,1000].includes(length))
  }
})
test('context includes all whitespace and counts code points', () => {
  const context = '🙂'.repeat(3998) + '\n '
  assert.equal(draftLimits('What if we tried?',context).valid,true)
  assert.equal(draftLimits('What if we tried?',context+' ').valid,false)
})
test('return paths preserve drafts while keeping routing local', () => {
  const path = '/app/arena/new?q=test&context=A%26B&m1=nemotron_lightning&m2=gemma#draft'
  assert.deepEqual(normalizeWorkspaceReturn(path), {
    path: '/app/arena/new#draft', draft: {q:'test', context:'A&B', m1:'nemotron_lightning', m2:'gemma'}
  })
  for (const bad of ['//external.test','/application','/app\\evil',null]) assert.equal(normalizeWorkspaceReturn(bad).path,'/app')
})

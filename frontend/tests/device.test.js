import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deviceAnswer, deviceDebate, deviceModels, devicePair } from '../src/pages/app/device.js'
import { normalizeWorkspaceReturn } from '../src/utils/workspaceReturn.js'
import { openingComparison } from '../src/components/comparisonData.js'
import { freePair } from '../src/pages/app/arenaPolicy.js'

test('device choices are distinct, pinned and isolated from the cloud catalog', () => {
  assert.equal(deviceModels.length, 4)
  for (const m of deviceModels) {
    assert.match(m.revision, /^[0-9a-f]{40}$/)
    assert.match(m.repo, /^(onnx-community|HuggingFaceTB)\/[\w.-]+$/)
    assert.equal(devicePair([m.id, m.id], true), null)
  }
  assert.deepEqual(freePair(deviceModels), [])
  assert.equal(devicePair(['smol135', 'oss120'], true), null)
  assert.equal(devicePair(['smol135', 'deepseek15'], false), null)
  assert.equal(devicePair(['deepseek15', 'qwen05'], true)[0].name, 'DeepSeek R1 Distill Qwen 1.5B')
  assert.ok(devicePair(['smol360', 'smol135'], false))
  assert.deepEqual(normalizeWorkspaceReturn('/app/arena/new?mode=device&consent=yes').draft, {mode:'device'})
  assert.deepEqual(normalizeWorkspaceReturn('/app/arena/new?mode=else').draft, {})
})

test('device debate has independent openings, four exchanges and one synthesis by A', async () => {
  const calls = [], events = []
  const models = devicePair(['smol360', 'smol135'], false)
  const finalAnswer = await deviceDebate(models, 'What to plant?', 'Sunny garden', async (slot, prompt) => {
    calls.push({slot, prompt})
    return 'reply-' + calls.length
  }, event => events.push(event))
  assert.deepEqual(calls.map(c => c.slot), [0,1,0,1,0,1,0,1,0])
  for (const {prompt} of calls) assert.match(prompt, /Sunny garden/)
  assert.doesNotMatch(calls[1].prompt, /reply-1/)
  assert.match(calls[2].prompt, /reply-2/)
  assert.match(calls[3].prompt, /reply-1/)
  assert.doesNotMatch(calls[3].prompt, /reply-3/)
  assert.match(calls[8].prompt, /reply-7[\s\S]*reply-8/)
  const messages = events.filter(e => e.kind === 'reply').map(e => e.message)
  assert.equal(messages.length, 8)
  assert.equal(finalAnswer, 'reply-9')
  assert.equal(openingComparison({status:'completed', messages, finalAnswer}).length, 3)
})

test('local answers omit unfinished reasoning and clipped trailing sentences', () => {
  const finished = 'Start with basil and compare the yields next season.'
  assert.equal(deviceAnswer('<think>scratch</think>' + finished + ' But in the'), finished)
  assert.equal(deviceAnswer('Use 2.5 litres.'), 'Use 2.5 litres.')
  assert.throws(() => deviceAnswer('<think>unfinished'))
})

test('failed local inference stops without retry or provider fallback', async () => {
  let calls = 0
  const pair = devicePair(['qwen05','smol360'], true)
  await assert.rejects(deviceDebate(pair, 'An example question', '', async () => {
    calls++
    throw new Error('Device lost')
  }, () => {}), /Device lost/)
  assert.equal(calls, 1)
})

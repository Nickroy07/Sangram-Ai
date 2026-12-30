import test from 'node:test'
import assert from 'node:assert/strict'
import { clearHistory, deleteHistoryEntry, loadHistory, saveBattleToHistory } from '../src/services/historyStore.js'
import { decodeDemoHash, encodeDemoState } from '../src/services/shareLink.js'

const KEY = 'sangram-ai.history.v1'
const values = new Map()
globalThis.window = {
  localStorage: {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key)
  }
}
globalThis.location = { origin: 'https://arena.example', pathname: '/arena' }

const battle = {
  question: 'Which approach has fewer risks?',
  fighters: [{ modelId: 'a', name: 'Model A' }, { modelId: 'b', name: 'Model B' }],
  messages: [{ text: 'One answer', speaker: 'A' }],
  finalAnswer: 'Compare the tradeoffs.',
  source: 'local-mock'
}

test('history saves, loads, deletes, and clears a completed battle', () => {
  values.clear()
  const saved = saveBattleToHistory(battle)
  assert.ok(saved?.id)
  assert.equal(loadHistory()[0].question, battle.question)
  assert.deepEqual(deleteHistoryEntry(saved.id), [])
  assert.deepEqual(loadHistory(), [])
  saveBattleToHistory(battle)
  clearHistory()
  assert.deepEqual(loadHistory(), [])
})

test('history ignores corrupt storage and rejects incomplete battles', () => {
  values.set(KEY, '{broken')
  assert.deepEqual(loadHistory(), [])
  assert.equal(values.has(KEY), false)
  assert.equal(saveBattleToHistory({ ...battle, messages: [] }), null)
})

test('share links round trip Unicode questions and model identities', () => {
  const url = encodeDemoState({ question: 'Compare café and 茶', modelIds: ['a', 'b'], archetypeIds: ['analyst', 'builder'] })
  assert.ok(url.startsWith('https://arena.example/arena#demo='))
  assert.deepEqual(decodeDemoHash(new URL(url).hash), {
    question: 'Compare café and 茶',
    modelIds: ['a', 'b'],
    archetypeIds: ['analyst', 'builder']
  })
})

test('malformed share links are ignored', () => {
  assert.equal(decodeDemoHash('#demo=not-valid'), null)
  assert.equal(encodeDemoState({ question: '', modelIds: ['a', 'b'] }), null)
})

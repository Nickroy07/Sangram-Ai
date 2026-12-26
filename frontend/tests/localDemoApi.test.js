import test from 'node:test'
import assert from 'node:assert/strict'
import { localDemoRequest, resetLocalDemo, subscribeLocalDemoBattle } from '../src/services/localDemoApi.js'

const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
}

const request = (path, method = 'GET', body) => localDemoRequest(path, {
  method,
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
})

async function createVerifiedAccount(email = 'demo@example.test') {
  resetLocalDemo()
  await request('/api/auth/register', 'POST', { name: 'Demo Reviewer', email, password: 'fictional-pass-123' })
  await request('/api/auth/verify-email', 'POST', { code: '246810' })
  return request('/api/users/me/onboarding', 'PUT', {
    occupation: 'Founder', models: ['gemma', 'nemotron_lightning'], archetype: 'logician',
  })
}

test('local signup, verification, onboarding, login, and session restoration stay in the browser adapter', async () => {
  const profile = await createVerifiedAccount()
  assert.equal(profile.email_verified, true)
  assert.equal(profile.onboarding_completed, true)
  assert.deepEqual(profile.preferences.default_models, ['gemma', 'nemotron_lightning'])

  await assert.rejects(request('/api/auth/login', 'POST', { email: profile.email, password: 'wrong' }), /incorrect/)
  await request('/api/auth/logout', 'POST', {})
  await request('/api/auth/login', 'POST', { email: profile.email, password: 'fictional-pass-123' })
  assert.equal((await request('/api/users/me/profile')).id, profile.id)
})

test('catalog and battle validation allow only approved free model IDs and backend-sized inputs', async () => {
  await createVerifiedAccount('limits@example.test')
  assert.deepEqual((await request('/api/models')).map((model) => model.id), ['gemma', 'nemotron_lightning'])
  const base = { question: 'What is a safe launch plan?', modelA: 'gemma', modelB: 'nemotron_lightning' }
  await assert.rejects(request('/api/battles', 'POST', { ...base, question: 'short' }), /10 and 1,000/)
  await assert.rejects(request('/api/battles', 'POST', { ...base, modelB: 'nemotron' }), /two distinct approved/)
  await assert.rejects(request('/api/battles', 'POST', { ...base, context: 'x'.repeat(4001) }), /4,000 characters/)
  const created = await request('/api/battles', 'POST', base)
  assert.ok(created.battleId)
})

test('the integrated Arena retries a local draft once and keeps each account history separate', async () => {
  await createVerifiedAccount('first@example.test')
  assert.deepEqual(await request('/api/auth/config'), {google_enabled: false, sms_enabled: false})
  const draft = {
    question: '🙂'.repeat(1000), context: '🙂'.repeat(4000),
    modelA: 'gemma', modelB: 'nemotron_lightning', clientBattleId: 'retry-example',
  }
  const created = await request('/api/battles', 'POST', draft)
  assert.deepEqual(await request('/api/battles', 'POST', draft), created)
  assert.equal((await request('/api/battles')).total, 1)
  await request('/api/auth/logout', 'POST', {})
  await request('/api/auth/register', 'POST', {
    email: 'second@example.test', name: 'Second account', password: 'fictional-pass-123',
  })
  await assert.rejects(request('/api/users/me/onboarding', 'PUT', {}), /Verify your email/)
  await request('/api/auth/verify-email', 'POST', {code: '246810'})
  assert.equal((await request('/api/battles')).total, 0)
})

test('simulated battle streams four ordered rounds, persists history, and saves without invented agreement scores', async () => {
  await createVerifiedAccount('battle@example.test')
  const created = await request('/api/battles', 'POST', {
    question: 'When should a startup split into microservices?',
    context: 'One small team with a limited operations budget.',
    modelA: 'gemma', modelB: 'nemotron_lightning',
    archetypeA: 'logician', archetypeB: 'skeptic',
  })

  const events = []
  const result = await new Promise((resolve, reject) => {
    const stop = subscribeLocalDemoBattle(created.battleId, (type, data) => {
      events.push({ type, data })
      if (type === 'battle.done') { stop(); resolve() }
    }, reject)
  })
  assert.equal(result, undefined)
  const rounds = events.filter((event) => event.type === 'battle.stage').map((event) => event.data.round)
  assert.deepEqual(rounds, [1, 2, 3, 4])
  const messageStarts = events.filter((event) => event.type === 'battle.message.start')
  assert.equal(messageStarts.length, 8)
  assert.ok(messageStarts.every((event) => event.data.round >= 1 && event.data.round <= 4))
  assert.ok(events.some((event) => event.type === 'battle.message.chunk'))

  const battle = await request(`/api/battles/${created.battleId}`)
  assert.equal(battle.status, 'completed')
  assert.equal(battle.source, 'local-mock')
  assert.equal(battle.agreement, null)
  assert.equal(battle.messages.length, 8)
  const history = await request('/api/battles?page=1&page_size=4')
  assert.equal(history.total, 1)
  const saved = await request('/api/saved', 'POST', {
    battleId: battle.id, question: battle.question, finalAnswer: battle.finalAnswer,
    fighters: battle.fighters.map((fighter) => fighter.modelId),
  })
  assert.equal((await request('/api/saved')).items[0].id, saved.id)
})

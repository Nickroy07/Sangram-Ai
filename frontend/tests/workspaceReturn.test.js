import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeWorkspaceReturn, workspaceReturnFromLocation, workspaceReturnFromState, workspaceStep } from '../src/utils/workspaceReturn.js'

const NEW = { email_verified: false, onboarding_completed: false }
const VERIFIED = { email_verified: true, onboarding_completed: false }
const READY = { email_verified: true, onboarding_completed: true }
const location = { pathname: '/app/arena', search: '?q=Which+mock+deployment%3F&context=Cost+cap&m1=gemma&m2=nemotron_lightning', hash: '' }
const expected = { path: '/app/arena', draft: { q: 'Which mock deployment?', context: 'Cost cap', m1: 'gemma', m2: 'nemotron_lightning' } }

test('signed-out link survives sign-in, verification and onboarding without putting draft in URL', () => {
  const initial = workspaceStep(null, workspaceReturnFromLocation(location))
  assert.equal(initial.to, '/auth/login')
  const verify = workspaceStep(NEW, workspaceReturnFromState(initial.state))
  assert.equal(verify.to, '/auth/verify-email')
  const onboarding = workspaceStep(VERIFIED, workspaceReturnFromState(verify.state))
  assert.equal(onboarding.to, '/onboarding')
  const arena = workspaceStep(READY, workspaceReturnFromState(onboarding.state))
  assert.equal(arena.to, '/app/arena')
  assert.deepEqual(workspaceReturnFromLocation({ pathname: arena.to, search: '', state: arena.state }), expected)
})

test('unverified returning account verifies then restores its draft without repeating onboarding', () => {
  const verify = workspaceStep({ ...NEW, onboarding_completed: true }, workspaceReturnFromLocation(location))
  assert.equal(verify.to, '/auth/verify-email')
  const arena = workspaceStep(READY, workspaceReturnFromState(verify.state))
  assert.deepEqual(arena, { to: '/app/arena', state: { workspaceReturn: expected } })
})

test('normal signup goes through verification and onboarding before the workspace', () => {
  assert.equal(workspaceStep(NEW).to, '/auth/verify-email')
  assert.equal(workspaceStep(VERIFIED).to, '/onboarding')
  assert.equal(workspaceStep(READY).to, '/app')
})

test('workspace return rejects external, encoded, control-character and traversal paths', () => {
  for (const path of ['https://evil.invalid', '//evil.invalid', '/app/../auth/login', '/application', '/app/%2e%2e/home', '/app/\\evil.invalid', '/app//evil.invalid', '/app/%2f%2fevil.invalid', '/app\n', '/app/%5cfoo']) {
    assert.deepEqual(normalizeWorkspaceReturn(path), { path: '/app' }, path)
  }
})

test('direct Arena draft retains Unicode and empty context, and explicit URL beats previous state', () => {
  const dest = workspaceReturnFromLocation({ pathname: '/app/arena/new', search: '?q=%E0%A4%A8%E0%A4%AE%E0%A4%B8%E0%A5%8D%E0%A4%A4%E0%A5%87&context=', state: { workspaceReturn: {path: '/app/arena/new', draft: {q: 'stale', m1: 'gemma'}} } })
  assert.deepEqual(dest, {path: '/app/arena/new', draft: {q: 'नमस्ते', context: '', m1: 'gemma'}})
  assert.deepEqual(normalizeWorkspaceReturn({path:'/app/history', draft:{q:'do not carry'}}), {path:'/app/history'})
})

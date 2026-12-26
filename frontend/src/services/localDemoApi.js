import { archetypes as sourceArchetypes } from '../data/archetypes.js'
import { draftLimits } from '../pages/app/arenaPolicy.js'
import { generateBattle } from './battleService.js'

// This adapter is reachable only when Vite is running in the `local-demo`
// development mode. It stores fictional data in this browser and never calls a
// backend, email service, or model provider.
const STORAGE_KEY = 'sangram_local_demo_v1'
export const LOCAL_DEMO_CODE = '246810'

export const demoModels = [
  {
    id: 'gemma',
    name: 'Gemma 4 26B A4B',
    provider: 'OpenRouter',
    modelLabel: 'google/gemma-4-26b-a4b-it:free',
    apiModel: 'google/gemma-4-26b-a4b-it:free',
    desc: 'Approved free beta model. Local demo responses are scripted.',
    is_available: true,
    accent: { color: '#a6a8ff', soft: 'rgba(166,168,255,.12)', line: 'rgba(166,168,255,.42)' },
  },
  {
    id: 'nemotron_lightning',
    name: 'Nemotron 3.5 Lightning',
    provider: 'OpenRouter',
    modelLabel: 'nvidia/nemotron-3.5-lightning:free',
    apiModel: 'nvidia/nemotron-3.5-lightning:free',
    desc: 'Approved free beta model. Local demo responses are scripted.',
    is_available: true,
    accent: { color: '#f3bda8', soft: 'rgba(243,189,168,.12)', line: 'rgba(243,189,168,.42)' },
  },
]

const demoArchetypes = sourceArchetypes.map((item) => ({
  id: item.id,
  name: item.name,
  description: item.description,
  lens: item.debateStyle,
  tag: item.tag,
  desc: item.description,
  accent: item.accent,
}))

const emptyState = () => ({ version: 1, users: [], currentEmail: null, battles: [], saved: [], resetToken: null })
const clone = (value) => value == null ? value : JSON.parse(JSON.stringify(value))

function loadState() {
  try {
    const stored = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!stored) return emptyState()
    const parsed = JSON.parse(stored)
    return { ...emptyState(), ...parsed }
  } catch {
    return emptyState()
  }
}

function saveState(state) {
  globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state))
}

function fail(message, status = 400, code = 'API_FAILURE') {
  const error = new Error(message)
  error.status = status
  error.code = code
  throw error
}

function currentUser(state) {
  return state.users.find((user) => user.email === state.currentEmail) || null
}

function requireUser(state) {
  const user = currentUser(state)
  if (!user) fail('Sign in to continue.', 401, 'AUTH_FAILED')
  return user
}

function publicProfile(user) {
  if (!user) return null
  const { demoPassword, ...profile } = user
  return clone(profile)
}

function historyItem(battle) {
  return {
    id: battle.id,
    title: battle.question,
    topic: 'Local demo',
    date: battle.createdAt,
    status: battle.status,
    summary: battle.finalAnswer || 'Scripted local demonstration in progress.',
    models: battle.fighters.map((fighter) => fighter.name),
  }
}

function getBattle(state, id) {
  const battle = state.battles.find((item) => item.id === id)
  if (!battle) fail('This local demo debate could not be found.', 404, 'NOT_FOUND')
  return battle
}

function parseBody(options) {
  if (!options?.body) return {}
  try { return JSON.parse(options.body) } catch { return {} }
}

function makeBattle(user, input) {
  const question = typeof input.question === 'string' ? input.question.trim() : ''
  const context = typeof input.context === 'string' ? input.context : ''
  const { length, contextLength } = draftLimits(question, context)
  if (length < 10 || length > 1000) fail('Question must be between 10 and 1,000 characters.')
  if (contextLength > 4000) fail('Context must be 4,000 characters or fewer.')
  if (input.modelA === input.modelB || !demoModels.some((model) => model.id === input.modelA) || !demoModels.some((model) => model.id === input.modelB)) {
    fail('Choose two distinct approved free beta models.')
  }
  const modelA = demoModels.find((model) => model.id === input.modelA)
  const modelB = demoModels.find((model) => model.id === input.modelB)
  const archetypeA = demoArchetypes.find((item) => item.id === input.archetypeA) || demoArchetypes[0]
  const archetypeB = demoArchetypes.find((item) => item.id === input.archetypeB) || demoArchetypes[1]
  const result = generateBattle([
    { ...modelA, archetype: archetypeA },
    { ...modelB, archetype: archetypeB },
  ], question)
  result.id = `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  result.createdAt = new Date().toISOString()
  result.context = context
  result.status = 'running'
  result.userId = user.id
  result.agreement = null
  result.source = 'local-mock'
  result.messages = result.messages.map((message) => ({ ...message, id: `${result.id}-${message.id}` }))
  return result
}

export async function localDemoRequest(path, options = {}) {
  const state = loadState()
  const method = (options.method || 'GET').toUpperCase()
  const pathname = new URL(path, 'http://local-demo').pathname.replace(/\/$/, '') || '/'
  const body = parseBody(options)
  const delay = (ms = 70) => new Promise((resolve) => setTimeout(resolve, ms))
  await delay()

  if (method === 'GET' && pathname === '/api/auth/config') {
    return { google_enabled: false, sms_enabled: false }
  }

  if (method === 'POST' && pathname === '/api/auth/register') {
    const email = String(body.email || '').trim().toLowerCase()
    if (!body.name?.trim() || !email || !body.password) fail('Complete the required signup fields.')
    if (state.users.some((user) => user.email === email)) fail('An account with this email already exists.', 409)
    const user = {
      id: `demo-user-${Date.now().toString(36)}`,
      name: body.name.trim(), email, demoPassword: body.password,
      email_verified: false, onboarding_completed: false,
      occupation: '', tier: 'Free',
      preferences: { theme: 'obsidian', motion: 'full', default_models: [], default_archetype: '' },
    }
    state.users.push(user)
    state.currentEmail = email
    saveState(state)
    return publicProfile(user)
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const email = String(body.email || '').trim().toLowerCase()
    const user = state.users.find((item) => item.email === email && item.demoPassword === body.password)
    if (!user) fail('Email or password is incorrect.', 401, 'AUTH_FAILED')
    state.currentEmail = user.email
    saveState(state)
    return { success: true }
  }

  if (method === 'GET' && pathname === '/api/users/me/profile') return publicProfile(requireUser(state))
  if (method === 'POST' && pathname === '/api/auth/logout') {
    state.currentEmail = null
    saveState(state)
    return { success: true }
  }
  if (method === 'POST' && pathname === '/api/auth/verify-email') {
    if (String(body.code || '') !== LOCAL_DEMO_CODE) fail('Use the 6-digit code shown for this local demo.')
    const user = requireUser(state)
    user.email_verified = true
    saveState(state)
    return { verified: true }
  }
  if (method === 'POST' && pathname === '/api/auth/resend-verification') {
    requireUser(state)
    return { success: true }
  }
  if (method === 'POST' && pathname === '/api/auth/forgot-password') {
    state.resetToken = `demo-reset-${Date.now().toString(36)}`
    saveState(state)
    return { success: true, resetToken: state.resetToken }
  }
  if (method === 'POST' && pathname === '/api/auth/reset-password') {
    if (!state.resetToken || body.token !== state.resetToken) fail('This local reset link is invalid or expired.', 400)
    const user = state.users.find((item) => item.email === state.currentEmail) || state.users.at(-1)
    if (!user) fail('Create a local demo account before resetting a password.', 404)
    user.demoPassword = body.newPassword
    state.resetToken = null
    saveState(state)
    return { success: true }
  }
  if (method === 'POST' && pathname === '/api/auth/change-password') {
    const user = requireUser(state)
    if (user.demoPassword !== body.currentPassword) fail('Current password is incorrect.', 401, 'AUTH_FAILED')
    user.demoPassword = body.newPassword
    saveState(state)
    return { success: true }
  }
  if (method === 'GET' && pathname === '/api/auth/sessions') {
    const user = requireUser(state)
    return [{ id: 'local-demo-session', current: true, userAgent: 'This browser · local demo', createdAt: new Date().toISOString() }]
  }

  if (method === 'GET' && pathname === '/api/models') return clone(demoModels)
  if (method === 'GET' && pathname === '/api/archetypes') return clone(demoArchetypes)

  if (method === 'PUT' && pathname === '/api/users/me/onboarding') {
    const user = requireUser(state)
    if (!user.email_verified) fail('Verify your email before completing onboarding.', 403)
    user.onboarding_completed = true
    user.occupation = body.occupation || ''
    user.preferences = { ...user.preferences, default_models: body.models || [], default_archetype: body.archetype || '' }
    saveState(state)
    return publicProfile(user)
  }
  if (method === 'PUT' && pathname === '/api/users/me/profile') {
    const user = requireUser(state)
    if (body.name) user.name = body.name
    if (body.occupation != null) user.occupation = body.occupation
    saveState(state)
    return publicProfile(user)
  }
  if (method === 'GET' && pathname === '/api/users/me/preferences') return clone(requireUser(state).preferences)
  if (method === 'PUT' && pathname === '/api/users/me/preferences') {
    const user = requireUser(state)
    user.preferences = { ...user.preferences, ...body }
    saveState(state)
    return clone(user.preferences)
  }

  if (method === 'POST' && pathname === '/api/battles') {
    const user = requireUser(state)
    const previous = body.clientBattleId && state.battles.find(item =>
      item.userId === user.id && item.clientBattleId === body.clientBattleId)
    const battle = previous || makeBattle(user, body)
    if (!previous) {
      battle.clientBattleId = body.clientBattleId
      state.battles.unshift(battle)
      saveState(state)
    }
    return { battleId: battle.id, streamUrl: `/api/battles/${battle.id}/events`, estimatedCost: 0 }
  }
  if (method === 'GET' && pathname === '/api/battles') {
    const user = requireUser(state)
    const page = Number(new URL(path, 'http://local-demo').searchParams.get('page') || 1)
    const pageSize = Number(new URL(path, 'http://local-demo').searchParams.get('page_size') || 50)
    const items = state.battles.filter(battle => battle.userId === user.id).map(historyItem)
    return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize }
  }
  const battleMatch = pathname.match(/^\/api\/battles\/([^/]+)$/)
  if (battleMatch && method === 'GET') {
    const user = requireUser(state)
    const battle = getBattle(state, decodeURIComponent(battleMatch[1]))
    if (battle.userId !== user.id) fail('This local demo debate could not be found.', 404, 'NOT_FOUND')
    return clone(battle)
  }
  if (battleMatch && method === 'DELETE') {
    const user = requireUser(state)
    const id = decodeURIComponent(battleMatch[1])
    state.battles = state.battles.filter((battle) => battle.id !== id || battle.userId !== user.id)
    state.saved = state.saved.filter((item) => item.battleId !== id)
    saveState(state)
    return null
  }

  if (method === 'GET' && pathname === '/api/saved') {
    const user = requireUser(state)
    return { items: clone(state.saved.filter((item) => item.userId === user.id)) }
  }
  if (method === 'POST' && pathname === '/api/saved') {
    const user = requireUser(state)
    const battle = getBattle(state, body.battleId)
    if (battle.userId !== user.id || battle.status !== 'completed') fail('Only a completed local demo answer can be saved.', 400)
    const existing = state.saved.find((item) => item.userId === user.id && item.battleId === battle.id)
    if (existing) return clone(existing)
    const item = {
      id: `saved-${Date.now().toString(36)}`,
      battleId: battle.id,
      userId: user.id,
      question: battle.question,
      finalAnswer: battle.finalAnswer,
      fighters: battle.fighters.map((fighter) => fighter.name),
      createdAt: new Date().toISOString(),
    }
    state.saved.unshift(item)
    saveState(state)
    return clone(item)
  }
  const savedMatch = pathname.match(/^\/api\/saved\/([^/]+)$/)
  if (savedMatch && method === 'DELETE') {
    const user = requireUser(state)
    const id = decodeURIComponent(savedMatch[1])
    state.saved = state.saved.filter((item) => item.id !== id || item.userId !== user.id)
    saveState(state)
    return null
  }

  if (pathname === '/api/billing/plans' && method === 'GET') return []
  if (pathname === '/api/billing/invoices' && method === 'GET') return []
  if (pathname === '/api/billing/subscription' && method === 'GET') return null
  if (pathname === '/api/usage' && method === 'GET') {
    const user = requireUser(state)
    const count = state.battles.filter((battle) => battle.userId === user.id).length
    return { demoBattleCount: count, localDemo: true }
  }
  if (method === 'POST' && pathname === '/api/support/contact') return { accepted: true, localDemo: true }

  fail('This action is not available in the isolated local demo.', 501, 'LOCAL_DEMO_UNAVAILABLE')
}

function wait(ms) { return new Promise((resolve) => setTimeout(resolve, ms)) }

export function subscribeLocalDemoBattle(battleId, onEvent, onError) {
  let closed = false
  let timer = null
  const emit = (type, data) => { if (!closed) onEvent(type, clone(data)) }
  const run = async () => {
    try {
      const state = loadState()
      const battle = getBattle(state, battleId)
      const rounds = [...new Set(battle.messages.map((message) => message.round))]
      for (const round of rounds) {
        if (closed) return
        emit('battle.stage', { round, label: ['Opening', 'Counterarguments', 'Rebuttals', 'Final positions'][round - 1] })
        await wait(130)
        for (const message of battle.messages.filter((item) => item.round === round)) {
          if (closed) return
          emit('battle.message.start', {
            messageId: message.id, round: message.round, modelId: message.modelId,
            speaker: message.speaker, stageLabel: message.stageLabel,
          })
          const size = 38
          for (let offset = 0; offset < message.text.length; offset += size) {
            if (closed) return
            emit('battle.message.chunk', { messageId: message.id, delta: message.text.slice(offset, offset + size) })
            await wait(22)
          }
          emit('battle.message.done', {
            messageId: message.id,
            challenges: message.challenges,
            contention: message.contention,
            converging: message.converging,
          })
          await wait(90)
        }
        emit('battle.round.summary', { round, summary: battle.roundSummaries[round - 1] || `Round ${round} completed in the local simulation.` })
      }
      if (closed) return
      emit('battle.synthesis.start', {})
      await wait(220)
      emit('battle.final', { finalAnswer: battle.finalAnswer, insights: battle.insights, agreement: null })
      const latest = loadState()
      const savedBattle = getBattle(latest, battleId)
      savedBattle.status = 'completed'
      saveState(latest)
      emit('battle.done', { battleId })
    } catch (error) {
      if (!closed) onError(error)
    }
  }
  timer = setTimeout(run, 30)
  return () => { closed = true; if (timer) clearTimeout(timer) }
}

export function resetLocalDemo() {
  globalThis.localStorage?.removeItem(STORAGE_KEY)
}

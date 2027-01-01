// Carry an internal workspace destination and only the Arena draft through auth.
// History state keeps the existing draft out of the verification/onboarding URL.
const ORIGIN = 'https://sangram.invalid'
const workspacePath = /^\/app(?:\/[A-Za-z0-9_-]+)*\/?$/
const arenaPath = /^\/app\/arena(?:\/new)?\/?$/
const empty = () => ({ path: '/app' })

export function normalizeWorkspaceReturn(input) {
  const raw = typeof input === 'string' ? input : input?.path
  if (typeof raw !== 'string' || !raw.startsWith('/app') || /[\\\u0000-\u001f\u007f]/.test(raw)) return empty()
  let url
  try { url = new URL(raw, ORIGIN) } catch { return empty() }
  // Reject normalization tricks as well as external and non-workspace routes.
  const rawPath = raw.split(/[?#]/, 1)[0]
  if (url.origin !== ORIGIN || rawPath !== url.pathname || !workspacePath.test(url.pathname)) return empty()
  if (!arenaPath.test(url.pathname)) return { path: url.pathname + url.search + url.hash }
  const draft = typeof input === 'object' ? input?.draft : undefined
  const result = {}
  if ((url.searchParams.get('mode') ?? draft?.mode) === 'device') result.mode = 'device'
  for (const key of ['q', 'context', 'm1', 'm2', 'a1', 'a2', 'archetypeA', 'archetypeB']) {
    const value = url.searchParams.has(key) ? url.searchParams.get(key) : draft?.[key]
    if (typeof value === 'string') result[key] = value
  }
  return { path: url.pathname + url.hash, draft: result }
}

export function workspaceReturnFromLocation(location) {
  const prior = normalizeWorkspaceReturn(location.state?.workspaceReturn)
  const path = location.pathname + (location.search || '') + (location.hash || '')
  return normalizeWorkspaceReturn({
    path,
    // Only preserve a draft already attached to this same Arena destination.
    draft: prior.path.split("#")[0] === location.pathname ? prior.draft : undefined,
  })
}

export function workspaceReturnFromState(state, fallback = '/app') {
  return normalizeWorkspaceReturn(state?.workspaceReturn ?? state?.from ?? fallback)
}

export function workspaceStep(user, intent) {
  const destination = normalizeWorkspaceReturn(intent)
  const state = { workspaceReturn: destination }
  if (!user) return { to: '/auth/login', state }
  if (user.email_verified !== true) return { to: '/auth/verify-email', state }
  if (user.onboarding_completed !== true) return { to: '/onboarding', state }
  return { to: destination.path, state }
}

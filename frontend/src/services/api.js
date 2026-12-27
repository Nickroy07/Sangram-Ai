import { apiBaseUrl, apiRequest } from './apiClient'

const json = (method, body) => ({ method, body: JSON.stringify(body) })

export const authApi = {
  config: () => apiRequest('/api/auth/config'),
  login: (data) => apiRequest('/api/auth/login', json('POST', data)),
  googleLogin: (credential) => apiRequest('/api/auth/google', json('POST', { credential })),
  googleLink: (credential, password) => apiRequest('/api/auth/google/link', json('POST', { credential, password })),
  mobileLoginSend: (country_code, number) => apiRequest('/api/auth/mobile/login/send', json('POST', { country_code, number })),
  mobileLoginVerify: (country_code, number, code) => apiRequest('/api/auth/mobile/login/verify', json('POST', { country_code, number, code })),
  mobileLinkSend: (payload) => apiRequest('/api/auth/mobile/link/send', json('POST', payload)),
  mobileLinkVerify: (country_code, number, code) => apiRequest('/api/auth/mobile/link/verify', json('POST', { country_code, number, code })),
  register: (data) => apiRequest('/api/auth/register', json('POST', data)),
  me: () => apiRequest('/api/users/me/profile'),
  logout: () => apiRequest('/api/auth/logout', json('POST', {})),
  verifyEmail: (code) => apiRequest('/api/auth/verify-email', json('POST', { code })),
  resendVerification: () => apiRequest('/api/auth/resend-verification', json('POST', {})),
  forgotPassword: (email) => apiRequest('/api/auth/forgot-password', json('POST', { email })),
  resetPassword: (token, newPassword) => apiRequest('/api/auth/reset-password', json('POST', { token, newPassword }))
}

export const supportApi = {
  contact: (data) => apiRequest('/api/support/contact', json('POST', data))
}

export const userApi = {
  workspaceExport: () => apiRequest('/api/users/me/export'),
  removeAccount: (password) => apiRequest('/api/users/me', json('DELETE', { password })),
  updateProfile: (data) => apiRequest('/api/users/me/profile', json('PUT', data)),
  preferences: () => apiRequest('/api/users/me/preferences'),
  updatePreferences: (data) => apiRequest('/api/users/me/preferences', json('PUT', data)),
  completeOnboarding: (data) => apiRequest('/api/users/me/onboarding', json('PUT', data)),
  changePassword: (currentPassword, newPassword) => apiRequest('/api/auth/change-password', json('POST', { currentPassword, newPassword })),
  sessions: () => apiRequest('/api/auth/sessions')
}

export const catalogApi = {
  models: () => apiRequest('/api/models'),
  archetypes: () => apiRequest('/api/archetypes')
}

export const battlesApi = {
  cancel: id => apiRequest('/api/battles/' + encodeURIComponent(id) + '/cancel', json('POST', {})),
  retry: id => apiRequest('/api/battles/' + encodeURIComponent(id) + '/retry', json('POST', {})),
  create: (payload) => apiRequest('/api/battles', json('POST', payload)),
  get: (id) => apiRequest(`/api/battles/${encodeURIComponent(id)}`),
  history: (page = 1, pageSize = 50) => apiRequest(`/api/battles?page=${page}&page_size=${pageSize}`),
  remove: (id) => apiRequest(`/api/battles/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export const savedApi = {
  journal: (id, entry) => apiRequest('/api/saved/'+encodeURIComponent(id)+'/journal', json('PUT', {entry})),
  page: (page,size) => apiRequest('/api/saved?page='+page+'&page_size='+size),
  list: async () => (await apiRequest('/api/saved')).items || [],
  save: (data) => apiRequest('/api/saved', json('POST', data)),
  remove: (id) => apiRequest(`/api/saved/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export const billingApi = {
  plans: () => apiRequest('/api/billing/plans'),
  subscription: () => apiRequest('/api/billing/subscription'),
  checkout: (payload) => apiRequest('/api/billing/checkout', json('POST', payload)),
  invoices: () => apiRequest('/api/billing/invoices'),
  usage: () => apiRequest('/api/usage')
}

export function subscribeBattle(battleId, onEvent, onError) {
  const source = new EventSource(`${apiBaseUrl}/api/battles/${encodeURIComponent(battleId)}/events`, { withCredentials: true })
  const eventTypes = ['battle.stage', 'battle.message.start', 'battle.message.chunk', 'battle.message.done', 'battle.round.summary', 'battle.synthesis.start', 'battle.final', 'battle.error', 'battle.done']
  eventTypes.forEach((type) => source.addEventListener(type, (event) => {
    try { onEvent(type, JSON.parse(event.data)) } catch { onError(new Error('The battle stream returned an invalid event.')); source.close() }
  }))
  source.onerror = () => { source.close(); onError(new Error('The battle stream disconnected. Reload the battle to reconnect.')) }
  return () => source.close()
}

import { localDemoRequest } from './localDemoApi'

// Default to the serving origin. Vite proxies the same paths as the production server.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/$/, '')
const REQUEST_TIMEOUT_MS = 30000
let refreshInFlight = null

// `local-demo` is deliberately a Vite development mode. A production build
// cannot activate the local adapter, even if given the same mode name.
export const isLocalDemo = import.meta.env.DEV && import.meta.env.MODE === 'local-demo'

// Remove credentials left behind by earlier browser builds.
try { globalThis.localStorage?.removeItem('sangram_token') } catch { /* storage disabled */ }

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_FAILURE', retryable = false, details = null } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.retryable = retryable
    this.details = details
  }
}

export async function apiRequest(path, options = {}) {
  if (isLocalDemo) {
    try {
      return await localDemoRequest(path, options)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(error?.message || 'The local demo request failed.', {
        status: error?.status || 500,
        code: error?.code || 'LOCAL_DEMO_ERROR',
      })
    }
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || REQUEST_TIMEOUT_MS)
  try {
    const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
    const requestOptions = {
      ...options,
      credentials: 'include',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers
      }
    }
    let response = await fetch(url, requestOptions)
    const isSessionEndpoint = /^\/api\/auth\/(?:login|register|google|mobile\/login\/(?:send|verify)|logout|refresh)(?:\?|$)/.test(path)
    if (response.status === 401 && !isSessionEndpoint) {
      refreshInFlight ||= fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST', credentials: 'include', signal: controller.signal,
        headers: { Accept: 'application/json' }
      }).then(response => response.ok).catch(() => false).finally(() => { refreshInFlight = null })
      if (await refreshInFlight) {
        response = await fetch(url, requestOptions)
      }
    }
    const payload = response.status === 204 ? null : await response.json().catch(() => null)
    if (response.ok && response.status !== 204 && payload === null) {
      throw new ApiError('The server returned an invalid response. Please try again.', { code: 'INVALID_RESPONSE' })
    }
    if (!response.ok) {
      throw new ApiError(payload?.message || payload?.detail || `Request failed (${response.status}).`, {
        status: response.status,
        code: payload?.code || 'API_FAILURE',
        retryable: Boolean(payload?.retryable),
        details: payload?.details || null
      })
    }
    return payload
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error.name === 'AbortError') throw new ApiError('The server took too long to respond. Please try again.', { code: 'TIMEOUT', retryable: true })
    throw new ApiError('Could not reach Sangram AI. Check that the backend is running and try again.', { code: 'NETWORK_OFFLINE', retryable: true })
  } finally {
    clearTimeout(timeout)
  }
}

export const apiBaseUrl = API_BASE_URL

import React, { createContext, useContext, useEffect, useState } from 'react'
import { authApi } from '../services/api'

const AuthContext = createContext(null)

const DEFAULT_AUTH_CONFIG = {
  google_enabled: false,
  sms_enabled: false,
  otp_expire_minutes: 5,
  otp_resend_cooldown_seconds: 60
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authConfig, setAuthConfig] = useState(DEFAULT_AUTH_CONFIG)

  useEffect(() => {
    let active = true
    authApi.config().then(async cfg => {
      if (!active || !cfg) return
      setAuthConfig({ ...DEFAULT_AUTH_CONFIG, ...cfg })
      if (cfg.email_delivery !== 'paused' || (cfg.google_enabled && cfg.check_session)) {
        const profile = await authApi.me()
        if (active) setUser(profile)
      }
    }).catch(() => { if (active) setUser(null) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const login = async (credentials) => {
    setLoading(true)
    try {
      await authApi.login(credentials)
      const profile = await authApi.me()
      setUser(profile)
      return profile
    } finally { setLoading(false) }
  }

  const loginWithGoogle = async (credential) => {
    setLoading(true)
    try {
      await authApi.googleLogin(credential)
      const profile = await authApi.me()
      setUser(profile)
      return profile
    } finally { setLoading(false) }
  }

  const loginWithMobile = async (countryCode, number, code) => {
    setLoading(true)
    try {
      await authApi.mobileLoginVerify(countryCode, number, code)
      const profile = await authApi.me()
      setUser(profile)
      return profile
    } finally { setLoading(false) }
  }

  const refreshProfile = async () => {
    const profile = await authApi.me()
    setUser(profile)
    return profile
  }

  const signup = async (data) => {
    setLoading(true)
    try {
      const profile = await authApi.register(data)
      setUser(profile)
      return profile
    } finally { setLoading(false) }
  }

  const logout = async () => {
    try { await authApi.logout() }
    catch (err) { if (err.status !== 401) throw err }
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        authConfig,
        login,
        loginWithGoogle,
        loginWithMobile,
        refreshProfile,
        signup,
        logout,
        loading,
        setUser
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}

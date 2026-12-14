import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from './auth-context'
import { authApi } from '../api/auth'

function sessionFromUser(currentUser) {
  return {
    status: currentUser.isAuthenticated ? 'authenticated' : 'anonymous',
    email: currentUser.email,
    roles: currentUser.roles ?? [],
    error: null,
  }
}

function sessionFromError(error) {
  return {
    status: 'error',
    email: null,
    roles: [],
    error: error?.message || 'De sessie kon niet worden gecontroleerd. Probeer opnieuw.',
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ status: 'loading', email: null, roles: [], error: null })
  const requestId = useRef(0)

  const refreshUser = useCallback(async () => {
    const currentRequestId = ++requestId.current
    setSession((current) => ({ ...current, status: 'loading' }))
    try {
      const currentUser = await authApi.currentUser()
      if (currentRequestId === requestId.current) {
        setSession(sessionFromUser(currentUser))
      }
      return currentUser
    } catch (error) {
      if (currentRequestId === requestId.current) {
        setSession(sessionFromError(error))
      }
      return null
    }
  }, [])

  useEffect(() => {
    const currentRequestId = ++requestId.current
    let active = true
    authApi.currentUser()
      .then((currentUser) => {
        if (active && currentRequestId === requestId.current) {
          setSession(sessionFromUser(currentUser))
        }
      })
      .catch((error) => {
        if (active && currentRequestId === requestId.current) {
          setSession(sessionFromError(error))
        }
      })
    return () => {
      active = false
      requestId.current += 1
    }
  }, [])

  const register = useCallback(async (credentials) => {
    await authApi.register(credentials)
    await refreshUser()
  }, [refreshUser])

  const login = useCallback(async (credentials) => {
    await authApi.login(credentials)
    const currentUser = await refreshUser()
    if (!currentUser?.isAuthenticated) {
      throw new Error('Aanmelden is gelukt, maar de sessie kon niet worden bevestigd. Probeer opnieuw.')
    }
  }, [refreshUser])

  const logout = useCallback(async () => {
    await authApi.logout()
    setSession({ status: 'loading', email: null, roles: [], error: null })
    await refreshUser()
  }, [refreshUser])

  const value = useMemo(() => ({
    ...session,
    canManage: session.roles.some((role) => role === 'Editor' || role === 'Admin'),
    register,
    login,
    logout,
    refreshUser,
  }), [session, register, login, logout, refreshUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

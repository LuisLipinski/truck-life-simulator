import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { ApiProblemError, authApi, refreshAccessSession } from '../../lib/authApi.js'
import { accountExpected, forgetAccount, rememberAccount } from '../../lib/accountHint.js'
import { beginBackendActivity } from '../../lib/backendActivity.js'
import { retryTransientBackend } from '../../lib/backendRetry.js'
import {
  clearAccessSession,
  setAccessSession,
  subscribeAccessSession,
} from '../../lib/authSession.js'

const fallbackAuth = {
  status: 'anonymous',
  user: null,
  error: null,
  isAuthenticated: false,
  waitingForAccount: false,
  async login(credentials) {
    const session = await authApi.login(credentials)
    setAccessSession(session)
    return session
  },
  async logout() {
    await authApi.logout()
  },
  async refreshUser() {
    return null
  },
}

const AuthContext = createContext(fallbackAuth)

function isMissingSession(error) {
  return error instanceof ApiProblemError && error.status === 401
}

function savedLoginDestination() {
  const [path, query = ''] = String(window.location.hash || '').replace(/^#/, '').split('?')
  if (path !== '/login') return null
  const returnTo = new URLSearchParams(query).get('returnTo') || ''
  if (!returnTo.startsWith('/') || returnTo.startsWith('//') || returnTo.startsWith('/login')) return null
  return returnTo
}

export function AuthProvider({ children }) {
  const [state, setState] = useState({
    status: 'loading',
    user: null,
    error: null,
  })
  const [hadAccount] = useState(accountExpected)

  useEffect(() => {
    let active = true

    async function syncAuthenticatedUser() {
      const endBackendActivity = beginBackendActivity()
      try {
        const user = await retryTransientBackend(
          () => authApi.me(),
          { isActive: () => active },
        )
        if (!active) return
        setState({ status: 'authenticated', user, error: null })
        const destination = savedLoginDestination()
        if (destination) window.location.hash = `#${destination}`
      } catch (error) {
        if (!active) return
        if (isMissingSession(error)) {
          clearAccessSession()
          setState({ status: 'anonymous', user: null, error: null })
        } else {
          setState({ status: 'error', user: null, error })
        }
      } finally {
        endBackendActivity()
      }
    }

    const unsubscribe = subscribeAccessSession((session) => {
      if (!active) return
      if (!session) {
        setState({ status: 'anonymous', user: null, error: null })
        return
      }
      setState((current) => ({ ...current, status: 'loading', error: null }))
      syncAuthenticatedUser()
    })

    async function restore() {
      const endBackendActivity = beginBackendActivity()
      try {
        await retryTransientBackend(
          () => refreshAccessSession(),
          { isActive: () => active },
        )
      } catch (error) {
        clearAccessSession()
        if (!active) return
        if (isMissingSession(error)) {
          setState({ status: 'anonymous', user: null, error: null })
        } else {
          setState({ status: 'error', user: null, error })
        }
      } finally {
        endBackendActivity()
      }
    }

    restore()
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  // A dica só muda com uma resposta definitiva do servidor; falha de rede não apaga a sessão lembrada.
  useEffect(() => {
    if (state.status === 'authenticated') rememberAccount()
    else if (state.status === 'anonymous') forgetAccount()
  }, [state.status])

  const login = useCallback(async (credentials) => {
    const session = await authApi.login(credentials)
    setAccessSession(session)
    return session
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } finally {
      clearAccessSession()
      setState({ status: 'anonymous', user: null, error: null })
    }
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const user = await authApi.me()
      setState({ status: 'authenticated', user, error: null })
      return user
    } catch (error) {
      if (isMissingSession(error)) {
        clearAccessSession()
        setState({ status: 'anonymous', user: null, error: null })
      }
      throw error
    }
  }, [])

  const value = useMemo(() => ({
    ...state,
    isAuthenticated: state.status === 'authenticated',
    // Verdadeiro só para quem já usou uma conta aqui: os demais jogam sem esperar o servidor.
    waitingForAccount: hadAccount && (state.status === 'loading' || state.status === 'error'),
    login,
    logout,
    refreshUser,
  }), [state, hadAccount, login, logout, refreshUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

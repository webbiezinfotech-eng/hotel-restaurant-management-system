import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api, { TOKEN_KEY, USER_KEY } from './api'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem(USER_KEY)) } catch { return null }
  })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) { setUser(null); setReady(true); return }
    api.get('/auth/me')
      .then(r => { setUser(r.data.data); localStorage.setItem(USER_KEY, JSON.stringify(r.data.data)) })
      .catch(() => { localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); setUser(null) })
      .finally(() => setReady(true))
  }, [])

  const login = async (username, password) => {
    const r = await api.post('/auth/login', { username, password })
    const { token, user: u } = r.data.data
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(u))
    setUser(u)
    return u
  }

  const logout = async () => {
    try { await api.post('/auth/logout') } catch { /* ignore */ }
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setUser(null)
  }

  const refresh = async () => {
    const r = await api.get('/auth/me')
    setUser(r.data.data)
    localStorage.setItem(USER_KEY, JSON.stringify(r.data.data))
  }

  const can = useCallback(perm => {
    if (!user) return false
    if (!perm) return true
    if (perm === 'admin') return user.role === 'admin'
    if (Array.isArray(perm)) return perm.some(p => user.permissions?.includes(p))
    return user.role === 'admin' || !!user.permissions?.includes(perm)
  }, [user])

  return (
    <AuthCtx.Provider value={{ user, ready, login, logout, refresh, can, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)

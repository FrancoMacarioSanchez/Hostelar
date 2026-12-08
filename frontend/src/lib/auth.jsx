import { createContext, useContext, useEffect, useState } from 'react'
import { api, hotelApi, setSession } from './api'
import { applyBrand, useTheme } from './theme'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [hotel, setHotel] = useState(null)
  const [loading, setLoading] = useState(!!localStorage.getItem('hst-token'))
  const { setMode } = useTheme()

  const loadHotel = async () => {
    const h = await hotelApi('/api/settings/')
    setHotel(h); applyBrand(h.brand)
    if (h.brand.default_theme !== 'system' && !localStorage.getItem('hst-mode-user')) setMode(h.brand.default_theme)
    return h
  }
  useEffect(() => {
    if (!localStorage.getItem('hst-token')) return
    api('/api/auth/me/').then(async (u) => { setUser(u); await loadHotel() }).catch(() => setSession(null)).finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const s = await api('/api/auth/login/', { method: 'POST', body: { username: email, password } })
    setSession(s); setUser(s.user); await loadHotel()
  }
  const logout = () => { setSession(null); setUser(null); setHotel(null); applyBrand(null); location.href = '/' }
  return <Ctx.Provider value={{ user, hotel, setHotel, loading, login, logout, reload: loadHotel }}>{children}</Ctx.Provider>
}

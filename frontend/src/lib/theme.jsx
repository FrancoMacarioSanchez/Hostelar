import { createContext, useCallback, useContext, useEffect, useState } from 'react'

const Ctx = createContext(null)
export const useTheme = () => useContext(Ctx)
const RADII = { sharp: '4px', soft: '10px', round: '16px', pill: '26px' }
const FONTS = { inter: 'Inter', poppins: 'Poppins', playfair: 'Playfair Display', space: 'Space Grotesk', nunito: 'Nunito' }
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16} ${(n >> 8) & 255} ${n & 255}` }

export function applyBrand(b) {
  const s = document.documentElement.style
  const d = b || { primary_color: '#6366f1', accent_color: '#f59e0b', radius: 'round', font: 'inter' }
  s.setProperty('--brand', rgb(d.primary_color)); s.setProperty('--accent', rgb(d.accent_color))
  s.setProperty('--radius', RADII[d.radius] || RADII.round); s.setProperty('--font', FONTS[d.font] || 'Inter')
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', d.primary_color)
}

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState(() => localStorage.getItem('hst-mode') || 'system')
  const apply = useCallback((m) => {
    const dark = m === 'dark' || (m === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
  }, [])
  useEffect(() => { apply(mode); localStorage.setItem('hst-mode', mode) }, [mode, apply])
  useEffect(() => { const mq = matchMedia('(prefers-color-scheme: dark)'); const h = () => mode === 'system' && apply('system'); mq.addEventListener('change', h); return () => mq.removeEventListener('change', h) }, [mode, apply])
  const toggle = () => { localStorage.setItem('hst-mode-user', '1'); setModeState(document.documentElement.classList.contains('dark') ? 'light' : 'dark') }
  return <Ctx.Provider value={{ mode, setMode: setModeState, toggle }}>{children}</Ctx.Provider>
}

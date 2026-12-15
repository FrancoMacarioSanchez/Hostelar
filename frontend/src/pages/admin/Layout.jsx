import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, BedDouble, CalendarDays, Code2, Crown, ExternalLink, LayoutDashboard, LogOut, Megaphone, Palette, QrCode, Sparkles, Users } from 'lucide-react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { ThemeToggle } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import Ads from './Ads'
import ApiPage from './ApiPage'
import Branding from './Branding'
import Bookings from './Bookings'
import Catalog from './Catalog'
import Dashboard from './Dashboard'
import Guests from './Guests'
import Metrics from './Metrics'
import Reception from './Reception'
import Memberships from './Memberships'
import Rooms from './Rooms'

const NAV = [
  ['', 'Panel', LayoutDashboard, null], ['reservas', 'Reservas', CalendarDays, 'bookings'], ['recepcion', 'Recepción', QrCode, 'bookings'], ['huespedes', 'Huéspedes', Users, 'bookings'], ['metricas', 'Métricas', BarChart3, 'bookings'], ['publicidad', 'Publicidad', Megaphone, null], ['habitaciones', 'Habitaciones', BedDouble, 'rooms'],
  ['catalogo', 'Beneficios', Sparkles, 'services'], ['membresias', 'Membresías', Crown, 'memberships'], ['api', 'API', Code2, 'api'], ['marca', 'Mi marca', Palette, null],
]

export default function AdminLayout() {
  const { hotel, user, logout } = useAuth()
  const loc = useLocation()
  const items = NAV.filter(([, , , m]) => !m || hotel?.modules?.[m] !== false)
  const link = ({ isActive }) => `relative flex items-center gap-3 px-3 py-2.5 rounded-app text-sm font-semibold transition ${isActive ? 'text-brand' : 'text-muted hover:text-ink hover:bg-brand/5'}`
  if (!hotel) return null
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-line bg-surface p-4 sticky top-0 h-screen">
        <div className="flex items-center gap-3 mb-6 px-2">
          {hotel.brand.logo_url ? <img src={hotel.brand.logo_url} className="w-9 h-9 rounded-app object-contain" alt="" /> : <img src="/icon.svg" className="w-9 h-9" alt="" />}
          <div className="min-w-0"><p className="font-bold truncate">{hotel.name}</p><p className="text-xs text-muted truncate">{user.email}</p></div>
        </div>
        <nav className="space-y-1 flex-1">
          {items.map(([to, label, I]) => (
            <NavLink key={to} to={`/app/${to}`} end={to === ''} className={link}>
              {({ isActive }) => <>{isActive && <motion.span layoutId="nav" className="absolute inset-0 bg-brand/10 rounded-app" />}<I size={18} className="relative" /><span className="relative">{label}</span></>}
            </NavLink>))}
        </nav>
        <a href={`/hotel/${hotel.slug}`} target="_blank" rel="noreferrer" className="btn-ghost mb-2"><ExternalLink size={14} />Ver página pública</a>
        <div className="flex gap-2"><ThemeToggle /><button onClick={logout} className="btn-ghost flex-1"><LogOut size={14} />Salir</button></div>
      </aside>
      <header className="md:hidden sticky top-0 z-30 glass flex items-center justify-between px-4 h-14">
        <p className="font-bold truncate">{hotel.name}</p><div className="flex"><ThemeToggle /><button onClick={logout} className="p-2" aria-label="Salir"><LogOut size={18} /></button></div>
      </header>
      <main className="flex-1 min-w-0 p-4 md:p-8 pb-28 md:pb-8 max-w-6xl">
        <AnimatePresence mode="wait">
          <Routes location={loc} key={loc.pathname}>
            <Route index element={<Dashboard />} /><Route path="reservas" element={<Bookings />} /><Route path="recepcion" element={<Reception />} /><Route path="huespedes" element={<Guests />} /><Route path="metricas" element={<Metrics />} /><Route path="publicidad" element={<Ads />} /><Route path="habitaciones" element={<Rooms />} />
            <Route path="catalogo" element={<Catalog />} /><Route path="membresias" element={<Memberships />} /><Route path="api" element={<ApiPage />} />
            <Route path="marca" element={<Branding />} />
          </Routes>
        </AnimatePresence>
      </main>
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 glass flex justify-around px-1 pb-[env(safe-area-inset-bottom)]">
        <div className="flex overflow-x-auto w-full">{items.map(([to, label, I]) => (
          <NavLink key={to} to={`/app/${to}`} end={to === ''} className={({ isActive }) => `flex flex-col items-center py-2 px-3 min-w-[68px] text-[10px] font-semibold gap-0.5 ${isActive ? 'text-brand' : 'text-muted'}`}><I size={20} />{label}</NavLink>))}</div>
      </nav>
    </div>
  )
}

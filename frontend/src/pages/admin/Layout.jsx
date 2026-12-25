import { AnimatePresence, motion } from 'framer-motion'
import { BarChart3, BedDouble, Brush, CalendarDays, CalendarRange, Code2, Coins, ConciergeBell, Crown, ExternalLink, LayoutDashboard, LogOut, Megaphone, Menu, Palette, QrCode, Share2, Sparkles, Star, Tags, UserCog, Users, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Modal, ThemeToggle } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import '../../lib/opiniones'
import Ads from './Ads'
import ApiPage from './ApiPage'
import Branding from './Branding'
import Bookings from './Bookings'
import Calendar from './Calendar'
import Cash from './Cash'
import Catalog from './Catalog'
import Channels from './Channels'
import Collect from './Collect'
import Dashboard from './Dashboard'
import Guests from './Guests'
import Housekeeping from './Housekeeping'
import Metrics from './Metrics'
import Rates from './Rates'
import Reception from './Reception'
import Requests from './Requests'
import Reviews from './Reviews'
import Memberships from './Memberships'
import Rooms from './Rooms'
import Team from './Team'

// [ruta, texto, ícono, módulo que la enciende, solo dueño]
const NAV = [
  ['', [['', 'Panel', LayoutDashboard]]],
  ['Día a día', [['calendario', 'Calendario', CalendarRange, 'bookings'], ['reservas', 'Reservas', CalendarDays, 'bookings'], ['recepcion', 'Recepción', QrCode, 'bookings'], ['limpieza', 'Limpieza', Brush, 'rooms'], ['pedidos', 'Pedidos', ConciergeBell, 'services'], ['caja', 'Caja', Wallet, 'bookings']]],
  ['Huéspedes', [['huespedes', 'Huéspedes', Users, 'bookings'], ['resenas', 'Reseñas', Star, 'bookings'], ['membresias', 'Membresías', Crown, 'memberships']]],
  ['Ventas', [['habitaciones', 'Habitaciones', BedDouble, 'rooms'], ['tarifas', 'Tarifas', Tags, 'rooms'], ['canales', 'Canales', Share2, 'bookings'], ['catalogo', 'Beneficios', Sparkles, 'services'], ['publicidad', 'Publicidad', Megaphone], ['metricas', 'Métricas', BarChart3, 'bookings']]],
  ['Configuración', [['marca', 'Mi marca', Palette], ['cobros', 'Cobros', Coins, null, true], ['equipo', 'Equipo', UserCog, null, true], ['api', 'API', Code2, 'api']]],
]
const BAR = ['', 'calendario', 'reservas', 'recepcion']

export default function AdminLayout() {
  const { hotel, user, logout } = useAuth()
  const loc = useLocation()
  const [more, setMore] = useState(false)
  useEffect(() => { setMore(false) }, [loc.pathname])
  // Cada tanto pregunta qué tan bien funciona Hostelar
  useEffect(() => window.corexOpiniones({
    url: `${import.meta.env.VITE_API || ''}/api/opiniones/`, cabeceras: () => ({ Authorization: `Bearer ${localStorage.getItem('hst-token')}` }), usuario: user.id, evitar: '^/app/(recepcion|cobros)', abajoMovil: 78,
    tema: { fondo: 'rgb(var(--surface))', texto: 'rgb(var(--ink))', linea: 'rgb(var(--line))', acento: 'rgb(var(--brand))', letra: 'var(--font), system-ui, sans-serif' },
  }), [user.id])
  const cleaning = user.role === 'cleaning'
  const groups = NAV.map(([g, items]) => [g, items.filter(([to, , , m, owner]) => (cleaning ? to === 'limpieza' : (!m || hotel?.modules?.[m] !== false) && (!owner || user.role === 'owner')))]).filter(([, x]) => x.length)
  const all = groups.flatMap(([, x]) => x), bar = all.filter(([to]) => BAR.includes(to))
  const link = ({ isActive }) => `relative flex items-center gap-3 px-3 py-2 rounded-app text-sm font-semibold transition ${isActive ? 'text-brand' : 'text-muted hover:text-ink hover:bg-brand/5'}`
  if (!hotel) return null
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden md:flex w-64 shrink-0 flex-col border-r border-line bg-surface p-4 sticky top-0 h-screen">
        <div className="flex items-center gap-3 mb-6 px-2">
          {hotel.brand.logo_url ? <img src={hotel.brand.logo_url} className="w-9 h-9 rounded-app object-contain" alt="" /> : <img src="/icon.svg" className="w-9 h-9" alt="" />}
          <div className="min-w-0"><p className="font-bold truncate">{hotel.name}</p><p className="text-xs text-muted truncate">{user.email}</p></div>
        </div>
        <nav className="flex-1 overflow-y-auto -mx-2 px-2 mb-3">
          {groups.map(([g, items]) => <div key={g} className="mb-3">{g && <p className="px-3 mb-1 text-xs font-semibold text-muted">{g}</p>}
            {items.map(([to, label, I]) => (
            <NavLink key={to} to={`/app/${to}`} end={to === ''} className={link}>
              {({ isActive }) => <>{isActive && <motion.span layoutId="nav" className="absolute inset-0 bg-brand/10 rounded-app" />}<I size={18} className="relative" /><span className="relative">{label}</span></>}
            </NavLink>))}</div>)}
        </nav>
        <a href={`/hotel/${hotel.slug}`} target="_blank" rel="noreferrer" className="btn-ghost mb-2"><ExternalLink size={14} />Ver página pública</a>
        <div className="flex gap-2"><ThemeToggle /><button onClick={logout} className="btn-ghost flex-1"><LogOut size={14} />Salir</button></div>
      </aside>
      <header className="md:hidden sticky top-0 z-30 glass flex items-center justify-between px-4 h-14">
        <p className="font-bold truncate">{hotel.name}</p><div className="flex"><ThemeToggle /><button onClick={logout} className="p-2" aria-label="Salir"><LogOut size={18} /></button></div>
      </header>
      <main className="flex-1 min-w-0 p-4 md:p-8 pb-28 md:pb-8 max-w-6xl">
        <AnimatePresence mode="wait">
          {cleaning ? <Housekeeping /> : <Routes location={loc} key={loc.pathname}>
            <Route index element={<Dashboard />} /><Route path="reservas" element={<Bookings />} /><Route path="recepcion" element={<Reception />} /><Route path="huespedes" element={<Guests />} /><Route path="metricas" element={<Metrics />} /><Route path="publicidad" element={<Ads />} /><Route path="habitaciones" element={<Rooms />} />
            <Route path="catalogo" element={<Catalog />} /><Route path="membresias" element={<Memberships />} /><Route path="api" element={<ApiPage />} />
            <Route path="marca" element={<Branding />} /><Route path="calendario" element={<Calendar />} /><Route path="limpieza" element={<Housekeeping />} /><Route path="pedidos" element={<Requests />} /><Route path="caja" element={<Cash />} />
            <Route path="resenas" element={<Reviews />} /><Route path="tarifas" element={<Rates />} /><Route path="canales" element={<Channels />} />
            {user.role === 'owner' && <><Route path="cobros" element={<Collect />} /><Route path="equipo" element={<Team />} /></>}
            <Route path="*" element={<Navigate to="/app" replace />} />
          </Routes>}
        </AnimatePresence>
      </main>
      {!cleaning && <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 glass flex px-1 pb-[env(safe-area-inset-bottom)]">
        {bar.map(([to, label, I]) => (
          <NavLink key={to} to={`/app/${to}`} end={to === ''} className={({ isActive }) => `flex-1 flex flex-col items-center py-2 text-[11px] font-semibold gap-0.5 ${isActive ? 'text-brand' : 'text-muted'}`}><I size={20} />{label}</NavLink>))}
        <button onClick={() => setMore(true)} aria-haspopup="dialog" className={`flex-1 flex flex-col items-center py-2 text-[11px] font-semibold gap-0.5 ${bar.some(([to]) => loc.pathname.replace(/\/$/, '') === `/app${to && `/${to}`}`) ? 'text-muted' : 'text-brand'}`}><Menu size={20} />Más</button>
      </nav>}
      <Modal open={more} onClose={() => setMore(false)} title="Todas las secciones">{groups.map(([g, items]) => <div key={g} className="mb-4">{g && <p className="text-xs font-semibold text-muted mb-1">{g}</p>}
        <div className="grid grid-cols-3 gap-2">{items.map(([to, label, I]) => <NavLink key={to} to={`/app/${to}`} end={to === ''} className={({ isActive }) => `card p-3 flex flex-col items-center gap-1 text-xs font-semibold text-center ${isActive ? 'text-brand !border-brand' : ''}`}><I size={20} />{label}</NavLink>)}</div></div>)}</Modal>
    </div>
  )
}

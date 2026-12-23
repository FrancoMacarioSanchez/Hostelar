import { AnimatePresence } from 'framer-motion'
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Spinner } from './components/ui'
import { useAuth } from './lib/auth'
import { applyBrand } from './lib/theme'
import Landing from './pages/Landing'

const Auth = lazy(() => import('./pages/Auth'))
const Directory = lazy(() => import('./pages/Directory'))
const HotelPublic = lazy(() => import('./pages/HotelPublic'))
const CheckinPublic = lazy(() => import('./pages/CheckinPublic'))
const Portal = lazy(() => import('./pages/Portal'))
const Embed = lazy(() => import('./pages/Embed'))
const SetPassword = lazy(() => import('./pages/SetPassword'))
const AdminLayout = lazy(() => import('./pages/admin/Layout'))

function Protected({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <Spinner />
  return user ? children : <Navigate to="/login" replace />
}

export default function App() {
  const loc = useLocation()
  const { user } = useAuth()
  // Fuera del panel se vuelve a la marca de Hostelar (salvo hotel público, que aplica la suya)
  useEffect(() => { if (!/^\/(app|hotel|checkin|estadia|reservar)(\/|$)/.test(loc.pathname)) applyBrand(null) }, [loc.pathname])
  return (
    <Suspense fallback={<Spinner />}>
      <AnimatePresence mode="wait">
        <Routes location={loc} key={loc.pathname.startsWith('/app') ? '/app' : loc.pathname}>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={user ? <Navigate to="/app" replace /> : <Auth mode="login" />} />
          <Route path="/registro" element={<Auth mode="signup" />} />
          <Route path="/hoteles" element={<Directory />} />
          <Route path="/hotel/:slug" element={<HotelPublic />} />
          <Route path="/checkin/:slug/:token" element={<CheckinPublic />} />
          <Route path="/estadia/:slug/:token" element={<Portal />} />
          <Route path="/reservar/:slug" element={<Embed />} />
          <Route path="/definir/:uid/:token" element={<SetPassword />} />
          <Route path="/app/*" element={<Protected><AdminLayout /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  )
}

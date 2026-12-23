import { AnimatePresence, motion } from 'framer-motion'
import * as L from 'lucide-react'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { useTheme } from '../lib/theme'

const ICONS = { wifi: L.Wifi, coffee: L.Coffee, snowflake: L.Snowflake, lock: L.Lock, 'chef-hat': L.ChefHat, sun: L.Sun, sparkles: L.Sparkles,
  'concierge-bell': L.ConciergeBell, shirt: L.Shirt, map: L.Map, bath: L.Bath, tv: L.Tv, car: L.Car, waves: L.Waves, dumbbell: L.Dumbbell,
  utensils: L.Utensils, music: L.Music, bike: L.Bike, shield: L.ShieldCheck, plug: L.Plug, flame: L.Flame, wind: L.Wind, bed: L.BedDouble, pawprint: L.PawPrint }
export const ICON_NAMES = Object.keys(ICONS)
export const Icon = ({ name, ...p }) => { const C = ICONS[name] || L.Sparkles; return <C size={18} {...p} /> }

export const Page = ({ title, subtitle, action, children }) => (
  <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div><h1 className="text-2xl md:text-3xl font-bold tracking-tight">{title}</h1>{subtitle && <p className="text-muted text-sm mt-1">{subtitle}</p>}</div>
      {action}
    </div>
    {children}
  </motion.div>
)

export const Field = ({ label, children, hint }) => (
  <label className="block"><span className="label">{label}</span>{children}{hint && <span className="text-xs text-muted">{hint}</span>}</label>
)

export function Modal({ open, onClose, title, children, wide }) {
  const box = useRef(null), close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const before = document.activeElement
    const key = (e) => { if (e.key === 'Escape') close.current() }
    document.addEventListener('keydown', key); box.current?.focus()
    return () => { document.removeEventListener('keydown', key); before?.focus?.() }
  }, [open])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`card w-full outline-none ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[90vh] overflow-auto p-5 rounded-b-none sm:rounded-b-app`} initial={{ y: 40, scale: 0.97 }} animate={{ y: 0, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', damping: 26, stiffness: 300 }} onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4"><h2 className="font-bold text-lg">{title}</h2>
              <button className="p-1 rounded-full hover:bg-brand/10" onClick={onClose} aria-label="Cerrar"><L.X size={18} /></button></div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export const Toggle = ({ checked, onChange, label }) => (
  <button type="button" role="switch" aria-checked={!!checked} onClick={() => onChange(!checked)} className="flex items-center gap-2 text-sm">
    <span className={`w-10 h-6 rounded-full p-0.5 transition ${checked ? 'bg-brand' : 'bg-line'}`}>
      <span className="block w-5 h-5 rounded-full bg-white shadow transition-transform" style={{ transform: `translateX(${checked ? 16 : 0}px)` }} />
    </span>{label}
  </button>
)

const ToastCtx = createContext(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const drop = (id) => setItems((x) => x.filter((i) => i.id !== id))
  // action: { label, run } → botón dentro del aviso (por ejemplo «Deshacer»); se queda más tiempo
  const push = (msg, type = 'ok', action) => { const id = Math.random(); setItems((x) => [...x, { id, msg, type, action }]); setTimeout(() => drop(id), action ? 8000 : 3500) }
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:max-w-sm z-[60] space-y-2" role="status" aria-live="polite">
        <AnimatePresence>{items.map((i) => (
          <motion.div key={i.id} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0 }}
            className={`card px-4 py-3 text-sm font-medium border-l-4 flex items-center justify-between gap-4 ${i.type === 'err' ? 'border-l-red-500' : 'border-l-brand'}`}><span>{i.msg}</span>{i.action && <button className="text-brand font-bold shrink-0" onClick={() => { drop(i.id); i.action.run() }}>{i.action.label}</button>}</motion.div>))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  )
}

export const Badge = ({ st }) => <span className={`text-xs font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${st[1]}`}>{st[0]}</span>

export const Stars = ({ value, onChange, size = 18 }) => (
  <span className="inline-flex gap-0.5" role={onChange ? 'group' : 'img'} aria-label={onChange ? 'Puntaje' : `${value} de 5`}>
    {[1, 2, 3, 4, 5].map((n) => { const s = <L.Star size={size} className={n <= Math.round(value) ? 'text-amber-500 fill-amber-500' : 'text-line fill-line'} />
      return onChange ? <button type="button" key={n} onClick={() => onChange(n)} aria-label={`${n} de 5`} aria-pressed={value === n} className="p-1">{s}</button> : <span key={n}>{s}</span> })}
  </span>
)

export function Copy({ text, label = 'Copiar' }) {
  const toast = useToast()
  return <button type="button" className="btn-ghost shrink-0" onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copiado'), () => toast('No se pudo copiar. Seleccionalo a mano.', 'err'))}><L.Copy size={14} />{label}</button>
}

export const Empty = ({ text }) => <div className="card p-10 text-center text-muted text-sm">{text}</div>
export const Spinner = () => <div className="p-10 flex justify-center"><div className="w-8 h-8 rounded-full border-4 border-brand/20 border-t-brand animate-spin" /></div>

export function ThemeToggle({ className = '' }) {
  const { toggle } = useTheme()
  return (
    <button onClick={toggle} aria-label="Cambiar tema" className={`p-2 rounded-full hover:bg-brand/10 transition ${className}`}>
      <L.Sun size={18} className="hidden dark:block" /><L.Moon size={18} className="dark:hidden" />
    </button>
  )
}

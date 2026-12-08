import { motion } from 'framer-motion'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Field, ThemeToggle, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

export default function Auth({ mode }) {
  const signup = mode === 'signup'
  const [f, setF] = useState({ hotel_name: '', email: '', password: '', kind: 'hostel', city: '', demo: true })
  const [busy, setBusy] = useState(false)
  const { login } = useAuth(), nav = useNavigate(), toast = useToast()
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      if (signup) await api('/api/signup/', { method: 'POST', body: f })
      await login(f.email, f.password); nav('/app')
    } catch (err) { toast(err.message || 'No se pudo', 'err') } finally { setBusy(false) }
  }
  return (
    <div className="min-h-screen grid place-items-center p-4 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full bg-brand/30 blur-3xl animate-float" />
      <div className="absolute -bottom-40 -right-40 w-[500px] h-[500px] rounded-full bg-accent/30 blur-3xl animate-float" />
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="card glass w-full max-w-md p-7 space-y-4 relative">
        <Link to="/" className="flex items-center gap-2 font-extrabold text-xl"><img src="/icon.svg" className="w-8 h-8" alt="" />Hostelar</Link>
        <h1 className="text-2xl font-bold">{signup ? 'Creá tu hotel' : 'Bienvenido de vuelta'}</h1>
        {signup && <>
          <Field label="Nombre del hotel / hostel"><input className="input" required value={f.hotel_name} onChange={set('hotel_name')} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo"><select className="input" value={f.kind} onChange={set('kind')}><option value="hostel">Hostel</option><option value="hotel">Hotel</option><option value="mixed">Mixto</option></select></Field>
            <Field label="Ciudad"><input className="input" value={f.city} onChange={set('city')} /></Field>
          </div></>}
        <Field label="Email"><input type="email" className="input" required value={f.email} onChange={set('email')} autoComplete="username" /></Field>
        <Field label="Contraseña" hint={signup ? 'Mínimo 8 caracteres' : ''}><input type="password" className="input" required minLength={signup ? 8 : 1} value={f.password} onChange={set('password')} autoComplete={signup ? 'new-password' : 'current-password'} /></Field>
        {signup && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.demo} onChange={set('demo')} className="accent-[rgb(var(--brand))]" /> Cargar datos de ejemplo</label>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? (signup ? 'Creando tu hotel…' : 'Ingresando…') : signup ? 'Crear cuenta' : 'Ingresar'}</button>
        <p className="text-sm text-muted text-center">{signup ? <>¿Ya tenés cuenta? <Link to="/login" className="text-brand font-semibold">Ingresá</Link></> : <>¿Sos nuevo? <Link to="/registro" className="text-brand font-semibold">Registrá tu hotel</Link></>}</p>
      </motion.form>
    </div>
  )
}

import { motion } from 'framer-motion'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Field, ThemeToggle, useToast } from '../components/ui'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'

// Link que manda CoreX al dar de alta un hotel desde el Hub: el dueño define su contraseña y entra.
export default function SetPassword() {
  const { uid, token } = useParams()
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [busy, setBusy] = useState(false)
  const { login } = useAuth(), nav = useNavigate(), toast = useToast()
  const submit = async (e) => {
    e.preventDefault()
    if (pw !== pw2) return toast('Las contraseñas no coinciden.', 'err')
    setBusy(true)
    try {
      const r = await api('/api/auth/definir/', { method: 'POST', body: { uid, token, password: pw } })
      await login(r.email, pw); nav('/app')
    } catch (err) { toast(err.message, 'err') } finally { setBusy(false) }
  }
  return (
    <div className="min-h-screen grid place-items-center p-4 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-[500px] h-[500px] rounded-full bg-brand/30 blur-3xl animate-float" />
      <div className="absolute -bottom-40 -right-40 w-[500px] h-[500px] rounded-full bg-accent/30 blur-3xl animate-float" />
      <div className="absolute top-4 right-4"><ThemeToggle /></div>
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="card glass w-full max-w-md p-7 space-y-4 relative">
        <Link to="/" className="flex items-center gap-2 font-extrabold text-xl"><img src="/icon.svg" className="w-8 h-8" alt="" />Hostelar</Link>
        <h1 className="text-2xl font-bold">Definí tu contraseña</h1>
        <p className="text-sm text-muted">Tu hotel ya está listo. Elegí una contraseña para entrar al panel.</p>
        <Field label="Contraseña" hint="Mínimo 8 caracteres"><input type="password" className="input" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" /></Field>
        <Field label="Repetí la contraseña"><input type="password" className="input" required minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Guardando…' : 'Guardar y entrar'}</button>
      </motion.form>
    </div>
  )
}

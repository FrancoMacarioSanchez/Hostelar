import { Trash2, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Copy, Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { crud } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const ROLES = [['staff', 'Recepción', 'Reservas, caja, huéspedes y tarifas'], ['cleaning', 'Limpieza', 'Solo ve sus tareas y el estado de las habitaciones'], ['owner', 'Dueño', 'Todo, incluidos cobros y equipo']]

export default function Team() {
  const t = useResource('team'), { user } = useAuth(), toast = useToast()
  const [form, setForm] = useState(null), [link, setLink] = useState(''), [err, setErr] = useState(''), [del, setDel] = useState(null)
  if (!t.items) return <Spinner />
  const send = async (e) => { e.preventDefault(); setErr(''); try { const r = await crud('team').create(form); setLink(r.link); t.load() } catch (x) { setErr(x.message) } }
  return (
    <Page title="Equipo" subtitle="Cada persona entra con su cuenta y ve lo que necesita" action={<button className="btn-primary" onClick={() => { setLink(''); setErr(''); setForm({ name: '', email: '', role: 'staff' }) }}><UserPlus size={16} />Sumar persona</button>}>
      <div className="card divide-y divide-line">{t.items.map((u) => (
        <div key={u.id} className="p-3 sm:p-4 flex flex-wrap gap-3 justify-between items-center"><div><p className="font-semibold">{u.name || u.email}{u.id === user.id && ' (vos)'}</p><p className="text-xs text-muted">{u.email}{!u.active && ' · todavía no creó su contraseña'}</p></div>
          <div className="flex gap-2"><select aria-label={`Rol de ${u.name || u.email}`} className="input !w-auto" disabled={u.id === user.id} value={u.role} onChange={(e) => t.update(u.id, { role: e.target.value }).catch(() => {})}>{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            {u.id !== user.id && <button className="btn-danger" aria-label={`Sacar a ${u.name || u.email}`} onClick={() => setDel(u)}><Trash2 size={16} /></button>}</div></div>))}</div>
      <Modal open={!!del} onClose={() => setDel(null)} title={`Sacar a ${del?.name || del?.email} del equipo`}><p className="text-sm mb-4">Deja de poder entrar al panel. Lo que cargó queda guardado.</p><button className="btn-danger w-full" onClick={async () => { await t.remove(del.id).catch(() => {}); setDel(null) }}>Sacar del equipo</button></Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title="Sumar persona">{form && (link ? <div className="space-y-3"><p className="text-sm">Le mandamos un mail a {form.email} para que cree su contraseña. Si preferís, pasale este link por WhatsApp:</p><div className="flex gap-2"><code className="input break-all text-xs select-all">{link}</code><Copy text={link} /></div><button className="btn-primary w-full" onClick={() => setForm(null)}>Listo</button></div> : <form onSubmit={send} className="space-y-3">
        <Field label="Nombre"><input className="input" required maxLength={30} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Email"><input type="email" className="input" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <fieldset><legend className="label">Qué puede hacer</legend><div className="space-y-2">{ROLES.map(([v, l, h]) => <label key={v} className={`card p-3 flex gap-3 items-start cursor-pointer ${form.role === v ? '!border-brand' : ''}`}><input type="radio" name="role" className="mt-1 accent-[rgb(var(--brand))]" checked={form.role === v} onChange={() => setForm({ ...form, role: v })} /><span><b className="text-sm">{l}</b><span className="block text-xs text-muted">{h}</span></span></label>)}</div></fieldset>
        {err && <p role="alert" className="text-sm text-red-500 font-medium">{err}</p>}
        <button className="btn-primary w-full">Mandar invitación</button></form>)}</Modal>
    </Page>
  )
}

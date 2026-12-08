import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Empty, Field, Modal, Page, Spinner, Toggle } from '../../components/ui'
import { money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const today = () => new Date().toISOString().slice(0, 10)

export default function Memberships() {
  const plans = useResource('memberships'), members = useResource('members'), { hotel } = useAuth()
  const [edit, setEdit] = useState(null), [mem, setMem] = useState(null)
  if (!plans.items || !members.items) return <Spinner />
  const set = (k, v) => setEdit({ ...edit, [k]: v })
  const save = async (e) => { e.preventDefault(); const { id, members: _m, ...b } = edit; await (id ? plans.update(id, b) : plans.create(b)); setEdit(null) }
  const saveMem = async (e) => { e.preventDefault(); const { id, plan_name, ...b } = mem; if (!b.end) b.end = null; await (id ? members.update(id, b) : members.create(b)); setMem(null) }
  return (
    <Page title="Membresías" subtitle="Planes con descuento y beneficios para huéspedes frecuentes" action={<button className="btn-primary" onClick={() => setEdit({ name: '', description: '', price: 0, period: 'monthly', discount_pct: 0, perks: [], color: '#6366f1', is_active: true })}><Plus size={16} />Nuevo plan</button>}>
      {!plans.items.length ? <Empty text="Si tu hotel no tiene membresías, desactivá este módulo en Mi marca." /> : (
        <div className="grid md:grid-cols-3 gap-4 mb-10">{plans.items.map((p) => (
          <button key={p.id} onClick={() => setEdit(p)} className={`card p-5 text-left border-t-4 hover:-translate-y-1 transition ${!p.is_active && 'opacity-50'}`} style={{ borderTopColor: p.color }}>
            <h3 className="font-bold text-lg">{p.name}</h3><p className="text-sm text-muted">{p.description}</p>
            <p className="text-2xl font-extrabold mt-3">{money(p.price, hotel.currency)}<span className="text-xs text-muted font-normal">/{p.period === 'annual' ? 'año' : 'mes'}</span></p>
            <p className="text-xs mt-2 text-muted">{p.discount_pct}% desc. · {p.perks.length} beneficios</p></button>))}</div>)}
      <div className="flex justify-between items-center mb-3"><h2 className="text-lg font-bold">Socios</h2>
        {!!plans.items.length && <button className="btn-ghost !py-1.5" onClick={() => setMem({ plan: plans.items[0].id, name: '', email: '', phone: '', start: today(), end: '', status: 'active' })}><Plus size={14} />Nuevo socio</button>}</div>
      {!members.items.length ? <Empty text="Sin socios todavía." /> : <div className="card divide-y divide-line">{members.items.map((m) => (
        <button key={m.id} onClick={() => setMem(m)} className="w-full flex justify-between items-center p-3 text-left hover:bg-brand/5 text-sm"><span><b>{m.name}</b> <span className="text-muted">{m.email}</span></span><span className="badge">{m.plan_name} · {m.status === 'active' ? 'activa' : m.status}</span></button>))}</div>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar plan' : 'Nuevo plan'}>{edit && <form onSubmit={save} className="space-y-3">
        <Field label="Nombre"><input className="input" required value={edit.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="Descripción"><input className="input" value={edit.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Precio"><input type="number" min="0" className="input" value={edit.price} onChange={(e) => set('price', e.target.value)} /></Field>
          <Field label="Período"><select className="input" value={edit.period} onChange={(e) => set('period', e.target.value)}><option value="monthly">Mensual</option><option value="annual">Anual</option></select></Field>
          <Field label="% desc."><input type="number" min="0" max="100" className="input" value={edit.discount_pct} onChange={(e) => set('discount_pct', +e.target.value)} /></Field></div>
        <Field label="Beneficios (uno por línea)"><textarea rows={4} className="input" value={edit.perks.join('\n')} onChange={(e) => set('perks', e.target.value.split('\n').filter(Boolean))} /></Field>
        <div className="flex items-center gap-3"><Field label="Color"><input type="color" value={edit.color} onChange={(e) => set('color', e.target.value)} className="h-10 w-16 rounded-app bg-transparent" /></Field><Toggle checked={edit.is_active} onChange={(v) => set('is_active', v)} label="Activo" /></div>
        <div className="flex gap-2"><button className="btn-primary flex-1">Guardar</button>{edit.id && <button type="button" className="btn-danger" onClick={async () => { await plans.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div></form>}</Modal>
      <Modal open={!!mem} onClose={() => setMem(null)} title={mem?.id ? 'Editar socio' : 'Nuevo socio'}>{mem && <form onSubmit={saveMem} className="space-y-3">
        <Field label="Nombre"><input className="input" required value={mem.name} onChange={(e) => setMem({ ...mem, name: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Email"><input type="email" className="input" value={mem.email} onChange={(e) => setMem({ ...mem, email: e.target.value })} /></Field>
          <Field label="Teléfono"><input className="input" value={mem.phone} onChange={(e) => setMem({ ...mem, phone: e.target.value })} /></Field>
          <Field label="Plan"><select className="input" value={mem.plan} onChange={(e) => setMem({ ...mem, plan: +e.target.value })}>{plans.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Estado"><select className="input" value={mem.status} onChange={(e) => setMem({ ...mem, status: e.target.value })}><option value="active">Activa</option><option value="paused">Pausada</option><option value="expired">Vencida</option></select></Field>
          <Field label="Desde"><input type="date" className="input" value={mem.start} onChange={(e) => setMem({ ...mem, start: e.target.value })} /></Field>
          <Field label="Hasta"><input type="date" className="input" value={mem.end || ''} onChange={(e) => setMem({ ...mem, end: e.target.value })} /></Field></div>
        <div className="flex gap-2"><button className="btn-primary flex-1">Guardar</button>{mem.id && <button type="button" className="btn-danger" onClick={async () => { await members.remove(mem.id).catch(() => {}); setMem(null) }}><Trash2 size={16} /></button>}</div></form>}</Modal>
    </Page>
  )
}

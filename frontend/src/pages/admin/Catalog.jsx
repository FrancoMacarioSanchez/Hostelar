import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Empty, Field, Icon, ICON_NAMES, Modal, Page, Spinner, Toggle } from '../../components/ui'
import { money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const CATS = [['comfort', 'Comodidad'], ['food', 'Comida'], ['wellness', 'Bienestar'], ['activity', 'Actividad'], ['safety', 'Seguridad'], ['other', 'Otro']]
const IconPicker = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">{ICON_NAMES.map((n) => <button type="button" key={n} onClick={() => onChange(n)} aria-label={n} className={`p-2 rounded-app border ${value === n ? 'border-brand bg-brand/10 text-brand' : 'border-line text-muted'}`}><Icon name={n} /></button>)}</div>
)

function Section({ title, res, blank, fields, card, modules }) {
  const r = useResource(res), [edit, setEdit] = useState(null)
  if (!r.items) return <Spinner />
  const save = async (e) => { e.preventDefault(); const { id, ...b } = edit; await (id ? r.update(id, b) : r.create(b)); setEdit(null) }
  return (
    <section className="mb-10">
      <div className="flex justify-between items-center mb-3"><h2 className="text-lg font-bold">{title}</h2><button className="btn-ghost !py-1.5" onClick={() => setEdit(blank)}><Plus size={14} />Agregar</button></div>
      {!r.items.length ? <Empty text="Nada cargado todavía." /> : <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{r.items.map((i) => <button key={i.id} onClick={() => setEdit(i)} className="card p-4 text-left flex gap-3 items-start hover:-translate-y-0.5 hover:shadow-md transition">{card(i)}</button>)}</div>}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar' : 'Nuevo'}>
        {edit && <form onSubmit={save} className="space-y-3">{fields(edit, (k, v) => setEdit({ ...edit, [k]: v }))}
          <div className="flex gap-2 pt-2"><button className="btn-primary flex-1">Guardar</button>{edit.id && <button type="button" className="btn-danger" onClick={async () => { await r.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div></form>}
      </Modal>
    </section>
  )
}

export default function Catalog() {
  const { hotel } = useAuth()
  return (
    <Page title="Beneficios y servicios" subtitle="Qué ofrece tu establecimiento y qué está disponible hoy">
      <Section title="Beneficios (amenities)" res="amenities" blank={{ name: '', icon: 'sparkles', category: 'comfort', description: '', is_active: true }}
        card={(a) => <><span className="text-brand mt-0.5"><Icon name={a.icon} /></span><div><p className="font-semibold">{a.name}</p><p className="text-xs text-muted">{CATS.find((c) => c[0] === a.category)?.[1]}{!a.is_active && ' · oculto'}</p></div></>}
        fields={(e, s) => <>
          <Field label="Nombre"><input className="input" required value={e.name} onChange={(x) => s('name', x.target.value)} /></Field>
          <Field label="Categoría"><select className="input" value={e.category} onChange={(x) => s('category', x.target.value)}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Ícono"><IconPicker value={e.icon} onChange={(v) => s('icon', v)} /></Field>
          <Field label="Descripción"><input className="input" value={e.description} onChange={(x) => s('description', x.target.value)} /></Field>
          <Toggle checked={e.is_active} onChange={(v) => s('is_active', v)} label="Visible" /></>} />
      <Section title="Servicios" res="services" blank={{ name: '', icon: 'concierge-bell', description: '', included: true, price: null, is_available: true, schedule: '', capacity: null }}
        card={(s) => <><span className="text-brand mt-0.5"><Icon name={s.icon} /></span><div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted">{s.included ? 'Incluido' : s.price ? money(s.price, hotel.currency) : 'A consultar'}{s.schedule && ` · ${s.schedule}`}</p>
          <span className={`text-xs font-semibold ${s.is_available ? 'text-green-500' : 'text-red-500'}`}>{s.is_available ? 'Disponible hoy' : 'No disponible'}</span></div></>}
        fields={(e, s) => <>
          <Field label="Nombre"><input className="input" required value={e.name} onChange={(x) => s('name', x.target.value)} /></Field>
          <Field label="Ícono"><IconPicker value={e.icon} onChange={(v) => s('icon', v)} /></Field>
          <Field label="Descripción"><input className="input" value={e.description} onChange={(x) => s('description', x.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Horario"><input className="input" value={e.schedule} onChange={(x) => s('schedule', x.target.value)} placeholder="07:00 a 10:00" /></Field>
            <Field label="Cupos diarios"><input type="number" min="0" className="input" value={e.capacity ?? ''} onChange={(x) => s('capacity', x.target.value === '' ? null : +x.target.value)} /></Field></div>
          <Toggle checked={e.included} onChange={(v) => s('included', v)} label="Incluido en la tarifa" />
          {!e.included && <Field label="Precio"><input type="number" min="0" className="input" value={e.price ?? ''} onChange={(x) => s('price', x.target.value === '' ? null : x.target.value)} /></Field>}
          <Toggle checked={e.is_available} onChange={(v) => s('is_available', v)} label="Disponible hoy" /></>} />
    </Page>
  )
}

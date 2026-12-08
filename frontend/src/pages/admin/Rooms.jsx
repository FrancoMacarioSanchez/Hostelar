import { Plus, Trash2, Users } from 'lucide-react'
import { useState } from 'react'
import { GalleryUpload } from '../../components/ImageUpload'
import { Empty, Field, Icon, Modal, Page, Spinner, Toggle } from '../../components/ui'
import { crud, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const BED_TYPES = [['single', 'Individual'], ['bunk_bottom', 'Cucheta inferior'], ['bunk_top', 'Cucheta superior'], ['double', 'Doble'], ['queen', 'Queen'], ['king', 'King']]
const blank = { name: '', kind: 'private', bathroom: 'private', floor: 0, capacity: 2, price: 0, description: '', photo_url: '', photos: [], is_active: true, amenity_ids: [] }

export default function Rooms() {
  const rooms = useResource('rooms'), amenities = useResource('amenities')
  const { hotel } = useAuth()
  const [edit, setEdit] = useState(null), [bed, setBed] = useState({ label: '', bed_type: 'single' })
  const beds = crud('beds')
  if (!rooms.items) return <Spinner />
  const set = (k, v) => setEdit({ ...edit, [k]: v })
  const save = async (e) => { e.preventDefault(); const { beds: _b, id, ...body } = edit; await (id ? rooms.update(id, body) : rooms.create(body)); setEdit(null) }
  const addBed = async () => { if (!bed.label) return; await beds.create({ ...bed, room: edit.id }); setBed({ label: '', bed_type: 'single' }); rooms.load(); const fresh = (await crud('rooms').list()).find((r) => r.id === edit.id); setEdit(fresh) }
  const delBed = async (id) => { await beds.remove(id); const fresh = (await crud('rooms').list()).find((r) => r.id === edit.id); setEdit(fresh); rooms.load() }
  return (
    <Page title="Habitaciones y camas" subtitle="Privadas por noche, compartidas por cama" action={<button className="btn-primary" onClick={() => setEdit(blank)}><Plus size={16} />Nueva habitación</button>}>
      {!rooms.items.length ? <Empty text="Todavía no cargaste habitaciones." /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">{rooms.items.map((r) => (
          <button key={r.id} onClick={() => setEdit(r)} className={`card p-4 text-left hover:-translate-y-1 hover:shadow-lg transition ${!r.is_active && 'opacity-50'}`}>
            {r.photos?.[0] && <img src={r.photos[0]} alt="" className="h-28 w-full object-cover rounded-app mb-3" />}
            <div className="flex justify-between"><h3 className="font-bold">{r.name}</h3><span className="badge">{r.kind === 'dorm' ? 'Compartida' : 'Privada'}</span></div>
            <p className="text-xs text-muted mt-1 flex gap-3"><span className="flex items-center gap-1"><Users size={12} />{r.capacity}</span><span>Piso {r.floor}</span>{r.kind === 'dorm' && <span>{r.beds.length} camas</span>}</p>
            <p className="font-bold mt-3">{money(r.price, hotel.currency)} <span className="text-xs text-muted font-normal">/ {r.kind === 'dorm' ? 'cama' : 'noche'}</span></p>
            <div className="flex flex-wrap gap-1 mt-2">{amenities.items?.filter((a) => r.amenity_ids?.includes(a.id)).map((a) => <Icon key={a.id} name={a.icon} size={14} className="text-muted" />)}</div>
          </button>))}</div>)}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar habitación' : 'Nueva habitación'}>
        {edit && <form onSubmit={save} className="space-y-3">
          <Field label="Nombre"><input className="input" required value={edit.name} onChange={(e) => set('name', e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo"><select className="input" value={edit.kind} onChange={(e) => set('kind', e.target.value)}><option value="private">Privada</option><option value="dorm">Compartida (por cama)</option></select></Field>
            <Field label="Baño"><select className="input" value={edit.bathroom} onChange={(e) => set('bathroom', e.target.value)}><option value="private">Privado</option><option value="shared">Compartido</option></select></Field>
            <Field label={edit.kind === 'dorm' ? 'Precio por cama' : 'Precio por noche'}><input type="number" min="0" className="input" value={edit.price} onChange={(e) => set('price', e.target.value)} /></Field>
            <Field label="Capacidad"><input type="number" min="1" className="input" value={edit.capacity} onChange={(e) => set('capacity', +e.target.value)} /></Field>
            <Field label="Piso"><input type="number" className="input" value={edit.floor} onChange={(e) => set('floor', +e.target.value)} /></Field>
          </div>
          <Field label="Fotos de la habitación"><GalleryUpload value={edit.photos || []} onChange={(p) => setEdit({ ...edit, photos: p, photo_url: p[0] || '' })} max={8} /></Field>
          <Field label="Descripción"><textarea className="input" rows={2} value={edit.description} onChange={(e) => set('description', e.target.value)} /></Field>
          <div><span className="label">Beneficios de la habitación</span><div className="flex flex-wrap gap-2">{amenities.items?.map((a) => {
            const on = edit.amenity_ids.includes(a.id)
            return <button type="button" key={a.id} onClick={() => set('amenity_ids', on ? edit.amenity_ids.filter((x) => x !== a.id) : [...edit.amenity_ids, a.id])} className={`badge !py-1 cursor-pointer ${on ? '!bg-brand !text-white' : ''}`}><Icon name={a.icon} size={12} />{a.name}</button>
          })}{!amenities.items?.length && <span className="text-xs text-muted">Creá beneficios en la sección Beneficios.</span>}</div></div>
          <Toggle checked={edit.is_active} onChange={(v) => set('is_active', v)} label="Activa (visible y reservable)" />
          {edit.kind === 'dorm' && edit.id && <div className="border-t border-line pt-3"><span className="label">Camas ({edit.beds?.length || 0})</span>
            <ul className="space-y-1 mb-2">{edit.beds?.map((b) => <li key={b.id} className="flex justify-between text-sm card px-3 py-1.5"><span>{b.label} <span className="text-muted text-xs">· {BED_TYPES.find((t) => t[0] === b.bed_type)?.[1]}</span></span><button type="button" onClick={() => delBed(b.id)} aria-label="Quitar cama"><Trash2 size={14} className="text-red-500" /></button></li>)}</ul>
            <div className="flex gap-2"><input className="input" placeholder="Etiqueta (ej: C4 abajo)" value={bed.label} onChange={(e) => setBed({ ...bed, label: e.target.value })} />
              <select className="input !w-auto" value={bed.bed_type} onChange={(e) => setBed({ ...bed, bed_type: e.target.value })}>{BED_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <button type="button" className="btn-ghost" onClick={addBed}><Plus size={16} /></button></div></div>}
          {edit.kind === 'dorm' && !edit.id && <p className="text-xs text-muted">Guardá la habitación para agregar camas.</p>}
          <div className="flex gap-2 pt-2"><button className="btn-primary flex-1">Guardar</button>
            {edit.id && <button type="button" className="btn-danger" onClick={async () => { await rooms.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div>
        </form>}
      </Modal>
    </Page>
  )
}

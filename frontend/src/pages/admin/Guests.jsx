import { Crown, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { GuestSection, SECTIONS } from '../../components/GuestFields'
import { Empty, Modal, Page, Spinner, Toggle } from '../../components/ui'
import { hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const blank = { first_name: '', last_name: '', doc_type: 'dni', doc_number: '', is_vip: false, marketing_consent: false, notes: '' }

export default function Guests() {
  const [q, setQ] = useState('')
  const g = useResource('guests', q ? `?q=${encodeURIComponent(q)}` : '')
  const { hotel } = useAuth()
  const [edit, setEdit] = useState(null), [tab, setTab] = useState(0), [stays, setStays] = useState([])
  useEffect(() => { if (edit?.id) hotelApi(`/api/guests/${edit.id}/stays/`).then(setStays); else setStays([]) }, [edit?.id])
  if (!g.items) return <Spinner />
  const set = (k, v) => setEdit({ ...edit, [k]: v })
  const save = async (e) => {
    e.preventDefault()
    const { id, full_name, stays: _s, created_at, ...b } = edit
    if (!b.birth_date) b.birth_date = null
    await (id ? g.update(id, b) : g.create(b)); setEdit(null)
  }
  return (
    <Page title="Huéspedes" subtitle="Ficha completa de cada huésped e historial de estadías" action={<button className="btn-primary" onClick={() => { setTab(0); setEdit(blank) }}><Plus size={16} />Nuevo huésped</button>}>
      <div className="relative max-w-md mb-4"><Search size={16} className="absolute left-3 top-3.5 text-muted" /><input className="input !pl-9" placeholder="Buscar por nombre, documento o email…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!g.items.length ? <Empty text="Todavía no hay huéspedes. Se cargan a mano o con la ficha QR de Recepción." /> : (
        <div className="card divide-y divide-line">{g.items.map((x) => (
          <button key={x.id} onClick={() => { setTab(0); setEdit({ ...x, birth_date: x.birth_date || '' }) }} className="w-full flex justify-between items-center p-3 text-left hover:bg-brand/5 transition">
            <span className="min-w-0"><b>{x.full_name}</b> {x.is_vip && <Crown size={13} className="inline text-accent" />}<br /><span className="text-xs text-muted">{x.doc_number || 'Sin documento'} · {x.nationality || '—'} · {x.email || x.phone || ''}</span></span>
            <span className="badge shrink-0">{x.stays} estadía{x.stays === 1 ? '' : 's'}</span></button>))}</div>)}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? edit.full_name : 'Nuevo huésped'}>{edit && <form onSubmit={save} className="space-y-4">
        <div className="flex gap-1 p-1 bg-bg rounded-app">{[...SECTIONS, 'Interno'].map((t, i) => <button type="button" key={t} onClick={() => setTab(i)} className={`flex-1 text-xs font-semibold py-1.5 rounded-app transition ${tab === i ? 'bg-brand text-white' : 'text-muted'}`}>{t}</button>)}</div>
        {tab < 3 ? <GuestSection n={tab} v={edit} s={set} /> : <div className="space-y-3">
          <Toggle checked={edit.is_vip} onChange={(v) => set('is_vip', v)} label="Huésped VIP" /><Toggle checked={edit.marketing_consent} onChange={(v) => set('marketing_consent', v)} label="Acepta recibir novedades" />
          <label className="block"><span className="label">Notas internas</span><textarea rows={3} className="input" value={edit.notes} onChange={(e) => set('notes', e.target.value)} /></label>
          {!!stays.length && <div><span className="label">Estadías</span><ul className="text-sm space-y-1">{stays.map((s) => <li key={s.id} className="flex justify-between"><span>{s.room__name} · {s.check_in} → {s.check_out}</span><span className="text-muted">{money(s.total, hotel.currency)}</span></li>)}</ul></div>}</div>}
        <div className="flex gap-2"><button className="btn-primary flex-1">Guardar</button>{edit.id && <button type="button" className="btn-danger" onClick={async () => { await g.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div></form>}</Modal>
    </Page>
  )
}

import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Copy, Empty, Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { crud, hotelApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { fmtTime } from '../../lib/dates'
import { useResource } from '../../lib/hooks'

export default function Channels() {
  const feeds = useResource('feeds'), rooms = useResource('rooms'), { hotel } = useAuth(), toast = useToast()
  const [edit, setEdit] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  if (!feeds.items || !rooms.items) return <Spinner />
  const room = rooms.items.find((r) => r.id === +edit?.room)
  const save = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true)
    const body = { name: edit.name, room: edit.room, bed: room?.kind === 'dorm' ? edit.bed || null : null, url: edit.url }
    try { const r = await (edit.id ? crud('feeds').update(edit.id, body) : crud('feeds').create(body)); feeds.load(); setEdit(r); toast(r.last_error || 'Canal guardado', r.last_error ? 'err' : 'ok') } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const sync = async (f) => { setBusy(true); try { const r = await hotelApi(`/api/feeds/${f.id}/sync/`, { method: 'POST' }); toast(r.last_error || `Actualizado: ${r.nights} reserva${r.nights === 1 ? '' : 's'} de ${r.name}`, r.last_error ? 'err' : 'ok') } catch (x) { toast(x.message, 'err') } finally { setBusy(false); feeds.load() } }
  const web = `${location.origin}/reservar/${hotel.slug}`
  const snippet = `<script src="${location.origin}/widget.js" data-hotel="${hotel.slug}" async></script>`
  return (
    <Page title="Canales" subtitle="Booking, Airbnb y tu propia web, con el mismo calendario" action={<button className="btn-primary" disabled={!rooms.items.length} onClick={() => { setErr(''); setEdit({ name: 'Booking', room: rooms.items[0].id, bed: '', url: '' }) }}><Plus size={16} />Conectar canal</button>}>
      <h2 className="font-bold mb-2">Booking, Airbnb y otros</h2>
      {!feeds.items.length ? <Empty text="Conectá cada habitación que tengas publicada en otro sitio: lo que se vende allá se bloquea acá, y al revés." /> : <div className="card divide-y divide-line">{feeds.items.map((f) => (
        <div key={f.id} className="p-3 sm:p-4 flex flex-wrap gap-3 justify-between items-center">
          <div className="min-w-0"><p className="font-semibold">{f.name} · {f.room_name}{f.bed_label && ` · ${f.bed_label}`}</p>
            <p className={`text-xs ${f.last_error ? 'text-red-500' : 'text-muted'}`}>{f.last_error || (!f.url ? 'Falta pegar el calendario del canal' : f.last_sync ? `Leído el ${fmtTime(f.last_sync)} · ${f.nights} reserva${f.nights === 1 ? '' : 's'} de afuera` : 'Se lee en unos minutos')}</p></div>
          <div className="flex gap-2">{f.url && <button className="btn-ghost" disabled={busy} onClick={() => sync(f)}><RefreshCw size={14} />Leer ahora</button>}<button className="btn-ghost" onClick={() => { setErr(''); setEdit({ ...f, bed: f.bed || '' }) }}>Configurar</button></div></div>))}</div>}
      <p className="text-xs text-muted mt-2 max-w-2xl">Leemos los otros calendarios cada 15 minutos. Ellos leen el nuestro cuando quieren y pueden tardar horas: para fechas muy pedidas, revisá los dos.</p>
      <section className="card p-5 mt-8"><h2 className="font-bold">Reservas en tu web</h2><p className="text-sm text-muted mb-4">Pegá este código antes de <code>&lt;/body&gt;</code> en tu página: aparece un botón «Reservar» con tus colores y tus precios.</p>
        <div className="flex flex-col sm:flex-row gap-2"><code className="input break-all select-all">{snippet}</code><Copy text={snippet} /></div>
        <p className="text-sm text-muted mt-4 mb-2">Para usar un botón tuyo, agregale <code>data-hostelar</code>. Y para la bio de Instagram o WhatsApp, usá el link directo:</p>
        <div className="flex flex-col sm:flex-row gap-2"><code className="input break-all select-all">{web}</code><Copy text={web} /></div>
        {!hotel.is_published && <p className="text-sm text-amber-600 dark:text-amber-400 mt-3">Tu hotel no está publicado: el botón no va a mostrar disponibilidad hasta que lo publiques en Mi marca.</p>}</section>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `${edit.name} · ${edit.room_name || ''}` : 'Conectar canal'}>{edit && <form onSubmit={save} className="space-y-4">
        <Field label="Canal"><input className="input" required list="channels" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><datalist id="channels"><option>Booking</option><option>Airbnb</option><option>Expedia</option><option>Google Calendar</option></datalist></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Habitación"><select className="input" value={edit.room} onChange={(e) => setEdit({ ...edit, room: +e.target.value, bed: '' })}>{rooms.items.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
          {room?.kind === 'dorm' && <Field label="Cama"><select className="input" required value={edit.bed} onChange={(e) => setEdit({ ...edit, bed: +e.target.value })}><option value="">Elegir…</option>{room.beds.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</select></Field>}</div>
        <Field label="1. Pegá acá el calendario del canal" hint="En Booking o Airbnb: Calendario, Sincronizar o Disponibilidad, Exportar calendario. Termina en .ics"><input type="url" className="input" value={edit.url} onChange={(e) => setEdit({ ...edit, url: e.target.value })} placeholder="https://…" /></Field>
        {edit.export_url ? <div><span className="label">2. Pegá este en el canal, en «Importar calendario»</span><div className="flex gap-2"><code className="input break-all select-all text-xs">{edit.export_url}</code><Copy text={edit.export_url} /></div></div> : <p className="text-sm text-muted">Al guardar te damos el link para pegar del otro lado.</p>}
        {(err || edit.last_error) && <p role="alert" className="text-sm text-red-500 font-medium">{err || edit.last_error}</p>}
        <div className="flex gap-2"><button className="btn-primary flex-1" disabled={busy}>{busy ? 'Leyendo el calendario…' : 'Guardar canal'}</button>{edit.id && <button type="button" className="btn-danger" aria-label="Quitar canal" onClick={async () => { await feeds.remove(edit.id).catch(() => {}); setEdit(null) }}><Trash2 size={16} /></button>}</div></form>}</Modal>
    </Page>
  )
}

import { Check, Printer, QrCode, X } from 'lucide-react'
import { useState } from 'react'
import QR from '../../components/QR'
import { Empty, Modal, Page, Spinner, useToast } from '../../components/ui'
import { crud, getHotelSlug, hotelApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { useResource } from '../../lib/hooks'

const ST = { pending: ['Esperando al huésped', 'bg-amber-500/15 text-amber-500'], submitted: ['Para revisar', 'bg-brand/15 text-brand'], approved: ['Aprobada', 'bg-green-500/15 text-green-500'], rejected: ['Rechazada', 'bg-red-500/15 text-red-500'] }
export const checkinUrl = (t) => `${location.origin}/checkin/${getHotelSlug()}/${t}`
const LABELS = { first_name: 'Nombre', last_name: 'Apellido', doc_type: 'Tipo doc.', doc_number: 'Documento', nationality: 'Nacionalidad', birth_date: 'Nacimiento', gender: 'Género', email: 'Email', phone: 'Teléfono', address: 'Domicilio', city: 'Ciudad', country: 'País', occupation: 'Ocupación', trip_purpose: 'Motivo', emergency_name: 'Emergencia', emergency_phone: 'Tel. emergencia', vehicle_plate: 'Patente', language: 'Idioma', dietary: 'Alergias/dieta', how_found_us: 'Nos conoció por' }

export default function Reception() {
  const ci = useResource('checkins'), { hotel } = useAuth(), toast = useToast()
  const [show, setShow] = useState(null)
  if (!ci.items) return <Spinner />
  const create = async () => { const r = await crud('checkins').create({ label: 'Ingreso sin reserva' }); await ci.load(); setShow(r) }
  const act = async (id, a) => {
    try { await hotelApi(`/api/checkins/${id}/${a}/`, { method: 'POST' }); toast(a === 'approve' ? 'Huésped guardado' : 'Rechazada') } catch (e) { toast(e.message, 'err') }
    ci.load(); setShow(null)
  }
  return (
    <Page title="Recepción · ficha por QR" subtitle="El huésped completa sus datos desde el celular; vos revisás y aprobás" action={<button className="btn-primary" onClick={create}><QrCode size={16} />QR para ingreso sin reserva</button>}>
      {!ci.items.length ? <Empty text="Generá un QR desde acá o desde una reserva (Reservas → abrir → Ficha QR)." /> : (
        <div className="card divide-y divide-line">{ci.items.map((c) => (
          <button key={c.id} onClick={() => setShow(c)} className="w-full text-left p-3 sm:p-4 flex flex-wrap gap-2 justify-between items-center hover:bg-brand/5 transition">
            <div><p className="font-semibold">{c.data?.first_name ? `${c.data.first_name} ${c.data.last_name || ''}` : c.booking_label || c.label}</p><p className="text-xs text-muted">{new Date(c.created_at).toLocaleString('es-AR')}{c.booking_label && c.data?.first_name ? ` · ${c.booking_label}` : ''}</p></div>
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${ST[c.status][1]}`}>{ST[c.status][0]}</span></button>))}</div>)}
      <Modal open={!!show} onClose={() => setShow(null)} title={show?.status === 'submitted' ? 'Revisar ficha' : 'Ficha de recepción'}>{show && (
        show.status === 'pending' ? (
          <div className="text-center space-y-3">
            <p className="font-bold">{hotel.name}</p><p className="text-sm text-muted">Escaneá para completar tu ficha de ingreso</p>
            <div className="flex justify-center"><QR text={checkinUrl(show.token)} size={220} /></div>
            <p className="text-xs text-muted break-all">{checkinUrl(show.token)}</p><p className="text-xs text-muted">Válido por 3 días</p>
            <div className="flex gap-2 justify-center"><button className="btn-ghost" onClick={() => { navigator.clipboard?.writeText(checkinUrl(show.token)); toast('Enlace copiado') }}>Copiar enlace</button><button className="btn-ghost" onClick={() => window.print()}><Printer size={14} />Imprimir</button></div></div>
        ) : (
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">{Object.entries(LABELS).filter(([k]) => show.data?.[k]).map(([k, l]) => <div key={k}><dt className="label !mb-0">{l}</dt><dd>{show.data[k]}</dd></div>)}</dl>
            {!!show.data?.companions?.length && <div><span className="label">Acompañantes</span><ul className="text-sm">{show.data.companions.map((c, i) => <li key={i}>{c.name} {c.doc_number && `· ${c.doc_number}`}</li>)}</ul></div>}
            {show.status === 'submitted' && <div className="flex gap-2 pt-2"><button className="btn-primary flex-1" onClick={() => act(show.id, 'approve')}><Check size={16} />Aprobar y guardar huésped</button><button className="btn-danger" onClick={() => act(show.id, 'reject')} aria-label="Rechazar"><X size={16} /></button></div>}
          </div>))}</Modal>
    </Page>
  )
}

import { motion } from 'framer-motion'
import { BedDouble, CalendarX, ClipboardCheck, ExternalLink, MapPin, MessageCircle, Phone, Ticket, Wifi } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Copy, Empty, Field, Icon, Modal, Spinner, Stars, ThemeToggle, useToast } from '../components/ui'
import { api, money } from '../lib/api'
import { fmtDay, nights } from '../lib/dates'
import { applyBrand } from '../lib/theme'

const ST = {
  awaiting: ['Falta el pago para confirmar', 'bg-amber-500'], pending: ['El hotel está revisando tu pedido', 'bg-amber-500'], confirmed: ['Tu reserva está confirmada', 'bg-green-600'],
  checked_in: ['Estás alojado. ¡Que lo disfrutes!', 'bg-green-600'], checked_out: ['Gracias por tu visita', 'bg-brand'], cancelled: ['Reserva cancelada', 'bg-red-600'], expired: ['Venció el plazo para pagar', 'bg-red-600'],
}
const Card = ({ title, children, className = '' }) => <section className={`card p-5 ${className}`}>{title && <h2 className="font-bold mb-3">{title}</h2>}{children}</section>
const hour = (s) => new Date(s).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export default function Portal() {
  const { slug, token } = useParams(), [sp] = useSearchParams(), toast = useToast()
  const url = `/api/directory/${slug}/estadia/${token}/`
  const [d, setD] = useState(null), [err, setErr] = useState(''), [ask, setAsk] = useState(null), [busy, setBusy] = useState(false), [rev, setRev] = useState({ rating: 0, text: '' })
  const act = useCallback(async (action, body = {}, ok) => {
    setBusy(true)
    try { const r = await api(url, { method: 'POST', body: { action, ...body } }); if (r.booking) setD(r); if (ok) toast(ok); return r } catch (e) { toast(e.message, 'err') } finally { setBusy(false) }
  }, [url])
  useEffect(() => {
    api(url).then((x) => { setD(x); applyBrand(x.hotel.brand); document.title = `Tu estadía en ${x.hotel.name}`; if (x.booking.status === 'awaiting' && (sp.get('payment_id') || sp.get('collection_id'))) act('check') }).catch((e) => setErr(e.message))
  }, [url])
  if (err) return <div className="p-6 max-w-md mx-auto"><Empty text={err} /></div>
  if (!d) return <Spinner />
  const { hotel: h, booking: b, account: a } = d, m = (v) => money(v, h.currency), live = ['confirmed', 'checked_in'].includes(b.status)
  const pay = async () => { const r = await act('pay'); if (r?.url) location.href = r.url }
  const checkin = async () => { const r = await act('checkin'); if (r?.token) location.href = `/checkin/${slug}/${r.token}` }
  const map = h.lat && h.lon ? `https://www.google.com/maps/search/?api=1&query=${h.lat},${h.lon}` : h.address && `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([h.name, h.address, h.city].filter(Boolean).join(', '))}`
  const [label, color] = ST[b.status], waiting = b.status === 'awaiting' && sp.get('collection_status') === 'pending'
  return (
    <div className="min-h-screen max-w-xl mx-auto p-4 pb-16 space-y-4">
      <header className="flex items-center justify-between"><div className="flex items-center gap-3 min-w-0">{h.brand.logo_url && <img src={h.brand.logo_url} className="w-10 h-10 rounded-app object-contain" alt="" />}<p className="font-extrabold truncate">{h.name}</p></div><ThemeToggle /></header>
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card overflow-hidden"><p className={`${color} text-white px-5 py-3 font-bold`}>{waiting ? 'Estamos esperando que se acredite el pago' : label}</p>
        <div className="p-5"><h1 className="text-xl font-extrabold">{b.guest_name}</h1><p className="text-sm text-muted flex items-center gap-1.5 mt-1"><BedDouble size={15} />{b.unit}</p>
          <div className="grid grid-cols-2 gap-3 mt-4"><div className="bg-bg rounded-app p-3"><p className="text-xs text-muted">Llegada</p><p className="font-bold">{fmtDay(b.check_in)}</p><p className="text-xs text-muted">desde las {h.checkin_time}</p></div><div className="bg-bg rounded-app p-3"><p className="text-xs text-muted">Salida</p><p className="font-bold">{fmtDay(b.check_out)}</p><p className="text-xs text-muted">hasta las {h.checkout_time}</p></div></div>
          <p className="text-sm text-muted mt-3">{nights(b.nights)} · {b.guests} huésped{b.guests > 1 ? 'es' : ''}</p>
          {b.status === 'awaiting' && d.pay.online && <><button className="btn-primary w-full mt-4" disabled={busy} onClick={pay}>Pagar {m(d.pay.now)} y confirmar</button><p className="text-xs text-muted text-center mt-2">Te guardamos el lugar hasta las {hour(b.hold_until)}.</p></>}
          {['expired', 'cancelled'].includes(b.status) && <a className="btn-primary w-full mt-4" href={`/hotel/${h.slug}`}>Buscar otras fechas</a>}
          {live && ['none', 'pending'].includes(d.checkin) ? <button className="btn-primary w-full mt-4" disabled={busy} onClick={checkin}><ClipboardCheck size={16} />Completar la ficha de ingreso</button> : live && <p className="text-sm text-green-600 dark:text-green-400 font-semibold mt-4 flex items-center gap-1.5"><ClipboardCheck size={16} />Ya completaste la ficha de ingreso</p>}</div></motion.section>
      {d.can_review && <Card title="¿Cómo te fue?"><form onSubmit={(e) => { e.preventDefault(); if (!rev.rating) return toast('Elegí de 1 a 5 estrellas.', 'err'); act('review', rev, '¡Gracias por tu reseña!') }} className="space-y-3"><Stars value={rev.rating} size={32} onChange={(rating) => setRev({ ...rev, rating })} /><Field label="Contale a otros viajeros (opcional)"><textarea rows={3} maxLength={1500} className="input" value={rev.text} onChange={(e) => setRev({ ...rev, text: e.target.value })} /></Field><button className="btn-primary w-full" disabled={busy}>Publicar reseña</button><p className="text-xs text-muted">Se publica con tu nombre y la inicial de tu apellido.</p></form></Card>}
      {d.review && <Card title="Tu reseña"><Stars value={d.review.rating} />{d.review.text && <p className="text-sm mt-2">{d.review.text}</p>}{d.review.reply && <p className="text-sm mt-3 border-l-2 border-brand pl-3"><b>{h.name}:</b> {d.review.reply}</p>}</Card>}
      {d.stay && (d.stay.wifi_name || d.stay.notes || d.stay.rules) && <Card title="Para tu estadía">
        {d.stay.wifi_name && <div className="flex items-center justify-between gap-3 bg-bg rounded-app p-3"><p className="text-sm flex items-center gap-3"><Wifi size={20} className="text-brand" /><span><b>{d.stay.wifi_name}</b><span className="block text-muted select-all">{d.stay.wifi_password || 'Sin contraseña'}</span></span></p>{d.stay.wifi_password && <Copy text={d.stay.wifi_password} />}</div>}
        {d.stay.notes && <p className="text-sm whitespace-pre-line mt-3">{d.stay.notes}</p>}{d.stay.rules && <><h3 className="label mt-4">Reglas de la casa</h3><p className="text-sm whitespace-pre-line">{d.stay.rules}</p></>}</Card>}
      {!!d.services.length && <Card title="Servicios"><ul className="divide-y divide-line">{d.services.map((s) => <li key={s.id} className="py-3 flex items-center gap-3"><span className="text-brand"><Icon name={s.icon} /></span><div className="flex-1 min-w-0"><p className="font-semibold text-sm">{s.name}</p><p className="text-xs text-muted">{[s.included ? 'Incluido' : s.price ? m(s.price) : 'Consultar precio', s.schedule].filter(Boolean).join(' · ')}</p></div>{!s.included && <button className="btn-ghost !py-1.5" onClick={() => setAsk({ ...s, quantity: 1, note: '' })}>Pedir</button>}</li>)}</ul>
        {!!d.requests.length && <><h3 className="label mt-3">Tus pedidos</h3><ul className="text-sm space-y-1.5">{d.requests.map((r) => <li key={r.id} className="flex justify-between gap-3"><span>{r.quantity > 1 && `${r.quantity} × `}{r.name}{r.reply && <span className="block text-xs text-muted">{r.reply}</span>}</span><span className="badge shrink-0 self-start">{r.status === 'new' ? 'Enviado' : r.status_label}</span></li>)}</ul></>}</Card>}
      <Card title="Tu cuenta"><ul className="text-sm space-y-1.5"><li className="flex justify-between"><span>Alojamiento</span><span>{m(a.lodging)}</span></li>{a.charges_list.map((c, i) => <li key={i} className="flex justify-between"><span>{c.quantity > 1 && `${c.quantity} × `}{c.description}</span><span>{m(c.total)}</span></li>)}<li className="flex justify-between border-t border-line pt-2 font-bold"><span>Total</span><span>{m(a.total)}</span></li><li className="flex justify-between text-muted"><span>Pagado</span><span>{m(a.paid)}</span></li>{a.balance > 0 && !['cancelled', 'expired'].includes(b.status) && <li className="flex justify-between font-bold"><span>Falta pagar</span><span>{m(a.balance)}</span></li>}</ul>
        {live && d.pay.online && d.pay.now > 0 && <button className="btn-ghost w-full mt-4" disabled={busy} onClick={pay}>Pagar {m(d.pay.now)} ahora</button>}</Card>
      {d.nearby && <Card title={`Descuentos en ${h.city}`}><ul className="divide-y divide-line">{d.nearby.promos.map((p, i) => <li key={i}><a href={p.url || d.nearby.url} target="_blank" rel="noreferrer" className="py-3 flex items-center gap-3"><Ticket className="text-brand shrink-0" size={20} /><span className="flex-1 min-w-0"><b className="text-sm">{p.titulo}</b><span className="block text-xs text-muted truncate">{p.comercio?.nombre || p.comercio}</span></span><ExternalLink size={14} className="text-muted" /></a></li>)}</ul>{d.nearby.url && <a href={d.nearby.url} target="_blank" rel="noreferrer" className="btn-ghost w-full mt-2">Ver todo en Viajecitos</a>}</Card>}
      <Card title="Cómo llegar y contacto">{h.address && <p className="text-sm mb-3">{[h.address, h.city].filter(Boolean).join(', ')}</p>}<div className="flex flex-wrap gap-2">{map && <a className="btn-ghost" href={map} target="_blank" rel="noreferrer"><MapPin size={14} />Abrir mapa</a>}{h.whatsapp ? <a className="btn-ghost" href={`https://wa.me/${h.whatsapp}?text=${encodeURIComponent(`Hola, soy ${b.guest_name}. Tengo una reserva del ${fmtDay(b.check_in)}.`)}`} target="_blank" rel="noreferrer"><MessageCircle size={14} />WhatsApp</a> : null}{h.phone && <a className="btn-ghost" href={`tel:${h.phone}`}><Phone size={14} />Llamar</a>}</div>
        {h.cancellation_policy && <p className="text-xs text-muted mt-4 whitespace-pre-line">{h.cancellation_policy}</p>}
        {d.can_cancel && <button className="btn-danger w-full mt-4" onClick={() => setAsk({ cancel: true })}><CalendarX size={16} />Cancelar mi reserva</button>}</Card>
      <Modal open={!!ask} onClose={() => setAsk(null)} title={ask?.cancel ? 'Cancelar mi reserva' : `Pedir ${ask?.name}`}>{ask?.cancel ? <><p className="text-sm mb-4">Se libera tu lugar del {fmtDay(b.check_in)} al {fmtDay(b.check_out)} y le avisamos al hotel.{a.paid > 0 && ` Pagaste ${m(a.paid)}: la devolución la coordinás con el hotel.`}</p><button className="btn-danger w-full" disabled={busy} onClick={async () => { await act('cancel', {}, 'Reserva cancelada'); setAsk(null) }}>Sí, cancelar la reserva</button></>
        : ask && <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await act('service', { service: ask.id, quantity: ask.quantity, note: ask.note }, 'Pedido enviado')) setAsk(null) }}>{ask.description && <p className="text-sm text-muted">{ask.description}</p>}<Field label="Cantidad"><input type="number" min="1" max="20" className="input" value={ask.quantity} onChange={(e) => setAsk({ ...ask, quantity: e.target.value })} /></Field><Field label="Detalle (opcional)"><input className="input" maxLength={300} value={ask.note} onChange={(e) => setAsk({ ...ask, note: e.target.value })} placeholder="Horario, lugar…" /></Field>{ask.price && <p className="text-sm">Se suma a tu cuenta: <b>{m(ask.price * ask.quantity)}</b></p>}<button className="btn-primary w-full" disabled={busy}>Enviar pedido</button></form>}</Modal>
    </div>
  )
}

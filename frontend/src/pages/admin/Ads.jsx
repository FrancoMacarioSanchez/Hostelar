import { motion } from 'framer-motion'
import { Check, Eye, Megaphone, MousePointerClick, Pause, Play, Plus, Ticket, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Bars, Kpi, Rank } from '../../components/charts'
import { Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { hotelApi, money } from '../../lib/api'

const iso = (d) => d.toISOString().slice(0, 10)
const shift = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const PERIODS = [['7 días', 7], ['30 días', 30], ['90 días', 90]]
const ORIGIN = { hostelar: 'Directorio de Hostelar', rumbo: 'Rumbo', viajecitos: 'Viajecitos', otro: 'Otros' }
const CHANNEL = { hostelar: 'Hostelar', rumbo: 'Rumbo', viajecitos: 'Viajecitos' }
const STATUS_STYLE = { activa: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400', solicitada: 'bg-amber-500/15 text-amber-600 dark:text-amber-400', pausada: 'bg-line text-muted' }
const fmtDate = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '')

function CampaignCard({ c, onAction }) {
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card p-5 relative overflow-hidden">
      {c.running && <span className="absolute -right-10 -top-10 w-32 h-32 rounded-full bg-brand/10 blur-2xl" aria-hidden />}
      <div className="flex flex-wrap items-start gap-3 justify-between relative">
        <div>
          <p className="text-xs font-semibold text-muted uppercase">Plan {c.plan.name}</p>
          <h2 className="text-lg font-bold mt-0.5">{c.cities.join(' · ')}</h2>
          <p className="text-sm text-muted mt-1">
            {c.status === 'solicitada' ? 'Recibimos tu pedido. Te contactamos desde CoreX para el pago y la activamos.'
              : c.ends_on ? `Del ${fmtDate(c.starts_on)} al ${fmtDate(c.ends_on)}` : ''}
          </p>
          {c.promo_text && <p className="badge mt-2"><Ticket size={12} />{c.promo_text}</p>}
        </div>
        <div className="flex flex-col items-end gap-2">
          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS_STYLE[c.status] || 'bg-line text-muted'}`}>
            {c.running && <span className="inline-block w-1.5 h-1.5 rounded-full bg-current mr-1.5 animate-pulse align-middle" />}{c.status_label}
          </span>
          <div className="flex gap-2">
            {c.status === 'activa' && <button onClick={() => onAction(c, { action: 'pause' })} className="btn-ghost !py-1.5"><Pause size={14} />Pausar</button>}
            {c.status === 'pausada' && <button onClick={() => onAction(c, { action: 'resume' })} className="btn-primary !py-1.5"><Play size={14} />Reanudar</button>}
            {c.status === 'solicitada' && <button onClick={() => onAction(c, null)} className="btn-danger !py-1.5"><X size={14} />Cancelar pedido</button>}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted mt-3 relative">Se muestra en: {c.plan.channels.map((x) => CHANNEL[x]).join(', ')}</p>
    </motion.div>
  )
}

function PlanCard({ p, i, featured, onPick, disabled }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} whileHover={{ y: -4 }}
      className={`card p-5 flex flex-col relative ${featured ? 'border-brand ring-2 ring-brand/30' : ''}`}>
      {featured && <span className="absolute -top-3 left-5 badge !bg-brand !text-white shadow">Más elegido</span>}
      <h3 className="font-bold text-lg">{p.name}</h3>
      <p className="text-sm text-muted mt-1 min-h-[2.5rem]">{p.description}</p>
      <p className="text-3xl font-extrabold mt-3">{money(p.price, p.currency)}<span className="text-xs text-muted font-normal"> /mes</span></p>
      <ul className="mt-4 space-y-2 text-sm flex-1">{p.features.map((f) => <li key={f} className="flex gap-2"><Check size={16} className="text-brand shrink-0 mt-0.5" />{f}</li>)}</ul>
      <button disabled={disabled} onClick={() => onPick(p)} className={`${featured ? 'btn-primary' : 'btn-ghost'} mt-5 w-full`}>Contratar {p.name}</button>
    </motion.div>
  )
}

function RequestModal({ plan, city, onClose, onDone }) {
  const toast = useToast()
  const [cities, setCities] = useState(city ? [city] : ['']), [promo, setPromo] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true)
    try {
      await hotelApi('/api/ads/request/', { method: 'POST', body: { plan: plan.code, cities: cities.filter(Boolean), promo_text: promo } })
      toast('Pedido enviado. Te contactamos para el pago.'); onDone()
    } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={`Contratar plan ${plan.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <span className="label">Ciudades donde querés aparecer</span>
          <div className="space-y-2">{cities.map((c, i) => (
            <div key={i} className="flex gap-2">
              <input className="input" required={i === 0} value={c} placeholder="Ej: Bariloche" aria-label={`Ciudad ${i + 1}`} onChange={(e) => setCities(cities.map((x, j) => (j === i ? e.target.value : x)))} />
              {i > 0 && <button type="button" className="btn-ghost !px-3" aria-label="Quitar ciudad" onClick={() => setCities(cities.filter((_, j) => j !== i))}><X size={14} /></button>}
            </div>))}</div>
          {cities.length < plan.max_cities && <button type="button" className="text-sm text-brand font-semibold mt-2 inline-flex items-center gap-1" onClick={() => setCities([...cities, ''])}><Plus size={14} />Sumar ciudad</button>}
          <p className="text-xs text-muted mt-1">Este plan incluye hasta {plan.max_cities} ciudad{plan.max_cities > 1 ? 'es' : ''}. Se busca sin importar tildes ni mayúsculas.</p>
        </div>
        {plan.channels.includes('rumbo') && (
          <Field label="Promoción para viajeros (opcional)" hint="Se muestra en Rumbo y Viajecitos. Máximo 80 caracteres.">
            <input className="input" maxLength={80} value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="Ej: 10% off reservando con Rumbo" />
          </Field>)}
        <div className="card p-3 text-sm bg-bg">Total: <b>{money(plan.price, plan.currency)} por mes</b>. El pago se coordina con CoreX; la publicidad se activa cuando se acredita.</div>
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Enviando pedido…' : 'Pedir plan'}</button>
      </form>
    </Modal>
  )
}

export default function Ads() {
  const toast = useToast()
  const [info, setInfo] = useState(null), [m, setM] = useState(null), [days, setDays] = useState(30), [pick, setPick] = useState(null)
  const load = () => hotelApi('/api/ads/').then(setInfo).catch((x) => toast(x.message, 'err'))
  useEffect(() => { load() }, [])
  useEffect(() => { setM(null); hotelApi(`/api/ads/metrics/?from=${shift(-(days - 1))}&to=${shift(0)}`).then(setM).catch(() => setM(null)) }, [days])
  const act = async (c, body) => {
    try {
      await hotelApi(`/api/ads/campaigns/${c.id}/`, body ? { method: 'PATCH', body } : { method: 'DELETE' })
      toast(body?.action === 'pause' ? 'Publicidad pausada' : body ? 'Publicidad reanudada' : 'Pedido cancelado'); load()
    } catch (x) { toast(x.message, 'err') }
  }
  if (!info) return <Spinner />
  const current = info.campaigns.filter((c) => ['activa', 'pausada', 'solicitada'].includes(c.status))
  const pending = current.some((c) => c.status === 'solicitada')
  const t = m?.totals
  return (
    <Page title="Publicidad" subtitle="Aparecé primero cuando buscan tu ciudad en Hostelar, Rumbo y Viajecitos" action={
      <div className="flex gap-2">{PERIODS.map(([l, n]) => <button key={l} onClick={() => setDays(n)} aria-pressed={days === n} className={`btn-ghost !py-1.5 ${days === n ? '!border-brand text-brand' : ''}`}>{l}</button>)}</div>}>
      {!!current.length && <div className="grid md:grid-cols-2 gap-4 mb-6">{current.map((c) => <CampaignCard key={c.id} c={c} onAction={act} />)}</div>}

      <section className="mb-8">
        {!m ? <Spinner /> : <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">{[
            ['Te vieron', t.impresion, 'veces apareciste en resultados'], ['Visitas a tu ficha', t.vista, 'personas abrieron tu hotel'],
            ['Clics', t.clic, `${m.ctr_pct}% de quienes te vieron`], ['Reservas', t.reserva, `${m.conversion_pct}% de las visitas`]].map(([l, v, h], i) => <Kpi key={l} label={l} value={v.toLocaleString('es-AR')} hint={h} i={i} />)}</div>
          <div className="grid lg:grid-cols-3 gap-4">
            <div className="card p-5 lg:col-span-2">
              <div className="flex justify-between items-baseline mb-3"><h2 className="font-bold">Personas que vieron tu hotel</h2>
                <span className="text-xs text-muted flex gap-3"><span className="flex items-center gap-1"><Eye size={12} />{m.sponsored.impresion.toLocaleString('es-AR')} con publicidad</span></span></div>
              <Bars data={m.series} pick={(x) => x.impresion + x.vista} fmt={(v) => `${v} personas`} />
            </div>
            <div className="card p-5"><h2 className="font-bold mb-3">De dónde vienen</h2>
              <Rank rows={m.by_origin} name={(r) => ORIGIN[r.origin] || r.origin} val={(r) => r.impresion + r.vista + r.clic} fmt={(v) => v.toLocaleString('es-AR')} /></div>
          </div>
          <div className="grid md:grid-cols-2 gap-4 mt-4">
            <div className="card p-5"><h2 className="font-bold mb-3">Ciudades que buscaron</h2>
              <Rank rows={m.by_city} name={(r) => r.city.replace(/\b\w/g, (x) => x.toUpperCase())} val={(r) => r.impresion + r.vista} fmt={(v) => `${v.toLocaleString('es-AR')} personas`} /></div>
            <div className="card p-5"><h2 className="font-bold mb-3">Embudo</h2>
              <Rank rows={[['Te vieron', t.impresion], ['Abrieron tu ficha', t.vista], ['Hicieron clic', t.clic], ['Reservaron', t.reserva]]} name={(r) => r[0]} val={(r) => r[1]} fmt={(v) => v.toLocaleString('es-AR')} />
              <p className="text-xs text-muted mt-4 flex items-center gap-1"><MousePointerClick size={12} />Las visitas que llegan desde Rumbo o Viajecitos se cuentan una vez por persona y día.</p></div>
          </div></>}
      </section>

      <section>
        <div className="flex items-center gap-2 mb-1"><Megaphone size={18} className="text-brand" /><h2 className="text-xl font-bold">Planes de publicidad</h2></div>
        <p className="text-sm text-muted mb-5">Tu hotel sale primero a quien busca tu ciudad, y Rumbo lo recomienda en los viajes con ese destino.</p>
        <div className="grid md:grid-cols-3 gap-4 pt-2">{info.plans.map((p, i) => <PlanCard key={p.code} p={p} i={i} featured={p.code === 'destacado'} disabled={pending} onPick={setPick} />)}</div>
        {pending && <p className="text-sm text-muted mt-3">Ya tenés un pedido en curso. Cuando se active vas a poder sumar otro plan.</p>}
      </section>
      {pick && <RequestModal plan={pick} city={info.city} onClose={() => setPick(null)} onDone={() => { setPick(null); load() }} />}
    </Page>
  )
}

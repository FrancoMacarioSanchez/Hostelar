import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { GuestSection, SECTIONS } from '../components/GuestFields'
import { Empty, Spinner, ThemeToggle } from '../components/ui'
import { api } from '../lib/api'
import { applyBrand } from '../lib/theme'

export default function CheckinPublic() {
  const { slug, token } = useParams()
  const url = `/api/directory/${slug}/checkin/${token}/`
  const [info, setInfo] = useState(null), [err, setErr] = useState(''), [step, setStep] = useState(0), [done, setDone] = useState(false), [busy, setBusy] = useState(false)
  const [v, setV] = useState({ doc_type: 'dni', marketing_consent: false, companions: [] }), [terms, setTerms] = useState(false)
  useEffect(() => {
    api(url).then((d) => {
      setInfo(d); applyBrand(d.hotel.brand); if (d.status !== 'pending') setDone(true)
      if (d.booking?.guest_name) setV((x) => ({ ...x, first_name: d.booking.guest_name.split(' ')[0], last_name: d.booking.guest_name.split(' ').slice(1).join(' ') }))
    }).catch((e) => setErr(e.message))
  }, [url])
  const set = (k, val) => setV((x) => ({ ...x, [k]: val }))
  const setComp = (i, k, val) => set('companions', v.companions.map((x, j) => (j === i ? { ...x, [k]: val } : x)))
  const steps = [...SECTIONS, 'Acompañantes']
  const submit = async (e) => {
    e.preventDefault()
    if (step < steps.length - 1) return setStep(step + 1)
    setBusy(true); setErr('')
    try { await api(url, { method: 'POST', body: { ...v, accepted_terms: terms } }); setDone(true) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  if (err && !info) return <div className="p-6 max-w-md mx-auto"><Empty text={err} /></div>
  if (!info) return <Spinner />
  const h = info.hotel
  return (
    <div className="min-h-screen max-w-lg mx-auto p-4">
      <div className="flex items-center justify-between mb-4"><div className="flex items-center gap-3">{h.brand.logo_url && <img src={h.brand.logo_url} className="w-10 h-10 rounded-app object-contain" alt="" />}<div><p className="font-extrabold leading-tight">{h.name}</p><p className="text-xs text-muted">Ficha de ingreso</p></div></div><ThemeToggle /></div>
      {done ? (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card p-8 text-center mt-10">
          <CheckCircle2 size={56} className="text-brand mx-auto mb-3" /><h1 className="text-2xl font-bold">¡Listo!</h1><p className="text-muted mt-2">Recibimos tus datos. En recepción los confirman y ya está todo.</p></motion.div>
      ) : (
        <form onSubmit={submit} className="card p-5 space-y-4">
          {info.booking && <p className="text-sm bg-brand/10 text-brand rounded-app px-3 py-2">{info.booking.room} · {info.booking.check_in} → {info.booking.check_out}</p>}
          {h.message && step === 0 && <p className="text-sm text-muted">{h.message}</p>}
          <div className="flex gap-1">{steps.map((s, i) => <div key={s} className="flex-1"><div className={`h-1.5 rounded-full transition-all ${i <= step ? 'bg-brand' : 'bg-line'}`} /><p className={`text-[10px] mt-1 text-center ${i === step ? 'text-brand font-semibold' : 'text-muted'}`}>{s}</p></div>)}</div>
          <AnimatePresence mode="wait"><motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
            {step < 3 ? <GuestSection n={step} v={v} s={set} /> : (
              <div className="space-y-3"><p className="text-sm text-muted">¿Viajás con alguien? Agregalos (opcional).</p>
                {v.companions.map((c, i) => <div key={i} className="grid grid-cols-3 gap-2"><input className="input" placeholder="Nombre" value={c.name} onChange={(e) => setComp(i, 'name', e.target.value)} /><input className="input" placeholder="Documento" value={c.doc_number || ''} onChange={(e) => setComp(i, 'doc_number', e.target.value)} /><input className="input" placeholder="Nacionalidad" value={c.nationality || ''} onChange={(e) => setComp(i, 'nationality', e.target.value)} /></div>)}
                <button type="button" className="btn-ghost w-full" onClick={() => set('companions', [...v.companions, { name: '' }])}>+ Agregar acompañante</button>
                <label className="flex gap-2 text-sm items-start"><input type="checkbox" className="mt-1 accent-[rgb(var(--brand))]" checked={v.marketing_consent} onChange={(e) => set('marketing_consent', e.target.checked)} />Quiero recibir novedades y promos.</label>
                <label className="flex gap-2 text-sm items-start"><input type="checkbox" required className="mt-1 accent-[rgb(var(--brand))]" checked={terms} onChange={(e) => setTerms(e.target.checked)} /><span><ShieldCheck size={14} className="inline text-brand" /> Acepto que {h.name} guarde estos datos para el registro de huéspedes y la gestión de mi estadía.</span></label></div>)}
          </motion.div></AnimatePresence>
          {err && <p className="text-sm text-red-500">{err}</p>}
          <div className="flex gap-2">{step > 0 && <button type="button" className="btn-ghost" onClick={() => setStep(step - 1)}>Atrás</button>}<button className="btn-primary flex-1" disabled={busy}>{step < steps.length - 1 ? 'Siguiente' : busy ? 'Enviando…' : 'Enviar ficha'}</button></div>
        </form>)}
    </div>
  )
}

import { ArrowDownUp, Lock, LockOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Empty, Field, Modal, Page, Spinner, useToast } from '../../components/ui'
import { hotelApi, money } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { fmtTime } from '../../lib/dates'

const Rows = ({ s, m }) => (!s.rows.length ? <p className="text-sm text-muted">Todavía no hay movimientos.</p> : <ul className="divide-y divide-line">{s.rows.map((r, i) => <li key={i} className="py-2 flex justify-between gap-3 text-sm"><span>{r.concept}<span className="block text-xs text-muted">{fmtTime(r.at)} · {r.detail}{r.by && r.by !== r.detail && ` · ${r.by}`}</span></span><b className={r.amount < 0 ? 'text-red-500' : ''}>{m(r.amount)}</b></li>)}</ul>)

export default function Cash() {
  const { hotel } = useAuth(), toast = useToast(), m = (v) => money(v, hotel.currency)
  const [d, setD] = useState(null), [form, setForm] = useState(null), [busy, setBusy] = useState(false), [see, setSee] = useState(null)
  useEffect(() => { hotelApi('/api/cash/').then(setD).catch((e) => toast(e.message, 'err')) }, [])
  if (!d) return <Spinner />
  const s = d.open
  const send = async (e) => {
    e.preventDefault(); setBusy(true)
    const body = { ...form, amount: form.action === 'move' && form.out ? -form.amount : form.amount }
    try { setD(await hotelApi('/api/cash/', { method: 'POST', body })); toast({ open: 'Caja abierta', move: 'Movimiento guardado', close: 'Caja cerrada' }[form.action]); setForm(null) } catch (x) { toast(x.message, 'err') } finally { setBusy(false) }
  }
  const gap = form?.action === 'close' && form.amount !== '' ? form.amount - s.expected : 0
  return (
    <Page title="Caja" subtitle="Lo que se cobró en el turno, por medio de pago" action={s ? <div className="flex gap-2"><button className="btn-ghost" onClick={() => setForm({ action: 'move', amount: '', concept: '', out: true })}><ArrowDownUp size={16} />Entró o salió efectivo</button><button className="btn-primary" onClick={() => setForm({ action: 'close', amount: '', notes: '' })}><Lock size={16} />Cerrar caja</button></div> : <button className="btn-primary" onClick={() => setForm({ action: 'open', amount: '' })}><LockOpen size={16} />Abrir caja</button>}>
      {!s ? <Empty text="La caja está cerrada. Abrila para cobrar en efectivo." /> : <div className="grid lg:grid-cols-3 gap-4">
        <div className="space-y-4"><div className="card p-5"><p className="text-sm text-muted">Tendría que haber en efectivo</p><p className="text-3xl font-extrabold mt-1">{m(s.expected)}</p><p className="text-xs text-muted mt-2">Abrió {s.opened_by}, {fmtTime(s.opened_at)}, con {m(s.opening)}</p></div>
          <div className="card p-5"><h2 className="font-bold mb-2">Cobrado en el turno</h2>{!s.by_method.length ? <p className="text-sm text-muted">Sin cobros todavía.</p> : <ul className="space-y-1.5">{s.by_method.map((x) => <li key={x.method} className="flex justify-between text-sm"><span>{x.label}</span><b>{m(x.amount)}</b></li>)}</ul>}</div></div>
        <div className="card p-5 lg:col-span-2"><h2 className="font-bold mb-2">Movimientos</h2><Rows s={s} m={m} /></div></div>}
      {!!d.closed.length && <><h2 className="font-bold mt-8 mb-3">Cajas cerradas</h2><div className="card divide-y divide-line">{d.closed.map((c) => { const g = c.counted - c.expected; return (
        <button key={c.id} onClick={() => hotelApi(`/api/cash/${c.id}/`).then(setSee)} className="w-full text-left p-3 sm:p-4 flex flex-wrap justify-between gap-2 items-center hover:bg-brand/5 transition"><div><p className="font-semibold">{fmtTime(c.opened_at)} a {fmtTime(c.closed_at)}</p><p className="text-xs text-muted">Cerró {c.closed_by}{c.notes && ` · ${c.notes}`}</p></div>
          <div className="text-right"><p className="font-bold text-sm">{m(c.counted)}</p><p className={`text-xs ${g ? 'text-red-500 font-semibold' : 'text-muted'}`}>{g ? `${g > 0 ? 'Sobraron' : 'Faltaron'} ${m(Math.abs(g))}` : 'Cerró justo'}</p></div></button>) })}</div></>}
      <Modal open={!!see} onClose={() => setSee(null)} title="Caja cerrada">{see && <><div className="flex flex-wrap gap-2 mb-3">{see.by_method.map((x) => <span key={x.method} className="badge">{x.label}: {m(x.amount)}</span>)}</div><Rows s={see} m={m} /></>}</Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title={{ open: 'Abrir caja', move: 'Entró o salió efectivo', close: 'Cerrar caja' }[form?.action]}>{form && <form onSubmit={send} className="space-y-3">
        {form.action === 'move' && <div className="flex gap-2">{[[true, 'Salió'], [false, 'Entró']].map(([v, l]) => <button type="button" key={l} aria-pressed={form.out === v} onClick={() => setForm({ ...form, out: v })} className={`flex-1 ${form.out === v ? 'btn-primary' : 'btn-ghost'}`}>{l}</button>)}</div>}
        <Field label={{ open: 'Efectivo con el que arranca', move: 'Monto', close: 'Efectivo que contaste' }[form.action]}><input type="number" min="0" step="0.01" required autoFocus className="input" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        {form.action === 'move' && <Field label="Motivo"><input className="input" required value={form.concept} onChange={(e) => setForm({ ...form, concept: e.target.value })} placeholder="Ej: compra de lavandina" /></Field>}
        {form.action === 'close' && <><p className={`text-sm rounded-app p-3 ${gap ? 'bg-red-500/10 text-red-500 font-semibold' : 'bg-bg'}`}>Tendría que haber {m(s.expected)}.{form.amount !== '' && (gap ? ` ${gap > 0 ? 'Sobran' : 'Faltan'} ${m(Math.abs(gap))}.` : ' Está justo.')}</p><Field label="Nota (opcional)"><input className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field></>}
        <button className="btn-primary w-full" disabled={busy}>{{ open: 'Abrir caja', move: 'Guardar movimiento', close: 'Cerrar caja' }[form.action]}</button></form>}</Modal>
    </Page>
  )
}

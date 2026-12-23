import { useEffect, useState } from 'react'
import { Field, Page, Spinner, useToast } from '../../components/ui'
import { hotelApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'

export default function Collect() {
  const { reload } = useAuth(), toast = useToast()
  const [d, setD] = useState(null), [mp, setMp] = useState({ token: '', secret: '' }), [code, setCode] = useState(''), [busy, setBusy] = useState(false), [ask, setAsk] = useState('')
  const apply = (r) => { setD(r); setAsk('') }
  useEffect(() => { hotelApi('/api/collect/').then(setD).catch((e) => toast(e.message, 'err')) }, [])
  if (!d) return <Spinner />
  const call = async (path, method, body, ok) => { setBusy(true); try { apply(await hotelApi(`/api/collect/${path}/`, { method, body })); toast(ok); reload(); return true } catch (e) { toast(e.message, 'err') } finally { setBusy(false) } }
  const saveDeposit = async (e) => { e.preventDefault(); try { await hotelApi('/api/settings/', { method: 'PATCH', body: { deposit_mode: d.deposit_mode, deposit_pct: +d.deposit_pct, hold_minutes: +d.hold_minutes } }); toast('Seña guardada'); reload() } catch (x) { toast(x.message, 'err') } }
  const f = d.facturar
  return (
    <Page title="Cobros" subtitle="La plata va directo a tu cuenta: Hostelar no la toca">
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <section className="card p-5 space-y-4"><div className="flex justify-between items-center"><h2 className="font-bold">Seña con Mercado Pago</h2>{d.mp.connected && <span className="badge">Conectado</span>}</div>
          {d.currency !== 'ARS' && <p className="text-sm text-amber-600 dark:text-amber-400">Mercado Pago cobra en pesos y tu hotel está en {d.currency}: el cobro online queda apagado.</p>}
          {!d.mp.connected ? <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await call('mercadopago', 'POST', mp, 'Mercado Pago conectado')) setMp({ token: '', secret: '' }) }}>
            <p className="text-sm text-muted">El huésped paga al reservar y la reserva se confirma sola. Entrá a <a className="text-brand font-semibold" target="_blank" rel="noreferrer" href="https://www.mercadopago.com.ar/developers/panel/app">tus aplicaciones de Mercado Pago</a>, creá una y copiá el Access Token de producción.</p>
            <Field label="Access Token"><input type="password" autoComplete="off" required className="input" value={mp.token} onChange={(e) => setMp({ ...mp, token: e.target.value })} placeholder="APP_USR-…" /></Field>
            <Field label="Clave secreta de Webhooks (opcional)" hint="Suma un control más a cada aviso de pago"><input type="password" autoComplete="off" className="input" value={mp.secret} onChange={(e) => setMp({ ...mp, secret: e.target.value })} /></Field>
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Verificando…' : 'Conectar Mercado Pago'}</button></form>
          : <><p className="text-sm">Cuenta: <b>{d.mp.account}</b></p>
            <form onSubmit={saveDeposit} className="space-y-3 border-t border-line pt-4">
              <Field label="Qué se paga al reservar"><select className="input" value={d.deposit_mode} onChange={(e) => setD({ ...d, deposit_mode: e.target.value })}><option value="none">Nada: el hotel confirma a mano</option><option value="percent">Una seña</option><option value="full">El total de la estadía</option></select></Field>
              {d.deposit_mode !== 'none' && <div className="grid grid-cols-2 gap-3">{d.deposit_mode === 'percent' && <Field label="Seña %"><input type="number" min="1" max="100" required className="input" value={d.deposit_pct} onChange={(e) => setD({ ...d, deposit_pct: e.target.value })} /></Field>}<Field label="Minutos para pagar" hint="Después se libera el lugar"><input type="number" min="10" max="1440" required className="input" value={d.hold_minutes} onChange={(e) => setD({ ...d, hold_minutes: e.target.value })} /></Field></div>}
              <button className="btn-primary w-full">Guardar seña</button></form>
            {ask === 'mp' ? <button className="btn-danger w-full" disabled={busy} onClick={() => call('mercadopago', 'DELETE', undefined, 'Mercado Pago desconectado')}>Sí, desconectar y dejar de cobrar online</button> : <button className="btn-ghost w-full" onClick={() => setAsk('mp')}>Desconectar</button>}</>}
        </section>
        <section className="card p-5 space-y-4"><div className="flex justify-between items-center"><h2 className="font-bold">Facturas con FacturAR</h2>{f && <span className="badge">{f.ready ? 'Lista para facturar' : 'Falta completar'}</span>}</div>
          {!f ? <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); if (await call('facturar', 'POST', { code }, 'Empresa vinculada')) setCode('') }}>
            <p className="text-sm text-muted">Facturá la estadía y los consumos desde la cuenta de cada reserva. En FacturAR entrá a Integraciones, tocá «Generar código de vinculación» y pegalo acá.</p>
            <Field label="Código"><input className="input uppercase tracking-widest" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="ABCD-EFGH" /></Field><button className="btn-primary w-full" disabled={busy}>{busy ? 'Vinculando…' : 'Vincular empresa'}</button></form>
          : <><p className="text-sm"><b>{f.company}</b><span className="block text-muted">CUIT {f.cuit}</span></p>
            {!!f.missing.length && <div className="text-sm bg-amber-500/10 rounded-app p-3"><b>Falta completar en FacturAR:</b><ul className="list-disc pl-5 mt-1">{f.missing.map((x) => <li key={x}>{x}</li>)}</ul></div>}{f.error && <p className="text-sm text-red-500">{f.error}</p>}
            <div className="grid grid-cols-2 gap-3"><Field label="Punto de venta"><select className="input" value={f.point || ''} onChange={(e) => call('facturar', 'PATCH', { point: +e.target.value }, 'Punto de venta guardado')}>{!f.points.length && <option value="">Ninguno habilitado</option>}{f.points.map((p) => <option key={p.numero} value={p.numero}>{p.numero} {p.descripcion}</option>)}</select></Field>
              <Field label="IVA de la estadía"><select className="input" value={f.vat} onChange={(e) => call('facturar', 'PATCH', { vat: e.target.value }, 'IVA guardado')}>{[['21', '21 %'], ['10.5', '10,5 %'], ['27', '27 %'], ['0', '0 %']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field></div>
            <div className="flex gap-2"><button className="btn-ghost flex-1" disabled={busy} onClick={() => call('facturar', 'PATCH', { refresh: true }, 'Actualizado')}>Actualizar datos</button>{ask === 'f' ? <button className="btn-danger flex-1" disabled={busy} onClick={() => call('facturar', 'DELETE', undefined, 'Empresa desvinculada')}>Sí, desvincular</button> : <button className="btn-ghost flex-1" onClick={() => setAsk('f')}>Desvincular</button>}</div></>}
        </section></div>
    </Page>
  )
}

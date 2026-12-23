import { useEffect, useState } from 'react'
import { GalleryUpload, ImageUpload } from '../../components/ImageUpload'
import { Field, Page, Toggle, useToast } from '../../components/ui'
import { hotelApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { applyBrand } from '../../lib/theme'

const FONTS = [['inter', 'Inter'], ['poppins', 'Poppins'], ['playfair', 'Playfair Display'], ['space', 'Space Grotesk'], ['nunito', 'Nunito']]
const RADII = [['sharp', 'Recto'], ['soft', 'Suave'], ['round', 'Redondeado'], ['pill', 'Píldora']]
const MODULES = [['rooms', 'Habitaciones y camas'], ['services', 'Servicios'], ['memberships', 'Membresías'], ['bookings', 'Reservas'], ['api', 'API pública']]
const PRESETS = [['#6366f1', '#f59e0b'], ['#10b981', '#f43f5e'], ['#0ea5e9', '#f97316'], ['#ec4899', '#8b5cf6'], ['#b45309', '#14532d']]

export default function Branding() {
  const { hotel, setHotel } = useAuth(), toast = useToast()
  const [f, setF] = useState({ ...hotel, ...hotel.brand })
  const brand = (k, v) => { const n = { ...f, [k]: v }; setF(n); applyBrand(n) }
  const preset = (a, b) => { const n = { ...f, primary_color: a, accent_color: b }; setF(n); applyBrand(n) }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  useEffect(() => () => applyBrand(hotel.brand), [hotel])
  const save = async (e) => {
    e.preventDefault()
    try {
      const body = Object.fromEntries(Object.keys({ ...f }).filter((k) => !['brand', 'slug', 'deposit', 'deposit_mode', 'deposit_pct', 'hold_minutes', 'stay_discounts', 'rating', 'reviews_count', 'mp_account'].includes(k)).map((k) => [k, f[k]]))
      const h = await hotelApi('/api/settings/', { method: 'PATCH', body }); setHotel(h); toast('Cambios guardados')
    } catch (x) { toast(x.message, 'err') }
  }
  return (
    <Page title="Mi marca y configuración" subtitle="Los cambios de color se ven en vivo">
      <form onSubmit={save} className="grid lg:grid-cols-2 gap-6">
        <div className="card p-5 space-y-4">
          <h2 className="font-bold">Identidad visual</h2>
          <div className="flex gap-2">{PRESETS.map(([a, b]) => <button type="button" key={a} onClick={() => preset(a, b)} className="w-9 h-9 rounded-full" style={{ background: `linear-gradient(135deg,${a} 50%,${b} 50%)` }} aria-label={`Paleta ${a}`} />)}</div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Color principal"><input type="color" className="h-11 w-full rounded-app bg-transparent" value={f.primary_color} onChange={(e) => brand('primary_color', e.target.value)} /></Field>
            <Field label="Color de acento"><input type="color" className="h-11 w-full rounded-app bg-transparent" value={f.accent_color} onChange={(e) => brand('accent_color', e.target.value)} /></Field>
            <Field label="Tipografía"><select className="input" value={f.font} onChange={(e) => brand('font', e.target.value)}>{FONTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Bordes"><select className="input" value={f.radius} onChange={(e) => brand('radius', e.target.value)}>{RADII.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Tema por defecto"><select className="input" value={f.default_theme} onChange={set('default_theme')}><option value="system">Del dispositivo</option><option value="light">Claro</option><option value="dark">Oscuro</option></select></Field>
            <Field label="Logo"><ImageUpload value={f.logo_url} onChange={(u) => setF({ ...f, logo_url: u })} label="Subir logo" aspect="aspect-square" /></Field></div>
          <Field label="Imagen de portada"><ImageUpload value={f.cover_url} onChange={(u) => setF({ ...f, cover_url: u })} label="Subir portada (recomendado 1600×600)" aspect="aspect-[8/3]" /></Field>
          <Field label="Galería de fotos del establecimiento"><GalleryUpload value={f.gallery || []} onChange={(g) => setF({ ...f, gallery: g })} /></Field>
          <div className="pt-2"><h3 className="label">Módulos activos</h3><div className="space-y-2">{MODULES.map(([k, l]) => <Toggle key={k} label={l} checked={f.modules[k] !== false} onChange={(v) => setF({ ...f, modules: { ...f.modules, [k]: v } })} />)}</div></div>
        </div>
        <div className="card p-5 space-y-3">
          <h2 className="font-bold">Datos del establecimiento</h2>
          <Field label="Nombre"><input className="input" required value={f.name} onChange={set('name')} /></Field>
          <Field label="Eslogan"><input className="input" value={f.tagline} onChange={set('tagline')} /></Field>
          <Field label="Descripción"><textarea rows={3} className="input" value={f.description} onChange={set('description')} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ciudad"><input className="input" value={f.city} onChange={set('city')} /></Field><Field label="País"><input className="input" value={f.country} onChange={set('country')} /></Field>
            <Field label="Dirección"><input className="input" value={f.address} onChange={set('address')} /></Field><Field label="Teléfono"><input className="input" value={f.phone} onChange={set('phone')} /></Field>
            <Field label="Email de contacto"><input type="email" className="input" value={f.contact_email} onChange={set('contact_email')} /></Field><Field label="Latitud" hint="Opcional: para aparecer en búsquedas cercanas"><input className="input" inputMode="decimal" value={f.lat ?? ''} onChange={set('lat')} placeholder="-41.1335" /></Field><Field label="Longitud"><input className="input" inputMode="decimal" value={f.lon ?? ''} onChange={set('lon')} placeholder="-71.3103" /></Field>
            <Field label="Moneda"><select className="input" value={f.currency} onChange={set('currency')}><option>ARS</option><option>USD</option><option>EUR</option><option>BRL</option><option>CLP</option><option>UYU</option></select></Field></div>
          <Field label="Mensaje de bienvenida en la ficha QR"><input className="input" value={f.checkin_message || ''} onChange={set('checkin_message')} placeholder="Ej: ¡Bienvenido! Completá tus datos para agilizar el check-in." /></Field>
          <h2 className="font-bold pt-4 border-t border-line">Para el huésped</h2>
          <p className="text-xs text-muted">Se ve en el link de cada reserva. El wifi y las indicaciones, recién cuando está confirmada.</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Entrada desde"><input type="time" required className="input" value={f.checkin_time} onChange={set('checkin_time')} /></Field><Field label="Salida hasta"><input type="time" required className="input" value={f.checkout_time} onChange={set('checkout_time')} /></Field>
            <Field label="Red de wifi"><input className="input" value={f.wifi_name} onChange={set('wifi_name')} /></Field><Field label="Contraseña del wifi"><input className="input" value={f.wifi_password} onChange={set('wifi_password')} /></Field></div>
          <Field label="Cómo llegar e indicaciones"><textarea rows={3} className="input" value={f.guest_notes} onChange={set('guest_notes')} placeholder="Ej: el portón es el verde. Si llegás después de las 23, tocá el timbre 2." /></Field>
          <Field label="Reglas de la casa"><textarea rows={3} className="input" value={f.house_rules} onChange={set('house_rules')} /></Field>
          <Field label="Política de cancelación"><textarea rows={2} className="input" value={f.cancellation_policy} onChange={set('cancellation_policy')} placeholder="Ej: cancelando hasta 3 días antes te devolvemos la seña." /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Puede cancelar solo hasta" hint="Días antes de llegar"><input type="number" min="0" max="60" required className="input" value={f.cancel_days} onChange={set('cancel_days')} /></Field>
            <Field label="Mail antes de llegar" hint="Días antes. 0: no se manda"><input type="number" min="0" max="15" required className="input" value={f.msg_before_days} onChange={set('msg_before_days')} /></Field></div>
          <Field label="Email para tus avisos" hint="Vacío: el email de contacto"><input type="email" className="input" value={f.notify_email} onChange={set('notify_email')} /></Field>
          <Toggle checked={f.msg_after} onChange={(v) => setF({ ...f, msg_after: v })} label="Pedir una reseña por mail después del check-out" />
          <Toggle checked={f.is_published} onChange={(v) => setF({ ...f, is_published: v })} label="Publicado en el directorio" />
          <button className="btn-primary w-full">Guardar cambios</button>
        </div>
      </form>
    </Page>
  )
}

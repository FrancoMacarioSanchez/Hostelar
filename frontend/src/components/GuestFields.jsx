import { Field } from './ui'

const T = ({ label, k, v, s, type = 'text', req, span }) => (
  <div className={span ? 'col-span-2' : ''}><Field label={label}><input type={type} required={req} className="input" value={v[k] ?? ''} onChange={(e) => s(k, e.target.value)} /></Field></div>
)
const Sel = ({ label, k, v, s, opts }) => <Field label={label}><select className="input" value={v[k] ?? ''} onChange={(e) => s(k, e.target.value)}>{opts.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></Field>

export const SECTIONS = ['Identidad', 'Contacto', 'Estadía y seguridad']

/** Campos de huésped por sección (0, 1, 2). Se usa en el panel y en la ficha pública por QR. */
export function GuestSection({ n, v, s }) {
  if (n === 0) return (
    <div className="grid grid-cols-2 gap-3">
      <T label="Nombre" k="first_name" v={v} s={s} req /><T label="Apellido" k="last_name" v={v} s={s} req />
      <Sel label="Documento" k="doc_type" v={v} s={s} opts={[['dni', 'DNI'], ['passport', 'Pasaporte'], ['other', 'Otro']]} /><T label="N° de documento" k="doc_number" v={v} s={s} req />
      <T label="Nacionalidad" k="nationality" v={v} s={s} /><T label="Fecha de nacimiento" k="birth_date" v={v} s={s} type="date" />
      <Sel label="Género" k="gender" v={v} s={s} opts={[['', '—'], ['f', 'Femenino'], ['m', 'Masculino'], ['x', 'No binario / otro']]} /><T label="Ocupación" k="occupation" v={v} s={s} />
    </div>)
  if (n === 1) return (
    <div className="grid grid-cols-2 gap-3">
      <T label="Email" k="email" v={v} s={s} type="email" /><T label="Teléfono / WhatsApp" k="phone" v={v} s={s} type="tel" />
      <T label="Domicilio" k="address" v={v} s={s} span /><T label="Ciudad" k="city" v={v} s={s} /><T label="País de residencia" k="country" v={v} s={s} />
      <T label="Idioma" k="language" v={v} s={s} /><Sel label="Motivo del viaje" k="trip_purpose" v={v} s={s} opts={[['', '—'], ['tourism', 'Turismo'], ['business', 'Trabajo'], ['study', 'Estudio'], ['other', 'Otro']]} />
    </div>)
  return (
    <div className="grid grid-cols-2 gap-3">
      <T label="Contacto de emergencia" k="emergency_name" v={v} s={s} /><T label="Tel. de emergencia" k="emergency_phone" v={v} s={s} type="tel" />
      <T label="Patente del vehículo" k="vehicle_plate" v={v} s={s} /><T label="¿Cómo nos conociste?" k="how_found_us" v={v} s={s} />
      <T label="Alergias / dieta" k="dietary" v={v} s={s} span />
    </div>)
}

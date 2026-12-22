import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import base from '../ios/ios.css?inline'
import propio from '../ios/hostelar.css?inline'
import iconos from '../ios/iconos.svg?raw'
import { Celular, Ic } from '../ios/Celular'
import { useTheme } from '../lib/theme'

// ios.css es la misma hoja que usan las demás landings de CoreX, donde el modo oscuro va por data-theme; acá va por la clase .dark.
// Se monta solo con esta página, así no toca los estilos de la app.
const ESTILO = (base + propio).replaceAll('[data-theme="dark"]', '.dark').replaceAll('[data-theme=dark]', '.dark')

const Logo = ({ t }) => <span className="app pleno" style={{ '--t': `${t}px` }}><img src="/icon.svg" alt="" width={t} height={t} /></span>
const Loza = ({ n, c }) => <span className="loza" style={{ '--c': c }}><Ic n={n} /></span>

const Paisaje = () => (
  <div className="foto" aria-hidden="true"><svg viewBox="0 0 290 128" preserveAspectRatio="xMidYMax slice">
    <circle cx="196" cy="66" r="24" fill="#ffd98a" /><path d="M0 104 50 54l42 38 52-60 54 62 40-34 52 48v20H0z" fill="#312e81" opacity=".8" /><path d="M0 116c60-26 130 12 190-8s70-6 100-2v26H0z" fill="#0f0d24" />
    <path d="M58 88h34v24H58z" fill="#1b1838" /><path d="m54 90 21-15 21 15z" fill="#0b0a1c" /><path d="M65 96h7v7h-7zM79 96h7v7h-7z" fill="#f5a524" />
  </svg></div>
)

const CAMAS = [['C1 abajo', 1], ['C1 arriba', 0], ['C2 abajo', 1], ['C2 arriba', 1], ['C3 abajo', 0], ['C3 arriba', 1]]
const OCUPACION = [['Suite', 'si si si no no'], ['Doble', 'no si si si si'], ['Dorm 6', 'si si pend si no'], ['Dorm 8', 'no pend pend si si']]

function Demo() {
  const [ver, setVer] = useState('reserva'), [camas, setCamas] = useState(['C1 abajo']), [listo, setListo] = useState(false)
  const elegir = (c) => { setListo(false); setCamas((v) => v.includes(c) ? v.filter((x) => x !== c) : [...v, c]) }
  const clase = (k) => `pant${ver === k ? ' on' : ''}`
  return (
    <Celular etiqueta="Pantallas de Hostelar" activa={ver} alCambiar={setVer} pestanas={[['reserva', 'bed', 'Reservar'], ['tablero', 'chart-bar', 'Tablero'], ['servicios', 'coffee', 'Servicios']]}>
      <div className={clase('reserva')}>
        <h3>Casa Sur</h3>
        <Paisaje />
        <div className="ren num"><div><span><b>Dorm Mixto 6</b><small>10 al 12 de enero, 2 noches</small></span></div></div>
        <h4>Elegí tu cama</h4>
        <div className="camas">{CAMAS.map(([c, libre]) => <button key={c} type="button" disabled={!libre} aria-pressed={camas.includes(c)} onClick={() => elegir(c)}><Ic n="bed" />{c}</button>)}</div>
        <button type="button" className="btn lleno todo num" disabled={!camas.length} aria-live="polite" onClick={() => setListo(true)}>
          {listo ? 'Reserva confirmada' : camas.length ? `Reservar por $ ${(camas.length * 36000).toLocaleString('es-AR')}` : 'Elegí una cama'}</button>
      </div>
      <div className={clase('tablero')}>
        <h3>Hoy</h3>
        <div className="lam"><small>Ocupación</small><p className="gran num">82%</p><div className="pista" style={{ marginTop: 10 }}><i style={{ '--v': '82%' }} /></div></div>
        <ul className="ren num"><li><Loza n="sign-in" c="var(--verde)" />Llegadas<b className="der">6</b></li><li><Loza n="sign-out" c="var(--naranja)" />Salidas<b className="der">4</b></li><li><Loza n="coins" c="var(--azul)" />Ingresos<b className="der">$ 412.000</b></li></ul>
        <div className="lam ocup"><span />{['V', 'S', 'D', 'L', 'M'].map((d) => <span key={d}>{d}</span>)}
          {OCUPACION.flatMap(([n, dias]) => [<b key={n}>{n}</b>, ...dias.split(' ').map((x, i) => <i key={n + i} className={x} />)])}</div>
      </div>
      <div className={clase('servicios')}>
        <h3>Servicios</h3>
        <div className="ren">
          <label><Loza n="coffee" c="var(--naranja)" /><span><b>Desayuno</b><small>De 8 a 10:30</small></span><input type="checkbox" role="switch" className="interruptor" defaultChecked /></label>
          <label><Loza n="lock" c="#48484a" /><span><b>Lockers</b><small>Quedan 9</small></span><input type="checkbox" role="switch" className="interruptor" defaultChecked /></label>
          <label><Loza n="mountains" c="var(--verde)" /><span><b>Tour al cerro</b><small>Sábado, 12 lugares</small></span><input type="checkbox" role="switch" className="interruptor" /></label>
        </div>
        <h4>Membresías</h4>
        <div className="lam" style={{ background: 'linear-gradient(150deg,#4f46e5,#231c66)', color: '#fff', padding: 18 }}><Ic n="crown" /><p style={{ fontSize: 21, fontWeight: 700, marginTop: 20 }}>Viajero frecuente</p><p>15% menos en cada reserva</p></div>
      </div>
    </Celular>
  )
}

const PUNTOS_API = [
  ['key', 'var(--naranja)', 'Claves de API por canal, revocables en un clic'],
  ['bed', 'var(--azul)', 'Habitaciones libres y camas libres por rango de fechas'],
  ['crown', 'var(--indigo)', 'Beneficios, servicios y membresías de cada hotel'],
  ['storefront', 'var(--verde)', 'Directorio público para listar todos los establecimientos'],
]

const PALETAS = [['#6366f1', '#f59e0b', 'Índigo'], ['#10b981', '#f43f5e', 'Selva'], ['#0ea5e9', '#f97316', 'Mar'], ['#ec4899', '#8b5cf6', 'Neón'], ['#b45309', '#14532d', 'Tierra']]
const BORDES = [['Rectos', 4], ['Suaves', 12], ['Redondos', 20], ['Píldora', 30]]

function tonos([a, b]) {
  const osc = (c, k) => `color-mix(in srgb, ${c} ${k}%, #000)`
  return { '--tint': osc(a, 76), '--tint-tx': `color-mix(in srgb, ${a} 68%, var(--tx))`, '--w1': osc(a, 28), '--w2': osc(a, 70), '--w3': a, '--w4': b, '--m1': a, '--m2': b }
}

function Pestanas() {
  const [ve, setVe] = useState('inicio')
  const items = [['inicio', 'house', 'Inicio'], ['funciones', 'squares-four', 'Funciones'], ['api', 'code', 'API'], ['marca', 'palette', 'Tu marca']]
  useEffect(() => {
    const mirar = () => { const v = items.filter(([k]) => document.getElementById(k)?.getBoundingClientRect().top < innerHeight * .45).pop(); setVe(v ? v[0] : 'inicio') }
    addEventListener('scroll', mirar, { passive: true }); mirar()
    return () => removeEventListener('scroll', mirar)
  }, [])
  return <nav className="pestanas vidrio" aria-label="Secciones">{items.map(([k, i, t]) => <a key={k} href={`#${k}`} className={ve === k ? 'on' : ''} aria-current={ve === k || undefined}><Ic n={i} />{t}</a>)}</nav>
}

export default function Landing() {
  const { toggle } = useTheme()
  const pagina = useRef(null)
  const [paleta, setPaleta] = useState(null), [borde, setBorde] = useState(2)
  const estilo = useMemo(() => paleta === null ? { '--m1': PALETAS[0][0], '--m2': PALETAS[0][1] } : tonos(PALETAS[paleta]), [paleta])

  // Las secciones aparecen al llegar a ellas
  useEffect(() => {
    const ver = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); ver.unobserve(e.target) } }), { threshold: .15 })
    pagina.current.querySelectorAll('[data-rv]').forEach((n) => ver.observe(n))
    return () => ver.disconnect()
  }, [])

  return (
    <div className="js" ref={pagina} style={estilo}>
      <style>{ESTILO}</style>
      <div hidden dangerouslySetInnerHTML={{ __html: iconos }} />
      <a className="saltar" href="#contenido">Ir al contenido</a>
      <header className="barra"><div className="vidrio">
        <Link className="marca" to="/"><Logo t={36} />Hostelar</Link>
        <nav aria-label="Principal"><a href="#funciones">Funciones</a><a href="#api">API</a><a href="#marca">Tu marca</a><Link to="/hoteles">Hoteles</Link></nav>
        <button type="button" className="redondo" onClick={toggle} aria-label="Cambiar tema"><span className="t-luna"><Ic n="moon" /></span><span className="t-sol"><Ic n="sun" /></span></button>
        <Link className="redondo ingresar" to="/login" aria-label="Ingresar"><Ic n="user-circle" /></Link>
        <Link className="btn lleno chico" to="/registro">Probar gratis</Link>
      </div></header>

      <main id="contenido">
        <section className="portada" id="inicio"><div className="ancho">
          <div>
            <h1>Tu alojamiento, disponible en todos lados.</h1>
            <p className="bajada">Gestioná habitaciones, camas, servicios y membresías. Publicá la disponibilidad en tiempo real con una API y llevá tu marca a cada pantalla.</p>
            <div className="acciones"><Link className="btn lleno" to="/registro">Crear mi hotel</Link><Link className="btn" to="/hoteles">Ver hoteles</Link></div>
            <ul className="datos">{['Hoteles y hostels', 'Sin planillas', 'Nada para instalar'].map((t) => <li key={t}><Ic n="check-circle" />{t}</li>)}</ul>
          </div>
          <div className="escena"><div className="fondo" aria-hidden="true" /><Demo /><p className="ejemplo">Elegí una cama o cambiá de pestaña. Los datos son de ejemplo.</p></div>
        </div></section>

        <section className="sec" id="funciones"><div className="ancho">
          <div className="cab"><h2>Todo lo que tu hotel necesita.</h2><p>Un solo sistema, de la habitación a la API.</p></div>
          <div className="widgets">
            <article className="wid m" data-rv><div className="arriba"><ul className="ren num" style={{ background: 'var(--card-2)' }}><li><Ic n="bed" />Dorm Mixto 6<b className="der ok">4 camas libres</b></li><li><Ic n="bed" />Suite Vista<b className="der">Ocupada</b></li></ul></div><h3>Habitaciones y camas</h3><p>Privadas por noche o compartidas por cama (cuchetas, queen, king). Precios por cama y estado en vivo.</p></article>
            <article className="wid" data-rv><Loza n="coffee" c="var(--naranja)" /><h3>Beneficios y servicios</h3><p>Qué incluye cada tarifa: desayuno, lockers, tours. Marcá disponibilidad diaria, horarios y cupos.</p></article>
            <article className="wid" data-rv><Loza n="crown" c="var(--indigo)" /><h3>Membresías</h3><p>Planes mensuales o anuales con descuento automático en reservas y beneficios exclusivos.</p></article>
            <article className="wid" data-rv><Loza n="code" c="#48484a" /><h3>API de disponibilidad</h3><p>Claves por canal, endpoints públicos y directorio para publicar tu hotel donde quieras.</p></article>
            <article className="wid" data-rv><Loza n="palette" c="var(--rosa)" /><h3>Tu marca, tu sistema</h3><p>Colores, tipografía, bordes, logo, tema por defecto y módulos a medida. Cada hotel es único.</p></article>
            <article className="wid m" data-rv><div className="arriba barras" style={{ height: 112 }}>{[52, 60, 48, 71, 66, 88, 100].map((v, i) => <i key={i} className={i === 6 ? 'on' : ''} style={{ '--v': `${v}%` }} />)}</div><h3>Reservas y ocupación</h3><p>Tablero con ocupación, llegadas, salidas e ingresos. Anti-superposición de reservas.</p></article>
            <article className="wid m" data-rv><div className="arriba"><div className="noti" style={{ background: 'var(--card-2)' }}><Logo t={38} /><span><b>Reserva nueva</b>Dorm Mixto 6, dos camas, 10 al 12 de enero</span><time>ahora</time></div></div><h3>Se instala como una app</h3><p>Funciona en el celular como una app, con modo claro y oscuro. Sin pasar por tiendas.</p></article>
            <article className="wid m tinta" data-rv><div className="arriba"><span className="pild" style={{ background: 'rgba(255,255,255,.22)' }}><Ic n="lock" />Datos aislados</span></div><h3>Multi-hotel real</h3><p>Cada hotel tiene su propio esquema de base de datos: datos aislados y seguros.</p></article>
          </div>
        </div></section>

        <section className="sec" id="api"><div className="ancho duo">
          <div className="texto"><h2>Consultá la disponibilidad en tiempo real.</h2><p style={{ marginBottom: 26 }}>Para publicistas y OTAs.</p>
            <ul className="lista">{PUNTOS_API.map(([i, c, t]) => <li key={t}><Loza n={i} c={c} /><b>{t}</b></li>)}</ul></div>
          <div className="panel fondo"><div className="consola" data-rv>
            <header><i style={{ '--c': '#ff5f57' }} /><i style={{ '--c': '#febc2e' }} /><i style={{ '--c': '#28c840' }} /><span>Disponibilidad</span></header>
            <pre tabIndex={0}><em>GET</em> /api/h/<u>casa-sur</u>/public/availability/{'\n'}  ?check_in=2027-01-10{'\n'}  &check_out=2027-01-12{'\n'}<em>X-API-Key:</em> hst_••••••••{'\n\n'}{`{
  "nights": 2,
  "results": [
    { "name": "Suite Vista",
      "kind": "private",
      "total": "136000.00" },
    { "name": "Dorm Mixto 6",
      "kind": "dorm",
      "available_beds": [
        { "label": "C1 abajo", ... } ] }
  ]
}`}</pre>
          </div></div>
        </div></section>

        <section className="sec" id="marca"><div className="ancho duo">
          <div className="texto"><h2>Cada hotel, su propio estilo.</h2><p>Elegí una paleta y mirá cómo cambia toda esta página.</p>
            <div className="muestras" role="group" aria-label="Paleta">{PALETAS.map(([a, b, n], i) => <button key={n} type="button" aria-label={n} aria-pressed={paleta === i} style={{ '--a': a, '--b': b }} onClick={() => setPaleta(i)} />)}</div>
            <div className="segmentos ancha" role="group" aria-label="Bordes">{BORDES.map(([n], i) => <button key={n} type="button" aria-pressed={borde === i} onClick={() => setBorde(i)}>{n}</button>)}</div>
          </div>
          <div className="panel fondo"><div className="lam marca-h" style={{ '--rad': `${BORDES[borde][1]}px` }}>
            <div className="foto" />
            <div className="fila" style={{ margin: '16px 0', alignItems: 'flex-start' }}><span><b style={{ fontSize: 20 }}>Casa Sur Hostel</b><br /><span className="chi">Dorm 6 camas, desayuno incluido</span></span><span className="pild v">3 libres</span></div>
            <span className="btn todo">Reservar</span>
          </div></div>
        </div></section>

        <section className="sec"><div className="ancho"><div className="cierre fondo" data-rv>
          <h2>Empezá hoy, en minutos.</h2><p>Creá tu hotel, cargá tus habitaciones y publicá tu disponibilidad.</p><Link className="btn" to="/registro">Crear mi hotel gratis</Link>
        </div></div></section>
      </main>

      <footer className="pie"><div className="ancho">
        <div className="cols">
          <div><p className="marca"><Logo t={32} />Hostelar</p><p>Gestión de hoteles y hostels: habitaciones, camas, servicios, membresías y reservas.</p></div>
          <div><h3>Producto</h3><a href="#funciones">Funciones</a><a href="#api">API</a><a href="#marca">Tu marca</a></div>
          <div><h3>Entrar</h3><Link to="/hoteles">Ver hoteles</Link><Link to="/login">Ingresar</Link><Link to="/registro">Crear mi hotel</Link></div>
        </div>
        <div className="fin"><p>© {new Date().getFullYear()} Hostelar</p><a href="https://corexit.tech">Parte del ecosistema CoreX</a></div>
      </div></footer>
      <Pestanas />
    </div>
  )
}

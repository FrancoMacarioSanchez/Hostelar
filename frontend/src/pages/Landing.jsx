import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import barrio from '../landing/barrio.css?inline'
import propio from '../landing/hostelar.css?inline'
import iconos from '../landing/iconos.svg?raw'
import fija from '../landing/fija.webp'
import cel from '../landing/fija-cel.webp'
import celNoche from '../landing/fija-cel-noche.webp'
import { useTheme } from '../lib/theme'

// barrio.css, la letra y escena.js son copias: se editan y se compilan en CoreXit (tools/escenas).
// Los estilos se montan solo con esta página, así no tocan los de la app.
const ESTILO = barrio + propio
const avisar = (detail) => document.dispatchEvent(new CustomEvent('escena', { detail }))
const Ic = ({ n }) => <svg className="ic" aria-hidden="true"><use href={`#i-${n}`} /></svg>
const Marca = ({ t = 42 }) => <><span className="iso pleno" style={{ '--t': `${t}px` }}><img src="/icon.svg" alt="" width={t} height={t} /></span>Hostelar</>

const CAMAS = [['C1 abajo', 1], ['C1 arriba', 0], ['C2 abajo', 1], ['C2 arriba', 1], ['C3 abajo', 0], ['C3 arriba', 1]]
const PALETAS = [['#6366f1', '#f59e0b', 'Índigo'], ['#10b981', '#f43f5e', 'Selva'], ['#0ea5e9', '#f97316', 'Mar'], ['#ec4899', '#8b5cf6', 'Neón'], ['#b45309', '#14532d', 'Tierra']]
const BORDES = ['Rectos', 'Suaves', 'Redondos', 'Píldora']
const FUNCIONES = [
  ['Habitaciones y camas', 'Privadas por noche o compartidas por cama: cuchetas, queen, king. Precio por cama y cómo está cada una, en vivo.'],
  ['Beneficios y servicios', 'Qué incluye cada tarifa: desayuno, lockers, tours. Con disponibilidad diaria, horarios y cupos.'],
  ['Membresías', 'Planes por mes o por año, con descuento automático en las reservas y beneficios exclusivos.'],
  ['Reservas y ocupación', 'Quién llega, quién se va, cuánto entró y qué tan lleno estás. Dos reservas nunca se pisan.'],
  ['Se instala como una app', 'Anda en el celu, de día y de noche, sin bajarla de ninguna tienda.'],
  ['Tus datos, aparte', 'Cada hotel tiene su propio esquema de base de datos, separado de los demás.'],
]
const API = ['Claves por canal, que revocás en un clic', 'Habitaciones y camas libres por rango de fechas', 'Beneficios, servicios y membresías de cada hotel', 'Directorio público con todos los establecimientos']

// Los colores de la marca elegida, oscurecidos para que el texto blanco se lea
const tonos = ([a, b]) => `:root { --campo-d: color-mix(in srgb, ${a} 66%, #000); --campo-n: color-mix(in srgb, ${a} 24%, #000); --fuerte-d: color-mix(in srgb, ${b} 42%, #fff); --fuerte-n: color-mix(in srgb, ${b} 42%, #fff); --sobre-d: #14131f; --sobre-n: #14131f; }`

function Camas() {
  const [camas, setCamas] = useState([0]), [listo, setListo] = useState(false)
  useEffect(() => { avisar({ camas }) }, [camas])
  const elegir = (i) => { setListo(false); setCamas((v) => v.includes(i) ? v.filter((x) => x !== i) : [...v, i]) }
  return (
    <div className="mando">
      <div className="fila"><b>Dorm Mixto 6</b><span className="chi">10 al 12 de enero</span></div>
      <div className="camas" role="group" aria-label="Camas">{CAMAS.map(([n, libre], i) => <button key={n} type="button" data-cama={i} disabled={!libre} aria-pressed={camas.includes(i)} onClick={() => elegir(i)}>{n}</button>)}</div>
      <button type="button" className="btn num" disabled={!camas.length} onClick={() => { setListo(true); avisar({ listo: true }) }}>
        {listo ? 'Reserva confirmada' : camas.length ? `Reservar por $ ${(camas.length * 36000).toLocaleString('es-AR')}` : 'Elegí una cama'}</button>
      <p className="oculto" role="status">{listo ? 'Reserva confirmada' : ''}</p>
    </div>
  )
}

function Canales() {
  const [libres, setLibres] = useState(4)
  const vender = () => { const n = libres ? libres - 1 : 4; setLibres(n); avisar({ libres: n }) }
  return (
    <div className="mando"><div className="fila">
      <span><b>{libres ? `${libres} ${libres === 1 ? 'cama libre' : 'camas libres'}` : 'Completo'}</b><br /><span className="chi" role="status">{libres ? 'Igual en tu web, la app y el cartel.' : 'No te cae nadie de más.'}</span></span>
      <button type="button" className="btn chico" onClick={vender}>{libres ? 'Vender una cama' : 'Liberar camas'}</button>
    </div></div>
  )
}

export default function Landing() {
  const { toggle } = useTheme()
  const historia = useRef(null), menu = useRef(null), tapa = useRef(null)
  const [paleta, setPaleta] = useState(null), [borde, setBorde] = useState(2), [oscuro, setOscuro] = useState(() => document.documentElement.classList.contains('dark'))
  const estilo = useMemo(() => ESTILO + (paleta === null ? '' : tonos(PALETAS[paleta])), [paleta])

  // La hoja compartida y la escena leen el tema de data-theme; la app lo maneja con la clase .dark
  useLayoutEffect(() => {
    const raiz = document.documentElement, copiar = () => { const d = raiz.classList.contains('dark'); raiz.dataset.theme = d ? 'dark' : 'light'; setOscuro(d) }
    raiz.classList.add('js'); copiar()
    const ojo = new MutationObserver(copiar); ojo.observe(raiz, { attributes: true, attributeFilter: ['class'] })
    return () => { ojo.disconnect(); raiz.classList.remove('js'); delete raiz.dataset.theme }
  }, [])

  // La escena 3D se baja aparte. Si no llega o el equipo no tiene WebGL, queda la imagen fija.
  useEffect(() => {
    const h = historia.current; let fin, sali = false
    const sin = () => { if (!sali && !h.classList.contains('con-3d')) h.classList.add('sin-3d') }, reloj = setTimeout(sin, 7000)
    import('../landing/escena.js').then((m) => sali ? null : m.default()).then((f) => { if (sali) f?.(); else fin = f }).catch(sin)
    return () => { sali = true; clearTimeout(reloj); fin?.() }
  }, [])

  useEffect(() => {
    const mirar = () => tapa.current?.classList.toggle('baja', scrollY > 40)
    addEventListener('scroll', mirar, { passive: true }); mirar()
    return () => removeEventListener('scroll', mirar)
  }, [])

  const nav = <><a href="#camas">Camas</a><a href="#canales">Canales</a><a href="#marca">Tu marca</a><a href="#funciones">Funciones</a><a href="#api">API</a><Link to="/hoteles">Hoteles</Link></>
  return (
    <>
      <style>{estilo}</style>
      <div hidden dangerouslySetInnerHTML={{ __html: iconos }} />
      <a className="saltar" href="#contenido">Ir al contenido</a>

      <header className="tapa" ref={tapa}>
        <a className="marca" href="#inicio"><Marca /></a>
        <nav aria-label="Principal">{nav}</nav>
        <button type="button" className="dia" onClick={toggle} aria-label="Modo noche" aria-pressed={oscuro}><i /></button>
        <button type="button" className="txt menu-btn" aria-haspopup="dialog" onClick={() => menu.current.showModal()}>Menú</button>
        <Link className="txt ingresar" to="/login">Ingresar</Link>
        <Link className="btn chico" to="/registro">Probar gratis</Link>
      </header>

      <main id="contenido">
        <div className="historia" data-historia ref={historia} style={{ '--foto-d': `url(${cel})`, '--foto-n': `url(${celNoche})` }}>
          <div className="lienzo"><img className="fija" src={fija} alt="" loading="lazy" /></div>

          <section className="paso portada" data-paso id="inicio"><div className="dicho">
            <h1><span className="l">Tus camas,</span> <span className="l" style={{ '--i': 1 }}>a la vista</span> <span className="l" style={{ '--i': 2 }}>en todos lados.</span></h1>
            <p>Manejás habitaciones, camas, servicios y membresías desde un solo lugar. Lo que tenés libre se ve al momento en todos lados, y siempre con tu marca.</p>
            <div className="acciones"><Link className="btn" to="/registro">Crear mi hotel</Link><Link className="btn liso" to="/hoteles">Ver hoteles</Link></div>
          </div></section>

          <section className="paso" data-paso data-lado="der" id="camas"><div className="dicho">
            <h2>Se reserva la cama, no el cuarto.</h2>
            <p>Cada huésped elige la suya, arriba o abajo, con su precio. Dale, probalo.</p>
            <Camas />
          </div></section>

          <section className="paso" data-paso data-lado="izq" id="canales"><div className="dicho">
            <h2>Vendés una y se descuenta en todos lados.</h2>
            <p>Tu web, la app y los avisos de las agencias miran la misma disponibilidad, en el momento.</p>
            <Canales />
          </div></section>

          <section className="paso" data-paso data-lado="der" id="marca"><div className="dicho">
            <h2>Cada hotel con su onda.</h2>
            <p>Elegí una paleta y mirá cómo cambia toda la página.</p>
            <div className="mando">
              <div className="paletas" role="group" aria-label="Paleta">{PALETAS.map(([a, b, n], i) => <button key={n} type="button" title={n} aria-label={n} aria-pressed={paleta === i} style={{ '--a': a, '--b': b }} onClick={() => { setPaleta(i); avisar({ marca: [a, b] }) }} />)}</div>
              <div className="opciones" role="group" aria-label="Bordes">{BORDES.map((n, i) => <button key={n} type="button" aria-pressed={borde === i} onClick={() => { setBorde(i); avisar({ borde: i }) }}>{n}</button>)}</div>
            </div>
          </div></section>
        </div>

        <section className="hoja" id="funciones"><div className="ancho">
          <h2>Todo lo que hace falta para recibir gente.</h2>
          <div className="mas">{FUNCIONES.map(([t, p]) => <article key={t}><h3>{t}</h3><p>{p}</p></article>)}</div>
        </div></section>

        <section className="hoja" id="api"><div className="ancho dos">
          <div><h2>Una API para mostrar lo que tenés libre.</h2><p>Para publicistas y agencias de viaje.</p><ul className="puntos">{API.map((t) => <li key={t}>{t}</li>)}</ul></div>
          <pre className="consola" tabIndex={0} aria-label="Ejemplo de consulta y respuesta"><em>GET</em> /api/h/<u>casa-sur</u>/public/availability/{'\n'}  ?check_in=2027-01-10{'\n'}  &check_out=2027-01-12{'\n'}<em>X-API-Key:</em> hst_••••••••{'\n\n'}{`{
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
        </div></section>

        <section className="campo"><div className="ancho cierre">
          <h2><span className="l">Arrancá hoy,</span> <span className="l">al toque.</span></h2>
          <p>Creás tu hotel, cargás las habitaciones y ya te pueden reservar.</p>
          <div className="acciones"><Link className="btn" to="/registro">Crear mi hotel gratis</Link></div>
        </div></section>
      </main>

      <footer className="pie"><div className="ancho">
        <div className="cols">
          <div><a className="marca" href="#inicio"><Marca t={40} /></a><p>Gestión de hoteles y hostels: habitaciones, camas, servicios, membresías y reservas. Hecho en Argentina por CoreX.</p></div>
          <div><h3>Producto</h3><a href="#funciones">Funciones</a><a href="#api">API</a><a href="#marca">Tu marca</a></div>
          <div><h3>Entrar</h3><Link to="/hoteles">Ver hoteles</Link><Link to="/login">Ingresar</Link><Link to="/registro">Crear mi hotel</Link></div>
        </div>
        <div className="fin"><p>&copy; {new Date().getFullYear()} Hostelar</p><a href="https://corexit.tech">Parte del ecosistema CoreX</a></div>
      </div></footer>

      <dialog className="sistemas" aria-label="Menú" ref={menu} onClick={(e) => { if (e.target === menu.current || e.target.closest('a, .cerrar')) menu.current.close() }}><div>
        <div className="cab"><h2>Menú</h2><button type="button" className="cerrar" aria-label="Cerrar"><Ic n="x" /></button></div>
        <div className="solo-celu">{nav}<Link to="/login">Ingresar</Link></div>
        <Link className="btn" to="/registro">Crear mi hotel gratis</Link>
      </div></dialog>
    </>
  )
}

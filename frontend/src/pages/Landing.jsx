import { useRef } from 'react'
import { Link } from 'react-router-dom'
import llano from '../landing/llano.css?inline'
import propio from '../landing/hostelar.css?inline'
import iconos from '../landing/iconos.svg?raw'
import calendario from '../landing/capturas/calendario.webp'
import reserva from '../landing/capturas/reserva.webp'
import directorio from '../landing/capturas/directorio.webp'
import portal from '../landing/capturas/portal.webp'

// llano.css y la letra son copias de CoreXit (landing/static/landing). Se montan solo con esta página.
const ESTILO = llano + propio
const Ic = ({ n }) => <svg className="ic" aria-hidden="true"><use href={`#i-${n}`} /></svg>
const Marca = ({ t = 36 }) => <><span className="iso pleno" style={{ '--t': `${t}px` }}><img src="/icon.svg" alt="" width={t} height={t} /></span>Hostelar</>
const Captura = ({ src, alt, w, h }) => <div className="captura"><img src={src} alt={alt} width={w} height={h} loading="lazy" /></div>

const FUNCIONES = [
  ['Habitaciones y camas', 'Privadas por noche o compartidas por cama: cuchetas, queen, king. Precio por cama y estado en vivo.'],
  ['Beneficios y servicios', 'Qué incluye cada tarifa: desayuno, lockers, tours. Con disponibilidad diaria, horarios y cupos.'],
  ['Membresías', 'Planes mensuales o anuales con descuento automático en reservas y beneficios exclusivos.'],
  ['Reservas y ocupación', 'Tablero con ocupación, llegadas, salidas e ingresos. Dos reservas nunca se pisan.'],
  ['Se instala como una app', 'Funciona en el celular con modo claro y oscuro, sin pasar por tiendas.'],
  ['Datos aislados', 'Cada hotel tiene su propio esquema de base de datos, separado de los demás.'],
]
const API = ['Claves por canal, que revocás en un clic', 'Habitaciones y camas libres por rango de fechas', 'Beneficios, servicios y membresías de cada hotel', 'Directorio público con todos los establecimientos']

export default function Landing() {
  const menu = useRef(null)
  const nav = <><a href="#camas">Camas</a><a href="#canales">Canales</a><a href="#marca">Tu marca</a><a href="#funciones">Funciones</a><a href="#api">API</a><Link to="/hoteles">Hoteles</Link></>
  return (
    <>
      <style>{ESTILO}</style>
      <div hidden dangerouslySetInnerHTML={{ __html: iconos }} />
      <a className="saltar" href="#contenido">Ir al contenido</a>

      <header className="tapa">
        <a className="marca" href="#contenido"><Marca /></a>
        <nav aria-label="Principal">{nav}</nav>
        <button type="button" className="txt menu-btn" aria-haspopup="dialog" onClick={() => menu.current.showModal()}>Menú</button>
        <Link className="txt ingresar" to="/login">Ingresar</Link>
        <Link className="btn chico" to="/registro">Probar gratis</Link>
      </header>

      <main id="contenido">
        <section className="portada"><div className="ancho">
          <h1>Tu alojamiento, disponible en todos lados.</h1>
          <p className="bajada">Gestioná habitaciones, camas, servicios y membresías. Publicá la disponibilidad en tiempo real y llevá tu marca a cada pantalla.</p>
          <div className="acciones"><Link className="btn" to="/registro">Crear mi hotel</Link><Link className="btn liso" to="/hoteles">Ver hoteles</Link></div>
        </div></section>

        <div className="franja"><div className="ancho">
          <div className="captura"><img src={calendario} alt="Calendario de reservas de Hostelar, por habitación y por cama" width="1600" height="1000" /></div>
        </div></div>

        <section className="hoja" id="camas"><div className="ancho fila-producto">
          <div className="texto"><h2>Se reserva la cama, no el cuarto.</h2><p>Cada huésped elige la suya, con su precio. Dos reservas nunca se pisan.</p></div>
          <Captura src={reserva} alt="Reserva de una cama en un dormitorio compartido, desde la página del hostel" w="1280" h="900" />
        </div></section>

        <section className="hoja" id="canales"><div className="ancho fila-producto al-reves">
          <div className="texto"><h2>Vendés una. Se descuenta en todos lados.</h2><p>Tu web, la app y los avisos de publicistas consultan la misma disponibilidad, en el momento.</p></div>
          <Captura src={directorio} alt="Directorio de hoteles y hostels de Hostelar" w="1280" h="660" />
        </div></section>

        <section className="hoja" id="marca"><div className="ancho fila-producto">
          <div className="texto"><h2>Cada hotel, su propio estilo.</h2><p>Elegís tus colores, los bordes y la letra. El huésped ve tu marca cuando reserva y durante la estadía, desde el celular.</p></div>
          <div className="franja" style={{ borderRadius: 12 }}><div className="celulares"><div className="celu"><img src={portal} alt="Portal del huésped en el celular, con su reserva, el wifi y las reglas de la casa" width="540" height="1169" loading="lazy" /></div></div></div>
        </div></section>

        <section className="hoja" id="funciones"><div className="ancho">
          <h2>Todo lo que tu hotel necesita.</h2>
          <div className="mas">{FUNCIONES.map(([t, p]) => <article key={t}><h3>{t}</h3><p>{p}</p></article>)}</div>
        </div></section>

        <section className="hoja" id="api"><div className="ancho dos">
          <div><h2>Una API para publicar tu disponibilidad.</h2><p>Para publicistas y agencias de viaje.</p><ul className="lista">{API.map((t) => <li key={t}><Ic n="check" />{t}</li>)}</ul></div>
          <div className="codigo"><pre tabIndex={0} aria-label="Ejemplo de consulta y respuesta"><span className="f">GET</span> /api/h/<span className="s">casa-sur</span>/public/availability/{'\n'}  ?check_in=2027-01-10{'\n'}  &check_out=2027-01-12{'\n'}<span className="f">X-API-Key:</span> hst_••••••••{'\n\n'}{`{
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
}`}</pre></div>
        </div></section>

        <section className="cierre-fondo"><div className="ancho cierre">
          <h2>Empezá hoy, en minutos.</h2>
          <p>Creá tu hotel, cargá tus habitaciones y publicá tu disponibilidad.</p>
          <div className="acciones"><Link className="btn" to="/registro">Crear mi hotel gratis</Link></div>
        </div></section>
      </main>

      <footer className="pie"><div className="ancho">
        <div className="cols">
          <div><a className="marca" href="#contenido"><Marca /></a><p>Gestión de hoteles y hostels: habitaciones, camas, servicios, membresías y reservas. Hecho en Argentina por CoreX.</p></div>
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

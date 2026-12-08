import { motion, useMotionValue, useScroll, useSpring, useTransform } from 'framer-motion'
import { ArrowRight, BedDouble, BellRing, Check, Code2, Crown, LayoutDashboard, Palette, Smartphone, Sparkles, Building2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '../components/ui'
import { applyBrand } from '../lib/theme'

const reveal = { initial: { opacity: 0, y: 40 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-80px' }, transition: { duration: 0.6 } }

function Nav() {
  return (
    <header className="fixed top-0 inset-x-0 z-40 glass">
      <div className="max-w-6xl mx-auto flex items-center justify-between px-4 h-14">
        <Link to="/" className="flex items-center gap-2 font-extrabold text-lg"><img src="/icon.svg" className="w-7 h-7" alt="" />Hostelar</Link>
        <nav className="hidden md:flex gap-6 text-sm text-muted">
          <a href="#funciones" className="hover:text-ink">Funciones</a><a href="#api" className="hover:text-ink">API</a>
          <a href="#marca" className="hover:text-ink">Tu marca</a><Link to="/hoteles" className="hover:text-ink">Hoteles</Link>
        </nav>
        <div className="flex items-center gap-1"><ThemeToggle />
          <Link to="/login" className="btn-ghost !py-1.5 hidden sm:inline-flex">Ingresar</Link>
          <Link to="/registro" className="btn-primary !py-1.5">Probar gratis</Link></div>
      </div>
    </header>
  )
}

function Hero() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const y = (a, b) => useTransform(scrollYProgress, [0, 1], [a, b])
  const sky = y(0, 120), sun = y(0, 260), far = y(0, 180), mid = y(0, 90), near = y(0, 20)
  const text = y(0, 200), fade = useTransform(scrollYProgress, [0, 0.7], [1, 0])
  return (
    <section ref={ref} className="relative h-[100svh] min-h-[640px] overflow-hidden bg-gradient-to-b from-[#1b1446] via-[#4338ca] to-[#f59e0b]/80 dark:from-[#07060f] dark:via-[#1e1b4b] dark:to-[#7c3aed]/60">
      <motion.div style={{ y: sky }} className="absolute inset-0">
        {Array.from({ length: 50 }).map((_, i) => (
          <span key={i} className="absolute rounded-full bg-white animate-pulse" style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 55}%`, width: 1 + (i % 3), height: 1 + (i % 3), opacity: 0.3 + (i % 5) / 8, animationDelay: `${i * 0.2}s` }} />
        ))}
      </motion.div>
      <motion.div style={{ y: sun }} className="absolute left-1/2 -translate-x-1/2 bottom-[28%] w-56 h-56 md:w-80 md:h-80 rounded-full bg-gradient-to-b from-amber-200 to-orange-500 blur-[2px] opacity-90 animate-float" />
      <motion.svg style={{ y: far }} className="absolute bottom-0 w-full h-[55%]" viewBox="0 0 1440 400" preserveAspectRatio="none"><path fill="#312e81" fillOpacity=".75" d="M0 260 L180 120 L330 230 L520 70 L720 240 L900 110 L1100 250 L1270 140 L1440 230 V400 H0Z" /></motion.svg>
      <motion.svg style={{ y: mid }} className="absolute bottom-0 w-full h-[42%]" viewBox="0 0 1440 300" preserveAspectRatio="none"><path fill="#1e1b4b" fillOpacity=".92" d="M0 200 L140 110 L300 190 L470 90 L640 200 L820 100 L1010 210 L1200 120 L1440 200 V300 H0Z" /></motion.svg>
      <motion.svg style={{ y: near }} className="absolute bottom-0 w-full h-[26%]" viewBox="0 0 1440 200" preserveAspectRatio="none">
        <path fill="#0b0b14" d="M0 120 C240 40 480 160 720 90 C960 20 1200 150 1440 80 V200 H0Z" />
        {[160, 560, 940, 1260].map((x, i) => <g key={x} fill="#f59e0b" opacity={0.9}><rect x={x} y={105 - (i % 2) * 20} width="46" height="60" fill="#14122b" /><rect x={x + 8} y={115 - (i % 2) * 20} width="8" height="9" /><rect x={x + 28} y={115 - (i % 2) * 20} width="8" height="9" /></g>)}
      </motion.svg>
      <motion.div style={{ y: text, opacity: fade }} className="relative z-10 h-full flex flex-col items-center justify-center text-center px-4 text-white">
        <motion.span initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="badge !bg-white/15 !text-white backdrop-blur mb-5"><Sparkles size={12} /> Hoteles y hostels, sin planillas</motion.span>
        <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.7 }} className="text-5xl md:text-7xl font-extrabold tracking-tight max-w-4xl leading-[1.05]">
          Tu alojamiento, <span className="bg-clip-text text-transparent bg-gradient-to-r from-amber-200 to-pink-300">disponible en todos lados</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-5 max-w-2xl text-lg text-white/80">
          Gestioná habitaciones, camas, servicios y membresías. Publicá la disponibilidad en tiempo real con una API y llevá tu marca a cada pantalla.
        </motion.p>
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-8 flex gap-3 flex-wrap justify-center">
          <Link to="/registro" className="btn-primary !bg-white !text-indigo-700 !shadow-white/20 !px-6 !py-3">Crear mi hotel <ArrowRight size={16} /></Link>
          <Link to="/hoteles" className="btn !text-white border border-white/40 hover:bg-white/10 !px-6 !py-3">Ver hoteles</Link>
        </motion.div>
      </motion.div>
    </section>
  )
}

const FEATURES = [
  { i: BedDouble, t: 'Habitaciones y camas', d: 'Privadas por noche o compartidas por cama (cuchetas, queen, king). Precios por cama y estado en vivo.' },
  { i: Sparkles, t: 'Beneficios y servicios', d: 'Qué incluye cada tarifa: desayuno, lockers, tours. Marcá disponibilidad diaria, horarios y cupos.' },
  { i: Crown, t: 'Membresías', d: 'Planes mensuales o anuales con descuento automático en reservas y beneficios exclusivos.' },
  { i: LayoutDashboard, t: 'Reservas y ocupación', d: 'Tablero con ocupación, llegadas, salidas e ingresos. Anti-superposición de reservas.' },
  { i: Code2, t: 'API de disponibilidad', d: 'Claves por canal, endpoints públicos y directorio para publicar tu hotel donde quieras.' },
  { i: Palette, t: 'Tu marca, tu sistema', d: 'Colores, tipografía, bordes, logo, tema por defecto y módulos a medida. Cada hotel es único.' },
  { i: Smartphone, t: 'PWA instalable', d: 'Funciona en el celular como una app, con modo claro y oscuro. Sin pasar por tiendas.' },
  { i: Building2, t: 'Multi-hotel real', d: 'Cada hotel tiene su propio esquema de base de datos: datos aislados y seguros.' },
]

function Features() {
  return (
    <section id="funciones" className="max-w-6xl mx-auto px-4 py-28">
      <motion.div {...reveal} className="text-center mb-14"><h2 className="text-3xl md:text-5xl font-extrabold">Todo lo que tu hotel necesita</h2>
        <p className="text-muted mt-3">Un solo sistema, de la habitación a la API.</p></motion.div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {FEATURES.map(({ i: I, t, d }, n) => (
          <motion.div key={t} {...reveal} transition={{ duration: 0.5, delay: (n % 4) * 0.08 }} whileHover={{ y: -6, rotate: -0.6 }} className="card p-5">
            <div className="w-11 h-11 rounded-app bg-brand/10 text-brand grid place-items-center mb-4"><I size={22} /></div>
            <h3 className="font-bold mb-1">{t}</h3><p className="text-sm text-muted">{d}</p>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

function Stats() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const x1 = useTransform(scrollYProgress, [0, 1], ['10%', '-30%']), x2 = useTransform(scrollYProgress, [0, 1], ['-30%', '10%'])
  const word = 'text-[12vw] font-black whitespace-nowrap select-none'
  return (
    <section ref={ref} className="overflow-hidden py-10 opacity-90" aria-hidden>
      <motion.div style={{ x: x1 }} className={`${word} text-transparent [-webkit-text-stroke:2px_rgb(var(--brand)/.4)]`}>HABITACIONES · CAMAS · SERVICIOS · MEMBRESÍAS ·</motion.div>
      <motion.div style={{ x: x2 }} className={`${word} text-brand/15`}>RESERVAS · API · MARCA PROPIA · PWA · RESERVAS ·</motion.div>
    </section>
  )
}

function ApiSection() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], [80, -80]), rot = useTransform(scrollYProgress, [0, 1], [6, -6])
  return (
    <section id="api" ref={ref} className="max-w-6xl mx-auto px-4 py-24 grid md:grid-cols-2 gap-10 items-center">
      <motion.div {...reveal}>
        <span className="badge mb-4"><Code2 size={12} /> Para publicistas y OTAs</span>
        <h2 className="text-3xl md:text-5xl font-extrabold leading-tight">Consultá la disponibilidad <span className="gradient-text">en tiempo real</span></h2>
        <ul className="mt-6 space-y-3 text-muted">
          {['Claves de API por canal, revocables en un clic', 'Habitaciones libres y camas libres por rango de fechas', 'Beneficios, servicios y membresías de cada hotel', 'Directorio público para listar todos los establecimientos'].map((t) => (
            <li key={t} className="flex gap-2"><Check size={18} className="text-brand shrink-0 mt-0.5" />{t}</li>))}
        </ul>
      </motion.div>
      <motion.div style={{ y, rotate: rot }} className="card p-5 font-mono text-xs md:text-sm shadow-2xl shadow-brand/20 overflow-x-auto">
        <div className="flex gap-1.5 mb-3">{['bg-red-400', 'bg-amber-400', 'bg-green-400'].map((c) => <i key={c} className={`w-3 h-3 rounded-full ${c}`} />)}</div>
        <pre className="text-muted whitespace-pre-wrap"><span className="text-brand">GET</span> /api/h/<span className="text-accent">casa-sur</span>/public/availability/{'\n'}      ?check_in=2027-01-10&check_out=2027-01-12{'\n'}<span className="text-brand">X-API-Key:</span> hst_••••••••{'\n\n'}{`{
  "nights": 2,
  "results": [
    { "name": "Suite Vista", "kind": "private",
      "total": "136000.00" },
    { "name": "Dorm Mixto 6", "kind": "dorm",
      "available_beds": [ { "label": "C1 abajo", ... } ] }
  ]
}`}</pre>
      </motion.div>
    </section>
  )
}

const SWATCHES = [['#6366f1', '#f59e0b', 'Índigo'], ['#10b981', '#f43f5e', 'Selva'], ['#0ea5e9', '#f97316', 'Mar'], ['#ec4899', '#8b5cf6', 'Neón'], ['#b45309', '#14532d', 'Tierra']]
const RADII = ['sharp', 'soft', 'round', 'pill']

function Branding() {
  const [sw, setSw] = useState(0), [rad, setRad] = useState('round')
  const pick = (i, r) => { setSw(i); setRad(r); applyBrand({ primary_color: SWATCHES[i][0], accent_color: SWATCHES[i][1], radius: r, font: 'inter' }) }
  return (
    <section id="marca" className="max-w-6xl mx-auto px-4 py-24 text-center">
      <motion.div {...reveal}><span className="badge mb-4"><Palette size={12} /> Probalo ahora mismo</span>
        <h2 className="text-3xl md:text-5xl font-extrabold">Cada hotel, <span className="gradient-text">su propio estilo</span></h2>
        <p className="text-muted mt-3">Elegí una paleta y mirá cómo cambia toda esta página.</p></motion.div>
      <div className="flex justify-center gap-3 mt-8 flex-wrap">
        {SWATCHES.map(([a, b, n], i) => (
          <motion.button key={n} whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={() => pick(i, rad)} aria-label={n}
            className={`w-14 h-14 rounded-full ring-offset-2 ring-offset-bg ${sw === i ? 'ring-2 ring-ink' : ''}`} style={{ background: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }} />))}
      </div>
      <div className="flex justify-center gap-2 mt-4">{RADII.map((r) => <button key={r} onClick={() => pick(sw, r)} className={rad === r ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{r}</button>)}</div>
      <motion.div {...reveal} className="card max-w-md mx-auto mt-10 p-5 text-left">
        <div className="h-28 rounded-app bg-gradient-to-br from-brand to-accent mb-4" />
        <div className="flex justify-between items-start"><div><h3 className="font-bold text-lg">Casa Sur Hostel</h3><p className="text-sm text-muted">Dorm 6 camas · desayuno incluido</p></div><span className="badge">3 camas libres</span></div>
        <button className="btn-primary w-full mt-4">Reservar</button>
      </motion.div>
    </section>
  )
}

function CTA() {
  return (
    <section className="px-4 pb-24">
      <motion.div {...reveal} className="max-w-5xl mx-auto rounded-[28px] p-10 md:p-16 text-center text-white bg-gradient-to-br from-brand to-accent relative overflow-hidden">
        <BellRing className="absolute -right-6 -top-6 opacity-10" size={200} />
        <h2 className="text-3xl md:text-5xl font-extrabold">Empezá hoy, en minutos</h2>
        <p className="mt-3 text-white/85">Creá tu hotel, cargá tus habitaciones y publicá tu disponibilidad.</p>
        <Link to="/registro" className="btn !bg-white !text-ink mt-8 !px-8 !py-3">Crear mi hotel gratis <ArrowRight size={16} /></Link>
      </motion.div>
    </section>
  )
}

export default function Landing() {
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })
  return (
    <div>
      <motion.div style={{ scaleX }} className="fixed top-0 inset-x-0 h-1 bg-gradient-to-r from-brand to-accent origin-left z-50" />
      <Nav /><Hero /><Features /><Stats /><ApiSection /><Branding /><CTA />
      <footer className="border-t border-line py-8 text-center text-sm text-muted">© {new Date().getFullYear()} Hostelar · Parte del ecosistema CorexIT</footer>
    </div>
  )
}

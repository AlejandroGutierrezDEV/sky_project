import { useId, type ReactNode } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookText,
  CalendarRange,
  Camera,
  ClipboardList,
  Clock,
  Cloud,
  Compass,
  Crosshair,
  Download,
  Eye,
  FileDown,
  Filter,
  Flame,
  Layers,
  LayoutGrid,
  Map as IconoMapa,
  Maximize2,
  Moon,
  Route,
  Satellite,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Sunset,
  Telescope,
  Timer,
  Trophy,
  Wind,
  Zap,
  ZoomIn,
} from 'lucide-react';
import type { TemaVisual } from '../types/astronomy';

interface AstronomyGuideProps {
  tema: TemaVisual;
  claseTarjeta: string;
  onVolver: () => void;
  onAbrirBrujula: () => void;
}

/** Paleta de trazos SVG por tema (en rojo, solo tonos rojos sobre negro). */
interface PaletaGuia {
  trazo: string;
  trazoSuave: string;
  acento: string;
  texto: string;
  claseAcento: string;
  claseBotonPrimario: string;
  /** Colores de las fases del crepúsculo: día → noche astronómica. */
  crepusculo: [string, string, string, string, string];
  /** Gradiente de brillo para la escala de magnitudes (brillante → tenue). */
  magnitudes: [string, string];
  /** Gradiente Bortle (cielo prístino 1 → urbano 9). */
  bortle: [string, string];
}

const PALETAS: Record<TemaVisual, PaletaGuia> = {
  oscuro: {
    trazo: '#94a3b8',
    trazoSuave: 'rgba(148,163,184,0.3)',
    acento: '#22d3ee',
    texto: '#e2e8f0',
    claseAcento: 'text-cyan-300',
    claseBotonPrimario:
      'bg-cyan-500/15 border-cyan-400/50 text-cyan-100 hover:bg-cyan-500/25',
    crepusculo: ['#38bdf8', '#2563eb', '#1e3a8a', '#172554', '#020617'],
    magnitudes: ['#f8fafc', '#334155'],
    bortle: ['#020617', '#f59e0b'],
  },
  claro: {
    trazo: '#475569',
    trazoSuave: 'rgba(71,85,105,0.25)',
    acento: '#0369a1',
    texto: '#0f172a',
    claseAcento: 'text-sky-700',
    claseBotonPrimario: 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800',
    crepusculo: ['#7dd3fc', '#3b82f6', '#1d4ed8', '#1e3a8a', '#0f172a'],
    magnitudes: ['#0f172a', '#cbd5e1'],
    bortle: ['#0f172a', '#d97706'],
  },
  rojo: {
    trazo: '#991b1b',
    trazoSuave: 'rgba(153,27,27,0.45)',
    acento: '#ef4444',
    texto: '#ef4444',
    claseAcento: 'text-red-500',
    claseBotonPrimario: 'bg-red-950 border-red-600 text-red-400 hover:bg-red-900/60',
    crepusculo: ['#dc2626', '#b91c1c', '#7f1d1d', '#450a0a', '#000000'],
    magnitudes: ['#ef4444', '#450a0a'],
    bortle: ['#000000', '#dc2626'],
  },
};

function SeccionGuia({
  id,
  numero,
  titulo,
  Icono,
  claseTarjeta,
  claseAcento,
  className = '',
  children,
}: {
  id: string;
  numero: string;
  titulo: string;
  Icono: typeof Compass;
  claseTarjeta: string;
  claseAcento: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`p-5 md:p-6 rounded-2xl border scroll-mt-24 ${claseTarjeta} ${className}`}
    >
      <div className="flex items-center gap-3.5 mb-4 pb-3.5 border-b border-[var(--borde-sutil)]">
        <span
          className={`grid place-items-center w-10 h-10 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] shrink-0 ${claseAcento}`}
          aria-hidden="true"
        >
          <Icono className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
            Módulo {numero}
          </p>
          <h2 id={id} className="font-display text-lg md:text-xl font-semibold tracking-tight text-[var(--texto-principal)]">
            {titulo}
          </h2>
        </div>
      </div>
      <div className="space-y-4 text-sm leading-relaxed text-[var(--texto-principal)]">{children}</div>
    </section>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="superficie-elevada borde-fino px-3 py-2.5 rounded-xl">
      <dt className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">{etiqueta}</dt>
      <dd className="dato-tabular font-mono text-sm font-semibold text-[var(--texto-principal)] mt-0.5">{valor}</dd>
    </div>
  );
}

function LlamadaConsejo({
  titulo,
  Icono,
  claseAcento,
  children,
}: {
  titulo: string;
  Icono: typeof Compass;
  claseAcento: string;
  children: ReactNode;
}) {
  return (
    <aside className="superficie-elevada rounded-xl border border-[var(--borde-sutil)] border-l-2 border-l-[var(--acento-principal)] p-3.5 text-xs space-y-1">
      <p className="font-display font-semibold text-[var(--texto-principal)] flex items-center gap-1.5">
        <Icono className={`w-3.5 h-3.5 shrink-0 ${claseAcento}`} aria-hidden="true" />
        {titulo}
      </p>
      <p className="text-[var(--texto-secundario)] leading-relaxed">{children}</p>
    </aside>
  );
}

/** Diagrama de rosa de los vientos con acimut. */
function DiagramaAcimut({ paleta }: { paleta: PaletaGuia }) {
  const marcas = Array.from({ length: 24 }, (_, i) => i * 15);
  const cardinales = [
    { angulo: 0, texto: 'N 0°' },
    { angulo: 90, texto: 'E 90°' },
    { angulo: 180, texto: 'S 180°' },
    { angulo: 270, texto: 'O 270°' },
  ];
  return (
    <svg
      viewBox="0 0 220 220"
      className="w-full max-w-56 mx-auto"
      role="img"
      aria-label="Rosa de acimut: Norte 0 grados, Este 90, Sur 180 y Oeste 270"
    >
      <circle cx="110" cy="110" r="78" fill="none" stroke={paleta.trazoSuave} strokeWidth="1" />
      <circle cx="110" cy="110" r="60" fill="none" stroke={paleta.trazoSuave} strokeDasharray="2 4" />
      {marcas.map((a) => {
        const rad = (a * Math.PI) / 180;
        const largo = a % 90 === 0 ? 12 : a % 45 === 0 ? 8 : 4;
        return (
          <line
            key={a}
            x1={110 + Math.sin(rad) * 78}
            y1={110 - Math.cos(rad) * 78}
            x2={110 + Math.sin(rad) * (78 - largo)}
            y2={110 - Math.cos(rad) * (78 - largo)}
            stroke={a % 90 === 0 ? paleta.acento : paleta.trazo}
            strokeWidth={a % 90 === 0 ? 2 : 1}
          />
        );
      })}
      {cardinales.map(({ angulo, texto }) => {
        const rad = (angulo * Math.PI) / 180;
        return (
          <text
            key={angulo}
            x={110 + Math.sin(rad) * 96}
            y={110 - Math.cos(rad) * 96 + 4}
            textAnchor="middle"
            fontSize="11"
            fontFamily="'JetBrains Mono Variable', monospace"
            fill={paleta.texto}
          >
            {texto}
          </text>
        );
      })}
      {/* Ejemplo: astro a 135° (SE) */}
      <line
        x1="110"
        y1="110"
        x2={110 + Math.sin((135 * Math.PI) / 180) * 70}
        y2={110 - Math.cos((135 * Math.PI) / 180) * 70}
        stroke={paleta.acento}
        strokeWidth="1.5"
        strokeDasharray="4 3"
      />
      <path
        d={`M110 ${110 - 40} A40 40 0 0 1 ${110 + Math.sin((135 * Math.PI) / 180) * 40} ${
          110 - Math.cos((135 * Math.PI) / 180) * 40
        }`}
        fill="none"
        stroke={paleta.acento}
        strokeWidth="1"
        strokeOpacity="0.7"
      />
      <circle
        cx={110 + Math.sin((135 * Math.PI) / 180) * 70}
        cy={110 - Math.cos((135 * Math.PI) / 180) * 70}
        r="5"
        fill={paleta.acento}
      />
      <text
        x="134"
        y="104"
        fontSize="10"
        fontFamily="'JetBrains Mono Variable', monospace"
        fill={paleta.acento}
      >
        135°
      </text>
      <circle cx="110" cy="110" r="3" fill={paleta.trazo} />
    </svg>
  );
}

/** Diagrama lateral de altitud: horizonte (0°) a cenit (90°). */
function DiagramaAltitud({ paleta }: { paleta: PaletaGuia }) {
  const angulo = 40;
  const rad = (angulo * Math.PI) / 180;
  return (
    <svg
      viewBox="0 0 240 170"
      className="w-full max-w-64 mx-auto"
      role="img"
      aria-label="Altitud: 0 grados en el horizonte y 90 grados en el cenit, ejemplo de astro a 40 grados"
    >
      <line x1="20" y1="140" x2="220" y2="140" stroke={paleta.trazo} strokeWidth="1.5" />
      <path d="M40 140 A90 90 0 0 1 220 140" fill="none" stroke={paleta.trazoSuave} strokeDasharray="3 4" />
      <line x1="130" y1="140" x2="130" y2="40" stroke={paleta.trazoSuave} strokeDasharray="2 3" />
      <line
        x1="130"
        y1="140"
        x2={130 + Math.cos(rad) * 90}
        y2={140 - Math.sin(rad) * 90}
        stroke={paleta.acento}
        strokeWidth="1.5"
      />
      <path
        d={`M${130 + 36} 140 A36 36 0 0 0 ${130 + Math.cos(rad) * 36} ${140 - Math.sin(rad) * 36}`}
        fill="none"
        stroke={paleta.acento}
        strokeWidth="1"
      />
      <circle cx={130 + Math.cos(rad) * 90} cy={140 - Math.sin(rad) * 90} r="5" fill={paleta.acento} />
      <g fontFamily="'JetBrains Mono Variable', monospace" fontSize="10" fill={paleta.texto}>
        <text x="176" y="128">40°</text>
        <text x="130" y="32" textAnchor="middle">Cenit 90°</text>
        <text x="20" y="158">Horizonte 0°</text>
      </g>
      <circle cx="130" cy="140" r="3" fill={paleta.trazo} />
    </svg>
  );
}

const EJEMPLOS_MAGNITUD: { nombre: string; mag: number }[] = [
  { nombre: 'Venus', mag: -4.4 },
  { nombre: 'Júpiter', mag: -2.5 },
  { nombre: 'Sirio', mag: -1.46 },
  { nombre: 'Vega', mag: 0.03 },
  { nombre: 'M45 Pléyades', mag: 1.6 },
  { nombre: 'Polaris', mag: 1.98 },
  { nombre: 'M31 Andrómeda', mag: 3.4 },
  { nombre: 'Límite urbano', mag: 4.0 },
  { nombre: 'Límite ojo (cielo oscuro)', mag: 6.5 },
  { nombre: 'M1 Cangrejo', mag: 8.4 },
];

const MAG_MIN = -5;
const MAG_MAX = 9;

function EscalaMagnitudes({ paleta }: { paleta: PaletaGuia }) {
  const posicion = (mag: number) => ((mag - MAG_MIN) / (MAG_MAX - MAG_MIN)) * 100;
  return (
    <figure className="space-y-3">
      <div
        className="relative h-3 rounded-full"
        style={{
          background: `linear-gradient(to right, ${paleta.magnitudes[0]}, ${paleta.magnitudes[1]})`,
        }}
        aria-hidden="true"
      >
        {/* Franja Messier 4.0–8.8 */}
        <span
          className="absolute -top-1.5 -bottom-1.5 rounded border border-dashed"
          style={{
            left: `${posicion(4)}%`,
            width: `${posicion(8.8) - posicion(4)}%`,
            borderColor: paleta.acento,
          }}
        />
      </div>
      <div className="flex justify-between font-mono text-[11px] opacity-70" aria-hidden="true">
        <span>-5 · más brillante</span>
        <span>0</span>
        <span>+9 · más tenue</span>
      </div>
      <figcaption className="sr-only">
        Escala de magnitud aparente de -5 a +9; la franja discontinua marca el rango típico de los
        objetos Messier, entre 4.0 y 8.8.
      </figcaption>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {EJEMPLOS_MAGNITUD.map(({ nombre, mag }) => {
          const tam = Math.max(3, 14 - (mag - MAG_MIN) * 0.8);
          return (
            <li
              key={nombre}
              className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]/60"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="grid place-items-center w-4 h-4 shrink-0" aria-hidden="true">
                  <span
                    className="rounded-full"
                    style={{ width: tam, height: tam, backgroundColor: paleta.acento }}
                  />
                </span>
                <span className="truncate">{nombre}</span>
              </span>
              <span className="dato-tabular font-mono text-xs font-semibold">{mag > 0 ? `+${mag.toFixed(2)}` : mag.toFixed(2)}</span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

const TRAMOS_BORTLE: ReadonlyArray<{
  rango: string;
  entorno: string;
  nelm: string;
  detalle: string;
}> = [
  {
    rango: 'Bortle 1–2',
    entorno: 'Cielo excelente / rural oscuro',
    nelm: 'mag 7,1–7,6',
    detalle: 'Vía Láctea con estructura compleja; galaxias y nebulosas tenues accesibles incluso con prismáticos.',
  },
  {
    rango: 'Bortle 3–4',
    entorno: 'Rural / transición suburbana',
    nelm: 'mag 6,2–7,0',
    detalle: 'Cielo oscuro sobre el cenit; todo el catálogo Messier (110 objetos) al alcance de un telescopio de 150 mm.',
  },
  {
    rango: 'Bortle 5–6',
    entorno: 'Suburbano',
    nelm: 'mag 5,1–6,0',
    detalle: 'Resplandor lumínico en el horizonte; cúmulos globulares, planetas y nebulosas brillantes rinden muy bien.',
  },
  {
    rango: 'Bortle 7–9',
    entorno: 'Urbano / centro ciudad',
    nelm: 'mag 3,5–5,0',
    detalle: 'Luna, planetas, estrellas dobles y cúmulos abiertos brillantes; las galaxias difusas pierden contraste.',
  },
];

const FASES_CREPUSCULO: { nombre: string; rango: string; descripcion: string }[] = [
  { nombre: 'Día', rango: 'Sol > 0°', descripcion: 'Solo Luna, Venus o Júpiter brillantes.' },
  {
    nombre: 'Crepúsculo civil',
    rango: '0° a -6°',
    descripcion: 'Aún hay luz para leer; aparecen los planetas brillantes.',
  },
  {
    nombre: 'Crepúsculo náutico',
    rango: '-6° a -12°',
    descripcion: 'Se distingue el horizonte y las estrellas principales.',
  },
  {
    nombre: 'Crepúsculo astronómico',
    rango: '-12° a -18°',
    descripcion: 'Cielo casi oscuro; el fondo aún tiene un leve resplandor.',
  },
  {
    nombre: 'Noche astronómica',
    rango: 'Sol < -18°',
    descripcion: 'Oscuridad total: el momento ideal para galaxias y nebulosas.',
  },
];

export function AstronomyGuide({ tema, claseTarjeta, onVolver, onAbrirBrujula }: AstronomyGuideProps) {
  const paleta = PALETAS[tema];
  const tituloGuiaId = useId();
  const claseBotonSecundario = 'border-current/30 hover:bg-current/10';

  return (
    <article className="space-y-6" aria-labelledby={tituloGuiaId}>
      {/* Cabecera de la guía */}
      <header className={`p-5 md:p-7 rounded-2xl border hud-rejilla ${claseTarjeta}`}>
        <p className={`flex items-center gap-2 text-[11px] uppercase tracking-[0.25em] font-mono ${paleta.claseAcento}`}>
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" /> Manual de campo
        </p>
        <h1 id={tituloGuiaId} className="mt-2 text-2xl md:text-4xl font-bold tracking-tight">
          Guía del Observatorio
        </h1>
        <p className="mt-3 max-w-3xl text-sm md:text-base opacity-80 leading-relaxed">
          Manual práctico para exprimir todas las herramientas de SkyProject sin conexión:
          navegación panorámica con cabecera simplificada y ciclo nocturno seguro,{' '}
          <strong>Índice de observación nocturna (0–100)</strong> con factor limitante y acceso
          rápido al <strong>Filtro Rojo</strong>,{' '}
          <strong>Sesión Nocturna Guiada en 4 fases</strong>,{' '}
          <strong>Bóveda Inmersiva estilo Stellarium</strong> (
          <span className="font-mono">100vw × 100dvh</span>) con{' '}
          <strong>dock flotante minimalista</strong>, puntos cardinales{' '}
          <span className="font-mono">N / E / S / O</span>, rotación libre en planisferio{' '}
          <span className="font-mono">2D</span>, <strong>zoom focal</strong>{' '}
          <span className="font-mono">1.0×–5.0×</span>,{' '}
          <strong>curvas horarias de altitud y ventana óptima</strong>,{' '}
          <strong>Tour nocturno de constelaciones</strong>, rutas de{' '}
          <strong>salto de estrellas (<em>star-hopping</em>)</strong> hacia objetos Messier, modo{' '}
          <strong>Apuntar al cielo (AR 1:1)</strong> con indicador de{' '}
          <strong>calibración del magnetómetro</strong> y{' '}
          <strong>pasos visibles de la EEI (ISS) y satélites brillantes</strong>, además de{' '}
          <strong>fotografías astronómicas reales</strong> precargadas al instante, simulador de
          telescopio con <strong>Comparador de Oculares A/B</strong>, catálogo completo (~119
          objetivos), controles ópticos de ocular (retícula de centrado y <em>seeing</em>) y
          anotación directa en cuaderno, escala Bortle e impacto
          lunar, Brújula 3D (WMM2025), planificador exportable, cuaderno de campo con{' '}
          <strong>Desafío Maratón Messier (/110)</strong>,{' '}
          <strong>Motor Anual de Efemérides y Simulador de Eclipses (.ics)</strong>,{' '}
          <strong>Estudio de Astrofotografía (NPF, mosaicos e integración) con retícula en Bóveda</strong>, lluvias con
          interferencia lunar, contador de meteoros en vivo, copia de seguridad{' '}
          <span className="font-mono">.json</span> y avisos meteorológicos a 48 h.
        </p>
        <nav aria-label="Índice de la guía" className="mt-5 flex flex-wrap gap-2 text-xs">
          {[
            { href: '#guia-navegacion', texto: 'Secciones y Bóveda' },
            { href: '#guia-mapa', texto: 'Mapa celeste' },
            { href: '#guia-magnitud', texto: 'Magnitud' },
            { href: '#guia-bortle', texto: 'Bortle y Luna' },
            { href: '#guia-cielo', texto: 'Clima y avisos 48h' },
            { href: '#guia-catalogos', texto: 'Catálogos y filtros' },
            { href: '#guia-planificador', texto: 'Planificador y Carta' },
            { href: '#guia-campo', texto: 'Brújula 3D y campo' },
            { href: '#guia-cuaderno', texto: 'Cuaderno de campo' },
            { href: '#guia-meteoros', texto: 'Contador de meteoros' },
            { href: '#guia-tour-satelites', texto: 'Tour, Star-Hopping, AR e ISS' },
            { href: '#guia-efemerides-astrofoto', texto: 'Efemérides, Eclipses y Astrofoto' },
          ].map(({ href, texto }) => (
            <a
              key={href}
              href={href}
              className="boton-hud inline-flex items-center min-h-11 sm:min-h-9 px-3.5 rounded-full text-[var(--texto-principal)] transition-colors duration-200 motion-reduce:transition-none"
            >
              {texto}
            </a>
          ))}
        </nav>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* 1 · Navegación por Secciones y Modo Bóveda Expandida */}
        <SeccionGuia
          id="guia-navegacion"
          numero="01"
          titulo="Navegación por Secciones y Modo Bóveda Expandida"
          Icono={LayoutGrid}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
          className="xl:col-span-2"
        >
          <p>
            La interfaz panorámica organiza tu sesión en <strong>cuatro secciones</strong> accesibles
            desde la barra superior en escritorio (o teclas <span className="font-mono">1</span>–
            <span className="font-mono">4</span> fuera de campos de texto) y desde la barra inferior
            táctil en móvil y tableta:
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <Dato etiqueta="1 · Cielo en Vivo" valor="Bóveda, Time-Lapse y Meteo" />
            <Dato etiqueta="2 · Explorar" valor="Catálogos, Carta y Planificador" />
            <Dato etiqueta="3 · Herramientas" valor="Sesión guiada, Telescopio y Cuaderno" />
            <Dato etiqueta="4 · Guía" valor="Manual de campo offline" />
          </dl>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <li className="flex gap-2.5">
              <Maximize2 className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Bóveda Inmersiva estilo Stellarium (100vw × 100dvh) y dock flotante minimalista:</strong>{' '}
                en tu primera visita a <em>Cielo en Vivo</em> dispones de una{' '}
                <strong>guía rápida descartable</strong> (<em>«Tu cielo esta noche»</em>) para
                lanzar la <em>Sesión Guiada</em> en un toque; además, pulsa sobre el cielo vacío del
                lienzo compacto sin arrastre (o usa el <strong>dock flotante</strong> con sus 3
                controles esenciales: <em>Expandir</em>, <em>Apuntar AR</em> y{' '}
                <em>Capas / Herramientas</em>) para entrar en pantalla completa sin marcos. La hoja
                de <em>Capas</em> agrupa la proyección <span className="font-mono">2D/3D</span>,{' '}
                <em>Tour</em>, <em>Satélites</em>, <em>Time-Lapse</em> y capas celestes con
                micro-etiquetas descriptivas, pausando el auto-ocultado de{' '}
                <span className="font-mono">3,5 s</span> mientras permanece abierta, mientras el
                reloj local IANA flota directamente sobre el cielo en tipografía editorial. Pulsa{' '}
                <strong>«Salir»</strong> o <span className="font-mono">Esc</span> para volver (si
                hay una hoja o modal abierto encima, <span className="font-mono">Esc</span> lo
                cierra primero).
              </span>
            </li>
            <li className="flex gap-2.5">
              <ZoomIn className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Zoom focal tipo Stellarium (1.0×–5.0×):</strong> disponible tanto en vista
                compacta como en bóveda inmersiva (2D y 3D). Al girar la{' '}
                <strong>rueda del ratón</strong> o hacer <strong>pellizco táctil</strong>, el mapa
                amplía manteniendo fijo el punto exacto bajo tu cursor o dedos; si usas los botones{' '}
                <span className="font-mono">− / 1.0× / +</span> o las teclas{' '}
                <span className="font-mono">+</span>, <span className="font-mono">-</span> y{' '}
                <span className="font-mono">0</span> con un <strong>astro seleccionado</strong>, el
                zoom se centra sobre ese objetivo. Al volver a <span className="font-mono">1.0×</span>{' '}
                el encuadre se centra automáticamente.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Crosshair className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Tarjeta rápida de astro, retícula 90° (2D) y observador (3D):</strong> al
                pulsar cualquier estrella, planeta, Luna, constelación u objeto Messier en el mapa
                aparece una <strong>tarjeta flotante compacta</strong> con magnitud, altitud, acimut
                y accesos a <em>Brújula 3D</em>, <em>Objetivo</em> y <em>«Ver ficha técnica»</em>{' '}
                (sin interrumpir tu encuadre hasta que decidas abrirla). En el{' '}
                <em>Planisferio 2D</em> la retícula <span className="font-mono">+ 90°</span> marca
                el cenit, y en <em>3D</em> la silueta del observador queda centrada sobre el plano
                del horizonte junto al anillo azimutal de <span className="font-mono">15°/45°</span>.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Clock className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Índice de observación nocturna (0–100), factor limitante y accesos rápidos:</strong>{' '}
                bajo la bóveda compacta, un anillo radial evalúa tu noche de{' '}
                <span className="font-mono">0</span> a <span className="font-mono">100</span>{' '}
                (<em>Excepcional</em>, <em>Muy favorable</em>, <em>Moderada</em> o{' '}
                <em>Comprometida</em>) ponderando oscuridad <strong>Bortle (40 %)</strong>,{' '}
                <strong>despeje de nubes (35 %)</strong>, <strong>brillo lunar (15 %)</strong> y{' '}
                <strong>ventana de noche astronómica (10 %)</strong> en zona horaria IANA, mostrando
                de un vistazo el <strong>factor limitante principal</strong>, los botones de un toque{' '}
                <em>«Iniciar sesión guiada»</em> y <em>«Activar Filtro Rojo»</em>, magnitud límite
                (NELM), nubosidad, fase lunar y mejor ventana nocturna. En la bóveda inmersiva
                dispones además del botón persistente <em>«Controles HUD»</em> cuando el HUD se
                auto-oculta, reloj local simulado, altura solar y velocidad de <em>Time-Lapse</em> (
                <span className="font-mono">+15 min/s</span> y{' '}
                <span className="font-mono">+1 h/s</span>).
              </span>
            </li>
          </ul>
        </SeccionGuia>

        {/* 2 · Mapa celeste */}
        <SeccionGuia
          id="guia-mapa"
          numero="02"
          titulo="Cómo leer el mapa celeste (2D y 3D)"
          Icono={IconoMapa}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <p>
            Cada astro se localiza con dos ángulos horizontales medidos desde tu observatorio:
            el <strong>acimut</strong> (hacia dónde mirar) y la <strong>altitud</strong> (cuánto
            levantar la vista).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="space-y-2">
              <DiagramaAcimut paleta={paleta} />
              <p className="text-xs opacity-80 text-center">
                <strong>Acimut:</strong> se mide en sentido horario desde el Norte.
              </p>
            </div>
            <div className="space-y-2">
              <DiagramaAltitud paleta={paleta} />
              <p className="text-xs opacity-80 text-center">
                <strong>Altitud:</strong> 0° en el horizonte, 90° justo sobre tu cabeza.
              </p>
            </div>
          </div>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Dato etiqueta="Norte" valor="0°" />
            <Dato etiqueta="Este" valor="90°" />
            <Dato etiqueta="Sur" valor="180°" />
            <Dato etiqueta="Oeste" valor="270°" />
          </dl>
          <ul className="list-disc pl-5 space-y-1.5 marker:opacity-50">
            <li>
              En el <strong>Planisferio 2D</strong>, el centro es el cenit y el borde marca el
              horizonte; ahora puedes <strong>arrastrar en círculo</strong> (o pulsar{' '}
              <span className="font-mono">N / E / S / O</span> y las flechas izquierda/derecha) para
              rotar el cielo y alinear abajo la dirección exacta hacia la que miras.
            </li>
            <li>
              En la <strong>Bóveda 3D</strong>, arrastra con el dedo o el ratón (o usa las flechas
              del teclado) para girar e inclinar la cúpula. Al pasar el cursor, un anillo estable en
              el lienzo evita saltos nerviosos; pulsa cualquier astro para fijar su{' '}
              <strong>tarjeta rápida</strong> y abrir después su ficha técnica completa.
            </li>
            <li>
              Por debajo de <span className="font-mono">Alt 10°</span> la luz atraviesa mucha masa
              de aire: espera a que el objeto suba hacia su culminación meridiana.
            </li>
          </ul>
        </SeccionGuia>

        {/* 3 · Magnitud */}
        <SeccionGuia
          id="guia-magnitud"
          numero="03"
          titulo="Brillo y visibilidad: la magnitud aparente"
          Icono={Sparkles}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <p>
            La magnitud es una escala <strong>inversa</strong>: cuanto menor (o más negativo) es el
            número, más brillante es el astro. Cada punto de magnitud equivale a unas{' '}
            <span className="font-mono">2,5×</span> de diferencia de brillo.
          </p>
          <EscalaMagnitudes paleta={paleta} />
          <p className="text-xs opacity-80">
            Por ejemplo, Sirio (<span className="font-mono">-1.46</span>) domina el cielo estelar,
            mientras que los 110 objetos del catálogo Messier (<span className="font-mono">1.6–10.2</span>)
            combinan cúmulos visibles a simple vista con galaxias que requieren prismáticos o telescopio.
          </p>
        </SeccionGuia>

        {/* 4 · Escala Bortle e impacto lunar */}
        <SeccionGuia
          id="guia-bortle"
          numero="04"
          titulo="Escala Bortle (1–9) e impacto de la Luna"
          Icono={Moon}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <p>
            La <strong>escala Bortle</strong> clasifica la contaminación lumínica de tu lugar de
            observación del <strong>1</strong> (cielo prístino) al <strong>9</strong> (centro
            urbano). Configúrala en el panel de ubicación para que SkyProject recalcule tu magnitud
            límite real (<em>NELM</em>).
          </p>
          <div className="space-y-1.5">
            <div
              className="h-2.5 rounded-full border border-current/20"
              style={{
                background: `linear-gradient(to right, ${paleta.bortle[0]}, ${paleta.bortle[1]})`,
              }}
              aria-hidden="true"
            />
            <div className="flex justify-between font-mono text-[11px] opacity-70" aria-hidden="true">
              <span>Bortle 1 · Cielo oscuro</span>
              <span>Bortle 5 · Suburbano</span>
              <span>Bortle 9 · Urbano</span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {TRAMOS_BORTLE.map((tramo) => (
              <div key={tramo.rango} className="superficie-elevada borde-fino p-3 rounded-xl">
                <p className="font-display font-semibold text-xs flex items-center justify-between gap-2 text-[var(--texto-principal)]">
                  <span>{tramo.rango}</span>
                  <span className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)]">{tramo.nelm}</span>
                </p>
                <p className="text-[11px] font-medium text-[var(--texto-principal)] opacity-90 mt-0.5">{tramo.entorno}</p>
                <p className="text-xs text-[var(--texto-secundario)] mt-1">{tramo.detalle}</p>
              </div>
            ))}
          </div>
          <LlamadaConsejo
            titulo="Impacto de la fase y altitud lunar en cielo profundo"
            Icono={Moon}
            claseAcento={paleta.claseAcento}
          >
            Una Luna brillante por encima del horizonte actúa como contaminación lumínica natural
            y puede restar hasta <span className="dato-tabular font-mono">1,5–2,5 mag</span> de contraste sobre
            galaxias y nebulosas difusas. Cuando la Luna está bajo el horizonte o en fase nueva
            (&lt; 25 %), SkyProject devuelve la oscuridad completa de tu clase Bortle.
          </LlamadaConsejo>
        </SeccionGuia>

        {/* 5 · Condiciones del cielo y avisos 48h */}
        <SeccionGuia
          id="guia-cielo"
          numero="05"
          titulo="Condiciones del cielo, crepúsculo y avisos a 48 h"
          Icono={Cloud}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {[
              {
                titulo: 'Nubes bajas',
                alt: '< 2 km',
                texto: 'Las más dañinas: tapan el cielo por completo. Por encima del 30 % la noche peligra.',
              },
              {
                titulo: 'Nubes medias',
                alt: '2–6 km',
                texto: 'Bancos grises que van y vienen. Permiten observar a ratos entre claros.',
              },
              {
                titulo: 'Nubes altas',
                alt: '> 6 km',
                texto: 'Cirros finos: dejan ver planetas y la Luna, pero apagan galaxias y nebulosas.',
              },
            ].map(({ titulo, alt, texto }) => (
              <div key={titulo} className="superficie-elevada borde-fino p-3 rounded-xl">
                <p className="font-display font-semibold text-sm flex items-center justify-between gap-2 text-[var(--texto-principal)]">
                  {titulo} <span className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)]">{alt}</span>
                </p>
                <p className="text-xs text-[var(--texto-secundario)] mt-1">{texto}</p>
              </div>
            ))}
          </div>
          <p className="flex gap-2.5">
            <Wind className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
            <span>
              <strong>El viento importa:</strong> por encima de{' '}
              <span className="font-mono">20 km/h</span> un telescopio vibra y la imagen tiembla a
              grandes aumentos. Busca refugio tras un muro o trabaja a bajos aumentos.
            </span>
          </p>
          <p className="flex gap-2.5">
            <ShieldAlert className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
            <span>
              <strong>Avisos meteorológicos a 48 h:</strong> el panel analiza automáticamente la
              previsión horaria para alertarte de tormentas, rachas fuertes, lluvia, niebla densa,
              nubosidad persistente o temperaturas extremas, indicando su ventana horaria y su
              impacto directo en tu equipo.
            </span>
          </p>
          <div>
            <p className="font-display font-semibold mb-2 flex items-center gap-2">
              <Sunset className={`w-4 h-4 ${paleta.claseAcento}`} aria-hidden="true" /> Fases del
              crepúsculo (altura del Sol)
            </p>
            <div className="flex h-3 rounded-full overflow-hidden" aria-hidden="true">
              {paleta.crepusculo.map((color, i) => (
                <span key={i} className="flex-1" style={{ backgroundColor: color }} />
              ))}
            </div>
            <ol className="mt-3 space-y-1.5">
              {FASES_CREPUSCULO.map((fase, i) => (
                <li key={fase.nombre} className="flex items-start gap-2.5">
                  <span
                    className="mt-1 w-2.5 h-2.5 rounded-full shrink-0 border border-current/30"
                    style={{ backgroundColor: paleta.crepusculo[i] }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0">
                    <span className="font-semibold">{fase.nombre}</span>{' '}
                    <span className="font-mono text-xs opacity-75">({fase.rango})</span>
                    <span className="block text-xs opacity-80">{fase.descripcion}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </SeccionGuia>

        {/* 6 · Catálogos completos y filtros */}
        <SeccionGuia
          id="guia-catalogos"
          numero="06"
          titulo="Catálogos completos y filtros por instrumento"
          Icono={Layers}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <p>
            Toda la base astronómica de SkyProject funciona <strong>100 % offline</strong> con
            precesión astronómica calculada en tiempo real para tu fecha y coordenadas:
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Dato etiqueta="Cielo profundo" valor="110 Messier" />
            <Dato etiqueta="Estrellas mag ≤ 4,0" valor="Color B−V" />
            <Dato etiqueta="Constelaciones" valor="88 IAU" />
          </dl>
          <ul className="space-y-2.5">
            <li className="flex gap-2.5">
              <Filter className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Filtros por instrumento:</strong> limita el catálogo a lo realmente visible
                con <em>Ojo desnudo</em>, <em>Prismáticos</em> o <em>Telescopio</em>, y filtra por
                tipo de objeto Messier (galaxias, nebulosas, cúmulos globulares o abiertos) o por
                objetos actualmente sobre el horizonte.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Sparkles className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Ficha técnica, fotografías reales precargadas y visor de enfoque:</strong> al
                abrir la ficha de cualquier planeta, la Luna, constelación, objeto Messier o estrella
                dispones de efemérides en vivo, consejos y color espectral{' '}
                <span className="font-mono">B−V</span>. Los planetas, la Luna y los Messier
                destacados se precargan en memoria sin conexión para mostrarse al instante (sin
                parpadeo previo) en un visor con auto-enfoque óptico, aumento{' '}
                <span className="font-mono">1×–3×</span>, doble clic rápido y arrastre acotado (con
                respaldo vectorial automático y sellado monocromático estricto en{' '}
                <em>Filtro Rojo</em>).
              </span>
            </li>
            <li className="flex gap-2.5">
              <Telescope className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Simulador de Telescopio, Comparador de Oculares A/B y controles ópticos (~119 objetivos):</strong>{' '}
                en <strong>Herramientas → Telescopio</strong> puedes comparar el campo real (
                <span className="font-mono">FOV</span>) de tu tubo, ocular y Barlow sobre el Sol (con
                aviso de filtro solar homologado), la Luna, los 7 planetas y los{' '}
                <span className="font-mono">110</span> objetos Messier usando filtros rápidos por
                categoría y buscador por código o nombre. Activa{' '}
                <strong>«Comparar oculares»</strong> para enfrentar <em>Ocular A</em> vs.{' '}
                <em>Ocular B</em> lado a lado con tabla tabular de aumento, campo real (
                <span className="font-mono">°/arcmin</span>), pupila de salida (con alertas si sale
                de <span className="font-mono">0,5–7 mm</span>) y encuadre del astro, elegir qué
                ocular enviar al Cuaderno y alternar <strong>Retícula de centrado</strong> y{' '}
                <strong>Simular seeing</strong> (desactivada automáticamente en movimiento reducido).
              </span>
            </li>
          </ul>
        </SeccionGuia>

        {/* 7 · Planificador nocturno y Carta Astronómica */}
        <SeccionGuia
          id="guia-planificador"
          numero="07"
          titulo="Planificador nocturno y Carta Astronómica"
          Icono={ClipboardList}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <ul className="space-y-3">
            <li className="flex gap-3">
              <ClipboardList className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Planificador de Campo 2.0 y curvas horarias de altitud (0°–90°):</strong> pulsa{' '}
                <em>«Objetivo esta noche»</em> desde la ficha de cualquier astro (o{' '}
                <em>«Enviar al Planificador»</em> desde el <strong>Maratón Messier</strong>) y ábrelo
                en <strong>Explorar → Planificador</strong>. Los objetivos se ordenan
                cronológicamente según su <strong>ventana óptima nocturna</strong> (
                <span className="font-mono">HH:mm–HH:mm</span> en zona IANA) con mini-línea de tiempo
                visual (<span className="font-mono">18:00–08:00</span>), culminación, altitud máxima
                y badge de <strong>riesgo lunar</strong>, además de la curva SVG interactiva con
                trazado progresivo de crepúsculos, trayectoria lunar y marcador horario en tiempo
                real (respetando <em>movimiento reducido</em>).
              </span>
            </li>
            <li className="flex gap-3">
              <FileDown className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Exportación offline (.md y PDF):</strong> añade notas de campo, marca los
                astros ya observados y descarga tu hoja de sesión ordenada cronológicamente en{' '}
                <strong>Markdown (.md)</strong> o imprímela en <strong>PDF</strong> de alto contraste
                con ventanas óptimas, barras visuales, culminación y riesgo lunar para llevarla al
                telescopio.
              </span>
            </li>
            <li className="flex gap-3">
              <IconoMapa className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Carta Astronómica dedicada:</strong> entra en <strong>Explorar</strong> y
                pulsa <em>«Carta Astronómica»</em> para consultar un planisferio cenital ampliado
                con retícula polar, constelaciones y estrellas calibradas para tu ubicación y hora
                IANA.
              </span>
            </li>
          </ul>
        </SeccionGuia>

        {/* 8 · Brújula 3D (WMM2025) y uso en el campo */}
        <SeccionGuia
          id="guia-campo"
          numero="08"
          titulo="Brújula 3D (WMM2025) y uso en el campo"
          Icono={Telescope}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
          className="xl:col-span-2"
        >
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <li className="flex gap-3">
              <Compass className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Brújula 3D con declinación magnética WMM2025:</strong> el magnetómetro del
                móvil apunta al Norte magnético, no al Norte geográfico verdadero. SkyProject calcula
                automáticamente tu declinación magnética local mediante el modelo{' '}
                <span className="font-mono">WMM2025</span> para alinear con precisión cualquier
                planeta, la Luna o el astro que envíes con <em>«Apuntar en Brújula 3D»</em> desde su
                ficha técnica. Te avisa al entrar en ±8° y te indica cuántos grados subir o bajar el
                móvil.
              </span>
            </li>
            <li className="flex gap-3">
              <Eye className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Filtro Rojo nocturno y acceso en un toque:</strong> tus ojos tardan entre 20
                y 30 minutos en adaptarse a la oscuridad, y un destello blanco lo arruina al
                instante. El ciclo rápido de tema en la cabecera sigue la secuencia segura{' '}
                <span className="font-mono">Oscuro → Rojo → Claro</span> y dispones del botón{' '}
                <em>«Activar Filtro Rojo»</em> en la franja nocturna de <em>Cielo en Vivo</em> (y en
                la fase de preparación de la <em>Sesión Nocturna Guiada</em>). El modo <em>Rojo</em>{' '}
                elimina todo píxel blanco, azul, cian, verde o amarillo sobre negro puro en mapas,
                fichas, gráficos y brújula. Baja además el brillo de pantalla al mínimo.
              </span>
            </li>
            <li className="flex gap-3">
              <Crosshair className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>GPS, favoritos y zona horaria IANA:</strong> usa el botón de mira para fijar
                tu posición exacta o guarda hasta 8 observatorios favoritos con su clase Bortle y
                zona horaria IANA propia para planificar salidas a otros husos horarios.
              </span>
            </li>
            <li className="flex gap-3">
              <Telescope className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Objetos recomendados para empezar:</strong> las Pléyades (M45), el cúmulo de
                Hércules (M13), la nebulosa de Orión (M42) y la galaxia de Andrómeda (M31) destacan
                con prismáticos <span className="font-mono">10×50</span>. Desde <em>Destacados de hoy</em>{' '}
                o <em>Próximos Eventos</em>, pulsa <em>«Ver hora»</em> / <em>«Ver en mapa»</em> para
                saltar directamente al cielo de ese instante.
              </span>
            </li>
            <li className="flex gap-3 md:col-span-2">
              <Download className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Copia de seguridad y restauración local (.json):</strong> desde el panel de
                ubicación en la barra superior puedes exportar un respaldo completo (
                <span className="font-mono">skyproject-backup-YYYY-MM-DD.json</span>) con tus{' '}
                <strong>observatorios favoritos</strong>, tu <strong>Cuaderno de Campo</strong> y tu{' '}
                <strong>configuración óptica del telescopio</strong>. Al importar un archivo (máx.{' '}
                <span className="font-mono">2 MB</span>), SkyProject valida la estructura y fusiona
                sin duplicados por identificador (<span className="font-mono">id</span>) sin
                sobrescribir tus datos si el archivo está dañado.
              </span>
            </li>
          </ul>
          <LlamadaConsejo
            titulo="Consejo de campo · Calibración del magnetómetro"
            Icono={Compass}
            claseAcento={paleta.claseAcento}
          >
            Aleja el móvil de monturas metálicas o baterías y traza un «8» en el aire para calibrar
            el magnetómetro si las lecturas de la Brújula 3D oscilan.
          </LlamadaConsejo>
        </SeccionGuia>

        {/* 9 · Cuaderno de Campo Astronómico */}
        <SeccionGuia
          id="guia-cuaderno"
          numero="09"
          titulo="Cuaderno de Campo Astronómico"
          Icono={BookText}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <p>
            Lleva tu bitácora de observación <strong>100 % offline</strong> sin perder el contexto
            de cada noche: cada entrada guarda automáticamente tu observatorio, coordenadas, escala
            Bortle, instante y día civil en la zona horaria IANA activa.
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Dato etiqueta="Progreso Messier" valor="0–110 / 110" />
            <Dato etiqueta="Valoración seeing" valor="Escala 1–5" />
            <Dato etiqueta="Exportación" valor="Markdown (.md)" />
          </dl>
          <ul className="space-y-2.5">
            <li className="flex gap-2.5">
              <BookText className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Registro rápido desde fichas, Simulador o Sesión Guiada:</strong> pulsa{' '}
                <em>«Registrar en cuaderno»</em> dentro de la ficha de cualquier astro,{' '}
                <em>«Anotar en Cuaderno»</em> desde el <strong>Simulador de Telescopio</strong> (que
                pre-rellena automáticamente el objeto y tu equipo óptico) o utiliza la{' '}
                <strong>Sesión Nocturna Guiada</strong> en <strong>Herramientas → Sesión guiada</strong>{' '}
                para recorrer 4 fases: <em>1) Preparación de campo</em>,{' '}
                <em>2) Adaptación ocular de 20 min</em> (sincronizada con el contador de meteoros),{' '}
                <em>3) Ruta de 5–8 objetivos por culminación</em> y{' '}
                <em>4) Cierre y resumen en el cuaderno</em>.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Telescope className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Seeing y equipo óptico:</strong> valora la estabilidad atmosférica (del{' '}
                <span className="font-mono">1</span> muy turbulento al{' '}
                <span className="font-mono">5</span> excelente) y documenta el equipo usado
                (preset de telescopio, ocular, prismáticos u ojo desnudo) junto con tus notas
                visuales.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Trophy className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Desafío Maratón Messier (/110):</strong> dentro del{' '}
                <strong>Cuaderno de Campo</strong> cambia a la pestaña <em>«Maratón Messier»</em>{' '}
                para seguir en tiempo real tu progreso con anillo radial SVG y barra sobre los{' '}
                <span className="font-mono">110</span> objetos del catálogo usando tus propios
                registros del cuaderno (sin datos duplicados). Muestra el{' '}
                <strong>siguiente objeto recomendado</strong> por encima de{' '}
                <span className="font-mono">15°</span> calculado para la noche de tu día civil IANA
                (priorizando el sector Oeste/Sur y mayor brillo), permite filtrar por{' '}
                <em>Todos / Pendientes / Observados</em>, constelación IAU o búsqueda, y saltar
                directamente con <em>«Ver siguiente en Bóveda»</em>,{' '}
                <em>«Enviar al Planificador»</em> o <em>«Anotar en Cuaderno»</em>.
              </span>
            </li>
            <li className="flex gap-2.5">
              <FileDown className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Exportación de bitácora (.md):</strong> exporta todas tus observaciones y el
                resumen acumulado de objetos Messier distintos en un archivo{' '}
                <strong>Markdown (.md)</strong> listo para archivar o compartir.
              </span>
            </li>
          </ul>
        </SeccionGuia>

        {/* 10 · Contador de Meteoros en Vivo y Adaptación Ocular */}
        <SeccionGuia
          id="guia-meteoros"
          numero="10"
          titulo="Contador de Meteoros en Vivo y Adaptación Ocular"
          Icono={Zap}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
        >
          <p>
            Accesible desde <strong>Herramientas → Meteoros</strong> o desde{' '}
            <em>Próximos Eventos</em> (<em>«Contar meteoros»</em>), combina un cronómetro persistente
            de adaptación a la oscuridad con un contador táctil de grandes botones y respuesta
            háptica.
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Dato etiqueta="Adaptación ocular" valor="20 min" />
            <Dato etiqueta="Categorías" valor="Lluvia / Esp. / Bólido" />
            <Dato etiqueta="Guardado" valor="Volcado al cuaderno" />
          </dl>
          <ul className="space-y-2.5">
            <li className="flex gap-2.5">
              <Timer className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Cronómetro persistente de adaptación ocular (20 min):</strong> activa el{' '}
                <em>Filtro Rojo</em> e inicia el temporizador al salir al campo (se conserva incluso
                si cambias de sección). Al completar los 20 minutos, tu retina habrá regenerado la
                rodopsina necesaria para distinguir trazos débiles.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Flame className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Tasa observable real vs. THZ teórica:</strong> la THZ publicada asume un
                radiante en el cenit (<span className="font-mono">90°</span>) y un cielo despejado de
                magnitud límite <span className="font-mono">6,5</span>. SkyProject calcula la tasa
                horaria real esperada corrigiendo por la <strong>altura del radiante</strong>, tu{' '}
                <strong>escala Bortle</strong>, el <strong>brillo lunar</strong> y la{' '}
                <strong>nubosidad</strong> actual.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Moon className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Interferencia lunar en lluvias de estrellas:</strong> en{' '}
                <em>Cielo en Vivo → Eventos</em>, cada lluvia anual muestra el porcentaje de
                iluminación lunar y su impacto práctico en la noche del máximo considerando si la
                Luna está sobre tu horizonte: <strong>Favorable</strong> (Luna bajo el horizonte o{' '}
                <span className="font-mono">≤ 25 %</span>), <strong>Moderada</strong> (
                <span className="font-mono">26 %–65 %</span> sobre el horizonte) o{' '}
                <strong>Brillante / desfavorable</strong> (<span className="font-mono">&gt; 65 %</span>{' '}
                sobre el horizonte).
              </span>
            </li>
            <li className="flex gap-2.5">
              <Zap className={`w-4 h-4 mt-0.5 shrink-0 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Conteo sin mirar y volcado al cuaderno:</strong> registra cada avistamiento
                como <em>lluvia activa</em>, <em>esporádico</em> o <em>bólido</em> con confirmación
                háptica diferenciada y, al terminar la vigilancia, pulsa{' '}
                <em>«Guardar en cuaderno»</em> para volcar el resumen completo con horario IANA a tu
                bitácora.
              </span>
            </li>
          </ul>
        </SeccionGuia>

        {/* 11 · Tour nocturno, Star-Hopping, Modo AR y Pasos de Satélites / ISS */}
        <SeccionGuia
          id="guia-tour-satelites"
          numero="11"
          titulo="Tour nocturno, Star-Hopping, Apuntar al cielo y Satélites / ISS"
          Icono={Satellite}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
          className="xl:col-span-2"
        >
          <p>
            La bóveda celeste (tanto en vista compacta como en{' '}
            <strong>Bóveda Inmersiva</strong>) incorpora cuatro ayudas guiadas de campo que
            funcionan <strong>100 % offline</strong> y respetan estrictamente el modo{' '}
            <em>Filtro Rojo</em>:
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <Dato etiqueta="Tour nocturno" valor="6–8 constelaciones (O → E)" />
            <Dato etiqueta="Salto de estrellas" valor="110 Messier · mag ≤ 3,2" />
            <Dato etiqueta="Apuntar al cielo" valor="Sensores AR 1:1 + WMM2025" />
            <Dato etiqueta="Satélites / ISS" valor="EEI, Tiangong, Hubble, NOAA-19" />
          </dl>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <li className="flex gap-3">
              <Route className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Constelaciones interactivas y Tour nocturno:</strong> toca cualquier
                constelación visible (o su etiqueta) en el lienzo para resaltarla con un vuelo suave
                de cámara y abrir su tarjeta con historia IAU y píldoras directas a sus objetos
                Messier visibles. Pulsa <strong>«Tour nocturno»</strong> en la barra de la bóveda
                para recorrer paso a paso las 6–8 constelaciones más prominentes de la noche
                (altitud ≥ <span className="font-mono">16°</span>) ordenadas de{' '}
                <strong>Oeste a Este</strong>, observando primero las que antes se ocultarán. Usa{' '}
                <em>Anterior</em>, <em>Siguiente</em> o <span className="font-mono">Esc</span> para
                salir del recorrido.
              </span>
            </li>
            <li className="flex gap-3">
              <Sparkles className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Salto de estrellas (<em>star-hopping</em>) para localizar Messier:</strong>{' '}
                al seleccionar un objeto Messier desde el mapa, las píldoras de una constelación o
                el buscador, SkyProject traza sobre la bóveda una ruta discontinua con flechas y
                separaciones en grados desde una <strong>estrella guía brillante</strong> (
                <span className="font-mono">mag ≤ 3,2</span>) encadenando hasta dos estrellas puente
                cuando supera <span className="font-mono">8°</span>. En la tarjeta flotante verás el
                recorrido completo (por ejemplo,{' '}
                <span className="font-mono">Alpheratz → Mirach → M31</span>) y el botón{' '}
                <em>«Guía de salto»</em> para mostrarla u ocultarla en cualquier momento.
              </span>
            </li>
            <li className="flex gap-3">
              <Smartphone className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Modo «Apuntar al cielo» (sensores AR 1:1) y calibración del magnetómetro:</strong>{' '}
                en móviles y tabletas con giroscopio y brújula, pulsa{' '}
                <strong>«Apuntar al cielo»</strong> para acoplar la bóveda 3D a la orientación real
                del dispositivo con corrección de declinación magnética{' '}
                <span className="font-mono">WMM2025</span>, suavizado circular sin saltos en{' '}
                <span className="font-mono">0°/360°</span> y pantalla encendida automática. Mientras
                está activo, la <strong>píldora de calibración AR</strong> indica si la brújula está
                calibrada (con margen <span className="font-mono">±°</span> en iOS), si tiene{' '}
                <em>precisión media</em> (traza un «8» en el aire) o si opera en{' '}
                <em>modo relativo sin brújula</em>. Arrastrar manualmente el mapa o cambiar a vista{' '}
                <span className="font-mono">2D</span> desactiva el seguimiento al instante; en
                ordenadores sin sensores se muestra un aviso discreto sin bloquear el mapa.
              </span>
            </li>
            <li className="flex gap-3">
              <Satellite className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Pasos visibles de la EEI (ISS) y satélites brillantes:</strong> pulsa{' '}
                <strong>«Satélites / ISS»</strong> para consultar los pasos crepusculares o
                nocturnos iluminados por el Sol (con culminación ≥{' '}
                <span className="font-mono">15°</span>) de la{' '}
                <strong>Estación Espacial Internacional (EEI)</strong>, <strong>Tiangong</strong>,{' '}
                <strong>Hubble</strong> y <strong>NOAA-19</strong> en la zona horaria IANA de tu
                observatorio. Al elegir un pase verás su arco orbital sobre la bóveda con marcas cada
                minuto (<em>Entrada</em>, <em>Culminación</em> y <em>Salida</em>), podrás pulsar{' '}
                <em>«Simular pase»</em> para verlo cruzar el cielo o enviarlo directamente a{' '}
                <em>«Apuntar Brújula 3D»</em>.
              </span>
            </li>
          </ul>
          <LlamadaConsejo
            titulo="Consejo de observación · Combina Tour, Star-Hopping y Satélites"
            Icono={Route}
            claseAcento={paleta.claseAcento}
          >
            Empieza la noche con el <strong>Tour nocturno</strong> para situar las constelaciones
            principales, salta desde sus píldoras Messier siguiendo la línea de{' '}
            <strong>star-hopping</strong> con tus prismáticos o buscador óptico, y revisa{' '}
            <strong>Satélites / ISS</strong> al anochecer para cazar el paso brillante de la EEI
            antes de que entre en el cono de sombra terrestre.
          </LlamadaConsejo>
        </SeccionGuia>

        {/* 12 · Motor Anual de Efemérides, Simulador de Eclipses y Estudio de Astrofotografía */}
        <SeccionGuia
          id="guia-efemerides-astrofoto"
          numero="12"
          titulo="Efemérides Anuales, Simulador de Eclipses y Estudio de Astrofotografía"
          Icono={Camera}
          claseTarjeta={claseTarjeta}
          claseAcento={paleta.claseAcento}
          className="xl:col-span-2"
        >
          <p>
            En <strong>Herramientas</strong> dispones además de dos módulos especializados de
            planificación a largo plazo y captura fotográfica, 100 % <em>offline</em>, memoizados
            por día civil en tu zona horaria IANA y blindados para el modo <em>Filtro Rojo</em>:
          </p>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <Dato etiqueta="Efemérides anuales" valor="8 categorías · 12 meses" />
            <Dato etiqueta="Simulador eclipses" valor="P1..P4 / C1..C4 · .ics" />
            <Dato etiqueta="Astrofotografía" valor="NPF, mosaicos 1×1–3×3 y A/B" />
            <Dato etiqueta="Retícula Bóveda" valor="Proyección 2D/3D en vivo" />
          </dl>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <li className="flex gap-3">
              <CalendarRange className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Motor Anual de Efemérides, Simulador de Eclipses y calendario .ics:</strong>{' '}
                explora los próximos 12 meses de eclipses solares y lunares, oposiciones,
                elongaciones, fases y ápsides lunares, estaciones y lluvias con evaluación real de
                visibilidad local desde tu observatorio. Abre el{' '}
                <strong>Simulador Interactivo de Eclipses</strong> para recorrer cada contacto (
                <span className="font-mono">P1..P4</span> / <span className="font-mono">C1..C4</span>
                , con aviso de filtro homologado{' '}
                <span className="font-mono">ISO 12312-2</span> en solares), salta al instante exacto
                en la Bóveda o exporta cualquier evento o vista filtrada a calendario estándar{' '}
                <span className="font-mono">.ics</span> (RFC 5545).
              </span>
            </li>
            <li className="flex gap-3">
              <Camera className={`w-5 h-5 shrink-0 mt-0.5 ${paleta.claseAcento}`} aria-hidden="true" />
              <span>
                <strong>Estudio de Astrofotografía y Retícula en Bóveda:</strong> combina sensores
                Full Frame, APS-C, Micro 4/3, Astro CMOS o móvil con tus tubos ópticos u objetivos
                para calcular FOV real (<span className="font-mono">arctan</span>), escala de placa,
                límite de Dawes, muestreo frente al <em>seeing</em>, <strong>Regla NPF</strong> vs.
                Regla del 500 por declinación real, mosaicos hasta{' '}
                <span className="font-mono">3×3</span> con comparativa A/B y plan de integración (
                <em>Lights</em>, <em>Darks</em>, <em>Flats</em> y <em>Bias</em>) basado en tu curva
                nocturna. Pulsa <em>«Proyectar encuadre en Bóveda»</em> para ver la retícula angular
                en vivo sobre el cielo 2D/3D y exporta el plan en{' '}
                <span className="font-mono">.md</span>, <span className="font-mono">.json</span> o
                al Cuaderno.
              </span>
            </li>
          </ul>
        </SeccionGuia>
      </div>

      {/* Acciones finales */}
      <div
        className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${claseTarjeta}`}
      >
        <p className="text-sm opacity-85">
          ¿Listo para salir a observar? Vuelve al observatorio o prueba la Brújula 3D para orientarte.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onVolver}
            className={`inline-flex items-center justify-center gap-2 px-4 min-h-11 rounded-xl border text-sm font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonSecundario}`}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Volver al Observatorio
          </button>
          <button
            type="button"
            onClick={onAbrirBrujula}
            aria-haspopup="dialog"
            className={`inline-flex items-center justify-center gap-2 px-4 min-h-11 rounded-xl border text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${paleta.claseBotonPrimario}`}
          >
            <Compass className="w-4 h-4 brujula-icono-animada" aria-hidden="true" />
            Probar Brújula 3D
          </button>
        </div>
      </div>
    </article>
  );
}

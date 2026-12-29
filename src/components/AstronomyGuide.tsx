import { useId, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookText,
  CalendarRange,
  Camera,
  ClipboardList,
  Compass,
  ExternalLink,
  Eye,
  Flame,
  Keyboard,
  Layers,
  Map as IconoMapa,
  Search,
  Smartphone,
  Sparkles,
  Telescope,
  Wrench,
  X,
} from 'lucide-react';
import {
  COMUNIDAD_CONSIDERA_ASTRO,
  type PlataformaComunidad,
} from '../data/comunidad';
import { IDENTIDAD_MARCA } from '../data/marca';
import {
  ETIQUETAS_CATEGORIA_GLOSARIO,
  GLOSARIO_ASTRONOMICO,
  filtrarTerminosGlosario,
  type CategoriaGlosario,
} from '../data/glosarioAstronomico';
import type { TemaVisual } from '../types/astronomy';
import { obtenerConfiguracionSeccion } from '../utils/navegacion';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from './ui/PestanaDeslizante';
import { RejillaEscalonada } from './ui/RejillaEscalonada';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';

interface AstronomyGuideProps {
  tema: TemaVisual;
  claseTarjeta: string;
  onVolver: () => void;
  onAbrirBrujula: () => void;
}

type PestanaGuia = 'empieza' | 'diccionario' | 'herramientas';
type FiltroCategoriaGlosario = CategoriaGlosario | 'todas';

interface EstilosTemaGuia {
  claseAcento: string;
  claseBotonPrimario: string;
  claseBotonSecundario: string;
  clasePildoraActiva: string;
  clasePildoraInactiva: string;
  claseInput: string;
  claseBloqueImpacto: string;
  claseEnlaceComunidad: string;
  claseTarjetaComunidad: string;
}

const ESTILOS_TEMA_GUIA: Readonly<Record<TemaVisual, EstilosTemaGuia>> = {
  oscuro: {
    claseAcento: 'text-cyan-300',
    claseBotonPrimario:
      'bg-cyan-500/15 border-cyan-400/50 text-cyan-100 hover:bg-cyan-500/25',
    claseBotonSecundario: 'border-[var(--borde-sutil)] hover:border-[var(--borde-activo)] hover:bg-[var(--superficie-elevada)]',
    clasePildoraActiva:
      'bg-cyan-500/20 border-cyan-400/60 text-cyan-100 font-semibold',
    clasePildoraInactiva:
      'bg-[var(--superficie-elevada)]/60 border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]',
    claseInput:
      'bg-[var(--superficie-panel)] border-[var(--borde-sutil)] text-[var(--texto-principal)] placeholder:text-[var(--texto-secundario)] focus:border-[var(--borde-activo)]',
    claseBloqueImpacto:
      'bg-[var(--acento-suave)] border-[var(--borde-activo)]/40 text-[var(--texto-principal)]',
    claseEnlaceComunidad:
      'bg-[var(--superficie-elevada)] border-[var(--borde-sutil)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)] hover:bg-[var(--acento-suave)]',
    claseTarjetaComunidad: 'border-[var(--borde-sutil)]',
  },
  claro: {
    claseAcento: 'text-sky-700',
    claseBotonPrimario:
      'bg-slate-900 border-slate-900 text-white hover:bg-slate-800',
    claseBotonSecundario: 'border-[var(--borde-sutil)] hover:border-[var(--borde-activo)] hover:bg-[var(--superficie-elevada)]',
    clasePildoraActiva:
      'bg-sky-700 border-sky-700 text-white font-semibold',
    clasePildoraInactiva:
      'bg-[var(--superficie-elevada)] border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]',
    claseInput:
      'bg-[var(--superficie-panel)] border-[var(--borde-sutil)] text-[var(--texto-principal)] placeholder:text-[var(--texto-secundario)] focus:border-[var(--borde-activo)]',
    claseBloqueImpacto:
      'bg-[var(--acento-suave)] border-[var(--borde-activo)]/45 text-[var(--texto-principal)]',
    claseEnlaceComunidad:
      'bg-[var(--superficie-elevada)] border-[var(--borde-sutil)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)] hover:bg-[var(--acento-suave)]',
    claseTarjetaComunidad: 'border-[var(--borde-sutil)]',
  },
  rojo: {
    claseAcento: 'text-red-500',
    claseBotonPrimario:
      'bg-red-950 border-red-600 text-red-400 hover:bg-red-900/60',
    claseBotonSecundario:
      'bg-black border-red-900 text-red-400 hover:border-red-600 hover:bg-red-950/60',
    clasePildoraActiva:
      'bg-red-950 border-red-500 text-red-400 font-semibold',
    clasePildoraInactiva:
      'bg-black border-red-950 text-red-600 hover:text-red-400 hover:border-red-700',
    claseInput:
      'bg-black border-red-900 text-red-400 placeholder:text-red-800 focus:border-red-500',
    claseBloqueImpacto:
      'bg-red-950/40 border-red-900 text-red-400',
    claseEnlaceComunidad:
      'bg-black border-red-900 text-red-400 hover:border-red-500 hover:bg-red-950/50',
    claseTarjetaComunidad: 'bg-black border-red-900 text-red-400',
  },
};

const PASOS_PRINCIPIANTE: ReadonlyArray<{
  numero: string;
  titulo: string;
  resumen: string;
  consejo: string;
  Icono: typeof Compass;
}> = [
  {
    numero: '01',
    titulo: 'Abre la Bóveda Celeste',
    resumen:
      'Entra en Cielo en Vivo para ver qué astros están sobre tu horizonte ahora mismo en Planisferio 2D o Bóveda 3D.',
    consejo:
      'Toca cualquier estrella, planeta o constelación para ver su tarjeta rápida, haz zoom focal (1.0×–5.0×) o pulsa el fondo para pantalla completa.',
    Icono: IconoMapa,
  },
  {
    numero: '02',
    titulo: 'Usa Apuntar AR',
    resumen:
      'Si estás con móvil o tableta, pulsa «Apuntar al cielo» en el dock de la bóveda para mover el dispositivo y orientar el cielo en 1:1.',
    consejo: `${IDENTIDAD_MARCA.nombreVisible} aplica declinación magnética WMM2025 automáticamente. Si la brújula oscila, aleja el móvil de metales y traza un «8» en el aire.`,
    Icono: Smartphone,
  },
  {
    numero: '03',
    titulo: 'Lanza la Sesión Guiada o el Planificador',
    resumen:
      'Sin saber por dónde empezar, la Sesión Guiada (Herramientas) te propone 5–8 objetivos reales adaptados a tu cielo Bortle y ordenados por altura.',
    consejo:
      'También puedes marcar cualquier astro como «Objetivo esta noche» para ver su curva horaria de altitud y su ventana óptima en Explorar → Planificador.',
    Icono: ClipboardList,
  },
  {
    numero: '04',
    titulo: 'Activa Filtro Rojo si estás a oscuras',
    resumen:
      'Tus ojos tardan unos 20 minutos en adaptarse a la oscuridad y un destello blanco lo reinicia al instante.',
    consejo:
      'Pulsa el selector de tema (Oscuro → Rojo → Claro) o «Activar Filtro Rojo» para trabajar sobre negro puro (#000000) con luz roja segura.',
    Icono: Eye,
  },
];

const ATAJOS_TECLADO: ReadonlyArray<{ tecla: string; accion: string }> = [
  { tecla: '1', accion: 'Cielo en Vivo (Bóveda, Time-Lapse y Meteo)' },
  { tecla: '2', accion: 'Explorar (Catálogos, Carta y Planificador)' },
  { tecla: '3', accion: 'Herramientas (Sesión, Telescopio, Astrofoto y más)' },
  { tecla: '4', accion: 'Guía para principiantes y Diccionario' },
  { tecla: '+ / - / 0', accion: 'Acercar, alejar o restablecer zoom en Bóveda' },
  { tecla: 'Esc', accion: 'Cerrar el modal, hoja de capas o bóveda inmersiva' },
];

const TEMAS_VISUALES: ReadonlyArray<{
  orden: string;
  nombre: string;
  uso: string;
}> = [
  {
    orden: '1 · Oscuro',
    nombre: 'Cabina nocturna',
    uso: 'Ideal para planificar en interior o al anochecer con contraste cómodo.',
  },
  {
    orden: '2 · Rojo',
    nombre: 'Filtro Rojo estricto',
    uso: 'Negro puro y espectro rojo exclusivo para proteger tu visión nocturna en el campo.',
  },
  {
    orden: '3 · Claro',
    nombre: 'Carta técnica diurna',
    uso: 'Alto contraste a plena luz del día para preparar salidas o revisar efemérides.',
  },
];

const HERRAMIENTAS_CONSIDERA_ASTRO: ReadonlyArray<{
  id: string;
  nombre: string;
  donde: string;
  cuandoUsarla: string;
  clave: string;
  Icono: typeof Compass;
}> = [
  {
    id: 'boveda',
    nombre: 'Bóveda Celeste 2D/3D y Apuntar AR',
    donde: 'Cielo en Vivo',
    cuandoUsarla:
      'Cuando quieras orientarte bajo el cielo real, recorrer el Tour nocturno de constelaciones (Oeste → Este), seguir rutas de star-hopping hacia objetos Messier o cazar pasos visibles de la EEI (ISS), Tiangong, Hubble y NOAA-19.',
    clave: '100vw × 100dvh · Zoom 1.0×–5.0× · AR 1:1',
    Icono: IconoMapa,
  },
  {
    id: 'planificador',
    nombre: 'Planificador de Campo 2.0, Comparador y Carta',
    donde: 'Explorar → Planificador / Carta',
    cuandoUsarla:
      'Antes de salir, para ordenar tus objetivos por ventana óptima nocturna (hora local IANA), revisar su curva horaria de altitud (0°–90°), comparar dos noches o dos observatorios favoritos lado a lado y exportar tu hoja en Markdown (.md) o PDF.',
    clave: 'Curvas 18:00–08:00 · Comparador A/B · .md y PDF',
    Icono: ClipboardList,
  },
  {
    id: 'telescopio',
    nombre: 'Simulador de Telescopio y Comparador A/B',
    donde: 'Herramientas → Telescopio',
    cuandoUsarla:
      'Para comprobar cómo encuadra tu tubo, ocular y Barlow sobre ~119 objetivos (Sol con filtro solar, Luna, 7 planetas y los 110 Messier), comparar dos oculares lado a lado y vigilar la pupila de salida (0,5–7 mm).',
    clave: '~119 objetivos · Ocular A/B · Retícula y seeing',
    Icono: Telescope,
  },
  {
    id: 'astrofoto',
    nombre: 'Estudio de Astrofotografía',
    donde: 'Herramientas → Astrofoto',
    cuandoUsarla:
      'Para elegir sensor y óptica, calcular FOV exacto, escala de placa, límite de Dawes, Regla NPF vs. 500 por declinación real, diseñar mosaicos 1×1–3×3, planificar Lights/Darks/Flats/Bias y proyectar la retícula en la Bóveda.',
    clave: 'Regla NPF · Mosaicos 3×3 · Retícula en Bóveda',
    Icono: Camera,
  },
  {
    id: 'efemerides',
    nombre: 'Efemérides Anuales, Próximos Hitos y Eclipses',
    donde: 'Cielo en Vivo · Herramientas → Efemérides',
    cuandoUsarla:
      'Para ver de un vistazo los próximos 3 hitos con cuenta atrás civil IANA en Cielo en Vivo, consultar 12 meses de eclipses, oposiciones, elongaciones, fases y lluvias con visibilidad local, simular contactos (P1–P4 / C1–C4, con aviso ISO 12312-2 en solares) y exportar a calendario .ics.',
    clave: 'Resumen próximos hitos · 12 meses · Exportación .ics',
    Icono: CalendarRange,
  },
  {
    id: 'cuaderno',
    nombre: 'Cuaderno de Campo, Estadísticas y Maratón Messier (/110)',
    donde: 'Herramientas → Cuaderno',
    cuandoUsarla:
      'Para anotar tus observaciones 100 % offline con coordenadas, clase Bortle, valoración de seeing (1–5) y equipo, revisar tus estadísticas y distribución por categoría, filtrar o buscar sin tildes, seguir tu progreso en los 110 Messier e importar/exportar en .md, .csv o backup .json.',
    clave: 'KPIs IANA · Importar/Exportar .csv · Progreso /110',
    Icono: BookText,
  },
  {
    id: 'meteoros',
    nombre: 'Contador de Meteoros y Clima 48 h',
    donde: 'Herramientas → Meteoros · Cielo en Vivo',
    cuandoUsarla:
      'En noches de lluvias de estrellas para cronometrar tus 20 min de adaptación ocular, contar trazos (lluvia, esporádico o bólido) con vibración háptica, estimar la tasa observable real y vigilar avisos de nubes o viento a 48 h.',
    clave: 'Cronómetro 20 min · Háptica · Tasa real vs. THZ',
    Icono: Flame,
  },
  {
    id: 'brujula',
    nombre: 'Brújula 3D (WMM2025) y Sesión Guiada',
    donde: 'Barra superior · Herramientas → Sesión guiada',
    cuandoUsarla:
      'Cuando necesites apuntar el móvil hacia un planeta, la Luna o un paso de satélite con corrección automática de declinación magnética WMM2025 (±8°), o seguir una salida estructurada en 4 fases con el Índice nocturno (0–100).',
    clave: 'WMM2025 · ±8° de alineación · 4 fases guiadas',
    Icono: Compass,
  },
];

const FILTROS_CATEGORIA: ReadonlyArray<{
  id: FiltroCategoriaGlosario;
  etiqueta: string;
}> = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'basico', etiqueta: ETIQUETAS_CATEGORIA_GLOSARIO.basico },
  { id: 'cielo_y_calidad', etiqueta: ETIQUETAS_CATEGORIA_GLOSARIO.cielo_y_calidad },
  { id: 'optica_y_equipo', etiqueta: ETIQUETAS_CATEGORIA_GLOSARIO.optica_y_equipo },
  { id: 'astrofotografia', etiqueta: ETIQUETAS_CATEGORIA_GLOSARIO.astrofotografia },
];

/**
 * Iconos vectoriales monocromáticos (`currentColor`) para YouTube e Instagram.
 * Garantizan contraste limpio en los 3 temas y 100 % espectro rojo en Filtro Rojo.
 */
function IconoPlataformaComunidad({
  plataforma,
  className = 'w-5 h-5',
}: {
  plataforma: PlataformaComunidad;
  className?: string;
}) {
  if (plataforma === 'youtube') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <rect x="2.5" y="5" width="19" height="14" rx="4" />
        <polygon points="10,9.2 15.5,12 10,14.8" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.3" cy="6.7" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function AstronomyGuide({
  tema,
  claseTarjeta,
  onVolver,
  onAbrirBrujula,
}: AstronomyGuideProps) {
  const estilos = ESTILOS_TEMA_GUIA[tema];
  const tituloGuiaId = useId();
  const idPanelPestana = useId();
  const idBuscador = useId();
  const idComunidad = useId();

  const [pestanaActiva, setPestanaActiva] = useState<PestanaGuia>('empieza');
  const [consultaGlosario, setConsultaGlosario] = useState('');
  const [categoriaGlosario, setCategoriaGlosario] =
    useState<FiltroCategoriaGlosario>('todas');

  const opcionesPestanas = useMemo<ReadonlyArray<OpcionPestanaDeslizante<PestanaGuia>>>(
    () => [
      {
        id: 'empieza',
        etiqueta: 'Empieza aquí',
        icono: <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />,
      },
      {
        id: 'diccionario',
        etiqueta: 'Diccionario',
        icono: <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />,
      },
      {
        id: 'herramientas',
        etiqueta: 'Herramientas',
        icono: <Wrench className="w-3.5 h-3.5" aria-hidden="true" />,
      },
    ],
    []
  );

  const terminosFiltrados = useMemo(
    () => filtrarTerminosGlosario(GLOSARIO_ASTRONOMICO, consultaGlosario, categoriaGlosario),
    [consultaGlosario, categoriaGlosario]
  );

  const limpiarBusqueda = () => {
    setConsultaGlosario('');
    setCategoriaGlosario('todas');
  };

  const infoSeccionGuia = obtenerConfiguracionSeccion('guia');

  return (
    <article className="space-y-6 pb-2" aria-labelledby={tituloGuiaId}>
      {/* Cabecera contextual compacta */}
      <header className="cabecera-seccion-limpia">
        <h1
          id={tituloGuiaId}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--texto-principal)] flex items-center gap-2"
        >
          <BookOpen className={`w-5 h-5 shrink-0 ${estilos.claseAcento}`} aria-hidden="true" />
          <span>Guía del Observatorio</span>
        </h1>
        <p className="text-xs sm:text-sm text-[var(--texto-secundario)]">
          {infoSeccionGuia.descripcionCorta}
        </p>
      </header>

      {/* Cabecera de introducción y selector de pestañas de la guía */}
      <div className={`p-5 md:p-6 rounded-2xl border hud-rejilla ${claseTarjeta}`}>
        <div className="flex flex-col gap-4">
          <p className="max-w-3xl text-sm leading-relaxed text-[var(--texto-secundario)]">
            Todo lo esencial para salir a mirar el cielo desde el primer minuto sin tecnicismos:
            una ruta rápida en 4 pasos, un diccionario astronómico con buscador instantáneo y el
            mapa claro de cuándo usar cada herramienta de {IDENTIDAD_MARCA.nombreVisible}.
          </p>

          <PestanaDeslizante
            opciones={opcionesPestanas}
            valorActivo={pestanaActiva}
            onChange={setPestanaActiva}
            ariaLabel="Secciones de la Guía del Observatorio"
            idPanelDestino={idPanelPestana}
            alturaTactilCompleta
            className="w-full sm:w-auto sm:self-start"
          />
        </div>
      </div>

      {/* Contenido de la pestaña activa */}
      <div id={idPanelPestana} role="tabpanel" className="space-y-6">
        {pestanaActiva === 'empieza' && (
          <div className="space-y-6">
            {/* Ruta guiada en 4 pasos */}
            <section
              aria-labelledby="titulo-ruta-4-pasos"
              className={`p-5 md:p-6 rounded-2xl border ${claseTarjeta}`}
            >
              <div className="mb-4 pb-3 border-b border-[var(--borde-sutil)]">
                <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                  Primera salida · Sin equipo previo
                </p>
                <h2
                  id="titulo-ruta-4-pasos"
                  className="font-display text-lg md:text-xl font-semibold text-[var(--texto-principal)] mt-0.5"
                >
                  Tu primera noche en 4 pasos
                </h2>
              </div>

              <RejillaEscalonada
                como="ol"
                inmediata
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {PASOS_PRINCIPIANTE.map(({ numero, titulo, resumen, consejo, Icono }) => (
                  <li
                    key={numero}
                    className="superficie-elevada rounded-xl p-4 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`grid place-items-center w-10 h-10 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] shrink-0 ${estilos.claseAcento}`}
                        aria-hidden="true"
                      >
                        <Icono className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                          Paso {numero}
                        </p>
                        <h3 className="font-display text-base font-semibold text-[var(--texto-principal)]">
                          {titulo}
                        </h3>
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--texto-principal)]">
                      {resumen}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--texto-secundario)] pt-1 border-t border-[var(--borde-sutil)]">
                      {consejo}
                    </p>
                  </li>
                ))}
              </RejillaEscalonada>
            </section>

            {/* Atajos de teclado y 3 temas visuales */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section
                aria-labelledby="titulo-atajos-guia"
                className={`p-5 md:p-6 rounded-2xl border ${claseTarjeta}`}
              >
                <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-[var(--borde-sutil)]">
                  <Keyboard className={`w-5 h-5 shrink-0 ${estilos.claseAcento}`} aria-hidden="true" />
                  <h2
                    id="titulo-atajos-guia"
                    className="font-display text-lg font-semibold text-[var(--texto-principal)]"
                  >
                    Atajos rápidos y navegación
                  </h2>
                </div>
                <p className="text-xs text-[var(--texto-secundario)] mb-3 leading-relaxed">
                  En escritorio puedes saltar entre las 4 secciones con las teclas{' '}
                  <span className="font-mono font-semibold text-[var(--texto-principal)]">1–4</span>{' '}
                  (fuera de buscadores). En móvil, usa la barra inferior táctil.
                </p>
                <dl className="space-y-2">
                  {ATAJOS_TECLADO.map(({ tecla, accion }) => (
                    <div
                      key={tecla}
                      className="superficie-elevada px-3 py-2 rounded-xl flex items-center justify-between gap-3"
                    >
                      <dt className="shrink-0">
                        <kbd className="dato-tabular font-mono text-xs font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--texto-principal)]">
                          {tecla}
                        </kbd>
                      </dt>
                      <dd className="text-xs text-[var(--texto-secundario)] text-right min-w-0 break-words">
                        {accion}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section
                aria-labelledby="titulo-temas-guia"
                className={`p-5 md:p-6 rounded-2xl border ${claseTarjeta}`}
              >
                <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-[var(--borde-sutil)]">
                  <Eye className={`w-5 h-5 shrink-0 ${estilos.claseAcento}`} aria-hidden="true" />
                  <h2
                    id="titulo-temas-guia"
                    className="font-display text-lg font-semibold text-[var(--texto-principal)]"
                  >
                    Los 3 temas en secuencia segura
                  </h2>
                </div>
                <p className="text-xs text-[var(--texto-secundario)] mb-3 leading-relaxed">
                  El botón de tema de la cabecera avanza en orden{' '}
                  <span className="font-mono font-semibold text-[var(--texto-principal)]">
                    Oscuro → Rojo → Claro
                  </span>{' '}
                  para que nunca recibas un destello blanco accidental en plena noche.
                </p>
                <div className="space-y-2.5">
                  {TEMAS_VISUALES.map(({ orden, nombre, uso }) => (
                    <div
                      key={orden}
                      className="superficie-elevada p-3 rounded-xl space-y-1"
                    >
                      <p className="text-xs font-display font-semibold text-[var(--texto-principal)] flex items-center justify-between gap-2">
                        <span>{nombre}</span>
                        <span className="etiqueta-telemetria text-[10px] text-[var(--acento-texto)]">
                          {orden}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--texto-secundario)] leading-relaxed">
                        {uso}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Consejos rápidos de campo y objetos fáciles */}
            <section
              aria-labelledby="titulo-primeros-objetos"
              className={`p-5 md:p-6 rounded-2xl border ${claseTarjeta}`}
            >
              <div className="flex items-center gap-2.5 mb-3">
                <Layers className={`w-5 h-5 shrink-0 ${estilos.claseAcento}`} aria-hidden="true" />
                <h2
                  id="titulo-primeros-objetos"
                  className="font-display text-base md:text-lg font-semibold text-[var(--texto-principal)]"
                >
                  Objetos fáciles para empezar y datos 100 % offline
                </h2>
              </div>
              <p className="text-sm text-[var(--texto-secundario)] leading-relaxed">
                Si es tu primera salida, apunta primero a la <strong>Luna</strong>,{' '}
                <strong>Júpiter</strong>, <strong>Saturno</strong>, las{' '}
                <strong>Pléyades (M45)</strong>, la <strong>Nebulosa de Orión (M42)</strong>, la{' '}
                <strong>Galaxia de Andrómeda (M31)</strong> o el{' '}
                <strong>Cúmulo de Hércules (M13)</strong>. Todo el catálogo (110 Messier, estrellas
                con color <span className="font-mono">B−V</span> y 88 constelaciones IAU), los
                cálculos con zona horaria IANA y tu copia de seguridad{' '}
                <span className="font-mono">.json</span> funcionan sin conexión.
              </p>
            </section>
          </div>
        )}

        {pestanaActiva === 'diccionario' && (
          <section
            aria-labelledby="titulo-diccionario-astronomico"
            className={`p-5 md:p-6 rounded-2xl border space-y-5 ${claseTarjeta}`}
          >
            <div className="flex flex-col gap-1">
              <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                Glosario práctico · {GLOSARIO_ASTRONOMICO.length} conceptos clave
              </p>
              <h2
                id="titulo-diccionario-astronomico"
                className="font-display text-lg md:text-xl font-semibold text-[var(--texto-principal)]"
              >
                Diccionario astronómico sin tecnicismos
              </h2>
            </div>

            {/* Buscador accesible y filtro por categoría */}
            <div className="space-y-3">
              <div className="relative flex items-center">
                <label htmlFor={idBuscador} className="sr-only">
                  Buscar término en el diccionario astronómico
                </label>
                <Search
                  className="w-4 h-4 absolute left-3.5 pointer-events-none text-[var(--texto-secundario)]"
                  aria-hidden="true"
                />
                <input
                  id={idBuscador}
                  type="search"
                  value={consultaGlosario}
                  onChange={(evento) => setConsultaGlosario(evento.target.value)}
                  placeholder="Buscar término: magnitud, eclipse, Bortle, star hopping, regla NPF…"
                  className={`foco-editorial w-full min-h-11 pl-10 pr-12 rounded-xl border text-sm transition-colors motion-reduce:transition-none ${estilos.claseInput}`}
                />
                {consultaGlosario.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConsultaGlosario('')}
                    aria-label="Limpiar texto de búsqueda"
                    className="foco-editorial absolute right-1 grid place-items-center min-w-11 min-h-11 rounded-lg text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] cursor-pointer transition-colors motion-reduce:transition-none"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Filtrar diccionario por categoría"
                  className="flex flex-wrap gap-2"
                >
                  {FILTROS_CATEGORIA.map(({ id, etiqueta }) => {
                    const activo = categoriaGlosario === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={activo}
                        onClick={() => setCategoriaGlosario(id)}
                        className={`foco-editorial inline-flex items-center justify-center min-h-11 px-3.5 rounded-full border text-xs whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${
                          activo ? estilos.clasePildoraActiva : estilos.clasePildoraInactiva
                        }`}
                      >
                        {etiqueta}
                      </button>
                    );
                  })}
                </div>

                <p className="dato-tabular font-mono text-xs text-[var(--texto-secundario)]">
                  {terminosFiltrados.length} de {GLOSARIO_ASTRONOMICO.length} términos
                </p>
              </div>
            </div>

            {/* Resultados o estado vacío */}
            {terminosFiltrados.length === 0 ? (
              <div
                role="status"
                className="superficie-elevada borde-fino rounded-2xl p-6 text-center space-y-3"
              >
                <p className="font-display text-base font-semibold text-[var(--texto-principal)]">
                  No encontramos ningún término para «{consultaGlosario.trim()}»
                </p>
                <p className="text-xs text-[var(--texto-secundario)] max-w-md mx-auto">
                  Prueba con palabras como «magnitud», «eclipse», «Bortle», «star hopping» o
                  «regla NPF», o cambia el filtro de categoría.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={limpiarBusqueda}
                    className={`foco-editorial inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border text-sm font-medium cursor-pointer transition-colors motion-reduce:transition-none ${estilos.claseBotonPrimario}`}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                    Limpiar búsqueda
                  </button>
                </div>
              </div>
            ) : (
              <RejillaEscalonada
                como="ul"
                inmediata
                moduloIndice={12}
                className="grid grid-cols-1 md:grid-cols-2 gap-4"
              >
                {terminosFiltrados.map((item) => (
                  <li
                    key={item.id}
                    className="superficie-elevada borde-fino rounded-xl p-4 flex flex-col justify-between gap-3 min-w-0"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <h3 className="font-display text-base font-semibold text-[var(--texto-principal)] min-w-0 break-words">
                          {item.termino}
                        </h3>
                        <span className="etiqueta-telemetria shrink-0 whitespace-nowrap text-[10px] px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] text-[var(--acento-texto)]">
                          {ETIQUETAS_CATEGORIA_GLOSARIO[item.categoria]}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--texto-secundario)]">
                        {item.resumenSimple}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div
                        className={`rounded-lg border p-3 text-xs leading-relaxed ${estilos.claseBloqueImpacto}`}
                      >
                        <p className="font-display font-semibold mb-0.5">
                          ¿En qué te afecta hoy?
                        </p>
                        <p className="opacity-90">{item.comoTeAfectaHoy}</p>
                      </div>
                      {item.ejemploPractico && (
                        <p className="text-xs text-[var(--texto-secundario)] leading-relaxed">
                          <strong className="text-[var(--texto-principal)]">Ejemplo:</strong>{' '}
                          {item.ejemploPractico}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </RejillaEscalonada>
            )}
          </section>
        )}

        {pestanaActiva === 'herramientas' && (
          <section
            aria-labelledby="titulo-mapa-herramientas"
            className={`p-5 md:p-6 rounded-2xl border space-y-5 ${claseTarjeta}`}
          >
            <div>
              <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                Mapa de módulos activos · 100 % offline
              </p>
              <h2
                id="titulo-mapa-herramientas"
                className="font-display text-lg md:text-xl font-semibold text-[var(--texto-principal)] mt-0.5"
              >
                Cuándo usar cada herramienta de {IDENTIDAD_MARCA.nombreVisible}
              </h2>
            </div>

            <RejillaEscalonada
              como="ul"
              inmediata
              className="grid grid-cols-1 md:grid-cols-2 gap-4"
            >
              {HERRAMIENTAS_CONSIDERA_ASTRO.map(({ id, nombre, donde, cuandoUsarla, clave, Icono }) => (
                <li
                  key={id}
                  className="superficie-elevada rounded-xl p-4 flex flex-col justify-between gap-3 min-w-0"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`grid place-items-center w-10 h-10 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] shrink-0 ${estilos.claseAcento}`}
                        aria-hidden="true"
                      >
                        <Icono className="w-5 h-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)] break-words">
                          {donde}
                        </p>
                        <h3 className="font-display text-base font-semibold text-[var(--texto-principal)] break-words">
                          {nombre}
                        </h3>
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed text-[var(--texto-secundario)]">
                      {cuandoUsarla}
                    </p>
                  </div>
                  <p className="dato-tabular font-mono text-[11px] pt-2 border-t border-[var(--borde-sutil)] text-[var(--acento-texto)]">
                    {clave}
                  </p>
                </li>
              ))}
            </RejillaEscalonada>
          </section>
        )}
      </div>

      {/* Bloque editorial discreto y siempre accesible: Comunidad ConSidera_astro */}
      <TarjetaSpotlight
        como="section"
        aria-labelledby={idComunidad}
        className={`p-5 md:p-6 rounded-2xl border ${claseTarjeta} ${estilos.claseTarjetaComunidad}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <p className={`etiqueta-telemetria text-[10px] ${estilos.claseAcento}`}>
              Comunidad · {COMUNIDAD_CONSIDERA_ASTRO.handlePrincipal}
            </p>
            <h2
              id={idComunidad}
              className="font-display text-lg md:text-xl font-semibold text-[var(--texto-principal)]"
            >
              Comunidad {COMUNIDAD_CONSIDERA_ASTRO.marca}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--texto-secundario)]">
              {COMUNIDAD_CONSIDERA_ASTRO.lema}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0 w-full lg:w-auto lg:min-w-[26rem] min-w-0">
            {COMUNIDAD_CONSIDERA_ASTRO.canales.map((canal) => (
              <a
                key={canal.id}
                href={canal.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir el canal de ${canal.nombre} de ${COMUNIDAD_CONSIDERA_ASTRO.marca} en una pestaña nueva`}
                className={`foco-editorial group min-w-0 flex flex-col justify-between gap-2.5 min-h-11 p-3.5 rounded-xl border transition-colors motion-reduce:transition-none ${estilos.claseEnlaceComunidad}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-display text-sm font-semibold">
                    <IconoPlataformaComunidad
                      plataforma={canal.id}
                      className={`w-4 h-4 shrink-0 ${estilos.claseAcento}`}
                    />
                    <span>{canal.nombre}</span>
                  </span>
                  <ExternalLink
                    className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </div>
                <p className="text-xs leading-relaxed text-[var(--texto-secundario)]">
                  {canal.descripcionCorta}
                </p>
                <span className={`font-mono text-[11px] font-semibold ${estilos.claseAcento}`}>
                  {canal.etiquetaBoton} · {canal.handle}
                </span>
              </a>
            ))}
          </div>
        </div>
      </TarjetaSpotlight>

      {/* Acciones finales */}
      <div
        className={`p-5 rounded-2xl border flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 ${claseTarjeta}`}
      >
        <p className="text-sm text-[var(--texto-secundario)]">
          ¿Listo para salir a observar? Vuelve al observatorio o prueba la Brújula 3D para
          orientarte.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={onVolver}
            className={`foco-editorial inline-flex items-center justify-center gap-2 px-4 min-h-11 rounded-xl border text-sm font-medium cursor-pointer transition-colors motion-reduce:transition-none ${estilos.claseBotonSecundario}`}
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Volver al Observatorio
          </button>
          <button
            type="button"
            onClick={onAbrirBrujula}
            aria-haspopup="dialog"
            className={`foco-editorial inline-flex items-center justify-center gap-2 px-4 min-h-11 rounded-xl border text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${estilos.claseBotonPrimario}`}
          >
            <Compass className="w-4 h-4 brujula-icono-animada" aria-hidden="true" />
            Probar Brújula 3D
          </button>
        </div>
      </div>
    </article>
  );
}

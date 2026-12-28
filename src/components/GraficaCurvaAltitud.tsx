import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as EventoTecladoReact,
  type PointerEvent as EventoPunteroReact,
} from 'react';
import { Clock, EyeOff, Moon, Sparkles } from 'lucide-react';
import { useSecuenciaCinetica } from '../hooks/useSecuenciaCinetica';
import type {
  DatosCurvaAltitudNocturna,
  PuntoCurvaAltitud,
  TemaVisual,
  VentanaOptimaAstro,
} from '../types/astronomy';
import { formatearDuracionVentana } from '../utils/astronomia/curvaAltitud';
import { calcularRetrasoEscalonado } from '../utils/movimientoCinetico';
import { AyudaGlosario } from './ui/AyudaGlosario';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';
import { TrazadoSvgAnimado } from './ui/TrazadoSvgAnimado';

type EstiloCapaCurvaCss = CSSProperties & Record<`--${string}`, string>;

export interface GraficaCurvaAltitudProps {
  /** Datos precalculados de la curva nocturna (memoizados por claveDiaCivil + ubicación + astroId) */
  datos: DatosCurvaAltitudNocturna;
  /** Tema visual activo ('oscuro' | 'claro' | 'rojo') */
  tema: TemaVisual;
  /** Instante UTC actual o de Time-Lapse para dibujar el marcador vertical sin recalcular la curva */
  instanteActualMs?: number;
  /** Variante más compacta para integrar dentro de tarjetas o listas */
  compacta?: boolean;
  /** Clases CSS opcionales para el contenedor */
  className?: string;
}

interface PaletaCurvaSVG {
  fondo: string;
  bandaDia: string;
  bandaCivil: string;
  bandaNautico: string;
  bandaAstronomico: string;
  bandaOptimaRelleno: string;
  bandaOptimaBorde: string;
  rejilla: string;
  horizonte: string;
  etiquetaEje: string;
  curvaAstro: string;
  rellenoAstroInicio: string;
  rellenoAstroFin: string;
  curvaLuna: string;
  puntoPicoRelleno: string;
  puntoPicoBorde: string;
  lineaActual: string;
  lineaInspeccion: string;
  puntoInspeccion: string;
  horizonteLocalRelleno: string;
  horizonteLocalLinea: string;
}

const PALETA_CURVA_POR_TEMA: Readonly<Record<TemaVisual, PaletaCurvaSVG>> = {
  oscuro: {
    fondo: '#020617',
    bandaDia: 'rgba(148, 163, 184, 0.14)',
    bandaCivil: 'rgba(56, 189, 248, 0.12)',
    bandaNautico: 'rgba(30, 64, 175, 0.18)',
    bandaAstronomico: 'rgba(2, 6, 23, 0.55)',
    bandaOptimaRelleno: 'rgba(16, 185, 129, 0.16)',
    bandaOptimaBorde: 'rgba(52, 211, 153, 0.65)',
    rejilla: 'rgba(148, 163, 184, 0.16)',
    horizonte: 'rgba(148, 163, 184, 0.42)',
    etiquetaEje: '#94a3b8',
    curvaAstro: '#38bdf8',
    rellenoAstroInicio: 'rgba(56, 189, 248, 0.24)',
    rellenoAstroFin: 'rgba(56, 189, 248, 0.01)',
    curvaLuna: '#fbbf24',
    puntoPicoRelleno: '#34d399',
    puntoPicoBorde: '#020617',
    lineaActual: '#f472b6',
    lineaInspeccion: 'rgba(226, 232, 240, 0.72)',
    puntoInspeccion: '#e2e8f0',
    horizonteLocalRelleno: 'rgba(100, 116, 139, 0.34)',
    horizonteLocalLinea: '#94a3b8',
  },
  claro: {
    fondo: '#f8fafc',
    bandaDia: 'rgba(251, 191, 36, 0.16)',
    bandaCivil: 'rgba(56, 189, 248, 0.14)',
    bandaNautico: 'rgba(37, 99, 235, 0.11)',
    bandaAstronomico: 'rgba(15, 23, 42, 0.07)',
    bandaOptimaRelleno: 'rgba(16, 185, 129, 0.16)',
    bandaOptimaBorde: 'rgba(5, 150, 105, 0.65)',
    rejilla: 'rgba(15, 23, 42, 0.12)',
    horizonte: 'rgba(15, 23, 42, 0.36)',
    etiquetaEje: '#475569',
    curvaAstro: '#0284c7',
    rellenoAstroInicio: 'rgba(2, 132, 199, 0.2)',
    rellenoAstroFin: 'rgba(2, 132, 199, 0.01)',
    curvaLuna: '#d97706',
    puntoPicoRelleno: '#059669',
    puntoPicoBorde: '#f8fafc',
    lineaActual: '#e11d48',
    lineaInspeccion: 'rgba(15, 23, 42, 0.6)',
    puntoInspeccion: '#0f172a',
    horizonteLocalRelleno: 'rgba(71, 85, 105, 0.22)',
    horizonteLocalLinea: '#475569',
  },
  // Blindaje estricto de visión nocturna: fondo #000000 y solo espectro rojo puro
  rojo: {
    fondo: '#000000',
    bandaDia: 'rgba(153, 27, 27, 0.24)',
    bandaCivil: 'rgba(153, 27, 27, 0.16)',
    bandaNautico: 'rgba(69, 10, 10, 0.42)',
    bandaAstronomico: '#000000',
    bandaOptimaRelleno: 'rgba(220, 38, 38, 0.2)',
    bandaOptimaBorde: '#ef4444',
    rejilla: 'rgba(153, 27, 27, 0.35)',
    horizonte: '#991b1b',
    etiquetaEje: '#dc2626',
    curvaAstro: '#ef4444',
    rellenoAstroInicio: 'rgba(239, 68, 68, 0.24)',
    rellenoAstroFin: 'rgba(69, 10, 10, 0.02)',
    curvaLuna: '#991b1b',
    puntoPicoRelleno: '#ef4444',
    puntoPicoBorde: '#000000',
    lineaActual: '#dc2626',
    lineaInspeccion: '#ef4444',
    puntoInspeccion: '#ef4444',
    horizonteLocalRelleno: 'rgba(69, 10, 10, 0.72)',
    horizonteLocalLinea: '#991b1b',
  },
};

const ANCHO_VIEWBOX = 640;
const ALTO_VIEWBOX = 228;
const MARGEN_IZQ = 38;
const MARGEN_DER = 14;
const MARGEN_SUP = 16;
const MARGEN_INF = 32;
const ANCHO_PLOT = ANCHO_VIEWBOX - MARGEN_IZQ - MARGEN_DER;
const ALTO_PLOT = ALTO_VIEWBOX - MARGEN_SUP - MARGEN_INF;
const MARCAS_ALTITUD = [0, 30, 60, 90] as const;

type FaseCieloBanda = 'dia' | 'civil' | 'nautico' | 'astronomico';

function clasificarFaseCielo(altitudSolDeg: number): FaseCieloBanda {
  if (altitudSolDeg <= -18) return 'astronomico';
  if (altitudSolDeg <= -12) return 'nautico';
  if (altitudSolDeg <= -6) return 'civil';
  return 'dia';
}

function describirEstadoCielo(altitudSolDeg: number): string {
  if (altitudSolDeg <= -18) return 'Noche astronómica';
  if (altitudSolDeg <= -12) return 'Crepúsculo náutico';
  if (altitudSolDeg <= -6) return 'Crepúsculo civil';
  if (altitudSolDeg <= 0) return 'Crepúsculo solar';
  return 'Día';
}

function describirPenalizacionLunar(
  nivel: VentanaOptimaAstro['penalizacionLunar']
): string {
  switch (nivel) {
    case 'nula':
      return 'Sin interferencia lunar';
    case 'baja':
      return 'Interferencia lunar baja';
    case 'moderada':
      return 'Interferencia lunar moderada';
    case 'alta':
      return 'Interferencia lunar alta';
  }
}

function obtenerClasesInsigniaLuna(
  tema: TemaVisual,
  nivel: VentanaOptimaAstro['penalizacionLunar']
): string {
  if (tema === 'rojo') {
    if (nivel === 'nula') return 'border-red-600 bg-red-950/60 text-[#ef4444]';
    if (nivel === 'baja') return 'border-red-700 bg-red-950/40 text-[#ef4444]';
    if (nivel === 'moderada') return 'border-red-800 bg-red-950/30 text-[#dc2626]';
    return 'border-red-600 bg-[#450a0a] text-[#ef4444]';
  }
  if (tema === 'claro') {
    if (nivel === 'nula') return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    if (nivel === 'baja') return 'border-sky-300 bg-sky-50 text-sky-900';
    if (nivel === 'moderada') return 'border-amber-300 bg-amber-50 text-amber-900';
    return 'border-rose-300 bg-rose-50 text-rose-900';
  }
  if (nivel === 'nula') return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
  if (nivel === 'baja') return 'border-sky-500/40 bg-sky-500/15 text-sky-200';
  if (nivel === 'moderada') return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
  return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
}

/** Superficie secundaria editorial unificada (tokens de `index.css`) con color de texto por tema. */
function obtenerClasesTarjetaInterna(tema: TemaVisual): string {
  if (tema === 'rojo') return 'superficie-editorial text-[#ef4444]';
  if (tema === 'claro') return 'superficie-editorial text-slate-900';
  return 'superficie-editorial text-slate-100';
}

function obtenerClasesTextoSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-[#dc2626]';
  if (tema === 'claro') return 'text-slate-600';
  return 'text-slate-400';
}

/** Foco interior por tokens (`--anillo-foco` / `--anillo-foco-halo`) para el SVG enmarcado y navegable por teclado. */
const CLASE_FOCO_GRAFICA = 'foco-editorial-interno';

function obtenerClasesMarcoGrafica(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'borde-editorial-fuerte marco-foco-editorial';
  }
  return 'borde-editorial marco-foco-editorial';
}

function mapearAltitudAY(altitudDeg: number): number {
  const clamped = Math.max(-15, Math.min(90, altitudDeg));
  const fraccion = clamped / 90;
  return MARGEN_SUP + ALTO_PLOT * (1 - fraccion);
}

function construirRutaPolyline(
  puntos: ReadonlyArray<PuntoCurvaAltitud>,
  inicioMs: number,
  duracionMs: number,
  selector: (p: PuntoCurvaAltitud) => number
): string {
  if (puntos.length === 0 || duracionMs <= 0) return '';
  return puntos
    .map((p, idx) => {
      const x = MARGEN_IZQ + ((p.instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
      const y = mapearAltitudAY(selector(p));
      return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

function construirRutaAreaHorizonteLocal(
  puntos: ReadonlyArray<PuntoCurvaAltitud>,
  inicioMs: number,
  duracionMs: number
): string {
  if (puntos.length < 2 || duracionMs <= 0) return '';
  const yHorizonte = MARGEN_SUP + ALTO_PLOT;
  const segmentos = puntos.map((p, idx) => {
    const x = MARGEN_IZQ + ((p.instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
    const altH =
      typeof p.altitudHorizonteGrados === 'number' && Number.isFinite(p.altitudHorizonteGrados)
        ? Math.max(0, p.altitudHorizonteGrados)
        : 0;
    const y = mapearAltitudAY(altH);
    return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const xFin =
    MARGEN_IZQ + ((puntos[puntos.length - 1].instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
  const xInicio = MARGEN_IZQ + ((puntos[0].instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
  return `${segmentos.join(' ')} L${xFin.toFixed(1)},${yHorizonte.toFixed(1)} L${xInicio.toFixed(1)},${yHorizonte.toFixed(1)} Z`;
}

function construirRutaArea(
  puntos: ReadonlyArray<PuntoCurvaAltitud>,
  inicioMs: number,
  duracionMs: number
): string {
  if (puntos.length < 2 || duracionMs <= 0) return '';
  const yHorizonte = MARGEN_SUP + ALTO_PLOT;
  const segmentos = puntos.map((p, idx) => {
    const x = MARGEN_IZQ + ((p.instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
    const y = mapearAltitudAY(Math.max(0, p.altitudAstroDeg));
    return `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const xFin =
    MARGEN_IZQ + ((puntos[puntos.length - 1].instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
  const xInicio = MARGEN_IZQ + ((puntos[0].instanteMs - inicioMs) / duracionMs) * ANCHO_PLOT;
  return `${segmentos.join(' ')} L${xFin.toFixed(1)},${yHorizonte.toFixed(1)} L${xInicio.toFixed(1)},${yHorizonte.toFixed(1)} Z`;
}

/**
 * Gráfica SVG pura, ligera y accesible que muestra la curva horaria de altitud
 * nocturna de un astro, la trayectoria lunar secundaria, las franjas de crepúsculo
 * y la ventana óptima de observación en la zona horaria IANA del observatorio.
 */
export function GraficaCurvaAltitud({
  datos,
  tema,
  instanteActualMs,
  compacta = false,
  className = '',
}: Readonly<GraficaCurvaAltitudProps>) {
  const idUnico = useId();
  const idClipPlot = `clip-curva-${idUnico}`;
  const idGradAstro = `grad-astro-${idUnico}`;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [indiceInspeccion, setIndiceInspeccion] = useState<number | null>(null);
  const { activa: secuenciaActiva, movimientoReducido } = useSecuenciaCinetica(svgRef, {
    inmediata: true,
  });

  const paleta = PALETA_CURVA_POR_TEMA[tema];
  const { puntos, ventanaOptima, nombreAstro, esCircumpolar, nuncaCulminaSobreHorizonte } = datos;
  // Clave estable por astro + día civil IANA: la coreografía se reinicia solo al cambiar
  // de astro o fecha, nunca cuando avanza el reloj por segundo del Time-Lapse.
  const claveCoreografia = `${datos.astroId}-${datos.claveDiaCivil}`;
  const retrasoCurvaAstroMs = calcularRetrasoEscalonado({
    indice: 0,
    inicioMs: 120,
    pasoMs: 160,
    maximoMs: 360,
  });
  const retrasoCurvaLunaMs = calcularRetrasoEscalonado({
    indice: 1,
    inicioMs: 120,
    pasoMs: 160,
    maximoMs: 360,
  });
  const retrasoVentanaOptimaMs = calcularRetrasoEscalonado({
    indice: 2,
    inicioMs: 120,
    pasoMs: 160,
    maximoMs: 460,
  });
  const claseCapaSutil =
    !movimientoReducido && secuenciaActiva
      ? 'curva-capa-sutil curva-capa-sutil-activa'
      : 'curva-capa-sutil';
  const crearEstiloCapaSutil = (retrasoMs: number, duracionMs: number): EstiloCapaCurvaCss => ({
    '--retraso-capa': `${movimientoReducido ? 0 : retrasoMs}ms`,
    '--duracion-capa': `${movimientoReducido ? 0 : duracionMs}ms`,
  });
  const esLunaPropia =
    datos.astroId.trim().toLowerCase() === 'moon' ||
    datos.astroId.trim().toLowerCase() === 'luna';

  const inicioMs = puntos.length > 0 ? puntos[0].instanteMs : 0;
  const finMs = puntos.length > 0 ? puntos[puntos.length - 1].instanteMs : 0;
  const duracionMs = Math.max(1, finMs - inicioMs);

  const mapearMsAX = useCallback(
    (ms: number) => {
      const fraccion = Math.max(0, Math.min(1, (ms - inicioMs) / duracionMs));
      return MARGEN_IZQ + fraccion * ANCHO_PLOT;
    },
    [inicioMs, duracionMs]
  );

  // Franjas de crepúsculo agrupadas a partir de la altitud solar en cada paso (robusto en latitudes altas)
  const bandasCielo = useMemo(() => {
    if (puntos.length < 2) return [];
    const resultado: Array<{ fase: FaseCieloBanda; xInicio: number; ancho: number }> = [];
    let faseActual = clasificarFaseCielo(puntos[0].altitudSolDeg);
    let inicioBandaMs = puntos[0].instanteMs;

    for (let i = 1; i < puntos.length; i += 1) {
      const fase = clasificarFaseCielo(puntos[i].altitudSolDeg);
      if (fase !== faseActual) {
        const x1 = mapearMsAX(inicioBandaMs);
        const x2 = mapearMsAX(puntos[i].instanteMs);
        resultado.push({ fase: faseActual, xInicio: x1, ancho: Math.max(0, x2 - x1) });
        faseActual = fase;
        inicioBandaMs = puntos[i].instanteMs;
      }
    }

    const x1 = mapearMsAX(inicioBandaMs);
    const x2 = mapearMsAX(finMs);
    resultado.push({ fase: faseActual, xInicio: x1, ancho: Math.max(0, x2 - x1) });
    return resultado;
  }, [puntos, finMs, mapearMsAX]);

  const rutaAstro = useMemo(
    () => construirRutaPolyline(puntos, inicioMs, duracionMs, (p) => p.altitudAstroDeg),
    [puntos, inicioMs, duracionMs]
  );

  const rutaAreaAstro = useMemo(
    () => construirRutaArea(puntos, inicioMs, duracionMs),
    [puntos, inicioMs, duracionMs]
  );

  const rutaLuna = useMemo(
    () =>
      esLunaPropia
        ? ''
        : construirRutaPolyline(puntos, inicioMs, duracionMs, (p) => p.altitudLunaDeg),
    [puntos, inicioMs, duracionMs, esLunaPropia]
  );

  const tieneHorizonteLocal = useMemo(
    () =>
      puntos.some(
        (p) =>
          typeof p.altitudHorizonteGrados === 'number' &&
          Number.isFinite(p.altitudHorizonteGrados) &&
          p.altitudHorizonteGrados > 0
      ),
    [puntos]
  );

  const rutaLineaHorizonteLocal = useMemo(
    () =>
      tieneHorizonteLocal
        ? construirRutaPolyline(puntos, inicioMs, duracionMs, (p) =>
            typeof p.altitudHorizonteGrados === 'number' &&
            Number.isFinite(p.altitudHorizonteGrados)
              ? Math.max(0, p.altitudHorizonteGrados)
              : 0
          )
        : '',
    [tieneHorizonteLocal, puntos, inicioMs, duracionMs]
  );

  const rutaAreaHorizonteLocal = useMemo(
    () =>
      tieneHorizonteLocal
        ? construirRutaAreaHorizonteLocal(puntos, inicioMs, duracionMs)
        : '',
    [tieneHorizonteLocal, puntos, inicioMs, duracionMs]
  );

  // Marcas horarias cada ~2 horas en punto en zona IANA
  const marcasHorarias = useMemo(() => {
    if (puntos.length === 0) return [];
    const marcas: Array<{ x: number; etiqueta: string; key: number }> = [];
    let ultimaX = -Infinity;
    for (let i = 0; i < puntos.length; i += 1) {
      const p = puntos[i];
      const esExtremo = i === 0 || i === puntos.length - 1;
      const esHoraExacta = p.horaLocalTexto.endsWith(':00');
      const x = mapearMsAX(p.instanteMs);
      if ((esHoraExacta && x - ultimaX >= 68) || (esExtremo && x - ultimaX >= 48)) {
        marcas.push({ x, etiqueta: p.horaLocalTexto, key: p.instanteMs });
        ultimaX = x;
      }
    }
    return marcas;
  }, [puntos, mapearMsAX]);

  // Punto de pico global (o dentro de la ventana óptima si existe)
  const puntoPico = useMemo(() => {
    if (puntos.length === 0 || nuncaCulminaSobreHorizonte) return null;
    let mejor = puntos[0];
    for (let i = 1; i < puntos.length; i += 1) {
      if (puntos[i].altitudAstroDeg > mejor.altitudAstroDeg) {
        mejor = puntos[i];
      }
    }
    return mejor.altitudAstroDeg > 0 ? mejor : null;
  }, [puntos, nuncaCulminaSobreHorizonte]);

  // Posición X de la línea vertical "hora actual" (sin recalcular la curva)
  const xHoraActual =
    typeof instanteActualMs === 'number' &&
    Number.isFinite(instanteActualMs) &&
    puntos.length > 1 &&
    instanteActualMs >= inicioMs &&
    instanteActualMs <= finMs
      ? mapearMsAX(instanteActualMs)
      : null;

  // Índice mostrado en el readout: el inspeccionado por el usuario o, en reposo, el pico
  const indiceValidoInspeccion =
    indiceInspeccion !== null && indiceInspeccion >= 0 && indiceInspeccion < puntos.length
      ? indiceInspeccion
      : null;

  const puntoActivo =
    indiceValidoInspeccion !== null ? puntos[indiceValidoInspeccion] : puntoPico;

  const actualizarInspeccionPorClienteX = useCallback(
    (clientX: number) => {
      const svg = svgRef.current;
      if (!svg || puntos.length === 0) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const xViewBox = ((clientX - rect.left) / rect.width) * ANCHO_VIEWBOX;
      const fraccion = Math.max(0, Math.min(1, (xViewBox - MARGEN_IZQ) / ANCHO_PLOT));
      const idx = Math.round(fraccion * (puntos.length - 1));
      setIndiceInspeccion(idx);
    },
    [puntos.length]
  );

  const manejarMovimientoPuntero = (evento: EventoPunteroReact<SVGSVGElement>) => {
    actualizarInspeccionPorClienteX(evento.clientX);
  };

  const manejarTecladoGrafica = (evento: EventoTecladoReact<SVGSVGElement>) => {
    if (puntos.length === 0) return;
    const base =
      indiceValidoInspeccion !== null
        ? indiceValidoInspeccion
        : puntoPico
          ? Math.max(0, puntos.indexOf(puntoPico))
          : 0;

    if (evento.key === 'ArrowRight') {
      evento.preventDefault();
      setIndiceInspeccion(Math.min(puntos.length - 1, base + 1));
    } else if (evento.key === 'ArrowLeft') {
      evento.preventDefault();
      setIndiceInspeccion(Math.max(0, base - 1));
    } else if (evento.key === 'Home') {
      evento.preventDefault();
      setIndiceInspeccion(0);
    } else if (evento.key === 'End') {
      evento.preventDefault();
      setIndiceInspeccion(puntos.length - 1);
    } else if (evento.key === 'Escape') {
      setIndiceInspeccion(null);
    }
  };

  const resumenAccesible = useMemo(() => {
    if (puntos.length === 0) {
      return `Sin datos de curva nocturna disponibles para ${nombreAstro}.`;
    }
    if (nuncaCulminaSobreHorizonte) {
      return `${nombreAstro} permanece bajo el horizonte durante toda la noche desde esta ubicación.`;
    }
    const notaHorizonte = tieneHorizonteLocal
      ? ' Incluye perfil de horizonte local con obstáculos.'
      : '';
    if (ventanaOptima) {
      return `Curva nocturna de ${nombreAstro}. Ventana óptima de ${ventanaOptima.horaInicioTexto} a ${ventanaOptima.horaFinTexto} (${formatearDuracionVentana(ventanaOptima.duracionMinutos)}), con altitud máxima de ${ventanaOptima.altitudMaximaDeg}° a las ${ventanaOptima.horaPicoTexto}. ${describirPenalizacionLunar(ventanaOptima.penalizacionLunar)}.${notaHorizonte}`;
    }
    return `Curva nocturna de ${nombreAstro}. ${
      puntoPico
        ? `Altitud máxima de ${puntoPico.altitudAstroDeg}° a las ${puntoPico.horaLocalTexto}, sin alcanzar altura óptima durante las horas oscuras.`
        : 'Sin ventana óptima esta noche.'
    }${notaHorizonte}`;
  }, [
    puntos.length,
    nombreAstro,
    nuncaCulminaSobreHorizonte,
    tieneHorizonteLocal,
    ventanaOptima,
    puntoPico,
  ]);

  if (puntos.length === 0) {
    return null;
  }

  const colorBanda = (fase: FaseCieloBanda): string => {
    switch (fase) {
      case 'dia':
        return paleta.bandaDia;
      case 'civil':
        return paleta.bandaCivil;
      case 'nautico':
        return paleta.bandaNautico;
      case 'astronomico':
        return paleta.bandaAstronomico;
    }
  };

  return (
    <TarjetaSpotlight
      como="section"
      desactivarSpotlight={compacta}
      aria-label={`Curva horaria de altitud nocturna de ${nombreAstro}`}
      className={`${compacta ? 'p-3 space-y-2.5' : 'p-3.5 sm:p-4 space-y-3'} ${obtenerClasesTarjetaInterna(
        tema
      )} ${className}`}
    >
      {/* Resumen de ventana óptima */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          {nuncaCulminaSobreHorizonte ? (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium">
              <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>No supera el horizonte desde esta ubicación esta noche</span>
            </p>
          ) : ventanaOptima ? (
            <>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Ventana óptima:</span>
                </span>
                <span className="dato-tabular font-mono font-bold">
                  {ventanaOptima.horaInicioTexto} – {ventanaOptima.horaFinTexto}
                </span>
                <span className={`dato-tabular text-[11px] ${obtenerClasesTextoSecundario(tema)}`}>
                  ({formatearDuracionVentana(ventanaOptima.duracionMinutos)})
                </span>
              </div>
              <p className={`dato-tabular text-[11px] flex flex-wrap items-center gap-1 ${obtenerClasesTextoSecundario(tema)}`}>
                <span>
                  Pico: <strong className="font-mono">{ventanaOptima.altitudMaximaDeg.toFixed(1)}°</strong> a las{' '}
                  <strong className="font-mono">{ventanaOptima.horaPicoTexto}</strong>
                </span>
                <AyudaGlosario
                  terminoId="culminacion"
                  alineacion="inicio"
                  etiquetaAria="Ayuda sobre culminación"
                />
              </p>
            </>
          ) : (
            <p className={`text-xs flex flex-wrap items-center gap-1 ${obtenerClasesTextoSecundario(tema)}`}>
              <span>
                {puntoPico
                  ? `Culmina a ${puntoPico.altitudAstroDeg.toFixed(1)}° (${puntoPico.horaLocalTexto}), sin ventana óptima (≥ 10°) en horas oscuras.`
                  : 'Sin ventana óptima de observación esta noche.'}
              </span>
              <AyudaGlosario
                terminoId="culminacion"
                alineacion="inicio"
                etiquetaAria="Ayuda sobre culminación"
              />
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <AyudaGlosario
            terminoId="crepusculo-y-filtro-rojo"
            alineacion="fin"
            etiquetaAria="Ayuda sobre crepúsculo astronómico"
          />
          {esCircumpolar && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${obtenerClasesInsigniaLuna(
                tema,
                'baja'
              )}`}
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              Circumpolar
            </span>
          )}
          {ventanaOptima && !esLunaPropia && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${obtenerClasesInsigniaLuna(
                tema,
                ventanaOptima.penalizacionLunar
              )}`}
            >
              <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
              {describirPenalizacionLunar(ventanaOptima.penalizacionLunar)}
            </span>
          )}
        </div>
      </div>

      {/* Gráfica SVG interactiva */}
      <div
        className={`relative rounded-lg overflow-hidden border transition-colors motion-reduce:transition-none ${obtenerClasesMarcoGrafica(
          tema
        )}`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${ANCHO_VIEWBOX} ${ALTO_VIEWBOX}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          tabIndex={0}
          aria-label={resumenAccesible}
          onPointerMove={manejarMovimientoPuntero}
          onPointerDown={manejarMovimientoPuntero}
          onPointerLeave={() => setIndiceInspeccion(null)}
          onKeyDown={manejarTecladoGrafica}
          className={`w-full h-auto min-h-11 block select-none touch-none cursor-crosshair ${CLASE_FOCO_GRAFICA}`}
          style={{ backgroundColor: paleta.fondo }}
        >
          <defs>
            <clipPath id={idClipPlot}>
              <rect x={MARGEN_IZQ} y={MARGEN_SUP} width={ANCHO_PLOT} height={ALTO_PLOT} />
            </clipPath>
            <linearGradient id={idGradAstro} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={paleta.rellenoAstroInicio} />
              <stop offset="100%" stopColor={paleta.rellenoAstroFin} />
            </linearGradient>
          </defs>

          {/* Coreografía secuencial (solo se reinicia al montar o cambiar de astro/claveDiaCivil) */}
          <g key={claveCoreografia} data-coreografia-curva={claveCoreografia}>
            {/* 1. Franjas de crepúsculo civil, náutico y noche astronómica */}
            <g
              clipPath={`url(#${idClipPlot})`}
              className={claseCapaSutil}
              style={crearEstiloCapaSutil(0, 320)}
              data-capa-curva="crepusculo"
              data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
            >
              {bandasCielo.map((banda, idx) => (
                <rect
                  key={`${banda.fase}-${idx}`}
                  x={banda.xInicio}
                  y={MARGEN_SUP}
                  width={banda.ancho}
                  height={ALTO_PLOT}
                  fill={colorBanda(banda.fase)}
                />
              ))}
            </g>

            {/* 1b. Rejilla horizontal 0°–90° dibujada con escalonado sutil */}
            {MARCAS_ALTITUD.map((altDeg, indiceMarca) => {
              const y = mapearAltitudAY(altDeg);
              const esHorizonte = altDeg === 0;
              const retrasoLinea = calcularRetrasoEscalonado({
                indice: indiceMarca,
                inicioMs: 20,
                pasoMs: 32,
                maximoMs: 140,
              });
              return (
                <g key={altDeg}>
                  <TrazadoSvgAnimado
                    forma="line"
                    x1={MARGEN_IZQ}
                    y1={y}
                    x2={MARGEN_IZQ + ANCHO_PLOT}
                    y2={y}
                    stroke={esHorizonte ? paleta.horizonte : paleta.rejilla}
                    strokeWidth={esHorizonte ? 1.25 : 0.9}
                    strokeLinecap="butt"
                    retrasoMs={retrasoLinea}
                    duracionMs={420}
                    activo={secuenciaActiva}
                    movimientoReducido={movimientoReducido}
                    dataTrazo={`rejilla-${altDeg}`}
                  />
                  <text
                    x={MARGEN_IZQ - 6}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize="10"
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={paleta.etiquetaEje}
                  >
                    {altDeg}°
                  </text>
                </g>
              );
            })}

            {/* Marcas horarias eje X en zona IANA */}
            {marcasHorarias.map((marca) => (
              <g key={marca.key}>
                <line
                  x1={marca.x}
                  y1={MARGEN_SUP + ALTO_PLOT}
                  x2={marca.x}
                  y2={MARGEN_SUP + ALTO_PLOT + 4}
                  stroke={paleta.horizonte}
                  strokeWidth={1}
                />
                <text
                  x={marca.x}
                  y={MARGEN_SUP + ALTO_PLOT + 17}
                  textAnchor="middle"
                  fontSize="10"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  fill={paleta.etiquetaEje}
                >
                  {marca.etiqueta}
                </text>
              </g>
            ))}

            {/* 2, 3 y 4. Curvas recortadas al plano sobre el horizonte (0°–90°) y ventana óptima */}
            <g clipPath={`url(#${idClipPlot})`}>
              {/* 4. Resaltado suave de la banda de ventana óptima */}
              {ventanaOptima && (
                <g data-capa-curva="ventana-optima">
                  <rect
                    x={mapearMsAX(ventanaOptima.inicioMs)}
                    y={MARGEN_SUP}
                    width={Math.max(
                      4,
                      mapearMsAX(ventanaOptima.finMs) - mapearMsAX(ventanaOptima.inicioMs)
                    )}
                    height={ALTO_PLOT}
                    fill={paleta.bandaOptimaRelleno}
                    className={claseCapaSutil}
                    style={crearEstiloCapaSutil(retrasoVentanaOptimaMs, 420)}
                    data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
                  />
                  <TrazadoSvgAnimado
                    forma="line"
                    x1={mapearMsAX(ventanaOptima.inicioMs)}
                    y1={MARGEN_SUP + 1}
                    x2={Math.max(
                      mapearMsAX(ventanaOptima.inicioMs) + 4,
                      mapearMsAX(ventanaOptima.finMs)
                    )}
                    y2={MARGEN_SUP + 1}
                    stroke={paleta.bandaOptimaBorde}
                    strokeWidth={2.5}
                    strokeLinecap="butt"
                    retrasoMs={retrasoVentanaOptimaMs + 20}
                    duracionMs={460}
                    activo={secuenciaActiva}
                    movimientoReducido={movimientoReducido}
                    dataTrazo="ventana-optima"
                  />
                </g>
              )}

              {/* Relleno suave bajo la curva del astro */}
              {rutaAreaAstro && !nuncaCulminaSobreHorizonte && (
                <path
                  d={rutaAreaAstro}
                  fill={`url(#${idGradAstro})`}
                  className={claseCapaSutil}
                  style={crearEstiloCapaSutil(retrasoCurvaAstroMs + 140, 460)}
                  data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
                />
              )}

              {/* Silueta de obstáculo del horizonte local calculada sobre las muestras reales */}
              {tieneHorizonteLocal && rutaAreaHorizonteLocal && rutaLineaHorizonteLocal && (
                <g data-capa-curva="horizonte-local">
                  <path
                    d={rutaAreaHorizonteLocal}
                    fill={paleta.horizonteLocalRelleno}
                  />
                  <path
                    d={rutaLineaHorizonteLocal}
                    fill="none"
                    stroke={paleta.horizonteLocalLinea}
                    strokeWidth={1.35}
                    strokeDasharray="4 3"
                    strokeLinejoin="round"
                  />
                </g>
              )}

              {/* 3. Curva secundaria de la Luna con ligero desfase */}
              {rutaLuna && (
                <TrazadoSvgAnimado
                  forma="path"
                  d={rutaLuna}
                  stroke={paleta.curvaLuna}
                  strokeWidth={1.5}
                  strokeOpacity={0.85}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  retrasoMs={retrasoCurvaLunaMs}
                  duracionMs={680}
                  activo={secuenciaActiva}
                  movimientoReducido={movimientoReducido}
                  dataTrazo="curva-luna"
                />
              )}

              {/* 2. Curva principal continua del astro dibujada progresivamente (1 -> 0) */}
              {rutaAstro && (
                <TrazadoSvgAnimado
                  forma="path"
                  d={rutaAstro}
                  stroke={paleta.curvaAstro}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  retrasoMs={retrasoCurvaAstroMs}
                  duracionMs={760}
                  activo={secuenciaActiva}
                  movimientoReducido={movimientoReducido}
                  dataTrazo="curva-astro"
                />
              )}

              {/* Punto resaltado de culminación (pico) */}
              {puntoPico && (
                <circle
                  cx={mapearMsAX(puntoPico.instanteMs)}
                  cy={mapearAltitudAY(puntoPico.altitudAstroDeg)}
                  r={4.2}
                  fill={paleta.puntoPicoRelleno}
                  stroke={paleta.puntoPicoBorde}
                  strokeWidth={1.6}
                  className={claseCapaSutil}
                  style={crearEstiloCapaSutil(retrasoCurvaAstroMs + 380, 260)}
                  data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
                />
              )}
            </g>
          </g>

          {/* Capa independiente de tiempo real e inspección (nunca reinicia la coreografía) */}
          <g clipPath={`url(#${idClipPlot})`} data-capa-tiempo-real="true">
            {/* Línea vertical de hora actual / Time-Lapse */}
            {xHoraActual !== null && (
              <line
                x1={xHoraActual}
                y1={MARGEN_SUP}
                x2={xHoraActual}
                y2={MARGEN_SUP + ALTO_PLOT}
                stroke={paleta.lineaActual}
                strokeWidth={1.35}
                strokeDasharray="3 3"
                data-marcador-hora-actual="true"
              />
            )}

            {/* Indicador interactivo de inspección */}
            {indiceValidoInspeccion !== null && puntoActivo && (
              <g data-indicador-inspeccion="true">
                <line
                  x1={mapearMsAX(puntoActivo.instanteMs)}
                  y1={MARGEN_SUP}
                  x2={mapearMsAX(puntoActivo.instanteMs)}
                  y2={MARGEN_SUP + ALTO_PLOT}
                  stroke={paleta.lineaInspeccion}
                  strokeWidth={1.1}
                />
                {puntoActivo.altitudAstroDeg >= 0 && (
                  <circle
                    cx={mapearMsAX(puntoActivo.instanteMs)}
                    cy={mapearAltitudAY(puntoActivo.altitudAstroDeg)}
                    r={4.5}
                    fill={paleta.puntoInspeccion}
                    stroke={paleta.curvaAstro}
                    strokeWidth={2}
                  />
                )}
              </g>
            )}
          </g>
        </svg>

        {/* Resumen accesible para lectores de pantalla */}
        <p className="sr-only">{resumenAccesible}</p>
      </div>

      {/* Readout tabular compacto + leyenda */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] min-w-0">
        {puntoActivo ? (
          <div className="dato-tabular flex flex-wrap items-center gap-x-3 gap-y-1 font-mono">
            <span>
              <span className={obtenerClasesTextoSecundario(tema)}>
                {indiceValidoInspeccion !== null ? 'Hora ' : 'Pico '}
              </span>
              <strong>{puntoActivo.horaLocalTexto}</strong>
            </span>
            <span>
              <span className={obtenerClasesTextoSecundario(tema)}>Alt astro </span>
              <strong>
                {puntoActivo.altitudAstroDeg > 0
                  ? `${puntoActivo.altitudAstroDeg.toFixed(1)}°`
                  : 'Bajo horiz.'}
              </strong>
            </span>
            {!esLunaPropia && (
              <span>
                <span className={obtenerClasesTextoSecundario(tema)}>Alt Luna </span>
                <strong>
                  {puntoActivo.altitudLunaDeg > 0
                    ? `${puntoActivo.altitudLunaDeg.toFixed(1)}°`
                    : 'Bajo horiz.'}
                </strong>
              </span>
            )}
            {tieneHorizonteLocal &&
              typeof puntoActivo.altitudHorizonteGrados === 'number' &&
              puntoActivo.altitudHorizonteGrados > 0 && (
                <span>
                  <span className={obtenerClasesTextoSecundario(tema)}>Horiz. local </span>
                  <strong>
                    {puntoActivo.altitudHorizonteGrados.toFixed(0)}°
                    {puntoActivo.altitudAstroDeg > 0 &&
                    puntoActivo.altitudAstroDeg < puntoActivo.altitudHorizonteGrados
                      ? ' (oculto)'
                      : ''}
                  </strong>
                </span>
              )}
            <span className={obtenerClasesTextoSecundario(tema)}>
              {describirEstadoCielo(puntoActivo.altitudSolDeg)}
            </span>
          </div>
        ) : (
          <span className={`text-[11px] ${obtenerClasesTextoSecundario(tema)}`}>
            Pasa el cursor o usa ←/→ para inspeccionar cada hora
          </span>
        )}

        {/* Leyenda compacta */}
        <div
          aria-hidden="true"
          className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] ${obtenerClasesTextoSecundario(
            tema
          )}`}
        >
          <span className="inline-flex items-center gap-1">
            <span
              className="inline-block w-3 h-0.5 rounded-full"
              style={{ backgroundColor: paleta.curvaAstro }}
            />
            Astro
          </span>
          {!esLunaPropia && (
            <span className="inline-flex items-center gap-1">
              <span
                className="inline-block w-3 h-0 border-t-[1.5px] border-dashed"
                style={{ borderColor: paleta.curvaLuna }}
              />
              Luna
            </span>
          )}
          {ventanaOptima && (
            <span className="inline-flex items-center gap-1">
              <span
                className="inline-block w-2.5 h-2.5 rounded-xs border"
                style={{
                  backgroundColor: paleta.bandaOptimaRelleno,
                  borderColor: paleta.bandaOptimaBorde,
                }}
              />
              Óptima
            </span>
          )}
          {tieneHorizonteLocal && (
            <span className="inline-flex items-center gap-1">
              <span
                className="inline-block w-2.5 h-2.5 rounded-xs border border-dashed"
                style={{
                  backgroundColor: paleta.horizonteLocalRelleno,
                  borderColor: paleta.horizonteLocalLinea,
                }}
              />
              Horizonte local
            </span>
          )}
        </div>
      </div>
    </TarjetaSpotlight>
  );
}

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  EyeOff,
  FileText,
  Globe,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Route,
  Satellite,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AstroSeleccionado,
  CategoriaAstro,
  ConstelacionCalculada,
  ConstelacionInteractivaMapa,
  ControlBovedaExpandidaProps,
  CuerpoCeleste,
  EscalaBortle,
  EstadoCalibracionSensorAR,
  EstrellaCalculada,
  InstrumentoObservacion,
  MessierCalculado,
  ModoMapa,
  OverlayInferiorBoveda,
  ParametrosProyeccionBoveda,
  PasoVisibleSatelite,
  PuntoTrayectoria,
  TemaVisual,
} from '../types/astronomy';
import { useObservatorio } from '../context/ObservatoryContext';
import { BuscadorAstrosCombobox } from './BuscadorAstrosCombobox';
import { DockBovedaMinimalista } from './boveda/DockBovedaMinimalista';
import {
  obtenerEstrellasDeConstelacion,
  obtenerFichaTecnica,
} from '../data/celestialDetails';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import {
  PRIORIDAD_ATRAS_BOVEDA,
  resolverPrioridadCierreCapa,
  useBotonAtrasAndroid,
} from '../hooks/useBotonAtrasAndroid';
import { useOrientacionCielo } from '../hooks/useOrientacionCielo';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import {
  obtenerHoraLocalEnZona,
  useTourConstelaciones,
} from '../hooks/useTourConstelaciones';
import { obtenerPaletaCeleste } from '../theme/celestialPalettes';
import {
  calcularProximosPasosSatelites,
  interpolarPosicionSateliteEnPase,
} from '../utils/astronomia/pasosSatelites';
import {
  calcularRutaStarHopping,
  formatearCadenaStarHopping,
} from '../utils/astronomia/starHopping';
import { formatearHoraEnZona } from '../utils/lunarCalculations';
import {
  ETIQUETA_INSTRUMENTO,
  ETIQUETA_TIPO_MESSIER,
  RETARDO_ESTABILIZACION_HOVER_MS,
  adaptarPuntoProyectado,
  calcularEscalaFuenteZoom,
  calcularNodosViaLacteaHorizontales,
  convertirRutaStarHoppingAHorizontal,
  dibujarBaseMapa2D,
  dibujarBaseMapa3D,
  dibujarConstelacionResaltada,
  dibujarConstelaciones,
  dibujarCuerpos,
  dibujarEstrellas,
  dibujarEtiquetasPrioritarias,
  dibujarIndicadorHover,
  dibujarMarcadorObservador,
  dibujarMessier,
  dibujarPaseSatelite,
  dibujarReticulaSeleccion,
  dibujarRutaStarHopping,
  dibujarTrayectoria,
  dibujarViaLacteaSutil,
  distanciaPuntoASegmento,
  resolverAstroHoverConHisteresis,
  type CajaEtiqueta,
  type ConstelacionInteractiva,
  type EstadoCrepusculoBoveda,
  type EtiquetaPendiente,
  type ObjetoHover,
  type PuntoProyectado,
} from '../utils/skyCanvasRenderer';
import {
  ZOOM_MAXIMO_BOVEDA,
  ZOOM_MINIMO_BOVEDA,
  calcularRadiosCapturaCanvas,
  calcularZoomFocalBoveda,
  convertirPunteroACoordenadasLogicas,
  normalizeDegrees,
  proyectarCoordenadasHorizontalesBase,
  resolverOverlayInferiorBoveda,
  type EstadoZoomBoveda,
} from '../utils/skyProjection';

interface SkyMapProps extends ControlBovedaExpandidaProps {
  cuerpos: CuerpoCeleste[];
  estrellas: EstrellaCalculada[];
  messier: MessierCalculado[];
  constelaciones: ConstelacionCalculada[];
  estrellasCompletas?: EstrellaCalculada[];
  messierCompletos?: MessierCalculado[];
  constelacionesCompletas?: ConstelacionCalculada[];
  tema: TemaVisual;
  modoMapa: ModoMapa;
  onCambiarModoMapa: (modo: ModoMapa) => void;
  mostrarConstelaciones: boolean;
  mostrarEstrellas: boolean;
  mostrarMessier: boolean;
  soloPorEncimaHorizonte?: boolean;
  astroSeleccionado: AstroSeleccionado | null;
  focusedBodyId?: string | null;
  focusedBodyName?: string;
  isSheetOpen?: boolean;
  onToggleSheet?: (open?: boolean) => void;
  onClearFocus?: () => void;
  trayectoria: PuntoTrayectoria[];
  onSeleccionarAstro: (astro: AstroSeleccionado | null) => void;
  contadorFoco?: number;
  magnitudLimiteVisible?: number;
  bortle?: EscalaBortle;
  instrumentoActivo?: InstrumentoObservacion | 'Todos';
  objetivoDetalleSeleccionado?: EntradaObjetivoSesion | null;
  esObjetivoEnSesion?: boolean;
  onToggleObjetivo?: (astro: EntradaObjetivoSesion) => void;
}

interface Camara3D {
  rotAz: number;
  tilt: number;
}

interface CacheEscenaCanvas {
  canvas: HTMLCanvasElement;
  ancho: number;
  alto: number;
}

interface TamanoVisualLienzo {
  ancho: number;
  alto: number;
}

interface DimensionesLienzoHiDPI {
  anchoVisualCss: number;
  altoVisualCss: number;
  anchoLogicoDibujo: number;
  altoLogicoDibujo: number;
  tamanoLogicoBase: number;
  dprEfectivo: number;
  anchoBufferPx: number;
  altoBufferPx: number;
}

const TAMANO_CANVAS_DEFECTO: TamanoVisualLienzo = { ancho: 640, alto: 480 };
const TAMANO_CANVAS_MINIMO = 260;
const TAMANO_LOGICO_MINIMO = 640;
const TAMANO_LOGICO_MINIMO_EXPANDIDO = 840;
const BUFFER_MAXIMO_PX = 4096;
const DPR_MAXIMO = 3;
const PASO_ZOOM = 0.25;
const UMBRAL_ARRASTRE_PX = 6;
const ESTADO_ZOOM_INICIAL: EstadoZoomBoveda = {
  nivelZoom: ZOOM_MINIMO_BOVEDA,
  desplazamientoX: 0,
  desplazamientoY: 0,
};
const CAMARA_INICIAL: Camara3D = { rotAz: 0, tilt: 32 };
const DURACION_TRANSICION_CAMARA_MS = 420;
const BREAKPOINT_MOVIL_PX = 768;
const VENTANA_DOBLE_TOQUE_MS = 320;
const DISTANCIA_MAX_DOBLE_TOQUE_PX = 36;
const UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS = 400;
const TIEMPO_AUTO_OCULTAR_CONTROLES_MS = 3500;
const RADIO_MINIMO_GIRO_CIRCULAR_PX = 24;

function esEntornoMovilOTactil(pointerType?: string): boolean {
  if (pointerType === 'touch' || pointerType === 'pen') return true;
  if (typeof window === 'undefined') return false;
  if (window.innerWidth > 0 && window.innerWidth < BREAKPOINT_MOVIL_PX) return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: coarse)').matches;
  }
  return false;
}

function obtenerInfoPildoraCalibracionAR(
  estadoCalibracion: EstadoCalibracionSensorAR,
  precisionGrados: number | null,
  tema: TemaVisual
): { texto: string; clase: string } {
  const precisionTexto = precisionGrados !== null ? ` (±${precisionGrados}°)` : '';

  if (estadoCalibracion === 'calibrado') {
    return {
      texto: `Brújula calibrada${precisionTexto}`,
      clase:
        tema === 'rojo'
          ? 'border-[#ef4444] bg-[#000000] text-[#ef4444]'
          : tema === 'claro'
            ? 'border-emerald-700/40 bg-emerald-50 text-emerald-900'
            : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
    };
  }

  if (estadoCalibracion === 'precision_media') {
    return {
      texto: `Precisión media${precisionTexto} · Calibra en 8`,
      clase:
        tema === 'rojo'
          ? 'border-[#dc2626] bg-[#450a0a] text-[#ef4444]'
          : tema === 'claro'
            ? 'border-amber-700/45 bg-amber-50 text-amber-950'
            : 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    };
  }

  if (estadoCalibracion === 'sin_brujula_relativo') {
    return {
      texto: 'Sin brújula · Modo relativo',
      clase:
        tema === 'rojo'
          ? 'border-[#991b1b] bg-[#450a0a] text-[#ef4444]'
          : tema === 'claro'
            ? 'border-amber-700/45 bg-amber-50 text-amber-950'
            : 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    };
  }

  if (estadoCalibracion === 'no_disponible') {
    return {
      texto: 'Sensor no disponible',
      clase:
        tema === 'rojo'
          ? 'border-[#991b1b] bg-[#000000] text-[#dc2626]'
          : tema === 'claro'
            ? 'border-rose-700/45 bg-rose-50 text-rose-900'
            : 'border-rose-400/50 bg-rose-500/15 text-rose-200',
    };
  }

  return {
    texto: 'Calibrando brújula…',
    clase:
      tema === 'rojo'
        ? 'border-[#991b1b] bg-[#000000] text-[#ef4444]'
        : tema === 'claro'
          ? 'border-sky-700/35 bg-sky-50 text-sky-900'
          : 'border-sky-400/40 bg-sky-500/12 text-sky-200',
  };
}

const PUNTOS_CARDINALES_RAPIDOS = [
  { clave: 'N', etiqueta: 'Orientar vista al Norte (0°)', azimut: 0 },
  { clave: 'E', etiqueta: 'Orientar vista al Este (90°)', azimut: 90 },
  { clave: 'S', etiqueta: 'Orientar vista al Sur (180°)', azimut: 180 },
  { clave: 'O', etiqueta: 'Orientar vista al Oeste (270°)', azimut: 270 },
] as const;

interface DetalleTarjetaAstro {
  id: string;
  nombre: string;
  subtitulo: string;
  magnitud: number | null;
  altitud: number | null;
  acimut: number | null;
  sobreHorizonte: boolean;
}

interface DetalleTarjetaConstelacion {
  id: string;
  codigoIAU: string;
  nombre: string;
  nombreLatin: string;
  resumen: string | null;
  altitud: number;
  acimut: number;
  sobreHorizonte: boolean;
  objetosMessierVisibles: ReadonlyArray<{ id: string; nombre: string; magnitud: number }>;
}

function acotarEstadoZoom(
  estado: EstadoZoomBoveda,
  anchoLogico: number,
  altoLogico: number
): EstadoZoomBoveda {
  const nivelAcotado = Math.max(
    ZOOM_MINIMO_BOVEDA,
    Math.min(ZOOM_MAXIMO_BOVEDA, Math.round(estado.nivelZoom * 100) / 100)
  );
  if (nivelAcotado <= ZOOM_MINIMO_BOVEDA + 0.001) {
    return ESTADO_ZOOM_INICIAL;
  }
  const limitePanX = (anchoLogico * (nivelAcotado - 1)) / 2;
  const limitePanY = (altoLogico * (nivelAcotado - 1)) / 2;
  return {
    nivelZoom: nivelAcotado,
    desplazamientoX: Math.max(-limitePanX, Math.min(limitePanX, estado.desplazamientoX)),
    desplazamientoY: Math.max(-limitePanY, Math.min(limitePanY, estado.desplazamientoY)),
  };
}

function esElementoEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const etiqueta = target.tagName;
  return (
    etiqueta === 'INPUT' ||
    etiqueta === 'TEXTAREA' ||
    etiqueta === 'SELECT' ||
    target.isContentEditable
  );
}

function prefiereMovimientoReducido(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function calcularDimensionesLienzo(
  tamanoVisual: TamanoVisualLienzo,
  bovedaExpandida: boolean
): DimensionesLienzoHiDPI {
  const anchoVisualCss = Math.max(TAMANO_CANVAS_MINIMO, Math.round(tamanoVisual.ancho));
  const altoVisualCss = Math.max(TAMANO_CANVAS_MINIMO, Math.round(tamanoVisual.alto));
  const ladoMenorVisual = Math.min(anchoVisualCss, altoVisualCss);
  const ladoMinimoLogico = bovedaExpandida
    ? TAMANO_LOGICO_MINIMO_EXPANDIDO
    : TAMANO_LOGICO_MINIMO;
  const escalaLogica = ladoMenorVisual < ladoMinimoLogico ? ladoMinimoLogico / ladoMenorVisual : 1;

  const anchoLogicoDibujo = Math.round(anchoVisualCss * escalaLogica);
  const altoLogicoDibujo = Math.round(altoVisualCss * escalaLogica);
  const tamanoLogicoBase = Math.min(anchoLogicoDibujo, altoLogicoDibujo);

  const dprBruto = Math.min(
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    DPR_MAXIMO
  );
  const ladoMayorLogico = Math.max(anchoLogicoDibujo, altoLogicoDibujo);
  const dprEfectivo = Math.max(1, Math.min(dprBruto, BUFFER_MAXIMO_PX / ladoMayorLogico));

  return {
    anchoVisualCss,
    altoVisualCss,
    anchoLogicoDibujo,
    altoLogicoDibujo,
    tamanoLogicoBase,
    dprEfectivo,
    anchoBufferPx: Math.round(anchoLogicoDibujo * dprEfectivo),
    altoBufferPx: Math.round(altoLogicoDibujo * dprEfectivo),
  };
}

function calcularMargenRadio2D(tamano: number): number {
  return Math.max(28, Math.min(38, Math.round(tamano * 0.06)));
}

function obtenerClaseFondoInmersivo(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black text-red-500';
  if (tema === 'claro') return 'bg-[#eef3f9] text-[var(--texto-principal)]';
  return 'bg-[#020617] text-[var(--texto-principal)]';
}

function obtenerClaseTarjetaAstro(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-black/94 backdrop-blur-md border-red-600/90 text-red-500 shadow-[0_0_26px_-10px_rgba(220,38,38,0.52),inset_0_1px_0_rgba(220,38,38,0.26)]';
  }
  if (tema === 'claro') {
    return 'bg-white/95 backdrop-blur-xl border-sky-700/35 text-slate-950 shadow-[0_14px_32px_-14px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.96)]';
  }
  return 'bg-slate-950/90 backdrop-blur-xl border-sky-400/40 text-slate-50 shadow-[0_18px_42px_-14px_rgba(2,6,23,0.92),0_0_24px_-10px_rgba(56,189,248,0.34),inset_0_1px_0_rgba(125,211,252,0.18)]';
}

function obtenerClaseMetricaTarjeta(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-800/90 bg-red-950/55 text-red-400';
  if (tema === 'claro') return 'border-sky-700/25 bg-sky-50/90 text-sky-950';
  return 'border-sky-400/30 bg-sky-500/12 text-sky-100';
}

function obtenerClaseBotonPrimarioTarjeta(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/90 text-red-400 hover:bg-red-900/65 shadow-[0_0_14px_-6px_rgba(239,68,68,0.55)]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800 shadow-xs';
  }
  return 'border-sky-400/75 bg-sky-500/25 text-sky-50 hover:bg-sky-500/35 shadow-[0_0_16px_-6px_rgba(56,189,248,0.5)]';
}

function obtenerClaseBotonSecundarioTarjeta(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800/90 bg-black text-red-400 hover:bg-red-950/75 hover:border-red-600';
  }
  if (tema === 'claro') {
    return 'border-slate-300/90 bg-white/90 text-slate-800 hover:bg-sky-50 hover:border-sky-400/60';
  }
  return 'border-slate-700/90 bg-slate-900/80 text-slate-100 hover:bg-slate-800/90 hover:border-sky-400/45';
}

function obtenerClasePildoraMessier(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-700/90 bg-red-950/70 text-red-400 hover:bg-red-900/75 hover:border-red-500';
  }
  if (tema === 'claro') {
    return 'border-emerald-700/35 bg-emerald-50/95 text-emerald-950 hover:bg-emerald-100 hover:border-emerald-700/60';
  }
  return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 hover:border-emerald-300/70';
}

function obtenerClaseRutaStarHopping(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800/90 bg-red-950/55 text-red-400';
  }
  if (tema === 'claro') {
    return 'border-amber-700/35 bg-amber-50/95 text-amber-950';
  }
  return 'border-amber-400/35 bg-amber-500/12 text-amber-200';
}

function obtenerClaseBotonStarHopping(tema: TemaVisual, activo: boolean): string {
  if (activo) {
    if (tema === 'rojo') {
      return 'border-red-500 bg-red-950/90 text-red-400 shadow-[0_0_12px_-4px_rgb(239_68_68/0.55)]';
    }
    if (tema === 'claro') {
      return 'border-amber-700 bg-amber-700 text-white hover:bg-amber-800';
    }
    return 'border-amber-400/75 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30';
  }
  return obtenerClaseBotonSecundarioTarjeta(tema);
}

function obtenerClaseBotonCardinal(tema: TemaVisual, activo: boolean): string {
  if (activo) {
    if (tema === 'rojo') return 'bg-red-950/90 text-red-400 border-red-500';
    if (tema === 'claro') return 'bg-sky-700 text-white border-sky-800 shadow-sm';
    return 'bg-sky-500/25 text-sky-200 border-sky-400/75';
  }
  if (tema === 'rojo') {
    return 'border-transparent text-red-500/85 hover:text-red-400 hover:bg-red-950/60';
  }
  if (tema === 'claro') {
    return 'border-transparent text-slate-700 hover:text-slate-950 hover:bg-sky-100/80';
  }
  return 'border-transparent text-slate-300 hover:text-sky-100 hover:bg-sky-500/15';
}

function obtenerClaseBarraFlotante(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'dock-boveda-flotante text-red-500';
  }
  return 'dock-boveda-flotante text-[var(--texto-principal)]';
}

function obtenerConstelacionEstrellaMapa(idEstrella: string): string | null {
  const partes = idEstrella.trim().split(/\s+/);
  const sufijo = partes[partes.length - 1] ?? '';
  if (/^[A-Za-z]{3}$/.test(sufijo)) {
    return obtenerNombreConstelacionIAU(sufijo.toUpperCase());
  }
  return null;
}

function diferenciaAngularCorta(origen: number, destino: number): number {
  return ((destino - origen + 540) % 360) - 180;
}

function calcularTiltParaAltitud(altitud: number): number {
  return Math.max(12, Math.min(85, 16 + altitud * 0.72));
}

function buscarPosicionAstroVisible(
  astro: AstroSeleccionado,
  cuerpos: CuerpoCeleste[],
  estrellas: EstrellaCalculada[],
  messier: MessierCalculado[],
  constelaciones: ConstelacionCalculada[],
  soloPorEncimaHorizonte: boolean
): { altitud: number; acimut: number } | null {
  if (astro.categoria === 'cuerpo') {
    const cuerpo = cuerpos.find((c) => c.id === astro.id);
    if (!cuerpo) return null;
    return !soloPorEncimaHorizonte || cuerpo.altitud > 0
      ? { altitud: cuerpo.altitud, acimut: cuerpo.acimut }
      : null;
  }
  if (astro.categoria === 'estrella') {
    const estrella = estrellas.find((e) => e.id === astro.id);
    if (!estrella) return null;
    return !soloPorEncimaHorizonte || estrella.altitud >= 0
      ? { altitud: estrella.altitud, acimut: estrella.acimut }
      : null;
  }
  if (astro.categoria === 'constelacion') {
    const constelacion = constelaciones.find((c) => c.codigo === astro.id);
    if (!constelacion) return null;
    const tieneVisible = constelacion.segmentos.some(
      (s) => s.desde.altitud > 0 || s.hasta.altitud > 0 || (s.desde.altitud >= 0 && s.hasta.altitud >= 0)
    );
    return !soloPorEncimaHorizonte || tieneVisible || constelacion.centroAltitud >= 0
      ? {
          altitud: soloPorEncimaHorizonte ? Math.max(0, constelacion.centroAltitud) : constelacion.centroAltitud,
          acimut: constelacion.centroAcimut,
        }
      : null;
  }
  const objMessier = messier.find((m) => m.id === astro.id);
  if (!objMessier) return null;
  return !soloPorEncimaHorizonte || objMessier.altitud >= 0
    ? { altitud: objMessier.altitud, acimut: objMessier.acimut }
    : null;
}

const CLASES_TOOLTIP: Record<TemaVisual, string> = {
  oscuro:
    'barra-telemetria barra-telemetria-realzada text-[var(--texto-principal)] shadow-lg shadow-black/30',
  claro: 'barra-telemetria barra-telemetria-realzada text-[var(--texto-principal)] shadow-md',
  rojo: 'barra-telemetria barra-telemetria-realzada text-[var(--texto-principal)]',
};

export function SkyMap(props: Readonly<Partial<SkyMapProps>> = {}) {
  const obs = useObservatorio();
  const cuerpos = props.cuerpos ?? obs.cuerpos;
  const estrellas = props.estrellas ?? obs.estrellas;
  const messier = props.messier ?? obs.messier;
  const constelaciones = props.constelaciones ?? obs.constelaciones;
  const estrellasCompletas = props.estrellasCompletas ?? obs.estrellasCompletas;
  const messierCompletos = props.messierCompletos ?? obs.messierCompletos;
  const constelacionesCompletas =
    props.constelacionesCompletas ?? obs.constelacionesCompletas;
  const tema = props.tema ?? obs.tema;
  const modoMapa = props.modoMapa ?? obs.preferencias.modoMapa;
  const onCambiarModoMapa = props.onCambiarModoMapa ?? obs.setModoMapa;
  const mostrarConstelaciones =
    props.mostrarConstelaciones ?? obs.preferencias.capas.constelaciones;
  const mostrarEstrellas = props.mostrarEstrellas ?? obs.preferencias.capas.estrellas;
  const mostrarMessier = props.mostrarMessier ?? obs.preferencias.capas.messier;
  const soloPorEncimaHorizonte =
    props.soloPorEncimaHorizonte ?? obs.filtrosCatalogo.soloPorEncimaHorizonte;
  const astroSeleccionado =
    props.astroSeleccionado !== undefined ? props.astroSeleccionado : obs.astroSeleccionado;
  const focusedBodyName =
    props.focusedBodyName ?? obs.sheetData?.name ?? obs.contextoSeleccionado.fallbackName;
  const isSheetOpen = props.isSheetOpen ?? obs.isSheetOpen;
  const onToggleSheet = props.onToggleSheet ?? obs.toggleSheet;
  const onClearFocus = props.onClearFocus ?? obs.clearFocus;
  const trayectoria = props.trayectoria ?? obs.trayectoriaAstro;
  const onSeleccionarAstroProp = props.onSeleccionarAstro;
  const seleccionarAstroObs = obs.seleccionarAstro;
  const onSeleccionarAstro = useCallback(
    (astro: AstroSeleccionado | null) => {
      if (onSeleccionarAstroProp) {
        onSeleccionarAstroProp(astro);
      } else {
        seleccionarAstroObs(astro ? astro.id : null);
      }
    },
    [onSeleccionarAstroProp, seleccionarAstroObs]
  );
  const contadorFoco = props.contadorFoco ?? obs.contadorFoco;
  const magnitudLimiteVisible = props.magnitudLimiteVisible ?? obs.magnitudLimiteEfectiva;
  const bortle = props.bortle ?? obs.bortleActual;
  const instrumentoActivo = props.instrumentoActivo ?? obs.filtrosCatalogo.instrumento;
  const objetivoDetalleSeleccionado =
    props.objetivoDetalleSeleccionado !== undefined
      ? props.objetivoDetalleSeleccionado
      : obs.objetivoDetalleSeleccionado;
  const esObjetivoEnSesion =
    props.esObjetivoEnSesion ??
    (objetivoDetalleSeleccionado
      ? obs.idsEnSesion.has(objetivoDetalleSeleccionado.id)
      : false);
  const onToggleObjetivo = props.onToggleObjetivo ?? obs.toggleObjetivo;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contenedorCanvasRef = useRef<HTMLDivElement | null>(null);
  const escenaBaseRef = useRef<CacheEscenaCanvas | null>(null);
  const [camara, setCamara] = useState<Camara3D>(CAMARA_INICIAL);
  const [hoverInfo, setHoverInfo] = useState<ObjetoHover | null>(null);
  const [bovedaExpandidaInterna, setBovedaExpandidaInterna] = useState(false);
  const [estadoZoom, setEstadoZoom] = useState<EstadoZoomBoveda>(ESTADO_ZOOM_INICIAL);
  const [controlesInmersivosOcultos, setControlesInmersivosOcultos] = useState(false);
  const [controlInmersivoEnfocado, setControlInmersivoEnfocado] = useState(false);
  const [idSeleccionadoDesdeMapa, setIdSeleccionadoDesdeMapa] = useState<string | null>(null);
  const [constelacionPreviaId, setConstelacionPreviaId] = useState<string | null>(null);
  const [mostrarGuiaStarHopping, setMostrarGuiaStarHopping] = useState(true);
  const claveFocoStarHopping =
    astroSeleccionado?.categoria === 'messier'
      ? `${astroSeleccionado.id}:${contadorFoco}`
      : null;
  const [ultimoFocoStarHopping, setUltimoFocoStarHopping] = useState<string | null>(
    claveFocoStarHopping
  );
  if (claveFocoStarHopping !== ultimoFocoStarHopping) {
    setUltimoFocoStarHopping(claveFocoStarHopping);
    if (claveFocoStarHopping !== null) {
      setMostrarGuiaStarHopping(true);
    }
  }
  const [panelCapasAbierto, setPanelCapasAbierto] = useState(false);
  const [selectorSatelitesAbierto, setSelectorSatelitesAbierto] = useState(false);
  const [idPaseSateliteSeleccionado, setIdPaseSateliteSeleccionado] = useState<string | null>(null);
  const [simulandoPaseId, setSimulandoPaseId] = useState<string | null>(null);
  const timerSimulacionPaseRef = useRef<number>(0);
  const ultimoToqueVacioRef = useRef<{ timestamp: number; x: number; y: number } | null>(null);
  const [horaAnclaTour] = useState<number>(() =>
    obtenerHoraLocalEnZona(obs.fechaSeleccionada, obs.coordinates.timezone)
  );

  // Separación de frecuencia: memoizar los próximos pasos de satélites únicamente por día civil y ubicación
  const pasosSatelitesDia = useMemo<PasoVisibleSatelite[]>(
    () =>
      calcularProximosPasosSatelites({
        latitud: obs.ubicacion.latitud,
        longitud: obs.ubicacion.longitud,
        altitudMetros: obs.ubicacion.altitud,
        claveDiaCivil: obs.claveDiaCivil,
        timezone: obs.coordinates.timezone,
      }),
    [
      obs.ubicacion.latitud,
      obs.ubicacion.longitud,
      obs.ubicacion.altitud,
      obs.claveDiaCivil,
      obs.coordinates.timezone,
    ]
  );

  const paseSateliteSeleccionado = useMemo(
    () => pasosSatelitesDia.find((p) => p.idPase === idPaseSateliteSeleccionado) ?? null,
    [pasosSatelitesDia, idPaseSateliteSeleccionado]
  );

  const timestampActualMs = obs.fechaSeleccionada.getTime();
  const paseSateliteEnCurso = useMemo(
    () =>
      pasosSatelitesDia.find(
        (p) => timestampActualMs >= p.inicioMs && timestampActualMs <= p.finMs
      ) ?? null,
    [pasosSatelitesDia, timestampActualMs]
  );

  const paseSateliteRenderizado = paseSateliteSeleccionado ?? paseSateliteEnCurso;
  const puntoSateliteActual = useMemo(
    () =>
      paseSateliteRenderizado
        ? interpolarPosicionSateliteEnPase(paseSateliteRenderizado, timestampActualMs)
        : null,
    [paseSateliteRenderizado, timestampActualMs]
  );

  const manejarActualizacionOrientacionAR = useCallback(
    (azimutDeg: number, altitudCamaraDeg: number) => {
      setCamara({
        rotAz: normalizeDegrees(azimutDeg),
        tilt: Math.max(12, Math.min(85, altitudCamaraDeg)),
      });
    },
    []
  );

  const orientacionCielo = useOrientacionCielo({
    latitud: obs.ubicacion.latitud,
    longitud: obs.ubicacion.longitud,
    fechaReferencia: obs.fechaMediodiaCivil,
    alActualizarOrientacion: manejarActualizacionOrientacionAR,
  });

  const tourConstelaciones = useTourConstelaciones({
    claveDiaCivil: obs.claveDiaCivil,
    ubicacion: obs.ubicacion,
    horaLocalReferencia: horaAnclaTour,
    constelacionesIniciales: constelacionesCompletas ?? constelaciones,
  });

  const constelacionSeleccionadaId =
    astroSeleccionado?.categoria === 'constelacion' ? astroSeleccionado.id : null;

  const focusedBodyId =
    props.focusedBodyId !== undefined
      ? props.focusedBodyId
      : obs.isFocusActive &&
          obs.astroSeleccionadoId &&
          obs.astroSeleccionadoId !== idSeleccionadoDesdeMapa
        ? obs.astroSeleccionadoId
        : null;

  const esExpandidaControlada = props.bovedaExpandida !== undefined;
  const bovedaExpandida = esExpandidaControlada
    ? Boolean(props.bovedaExpandida)
    : bovedaExpandidaInterna;

  const alAlternarBovedaExpandidaProp = props.alAlternarBovedaExpandida;
  const alternarBovedaExpandida = useCallback(
    (expandida: boolean) => {
      setPanelCapasAbierto(false);
      if (!expandida) {
        setEstadoZoom(ESTADO_ZOOM_INICIAL);
        setControlesInmersivosOcultos(false);
        setControlInmersivoEnfocado(false);
      } else {
        setControlesInmersivosOcultos(false);
      }
      if (!esExpandidaControlada) {
        setBovedaExpandidaInterna(expandida);
      }
      alAlternarBovedaExpandidaProp?.(expandida);
    },
    [esExpandidaControlada, alAlternarBovedaExpandidaProp]
  );

  const [tamanoLienzo, setTamanoLienzo] = useState<TamanoVisualLienzo>(TAMANO_CANVAS_DEFECTO);
  const dimensionesLienzo = useMemo(
    () => calcularDimensionesLienzo(tamanoLienzo, bovedaExpandida),
    [tamanoLienzo, bovedaExpandida]
  );
  const zoomActivo = useMemo(
    () =>
      acotarEstadoZoom(
        estadoZoom,
        dimensionesLienzo.anchoLogicoDibujo,
        dimensionesLienzo.altoLogicoDibujo
      ),
    [estadoZoom, dimensionesLienzo.anchoLogicoDibujo, dimensionesLienzo.altoLogicoDibujo]
  );
  const bovedaExpandidaAnteriorRef = useRef(bovedaExpandida);
  const ultimoArrastreTimestampRef = useRef<number>(-10_000);
  const ultimoAperturaPointerUpRef = useRef<number>(-10_000);
  const multipunteroActivoRef = useRef<boolean>(false);

  const listaEstrellasFoco = estrellasCompletas ?? estrellas;
  const listaMessierFoco = messierCompletos ?? messier;
  const listaConstelacionesFoco = constelacionesCompletas ?? constelaciones;
  const nodosViaLactea = useMemo(
    () =>
      calcularNodosViaLacteaHorizontales(
        obs.ubicacion.latitud,
        obs.ubicacion.longitud,
        obs.fechaSeleccionada
      ),
    [obs.ubicacion.latitud, obs.ubicacion.longitud, obs.fechaSeleccionada]
  );

  const camaraRef = useRef<Camara3D>(CAMARA_INICIAL);
  const animacionCamaraRef = useRef<number>(0);
  const rafArrastreRef = useRef<number>(0);
  const deltaArrastrePendienteRef = useRef<{ dx: number; dy: number; dRot2d: number }>({
    dx: 0,
    dy: 0,
    dRot2d: 0,
  });
  const hoverCanvasRef = useRef<ObjetoHover | null>(null);
  const timerHoverRef = useRef<number>(0);
  const rafHoverRef = useRef<number>(0);
  const fasePulsoActualRef = useRef<number>(0.5);
  const timerAutoOcultarRef = useRef<number>(0);
  const controlesOcultosRef = useRef<boolean>(false);
  const autoOcultarBloqueadoRef = useRef<boolean>(true);
  const punterosActivosRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pellizcoRef = useRef<{
    activo: boolean;
    distanciaInicial: number;
    zoomInicial: number;
    desplInicialX: number;
    desplInicialY: number;
  } | null>(null);
  const estadoZoomRef = useRef<EstadoZoomBoveda>(zoomActivo);
  const parametrosProyeccionIniciales: ParametrosProyeccionBoveda = {
    modo: modoMapa === '2D' ? '2d' : '3d',
    tamanoLogico: dimensionesLienzo.tamanoLogicoBase,
    anchoLogico: dimensionesLienzo.anchoLogicoDibujo,
    altoLogico: dimensionesLienzo.altoLogicoDibujo,
    centroX: dimensionesLienzo.anchoLogicoDibujo / 2,
    centroY: dimensionesLienzo.altoLogicoDibujo / 2,
    radioHorizonte:
      dimensionesLienzo.tamanoLogicoBase / 2 -
      calcularMargenRadio2D(dimensionesLienzo.tamanoLogicoBase),
    azimutCamaraDeg: camara.rotAz,
    altitudCamaraDeg: camara.tilt,
    nivelZoom: zoomActivo.nivelZoom,
    desplazamientoX: zoomActivo.desplazamientoX,
    desplazamientoY: zoomActivo.desplazamientoY,
    incluirBajoHorizonte: !soloPorEncimaHorizonte,
  };
  const estadoComposicionRef = useRef<{
    astroSeleccionado: AstroSeleccionado | null;
    tema: TemaVisual;
    modoMapa: ModoMapa;
    dimensiones: DimensionesLienzoHiDPI;
    zoom: EstadoZoomBoveda;
    parametrosProyeccion: ParametrosProyeccionBoveda;
  }>({
    astroSeleccionado,
    tema,
    modoMapa,
    dimensiones: dimensionesLienzo,
    zoom: zoomActivo,
    parametrosProyeccion: parametrosProyeccionIniciales,
  });
  const datosAstrosRef = useRef({
    cuerpos,
    estrellas: listaEstrellasFoco,
    messier: listaMessierFoco,
    constelaciones: listaConstelacionesFoco,
  });
  const puntosInteractivosRef = useRef<ObjetoHover[]>([]);
  const constelacionesInteractivasRef = useRef<ConstelacionInteractiva[]>([]);
  const constelacionesMapaInteractivasRef = useRef<ConstelacionInteractivaMapa[]>([]);
  const arrastreRef = useRef<{
    activo: boolean;
    modo: 'orbita3d' | 'rotar2d' | 'pan2d';
    pointerId: number;
    inicioX: number;
    inicioY: number;
    ultimoX: number;
    ultimoY: number;
    movido: boolean;
    multipuntero: boolean;
  } | null>(null);

  const hayAstroSeleccionado = astroSeleccionado !== null;
  const autoOcultarBloqueado =
    !bovedaExpandida ||
    panelCapasAbierto ||
    obs.timeLapseActivo ||
    hayAstroSeleccionado ||
    tourConstelaciones.activo ||
    selectorSatelitesAbierto ||
    paseSateliteSeleccionado !== null ||
    Boolean(orientacionCielo.mensajeAviso) ||
    controlInmersivoEnfocado ||
    isSheetOpen ||
    obs.brujulaAbierta ||
    obs.cuadernoAbierto ||
    obs.contadorMeteorosAbierto ||
    obs.planificadorAbierto;

  const estadoCrepusculo = useMemo<EstadoCrepusculoBoveda | undefined>(() => {
    if (!obs.estadoSolar) return undefined;
    return {
      altitudSolDeg: obs.estadoSolar.altitudSol,
      azimutSolDeg: obs.estadoSolar.azimutSol ?? 270,
    };
  }, [obs.estadoSolar]);

  const messierPorConstelacion = useMemo(() => {
    const mapa = new Map<string, Array<{ id: string; nombre: string; magnitud: number }>>();
    for (const obj of listaMessierFoco) {
      if (soloPorEncimaHorizonte && obj.altitud < 0) continue;
      const codigo = obj.constelacionIAU.toUpperCase();
      const lista = mapa.get(codigo) ?? [];
      lista.push({
        id: obj.id,
        nombre: obj.nombreComun ?? obj.nombreNGC,
        magnitud: obj.magnitud,
      });
      mapa.set(codigo, lista);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => a.magnitud - b.magnitud);
    }
    return mapa;
  }, [listaMessierFoco, soloPorEncimaHorizonte]);

  const rutaStarHoppingActiva = useMemo(
    () =>
      astroSeleccionado?.categoria === 'messier'
        ? calcularRutaStarHopping(astroSeleccionado.id)
        : null,
    [astroSeleccionado]
  );

  const pasosStarHoppingHorizontales = useMemo(
    () =>
      rutaStarHoppingActiva && mostrarGuiaStarHopping
        ? convertirRutaStarHoppingAHorizontal(
            rutaStarHoppingActiva,
            obs.ubicacion.latitud,
            obs.ubicacion.longitud,
            obs.fechaSeleccionada
          )
        : [],
    [
      rutaStarHoppingActiva,
      mostrarGuiaStarHopping,
      obs.ubicacion.latitud,
      obs.ubicacion.longitud,
      obs.fechaSeleccionada,
    ]
  );

  const detalleConstelacionSeleccionada = useMemo<DetalleTarjetaConstelacion | null>(() => {
    if (!constelacionSeleccionadaId) return null;
    const constelacion = listaConstelacionesFoco.find(
      (c) => c.codigo === constelacionSeleccionadaId
    );
    if (!constelacion) return null;

    const ficha = obtenerFichaTecnica(constelacion.codigo);
    const tieneVisible = constelacion.segmentos.some(
      (s) => s.desde.altitud >= 0 || s.hasta.altitud >= 0
    );

    return {
      id: constelacion.codigo,
      codigoIAU: constelacion.codigo,
      nombre: constelacion.nombreEs,
      nombreLatin: constelacion.nombreLatin,
      resumen: ficha?.description ?? null,
      altitud: constelacion.centroAltitud,
      acimut: constelacion.centroAcimut,
      sobreHorizonte: tieneVisible || constelacion.centroAltitud >= 0,
      objetosMessierVisibles: messierPorConstelacion.get(constelacion.codigo) ?? [],
    };
  }, [constelacionSeleccionadaId, listaConstelacionesFoco, messierPorConstelacion]);

  useEffect(() => {
    autoOcultarBloqueadoRef.current = autoOcultarBloqueado;
  }, [autoOcultarBloqueado]);

  useEffect(() => {
    controlesOcultosRef.current = controlesInmersivosOcultos;
  }, [controlesInmersivosOcultos]);

  const detalleAstroSeleccionado = useMemo<DetalleTarjetaAstro | null>(() => {
    if (!astroSeleccionado) return null;

    if (astroSeleccionado.categoria === 'cuerpo') {
      const cuerpo = cuerpos.find((c) => c.id === astroSeleccionado.id);
      if (cuerpo) {
        const subtitulo =
          cuerpo.tipo === 'luna'
            ? cuerpo.faseLunar
              ? `Luna · ${cuerpo.faseLunar}`
              : 'Luna'
            : cuerpo.constelacionIAU
              ? `Planeta · ${obtenerNombreConstelacionIAU(cuerpo.constelacionIAU)}`
              : 'Planeta del Sistema Solar';
        return {
          id: cuerpo.id,
          nombre: cuerpo.nombre,
          subtitulo,
          magnitud: Number.isFinite(cuerpo.magnitud) ? cuerpo.magnitud : null,
          altitud: Number.isFinite(cuerpo.altitud) ? cuerpo.altitud : null,
          acimut: Number.isFinite(cuerpo.acimut) ? cuerpo.acimut : null,
          sobreHorizonte: cuerpo.altitud > 0,
        };
      }
    } else if (astroSeleccionado.categoria === 'messier') {
      const obj = listaMessierFoco.find((m) => m.id === astroSeleccionado.id);
      if (obj) {
        const nombre = obj.nombreComun
          ? `${obj.id} · ${obj.nombreComun}`
          : `${obj.id} · ${obj.nombreNGC}`;
        return {
          id: obj.id,
          nombre,
          subtitulo: `${ETIQUETA_TIPO_MESSIER[obj.tipo]} · ${obtenerNombreConstelacionIAU(
            obj.constelacionIAU
          )}`,
          magnitud: Number.isFinite(obj.magnitud) ? obj.magnitud : null,
          altitud: Number.isFinite(obj.altitud) ? obj.altitud : null,
          acimut: Number.isFinite(obj.acimut) ? obj.acimut : null,
          sobreHorizonte: obj.altitud >= 0,
        };
      }
    } else if (astroSeleccionado.categoria === 'estrella') {
      const estrella = listaEstrellasFoco.find((e) => e.id === astroSeleccionado.id);
      if (estrella) {
        const constelacion = obtenerConstelacionEstrellaMapa(estrella.id);
        return {
          id: estrella.id,
          nombre: estrella.nombre ?? estrella.id,
          subtitulo: constelacion ? `Estrella · ${constelacion}` : `Estrella (${estrella.id})`,
          magnitud: Number.isFinite(estrella.magnitud) ? estrella.magnitud : null,
          altitud: Number.isFinite(estrella.altitud) ? estrella.altitud : null,
          acimut: Number.isFinite(estrella.acimut) ? estrella.acimut : null,
          sobreHorizonte: estrella.altitud >= 0,
        };
      }
    } else {
      const constelacion = listaConstelacionesFoco.find((c) => c.codigo === astroSeleccionado.id);
      if (constelacion) {
        const tieneVisible = constelacion.segmentos.some(
          (s) => s.desde.altitud >= 0 && s.hasta.altitud >= 0
        );
        return {
          id: constelacion.codigo,
          nombre: constelacion.nombreEs,
          subtitulo: `Constelación · ${constelacion.nombreLatin}`,
          magnitud: null,
          altitud: Number.isFinite(constelacion.centroAltitud) ? constelacion.centroAltitud : null,
          acimut: Number.isFinite(constelacion.centroAcimut) ? constelacion.centroAcimut : null,
          sobreHorizonte: tieneVisible || constelacion.centroAltitud >= 0,
        };
      }
    }

    const efemeride = obs.contextoSeleccionado.ephemeris;
    return {
      id: astroSeleccionado.id,
      nombre: astroSeleccionado.nombre,
      subtitulo: obs.contextoSeleccionado.fallbackSubtitle,
      magnitud: efemeride?.magnitude ?? null,
      altitud: efemeride?.altitudeDeg ?? null,
      acimut: efemeride?.azimuthDeg ?? null,
      sobreHorizonte: efemeride?.isAboveHorizon ?? true,
    };
  }, [
    astroSeleccionado,
    cuerpos,
    listaMessierFoco,
    listaEstrellasFoco,
    listaConstelacionesFoco,
    obs.contextoSeleccionado.ephemeris,
    obs.contextoSeleccionado.fallbackSubtitle,
  ]);

  useEffect(() => {
    estadoZoomRef.current = zoomActivo;
  }, [zoomActivo]);

  const restablecerZoom = useCallback(() => {
    setEstadoZoom(ESTADO_ZOOM_INICIAL);
  }, []);

  const ajustarZoomDelta = useCallback(
    (delta: number, focoLogico?: { x: number; y: number }) => {
      const ancho = dimensionesLienzo.anchoLogicoDibujo;
      const alto = dimensionesLienzo.altoLogicoDibujo;
      const cx = ancho / 2;
      const cy = alto / 2;

      setEstadoZoom((prev) => {
        let focoX = cx;
        let focoY = cy;

        if (focoLogico) {
          focoX = focoLogico.x;
          focoY = focoLogico.y;
        } else if (astroSeleccionado) {
          const encontrado = puntosInteractivosRef.current.find(
            (item) =>
              item.id === astroSeleccionado.id &&
              item.categoria === astroSeleccionado.categoria
          );
          const constelacion =
            !encontrado && astroSeleccionado.categoria === 'constelacion'
              ? constelacionesInteractivasRef.current.find(
                  (c) => c.codigo === astroSeleccionado.id
                )
              : undefined;
          const xBase = encontrado?.x ?? constelacion?.xCentro;
          const yBase = encontrado?.y ?? constelacion?.yCentro;

          if (xBase !== undefined && yBase !== undefined) {
            focoX = cx + prev.desplazamientoX + (xBase - cx) * prev.nivelZoom;
            focoY = cy + prev.desplazamientoY + (yBase - cy) * prev.nivelZoom;
          }
        }

        return calcularZoomFocalBoveda(prev, prev.nivelZoom + delta, focoX, focoY, ancho, alto);
      });
    },
    [
      dimensionesLienzo.anchoLogicoDibujo,
      dimensionesLienzo.altoLogicoDibujo,
      astroSeleccionado,
    ]
  );

  useEffect(() => {
    camaraRef.current = camara;
  }, [camara]);

  useEffect(() => {
    datosAstrosRef.current = {
      cuerpos,
      estrellas: listaEstrellasFoco,
      messier: listaMessierFoco,
      constelaciones: listaConstelacionesFoco,
    };
  }, [cuerpos, listaEstrellasFoco, listaMessierFoco, listaConstelacionesFoco]);

  const avisoBajoHorizonte = useMemo(() => {
    if (!focusedBodyId || !soloPorEncimaHorizonte) return null;
    const cuerpo = cuerpos.find((c) => c.id === focusedBodyId);
    if (cuerpo) {
      return cuerpo.altitud <= 0
        ? { nombre: cuerpo.nombre, altitud: cuerpo.altitud, acimut: cuerpo.acimut }
        : null;
    }
    const constelacion = listaConstelacionesFoco.find((c) => c.codigo === focusedBodyId);
    if (constelacion) {
      const tieneSegmentoVisible = constelacion.segmentos.some(
        (s) =>
          s.desde.altitud > 0 ||
          s.hasta.altitud > 0 ||
          (s.desde.altitud >= 0 && s.hasta.altitud >= 0)
      );
      return !tieneSegmentoVisible
        ? {
            nombre: constelacion.nombreEs,
            altitud: constelacion.centroAltitud,
            acimut: constelacion.centroAcimut,
          }
        : null;
    }
    const objMessier = listaMessierFoco.find((m) => m.id === focusedBodyId);
    if (objMessier) {
      return objMessier.altitud < 0
        ? {
            nombre: objMessier.nombreComun
              ? `${objMessier.id} · ${objMessier.nombreComun}`
              : objMessier.id,
            altitud: objMessier.altitud,
            acimut: objMessier.acimut,
          }
        : null;
    }
    const estrella = listaEstrellasFoco.find((e) => e.id === focusedBodyId);
    if (estrella) {
      return estrella.altitud < 0
        ? {
            nombre: estrella.nombre ?? estrella.id,
            altitud: estrella.altitud,
            acimut: estrella.acimut,
          }
        : null;
    }
    return null;
  }, [
    focusedBodyId,
    soloPorEncimaHorizonte,
    cuerpos,
    listaConstelacionesFoco,
    listaMessierFoco,
    listaEstrellasFoco,
  ]);

  const cancelarAnimacionCamara = useCallback(() => {
    if (animacionCamaraRef.current !== 0) {
      window.cancelAnimationFrame(animacionCamaraRef.current);
      animacionCamaraRef.current = 0;
    }
  }, []);

  const cancelarRafArrastre = useCallback(() => {
    if (rafArrastreRef.current !== 0) {
      window.cancelAnimationFrame(rafArrastreRef.current);
      rafArrastreRef.current = 0;
    }
    deltaArrastrePendienteRef.current.dx = 0;
    deltaArrastrePendienteRef.current.dy = 0;
    deltaArrastrePendienteRef.current.dRot2d = 0;
  }, []);

  const animarCamaraHacia = useCallback(
    (destino: Camara3D) => {
      cancelarAnimacionCamara();

      const origen = camaraRef.current;
      const deltaAz = diferenciaAngularCorta(origen.rotAz, destino.rotAz);
      const deltaTilt = destino.tilt - origen.tilt;

      if (Math.abs(deltaAz) < 0.1 && Math.abs(deltaTilt) < 0.1) {
        camaraRef.current = destino;
        setCamara(destino);
        return;
      }

      if (prefiereMovimientoReducido()) {
        camaraRef.current = destino;
        setCamara(destino);
        return;
      }

      let inicio = 0;
      const paso = (tiempo: number) => {
        if (inicio === 0) inicio = tiempo;
        const progreso = Math.min(1, (tiempo - inicio) / DURACION_TRANSICION_CAMARA_MS);
        const suavizado = 1 - Math.pow(1 - progreso, 3);
        const siguiente: Camara3D = {
          rotAz: normalizeDegrees(origen.rotAz + deltaAz * suavizado),
          tilt: origen.tilt + deltaTilt * suavizado,
        };
        camaraRef.current = siguiente;
        setCamara(siguiente);

        if (progreso < 1) {
          animacionCamaraRef.current = window.requestAnimationFrame(paso);
        } else {
          animacionCamaraRef.current = 0;
        }
      };

      animacionCamaraRef.current = window.requestAnimationFrame(paso);
    },
    [cancelarAnimacionCamara]
  );

  const orientarACardinal = useCallback(
    (azimutDestino: number) => {
      if (orientacionCielo.activo) {
        orientacionCielo.desactivar();
      }
      cancelarRafArrastre();
      if (
        estadoZoomRef.current.desplazamientoX !== 0 ||
        estadoZoomRef.current.desplazamientoY !== 0
      ) {
        setEstadoZoom((prev) => ({
          ...prev,
          desplazamientoX: 0,
          desplazamientoY: 0,
        }));
      }
      animarCamaraHacia({
        rotAz: normalizeDegrees(azimutDestino),
        tilt: camaraRef.current.tilt,
      });
    },
    [orientacionCielo, cancelarRafArrastre, animarCamaraHacia]
  );

  const volarCamaraHacia = useCallback(
    (azimutDestinoDeg: number, altitudDestinoDeg: number) => {
      if (orientacionCielo.activo) {
        orientacionCielo.desactivar();
      }
      cancelarRafArrastre();
      if (
        estadoZoomRef.current.desplazamientoX !== 0 ||
        estadoZoomRef.current.desplazamientoY !== 0
      ) {
        setEstadoZoom((prev) => ({
          ...prev,
          desplazamientoX: 0,
          desplazamientoY: 0,
        }));
      }
      const destino: Camara3D =
        modoMapa === '3D'
          ? {
              rotAz: normalizeDegrees(azimutDestinoDeg),
              tilt: calcularTiltParaAltitud(altitudDestinoDeg),
            }
          : {
              rotAz: normalizeDegrees(azimutDestinoDeg),
              tilt: camaraRef.current.tilt,
            };
      animarCamaraHacia(destino);
    },
    [orientacionCielo, cancelarRafArrastre, modoMapa, animarCamaraHacia]
  );

  const centrarVista = useCallback(() => {
    if (orientacionCielo.activo) {
      orientacionCielo.desactivar();
    }
    cancelarRafArrastre();
    restablecerZoom();
    animarCamaraHacia(CAMARA_INICIAL);
  }, [orientacionCielo, cancelarRafArrastre, restablecerZoom, animarCamaraHacia]);

  const manejarCambiarModoMapa = useCallback(
    (nuevoModo: ModoMapa) => {
      if (nuevoModo === '2D' && orientacionCielo.activo) {
        orientacionCielo.desactivar();
      }
      onCambiarModoMapa(nuevoModo);
    },
    [orientacionCielo, onCambiarModoMapa]
  );

  const manejarAlternarApuntarCielo = useCallback(async () => {
    if (orientacionCielo.activo) {
      orientacionCielo.desactivar(true);
      return;
    }
    cancelarAnimacionCamara();
    cancelarRafArrastre();
    const iniciado = await orientacionCielo.activar();
    if (iniciado) {
      restablecerZoom();
      if (modoMapa !== '3D') {
        onCambiarModoMapa('3D');
      }
    }
  }, [
    orientacionCielo,
    cancelarAnimacionCamara,
    cancelarRafArrastre,
    restablecerZoom,
    modoMapa,
    onCambiarModoMapa,
  ]);

  const detenerSimulacionPase = useCallback(() => {
    if (timerSimulacionPaseRef.current !== 0) {
      window.clearInterval(timerSimulacionPaseRef.current);
      timerSimulacionPaseRef.current = 0;
    }
    setSimulandoPaseId(null);
  }, []);

  const reiniciarTemporizadorAutoOcultar = useCallback(() => {
    if (timerAutoOcultarRef.current !== 0) {
      window.clearTimeout(timerAutoOcultarRef.current);
      timerAutoOcultarRef.current = 0;
    }
    if (controlesOcultosRef.current) {
      controlesOcultosRef.current = false;
      setControlesInmersivosOcultos(false);
    }
    if (autoOcultarBloqueadoRef.current) return;

    timerAutoOcultarRef.current = window.setTimeout(() => {
      timerAutoOcultarRef.current = 0;
      if (!autoOcultarBloqueadoRef.current) {
        controlesOcultosRef.current = true;
        setControlesInmersivosOcultos(true);
      }
    }, TIEMPO_AUTO_OCULTAR_CONTROLES_MS);
  }, []);

  useEffect(() => {
    if (autoOcultarBloqueado) {
      if (timerAutoOcultarRef.current !== 0) {
        window.clearTimeout(timerAutoOcultarRef.current);
        timerAutoOcultarRef.current = 0;
      }
      if (controlesOcultosRef.current) {
        controlesOcultosRef.current = false;
        setControlesInmersivosOcultos(false);
      }
      return;
    }

    timerAutoOcultarRef.current = window.setTimeout(() => {
      timerAutoOcultarRef.current = 0;
      if (!autoOcultarBloqueadoRef.current) {
        controlesOcultosRef.current = true;
        setControlesInmersivosOcultos(true);
      }
    }, TIEMPO_AUTO_OCULTAR_CONTROLES_MS);

    return () => {
      if (timerAutoOcultarRef.current !== 0) {
        window.clearTimeout(timerAutoOcultarRef.current);
        timerAutoOcultarRef.current = 0;
      }
    };
  }, [autoOcultarBloqueado]);

  useEffect(() => {
    cancelarRafArrastre();
    arrastreRef.current = null;
  }, [modoMapa, cancelarRafArrastre]);

  useEffect(() => {
    return () => {
      cancelarRafArrastre();
      cancelarAnimacionCamara();
      if (timerHoverRef.current !== 0) {
        window.clearTimeout(timerHoverRef.current);
        timerHoverRef.current = 0;
      }
      if (rafHoverRef.current !== 0) {
        window.cancelAnimationFrame(rafHoverRef.current);
        rafHoverRef.current = 0;
      }
      if (timerAutoOcultarRef.current !== 0) {
        window.clearTimeout(timerAutoOcultarRef.current);
        timerAutoOcultarRef.current = 0;
      }
      if (timerSimulacionPaseRef.current !== 0) {
        window.clearInterval(timerSimulacionPaseRef.current);
        timerSimulacionPaseRef.current = 0;
      }
    };
  }, [cancelarRafArrastre, cancelarAnimacionCamara]);

  // Observa el espacio real disponible del contenedor del lienzo (ancho y alto panorámicos sin bandas vacías)
  useEffect(() => {
    const contenedor = contenedorCanvasRef.current;
    if (!contenedor) return;

    const minimo = bovedaExpandida ? 280 : TAMANO_CANVAS_MINIMO;

    const actualizarTamano = (anchoRaw: number, altoRaw: number) => {
      const ancho = Math.floor(anchoRaw);
      const alto = Math.floor(altoRaw);
      if (ancho <= 0 && alto <= 0) return;

      const esEscritorio =
        typeof window !== 'undefined' && window.innerWidth >= 1024;

      let anchoFinal: number;
      let altoFinal: number;

      if (bovedaExpandida) {
        anchoFinal = ancho > 0 ? Math.max(minimo, ancho) : Math.max(minimo, alto);
        altoFinal = alto > 0 ? Math.max(minimo, alto) : anchoFinal;
      } else if (esEscritorio) {
        anchoFinal = ancho > 0 ? Math.max(minimo, ancho) : Math.max(minimo, alto);
        altoFinal = alto > 0 ? Math.max(minimo, alto) : anchoFinal;
      } else {
        const altoViewportSeguro =
          typeof window !== 'undefined' && window.innerHeight > 0
            ? Math.max(minimo, window.innerHeight - 230)
            : 480;
        anchoFinal = ancho > 0 ? Math.max(minimo, ancho) : Math.max(minimo, alto);
        altoFinal =
          alto >= minimo
            ? Math.min(alto, altoViewportSeguro)
            : Math.max(minimo, Math.min(anchoFinal, altoViewportSeguro));
      }

      setTamanoLienzo((prev) =>
        prev.ancho === anchoFinal && prev.alto === altoFinal
          ? prev
          : { ancho: anchoFinal, alto: altoFinal }
      );
    };

    const rectInicial = contenedor.getBoundingClientRect();
    actualizarTamano(rectInicial.width, rectInicial.height);

    if (typeof ResizeObserver === 'undefined') return;

    const observador = new ResizeObserver((entradas) => {
      for (const entrada of entradas) {
        actualizarTamano(entrada.contentRect.width, entrada.contentRect.height);
      }
    });
    observador.observe(contenedor);

    return () => {
      observador.disconnect();
    };
  }, [bovedaExpandida]);

  // Bloquea el scroll del fondo y habilita atajos de zoom (+, -, 0) en Modo Bóveda Expandida
  useEffect(() => {
    if (!bovedaExpandida || typeof document === 'undefined') return;

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const manejarTecladoExpandida = (evento: globalThis.KeyboardEvent) => {
      reiniciarTemporizadorAutoOcultar();

      if (evento.key === 'Escape') {
        const hayDialogoSuperior = Boolean(
          document.querySelector('[data-modal-superior="true"]')
        );
        if (
          obs.brujulaAbierta ||
          isSheetOpen ||
          obs.cuadernoAbierto ||
          obs.contadorMeteorosAbierto ||
          obs.planificadorAbierto ||
          hayDialogoSuperior
        ) {
          return;
        }
        evento.preventDefault();
        evento.stopPropagation();
        if (panelCapasAbierto) {
          setPanelCapasAbierto(false);
          return;
        }
        if (selectorSatelitesAbierto) {
          setSelectorSatelitesAbierto(false);
          return;
        }
        if (paseSateliteSeleccionado) {
          detenerSimulacionPase();
          setIdPaseSateliteSeleccionado(null);
          return;
        }
        if (tourConstelaciones.activo) {
          tourConstelaciones.cerrarTour();
          setIdSeleccionadoDesdeMapa(null);
          if (onClearFocus) {
            onClearFocus();
          } else {
            onSeleccionarAstro(null);
          }
          return;
        }
        if (hayAstroSeleccionado) {
          setIdSeleccionadoDesdeMapa(null);
          if (onClearFocus) {
            onClearFocus();
          } else {
            onSeleccionarAstro(null);
          }
          return;
        }
        alternarBovedaExpandida(false);
        return;
      }

      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (esElementoEditable(evento.target)) return;

      if (evento.key === '+' || evento.key === '=') {
        evento.preventDefault();
        ajustarZoomDelta(PASO_ZOOM);
      } else if (evento.key === '-' || evento.key === '_') {
        evento.preventDefault();
        ajustarZoomDelta(-PASO_ZOOM);
      } else if (evento.key === '0') {
        evento.preventDefault();
        restablecerZoom();
      }
    };

    window.addEventListener('keydown', manejarTecladoExpandida, true);

    return () => {
      document.body.style.overflow = overflowPrevio;
      window.removeEventListener('keydown', manejarTecladoExpandida, true);
    };
  }, [
    bovedaExpandida,
    obs.brujulaAbierta,
    isSheetOpen,
    obs.cuadernoAbierto,
    obs.contadorMeteorosAbierto,
    obs.planificadorAbierto,
    panelCapasAbierto,
    selectorSatelitesAbierto,
    paseSateliteSeleccionado,
    detenerSimulacionPase,
    tourConstelaciones,
    hayAstroSeleccionado,
    onClearFocus,
    onSeleccionarAstro,
    alternarBovedaExpandida,
    ajustarZoomDelta,
    restablecerZoom,
    reiniciarTemporizadorAutoOcultar,
  ]);

  // Cierre accesible por Escape del tour, selector/tarjeta de satélites, hoja de capas o tarjeta flotante en vista compacta (respetando modales z-[60])
  useEffect(() => {
    if (
      bovedaExpandida ||
      (!panelCapasAbierto &&
        !tourConstelaciones.activo &&
        !hayAstroSeleccionado &&
        !selectorSatelitesAbierto &&
        !paseSateliteSeleccionado)
    ) {
      return;
    }
    if (typeof document === 'undefined') return;

    const manejarEscapeCompacto = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      const hayDialogoSuperior = Boolean(
        document.querySelector('[data-modal-superior="true"]')
      );
      if (
        obs.brujulaAbierta ||
        isSheetOpen ||
        obs.cuadernoAbierto ||
        obs.contadorMeteorosAbierto ||
        obs.planificadorAbierto ||
        hayDialogoSuperior
      ) {
        return;
      }
      evento.preventDefault();
      evento.stopPropagation();
      if (panelCapasAbierto) {
        setPanelCapasAbierto(false);
        return;
      }
      if (selectorSatelitesAbierto) {
        setSelectorSatelitesAbierto(false);
        return;
      }
      if (paseSateliteSeleccionado) {
        detenerSimulacionPase();
        setIdPaseSateliteSeleccionado(null);
        return;
      }
      if (tourConstelaciones.activo) {
        tourConstelaciones.cerrarTour();
      }
      setIdSeleccionadoDesdeMapa(null);
      if (onClearFocus) {
        onClearFocus();
      } else {
        onSeleccionarAstro(null);
      }
    };

    window.addEventListener('keydown', manejarEscapeCompacto, true);
    return () => {
      window.removeEventListener('keydown', manejarEscapeCompacto, true);
    };
  }, [
    bovedaExpandida,
    panelCapasAbierto,
    tourConstelaciones,
    hayAstroSeleccionado,
    selectorSatelitesAbierto,
    paseSateliteSeleccionado,
    detenerSimulacionPase,
    obs.brujulaAbierta,
    isSheetOpen,
    obs.cuadernoAbierto,
    obs.contadorMeteorosAbierto,
    obs.planificadorAbierto,
    onClearFocus,
    onSeleccionarAstro,
  ]);

  // Zoom focal con rueda del ratón tanto en vista normal como en Modo Bóveda Expandida
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const manejarWheel = (evento: globalThis.WheelEvent) => {
      if (evento.deltaY === 0) return;
      evento.preventDefault();
      const delta = evento.deltaY < 0 ? PASO_ZOOM : -PASO_ZOOM;
      const rect = canvas.getBoundingClientRect();
      const { anchoLogicoDibujo, altoLogicoDibujo } = estadoComposicionRef.current.dimensiones;
      const focoX =
        rect.width > 0
          ? ((evento.clientX - rect.left) * anchoLogicoDibujo) / rect.width
          : anchoLogicoDibujo / 2;
      const focoY =
        rect.height > 0
          ? ((evento.clientY - rect.top) * altoLogicoDibujo) / rect.height
          : altoLogicoDibujo / 2;

      setEstadoZoom((prev) =>
        calcularZoomFocalBoveda(
          prev,
          prev.nivelZoom + delta,
          focoX,
          focoY,
          anchoLogicoDibujo,
          altoLogicoDibujo
        )
      );
    };

    canvas.addEventListener('wheel', manejarWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', manejarWheel);
    };
  }, [bovedaExpandida]);

  // Devuelve el foco al lienzo de la bóveda tras cerrar la vista inmersiva
  useEffect(() => {
    const estabaExpandida = bovedaExpandidaAnteriorRef.current;
    bovedaExpandidaAnteriorRef.current = bovedaExpandida;
    if (estabaExpandida && !bovedaExpandida) {
      canvasRef.current?.focus();
    }
  }, [bovedaExpandida]);

  useEffect(() => {
    if (!astroSeleccionado || orientacionCielo.activo) return;

    const {
      cuerpos: listaCuerpos,
      estrellas: listaEstrellas,
      messier: listaMessier,
      constelaciones: listaConstelaciones,
    } = datosAstrosRef.current;
    const posicion = buscarPosicionAstroVisible(
      astroSeleccionado,
      listaCuerpos,
      listaEstrellas,
      listaMessier,
      listaConstelaciones,
      soloPorEncimaHorizonte
    );
    if (!posicion) return;

    const destino: Camara3D =
      modoMapa === '3D'
        ? {
            rotAz: normalizeDegrees(posicion.acimut),
            tilt: calcularTiltParaAltitud(posicion.altitud),
          }
        : {
            rotAz: normalizeDegrees(posicion.acimut),
            tilt: camaraRef.current.tilt,
          };

    if (animacionCamaraRef.current !== 0) {
      window.cancelAnimationFrame(animacionCamaraRef.current);
      animacionCamaraRef.current = 0;
    }

    const origen = camaraRef.current;
    const deltaAz = diferenciaAngularCorta(origen.rotAz, destino.rotAz);
    const deltaTilt = destino.tilt - origen.tilt;

    if (Math.abs(deltaAz) < 0.2 && Math.abs(deltaTilt) < 0.2) return;

    if (prefiereMovimientoReducido()) {
      animacionCamaraRef.current = window.requestAnimationFrame(() => {
        animacionCamaraRef.current = 0;
        camaraRef.current = destino;
        setCamara(destino);
      });
      return () => {
        if (animacionCamaraRef.current !== 0) {
          window.cancelAnimationFrame(animacionCamaraRef.current);
          animacionCamaraRef.current = 0;
        }
      };
    }

    let inicio = 0;
    const paso = (tiempo: number) => {
      if (inicio === 0) inicio = tiempo;
      const progreso = Math.min(1, (tiempo - inicio) / DURACION_TRANSICION_CAMARA_MS);
      const suavizado = 1 - Math.pow(1 - progreso, 3);
      const siguiente: Camara3D = {
        rotAz: normalizeDegrees(origen.rotAz + deltaAz * suavizado),
        tilt: origen.tilt + deltaTilt * suavizado,
      };
      camaraRef.current = siguiente;
      setCamara(siguiente);

      if (progreso < 1) {
        animacionCamaraRef.current = window.requestAnimationFrame(paso);
      } else {
        animacionCamaraRef.current = 0;
      }
    };

    animacionCamaraRef.current = window.requestAnimationFrame(paso);

    return () => {
      if (animacionCamaraRef.current !== 0) {
        window.cancelAnimationFrame(animacionCamaraRef.current);
        animacionCamaraRef.current = 0;
      }
    };
  }, [astroSeleccionado, orientacionCielo.activo, modoMapa, contadorFoco, soloPorEncimaHorizonte]);

  const componerCanvasVisible = useCallback((fasePulso: number) => {
    fasePulsoActualRef.current = fasePulso;
    const canvas = canvasRef.current;
    const base = escenaBaseRef.current;
    if (!canvas || !base) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      astroSeleccionado: astroActual,
      tema: temaActual,
      modoMapa: modoActual,
      dimensiones,
      zoom,
      parametrosProyeccion,
    } = estadoComposicionRef.current;

    const {
      anchoLogicoDibujo,
      altoLogicoDibujo,
      dprEfectivo,
      anchoBufferPx,
      altoBufferPx,
    } = dimensiones;
    if (canvas.width !== anchoBufferPx || canvas.height !== altoBufferPx) {
      canvas.width = anchoBufferPx;
      canvas.height = altoBufferPx;
    }

    ctx.setTransform(dprEfectivo, 0, 0, dprEfectivo, 0, 0);
    ctx.clearRect(0, 0, anchoLogicoDibujo, altoLogicoDibujo);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base.canvas, 0, 0, anchoLogicoDibujo, altoLogicoDibujo);

    const hoverActual = hoverCanvasRef.current;
    if (hoverActual || astroActual) {
      ctx.save();
      const { centroX, centroY, radioHorizonte } = parametrosProyeccion;
      if (zoom.nivelZoom > 1 || zoom.desplazamientoX !== 0 || zoom.desplazamientoY !== 0) {
        ctx.translate(centroX + zoom.desplazamientoX, centroY + zoom.desplazamientoY);
        ctx.scale(zoom.nivelZoom, zoom.nivelZoom);
        ctx.translate(-centroX, -centroY);
      }
      if (modoActual === '2D') {
        ctx.beginPath();
        ctx.arc(centroX, centroY, radioHorizonte, 0, Math.PI * 2);
        ctx.clip();
      }
      if (hoverActual) {
        dibujarIndicadorHover(
          ctx,
          hoverActual,
          astroActual,
          puntosInteractivosRef.current,
          temaActual,
          zoom.nivelZoom
        );
      }
      if (astroActual) {
        dibujarReticulaSeleccion(
          ctx,
          astroActual,
          puntosInteractivosRef.current,
          temaActual,
          obtenerPaletaCeleste(temaActual),
          fasePulso,
          zoom.nivelZoom
        );
      }
      ctx.restore();
    }
  }, []);

  // Effect 1: Renderizado de la escena celeste base en el canvas secundario y composición inmediata
  useEffect(() => {
    const {
      anchoLogicoDibujo: ancho,
      altoLogicoDibujo: alto,
      tamanoLogicoBase: tamanoBase,
      dprEfectivo,
      anchoBufferPx,
      altoBufferPx,
    } = dimensionesLienzo;
    const { nivelZoom, desplazamientoX, desplazamientoY } = zoomActivo;

    let cache = escenaBaseRef.current;
    if (!cache) {
      const canvasBase = document.createElement('canvas');
      canvasBase.width = anchoBufferPx;
      canvasBase.height = altoBufferPx;
      cache = {
        canvas: canvasBase,
        ancho: anchoBufferPx,
        alto: altoBufferPx,
      };
      escenaBaseRef.current = cache;
    } else if (cache.ancho !== anchoBufferPx || cache.alto !== altoBufferPx) {
      cache.canvas.width = anchoBufferPx;
      cache.canvas.height = altoBufferPx;
      cache.ancho = anchoBufferPx;
      cache.alto = altoBufferPx;
    }

    const ctxBase = cache.canvas.getContext('2d');
    if (!ctxBase) return;

    const cx = ancho / 2;
    const cy = alto / 2;
    const radio = tamanoBase / 2 - calcularMargenRadio2D(tamanoBase);
    const paleta = obtenerPaletaCeleste(tema);

    const incluirBajoHorizonte = !soloPorEncimaHorizonte;
    const limiteMagnitudEstrellas =
      instrumentoActivo === 'Todos' ? undefined : magnitudLimiteVisible;

    const parametrosProyeccion: ParametrosProyeccionBoveda = {
      modo: modoMapa === '2D' ? '2d' : '3d',
      tamanoLogico: tamanoBase,
      anchoLogico: ancho,
      altoLogico: alto,
      centroX: cx,
      centroY: cy,
      radioHorizonte: radio,
      azimutCamaraDeg: camara.rotAz,
      altitudCamaraDeg: camara.tilt,
      nivelZoom,
      desplazamientoX,
      desplazamientoY,
      incluirBajoHorizonte,
    };

    const proyectarFn = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, parametrosProyeccion));

    ctxBase.setTransform(dprEfectivo, 0, 0, dprEfectivo, 0, 0);
    ctxBase.clearRect(0, 0, ancho, alto);
    ctxBase.fillStyle = paleta.background;
    ctxBase.fillRect(0, 0, ancho, alto);

    ctxBase.save();
    if (nivelZoom > 1 || desplazamientoX !== 0 || desplazamientoY !== 0) {
      ctxBase.translate(cx + desplazamientoX, cy + desplazamientoY);
      ctxBase.scale(nivelZoom, nivelZoom);
      ctxBase.translate(-cx, -cy);
    }

    const interactivos: ObjetoHover[] = [];
    const constelacionesInteractivas: ConstelacionInteractiva[] = [];
    const constelacionesMapaInteractivas: ConstelacionInteractivaMapa[] = [];
    const etiquetasStarHopping: EtiquetaPendiente[] = [];
    let etiquetaConstelacionActiva: EtiquetaPendiente | null = null;
    const posicionObservador =
      modoMapa === '2D'
        ? { x: cx, y: cy }
        : proyectarCoordenadasHorizontalesBase(0, camara.rotAz, {
            ...parametrosProyeccion,
            factorRadio: 0,
          });

    if (modoMapa === '2D') {
      dibujarBaseMapa2D(
        ctxBase,
        ancho,
        alto,
        parametrosProyeccion,
        paleta,
        tema,
        incluirBajoHorizonte,
        nivelZoom,
        estadoCrepusculo
      );
      ctxBase.save();
      ctxBase.beginPath();
      ctxBase.arc(cx, cy, radio, 0, Math.PI * 2);
      ctxBase.clip();
    } else {
      dibujarBaseMapa3D(
        ctxBase,
        ancho,
        alto,
        parametrosProyeccion,
        paleta,
        tema,
        nivelZoom,
        estadoCrepusculo
      );
      ctxBase.save();
    }

    // Banda sutil de la Vía Láctea bajo los asterismos y estrellas (recortada al horizonte)
    if (focusedBodyId === null) {
      dibujarViaLacteaSutil(ctxBase, nodosViaLactea, parametrosProyeccion, tema, nivelZoom);
    }

    // Retícula cenital minimalista (2D) o marcador del observador en el centro del plano horizontal (3D)
    dibujarMarcadorObservador(
      ctxBase,
      posicionObservador.x,
      posicionObservador.y,
      tema,
      nivelZoom,
      modoMapa === '2D' ? '2d' : '3d'
    );

    const margenObservador =
      (modoMapa === '2D' ? 12 : 15) / Math.sqrt(Math.max(1, nivelZoom));
    const cajaObservador: CajaEtiqueta = {
      x1: posicionObservador.x - margenObservador,
      y1: posicionObservador.y - margenObservador,
      x2: posicionObservador.x + margenObservador,
      y2: posicionObservador.y + margenObservador,
    };

    let etiquetasConstelaciones: EtiquetaPendiente[] = [];
    let etiquetasEstrellas: EtiquetaPendiente[] = [];
    let etiquetasMessier: EtiquetaPendiente[] = [];
    let etiquetasCuerpos: EtiquetaPendiente[] = [];

    if (focusedBodyId !== null) {
      // Modo Foco reactivo: mantiene horizonte/cardinales y aísla únicamente el objeto enfocado
      const cuerpoEnfocado = cuerpos.find((c) => c.id === focusedBodyId);
      const constelacionEnfocada = !cuerpoEnfocado
        ? listaConstelacionesFoco.find((c) => c.codigo === focusedBodyId)
        : undefined;
      const messierEnfocado =
        !cuerpoEnfocado && !constelacionEnfocada
          ? listaMessierFoco.find((m) => m.id === focusedBodyId)
          : undefined;
      const estrellaEnfocada =
        !cuerpoEnfocado && !constelacionEnfocada && !messierEnfocado
          ? listaEstrellasFoco.find((e) => e.id === focusedBodyId)
          : undefined;

      if (constelacionEnfocada) {
        etiquetasConstelaciones = dibujarConstelaciones(
          ctxBase,
          [constelacionEnfocada],
          proyectarFn,
          paleta,
          tema,
          constelacionesInteractivas,
          soloPorEncimaHorizonte,
          true,
          nivelZoom
        );
        const estrellasMiembro = obtenerEstrellasDeConstelacion(
          constelacionEnfocada.codigo,
          listaEstrellasFoco
        );
        etiquetasEstrellas = dibujarEstrellas(
          ctxBase,
          estrellasMiembro,
          proyectarFn,
          paleta,
          tema,
          interactivos,
          soloPorEncimaHorizonte,
          undefined,
          nivelZoom
        );
        const targetConst = constelacionesInteractivas[0];
        if (targetConst) {
          interactivos.push({
            id: targetConst.codigo,
            categoria: 'constelacion',
            nombreCorto: targetConst.nombreEs,
            nombre: targetConst.nombreEs,
            subtitulo: `Constelación · ${targetConst.nombreLatin}`,
            altitud: targetConst.centroAltitud,
            acimut: targetConst.centroAcimut,
            magnitud: null,
            x: targetConst.xCentro,
            y: targetConst.yCentro,
          });
        }
      } else if (cuerpoEnfocado) {
        dibujarTrayectoria(
          ctxBase,
          trayectoria,
          tema,
          paleta,
          proyectarFn,
          soloPorEncimaHorizonte,
          nivelZoom
        );
        etiquetasCuerpos = dibujarCuerpos(
          ctxBase,
          [cuerpoEnfocado],
          tema,
          paleta,
          proyectarFn,
          interactivos,
          soloPorEncimaHorizonte,
          nivelZoom
        );
      } else if (messierEnfocado) {
        dibujarTrayectoria(
          ctxBase,
          trayectoria,
          tema,
          paleta,
          proyectarFn,
          soloPorEncimaHorizonte,
          nivelZoom
        );
        if (
          rutaStarHoppingActiva &&
          mostrarGuiaStarHopping &&
          pasosStarHoppingHorizontales.length > 0
        ) {
          etiquetasStarHopping.push(
            ...dibujarRutaStarHopping(
              ctxBase,
              rutaStarHoppingActiva,
              pasosStarHoppingHorizontales,
              parametrosProyeccion,
              tema,
              soloPorEncimaHorizonte,
              nivelZoom
            )
          );
        }
        etiquetasMessier = dibujarMessier(
          ctxBase,
          [messierEnfocado],
          tema,
          proyectarFn,
          interactivos,
          soloPorEncimaHorizonte,
          nivelZoom
        );
      } else if (estrellaEnfocada) {
        dibujarTrayectoria(
          ctxBase,
          trayectoria,
          tema,
          paleta,
          proyectarFn,
          soloPorEncimaHorizonte,
          nivelZoom
        );
        etiquetasEstrellas = dibujarEstrellas(
          ctxBase,
          [estrellaEnfocada],
          proyectarFn,
          paleta,
          tema,
          interactivos,
          soloPorEncimaHorizonte,
          undefined,
          nivelZoom
        );
      }
    } else {
      etiquetasConstelaciones = mostrarConstelaciones
        ? dibujarConstelaciones(
            ctxBase,
            constelaciones,
            proyectarFn,
            paleta,
            tema,
            constelacionesInteractivas,
            soloPorEncimaHorizonte,
            false,
            nivelZoom,
            constelacionesMapaInteractivas,
            messierPorConstelacion
          )
        : [];

      if (constelacionSeleccionadaId) {
        const constelacionActiva = listaConstelacionesFoco.find(
          (c) => c.codigo === constelacionSeleccionadaId
        );
        if (constelacionActiva) {
          etiquetaConstelacionActiva = dibujarConstelacionResaltada(
            ctxBase,
            constelacionActiva,
            proyectarFn,
            paleta,
            tema,
            soloPorEncimaHorizonte,
            nivelZoom
          );
        }
      }

      etiquetasEstrellas = mostrarEstrellas
        ? dibujarEstrellas(
            ctxBase,
            estrellas,
            proyectarFn,
            paleta,
            tema,
            interactivos,
            soloPorEncimaHorizonte,
            limiteMagnitudEstrellas,
            nivelZoom
          )
        : [];

      etiquetasMessier = mostrarMessier
        ? dibujarMessier(
            ctxBase,
            messier,
            tema,
            proyectarFn,
            interactivos,
            soloPorEncimaHorizonte,
            nivelZoom
          )
        : [];

      if (
        rutaStarHoppingActiva &&
        mostrarGuiaStarHopping &&
        pasosStarHoppingHorizontales.length > 0
      ) {
        etiquetasStarHopping.push(
          ...dibujarRutaStarHopping(
            ctxBase,
            rutaStarHoppingActiva,
            pasosStarHoppingHorizontales,
            parametrosProyeccion,
            tema,
            soloPorEncimaHorizonte,
            nivelZoom
          )
        );
      }

      dibujarTrayectoria(
        ctxBase,
        trayectoria,
        tema,
        paleta,
        proyectarFn,
        soloPorEncimaHorizonte,
        nivelZoom
      );
      etiquetasCuerpos = dibujarCuerpos(
        ctxBase,
        cuerpos,
        tema,
        paleta,
        proyectarFn,
        interactivos,
        soloPorEncimaHorizonte,
        nivelZoom
      );
    }

    const escalaFuenteSeleccion = calcularEscalaFuenteZoom(nivelZoom);
    const etiquetasSeleccionado: EtiquetaPendiente[] = [];
    if (etiquetaConstelacionActiva) {
      etiquetasSeleccionado.push(etiquetaConstelacionActiva);
    }
    if (etiquetasStarHopping.length > 0) {
      etiquetasSeleccionado.push(...etiquetasStarHopping);
    }
    if (astroSeleccionado && astroSeleccionado.categoria !== 'constelacion') {
      const objSeleccionado = interactivos.find(
        (item) =>
          item.id === astroSeleccionado.id &&
          item.categoria === astroSeleccionado.categoria
      );
      if (objSeleccionado && objSeleccionado.categoria !== 'cuerpo') {
        etiquetasSeleccionado.push({
          texto: objSeleccionado.nombreCorto,
          x: objSeleccionado.x + 10 * escalaFuenteSeleccion,
          y: objSeleccionado.y + 3 * escalaFuenteSeleccion,
          color: tema === 'rojo' ? '#ef4444' : paleta.highlightAccent,
          fuente: `bold ${(11 * escalaFuenteSeleccion).toFixed(2)}px system-ui, sans-serif`,
          alineacion: 'left',
          altura: 11 * escalaFuenteSeleccion,
        });
      }
    }

    const etiquetasSatelite: EtiquetaPendiente[] = paseSateliteRenderizado
      ? dibujarPaseSatelite(
          ctxBase,
          paseSateliteRenderizado,
          puntoSateliteActual,
          parametrosProyeccion,
          tema,
          nivelZoom
        )
      : [];

    dibujarEtiquetasPrioritarias(
      ctxBase,
      [
        etiquetasSatelite,
        etiquetasSeleccionado,
        etiquetasCuerpos,
        etiquetasMessier,
        etiquetasEstrellas,
        etiquetasConstelaciones,
      ],
      ancho,
      alto,
      paleta,
      tema,
      nivelZoom,
      [cajaObservador]
    );

    ctxBase.restore();
    ctxBase.restore();
    puntosInteractivosRef.current = interactivos;
    constelacionesInteractivasRef.current = constelacionesInteractivas;
    constelacionesMapaInteractivasRef.current = constelacionesMapaInteractivas;
    estadoComposicionRef.current = {
      astroSeleccionado,
      tema,
      modoMapa,
      dimensiones: dimensionesLienzo,
      zoom: zoomActivo,
      parametrosProyeccion,
    };

    const faseInicial =
      astroSeleccionado && !prefiereMovimientoReducido()
        ? (Math.sin(performance.now() / 320) + 1) / 2
        : 0.5;
    componerCanvasVisible(faseInicial);
  }, [
    cuerpos,
    estrellas,
    messier,
    constelaciones,
    listaEstrellasFoco,
    listaMessierFoco,
    listaConstelacionesFoco,
    tema,
    modoMapa,
    camara,
    dimensionesLienzo,
    zoomActivo,
    bovedaExpandida,
    mostrarConstelaciones,
    mostrarEstrellas,
    mostrarMessier,
    soloPorEncimaHorizonte,
    instrumentoActivo,
    trayectoria,
    magnitudLimiteVisible,
    astroSeleccionado,
    constelacionSeleccionadaId,
    rutaStarHoppingActiva,
    mostrarGuiaStarHopping,
    pasosStarHoppingHorizontales,
    messierPorConstelacion,
    focusedBodyId,
    nodosViaLactea,
    estadoCrepusculo,
    paseSateliteRenderizado,
    puntoSateliteActual,
    componerCanvasVisible,
  ]);

  // Effect 2: Bucle independiente de animación de la retícula pulsante (sin reiniciar al mover cámara)
  useEffect(() => {
    if (!hayAstroSeleccionado || prefiereMovimientoReducido()) {
      return;
    }

    let animacionId = 0;
    const animar = (tiempo: number) => {
      const fase = (Math.sin(tiempo / 320) + 1) / 2;
      componerCanvasVisible(fase);
      animacionId = window.requestAnimationFrame(animar);
    };
    animacionId = window.requestAnimationFrame(animar);

    return () => {
      window.cancelAnimationFrame(animacionId);
    };
  }, [hayAstroSeleccionado, componerCanvasVisible]);

  const buscarAstroEnCoordenadas = (
    clientX: number,
    clientY: number,
    esTactil: boolean
  ): ObjetoHover | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const { zoom, parametrosProyeccion } = estadoComposicionRef.current;
    const coordenadas = convertirPunteroACoordenadasLogicas(
      clientX,
      clientY,
      rect,
      parametrosProyeccion
    );
    if (!coordenadas) return null;

    const { xBase: posX, yBase: posY, escalaCssX, escalaCssY } = coordenadas;
    const escalaMedia = (escalaCssX + escalaCssY) / 2;
    const esMovilOTactil = esTactil || esEntornoMovilOTactil();
    const { radioAstroPx, radioConstelacionPx } = calcularRadiosCapturaCanvas(
      esMovilOTactil,
      zoom.nivelZoom
    );
    // Prioridad 1: toque directo sobre un astro puntual (<= 14 px escritorio, <= 22 px móvil/táctil con zoom < 1.5)
    const umbralAstroBase = radioAstroPx / zoom.nivelZoom;
    const candidatos: { obj: ObjetoHover; dist: number }[] = [];
    let distMin = umbralAstroBase;

    for (const obj of puntosInteractivosRef.current) {
      if (obj.categoria === 'constelacion') continue;
      const dist = Math.hypot(obj.x - posX, obj.y - posY);
      if (dist <= umbralAstroBase) {
        candidatos.push({ obj, dist });
        if (dist < distMin) distMin = dist;
      }
    }

    if (candidatos.length > 0) {
      const prioridadCategoria: Record<CategoriaAstro, number> = {
        cuerpo: 4,
        messier: 3,
        estrella: 2,
        constelacion: 1,
      };

      const margenCercano = (5 * escalaMedia) / zoom.nivelZoom;
      const margenDesempate = (1.5 * escalaMedia) / zoom.nivelZoom;
      const cercanos = candidatos.filter((c) => c.dist <= distMin + margenCercano);
      cercanos.sort((a, b) => {
        const diffPrio =
          prioridadCategoria[b.obj.categoria] - prioridadCategoria[a.obj.categoria];
        if (diffPrio !== 0) return diffPrio;
        const diffDist = a.dist - b.dist;
        if (Math.abs(diffDist) > margenDesempate) return diffDist;
        return (a.obj.magnitud ?? 99) - (b.obj.magnitud ?? 99);
      });

      return cercanos[0].obj;
    }

    // Prioridad 2: toque sobre la etiqueta/centroide proyectado de una constelación visible (<= 26 px escritorio, <= 32 px móvil/táctil con zoom < 1.5)
    const umbralEtiquetaConstBase = radioConstelacionPx / zoom.nivelZoom;
    let mejorEtiquetaConst: ConstelacionInteractivaMapa | null = null;
    let distEtiquetaMin = umbralEtiquetaConstBase;

    for (const c of constelacionesMapaInteractivasRef.current) {
      const distEtiqueta = Math.hypot(c.xEtiqueta - posX, c.yEtiqueta - posY);
      if (distEtiqueta <= distEtiquetaMin) {
        distEtiquetaMin = distEtiqueta;
        mejorEtiquetaConst = c;
      }
    }

    if (mejorEtiquetaConst) {
      const constInfo = constelacionesInteractivasRef.current.find(
        (item) => item.codigo === mejorEtiquetaConst.codigoIAU
      );
      return {
        id: mejorEtiquetaConst.codigoIAU,
        categoria: 'constelacion',
        nombreCorto: mejorEtiquetaConst.nombre,
        nombre: mejorEtiquetaConst.nombre,
        subtitulo: constInfo
          ? `Constelación · ${constInfo.nombreLatin}`
          : `Constelación · ${mejorEtiquetaConst.codigoIAU}`,
        altitud: mejorEtiquetaConst.altitudCentroDeg,
        acimut: mejorEtiquetaConst.azimutCentroDeg,
        magnitud: null,
        x: mejorEtiquetaConst.xEtiqueta,
        y: mejorEtiquetaConst.yEtiqueta,
      };
    }

    // Prioridad 3: respaldo sobre trazos de constelaciones visibles
    const umbralConst = ((esTactil ? 20 : 12) * escalaMedia) / zoom.nivelZoom;
    let mejorConst: ConstelacionInteractiva | null = null;
    let distConstMin = umbralConst;

    for (const c of constelacionesInteractivasRef.current) {
      const distCentro = Math.hypot(c.xCentro - posX, c.yCentro - posY);
      if (distCentro < distConstMin) {
        distConstMin = distCentro;
        mejorConst = c;
      }
      for (const seg of c.segmentos2D) {
        const dSeg = distanciaPuntoASegmento(posX, posY, seg.x1, seg.y1, seg.x2, seg.y2);
        if (dSeg < distConstMin) {
          distConstMin = dSeg;
          mejorConst = c;
        }
      }
    }

    if (!mejorConst) return null;

    return {
      id: mejorConst.codigo,
      categoria: 'constelacion',
      nombreCorto: mejorConst.nombreEs,
      nombre: mejorConst.nombreEs,
      subtitulo: `Constelación · ${mejorConst.nombreLatin}`,
      altitud: mejorConst.centroAltitud,
      acimut: mejorConst.centroAcimut,
      magnitud: null,
      x: mejorConst.xCentro,
      y: mejorConst.yCentro,
    };
  };

  const buscarAstroEnPuntero = (e: PointerEvent<HTMLCanvasElement>): ObjetoHover | null =>
    buscarAstroEnCoordenadas(e.clientX, e.clientY, e.pointerType === 'touch');

  const programarComposicionHover = useCallback(() => {
    if (rafHoverRef.current !== 0) return;
    rafHoverRef.current = window.requestAnimationFrame(() => {
      rafHoverRef.current = 0;
      componerCanvasVisible(fasePulsoActualRef.current);
    });
  }, [componerCanvasVisible]);

  const limpiarHover = useCallback(() => {
    if (timerHoverRef.current !== 0) {
      window.clearTimeout(timerHoverRef.current);
      timerHoverRef.current = 0;
    }
    if (hoverCanvasRef.current !== null) {
      hoverCanvasRef.current = null;
      programarComposicionHover();
    }
    setHoverInfo((prev) => (prev === null ? prev : null));
  }, [programarComposicionHover]);

  const inspeccionarPuntero = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const { zoom, parametrosProyeccion } = estadoComposicionRef.current;
      const coordenadas = convertirPunteroACoordenadasLogicas(
        clientX,
        clientY,
        rect,
        parametrosProyeccion
      );
      if (!coordenadas) return;

      const anterior = hoverCanvasRef.current;
      const siguiente = resolverAstroHoverConHisteresis(
        coordenadas.xBase,
        coordenadas.yBase,
        zoom.nivelZoom,
        anterior,
        puntosInteractivosRef.current,
        constelacionesInteractivasRef.current
      );

      hoverCanvasRef.current = siguiente;
      const cambioObjetivo =
        anterior?.id !== siguiente?.id || anterior?.categoria !== siguiente?.categoria;

      if (!cambioObjetivo) return;

      programarComposicionHover();

      if (timerHoverRef.current !== 0) {
        window.clearTimeout(timerHoverRef.current);
      }
      timerHoverRef.current = window.setTimeout(() => {
        timerHoverRef.current = 0;
        const objetivoEstable = hoverCanvasRef.current;
        setHoverInfo((prev) => {
          if (
            prev?.id === objetivoEstable?.id &&
            prev?.categoria === objetivoEstable?.categoria
          ) {
            return prev;
          }
          return objetivoEstable;
        });
      }, RETARDO_ESTABILIZACION_HOVER_MS);
    },
    [programarComposicionHover]
  );

  const seleccionarAstroDesdeMapa = useCallback(
    (encontrado: ObjetoHover) => {
      setPanelCapasAbierto(false);
      if (encontrado.categoria === 'constelacion') {
        setConstelacionPreviaId(null);
      } else if (constelacionSeleccionadaId && !tourConstelaciones.activo) {
        setConstelacionPreviaId(constelacionSeleccionadaId);
      }
      if (encontrado.categoria === 'messier') {
        setMostrarGuiaStarHopping(true);
      }
      setIdSeleccionadoDesdeMapa(encontrado.id);
      if (onSeleccionarAstroProp) {
        onSeleccionarAstroProp({
          id: encontrado.id,
          nombre: encontrado.nombreCorto,
          categoria: encontrado.categoria,
        });
      } else {
        seleccionarAstroObs(encontrado.id, { abrirFicha: false });
      }
      volarCamaraHacia(encontrado.acimut, encontrado.altitud);
    },
    [
      constelacionSeleccionadaId,
      tourConstelaciones.activo,
      onSeleccionarAstroProp,
      seleccionarAstroObs,
      volarCamaraHacia,
    ]
  );

  const deseleccionarAstro = useCallback(() => {
    setConstelacionPreviaId(null);
    setIdSeleccionadoDesdeMapa(null);
    if (onClearFocus) {
      onClearFocus();
    } else {
      onSeleccionarAstro(null);
    }
  }, [onClearFocus, onSeleccionarAstro]);

  const enfocarConstelacionTour = useCallback(
    (constelacionPaso: ConstelacionCalculada | null) => {
      if (!constelacionPaso) return;
      const viva =
        datosAstrosRef.current.constelaciones.find(
          (c) => c.codigo === constelacionPaso.codigo
        ) ?? constelacionPaso;

      setIdSeleccionadoDesdeMapa(viva.codigo);
      if (onSeleccionarAstroProp) {
        onSeleccionarAstroProp({
          id: viva.codigo,
          nombre: viva.nombreEs,
          categoria: 'constelacion',
        });
      } else {
        seleccionarAstroObs(viva.codigo, { abrirFicha: false });
      }
      volarCamaraHacia(viva.centroAcimut, viva.centroAltitud);
    },
    [onSeleccionarAstroProp, seleccionarAstroObs, volarCamaraHacia]
  );

  const manejarCerrarTour = useCallback(() => {
    tourConstelaciones.cerrarTour();
    deseleccionarAstro();
  }, [tourConstelaciones, deseleccionarAstro]);

  const manejarAlternarTour = useCallback(() => {
    if (tourConstelaciones.activo) {
      manejarCerrarTour();
      return;
    }
    const primera = tourConstelaciones.iniciarTour();
    enfocarConstelacionTour(primera);
  }, [tourConstelaciones, manejarCerrarTour, enfocarConstelacionTour]);

  const manejarSiguientePasoTour = useCallback(() => {
    const siguiente = tourConstelaciones.siguientePaso();
    enfocarConstelacionTour(siguiente);
  }, [tourConstelaciones, enfocarConstelacionTour]);

  const manejarPasoAnteriorTour = useCallback(() => {
    const anterior = tourConstelaciones.pasoAnterior();
    enfocarConstelacionTour(anterior);
  }, [tourConstelaciones, enfocarConstelacionTour]);

  const seleccionarMessierDesdeConstelacion = useCallback(
    (messierId: string) => {
      const obj = datosAstrosRef.current.messier.find((m) => m.id === messierId);
      if (!obj) return;
      if (constelacionSeleccionadaId) {
        setConstelacionPreviaId(constelacionSeleccionadaId);
      }
      const nombreCorto = obj.nombreComun ? `${obj.id} · ${obj.nombreComun}` : obj.id;
      setMostrarGuiaStarHopping(true);
      setIdSeleccionadoDesdeMapa(obj.id);
      if (onSeleccionarAstroProp) {
        onSeleccionarAstroProp({
          id: obj.id,
          nombre: nombreCorto,
          categoria: 'messier',
        });
      } else {
        seleccionarAstroObs(obj.id, { abrirFicha: false });
      }
      volarCamaraHacia(obj.acimut, obj.altitud);
    },
    [constelacionSeleccionadaId, onSeleccionarAstroProp, seleccionarAstroObs, volarCamaraHacia]
  );

  const constelacionPrevia = useMemo(
    () =>
      constelacionPreviaId
        ? listaConstelacionesFoco.find((c) => c.codigo === constelacionPreviaId) ?? null
        : null,
    [constelacionPreviaId, listaConstelacionesFoco]
  );

  const volverAConstelacionPrevia = useCallback(() => {
    if (!constelacionPrevia) return;
    setConstelacionPreviaId(null);
    setIdSeleccionadoDesdeMapa(constelacionPrevia.codigo);
    if (onSeleccionarAstroProp) {
      onSeleccionarAstroProp({
        id: constelacionPrevia.codigo,
        nombre: constelacionPrevia.nombreEs,
        categoria: 'constelacion',
      });
    } else {
      seleccionarAstroObs(constelacionPrevia.codigo, { abrirFicha: false });
    }
    volarCamaraHacia(constelacionPrevia.centroAcimut, constelacionPrevia.centroAltitud);
  }, [constelacionPrevia, onSeleccionarAstroProp, seleccionarAstroObs, volarCamaraHacia]);

  const volverAlTourNocturno = useCallback(() => {
    detenerSimulacionPase();
    setIdPaseSateliteSeleccionado(null);
    setConstelacionPreviaId(null);
    enfocarConstelacionTour(tourConstelaciones.constelacionActual);
  }, [detenerSimulacionPase, enfocarConstelacionTour, tourConstelaciones.constelacionActual]);

  const seleccionarPaseSatelite = useCallback(
    (pase: PasoVisibleSatelite) => {
      detenerSimulacionPase();
      setSelectorSatelitesAbierto(false);
      setIdPaseSateliteSeleccionado(pase.idPase);
      if (hayAstroSeleccionado) {
        deseleccionarAstro();
      }
      volarCamaraHacia(pase.azimutCulminacionDeg, pase.altitudMaximaDeg);
    },
    [detenerSimulacionPase, hayAstroSeleccionado, deseleccionarAstro, volarCamaraHacia]
  );

  const cerrarPaseSatelite = useCallback(() => {
    detenerSimulacionPase();
    setIdPaseSateliteSeleccionado(null);
  }, [detenerSimulacionPase]);

  const simularPaseSatelite = useCallback(
    (pase: PasoVisibleSatelite) => {
      if (simulandoPaseId === pase.idPase) {
        detenerSimulacionPase();
        return;
      }

      detenerSimulacionPase();
      obs.establecerFecha(new Date(pase.inicioMs));
      volarCamaraHacia(pase.azimutCulminacionDeg, pase.altitudMaximaDeg);

      if (prefiereMovimientoReducido()) {
        return;
      }

      setSimulandoPaseId(pase.idPase);
      let cursorMs = pase.inicioMs;
      const duracionMs = Math.max(60_000, pase.finMs - pase.inicioMs);
      const pasoSimulacionMs = Math.max(4000, Math.round(duracionMs / 45));

      timerSimulacionPaseRef.current = window.setInterval(() => {
        cursorMs += pasoSimulacionMs;
        if (cursorMs >= pase.finMs) {
          obs.establecerFecha(new Date(pase.finMs));
          detenerSimulacionPase();
          return;
        }
        obs.establecerFecha(new Date(cursorMs));
      }, 200);
    },
    [simulandoPaseId, detenerSimulacionPase, obs, volarCamaraHacia]
  );

  const apuntarSateliteEnBrujula = useCallback(
    (pase: PasoVisibleSatelite) => {
      const puntoVivo = interpolarPosicionSateliteEnPase(pase, obs.fechaSeleccionada.getTime());
      const usarVivo = Boolean(puntoVivo && puntoVivo.altitudDeg > 0);
      const acimut = usarVivo && puntoVivo ? puntoVivo.azimutDeg : pase.azimutCulminacionDeg;
      const altitud = usarVivo && puntoVivo ? puntoVivo.altitudDeg : pase.altitudMaximaDeg;

      obs.apuntarObjetivoEnBrujula({
        id: `satelite-${pase.sateliteId}`,
        nombre: usarVivo ? pase.nombreSatelite : `${pase.nombreSatelite} (Máx)`,
        acimut,
        altitud,
        color: tema === 'rojo' ? '#ef4444' : '#38bdf8',
      });
    },
    [obs, tema]
  );

  const calcularDeltaRotacion2D = (
    xAnterior: number,
    yAnterior: number,
    xActual: number,
    yActual: number
  ): number => {
    const dx = xActual - xAnterior;
    const canvas = canvasRef.current;
    const rect = canvas?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return dx * 0.45;
    }

    const cxCss = rect.left + rect.width / 2;
    const cyCss = rect.top + rect.height / 2;
    const radioAnterior = Math.hypot(xAnterior - cxCss, yAnterior - cyCss);
    const radioActual = Math.hypot(xActual - cxCss, yActual - cyCss);

    if (
      radioAnterior < RADIO_MINIMO_GIRO_CIRCULAR_PX ||
      radioActual < RADIO_MINIMO_GIRO_CIRCULAR_PX
    ) {
      return dx * 0.45;
    }

    const anguloAnterior = Math.atan2(yAnterior - cyCss, xAnterior - cxCss);
    const anguloActual = Math.atan2(yActual - cyCss, xActual - cxCss);
    const deltaRad = Math.atan2(
      Math.sin(anguloActual - anguloAnterior),
      Math.cos(anguloActual - anguloAnterior)
    );
    return (deltaRad * 180) / Math.PI;
  };

  const aplicarPanLogico = (dxCss: number, dyCss: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const { anchoLogicoDibujo, altoLogicoDibujo } = estadoComposicionRef.current.dimensiones;
    const escalaX = anchoLogicoDibujo / rect.width;
    const escalaY = altoLogicoDibujo / rect.height;

    setEstadoZoom((prev) =>
      acotarEstadoZoom(
        {
          ...prev,
          desplazamientoX: prev.desplazamientoX + dxCss * escalaX,
          desplazamientoY: prev.desplazamientoY + dyCss * escalaY,
        },
        anchoLogicoDibujo,
        altoLogicoDibujo
      )
    );
  };

  const manejarPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (bovedaExpandida) {
      reiniciarTemporizadorAutoOcultar();
    }
    punterosActivosRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (punterosActivosRef.current.size >= 2) {
      multipunteroActivoRef.current = true;
      if (arrastreRef.current) {
        arrastreRef.current.multipuntero = true;
        arrastreRef.current.movido = true;
      }

      if (punterosActivosRef.current.size === 2) {
        const [p1, p2] = Array.from(punterosActivosRef.current.values());
        cancelarAnimacionCamara();
        cancelarRafArrastre();
        arrastreRef.current = null;
        pellizcoRef.current = {
          activo: true,
          distanciaInicial: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
          zoomInicial: estadoZoomRef.current.nivelZoom,
          desplInicialX: estadoZoomRef.current.desplazamientoX,
          desplInicialY: estadoZoomRef.current.desplazamientoY,
        };
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }
      return;
    }

    const puedePan = estadoZoomRef.current.nivelZoom > ZOOM_MINIMO_BOVEDA;
    const modoGesto: 'orbita3d' | 'rotar2d' | 'pan2d' = puedePan
      ? 'pan2d'
      : modoMapa === '3D'
        ? 'orbita3d'
        : 'rotar2d';

    cancelarAnimacionCamara();
    cancelarRafArrastre();
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.setPointerCapture(e.pointerId);
    }

    arrastreRef.current = {
      activo: true,
      modo: modoGesto,
      pointerId: e.pointerId,
      inicioX: e.clientX,
      inicioY: e.clientY,
      ultimoX: e.clientX,
      ultimoY: e.clientY,
      movido: false,
      multipuntero: false,
    };
  };

  const manejarPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (bovedaExpandida) {
      reiniciarTemporizadorAutoOcultar();
    }

    if (punterosActivosRef.current.has(e.pointerId)) {
      punterosActivosRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pellizco = pellizcoRef.current;
      if (pellizco?.activo && punterosActivosRef.current.size >= 2) {
        const [p1, p2] = Array.from(punterosActivosRef.current.values());
        const distanciaActual = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const factor = distanciaActual / Math.max(1, pellizco.distanciaInicial);
        const nuevoZoom = Math.round(pellizco.zoomInicial * factor * 20) / 20;
        const canvas = canvasRef.current;
        const rect = canvas?.getBoundingClientRect();
        const { anchoLogicoDibujo, altoLogicoDibujo } = estadoComposicionRef.current.dimensiones;
        const centroActualCssX = (p1.x + p2.x) / 2;
        const centroActualCssY = (p1.y + p2.y) / 2;
        const focoActualX =
          rect && rect.width > 0
            ? ((centroActualCssX - rect.left) * anchoLogicoDibujo) / rect.width
            : anchoLogicoDibujo / 2;
        const focoActualY =
          rect && rect.height > 0
            ? ((centroActualCssY - rect.top) * altoLogicoDibujo) / rect.height
            : altoLogicoDibujo / 2;

        setEstadoZoom(
          calcularZoomFocalBoveda(
            {
              nivelZoom: pellizco.zoomInicial,
              desplazamientoX: pellizco.desplInicialX,
              desplazamientoY: pellizco.desplInicialY,
            },
            nuevoZoom,
            focoActualX,
            focoActualY,
            anchoLogicoDibujo,
            altoLogicoDibujo
          )
        );
        return;
      }
      if (pellizco?.activo) {
        return;
      }
    }

    const arrastre = arrastreRef.current;
    if (arrastre && arrastre.activo && arrastre.pointerId === e.pointerId) {
      const dx = e.clientX - arrastre.ultimoX;
      const dy = e.clientY - arrastre.ultimoY;
      const dRot2d =
        arrastre.modo === 'rotar2d'
          ? calcularDeltaRotacion2D(arrastre.ultimoX, arrastre.ultimoY, e.clientX, e.clientY)
          : 0;
      if (Math.hypot(e.clientX - arrastre.inicioX, e.clientY - arrastre.inicioY) >= UMBRAL_ARRASTRE_PX) {
        arrastre.movido = true;
        if (orientacionCielo.activo) {
          orientacionCielo.desactivar();
        }
      }
      arrastre.ultimoX = e.clientX;
      arrastre.ultimoY = e.clientY;

      deltaArrastrePendienteRef.current.dx += dx;
      deltaArrastrePendienteRef.current.dy += dy;
      deltaArrastrePendienteRef.current.dRot2d += dRot2d;

      if (rafArrastreRef.current === 0) {
        const modoArrastre = arrastre.modo;
        rafArrastreRef.current = window.requestAnimationFrame(() => {
          rafArrastreRef.current = 0;
          const {
            dx: dxAcum,
            dy: dyAcum,
            dRot2d: dRotAcum,
          } = deltaArrastrePendienteRef.current;
          deltaArrastrePendienteRef.current.dx = 0;
          deltaArrastrePendienteRef.current.dy = 0;
          deltaArrastrePendienteRef.current.dRot2d = 0;
          if (dxAcum === 0 && dyAcum === 0 && dRotAcum === 0) return;

          if (modoArrastre === 'orbita3d') {
            setCamara((prev) => {
              const siguiente: Camara3D = {
                rotAz: normalizeDegrees(prev.rotAz - dxAcum * 0.45),
                tilt: Math.max(12, Math.min(85, prev.tilt + dyAcum * 0.35)),
              };
              camaraRef.current = siguiente;
              return siguiente;
            });
          } else if (modoArrastre === 'rotar2d') {
            setCamara((prev) => {
              const siguiente: Camara3D = {
                ...prev,
                rotAz: normalizeDegrees(prev.rotAz + dRotAcum),
              };
              camaraRef.current = siguiente;
              return siguiente;
            });
          } else {
            aplicarPanLogico(dxAcum, dyAcum);
          }
        });
      }
      return;
    }

    inspeccionarPuntero(e.clientX, e.clientY);
  };

  const manejarPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const estabaEnPellizco = Boolean(pellizcoRef.current?.activo);
    const habiaMultiPuntero =
      multipunteroActivoRef.current || punterosActivosRef.current.size > 1;

    if (punterosActivosRef.current.has(e.pointerId)) {
      punterosActivosRef.current.delete(e.pointerId);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (punterosActivosRef.current.size === 0) {
      multipunteroActivoRef.current = false;
    }

    if (estabaEnPellizco || habiaMultiPuntero) {
      ultimoArrastreTimestampRef.current = performance.now();
      if (punterosActivosRef.current.size === 0) {
        pellizcoRef.current = null;
      }
      arrastreRef.current = null;
      return;
    }

    const arrastre = arrastreRef.current;
    const distanciaTotal =
      arrastre && arrastre.pointerId === e.pointerId
        ? Math.hypot(e.clientX - arrastre.inicioX, e.clientY - arrastre.inicioY)
        : 0;
    const fueArrastre = Boolean(
      arrastre &&
        arrastre.pointerId === e.pointerId &&
        (arrastre.movido || arrastre.multipuntero || distanciaTotal >= UMBRAL_ARRASTRE_PX)
    );

    if (arrastre && arrastre.pointerId === e.pointerId) {
      if (rafArrastreRef.current !== 0) {
        const {
          dx: dxPendiente,
          dy: dyPendiente,
          dRot2d: dRotPendiente,
        } = deltaArrastrePendienteRef.current;
        const modoArrastre = arrastre.modo;
        cancelarRafArrastre();
        if (dxPendiente !== 0 || dyPendiente !== 0 || dRotPendiente !== 0) {
          if (modoArrastre === 'orbita3d') {
            setCamara((prev) => {
              const siguiente: Camara3D = {
                rotAz: normalizeDegrees(prev.rotAz - dxPendiente * 0.45),
                tilt: Math.max(12, Math.min(85, prev.tilt + dyPendiente * 0.35)),
              };
              camaraRef.current = siguiente;
              return siguiente;
            });
          } else if (modoArrastre === 'rotar2d') {
            setCamara((prev) => {
              const siguiente: Camara3D = {
                ...prev,
                rotAz: normalizeDegrees(prev.rotAz + dRotPendiente),
              };
              camaraRef.current = siguiente;
              return siguiente;
            });
          } else if (modoArrastre === 'pan2d') {
            aplicarPanLogico(dxPendiente, dyPendiente);
          }
        }
      }
      arrastreRef.current = null;
    }

    if (fueArrastre) {
      ultimoArrastreTimestampRef.current = performance.now();
      return;
    }

    const encontrado = buscarAstroEnPuntero(e);
    const esInteraccionMovil = esEntornoMovilOTactil(e.pointerType);

    // Vista normal (compacta): si se pulsa un astro se fija en tarjeta flotante;
    // en móvil/táctil un toque simple al vacío NO abre la vista inmersiva (requiere doble toque o botón explícito).
    if (!bovedaExpandida) {
      ultimoAperturaPointerUpRef.current = performance.now();
      if (encontrado) {
        ultimoToqueVacioRef.current = null;
        if (
          astroSeleccionado &&
          astroSeleccionado.id === encontrado.id &&
          onToggleSheet &&
          !isSheetOpen
        ) {
          onToggleSheet(true);
          return;
        }
        seleccionarAstroDesdeMapa(encontrado);
        return;
      }

      if (esInteraccionMovil) {
        if (astroSeleccionado) {
          ultimoToqueVacioRef.current = null;
          deseleccionarAstro();
          return;
        }
        const ahora = performance.now();
        const previo = ultimoToqueVacioRef.current;
        if (
          previo &&
          ahora - previo.timestamp <= VENTANA_DOBLE_TOQUE_MS &&
          Math.hypot(e.clientX - previo.x, e.clientY - previo.y) <= DISTANCIA_MAX_DOBLE_TOQUE_PX
        ) {
          ultimoToqueVacioRef.current = null;
          alternarBovedaExpandida(true);
          return;
        }
        ultimoToqueVacioRef.current = { timestamp: ahora, x: e.clientX, y: e.clientY };
        return;
      }

      ultimoToqueVacioRef.current = null;
      alternarBovedaExpandida(true);
      return;
    }

    // Bóveda Inmersiva: fijar astro en tarjeta flotante discreta antes de abrir la ficha completa
    if (encontrado) {
      if (
        astroSeleccionado &&
        astroSeleccionado.id === encontrado.id &&
        onToggleSheet &&
        !isSheetOpen
      ) {
        onToggleSheet(true);
        return;
      }
      seleccionarAstroDesdeMapa(encontrado);
    } else if (astroSeleccionado) {
      deseleccionarAstro();
    }
  };

  const manejarClickCanvas = (e: MouseEvent<HTMLCanvasElement>) => {
    const ahora = performance.now();
    if (arrastreRef.current?.movido || multipunteroActivoRef.current) return;
    if (ahora - ultimoArrastreTimestampRef.current < UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS) return;
    if (ahora - ultimoAperturaPointerUpRef.current < UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS) return;

    const esInteraccionMovil = esEntornoMovilOTactil();
    const encontrado = buscarAstroEnCoordenadas(e.clientX, e.clientY, esInteraccionMovil);
    if (encontrado) {
      if (
        astroSeleccionado &&
        astroSeleccionado.id === encontrado.id &&
        onToggleSheet &&
        !isSheetOpen
      ) {
        onToggleSheet(true);
        return;
      }
      seleccionarAstroDesdeMapa(encontrado);
      return;
    }

    if (!bovedaExpandida && !esInteraccionMovil) {
      alternarBovedaExpandida(true);
    }
  };

  const manejarPointerCancel = (e: PointerEvent<HTMLCanvasElement>) => {
    if (punterosActivosRef.current.has(e.pointerId)) {
      punterosActivosRef.current.delete(e.pointerId);
    }
    if (punterosActivosRef.current.size === 0) {
      pellizcoRef.current = null;
      multipunteroActivoRef.current = false;
    }
    const arrastre = arrastreRef.current;
    if (arrastre && arrastre.pointerId === e.pointerId) {
      cancelarRafArrastre();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      arrastreRef.current = null;
    }
  };

  const manejarKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (!bovedaExpandida && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      alternarBovedaExpandida(true);
      return;
    }

    if (!bovedaExpandida && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        ajustarZoomDelta(PASO_ZOOM);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        ajustarZoomDelta(-PASO_ZOOM);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        restablecerZoom();
        return;
      }
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (orientacionCielo.activo) orientacionCielo.desactivar();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, rotAz: normalizeDegrees(prev.rotAz - 10) }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (orientacionCielo.activo) orientacionCielo.desactivar();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, rotAz: normalizeDegrees(prev.rotAz + 10) }));
    } else if (modoMapa === '3D' && e.key === 'ArrowUp') {
      e.preventDefault();
      if (orientacionCielo.activo) orientacionCielo.desactivar();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, tilt: Math.min(85, prev.tilt + 5) }));
    } else if (modoMapa === '3D' && e.key === 'ArrowDown') {
      e.preventDefault();
      if (orientacionCielo.activo) orientacionCielo.desactivar();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, tilt: Math.max(12, prev.tilt - 5) }));
    } else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') {
      e.preventDefault();
      centrarVista();
    }
  };

  const manejarFocusControlesInmersivos = () => {
    setControlInmersivoEnfocado(true);
    reiniciarTemporizadorAutoOcultar();
  };

  const manejarBlurControlesInmersivos = (e: FocusEvent<HTMLDivElement>) => {
    const destino = e.relatedTarget;
    if (destino instanceof Node && e.currentTarget.contains(destino)) {
      return;
    }
    setControlInmersivoEnfocado(false);
  };

  const claseBotonVista = (activo: boolean) => {
    if (!activo) {
      return tema === 'rojo'
        ? 'text-red-500/80 hover:text-red-400 hover:bg-red-950/60'
        : 'segmento-hud-inactivo text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]';
    }
    if (tema === 'rojo') {
      return 'bg-red-950/90 text-red-400 border border-red-500 shadow-[0_0_12px_-4px_rgb(239_68_68/0.65)]';
    }
    if (tema === 'claro') {
      return 'bg-sky-700 text-white border border-sky-800 shadow-sm';
    }
    return 'bg-sky-500/20 text-sky-200 border border-sky-400/70 shadow-[0_0_14px_-4px_rgb(56_189_248/0.75)]';
  };

  const claseBotonObjetivo = (activo: boolean) => {
    if (!activo) return 'boton-hud text-[var(--texto-principal)]';
    if (tema === 'rojo') {
      return 'border-red-500 bg-red-950/85 text-red-400 shadow-[0_0_12px_-4px_rgb(239_68_68/0.55)]';
    }
    if (tema === 'claro') {
      return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
    }
    return 'border-sky-400/75 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30 shadow-[0_0_12px_-4px_rgb(56_189_248/0.55)]';
  };

  const etiquetaNelm =
    typeof magnitudLimiteVisible === 'number' && Number.isFinite(magnitudLimiteVisible)
      ? instrumentoActivo !== 'Todos'
        ? `Límite ≤ ${magnitudLimiteVisible.toFixed(1)} mag · ${
            ETIQUETA_INSTRUMENTO[instrumentoActivo]
          }`
        : `NELM ≤ ${magnitudLimiteVisible.toFixed(1)} mag${
            bortle !== undefined ? ` · B${bortle}` : ''
          }`
      : null;

  const manejarAlternarPanelCapas = useCallback(() => {
    setPanelCapasAbierto((prev) => {
      const siguiente = !prev;
      if (siguiente) {
        setSelectorSatelitesAbierto(false);
      }
      return siguiente;
    });
  }, []);

  const manejarCerrarPanelCapas = useCallback(() => {
    setPanelCapasAbierto(false);
  }, []);

  const manejarCambiarProyeccionDock = useCallback(
    (modo: '2d' | '3d') => {
      manejarCambiarModoMapa(modo === '2d' ? '2D' : '3D');
    },
    [manejarCambiarModoMapa]
  );

  const manejarAlternarSatelitesDesdeDock = useCallback(() => {
    setPanelCapasAbierto(false);
    setSelectorSatelitesAbierto((prev) => !prev);
  }, []);

  const manejarAlternarTourDesdeDock = useCallback(() => {
    setPanelCapasAbierto(false);
    manejarAlternarTour();
  }, [manejarAlternarTour]);

  const claseCheckboxCapa = tema === 'rojo' ? 'accent-red-600' : undefined;
  const horaSimulada = formatearHoraEnZona(obs.fechaSeleccionada, obs.coordinates.timezone);
  const controlesOcultosActivos = bovedaExpandida && controlesInmersivosOcultos && !autoOcultarBloqueado;
  const claseVisibilidadFlotante = controlesOcultosActivos
    ? 'opacity-0 pointer-events-none'
    : 'opacity-100 pointer-events-auto';

  const dockMinimalistaBoveda = (
    <DockBovedaMinimalista
      tema={tema}
      bovedaExpandida={bovedaExpandida}
      onAlternarExpansion={() => alternarBovedaExpandida(!bovedaExpandida)}
      modoARActivo={orientacionCielo.activo}
      onAlternarModoAR={() => {
        void manejarAlternarApuntarCielo();
      }}
      panelCapasAbierto={panelCapasAbierto}
      onAlternarPanelCapas={manejarAlternarPanelCapas}
      onCerrarPanelCapas={manejarCerrarPanelCapas}
      modoProyeccion={modoMapa === '2D' ? '2d' : '3d'}
      onCambiarModoProyeccion={manejarCambiarProyeccionDock}
      tourActivo={tourConstelaciones.activo}
      onAlternarTour={manejarAlternarTourDesdeDock}
      tourDeshabilitado={tourConstelaciones.totalPasos === 0}
      satelitesVisibles={selectorSatelitesAbierto || paseSateliteSeleccionado !== null}
      onAlternarSatelites={manejarAlternarSatelitesDesdeDock}
      totalPasosSatelites={pasosSatelitesDia.length}
      mostrarTimeLapse={obs.timeLapseActivo}
      onAlternarTimeLapse={obs.alternarTimeLapse}
      mostrarConstelaciones={obs.preferencias.capas.constelaciones}
      onToggleConstelaciones={(activa) => obs.toggleCapa('constelaciones', activa)}
      mostrarEstrellas={obs.preferencias.capas.estrellas}
      onToggleEstrellas={(activa) => obs.toggleCapa('estrellas', activa)}
      mostrarMessier={obs.preferencias.capas.messier}
      onToggleMessier={(activa) => obs.toggleCapa('messier', activa)}
      onCentrarVista={centrarVista}
      onAbrirBrujula={obs.abrirBrujula}
      posicionHoja="arriba"
    />
  );

  const barraTourNocturno = tourConstelaciones.activo ? (
    <div
      role="region"
      aria-label="Controles del tour nocturno de constelaciones"
      className={`pointer-events-auto w-fit max-w-full mx-auto px-3 py-1.5 rounded-xl border text-xs flex flex-wrap items-center justify-center gap-2 transition-[opacity,border-color,box-shadow] duration-200 motion-reduce:transition-none ${
        bovedaExpandida ? obtenerClaseBarraFlotante(tema) : CLASES_TOOLTIP[tema]
      }`}
    >
      <span
        className={`dato-tabular inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-mono text-[11px] font-semibold ${obtenerClaseMetricaTarjeta(
          tema
        )}`}
      >
        <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>
          Paso {tourConstelaciones.indiceActivo + 1} de {tourConstelaciones.totalPasos}
        </span>
      </span>
      {tourConstelaciones.constelacionActual && (
        <span className="font-display font-bold text-xs sm:text-sm tracking-tight truncate max-w-44 sm:max-w-60">
          {tourConstelaciones.constelacionActual.nombreEs}{' '}
          <span className="font-mono text-[10px] opacity-75">
            ({tourConstelaciones.constelacionActual.codigo})
          </span>
        </span>
      )}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={manejarPasoAnteriorTour}
          disabled={tourConstelaciones.indiceActivo <= 0}
          aria-label="Constelación anterior del tour"
          className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
            tema
          )}`}
        >
          <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Anterior</span>
        </button>
        <button
          type="button"
          onClick={manejarSiguientePasoTour}
          disabled={tourConstelaciones.indiceActivo >= tourConstelaciones.totalPasos - 1}
          aria-label="Siguiente constelación del tour"
          className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimarioTarjeta(
            tema
          )}`}
        >
          <span>Siguiente</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={manejarCerrarTour}
          aria-label="Salir del tour nocturno"
          className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
            tema
          )}`}
        >
          <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Salir</span>
        </button>
      </div>
    </div>
  ) : null;

  const tarjetaFlotanteConstelacion =
    detalleConstelacionSeleccionada && !isSheetOpen ? (
      <div
        role="region"
        aria-label="Tarjeta de constelación seleccionada"
        className={`pointer-events-auto w-full max-w-2xl mx-auto px-4 py-3 rounded-2xl border text-xs flex flex-col gap-2.5 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
          tema
        )}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <span className="font-display font-bold text-sm sm:text-[15px] tracking-tight truncate">
                {detalleConstelacionSeleccionada.nombre}
              </span>
              <span
                className={`dato-tabular px-1.5 py-0.5 rounded-md border font-mono text-[10px] font-bold tracking-wider ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                {detalleConstelacionSeleccionada.codigoIAU}
              </span>
              <span className="text-[11px] opacity-80 truncate">
                {detalleConstelacionSeleccionada.nombreLatin}
              </span>
              {!detalleConstelacionSeleccionada.sobreHorizonte && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${obtenerClaseMetricaTarjeta(
                    tema
                  )}`}
                >
                  <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                  Bajo el horizonte
                </span>
              )}
            </div>

            {detalleConstelacionSeleccionada.resumen && (
              <p className="text-[11px] leading-relaxed opacity-85 line-clamp-2">
                {detalleConstelacionSeleccionada.resumen}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold dato-tabular tracking-tight pt-0.5">
              <span
                className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Alt {detalleConstelacionSeleccionada.altitud.toFixed(1)}°
              </span>
              <span
                className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Az {detalleConstelacionSeleccionada.acimut.toFixed(1)}°
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {tourConstelaciones.activo && (
              <button
                type="button"
                onClick={volverAlTourNocturno}
                aria-label="Volver al tour nocturno de constelaciones"
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                  tema
                )}`}
              >
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Volver al tour</span>
              </button>
            )}

            <button
              type="button"
              onClick={obs.abrirBrujula}
              aria-label={`Apuntar ${detalleConstelacionSeleccionada.nombre} en brújula 3D`}
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                tema
              )}`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Brújula 3D</span>
            </button>

            {onToggleSheet && (
              <button
                type="button"
                onClick={() => onToggleSheet(true)}
                aria-label={`Ver ficha técnica de ${detalleConstelacionSeleccionada.nombre}`}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg border font-semibold cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonPrimarioTarjeta(
                  tema
                )}`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ver ficha técnica</span>
              </button>
            )}

            <button
              type="button"
              onClick={deseleccionarAstro}
              aria-label="Cerrar tarjeta de constelación"
              className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                tema
              )}`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {detalleConstelacionSeleccionada.objetosMessierVisibles.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-current/15">
            <span className="font-mono text-[10px] uppercase tracking-wider opacity-75 mr-1">
              Messier visibles:
            </span>
            {detalleConstelacionSeleccionada.objetosMessierVisibles.slice(0, 6).map((obj) => (
              <button
                key={obj.id}
                type="button"
                onClick={() => seleccionarMessierDesdeConstelacion(obj.id)}
                aria-label={`Seleccionar ${obj.id} (${obj.nombre}) y mostrar ruta estelar`}
                className={`min-h-11 sm:min-h-7 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border font-mono text-[11px] font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildoraMessier(
                  tema
                )}`}
              >
                <span>{obj.id}</span>
                <span className="font-sans font-normal opacity-85 truncate max-w-32">
                  {obj.nombre}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    ) : null;

  const tarjetaFlotanteAstro =
    detalleAstroSeleccionado && !detalleConstelacionSeleccionada && !isSheetOpen ? (
      <div
        role="region"
        aria-label="Tarjeta de astro seleccionado"
        className={`pointer-events-auto w-full max-w-2xl mx-auto px-4 py-3 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
          tema
        )}`}
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
            <span className="font-display font-bold text-sm sm:text-[15px] tracking-tight truncate">
              {detalleAstroSeleccionado.nombre}
            </span>
            <span className="text-[11px] opacity-80 truncate">
              {detalleAstroSeleccionado.subtitulo}
            </span>
            {!detalleAstroSeleccionado.sobreHorizonte && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                Bajo el horizonte
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold dato-tabular tracking-tight">
            {detalleAstroSeleccionado.magnitud !== null && (
              <span
                className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Mag {detalleAstroSeleccionado.magnitud.toFixed(1)}
              </span>
            )}
            {detalleAstroSeleccionado.altitud !== null && (
              <span
                className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Alt {detalleAstroSeleccionado.altitud.toFixed(1)}°
              </span>
            )}
            {detalleAstroSeleccionado.acimut !== null && (
              <span
                className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Az {detalleAstroSeleccionado.acimut.toFixed(1)}°
              </span>
            )}
          </div>
          {rutaStarHoppingActiva && (
            <div
              className={`dato-tabular inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-medium max-w-full ${obtenerClaseRutaStarHopping(
                tema
              )}`}
            >
              <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                Ruta estelar: {formatearCadenaStarHopping(rutaStarHoppingActiva)}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tourConstelaciones.activo ? (
            <button
              type="button"
              onClick={volverAlTourNocturno}
              aria-label="Volver al tour nocturno de constelaciones"
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                tema
              )}`}
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Volver al tour</span>
            </button>
          ) : constelacionPrevia ? (
            <button
              type="button"
              onClick={volverAConstelacionPrevia}
              aria-label={`Volver a la constelación ${constelacionPrevia.nombreEs}`}
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                tema
              )}`}
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Volver a {constelacionPrevia.nombreEs}</span>
            </button>
          ) : null}

          {rutaStarHoppingActiva && (
            <button
              type="button"
              aria-pressed={mostrarGuiaStarHopping}
              aria-label={
                mostrarGuiaStarHopping
                  ? 'Ocultar guía de salto estelar'
                  : 'Mostrar guía de salto estelar'
              }
              onClick={() => setMostrarGuiaStarHopping((prev) => !prev)}
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonStarHopping(
                tema,
                mostrarGuiaStarHopping
              )}`}
            >
              <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Guía de salto</span>
            </button>
          )}

          {objetivoDetalleSeleccionado && onToggleObjetivo && (
            <button
              type="button"
              aria-pressed={esObjetivoEnSesion}
              aria-label="Añadir o quitar de objetivos de esta noche"
              onClick={() => onToggleObjetivo(objetivoDetalleSeleccionado)}
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${claseBotonObjetivo(
                esObjetivoEnSesion
              )}`}
            >
              {esObjetivoEnSesion ? (
                <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Objetivo</span>
            </button>
          )}

          <button
            type="button"
            onClick={obs.abrirBrujula}
            aria-label={`Apuntar ${detalleAstroSeleccionado.nombre} en brújula 3D`}
            className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
              tema
            )}`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Brújula 3D</span>
          </button>

          {onToggleSheet && (
            <button
              type="button"
              onClick={() => onToggleSheet(true)}
              aria-label={`Ver ficha técnica de ${detalleAstroSeleccionado.nombre}`}
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-lg border font-semibold cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonPrimarioTarjeta(
                tema
              )}`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Ver ficha técnica</span>
            </button>
          )}

          <button
            type="button"
            onClick={deseleccionarAstro}
            aria-label="Deseleccionar astro"
            className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
              tema
            )}`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    ) : null;

  const tarjetaFlotanteSatelite =
    paseSateliteSeleccionado && !isSheetOpen ? (
      <div
        role="region"
        aria-label="Tarjeta de pase visible de satélite"
        className={`pointer-events-auto w-full max-w-2xl mx-auto px-4 py-3 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
          tema
        )}`}
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
            <Satellite className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-display font-bold text-sm sm:text-[15px] tracking-tight truncate">
              {paseSateliteSeleccionado.nombreSatelite}
            </span>
            <span
              className={`dato-tabular px-2 py-0.5 rounded-md border font-mono text-[10px] font-semibold ${obtenerClaseMetricaTarjeta(
                tema
              )}`}
            >
              Mag{' '}
              {paseSateliteSeleccionado.magnitudEstimada >= 0
                ? `+${paseSateliteSeleccionado.magnitudEstimada.toFixed(1)}`
                : paseSateliteSeleccionado.magnitudEstimada.toFixed(1)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-semibold dato-tabular tracking-tight">
            <span
              className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                tema
              )}`}
            >
              Inicio {paseSateliteSeleccionado.horaInicioTexto} · Az{' '}
              {Math.round(paseSateliteSeleccionado.azimutInicioDeg)}°
            </span>
            <span
              className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                tema
              )}`}
            >
              Culminación {paseSateliteSeleccionado.horaCulminacionTexto} · Alt máx{' '}
              {Math.round(paseSateliteSeleccionado.altitudMaximaDeg)}°
            </span>
            <span
              className={`dato-tabular px-2 py-0.5 rounded-md border ${obtenerClaseMetricaTarjeta(
                tema
              )}`}
            >
              Fin {paseSateliteSeleccionado.horaFinTexto}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tourConstelaciones.activo && (
            <button
              type="button"
              onClick={volverAlTourNocturno}
              aria-label="Volver al tour nocturno de constelaciones"
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                tema
              )}`}
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Volver al tour</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => simularPaseSatelite(paseSateliteSeleccionado)}
            aria-pressed={simulandoPaseId === paseSateliteSeleccionado.idPase}
            aria-label={
              simulandoPaseId === paseSateliteSeleccionado.idPase
                ? `Detener simulación del pase de ${paseSateliteSeleccionado.nombreSatelite}`
                : `Simular pase de ${paseSateliteSeleccionado.nombreSatelite} en la bóveda`
            }
            className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-semibold cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonPrimarioTarjeta(
              tema
            )}`}
          >
            {simulandoPaseId === paseSateliteSeleccionado.idPase ? (
              <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {simulandoPaseId === paseSateliteSeleccionado.idPase
                ? 'Detener simulación'
                : 'Simular pase'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => apuntarSateliteEnBrujula(paseSateliteSeleccionado)}
            aria-label={`Apuntar ${paseSateliteSeleccionado.nombreSatelite} en Brújula 3D`}
            className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
              tema
            )}`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Apuntar Brújula 3D</span>
          </button>

          <button
            type="button"
            onClick={cerrarPaseSatelite}
            aria-label="Cerrar tarjeta de pase de satélite"
            className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
              tema
            )}`}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    ) : null;

  const avisoOrientacionAR = orientacionCielo.mensajeAviso ? (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto w-fit max-w-full mx-auto px-3 py-1.5 rounded-xl border text-xs flex items-center gap-2 transition-colors motion-reduce:transition-none ${
        tema === 'rojo'
          ? 'bg-black/95 border-red-600 text-red-500'
          : bovedaExpandida
            ? obtenerClaseBarraFlotante(tema)
            : CLASES_TOOLTIP[tema]
      }`}
    >
      <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{orientacionCielo.mensajeAviso}</span>
      <button
        type="button"
        onClick={orientacionCielo.limpiarAviso}
        aria-label="Cerrar aviso de sensores de orientación"
        className="min-h-11 min-w-11 sm:min-h-7 sm:min-w-7 inline-flex items-center justify-center rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
      >
        <X className="w-3 h-3" aria-hidden="true" />
      </button>
    </div>
  ) : null;

  const panelSelectorSatelites = selectorSatelitesAbierto ? (
    <div
      role="region"
      aria-label="Selector de próximos pasos visibles de satélites y EEI"
      className={`pointer-events-auto w-full max-w-md mx-auto p-3 rounded-2xl border text-xs space-y-2 transition-colors motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
        tema
      )}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Satellite className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-xs sm:text-sm truncate">
            Pasos visibles · {obs.claveDiaCivil}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setSelectorSatelitesAbierto(false)}
          aria-label="Cerrar selector de satélites"
          className={`min-h-11 min-w-11 sm:min-h-7 sm:min-w-7 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
            tema
          )}`}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {pasosSatelitesDia.length === 0 ? (
        <p className="text-[11px] opacity-80 leading-relaxed">
          No hay pasos brillantes visibles (≥ 15° con el satélite iluminado tras el crepúsculo) en
          las próximas 24 h desde esta ubicación.
        </p>
      ) : (
        <ul
          role="listbox"
          aria-label="Lista de pasos visibles de satélites"
          className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5"
        >
          {pasosSatelitesDia.map((pase) => {
            const seleccionado = paseSateliteSeleccionado?.idPase === pase.idPase;
            const magTexto =
              pase.magnitudEstimada >= 0
                ? `+${pase.magnitudEstimada.toFixed(1)}`
                : pase.magnitudEstimada.toFixed(1);
            return (
              <li key={pase.idPase} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={seleccionado}
                  onClick={() => seleccionarPaseSatelite(pase)}
                  className={`w-full min-h-11 sm:min-h-10 px-2.5 py-1.5 rounded-xl border text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors motion-reduce:transition-none ${
                    seleccionado
                      ? obtenerClaseBotonPrimarioTarjeta(tema)
                      : obtenerClaseBotonSecundarioTarjeta(tema)
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-xs truncate">{pase.nombreSatelite}</div>
                    <div className="dato-tabular font-mono text-[10px] opacity-85">
                      {pase.horaInicioTexto}–{pase.horaFinTexto} · Máx {pase.horaCulminacionTexto}
                    </div>
                  </div>
                  <div className="dato-tabular font-mono text-[11px] font-semibold flex items-center gap-1.5 shrink-0">
                    <span>Alt {Math.round(pase.altitudMaximaDeg)}°</span>
                    <span aria-hidden="true">·</span>
                    <span>Mag {magTexto}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  ) : null;

  const infoCalibracionAR = obtenerInfoPildoraCalibracionAR(
    orientacionCielo.estadoCalibracion,
    orientacionCielo.precisionGrados,
    tema
  );

  const pildoraCalibracionAR = orientacionCielo.activo ? (
    <span
      role="status"
      aria-live="polite"
      data-calibracion-ar={orientacionCielo.estadoCalibracion}
      className={`dato-tabular shrink-0 inline-flex items-center gap-1.5 min-h-8 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold transition-colors motion-reduce:transition-none ${infoCalibracionAR.clase}`}
    >
      <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{infoCalibracionAR.texto}</span>
    </span>
  ) : null;

  const esConstelacionPropiaDelTour =
    tourConstelaciones.activo &&
    constelacionSeleccionadaId !== null &&
    constelacionSeleccionadaId === tourConstelaciones.constelacionActual?.codigo;

  const overlayInferiorActivo: OverlayInferiorBoveda = resolverOverlayInferiorBoveda({
    hayPaseSatelite: paseSateliteSeleccionado !== null,
    hayAstroPuntual: detalleAstroSeleccionado !== null && constelacionSeleccionadaId === null,
    hayConstelacionSeleccionada:
      detalleConstelacionSeleccionada !== null && !esConstelacionPropiaDelTour,
    tourActivo: tourConstelaciones.activo,
    fichaAbierta: isSheetOpen,
  });

  const capaSuperiorBoveda = resolverPrioridadCierreCapa({
    hojaCapasAbierta: panelCapasAbierto,
    selectorSatelitesAbierto,
    overlayInferiorActivo,
    bovedaExpandida,
  });

  useBotonAtrasAndroid({
    capaActiva: capaSuperiorBoveda,
    prioridad: PRIORIDAD_ATRAS_BOVEDA,
    cerrarCapaSuperior: () => {
      if (panelCapasAbierto) {
        setPanelCapasAbierto(false);
        return true;
      }
      if (selectorSatelitesAbierto) {
        setSelectorSatelitesAbierto(false);
        return true;
      }
      if (paseSateliteSeleccionado) {
        detenerSimulacionPase();
        setIdPaseSateliteSeleccionado(null);
        return true;
      }
      if (tourConstelaciones.activo) {
        tourConstelaciones.cerrarTour();
        setIdSeleccionadoDesdeMapa(null);
        if (onClearFocus) {
          onClearFocus();
        } else {
          onSeleccionarAstro(null);
        }
        return true;
      }
      if (hayAstroSeleccionado) {
        setIdSeleccionadoDesdeMapa(null);
        if (onClearFocus) {
          onClearFocus();
        } else {
          onSeleccionarAstro(null);
        }
        return true;
      }
      if (bovedaExpandida) {
        alternarBovedaExpandida(false);
        return true;
      }
      return false;
    },
  });

  const tarjetaFlotanteActiva =
    overlayInferiorActivo === 'satelite'
      ? tarjetaFlotanteSatelite
      : overlayInferiorActivo === 'astro'
        ? tarjetaFlotanteAstro
        : overlayInferiorActivo === 'constelacion'
          ? tarjetaFlotanteConstelacion
          : overlayInferiorActivo === 'tour'
            ? barraTourNocturno
            : null;

  const grupoCardinales = (
    <div
      role="group"
      aria-label="Orientación rápida a puntos cardinales"
      className={`flex items-center gap-0.5 p-0.5 rounded-xl border shrink-0 ${
        tema === 'rojo'
          ? 'bg-black/90 border-red-800/80'
          : 'control-segmentado-hud'
      }`}
    >
      {PUNTOS_CARDINALES_RAPIDOS.map((punto) => {
        const activo = Math.abs(diferenciaAngularCorta(camara.rotAz, punto.azimut)) <= 22.5;
        return (
          <button
            key={punto.clave}
            type="button"
            aria-label={punto.etiqueta}
            aria-pressed={activo}
            onClick={() => orientarACardinal(punto.azimut)}
            className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg border font-mono text-xs font-bold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonCardinal(
              tema,
              activo
            )}`}
          >
            {punto.clave}
          </button>
        );
      })}
    </div>
  );

  const lienzoInteractivo = (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      role="img"
      title={
        !bovedaExpandida
          ? 'Pulsa sobre la bóveda para abrir la vista inmersiva'
          : undefined
      }
      aria-label={
        bovedaExpandida
          ? modoMapa === '3D'
            ? 'Bóveda celeste interactiva en 3D con estrellas, constelaciones, objetos Messier y planetas'
            : 'Mapa celeste interactivo en 2D con rotación libre, estrellas, constelaciones, objetos Messier y planetas'
          : modoMapa === '3D'
            ? 'Bóveda celeste interactiva en 3D. Pulsa para abrir la vista inmersiva o arrastra para girar'
            : 'Mapa celeste interactivo en 2D. Pulsa para abrir la vista inmersiva o arrastra para girar'
      }
      onClick={manejarClickCanvas}
      onKeyDown={manejarKeyDown}
      onPointerDown={manejarPointerDown}
      onPointerMove={manejarPointerMove}
      onPointerUp={manejarPointerUp}
      onPointerCancel={manejarPointerCancel}
      onPointerLeave={() => {
        if (!arrastreRef.current?.activo) {
          limpiarHover();
        }
      }}
      className={
        bovedaExpandida
          ? 'w-full h-full block cursor-grab active:cursor-grabbing touch-none'
          : `w-full h-full max-w-full max-h-full rounded-2xl cursor-grab active:cursor-grabbing touch-none ${
              tema === 'rojo'
                ? 'border border-red-800/70'
                : tema === 'claro'
                  ? 'border border-blue-700/30 shadow-lg shadow-blue-900/15'
                  : 'border border-sky-400/15 shadow-[0_0_44px_-14px_rgb(56_189_248/0.35)]'
            }`
      }
    />
  );

  if (bovedaExpandida) {
    return (
      <div
        role="dialog"
        aria-modal={true}
        aria-label="Bóveda Celeste Expandida"
        data-controles-ocultos={String(controlesOcultosActivos)}
        className={`fixed inset-0 z-50 w-screen h-[100dvh] overflow-hidden ${obtenerClaseFondoInmersivo(
          tema
        )}`}
        onPointerMove={reiniciarTemporizadorAutoOcultar}
        onPointerDown={reiniciarTemporizadorAutoOcultar}
      >
        {/* Lienzo celeste a pantalla completa real (100vw × 100dvh) sin marcos */}
        <div
          ref={contenedorCanvasRef}
          className="absolute inset-0 w-full h-full overflow-hidden"
        >
          {lienzoInteractivo}
        </div>

        {/* Botón mínimo persistente de recuperación de HUD cuando los controles están auto-ocultos */}
        {controlesOcultosActivos && (
          <div className="absolute top-0 left-[max(0.625rem,env(safe-area-inset-left))] sm:left-[max(1rem,env(safe-area-inset-left))] pt-[max(0.75rem,env(safe-area-inset-top))] z-30 pointer-events-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                reiniciarTemporizadorAutoOcultar();
              }}
              aria-label="Mostrar controles HUD de la bóveda"
              className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium opacity-75 hover:opacity-100 focus-visible:opacity-100 cursor-pointer transition-opacity duration-200 motion-reduce:transition-none ${
                tema === 'rojo'
                  ? 'bg-[#000000]/90 border-[#991b1b] text-[#ef4444]'
                  : obtenerClaseBarraFlotante(tema)
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Controles HUD</span>
            </button>
          </div>
        )}

        {/* Barra superior flotante translúcida auto-ocultable */}
        <div
          data-barra-inmersiva="superior"
          onFocusCapture={manejarFocusControlesInmersivos}
          onBlurCapture={manejarBlurControlesInmersivos}
          className={`absolute top-0 left-0 right-0 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] z-20 transition-opacity duration-300 motion-reduce:transition-none ${claseVisibilidadFlotante}`}
        >
          <div
            className={`w-full flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-2xl border text-xs transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseBarraFlotante(
              tema
            )}`}
          >
            {/* Controles horizontales serenos reservados a escritorio (>= lg) */}
            <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0">
              <div
                role="group"
                aria-label="Modo de proyección del mapa"
                className={`flex items-center gap-1 p-0.5 rounded-xl border shrink-0 ${
                  tema === 'rojo'
                    ? 'bg-black/90 border-red-800/80'
                    : 'control-segmentado-hud'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={modoMapa === '2D'}
                  aria-label="Vista 2D Planisferio"
                  onClick={() => manejarCambiarModoMapa('2D')}
                  className={`min-h-11 sm:min-h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-[color,background-color,box-shadow,border-color] motion-reduce:transition-none ${claseBotonVista(
                    modoMapa === '2D'
                  )}`}
                >
                  <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>2D Planisferio</span>
                </button>
                <button
                  type="button"
                  aria-pressed={modoMapa === '3D'}
                  aria-label="Vista 3D Bóveda"
                  onClick={() => manejarCambiarModoMapa('3D')}
                  className={`min-h-11 sm:min-h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-[color,background-color,box-shadow,border-color] motion-reduce:transition-none ${claseBotonVista(
                    modoMapa === '3D'
                  )}`}
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>3D Bóveda</span>
                </button>
              </div>

              {grupoCardinales}

              <button
                type="button"
                aria-label="Centrar bóveda celeste"
                onClick={centrarVista}
                className={`shrink-0 min-h-11 sm:min-h-8 flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                  tema
                )}`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Centrar</span>
              </button>

              <button
                type="button"
                aria-expanded={selectorSatelitesAbierto}
                aria-label="Mostrar próximos pasos visibles de satélites y EEI"
                onClick={() => {
                  setPanelCapasAbierto(false);
                  setSelectorSatelitesAbierto((prev) => !prev);
                }}
                className={`shrink-0 min-h-11 sm:min-h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
                  selectorSatelitesAbierto || paseSateliteSeleccionado
                    ? claseBotonVista(true)
                    : obtenerClaseBotonSecundarioTarjeta(tema)
                }`}
              >
                <Satellite className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Satélites / ISS</span>
                {pasosSatelitesDia.length > 0 && (
                  <span
                    className={`dato-tabular px-1.5 py-0.25 rounded-md border font-mono text-[10px] font-bold ${obtenerClaseMetricaTarjeta(
                      tema
                    )}`}
                  >
                    {pasosSatelitesDia.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                aria-pressed={tourConstelaciones.activo}
                aria-label={
                  tourConstelaciones.activo
                    ? 'Salir del tour nocturno'
                    : 'Iniciar tour nocturno de constelaciones'
                }
                disabled={tourConstelaciones.totalPasos === 0}
                onClick={manejarAlternarTour}
                className={`shrink-0 min-h-11 sm:min-h-8 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${
                  tourConstelaciones.activo
                    ? claseBotonVista(true)
                    : obtenerClaseBotonSecundarioTarjeta(tema)
                }`}
              >
                <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tour nocturno</span>
              </button>

              <div
                role="group"
                aria-label="Controles de zoom de la bóveda"
                className={`flex items-center gap-0.5 p-0.5 rounded-xl border shrink-0 ${
                  tema === 'rojo'
                    ? 'bg-black/90 border-red-800/80'
                    : 'control-segmentado-hud'
                }`}
              >
                <button
                  type="button"
                  aria-label="Alejar zoom"
                  disabled={zoomActivo.nivelZoom <= ZOOM_MINIMO_BOVEDA}
                  onClick={() => ajustarZoomDelta(-PASO_ZOOM)}
                  className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-current/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label="Restablecer zoom a 1x"
                  title="Restablecer zoom a 1.0× (tecla 0)"
                  onClick={restablecerZoom}
                  className="dato-tabular min-h-11 sm:min-h-8 px-2 inline-flex items-center justify-center rounded-lg font-mono text-xs font-semibold hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  {zoomActivo.nivelZoom.toFixed(1)}×
                </button>
                <button
                  type="button"
                  aria-label="Acercar zoom"
                  disabled={zoomActivo.nivelZoom >= ZOOM_MAXIMO_BOVEDA}
                  onClick={() => ajustarZoomDelta(PASO_ZOOM)}
                  className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-current/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-1.5 sm:gap-2 min-w-0 flex-1 lg:flex-initial">
              <div className="flex items-center gap-1.5 min-w-0">
                <BuscadorAstrosCombobox className="w-36 sm:w-52" />
                {pildoraCalibracionAR}
              </div>

              {etiquetaNelm && (
                <span
                  title="Magnitud límite visible estimada según escala Bortle, brillo lunar e instrumento"
                  className={`dato-tabular shrink-0 hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold ${obtenerClaseMetricaTarjeta(
                    tema
                  )}`}
                >
                  {etiquetaNelm}
                </span>
              )}

              <button
                type="button"
                onClick={() => alternarBovedaExpandida(false)}
                aria-label="Cerrar bóveda inmersiva"
                className={`shrink-0 min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                  tema
                )}`}
              >
                <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Salir</span>
                <span className="hidden sm:inline font-mono text-[10px] opacity-75">(Esc)</span>
              </button>
            </div>
          </div>

          {/* Aviso accesible de sensores AR no disponibles */}
          {avisoOrientacionAR && <div className="mt-2">{avisoOrientacionAR}</div>}

          {/* Selector compacto de próximos pasos visibles de satélites */}
          {panelSelectorSatelites && <div className="mt-2">{panelSelectorSatelites}</div>}

          {/* Chip compacto del Modo Foco si se activó desde buscador externo */}
          {focusedBodyId !== null && (
            <div
              role="status"
              aria-live="polite"
              className={`mt-2 w-fit mx-auto px-3 py-1.5 rounded-xl border text-xs flex flex-wrap items-center justify-center gap-2 ${obtenerClaseBarraFlotante(
                tema
              )}`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold max-w-52 truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  En foco: {focusedBodyName ?? astroSeleccionado?.nombre ?? focusedBodyId}
                </span>
              </span>
              <button
                type="button"
                onClick={deseleccionarAstro}
                aria-label="Salir del modo foco y mostrar todo el cielo"
                className="min-h-11 sm:min-h-7 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-current/30 hover:bg-current/10 font-medium cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Mostrar todo</span>
              </button>
            </div>
          )}
        </div>

        {/* Bloque inferior flotante: overlay exclusivo ganador + telemetría editorial + dock minimalista + controles escritorio */}
        <div
          data-barra-inmersiva="inferior"
          data-overlay-inferior={panelCapasAbierto ? 'ninguno' : overlayInferiorActivo}
          onFocusCapture={manejarFocusControlesInmersivos}
          onBlurCapture={manejarBlurControlesInmersivos}
          className="absolute bottom-0 left-0 right-0 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] pb-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex flex-col gap-2 pointer-events-none"
        >
          {!panelCapasAbierto && tarjetaFlotanteActiva}

          {!panelCapasAbierto && !tarjetaFlotanteActiva && hoverInfo && (
            <div
              aria-live="polite"
              aria-atomic="true"
              className={`mx-auto max-w-full px-3.5 py-1.5 rounded-xl border text-xs font-mono flex flex-wrap items-center justify-center gap-x-2 gap-y-1 transition-opacity duration-300 motion-reduce:transition-none ${obtenerClaseBarraFlotante(
                tema
              )} ${controlesOcultosActivos ? 'opacity-0' : 'opacity-100'}`}
            >
              <span className="font-bold text-sm">{hoverInfo.nombre}</span>
              <span className="opacity-80">{hoverInfo.subtitulo}</span>
              <span
                className={`dato-tabular px-1.5 py-0.5 rounded border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Alt: {hoverInfo.altitud}°
              </span>
              <span
                className={`dato-tabular px-1.5 py-0.5 rounded border ${obtenerClaseMetricaTarjeta(
                  tema
                )}`}
              >
                Acimut: {hoverInfo.acimut}°
              </span>
              {hoverInfo.magnitud !== null && (
                <span
                  className={`dato-tabular px-1.5 py-0.5 rounded border ${obtenerClaseMetricaTarjeta(
                    tema
                  )}`}
                >
                  Mag: {hoverInfo.magnitud}
                </span>
              )}
            </div>
          )}

          {/* Reloj local IANA en tipografía flotante editorial (sin caja opaca pesada) */}
          <div
            className={`mx-auto px-2 py-0.5 transition-opacity duration-300 motion-reduce:transition-none ${
              controlesOcultosActivos ? 'opacity-0' : 'opacity-100'
            }`}
          >
            <span
              aria-label="Hora local simulada y estado solar"
              className="reloj-boveda-flotante dato-tabular font-mono text-xs sm:text-[13px] inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 tracking-tight"
            >
              <Clock className="w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />
              <span className="font-semibold">{horaSimulada}</span>
              {obs.estadoSolar && (
                <>
                  <span aria-hidden="true" className="opacity-70">
                    ·
                  </span>
                  <span className="opacity-90">
                    {obs.estadoSolar.fase} · Sol {obs.estadoSolar.altitudSol}°
                  </span>
                </>
              )}
            </span>
          </div>

          {/* Dock minimalista flotante (3 controles esenciales + hoja de capas) */}
          <div
            className={`mx-auto transition-opacity duration-300 motion-reduce:transition-none ${claseVisibilidadFlotante}`}
          >
            {dockMinimalistaBoveda}
          </div>

          {/* Cápsula horizontal de tiempo y capas para escritorio (>= lg) */}
          <div
            role="region"
            aria-label="Controles rápidos de tiempo y capas en bóveda expandida"
            className={`hidden lg:flex w-full px-3.5 py-2 rounded-2xl border text-xs flex-wrap items-center justify-between gap-2.5 transition-[opacity,border-color,box-shadow] duration-300 motion-reduce:transition-none ${obtenerClaseBarraFlotante(
              tema
            )} ${claseVisibilidadFlotante}`}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
              <button
                type="button"
                onClick={() => obs.ajustarTiempoRapido('ahora')}
                className="min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                Ahora
              </button>
              <button
                type="button"
                onClick={() => obs.ajustarTiempoRapido('noche')}
                className="min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                Esta noche
              </button>
              <button
                type="button"
                onClick={() => obs.ajustarTiempoRapido('mas1h')}
                className="min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>+1h</span>
              </button>
              <button
                type="button"
                onClick={obs.alternarTimeLapse}
                aria-pressed={obs.timeLapseActivo}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                  obs.timeLapseActivo
                )}`}
              >
                {obs.timeLapseActivo ? (
                  <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{obs.timeLapseActivo ? 'Pausa' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => obs.cambiarVelocidadTimeLapse(15)}
                aria-pressed={obs.velocidadTimeLapse === 15}
                className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-lg border border-current/25 font-mono cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                  obs.velocidadTimeLapse === 15
                )}`}
              >
                +15 min/s
              </button>
              <button
                type="button"
                onClick={() => obs.cambiarVelocidadTimeLapse(60)}
                aria-pressed={obs.velocidadTimeLapse === 60}
                className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-lg border border-current/25 font-mono cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                  obs.velocidadTimeLapse === 60
                )}`}
              >
                +1 h/s
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="opacity-70 inline-flex items-center gap-1 mr-0.5">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Capas:</span>
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
                <input
                  type="checkbox"
                  className={claseCheckboxCapa}
                  checked={obs.preferencias.capas.constelaciones}
                  onChange={(e) => obs.toggleCapa('constelaciones', e.target.checked)}
                />
                <span>Constelaciones</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
                <input
                  type="checkbox"
                  className={claseCheckboxCapa}
                  checked={obs.preferencias.capas.estrellas}
                  onChange={(e) => obs.toggleCapa('estrellas', e.target.checked)}
                />
                <span>Estrellas</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
                <input
                  type="checkbox"
                  className={claseCheckboxCapa}
                  checked={obs.preferencias.capas.messier}
                  onChange={(e) => obs.toggleCapa('messier', e.target.checked)}
                />
                <span>Messier</span>
              </label>
              <button
                type="button"
                onClick={obs.abrirBrujula}
                aria-label="Apuntar en brújula 3D"
                className="min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 font-medium cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Brújula 3D</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full flex-1 min-h-0 flex flex-col justify-between gap-1.5">
      {/* Cabecera compacta tipo cabina en vista normal */}
      <div
        className={`relative z-20 w-full shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseBarraFlotante(
          tema
        )}`}
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-2 shrink-0">
            <span
              aria-hidden="true"
              className="hud-pulso-vivo w-2 h-2 rounded-full bg-[var(--acento-principal)]"
            />
            <h2 className="etiqueta-telemetria font-semibold text-[11px] sm:text-xs text-[var(--texto-principal)] shrink-0">
              Bóveda Celeste
            </h2>
            <span
              aria-hidden="true"
              className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-[var(--borde-luminoso)] bg-[var(--acento-suave)] font-mono text-[10px] font-semibold tracking-wider text-[var(--acento-texto)]"
            >
              {modoMapa}
            </span>
          </div>

          {pildoraCalibracionAR}

          {/* Controles horizontales compactos para escritorio (>= lg) */}
          <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0">
            <div
              role="group"
              aria-label="Modo de proyección del mapa"
              className="control-segmentado-hud flex items-center gap-1 p-0.5 rounded-xl shrink-0"
            >
              <button
                type="button"
                aria-pressed={modoMapa === '2D'}
                aria-label="Vista 2D Planisferio"
                onClick={() => manejarCambiarModoMapa('2D')}
                className={`min-h-11 sm:min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-[color,background-color,box-shadow,border-color] motion-reduce:transition-none ${claseBotonVista(
                  modoMapa === '2D'
                )}`}
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>2D</span>
              </button>
              <button
                type="button"
                aria-pressed={modoMapa === '3D'}
                aria-label="Vista 3D Bóveda"
                onClick={() => manejarCambiarModoMapa('3D')}
                className={`min-h-11 sm:min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-[color,background-color,box-shadow,border-color] motion-reduce:transition-none ${claseBotonVista(
                  modoMapa === '3D'
                )}`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>3D</span>
              </button>
            </div>

            <button
              type="button"
              aria-label="Centrar bóveda celeste"
              onClick={centrarVista}
              className="boton-hud shrink-0 min-h-11 sm:min-h-9 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
              <span>Centrar</span>
            </button>

            <button
              type="button"
              aria-expanded={selectorSatelitesAbierto}
              aria-label="Mostrar próximos pasos visibles de satélites y EEI"
              onClick={() => {
                setPanelCapasAbierto(false);
                setSelectorSatelitesAbierto((prev) => !prev);
              }}
              className={`shrink-0 min-h-11 sm:min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-[color,background-color,border-color,box-shadow] motion-reduce:transition-none ${
                selectorSatelitesAbierto || paseSateliteSeleccionado
                  ? claseBotonVista(true)
                  : 'boton-hud text-[var(--texto-principal)]'
              }`}
            >
              <Satellite className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Satélites / ISS</span>
              {pasosSatelitesDia.length > 0 && (
                <span
                  className={`dato-tabular px-1.5 py-0.25 rounded-md border font-mono text-[10px] font-bold ${obtenerClaseMetricaTarjeta(
                    tema
                  )}`}
                >
                  {pasosSatelitesDia.length}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-pressed={tourConstelaciones.activo}
              aria-label={
                tourConstelaciones.activo
                  ? 'Salir del tour nocturno'
                  : 'Iniciar tour nocturno de constelaciones'
              }
              disabled={tourConstelaciones.totalPasos === 0}
              onClick={manejarAlternarTour}
              className={`shrink-0 min-h-11 sm:min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-[color,background-color,border-color,box-shadow] motion-reduce:transition-none ${
                tourConstelaciones.activo
                  ? claseBotonVista(true)
                  : 'boton-hud text-[var(--texto-principal)]'
              }`}
            >
              <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Tour nocturno</span>
            </button>

            <div
              role="group"
              aria-label="Controles de zoom de la bóveda"
              className="control-segmentado-hud flex items-center gap-0.5 p-0.5 rounded-xl shrink-0"
            >
              <button
                type="button"
                aria-label="Alejar zoom"
                disabled={zoomActivo.nivelZoom <= ZOOM_MINIMO_BOVEDA}
                onClick={() => ajustarZoomDelta(-PASO_ZOOM)}
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-[var(--superficie-elevada)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Restablecer zoom a 1x"
                title="Restablecer zoom a 1.0× (tecla 0)"
                onClick={restablecerZoom}
                className="dato-tabular min-h-11 sm:min-h-9 px-2 inline-flex items-center justify-center rounded-lg font-mono text-xs font-semibold text-[var(--acento-texto)] hover:bg-[var(--superficie-elevada)] cursor-pointer transition-colors motion-reduce:transition-none"
              >
                {zoomActivo.nivelZoom.toFixed(1)}×
              </button>
              <button
                type="button"
                aria-label="Acercar zoom"
                disabled={zoomActivo.nivelZoom >= ZOOM_MAXIMO_BOVEDA}
                onClick={() => ajustarZoomDelta(PASO_ZOOM)}
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-[var(--superficie-elevada)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <BuscadorAstrosCombobox className="w-36 sm:w-52" />

          {etiquetaNelm && (
            <span
              title="Magnitud límite visible estimada según escala Bortle, brillo lunar e instrumento"
              className="dato-tabular shrink-0 hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--borde-luminoso)] bg-[var(--acento-suave)] font-mono text-[11px] font-semibold text-[var(--acento-texto)]"
            >
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[var(--acento-principal)]"
              />
              {etiquetaNelm}
            </span>
          )}
        </div>
      </div>

      {/* Contenedor panorámico del lienzo (ajustado por ResizeObserver a todo el ancho y alto disponibles) */}
      <div
        ref={contenedorCanvasRef}
        className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden"
      >
        <div
          className="relative lg:absolute flex items-center justify-center shrink-0 max-w-full max-h-full"
          style={{
            width: `${dimensionesLienzo.anchoVisualCss}px`,
            height: `${dimensionesLienzo.altoVisualCss}px`,
          }}
        >
          {lienzoInteractivo}

          {/* Aviso accesible de sensores AR no disponibles en modo compacto */}
          {avisoOrientacionAR && (
            <div className="absolute top-16 inset-x-2.5 z-20 pointer-events-none">
              {avisoOrientacionAR}
            </div>
          )}

          {/* Selector compacto de próximos pasos visibles de satélites */}
          {panelSelectorSatelites && (
            <div className="absolute top-16 inset-x-2.5 z-20 pointer-events-none">
              {panelSelectorSatelites}
            </div>
          )}

          {/* Chip flotante de control del Modo Foco si se activó externamente */}
          {focusedBodyId !== null && overlayInferiorActivo !== 'tour' && (
            <div
              role="status"
              aria-live="polite"
              className={`absolute top-2.5 left-2.5 right-16 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-10 px-3 py-1.5 rounded-xl border text-xs flex flex-wrap items-center justify-center gap-2 shadow-lg ${CLASES_TOOLTIP[tema]}`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold max-w-44 sm:max-w-56 truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  En foco: {focusedBodyName ?? astroSeleccionado?.nombre ?? focusedBodyId}
                </span>
              </span>

              <button
                type="button"
                onClick={deseleccionarAstro}
                aria-label="Salir del modo foco y mostrar todo el cielo"
                className="min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/30 hover:bg-current/10 font-medium cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Mostrar todo</span>
              </button>
            </div>
          )}

          {/* Reloj local IANA en tipografía flotante editorial sobre el lienzo compacto */}
          <div
            aria-hidden="true"
            className="pointer-events-none select-none absolute top-3 left-3 z-10 reloj-boveda-flotante dato-tabular font-mono text-[11px] sm:text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Clock className="w-3 h-3 shrink-0 opacity-85" />
            <span>{horaSimulada}</span>
          </div>

          {/* Botón explícito en la esquina superior derecha para abrir la Bóveda Inmersiva */}
          <button
            type="button"
            onClick={() => alternarBovedaExpandida(true)}
            aria-label="Expandir bóveda"
            title="Expandir bóveda a pantalla completa"
            className={`absolute top-2.5 right-2.5 z-10 inline-flex items-center justify-center gap-1.5 min-h-11 min-w-11 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-medium tracking-wide cursor-pointer transition-colors motion-reduce:transition-none ${CLASES_TOOLTIP[tema]}`}
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
            <span className="hidden sm:inline">Expandir bóveda</span>
          </button>

          {/* Zona inferior: tarjeta exclusiva (satélite > astro > constelación > tour) y dock flotante minimalista */}
          <div
            data-overlay-inferior={panelCapasAbierto ? 'ninguno' : overlayInferiorActivo}
            className="absolute inset-x-2.5 bottom-2.5 z-20 flex flex-col items-center gap-2 pointer-events-none"
          >
            {!panelCapasAbierto && tarjetaFlotanteActiva}
            {!panelCapasAbierto && avisoBajoHorizonte && !tarjetaFlotanteActiva && (
              <div
                role="status"
                className={`pointer-events-none max-w-[85%] px-3.5 py-2 rounded-xl border text-xs text-center shadow-lg ${CLASES_TOOLTIP[tema]}`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {avisoBajoHorizonte.nombre} está bajo el horizonte
                </span>
                <span className="block font-mono text-[11px] opacity-80 mt-0.5">
                  Alt {avisoBajoHorizonte.altitud.toFixed(1)}° · Az{' '}
                  {avisoBajoHorizonte.acimut.toFixed(1)}°
                </span>
              </div>
            )}
            {dockMinimalistaBoveda}
          </div>
        </div>
      </div>

      {/* Pie inferior: barra de estado estable con hover estabilizado */}
      <div className="w-full shrink-0 flex flex-col gap-2">
        <div
          aria-live="polite"
          aria-atomic="true"
          className={`w-full min-h-11 px-3.5 py-2 rounded-xl border text-xs font-mono flex flex-wrap items-center justify-between gap-2 ${CLASES_TOOLTIP[tema]}`}
        >
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 flex-1 min-w-0">
            <span
              aria-hidden="true"
              className="hud-pulso-vivo hidden sm:block w-1.5 h-1.5 shrink-0 rounded-full bg-[var(--acento-principal)]"
            />
            {hoverInfo ? (
              <>
                <span className="font-display font-bold text-sm tracking-tight text-[var(--texto-principal)]">
                  {hoverInfo.nombre}
                </span>
                <span className="text-[var(--texto-secundario)]">{hoverInfo.subtitulo}</span>
                <span className="dato-tabular font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                  Alt: {hoverInfo.altitud}°
                </span>
                <span className="dato-tabular font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                  Acimut: {hoverInfo.acimut}°
                </span>
                {hoverInfo.magnitud !== null && (
                  <span className="dato-tabular font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-principal)]">
                    Mag: {hoverInfo.magnitud}
                  </span>
                )}
              </>
            ) : (
              <span className="font-sans text-[var(--texto-secundario)] text-center w-full sm:w-auto">
                Pasa el cursor sobre un astro · Pulsa sobre la bóveda para abrir la vista inmersiva
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

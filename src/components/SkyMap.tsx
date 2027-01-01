import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { esPlataformaNativaSegura } from '../utils/entornoNativo';
import {
  calcularDprLienzoAdaptativo,
  clasificarPerfilGraficoMovil,
  obtenerEntradasPerfilGraficoDesdeEntorno,
} from '../utils/rendimientoMovil';
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  EyeOff,
  FileText,
  Focus,
  Globe,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Route,
  Ruler,
  Satellite,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AstroSeleccionado,
  ConstelacionCalculada,
  ConstelacionInteractivaMapa,
  ControlBovedaExpandidaProps,
  CuerpoCeleste,
  DimensionesBufferBoveda,
  EscalaBortle,
  EstadoCalibracionSensorAR,
  EstadoReglaAngularBoveda,
  EstrellaCalculada,
  InstrumentoObservacion,
  MessierCalculado,
  ModoMapa,
  OpcionesIconoObservador,
  ParametrosProyeccionBoveda,
  PasoVisibleSatelite,
  PuntoMedicionAngular,
  PuntoTrayectoria,
  TemaVisual,
} from '../types/astronomy';
import { useObservatorio } from '../context/ObservatoryContext';
import { BuscadorAstrosCombobox } from './BuscadorAstrosCombobox';
import { ID_FILTRO_ROJO_ASTRONOMICO, MATRIZ_FILTRO_ROJO } from './CelestialPreview';
import { DockBovedaMinimalista } from './boveda/DockBovedaMinimalista';
import {
  obtenerEstrellasDeConstelacion,
  obtenerFichaTecnica,
  obtenerUrlFotografiaAstro,
  precargarFotografiasPlanetarias,
} from '../data/celestialDetails';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import {
  PRIORIDAD_ATRAS_BOVEDA,
  resolverPrioridadCierreCapa,
  useBotonAtrasAndroid,
} from '../hooks/useBotonAtrasAndroid';
import {
  CAMARA_BOVEDA_INICIAL,
  ESTADO_ZOOM_INICIAL,
  PASO_ZOOM_BOVEDA,
  ZOOM_VUELO_OBJETIVO_DEFECTO,
  diferenciaAngularCorta,
  useGestosBoveda,
} from '../hooks/boveda/useGestosBoveda';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';
import { useOverlaysBoveda } from '../hooks/boveda/useOverlaysBoveda';
import {
  esEntornoMovilOTactil,
  useSeleccionBoveda,
} from '../hooks/boveda/useSeleccionBoveda';
import { useOrientacionCielo } from '../hooks/useOrientacionCielo';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import {
  obtenerHoraLocalEnZona,
  useTourConstelaciones,
} from '../hooks/useTourConstelaciones';
import { obtenerPaletaCeleste } from '../theme/celestialPalettes';
import {
  BORTLE_POR_DEFECTO,
  calcularNelmEfectivaPorAlturaSolar,
} from '../utils/astronomia/calidadCielo';
import {
  calcularSegmentosGuiasCelestesBoveda,
  construirDatosReticulaOpticaBoveda,
  tieneTrenOpticoVisualDisponible,
} from '../utils/astronomia/guiasCelestesBoveda';
import {
  CONTEO_MICRO_CAMPO_ESCRITORIO,
  CONTEO_MICRO_CAMPO_MOVIL,
  calcularPerfilLodBoveda,
  generarMicroCampoEstelar,
  limpiarCacheMicroCampoEstelar,
} from '../utils/astronomia/lodBoveda';
import {
  calcularProximosPasosSatelites,
  interpolarPosicionSateliteEnPase,
} from '../utils/astronomia/pasosSatelites';
import { evaluarOcultacionHorizonte } from '../utils/astronomia/perfilHorizonte';
import {
  calcularRutaStarHopping,
  formatearCadenaStarHopping,
} from '../utils/astronomia/starHopping';
import { formatearHoraEnZona } from '../utils/lunarCalculations';
import {
  ETIQUETA_INSTRUMENTO,
  ETIQUETA_TIPO_MESSIER,
  adaptarPuntoProyectado,
  calcularEscalaFuenteZoom,
  calcularMicroCampoHorizontal,
  calcularNodosViaLacteaHorizontales,
  convertirRutaStarHoppingAHorizontal,
  dibujarBaseMapa2D,
  dibujarBaseMapa3D,
  dibujarConstelacionResaltada,
  dibujarConstelaciones,
  dibujarCuerpos,
  dibujarEstrellas,
  dibujarEtiquetasPrioritarias,
  dibujarGuiasCelestesBoveda,
  dibujarIndicadorHover,
  dibujarMarcadorObservador,
  dibujarMessier,
  dibujarMicroCampoEstelar,
  dibujarPaseSatelite,
  dibujarReglaAngularBoveda,
  dibujarReticulaEncuadreBoveda,
  dibujarReticulaOpticaVisualBoveda,
  dibujarReticulaSeleccion,
  dibujarRutaStarHopping,
  dibujarSiluetaHorizonteLocal,
  dibujarTrayectoria,
  dibujarViaLacteaSutil,
  limpiarCacheViaLacteaOffscreen,
  obtenerObstaculosCardinalesBoveda,
  type CajaEtiqueta,
  type ConstelacionInteractiva,
  type EstadoCrepusculoBoveda,
  type EtiquetaPendiente,
  type ObjetoHover,
  type PuntoProyectado,
} from '../utils/skyCanvasRenderer';
import { PRIORIDAD_ETIQUETA_LIENZO } from '../utils/etiquetasLienzo';
import {
  ESTADO_REGLA_ANGULAR_INICIAL,
  calcularMedicionAngular,
  formatearLecturaMedicionAngular,
} from '../utils/medicionAngular';
import {
  ZOOM_MAXIMO_BOVEDA,
  ZOOM_MINIMO_BOVEDA,
  convertirPunteroACoordenadasLogicas,
  desproyectarPuntoBovedaAHorizontal,
  invertirTransformacionZoomBoveda,
  proyectarCoordenadasHorizontalesBase,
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

interface CacheEscenaCanvas {
  canvas: HTMLCanvasElement;
  ancho: number;
  alto: number;
}

interface TamanoVisualLienzo {
  ancho: number;
  alto: number;
}

interface DimensionesLienzoHiDPI extends DimensionesBufferBoveda {
  anchoVisualCss: number;
  altoVisualCss: number;
  anchoLogicoDibujo: number;
  altoLogicoDibujo: number;
  tamanoLogicoBase: number;
  anchoBufferPx: number;
  altoBufferPx: number;
}

const TAMANO_CANVAS_DEFECTO: TamanoVisualLienzo = { ancho: 640, alto: 480 };
const TAMANO_CANVAS_MINIMO = 260;
const BUFFER_MAXIMO_PX = 4096;
const DPR_MAXIMO = 3;
const DEBOUNCE_REDIMENSION_LIENZO_MS = 120;
const VENTANA_DOBLE_TOQUE_MS = 320;
const DISTANCIA_MAX_DOBLE_TOQUE_PX = 36;
const DURACION_PULSO_ADQUISICION_MS = 640;

/**
 * Emite feedback háptico ligero al seleccionar un astro o planeta en plataforma nativa.
 * En web/jsdom o si el hardware no lo soporta actúa como no-op seguro sin lanzar errores.
 */
function dispararHapticaSeleccionBoveda(): void {
  try {
    if (!esPlataformaNativaSegura()) return;
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
  } catch {
    // Sin soporte háptico disponible
  }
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

function calcularDimensionesLienzo(
  tamanoVisual: TamanoVisualLienzo
): DimensionesLienzoHiDPI {
  const anchoCss = Math.max(TAMANO_CANVAS_MINIMO, Math.round(tamanoVisual.ancho));
  const altoCss = Math.max(TAMANO_CANVAS_MINIMO, Math.round(tamanoVisual.alto));
  // Paridad 1:1 entre espacio lógico y píxeles CSS reales: evita reescalado fraccionario borroso
  const anchoLogicoDibujo = anchoCss;
  const altoLogicoDibujo = altoCss;
  const tamanoLogicoBase = Math.min(anchoCss, altoCss);

  const entradasPerfil = obtenerEntradasPerfilGraficoDesdeEntorno(DPR_MAXIMO);
  const resultadoDpr = calcularDprLienzoAdaptativo(anchoCss, altoCss, entradasPerfil);
  const ladoMayorCss = Math.max(anchoCss, altoCss);
  const limitePorEje = BUFFER_MAXIMO_PX / ladoMayorCss;
  const dprEfectivo = Math.min(resultadoDpr.dprEfectivo, limitePorEje);

  const usaCalculoDirecto = dprEfectivo === resultadoDpr.dprEfectivo;
  const anchoFisico = usaCalculoDirecto
    ? resultadoDpr.anchoBufferPx
    : Math.max(1, Math.round(anchoCss * dprEfectivo));
  const altoFisico = usaCalculoDirecto
    ? resultadoDpr.altoBufferPx
    : Math.max(1, Math.round(altoCss * dprEfectivo));

  return {
    anchoCss,
    altoCss,
    anchoVisualCss: anchoCss,
    altoVisualCss: altoCss,
    anchoLogicoDibujo,
    altoLogicoDibujo,
    tamanoLogicoBase,
    dprEfectivo,
    anchoFisico,
    altoFisico,
    anchoBufferPx: anchoFisico,
    altoBufferPx: altoFisico,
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

function obtenerClaseMarcoMiniaturaAstro(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000] border-[#991b1b] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'bg-slate-900 border-sky-700/35 text-sky-200';
  }
  return 'bg-slate-950 border-sky-400/35 text-sky-300';
}

function obtenerClaseTarjetaAstro(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000] border-[#991b1b] text-[#ef4444] shadow-[0_0_0_1px_#450a0a]';
  }
  if (tema === 'claro') {
    return 'bg-white/92 backdrop-blur-md border-slate-300/80 text-slate-950 shadow-[0_10px_28px_-14px_rgba(15,23,42,0.2),inset_0_1px_0_rgba(255,255,255,0.95)]';
  }
  return 'bg-slate-950/80 backdrop-blur-md border-slate-700/65 text-slate-50 shadow-[0_14px_34px_-16px_rgba(2,6,23,0.85),inset_0_1px_0_rgba(255,255,255,0.06)]';
}

function obtenerClaseMetricaTarjeta(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-900 bg-red-950/50 text-red-400';
  if (tema === 'claro') return 'border-sky-700/18 bg-sky-50/75 text-sky-950';
  return 'border-sky-400/20 bg-sky-500/10 text-sky-100';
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
  const [bovedaExpandidaInterna, setBovedaExpandidaInterna] = useState(false);
  const [controlInmersivoEnfocado, setControlInmersivoEnfocado] = useState(false);
  const [idSeleccionadoDesdeMapa, setIdSeleccionadoDesdeMapa] = useState<string | null>(null);
  const [constelacionPreviaId, setConstelacionPreviaId] = useState<string | null>(null);
  const [idFotoConError, setIdFotoConError] = useState<string | null>(null);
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
  const [selectorSatelitesAbierto, setSelectorSatelitesAbierto] = useState(false);
  const [idPaseSateliteSeleccionado, setIdPaseSateliteSeleccionado] = useState<string | null>(null);
  const [simulandoPaseId, setSimulandoPaseId] = useState<string | null>(null);
  const [reglaAngular, setReglaAngular] = useState<EstadoReglaAngularBoveda>(
    ESTADO_REGLA_ANGULAR_INICIAL
  );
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

  const establecerOrientacionARRef = useRef<
    (azimutDeg: number, altitudCamaraDeg: number) => void
  >(() => undefined);

  const manejarActualizacionOrientacionAR = useCallback(
    (azimutDeg: number, altitudCamaraDeg: number) => {
      establecerOrientacionARRef.current(azimutDeg, altitudCamaraDeg);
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

  const [tamanoLienzo, setTamanoLienzo] = useState<TamanoVisualLienzo>(TAMANO_CANVAS_DEFECTO);
  const dimensionesLienzo = useMemo(
    () => calcularDimensionesLienzo(tamanoLienzo),
    [tamanoLienzo]
  );
  const bovedaExpandidaAnteriorRef = useRef(bovedaExpandida);

  const listaEstrellasFoco = estrellasCompletas ?? estrellas;
  const listaMessierFoco = messierCompletos ?? messier;
  const listaConstelacionesFoco = constelacionesCompletas ?? constelaciones;
  const encuadreBoveda = obs.encuadreBoveda;
  const posicionEncuadreBoveda = useMemo<{ altitud: number; acimut: number } | null>(() => {
    if (!encuadreBoveda?.activa || !encuadreBoveda.astroId) return null;
    const idBuscado = encuadreBoveda.astroId.trim();
    if (!idBuscado) return null;

    if (idBuscado.toLowerCase() === 'sun' && obs.estadoSolar) {
      return {
        altitud: obs.estadoSolar.altitudSol,
        acimut: obs.estadoSolar.azimutSol ?? 180,
      };
    }

    const cuerpo = cuerpos.find((c) => c.id.toLowerCase() === idBuscado.toLowerCase());
    if (cuerpo && Number.isFinite(cuerpo.altitud) && Number.isFinite(cuerpo.acimut)) {
      return { altitud: cuerpo.altitud, acimut: cuerpo.acimut };
    }

    const objMessier = listaMessierFoco.find(
      (m) => m.id.toUpperCase() === idBuscado.toUpperCase()
    );
    if (objMessier && Number.isFinite(objMessier.altitud) && Number.isFinite(objMessier.acimut)) {
      return { altitud: objMessier.altitud, acimut: objMessier.acimut };
    }

    const estrella = listaEstrellasFoco.find(
      (e) =>
        e.id.toUpperCase() === idBuscado.toUpperCase() ||
        (e.nombre && e.nombre.toLowerCase() === idBuscado.toLowerCase())
    );
    if (estrella && Number.isFinite(estrella.altitud) && Number.isFinite(estrella.acimut)) {
      return { altitud: estrella.altitud, acimut: estrella.acimut };
    }

    const constelacion = listaConstelacionesFoco.find(
      (c) => c.codigo.toUpperCase() === idBuscado.toUpperCase()
    );
    if (
      constelacion &&
      Number.isFinite(constelacion.centroAltitud) &&
      Number.isFinite(constelacion.centroAcimut)
    ) {
      return { altitud: constelacion.centroAltitud, acimut: constelacion.centroAcimut };
    }

    return null;
  }, [
    encuadreBoveda,
    obs.estadoSolar,
    cuerpos,
    listaMessierFoco,
    listaEstrellasFoco,
    listaConstelacionesFoco,
  ]);

  const encuadreVisibleEnCielo =
    posicionEncuadreBoveda !== null &&
    (!soloPorEncimaHorizonte || posicionEncuadreBoveda.altitud >= 0);

  const nodosViaLactea = useMemo(
    () =>
      calcularNodosViaLacteaHorizontales(
        obs.ubicacion.latitud,
        obs.ubicacion.longitud,
        obs.fechaSeleccionada
      ),
    [obs.ubicacion.latitud, obs.ubicacion.longitud, obs.fechaSeleccionada]
  );

  const fasePulsoActualRef = useRef<number>(0.5);
  const inicioAdquisicionRef = useRef<number>(0);
  const componerCanvasVisibleRef = useRef<(fasePulso: number) => void>(() => undefined);
  const manejarTapEnLienzoRef = useRef<
    (xLogico: number, yLogico: number, esTactil: boolean) => void
  >(() => undefined);
  const datosAstrosRef = useRef({
    cuerpos,
    estrellas: listaEstrellasFoco,
    messier: listaMessierFoco,
    constelaciones: listaConstelacionesFoco,
  });
  const puntosInteractivosRef = useRef<ObjetoHover[]>([]);
  const constelacionesInteractivasRef = useRef<ConstelacionInteractiva[]>([]);
  const constelacionesMapaInteractivasRef = useRef<ConstelacionInteractivaMapa[]>([]);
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
    azimutCamaraDeg: CAMARA_BOVEDA_INICIAL.rotAz,
    altitudCamaraDeg: CAMARA_BOVEDA_INICIAL.tilt,
    nivelZoom: ESTADO_ZOOM_INICIAL.nivelZoom,
    desplazamientoX: ESTADO_ZOOM_INICIAL.desplazamientoX,
    desplazamientoY: ESTADO_ZOOM_INICIAL.desplazamientoY,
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
    zoom: ESTADO_ZOOM_INICIAL,
    parametrosProyeccion: parametrosProyeccionIniciales,
  });

  const hayAstroSeleccionado = astroSeleccionado !== null;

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

  const esConstelacionPropiaDelTour =
    tourConstelaciones.activo &&
    constelacionSeleccionadaId !== null &&
    constelacionSeleccionadaId === tourConstelaciones.constelacionActual?.codigo;

  const cerrarSelectorSatelitesAlAbrirCapas = useCallback(() => {
    setSelectorSatelitesAbierto(false);
  }, []);

  const {
    overlayInferiorActivo,
    hudVisible,
    panelCapasAbierto,
    setPanelCapasAbierto,
    alternarPanelCapas: manejarAlternarPanelCapas,
    registrarInteraccionHud,
    mostrarHudPersistente,
    densidadBoveda,
    setDensidadBoveda,
    guiasCelestes,
    alternarGuiaCeleste,
    modoReticulaVisual,
    setModoReticulaVisual,
  } = useOverlaysBoveda({
    estaExpandido: bovedaExpandida,
    tieneSateliteActivo: paseSateliteSeleccionado !== null,
    tieneAstroSeleccionado: detalleAstroSeleccionado !== null && constelacionSeleccionadaId === null,
    tieneConstelacionSeleccionada:
      detalleConstelacionSeleccionada !== null && !esConstelacionPropiaDelTour,
    tourActivo: tourConstelaciones.activo,
    fichaAbierta: isSheetOpen,
    bloquearAutoOcultado:
      obs.timeLapseActivo ||
      hayAstroSeleccionado ||
      reglaAngular.activa ||
      selectorSatelitesAbierto ||
      Boolean(orientacionCielo.mensajeAviso) ||
      controlInmersivoEnfocado ||
      obs.brujulaAbierta ||
      obs.cuadernoAbierto ||
      obs.contadorMeteorosAbierto ||
      obs.planificadorAbierto,
    onAbrirPanelCapas: cerrarSelectorSatelitesAlAbrirCapas,
  });

  const obtenerFocoZoomDefecto = useCallback(() => {
    if (!astroSeleccionado) return null;
    const encontrado = puntosInteractivosRef.current.find(
      (item) =>
        item.id === astroSeleccionado.id && item.categoria === astroSeleccionado.categoria
    );
    const constelacion =
      !encontrado && astroSeleccionado.categoria === 'constelacion'
        ? constelacionesInteractivasRef.current.find((c) => c.codigo === astroSeleccionado.id)
        : undefined;
    const xBase = encontrado?.x ?? constelacion?.xCentro;
    const yBase = encontrado?.y ?? constelacion?.yCentro;
    return xBase !== undefined && yBase !== undefined ? { xBase, yBase } : null;
  }, [astroSeleccionado]);

  const obtenerContextoProyeccionSeleccion = useCallback(
    () => ({
      zoom: estadoComposicionRef.current.zoom,
      parametrosProyeccion: estadoComposicionRef.current.parametrosProyeccion,
    }),
    []
  );

  const solicitarRecomposicionHover = useCallback(() => {
    componerCanvasVisibleRef.current(fasePulsoActualRef.current);
  }, []);

  const {
    hoverInfo,
    hoverCanvasRef,
    buscarAstroEnCoordenadasLogicas,
    buscarAstroEnCliente,
    inspeccionarPuntero,
    limpiarHover,
  } = useSeleccionBoveda({
    canvasRef,
    obtenerContextoProyeccion: obtenerContextoProyeccionSeleccion,
    puntosInteractivosRef,
    constelacionesInteractivasRef,
    constelacionesMapaInteractivasRef,
    onSolicitarRecomposicionHover: solicitarRecomposicionHover,
  });

  const despacharTapEnLienzo = useCallback(
    (xLogico: number, yLogico: number, esTactil: boolean) => {
      manejarTapEnLienzoRef.current(xLogico, yLogico, esTactil);
    },
    []
  );

  const {
    estadoZoom: zoomActivo,
    azimutCamaraDeg,
    altitudCamaraDeg,
    estaArrastrando,
    reiniciarVista: centrarVista,
    restablecerZoom,
    aplicarZoomDesdeBoton: ajustarZoomDelta,
    orientarACardinal,
    volarCamaraHacia,
    volarHaciaObjetivoBoveda,
    establecerOrientacionDesdeAR,
    ajustarCamaraPorTeclado,
    cancelarAnimacionesCamara,
    esClicBloqueadoTrasGesto,
    manejadoresPuntero,
  } = useGestosBoveda({
    canvasRef,
    modoProyeccion: modoMapa === '2D' ? '2d' : '3d',
    orientacionARActiva: orientacionCielo.activo,
    estaExpandido: bovedaExpandida,
    anchoLogico: dimensionesLienzo.anchoLogicoDibujo,
    altoLogico: dimensionesLienzo.altoLogicoDibujo,
    onTapEnLienzo: despacharTapEnLienzo,
    onInteraccionUsuario: registrarInteraccionHud,
    desactivarOrientacionAR: orientacionCielo.desactivar,
    obtenerFocoZoomDefecto,
    onHoverPuntero: inspeccionarPuntero,
  });

  const esMovilGrafico = useMemo(() => {
    const entradasPerfil = obtenerEntradasPerfilGraficoDesdeEntorno(DPR_MAXIMO);
    return (
      esEntornoMovilOTactil() || clasificarPerfilGraficoMovil(entradasPerfil) !== 'alto'
    );
  }, []);

  const zoomDiscretizadoLod = Math.round(zoomActivo.nivelZoom * 10) / 10;
  const perfilLod = useMemo(
    () => calcularPerfilLodBoveda(densidadBoveda, zoomDiscretizadoLod, esMovilGrafico),
    [densidadBoveda, zoomDiscretizadoLod, esMovilGrafico]
  );

  // Micro-campo estelar ecuatorial generado una única vez de forma determinista (desacoplado de Date)
  const microCampoEcuatorial = useMemo(
    () =>
      generarMicroCampoEstelar(
        esMovilGrafico ? CONTEO_MICRO_CAMPO_MOVIL : CONTEO_MICRO_CAMPO_ESCRITORIO
      ),
    [esMovilGrafico]
  );

  // Proyección horizontal del micro-campo agrupada cada 2 minutos simulados para girar solidariamente con la esfera
  const bloqueTiempoMicroCampoMs = Math.floor(timestampActualMs / 120_000) * 120_000;
  const microCampoHorizontal = useMemo(
    () =>
      calcularMicroCampoHorizontal(
        microCampoEcuatorial,
        obs.ubicacion.latitud,
        obs.ubicacion.longitud,
        new Date(bloqueTiempoMicroCampoMs)
      ),
    [
      microCampoEcuatorial,
      obs.ubicacion.latitud,
      obs.ubicacion.longitud,
      bloqueTiempoMicroCampoMs,
    ]
  );

  // Guías celestes de planetario: O(1) sin asignaciones cuando están apagadas; muestreo agrupado cada 1 min cuando están activas
  const hayGuiaCelesteActiva =
    guiasCelestes.mostrarMeridianoLocal ||
    guiasCelestes.mostrarEcuadorCeleste ||
    guiasCelestes.mostrarEcliptica;
  const bloqueTiempoGuiasMs = hayGuiaCelesteActiva
    ? Math.floor(timestampActualMs / 60_000) * 60_000
    : 0;
  const segmentosGuiasCelestes = useMemo(
    () =>
      hayGuiaCelesteActiva
        ? calcularSegmentosGuiasCelestesBoveda({
            configuracion: guiasCelestes,
            fecha: new Date(bloqueTiempoGuiasMs),
            latitud: obs.ubicacion.latitud,
            longitud: obs.ubicacion.longitud,
            perfilHorizonte: obs.perfilHorizonte,
          })
        : [],
    [
      hayGuiaCelesteActiva,
      guiasCelestes,
      bloqueTiempoGuiasMs,
      obs.ubicacion.latitud,
      obs.ubicacion.longitud,
      obs.perfilHorizonte,
    ]
  );

  const ocularMaletinDisponible = useMemo(
    () => tieneTrenOpticoVisualDisponible(obs.maletinOptico),
    [obs.maletinOptico]
  );
  const resumenOcularDock = useMemo(
    () =>
      ocularMaletinDisponible
        ? construirDatosReticulaOpticaBoveda({
            modoSolicitado: 'ocular_maletin',
            maletinOptico: obs.maletinOptico,
            objetivoSeleccionado: null,
            centroCamara: { azimut: 180, altitud: 45 },
          }).etiquetaOcular
        : null,
    [ocularMaletinDisponible, obs.maletinOptico]
  );

  const objetivoReticulaSeleccionado = useMemo(() => {
    if (
      !detalleAstroSeleccionado ||
      detalleAstroSeleccionado.altitud === null ||
      detalleAstroSeleccionado.acimut === null ||
      !Number.isFinite(detalleAstroSeleccionado.altitud) ||
      !Number.isFinite(detalleAstroSeleccionado.acimut) ||
      detalleAstroSeleccionado.altitud < 0
    ) {
      return null;
    }
    return {
      id: detalleAstroSeleccionado.id,
      azimut: detalleAstroSeleccionado.acimut,
      altitud: detalleAstroSeleccionado.altitud,
    };
  }, [detalleAstroSeleccionado]);

  useEffect(() => {
    precargarFotografiasPlanetarias();
  }, []);

  useEffect(() => {
    establecerOrientacionARRef.current = establecerOrientacionDesdeAR;
  }, [establecerOrientacionDesdeAR]);

  const alternarBovedaExpandida = useCallback(
    (expandida: boolean) => {
      setPanelCapasAbierto(false);
      if (!expandida) {
        restablecerZoom();
        setControlInmersivoEnfocado(false);
      } else {
        registrarInteraccionHud();
      }
      if (!esExpandidaControlada) {
        setBovedaExpandidaInterna(expandida);
      }
      alAlternarBovedaExpandidaProp?.(expandida);
    },
    [
      setPanelCapasAbierto,
      restablecerZoom,
      registrarInteraccionHud,
      esExpandidaControlada,
      alAlternarBovedaExpandidaProp,
    ]
  );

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
    cancelarAnimacionesCamara();
    const iniciado = await orientacionCielo.activar();
    if (iniciado) {
      restablecerZoom();
      if (modoMapa !== '3D') {
        onCambiarModoMapa('3D');
      }
    }
  }, [
    orientacionCielo,
    cancelarAnimacionesCamara,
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

  useEffect(() => {
    return () => {
      if (timerSimulacionPaseRef.current !== 0) {
        window.clearInterval(timerSimulacionPaseRef.current);
        timerSimulacionPaseRef.current = 0;
      }
      if (escenaBaseRef.current) {
        escenaBaseRef.current.canvas.width = 0;
        escenaBaseRef.current.canvas.height = 0;
        escenaBaseRef.current = null;
      }
      limpiarCacheViaLacteaOffscreen();
      limpiarCacheMicroCampoEstelar();
    };
  }, []);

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

    let timerDebounce: number | null = null;
    const programarActualizacionTamano = (anchoRaw: number, altoRaw: number) => {
      if (timerDebounce !== null) {
        window.clearTimeout(timerDebounce);
      }
      timerDebounce = window.setTimeout(() => {
        timerDebounce = null;
        actualizarTamano(anchoRaw, altoRaw);
      }, DEBOUNCE_REDIMENSION_LIENZO_MS);
    };

    if (typeof ResizeObserver === 'undefined') {
      const manejarResize = () => {
        const rect = contenedor.getBoundingClientRect();
        programarActualizacionTamano(rect.width, rect.height);
      };
      window.addEventListener('resize', manejarResize);
      return () => {
        if (timerDebounce !== null) {
          window.clearTimeout(timerDebounce);
        }
        window.removeEventListener('resize', manejarResize);
      };
    }

    const observador = new ResizeObserver((entradas) => {
      const ultima = entradas[entradas.length - 1];
      if (!ultima) return;
      programarActualizacionTamano(ultima.contentRect.width, ultima.contentRect.height);
    });
    observador.observe(contenedor);

    return () => {
      if (timerDebounce !== null) {
        window.clearTimeout(timerDebounce);
      }
      observador.disconnect();
    };
  }, [bovedaExpandida]);

  // Bloquea el scroll del fondo y habilita atajos de zoom (+, -, 0) en Modo Bóveda Expandida
  useEffect(() => {
    if (!bovedaExpandida || typeof document === 'undefined') return;

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const manejarTecladoExpandida = (evento: globalThis.KeyboardEvent) => {
      registrarInteraccionHud();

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
        if (reglaAngular.activa) {
          setReglaAngular(ESTADO_REGLA_ANGULAR_INICIAL);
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
        ajustarZoomDelta(PASO_ZOOM_BOVEDA);
      } else if (evento.key === '-' || evento.key === '_') {
        evento.preventDefault();
        ajustarZoomDelta(-PASO_ZOOM_BOVEDA);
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
    setPanelCapasAbierto,
    selectorSatelitesAbierto,
    reglaAngular.activa,
    paseSateliteSeleccionado,
    detenerSimulacionPase,
    tourConstelaciones,
    hayAstroSeleccionado,
    onClearFocus,
    onSeleccionarAstro,
    alternarBovedaExpandida,
    ajustarZoomDelta,
    restablecerZoom,
    registrarInteraccionHud,
  ]);

  // Cierre accesible por Escape del tour, selector/tarjeta de satélites, hoja de capas o tarjeta flotante en vista compacta (respetando modales z-[60])
  useEffect(() => {
    if (
      bovedaExpandida ||
      (!panelCapasAbierto &&
        !tourConstelaciones.activo &&
        !hayAstroSeleccionado &&
        !reglaAngular.activa &&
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
      if (reglaAngular.activa) {
        setReglaAngular(ESTADO_REGLA_ANGULAR_INICIAL);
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
    setPanelCapasAbierto,
    tourConstelaciones,
    hayAstroSeleccionado,
    reglaAngular.activa,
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

    inicioAdquisicionRef.current = performance.now();

    if (astroSeleccionado.categoria === 'constelacion') {
      volarCamaraHacia(posicion.acimut, posicion.altitud);
    } else {
      volarHaciaObjetivoBoveda({
        acimutDeg: posicion.acimut,
        altitudDeg: posicion.altitud,
        zoomObjetivo: ZOOM_VUELO_OBJETIVO_DEFECTO,
        incluirBajoHorizonte: !soloPorEncimaHorizonte,
      });
    }
  }, [
    astroSeleccionado,
    orientacionCielo.activo,
    modoMapa,
    contadorFoco,
    soloPorEncimaHorizonte,
    volarCamaraHacia,
    volarHaciaObjetivoBoveda,
  ]);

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
      dprEfectivo,
      anchoBufferPx,
      altoBufferPx,
    } = dimensiones;
    if (canvas.width !== anchoBufferPx || canvas.height !== altoBufferPx) {
      canvas.width = anchoBufferPx;
      canvas.height = altoBufferPx;
    }

    // Copia 1:1 en coordenadas físicas de píxel (identidad) para evitar remuestreo borroso
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, anchoBufferPx, altoBufferPx);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(base.canvas, 0, 0);

    // Restaura transformación DPR exacta para trazos vectoriales dinámicos (hover y retícula)
    ctx.setTransform(dprEfectivo, 0, 0, dprEfectivo, 0, 0);
    ctx.imageSmoothingEnabled = true;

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
        const movimientoReducido = detectarMovimientoReducido();
        const progresoAdquisicion =
          movimientoReducido || inicioAdquisicionRef.current <= 0
            ? 1
            : Math.min(
                1,
                Math.max(
                  0,
                  (performance.now() - inicioAdquisicionRef.current) /
                    DURACION_PULSO_ADQUISICION_MS
                )
              );
        dibujarReticulaSeleccion(
          ctx,
          astroActual,
          puntosInteractivosRef.current,
          temaActual,
          obtenerPaletaCeleste(temaActual),
          fasePulso,
          zoom.nivelZoom,
          movimientoReducido,
          progresoAdquisicion
        );
      }
      ctx.restore();
    }
  }, [hoverCanvasRef]);

  useEffect(() => {
    componerCanvasVisibleRef.current = componerCanvasVisible;
  }, [componerCanvasVisible]);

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
      azimutCamaraDeg,
      altitudCamaraDeg,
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
        : proyectarCoordenadasHorizontalesBase(0, azimutCamaraDeg, {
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
        estadoCrepusculo,
        bortle,
        perfilLod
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
        estadoCrepusculo,
        bortle,
        perfilLod
      );
      ctxBase.save();
    }

    // Banda multicapa de la Vía Láctea con buffer procedural offscreen bajo asterismos y estrellas
    if (focusedBodyId === null) {
      dibujarViaLacteaSutil(
        ctxBase,
        nodosViaLactea,
        parametrosProyeccion,
        tema,
        nivelZoom,
        bortle,
        estadoCrepusculo
      );
      if (mostrarEstrellas) {
        dibujarMicroCampoEstelar(
          ctxBase,
          microCampoHorizontal,
          proyectarFn,
          tema,
          soloPorEncimaHorizonte,
          bortle,
          nivelZoom,
          estadoCrepusculo,
          perfilLod
        );
      }
    }

    const etiquetasGuiasCelestes: EtiquetaPendiente[] =
      segmentosGuiasCelestes.length > 0
        ? dibujarGuiasCelestesBoveda(
            ctxBase,
            segmentosGuiasCelestes,
            parametrosProyeccion,
            tema,
            nivelZoom,
            estadoCrepusculo,
            obs.perfilHorizonte
          )
        : [];

    // Referencia discreta del observador: en 2D respeta LOD cenital (oculta en 'limpia' a 1.0x),
    // oculta en 3D sin AR, con zoom > 1.35× o con interacción activa
    const opcionesIconoObservador: OpcionesIconoObservador = {
      visibleEnContexto:
        (modoMapa === '2D' && perfilLod.mostrarAnillosCenitales) || orientacionCielo.activo,
      zoom: nivelZoom,
      hayInteraccionActiva:
        hayAstroSeleccionado ||
        Boolean(encuadreBoveda?.activa) ||
        reglaAngular.activa ||
        modoReticulaVisual !== 'ninguna',
    };
    const iconoObservadorVisible = dibujarMarcadorObservador(
      ctxBase,
      posicionObservador.x,
      posicionObservador.y,
      tema,
      nivelZoom,
      modoMapa === '2D' ? '2d' : '3d',
      opcionesIconoObservador
    );

    const margenObservador =
      (modoMapa === '2D' ? 10 : 12) / Math.sqrt(Math.max(1, nivelZoom));
    const cajasCardinales = obtenerObstaculosCardinalesBoveda(
      parametrosProyeccion,
      nivelZoom,
      perfilLod.mostrarGraduacionFinaAzimutal
    );
    const cajasInicialesEtiquetas: CajaEtiqueta[] = iconoObservadorVisible
      ? [
          {
            x1: posicionObservador.x - margenObservador,
            y1: posicionObservador.y - margenObservador,
            x2: posicionObservador.x + margenObservador,
            y2: posicionObservador.y + margenObservador,
          },
          ...cajasCardinales,
        ]
      : cajasCardinales;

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
      const idsMessierForzados = new Set<string>();
      if (astroSeleccionado?.categoria === 'messier') {
        idsMessierForzados.add(astroSeleccionado.id);
      }
      if (rutaStarHoppingActiva && mostrarGuiaStarHopping) {
        idsMessierForzados.add(rutaStarHoppingActiva.objetivoId);
      }
      if (encuadreBoveda?.activa && encuadreBoveda.astroId) {
        idsMessierForzados.add(encuadreBoveda.astroId.trim().toUpperCase());
      }
      const idEstrellaSeleccionada =
        astroSeleccionado?.categoria === 'estrella' ? astroSeleccionado.id : null;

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
            messierPorConstelacion,
            perfilLod,
            estadoCrepusculo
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
            nivelZoom,
            perfilLod,
            estadoCrepusculo,
            idEstrellaSeleccionada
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
            nivelZoom,
            perfilLod,
            estadoCrepusculo,
            idsMessierForzados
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
          id: `sel-${objSeleccionado.categoria}-${objSeleccionado.id}`,
          texto: objSeleccionado.nombreCorto,
          x: objSeleccionado.x + 10 * escalaFuenteSeleccion,
          y: objSeleccionado.y + 3 * escalaFuenteSeleccion,
          color: tema === 'rojo' ? '#ef4444' : paleta.highlightAccent,
          fuente: `bold ${(11 * escalaFuenteSeleccion).toFixed(2)}px system-ui, sans-serif`,
          alineacion: 'left',
          altura: 11 * escalaFuenteSeleccion,
          prioridad: PRIORIDAD_ETIQUETA_LIENZO.ASTRO_SELECCIONADO,
        });
      }
    }

    const etiquetasEncuadre: EtiquetaPendiente[] =
      encuadreBoveda?.activa && posicionEncuadreBoveda && encuadreVisibleEnCielo
        ? dibujarReticulaEncuadreBoveda(
            ctxBase,
            encuadreBoveda,
            posicionEncuadreBoveda,
            parametrosProyeccion,
            tema,
            soloPorEncimaHorizonte,
            nivelZoom
          )
        : [];

    let etiquetasReticulaOptica: EtiquetaPendiente[] = [];
    if (modoReticulaVisual !== 'ninguna') {
      const baseCentroVista = invertirTransformacionZoomBoveda(
        cx,
        cy,
        parametrosProyeccion
      );
      const horCentroVista = desproyectarPuntoBovedaAHorizontal(
        baseCentroVista.x,
        baseCentroVista.y,
        parametrosProyeccion
      );
      const centroCamaraReticula = horCentroVista
        ? { azimut: horCentroVista.acimut, altitud: horCentroVista.altitud }
        : modoMapa === '2D'
          ? { azimut: azimutCamaraDeg, altitud: 90 }
          : { azimut: azimutCamaraDeg, altitud: Math.max(15, altitudCamaraDeg) };
      const datosReticulaOptica = construirDatosReticulaOpticaBoveda({
        modoSolicitado: modoReticulaVisual,
        maletinOptico: obs.maletinOptico,
        objetivoSeleccionado: objetivoReticulaSeleccionado,
        centroCamara: centroCamaraReticula,
      });
      etiquetasReticulaOptica = dibujarReticulaOpticaVisualBoveda(
        ctxBase,
        datosReticulaOptica,
        parametrosProyeccion,
        tema,
        soloPorEncimaHorizonte,
        nivelZoom
      );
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

    // Silueta del perfil de horizonte local (solo si tiene obstáculos > 0°)
    dibujarSiluetaHorizonteLocal(
      ctxBase,
      obs.perfilHorizonte,
      parametrosProyeccion,
      tema,
      nivelZoom
    );

    // Sobre la silueta local, insinúa en trazo discontinuo/atenuado los tramos de guías ocultos tras obstáculos
    if (
      !obs.resumenPerfilHorizonte.esDespejado &&
      segmentosGuiasCelestes.some((seg) => !seg.sobreHorizonteLocal)
    ) {
      dibujarGuiasCelestesBoveda(
        ctxBase,
        segmentosGuiasCelestes.filter((seg) => !seg.sobreHorizonteLocal),
        parametrosProyeccion,
        tema,
        nivelZoom,
        estadoCrepusculo,
        obs.perfilHorizonte
      );
    }

    dibujarEtiquetasPrioritarias(
      ctxBase,
      [
        etiquetasEncuadre,
        etiquetasReticulaOptica,
        etiquetasSatelite,
        etiquetasSeleccionado,
        etiquetasCuerpos,
        etiquetasEstrellas,
        etiquetasConstelaciones,
        etiquetasMessier,
        etiquetasGuiasCelestes,
      ],
      ancho,
      alto,
      paleta,
      tema,
      nivelZoom,
      cajasInicialesEtiquetas
    );

    if (reglaAngular.activa) {
      dibujarReglaAngularBoveda(
        ctxBase,
        reglaAngular,
        parametrosProyeccion,
        tema,
        soloPorEncimaHorizonte,
        nivelZoom
      );
    }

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
      astroSeleccionado && !detectarMovimientoReducido()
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
    azimutCamaraDeg,
    altitudCamaraDeg,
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
    bortle,
    astroSeleccionado,
    hayAstroSeleccionado,
    orientacionCielo.activo,
    reglaAngular,
    constelacionSeleccionadaId,
    rutaStarHoppingActiva,
    mostrarGuiaStarHopping,
    pasosStarHoppingHorizontales,
    messierPorConstelacion,
    focusedBodyId,
    nodosViaLactea,
    microCampoHorizontal,
    perfilLod,
    estadoCrepusculo,
    paseSateliteRenderizado,
    puntoSateliteActual,
    encuadreBoveda,
    posicionEncuadreBoveda,
    encuadreVisibleEnCielo,
    segmentosGuiasCelestes,
    modoReticulaVisual,
    objetivoReticulaSeleccionado,
    obs.maletinOptico,
    obs.perfilHorizonte,
    obs.resumenPerfilHorizonte.esDespejado,
    componerCanvasVisible,
  ]);

  // Effect 2: Bucle independiente de animación de la retícula pulsante (se pausa en segundo plano)
  useEffect(() => {
    if (!hayAstroSeleccionado || detectarMovimientoReducido()) {
      return;
    }

    let animacionId = 0;
    const animar = (tiempo: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        animacionId = 0;
        return;
      }
      const fase = (Math.sin(tiempo / 320) + 1) / 2;
      componerCanvasVisible(fase);
      animacionId = window.requestAnimationFrame(animar);
    };

    const sincronizarVisibilidad = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        if (animacionId !== 0) {
          window.cancelAnimationFrame(animacionId);
          animacionId = 0;
        }
        return;
      }
      if (animacionId === 0) {
        animacionId = window.requestAnimationFrame(animar);
      }
    };

    sincronizarVisibilidad();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', sincronizarVisibilidad);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', sincronizarVisibilidad);
      }
      if (animacionId !== 0) {
        window.cancelAnimationFrame(animacionId);
        animacionId = 0;
      }
    };
  }, [hayAstroSeleccionado, componerCanvasVisible]);

  const seleccionarAstroDesdeMapa = useCallback(
    (encontrado: ObjetoHover) => {
      setPanelCapasAbierto(false);
      dispararHapticaSeleccionBoveda();
      inicioAdquisicionRef.current = performance.now();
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
      if (encontrado.categoria === 'constelacion') {
        volarCamaraHacia(encontrado.acimut, encontrado.altitud);
      } else {
        volarHaciaObjetivoBoveda({
          acimutDeg: encontrado.acimut,
          altitudDeg: encontrado.altitud,
          zoomObjetivo: ZOOM_VUELO_OBJETIVO_DEFECTO,
          incluirBajoHorizonte: !soloPorEncimaHorizonte,
        });
      }
    },
    [
      setPanelCapasAbierto,
      constelacionSeleccionadaId,
      tourConstelaciones.activo,
      onSeleccionarAstroProp,
      seleccionarAstroObs,
      volarCamaraHacia,
      volarHaciaObjetivoBoveda,
      soloPorEncimaHorizonte,
    ]
  );

  const centrarYAcercarAstroSeleccionado = useCallback(() => {
    if (!detalleAstroSeleccionado) return;
    if (
      detalleAstroSeleccionado.acimut === null ||
      detalleAstroSeleccionado.altitud === null
    ) {
      return;
    }
    if (orientacionCielo.activo) {
      orientacionCielo.desactivar();
    }
    dispararHapticaSeleccionBoveda();
    inicioAdquisicionRef.current = performance.now();
    const zoomDeseado =
      zoomActivo.nivelZoom < ZOOM_VUELO_OBJETIVO_DEFECTO
        ? ZOOM_VUELO_OBJETIVO_DEFECTO
        : Math.min(ZOOM_MAXIMO_BOVEDA, Math.round((zoomActivo.nivelZoom + 0.5) * 10) / 10);
    volarHaciaObjetivoBoveda({
      acimutDeg: detalleAstroSeleccionado.acimut,
      altitudDeg: detalleAstroSeleccionado.altitud,
      zoomObjetivo: zoomDeseado,
      incluirBajoHorizonte: !soloPorEncimaHorizonte,
    });
  }, [
    detalleAstroSeleccionado,
    orientacionCielo,
    zoomActivo.nivelZoom,
    volarHaciaObjetivoBoveda,
    soloPorEncimaHorizonte,
  ]);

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
      dispararHapticaSeleccionBoveda();
      inicioAdquisicionRef.current = performance.now();
      if (onSeleccionarAstroProp) {
        onSeleccionarAstroProp({
          id: obj.id,
          nombre: nombreCorto,
          categoria: 'messier',
        });
      } else {
        seleccionarAstroObs(obj.id, { abrirFicha: false });
      }
      volarHaciaObjetivoBoveda({
        acimutDeg: obj.acimut,
        altitudDeg: obj.altitud,
        zoomObjetivo: ZOOM_VUELO_OBJETIVO_DEFECTO,
        incluirBajoHorizonte: !soloPorEncimaHorizonte,
      });
    },
    [
      constelacionSeleccionadaId,
      onSeleccionarAstroProp,
      seleccionarAstroObs,
      volarHaciaObjetivoBoveda,
      soloPorEncimaHorizonte,
    ]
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

      if (detectarMovimientoReducido()) {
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

  const resultadoReglaAngular = useMemo(
    () =>
      reglaAngular.activa && reglaAngular.origen && reglaAngular.destino
        ? calcularMedicionAngular(reglaAngular.origen, reglaAngular.destino)
        : null,
    [reglaAngular]
  );

  const registrarPuntoReglaAngular = useCallback(
    (xBase: number, yBase: number, encontrado: ObjetoHover | null) => {
      let punto: PuntoMedicionAngular | null = null;
      if (encontrado) {
        punto = {
          altitudDeg: encontrado.altitud,
          azimutDeg: encontrado.acimut,
          etiqueta: encontrado.nombreCorto,
        };
      } else {
        const hor = desproyectarPuntoBovedaAHorizontal(
          xBase,
          yBase,
          estadoComposicionRef.current.parametrosProyeccion
        );
        if (hor) {
          punto = {
            altitudDeg: hor.altitud,
            azimutDeg: hor.acimut,
          };
        }
      }

      if (!punto) return;

      setReglaAngular((prev) => {
        if (!prev.activa) return prev;
        if (!prev.origen || prev.destino) {
          return { activa: true, origen: punto, destino: null };
        }
        return { activa: true, origen: prev.origen, destino: punto };
      });
    },
    []
  );

  const manejarTapEnLienzo = useCallback(
    (xLogico: number, yLogico: number, esTactil: boolean) => {
      const encontrado = buscarAstroEnCoordenadasLogicas(xLogico, yLogico, esTactil);
      if (reglaAngular.activa) {
        const base = invertirTransformacionZoomBoveda(
          xLogico,
          yLogico,
          estadoComposicionRef.current.parametrosProyeccion
        );
        registrarPuntoReglaAngular(base.x, base.y, encontrado);
        return;
      }

      const esInteraccionMovil = esTactil || esEntornoMovilOTactil();

      // Vista normal (compacta): si se pulsa un astro se fija en tarjeta flotante;
      // en móvil/táctil un toque simple al vacío NO abre la vista inmersiva (requiere doble toque o botón explícito).
      if (!bovedaExpandida) {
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
          const rect = canvasRef.current?.getBoundingClientRect();
          const escalaDobleToque =
            rect && rect.width > 0
              ? Math.max(1, dimensionesLienzo.anchoLogicoDibujo / rect.width)
              : 1;
          if (
            previo &&
            ahora - previo.timestamp <= VENTANA_DOBLE_TOQUE_MS &&
            Math.hypot(xLogico - previo.x, yLogico - previo.y) <=
              DISTANCIA_MAX_DOBLE_TOQUE_PX * escalaDobleToque
          ) {
            ultimoToqueVacioRef.current = null;
            alternarBovedaExpandida(true);
            return;
          }
          ultimoToqueVacioRef.current = { timestamp: ahora, x: xLogico, y: yLogico };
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
    },
    [
      buscarAstroEnCoordenadasLogicas,
      reglaAngular.activa,
      registrarPuntoReglaAngular,
      bovedaExpandida,
      astroSeleccionado,
      onToggleSheet,
      isSheetOpen,
      seleccionarAstroDesdeMapa,
      deseleccionarAstro,
      dimensionesLienzo.anchoLogicoDibujo,
      alternarBovedaExpandida,
    ]
  );

  useEffect(() => {
    manejarTapEnLienzoRef.current = manejarTapEnLienzo;
  }, [manejarTapEnLienzo]);

  const manejarClickCanvas = (e: MouseEvent<HTMLCanvasElement>) => {
    if (esClicBloqueadoTrasGesto()) return;

    const esInteraccionMovil = esEntornoMovilOTactil();
    const encontrado = buscarAstroEnCliente(e.clientX, e.clientY, esInteraccionMovil);
    if (reglaAngular.activa) {
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      if (rect) {
        const coords = convertirPunteroACoordenadasLogicas(
          e.clientX,
          e.clientY,
          rect,
          estadoComposicionRef.current.parametrosProyeccion
        );
        if (coords) {
          registrarPuntoReglaAngular(coords.xBase, coords.yBase, encontrado);
        }
      }
      return;
    }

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

  const manejarKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (!bovedaExpandida && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      alternarBovedaExpandida(true);
      return;
    }

    if (!bovedaExpandida && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        ajustarZoomDelta(PASO_ZOOM_BOVEDA);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        ajustarZoomDelta(-PASO_ZOOM_BOVEDA);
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
      ajustarCamaraPorTeclado(-10, 0);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      ajustarCamaraPorTeclado(10, 0);
    } else if (modoMapa === '3D' && e.key === 'ArrowUp') {
      e.preventDefault();
      ajustarCamaraPorTeclado(0, 5);
    } else if (modoMapa === '3D' && e.key === 'ArrowDown') {
      e.preventDefault();
      ajustarCamaraPorTeclado(0, -5);
    } else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') {
      e.preventDefault();
      centrarVista();
    }
  };

  const manejarFocusControlesInmersivos = () => {
    setControlInmersivoEnfocado(true);
    registrarInteraccionHud();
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

  const nelmNocturnaBase =
    props.magnitudLimiteVisible !== undefined
      ? props.magnitudLimiteVisible
      : obs.calidadCielo.magnitudLimiteVisible;
  const alturaSolarActual =
    obs.estadoSolar && Number.isFinite(obs.estadoSolar.altitudSol)
      ? obs.estadoSolar.altitudSol
      : -24;
  const estadoNelmBoveda = useMemo(
    () =>
      calcularNelmEfectivaPorAlturaSolar(
        nelmNocturnaBase,
        alturaSolarActual,
        bortle ?? BORTLE_POR_DEFECTO
      ),
    [nelmNocturnaBase, alturaSolarActual, bortle]
  );

  const etiquetaNelm =
    !estadoNelmBoveda.esDiurno &&
    instrumentoActivo !== 'Todos' &&
    typeof magnitudLimiteVisible === 'number' &&
    Number.isFinite(magnitudLimiteVisible)
      ? `Límite ≤ ${magnitudLimiteVisible.toFixed(1).replace('.', ',')} mag · ${
          ETIQUETA_INSTRUMENTO[instrumentoActivo]
        }`
      : estadoNelmBoveda.etiquetaPrincipal;

  const tituloNelm = `${estadoNelmBoveda.etiquetaPrincipal} — ${estadoNelmBoveda.subetiquetaReferencia}`;

  const manejarConfigurarMaletinDesdeDock = useCallback(() => {
    setPanelCapasAbierto(false);
    if (bovedaExpandida) {
      alternarBovedaExpandida(false);
    }
    obs.irASimuladorTelescopio();
  }, [setPanelCapasAbierto, bovedaExpandida, alternarBovedaExpandida, obs]);

  const manejarCerrarPanelCapas = useCallback(() => {
    setPanelCapasAbierto(false);
  }, [setPanelCapasAbierto]);

  const manejarCambiarProyeccionDock = useCallback(
    (modo: '2d' | '3d') => {
      manejarCambiarModoMapa(modo === '2d' ? '2D' : '3D');
    },
    [manejarCambiarModoMapa]
  );

  const manejarAlternarSatelitesDesdeDock = useCallback(() => {
    setPanelCapasAbierto(false);
    setSelectorSatelitesAbierto((prev) => !prev);
  }, [setPanelCapasAbierto]);

  const manejarAlternarTourDesdeDock = useCallback(() => {
    setPanelCapasAbierto(false);
    manejarAlternarTour();
  }, [setPanelCapasAbierto, manejarAlternarTour]);

  const manejarAlternarReglaAngular = useCallback(() => {
    setPanelCapasAbierto(false);
    setSelectorSatelitesAbierto(false);
    setReglaAngular((prev) =>
      prev.activa
        ? ESTADO_REGLA_ANGULAR_INICIAL
        : { activa: true, origen: null, destino: null }
    );
  }, [setPanelCapasAbierto]);

  const cerrarReglaAngular = useCallback(() => {
    setReglaAngular(ESTADO_REGLA_ANGULAR_INICIAL);
  }, []);

  const reiniciarPuntosReglaAngular = useCallback(() => {
    setReglaAngular({ activa: true, origen: null, destino: null });
  }, []);

  const claseCheckboxCapa = tema === 'rojo' ? 'accent-red-600' : undefined;
  const horaSimulada = formatearHoraEnZona(obs.fechaSeleccionada, obs.coordinates.timezone);
  const controlesOcultosActivos = bovedaExpandida && !hudVisible;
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
      reglaAngularActiva={reglaAngular.activa}
      onAlternarReglaAngular={manejarAlternarReglaAngular}
      mostrarConstelaciones={obs.preferencias.capas.constelaciones}
      onToggleConstelaciones={(activa) => obs.toggleCapa('constelaciones', activa)}
      mostrarEstrellas={obs.preferencias.capas.estrellas}
      onToggleEstrellas={(activa) => obs.toggleCapa('estrellas', activa)}
      mostrarMessier={obs.preferencias.capas.messier}
      onToggleMessier={(activa) => obs.toggleCapa('messier', activa)}
      densidadBoveda={densidadBoveda}
      onCambiarDensidadBoveda={setDensidadBoveda}
      guiasCelestes={guiasCelestes}
      onAlternarGuiaCeleste={alternarGuiaCeleste}
      modoReticulaVisual={modoReticulaVisual}
      onCambiarModoReticulaVisual={setModoReticulaVisual}
      ocularMaletinDisponible={ocularMaletinDisponible}
      etiquetaOcularMaletin={resumenOcularDock}
      onConfigurarMaletin={manejarConfigurarMaletinDesdeDock}
      onCentrarVista={centrarVista}
      onAbrirBrujula={obs.abrirBrujula}
      encuadreActivo={Boolean(encuadreBoveda?.activa)}
      encuadreVisibleEnCielo={encuadreVisibleEnCielo}
      etiquetaEncuadre={encuadreBoveda?.nombreObjetivo}
      onDesactivarEncuadre={obs.limpiarEncuadreBoveda}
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
        key={detalleConstelacionSeleccionada.id}
        role="region"
        aria-label="Tarjeta de constelación seleccionada"
        className={`tarjeta-inferior-boveda-entrada pointer-events-auto w-full max-w-2xl max-h-[44dvh] overflow-y-auto mx-auto px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl border text-xs flex flex-col gap-2.5 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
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

  const urlFotografiaAstroSeleccionado = detalleAstroSeleccionado
    ? obtenerUrlFotografiaAstro(detalleAstroSeleccionado.id)
    : undefined;
  const mostrarMiniaturaFotoAstro =
    Boolean(urlFotografiaAstroSeleccionado) &&
    detalleAstroSeleccionado !== null &&
    idFotoConError !== detalleAstroSeleccionado.id;

  const evaluacionHorizonteAstro =
    detalleAstroSeleccionado &&
    detalleAstroSeleccionado.altitud !== null &&
    detalleAstroSeleccionado.acimut !== null &&
    detalleAstroSeleccionado.altitud > 0 &&
    !obs.resumenPerfilHorizonte.esDespejado
      ? evaluarOcultacionHorizonte(
          detalleAstroSeleccionado.acimut,
          detalleAstroSeleccionado.altitud,
          obs.perfilHorizonte
        )
      : null;

  const tarjetaFlotanteAstro =
    detalleAstroSeleccionado && !detalleConstelacionSeleccionada && !isSheetOpen ? (
      <div
        key={detalleAstroSeleccionado.id}
        role="region"
        aria-label="Tarjeta de astro seleccionado"
        className={`tarjeta-inferior-boveda-entrada pointer-events-auto w-full max-w-2xl max-h-[44dvh] overflow-y-auto mx-auto px-3 py-2.5 sm:px-4 sm:py-3 rounded-2xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
          tema
        )}`}
      >
        <div className="min-w-0 flex-1 flex items-start gap-3">
          {/* Miniatura offline real del astro (o respaldo limpio si carece de fotografía o falla onError) */}
          <div
            data-miniatura-astro={detalleAstroSeleccionado.id}
            className={`w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-xl overflow-hidden border flex items-center justify-center ${obtenerClaseMarcoMiniaturaAstro(
              tema
            )}`}
          >
            {mostrarMiniaturaFotoAstro && urlFotografiaAstroSeleccionado ? (
              <img
                src={urlFotografiaAstroSeleccionado}
                alt={`Fotografía real de ${detalleAstroSeleccionado.nombre}`}
                loading="eager"
                decoding="async"
                onError={() => setIdFotoConError(detalleAstroSeleccionado.id)}
                style={
                  tema === 'rojo'
                    ? { filter: `url(#${ID_FILTRO_ROJO_ASTRONOMICO})` }
                    : undefined
                }
                className="w-full h-full object-cover select-none"
              />
            ) : (
              <Sparkles
                data-respaldo-miniatura={detalleAstroSeleccionado.id}
                className="w-5 h-5 opacity-85"
                aria-hidden="true"
              />
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 min-w-0">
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
              {evaluacionHorizonteAstro?.oculto && (
                <span
                  data-oculto-horizonte-local="true"
                  className={`dato-tabular inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-mono text-[10px] font-medium ${
                    tema === 'rojo'
                      ? 'border-[#dc2626] bg-[#450a0a] text-[#ef4444]'
                      : tema === 'claro'
                        ? 'border-amber-400 bg-amber-50 text-amber-900'
                        : 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                  }`}
                >
                  <EyeOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                  Oculto tras horizonte local (
                  {Math.round(evaluacionHorizonteAstro.altitudHorizonteGrados)}°)
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 font-mono text-[11px] font-semibold dato-tabular tracking-tight">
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
        </div>

        <div className="flex flex-wrap items-center justify-start sm:justify-end gap-2 shrink-0">
          {tourConstelaciones.activo ? (
            <button
              type="button"
              onClick={volverAlTourNocturno}
              aria-label="Volver al tour nocturno de constelaciones"
              className={`foco-editorial min-h-11 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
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
              className={`foco-editorial min-h-11 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                tema
              )}`}
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Volver a {constelacionPrevia.nombreEs}</span>
            </button>
          ) : null}

          {detalleAstroSeleccionado.acimut !== null &&
            detalleAstroSeleccionado.altitud !== null && (
              <button
                type="button"
                onClick={centrarYAcercarAstroSeleccionado}
                aria-label={`Centrar y acercar ${detalleAstroSeleccionado.nombre} en la bóveda`}
                className={`foco-editorial min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
                  tema
                )}`}
              >
                <Focus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Centrar / Acercar</span>
              </button>
            )}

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
              className={`foco-editorial min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonStarHopping(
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
              className={`foco-editorial min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${claseBotonObjetivo(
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
            className={`foco-editorial min-h-11 inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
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
              className={`foco-editorial min-h-11 inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1 rounded-lg border font-semibold whitespace-nowrap cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonPrimarioTarjeta(
                tema
              )}`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Ver ficha completa</span>
            </button>
          )}

          <button
            type="button"
            onClick={deseleccionarAstro}
            aria-label="Deseleccionar astro"
            className={`foco-editorial min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-[color,background-color,border-color,box-shadow] duration-150 motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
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
        key={paseSateliteSeleccionado.idPase}
        role="region"
        aria-label="Tarjeta de pase visible de satélite"
        className={`tarjeta-inferior-boveda-entrada pointer-events-auto w-full max-w-2xl max-h-[44dvh] overflow-y-auto mx-auto px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-3 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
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
      <span className="min-w-0 break-words">{orientacionCielo.mensajeAviso}</span>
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

  const tarjetaReglaAngular = reglaAngular.activa ? (
    <div
      role="region"
      aria-label="Regla de medición angular"
      data-regla-angular="activa"
      className={`pointer-events-auto w-full max-w-xl mx-auto px-3.5 py-2.5 rounded-2xl border text-xs flex flex-wrap items-center justify-between gap-2.5 transition-[opacity,transform,border-color,box-shadow] duration-200 motion-reduce:transition-none ${obtenerClaseTarjetaAstro(
        tema
      )}`}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Ruler className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="font-display font-bold text-xs sm:text-sm tracking-tight">
            Regla angular
          </span>
          {resultadoReglaAngular ? (
            <span
              data-lectura-regla="true"
              className={`dato-tabular px-2 py-0.5 rounded-md border font-mono text-[11px] font-bold ${obtenerClaseMetricaTarjeta(
                tema
              )}`}
            >
              {formatearLecturaMedicionAngular(resultadoReglaAngular)} · AP{' '}
              {Math.round(resultadoReglaAngular.anguloPosicionDeg)}°
            </span>
          ) : null}
        </div>
        <p className="text-[11px] opacity-85 leading-snug break-words">
          {!reglaAngular.origen
            ? 'Toca o haz clic en el primer punto o astro del cielo.'
            : !reglaAngular.destino
              ? `Punto A: ${
                  reglaAngular.origen.etiqueta ??
                  `Alt ${reglaAngular.origen.altitudDeg.toFixed(1)}° · Az ${reglaAngular.origen.azimutDeg.toFixed(1)}°`
                } · Selecciona el segundo punto.`
              : `${reglaAngular.origen.etiqueta ?? `A (${reglaAngular.origen.altitudDeg.toFixed(0)}°, ${reglaAngular.origen.azimutDeg.toFixed(0)}°)`} → ${
                  reglaAngular.destino.etiqueta ??
                  `B (${reglaAngular.destino.altitudDeg.toFixed(0)}°, ${reglaAngular.destino.azimutDeg.toFixed(0)}°)`
                }`}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {reglaAngular.origen && (
          <button
            type="button"
            onClick={reiniciarPuntosReglaAngular}
            aria-label="Reiniciar puntos de la regla angular"
            className={`foco-editorial min-h-11 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
              tema
            )}`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Limpiar</span>
          </button>
        )}
        <button
          type="button"
          onClick={cerrarReglaAngular}
          aria-label="Cerrar regla de medición angular"
          className={`foco-editorial min-h-11 min-w-11 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundarioTarjeta(
            tema
          )}`}
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  const capaSuperiorBoveda = resolverPrioridadCierreCapa({
    hojaCapasAbierta: panelCapasAbierto,
    selectorSatelitesAbierto,
    reglaAngularActiva: reglaAngular.activa,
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
      if (reglaAngular.activa) {
        setReglaAngular(ESTADO_REGLA_ANGULAR_INICIAL);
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

  const tarjetaFlotanteActiva = reglaAngular.activa
    ? tarjetaReglaAngular
    : overlayInferiorActivo === 'satelite'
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
        const activo = Math.abs(diferenciaAngularCorta(azimutCamaraDeg, punto.azimut)) <= 22.5;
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
      onPointerDown={manejadoresPuntero.onPointerDown}
      onPointerMove={manejadoresPuntero.onPointerMove}
      onPointerUp={manejadoresPuntero.onPointerUp}
      onPointerCancel={manejadoresPuntero.onPointerCancel}
      onWheel={manejadoresPuntero.onWheel}
      onPointerLeave={() => {
        if (!estaArrastrando) {
          limpiarHover();
        }
      }}
      className={
        bovedaExpandida
          ? `lienzo-tactil-interactivo overscroll-none w-full h-full block touch-none ${
              reglaAngular.activa ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
            }`
          : `lienzo-tactil-interactivo overscroll-none w-full h-full max-w-full max-h-full rounded-2xl touch-none ${
              reglaAngular.activa ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
            } ${
              tema === 'rojo'
                ? 'border border-red-800/70'
                : tema === 'claro'
                  ? 'border border-blue-700/30 shadow-lg shadow-blue-900/15'
                  : 'border border-sky-400/15 shadow-[0_0_44px_-14px_rgb(56_189_248/0.35)]'
            }`
      }
    />
  );

  const filtroRojoSvgOculto =
    tema === 'rojo' ? (
      <svg
        className="sr-only"
        width="0"
        height="0"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
          </filter>
        </defs>
      </svg>
    ) : null;

  if (bovedaExpandida) {
    return (
      <div
        role="dialog"
        aria-modal={true}
        aria-label="Bóveda Celeste Expandida"
        data-boveda-expandida="true"
        data-controles-ocultos={String(controlesOcultosActivos)}
        className={`boveda-inmersiva-entrada overscroll-none fixed inset-0 z-50 w-screen h-[100dvh] overflow-hidden ${obtenerClaseFondoInmersivo(
          tema
        )}`}
        onPointerMove={registrarInteraccionHud}
        onPointerDown={registrarInteraccionHud}
      >
        {filtroRojoSvgOculto}
        {/* Lienzo celeste a pantalla completa real (100vw × 100dvh) sin marcos */}
        <div
          ref={contenedorCanvasRef}
          className="absolute inset-0 w-full h-full overflow-hidden overscroll-none"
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
                mostrarHudPersistente();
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
                <span>Satélites / EEI</span>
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
                  onClick={() => ajustarZoomDelta(-PASO_ZOOM_BOVEDA)}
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
                  onClick={() => ajustarZoomDelta(PASO_ZOOM_BOVEDA)}
                  className="min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-current/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-1.5 sm:gap-2 min-w-0 flex-1 lg:flex-initial">
              <div className="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-initial">
                <BuscadorAstrosCombobox className="min-w-0 flex-1 sm:flex-initial sm:w-60 max-w-full" />
                {pildoraCalibracionAR}
              </div>

              {etiquetaNelm && (
                <span
                  data-pildora-calidad-cielo={estadoNelmBoveda.esDiurno ? 'diurno' : 'nocturno'}
                  data-fase-luminosidad={estadoNelmBoveda.faseLuminosidad}
                  title={tituloNelm}
                  className={`dato-tabular shrink-0 hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold whitespace-nowrap ${obtenerClaseMetricaTarjeta(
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
          {!panelCapasAbierto && tarjetaFlotanteActiva && (
            <div data-tarjeta-inferior-boveda="true" className="w-full flex justify-center">
              {tarjetaFlotanteActiva}
            </div>
          )}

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
    <div className="boveda-compacta-transicion relative w-full flex-1 min-h-0 flex flex-col justify-between gap-1.5">
      {filtroRojoSvgOculto}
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
              <span>Satélites / EEI</span>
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
                onClick={() => ajustarZoomDelta(-PASO_ZOOM_BOVEDA)}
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
                onClick={() => ajustarZoomDelta(PASO_ZOOM_BOVEDA)}
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-[var(--superficie-elevada)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="w-full sm:w-auto flex flex-wrap items-center justify-between sm:justify-end gap-2 min-w-0 flex-1 sm:flex-initial">
          <BuscadorAstrosCombobox className="min-w-0 w-full sm:w-60 md:w-64 max-w-full" />

          {etiquetaNelm && (
            <span
              data-pildora-calidad-cielo={estadoNelmBoveda.esDiurno ? 'diurno' : 'nocturno'}
              data-fase-luminosidad={estadoNelmBoveda.faseLuminosidad}
              title={tituloNelm}
              className={`dato-tabular shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold whitespace-nowrap ${
                tema === 'rojo'
                  ? 'border-[#991b1b] bg-[#450a0a] text-[#ef4444]'
                  : 'border-[var(--borde-luminoso)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full ${
                  tema === 'rojo'
                    ? 'bg-[#ef4444]'
                    : 'bg-[var(--acento-principal)]'
                }`}
              />
              {etiquetaNelm}
            </span>
          )}
        </div>
      </div>

      {/* Contenedor panorámico del lienzo (ajustado por ResizeObserver a todo el ancho y alto disponibles) */}
      <div
        ref={contenedorCanvasRef}
        className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden overscroll-none"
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

          {/* Zona inferior: tarjeta exclusiva (satélite > astro > constelación > tour) y dock flotante minimalista */}
          <div
            data-overlay-inferior={panelCapasAbierto ? 'ninguno' : overlayInferiorActivo}
            className="absolute inset-x-0 bottom-0 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] pb-[max(0.625rem,env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-2 pointer-events-none"
          >
            {!panelCapasAbierto && tarjetaFlotanteActiva && (
            <div data-tarjeta-inferior-boveda="true" className="w-full flex justify-center">
              {tarjetaFlotanteActiva}
            </div>
          )}
            {!panelCapasAbierto && avisoBajoHorizonte && !tarjetaFlotanteActiva && (
              <div
                role="status"
                className={`pointer-events-none max-w-[85%] px-3.5 py-2 rounded-xl border text-xs text-center shadow-lg ${CLASES_TOOLTIP[tema]}`}
              >
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {avisoBajoHorizonte.nombre} está bajo el horizonte
                </span>
                <span className="block dato-tabular font-mono text-[11px] opacity-80 mt-0.5">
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
                <span className="dato-tabular whitespace-nowrap font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                  Alt: {hoverInfo.altitud}°
                </span>
                <span className="dato-tabular whitespace-nowrap font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                  Acimut: {hoverInfo.acimut}°
                </span>
                {hoverInfo.magnitud !== null && (
                  <span className="dato-tabular whitespace-nowrap font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-principal)]">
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

import { memo, useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookText,
  Briefcase,
  Columns2,
  Crosshair,
  Eye,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Telescope,
  Waves,
  X,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { obtenerUrlFotografiaAstro } from '../data/celestialDetails';
import { CATALOGO_MESSIER } from '../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../data/ngcIcCurado';
import {
  CLAVE_CONFIGURACION_TELESCOPIO,
  CONFIGURACION_TELESCOPIO_POR_DEFECTO,
  MULTIPLICADORES_BARLOW,
  OCULARES_COMUNES,
  PRESETS_TELESCOPIOS,
  RANGOS_TELESCOPIO,
  obtenerCatalogoObjetivosTelescopio,
} from '../data/presetsTelescopio';
import { normalizarTextoBusqueda } from '../hooks/useBuscadorAstros';
import type {
  AstroSeleccionado,
  CategoriaObjetivoTelescopio,
  ConfiguracionTelescopio,
  CuerpoCeleste,
  EvaluacionObservabilidadObjeto,
  FormaAstroVisor,
  MetricasOpticas,
  MultiplicadorBarlow,
  NivelDegradacionVisualOcular,
  ObjetivoReferenciaTelescopio,
  ObjetivoVisorOptico,
  ResultadoVisibilidadOcularSimulada,
  TemaVisual,
} from '../types/astronomy';
import { normalizarIdMessier } from '../utils/astronomia/maratonMessier';
import {
  construirContextoObservabilidadReal,
  evaluarObservabilidadCatalogo,
} from '../utils/astronomia/observabilidadReal';
import {
  calcularComparativaOcular,
  calcularEscalaObjetoVisor,
  calcularMetricasOpticas,
  evaluarAlertasOpticasOcular,
  evaluarVisibilidadVisualEnOcular,
  formatearResumenEquipoOptico,
  guardarConfiguracionTelescopio,
  leerConfiguracionTelescopioGuardada,
  obtenerEvaluacionObservabilidadDeObjetivo,
  resolverObjetivoVisor,
  suscribirConfiguracionTelescopio,
  type EscalaObjetoVisorSvg,
} from '../utils/astronomia/opticaTelescopio';
import { normalizarIdNgcIc } from '../utils/astronomia/progresoNgcIc';
import { normalizarZonaHoraria } from '../utils/lunarCalculations';
import { ID_FILTRO_ROJO_ASTRONOMICO, MATRIZ_FILTRO_ROJO } from './CelestialPreview';
import { InsigniaObservabilidadObjeto } from './explorar/BarraObservabilidadCatalogo';
import { MaletinOpticoPanel } from './herramientas/MaletinOpticoPanel';
import { AyudaGlosario } from './ui/AyudaGlosario';

export type FiltroOrigenCatalogoSimulador =
  | 'todos'
  | 'sistema_solar'
  | 'messier'
  | 'ngc_ic';

export interface EstadoSimulacionCieloOcular {
  readonly simularCieloReal: boolean;
  readonly filtroOrigen: FiltroOrigenCatalogoSimulador;
}

export interface ConfiguracionOpticaOcular {
  mostrarReticula: boolean;
  simularTurbulencia: boolean;
}

export interface SimuladorTelescopioProps {
  tema?: TemaVisual;
  claseTarjeta?: string;
  astroSeleccionado?: AstroSeleccionado | null;
  cuerpos?: readonly CuerpoCeleste[];
  magnitudLimiteCielo?: number;
  idSeccion?: string;
}

const CLASES_TARJETA_RESPALDO: Record<TemaVisual, string> = {
  oscuro: 'hud-esquinas hud-oscuro bg-slate-900/55 backdrop-blur-md border-cyan-400/15',
  claro: 'hud-esquinas hud-claro bg-slate-50/92 backdrop-blur-md border-slate-300 shadow-md shadow-slate-900/8',
  rojo: 'hud-esquinas hud-rojo bg-black/90 border-red-900/70',
};

interface CamposTextoOptica {
  aperturaMm: string;
  focalTuboMm: string;
  focalOcularMm: string;
  fovAparenteGrados: string;
}

type CampoNumericoOptica = keyof CamposTextoOptica;

interface PaletaVisorSvg {
  fondoExterior: string;
  fondoOcular: string;
  bordeOcular: string;
  reticula: string;
  reticulaSuave: string;
  textoEscala: string;
  estrellaFondo: string;
  lunaBase: string;
  lunaCrater: string;
  planetaBase: string;
  planetaBanda: string;
  planetaDetalle: string;
  saturnoAnillo: string;
  galaxiaHalo: string;
  galaxiaNucleo: string;
  nebulosaExterior: string;
  nebulosaInterior: string;
  cumuloEstrella: string;
  estrellaPico: string;
}

const CENTRO_SVG = 120;
const RADIO_CAMPO_SVG = 102;
const LONGITUD_BARRA_ESCALA_SVG = RADIO_CAMPO_SVG * 0.5;

/** Marcas graduadas precalculadas del anillo perimetral del ocular cada 15° (destacadas cada 45°/90°). */
const MARCAS_ANILLO_OCULAR: readonly {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  destacada: boolean;
}[] = Array.from({ length: 24 }, (_, indice) => {
  const anguloDeg = indice * 15;
  const rad = (anguloDeg * Math.PI) / 180;
  const esPrincipal = anguloDeg % 90 === 0;
  const esMedia = anguloDeg % 45 === 0;
  const largo = esPrincipal ? 6 : esMedia ? 4.2 : 2.4;
  const rInterior = RADIO_CAMPO_SVG - largo;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x1: Number((CENTRO_SVG + RADIO_CAMPO_SVG * cos).toFixed(2)),
    y1: Number((CENTRO_SVG + RADIO_CAMPO_SVG * sin).toFixed(2)),
    x2: Number((CENTRO_SVG + rInterior * cos).toFixed(2)),
    y2: Number((CENTRO_SVG + rInterior * sin).toFixed(2)),
    destacada: esPrincipal || esMedia,
  };
});

function formatearEscalaArcmin(valorArcmin: number): string {
  if (!Number.isFinite(valorArcmin) || valorArcmin <= 0) return '0';
  if (valorArcmin >= 100) return valorArcmin.toFixed(0);
  if (valorArcmin >= 10) return valorArcmin.toFixed(1);
  return valorArcmin.toFixed(2);
}

/** Estrellas de fondo deterministas dentro del campo ocular (coordenadas normalizadas [-1, 1]). */
const ESTRELLAS_FONDO_VISOR: readonly { x: number; y: number; r: number; o: number }[] = [
  { x: -0.72, y: -0.45, r: 0.9, o: 0.55 },
  { x: -0.48, y: 0.62, r: 1.1, o: 0.65 },
  { x: -0.25, y: -0.78, r: 0.8, o: 0.45 },
  { x: 0.18, y: -0.64, r: 1.0, o: 0.5 },
  { x: 0.58, y: -0.52, r: 1.2, o: 0.7 },
  { x: 0.76, y: 0.15, r: 0.9, o: 0.5 },
  { x: 0.44, y: 0.68, r: 0.85, o: 0.45 },
  { x: -0.14, y: 0.81, r: 1.0, o: 0.6 },
  { x: -0.81, y: 0.19, r: 0.8, o: 0.4 },
  { x: 0.34, y: -0.22, r: 0.75, o: 0.35 },
  { x: -0.36, y: 0.24, r: 0.75, o: 0.35 },
  { x: 0.66, y: -0.18, r: 0.85, o: 0.45 },
];

/** Posiciones relativas deterministas para representar cúmulos abiertos y globulares. */
const PUNTOS_CUMULO_ABIERTO: readonly { dx: number; dy: number; r: number; o: number }[] = [
  { dx: 0.0, dy: -0.12, r: 1.7, o: 0.95 },
  { dx: -0.34, dy: -0.22, r: 1.4, o: 0.9 },
  { dx: 0.28, dy: -0.31, r: 1.5, o: 0.92 },
  { dx: -0.18, dy: 0.29, r: 1.3, o: 0.85 },
  { dx: 0.38, dy: 0.18, r: 1.4, o: 0.88 },
  { dx: -0.52, dy: 0.06, r: 1.1, o: 0.75 },
  { dx: 0.12, dy: 0.46, r: 1.2, o: 0.8 },
  { dx: -0.08, dy: -0.52, r: 1.1, o: 0.72 },
  { dx: 0.55, dy: -0.08, r: 1.0, o: 0.7 },
  { dx: -0.44, dy: -0.45, r: 1.0, o: 0.68 },
  { dx: 0.22, dy: 0.04, r: 1.2, o: 0.82 },
  { dx: -0.28, dy: 0.52, r: 1.0, o: 0.65 },
];

const PUNTOS_CUMULO_GLOBULAR: readonly { dx: number; dy: number; r: number; o: number }[] = [
  { dx: 0.15, dy: -0.1, r: 1.0, o: 0.9 },
  { dx: -0.18, dy: 0.12, r: 1.0, o: 0.9 },
  { dx: 0.08, dy: 0.22, r: 0.95, o: 0.85 },
  { dx: -0.24, dy: -0.18, r: 0.9, o: 0.82 },
  { dx: 0.32, dy: 0.08, r: 0.85, o: 0.78 },
  { dx: -0.05, dy: -0.34, r: 0.85, o: 0.75 },
  { dx: 0.28, dy: -0.28, r: 0.8, o: 0.72 },
  { dx: -0.36, dy: 0.04, r: 0.8, o: 0.7 },
  { dx: 0.16, dy: 0.42, r: 0.75, o: 0.65 },
  { dx: -0.32, dy: 0.34, r: 0.75, o: 0.62 },
  { dx: 0.48, dy: -0.12, r: 0.7, o: 0.55 },
  { dx: -0.46, dy: -0.26, r: 0.7, o: 0.52 },
  { dx: 0.04, dy: 0.58, r: 0.65, o: 0.48 },
  { dx: -0.14, dy: -0.56, r: 0.65, o: 0.48 },
  { dx: 0.52, dy: 0.28, r: 0.65, o: 0.45 },
  { dx: -0.54, dy: 0.22, r: 0.65, o: 0.45 },
];

function obtenerPaletaVisor(tema: TemaVisual): PaletaVisorSvg {
  if (tema === 'rojo') {
    return {
      fondoExterior: '#000000',
      fondoOcular: '#000000',
      bordeOcular: '#dc2626',
      reticula: '#991b1b',
      reticulaSuave: '#450a0a',
      textoEscala: '#ef4444',
      estrellaFondo: '#dc2626',
      lunaBase: '#ef4444',
      lunaCrater: '#7f1d1d',
      planetaBase: '#ef4444',
      planetaBanda: '#991b1b',
      planetaDetalle: '#dc2626',
      saturnoAnillo: '#ef4444',
      galaxiaHalo: '#991b1b',
      galaxiaNucleo: '#ef4444',
      nebulosaExterior: '#7f1d1d',
      nebulosaInterior: '#ef4444',
      cumuloEstrella: '#ef4444',
      estrellaPico: '#ef4444',
    };
  }

  if (tema === 'claro') {
    return {
      fondoExterior: '#e2e8f0',
      fondoOcular: '#0f172a',
      bordeOcular: '#334155',
      reticula: '#38bdf8',
      reticulaSuave: '#1e293b',
      textoEscala: '#bae6fd',
      estrellaFondo: '#cbd5e1',
      lunaBase: '#e2e8f0',
      lunaCrater: '#94a3b8',
      planetaBase: '#fdba74',
      planetaBanda: '#c2410c',
      planetaDetalle: '#ea580c',
      saturnoAnillo: '#fde68a',
      galaxiaHalo: '#93c5fd',
      galaxiaNucleo: '#f8fafc',
      nebulosaExterior: '#38bdf8',
      nebulosaInterior: '#f472b6',
      cumuloEstrella: '#e0f2fe',
      estrellaPico: '#f8fafc',
    };
  }

  return {
    fondoExterior: '#020617',
    fondoOcular: '#030712',
    bordeOcular: '#0ea5e9',
    reticula: '#38bdf8',
    reticulaSuave: '#1e293b',
    textoEscala: '#7dd3fc',
    estrellaFondo: '#cbd5e1',
    lunaBase: '#e2e8f0',
    lunaCrater: '#94a3b8',
    planetaBase: '#fdba74',
    planetaBanda: '#c2410c',
    planetaDetalle: '#ea580c',
    saturnoAnillo: '#fde68a',
    galaxiaHalo: '#60a5fa',
    galaxiaNucleo: '#f8fafc',
    nebulosaExterior: '#22d3ee',
    nebulosaInterior: '#f472b6',
    cumuloEstrella: '#bae6fd',
    estrellaPico: '#f8fafc',
  };
}

function configACamposTexto(config: ConfiguracionTelescopio): CamposTextoOptica {
  return {
    aperturaMm: String(config.aperturaMm),
    focalTuboMm: String(config.focalTuboMm),
    focalOcularMm: String(config.focalOcularMm),
    fovAparenteGrados: String(config.fovAparenteGrados),
  };
}

function obtenerClaseOptionSelect(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black text-red-500';
  if (tema === 'claro') return 'bg-slate-50 text-slate-900';
  return 'bg-slate-950 text-slate-100';
}

function obtenerClasePildora(tema: TemaVisual, activa: boolean): string {
  if (!activa) {
    if (tema === 'rojo') return 'border-red-900/80 text-red-400/90 hover:bg-red-950/50';
    if (tema === 'claro') return 'border-slate-300 text-slate-700 hover:bg-slate-200/70';
    return 'border-current/25 hover:bg-current/10';
  }
  if (tema === 'rojo') return 'border-red-500 bg-red-950 text-red-400 font-semibold';
  if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-white font-semibold';
  return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 font-semibold';
}

function obtenerClaseAlertaLimite(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-500 bg-red-950/60 text-red-400';
  if (tema === 'claro') return 'border-amber-400 bg-amber-50 text-amber-900';
  return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
}

function obtenerClaseAvisoDesborde(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-700 bg-red-950/50 text-red-400';
  if (tema === 'claro') return 'border-sky-300 bg-sky-50 text-sky-900';
  return 'border-sky-500/40 bg-sky-500/10 text-sky-200';
}

function obtenerClaseTarjetaMetrica(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'border-slate-200 bg-white/90 text-slate-900';
  return 'border-current/15 bg-current/5';
}

function obtenerClaseFocoControl(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444] focus-visible:ring-offset-1 focus-visible:ring-offset-black';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1 focus-visible:ring-offset-white';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950';
}

function obtenerClasePanelComparador(tema: TemaVisual, seleccionadoCuaderno: boolean): string {
  if (tema === 'rojo') {
    return seleccionadoCuaderno
      ? 'border-[#ef4444] bg-[#000000] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return seleccionadoCuaderno
      ? 'border-sky-600/70 bg-white text-slate-900 shadow-xs'
      : 'border-slate-200 bg-white/85 text-slate-900';
  }
  return seleccionadoCuaderno
    ? 'border-cyan-400/55 bg-slate-950/60 text-slate-100'
    : 'border-slate-800 bg-slate-950/45 text-slate-100';
}

function obtenerClaseCeldaDestacada(tema: TemaVisual): string {
  if (tema === 'rojo') return 'font-bold text-[#ef4444] bg-[#450a0a]/60';
  if (tema === 'claro') return 'font-bold text-sky-900 bg-sky-50';
  return 'font-bold text-cyan-200 bg-cyan-500/12';
}

function obtenerClaseTablaComparativa(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'border-slate-200 bg-white text-slate-900';
  return 'border-slate-800/90 bg-slate-950/55 text-slate-100';
}

function obtenerClaseDivisorTabla(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#450a0a]';
  if (tema === 'claro') return 'border-slate-200';
  return 'border-slate-800/80';
}

function formatearCoberturaAstroPct(pct: number): string {
  if (!Number.isFinite(pct) || pct <= 0) return '0%';
  if (pct < 1) return `${pct.toFixed(1)}%`;
  if (pct > 100) return `${Math.round(pct)}% (desborda)`;
  return `${Math.round(pct)}%`;
}

function obtenerColorVeloCieloVisor(tema: TemaVisual): string {
  // En modo Filtro Rojo el velo de cielo interpola estrictamente sobre #000000 con G = 0 y B = 0
  if (tema === 'rojo') return '#3b0000';
  if (tema === 'claro') return '#334155';
  return '#1e293b';
}

function obtenerClaseNivelVisibilidad(
  nivel: NivelDegradacionVisualOcular,
  tema: TemaVisual
): string {
  if (tema === 'rojo') {
    switch (nivel) {
      case 'optima':
        return 'border-red-500 bg-red-950/75 text-red-400';
      case 'moderada':
        return 'border-red-600/80 bg-red-950/50 text-red-400';
      case 'severa':
        return 'border-red-800 bg-black text-red-500';
      case 'no_observable_estimado':
        return 'border-red-900 bg-black text-red-600';
    }
  }

  if (tema === 'claro') {
    switch (nivel) {
      case 'optima':
        return 'border-emerald-700/40 bg-emerald-50 text-emerald-800';
      case 'moderada':
        return 'border-sky-700/40 bg-sky-50 text-sky-900';
      case 'severa':
        return 'border-amber-700/45 bg-amber-50 text-amber-900';
      case 'no_observable_estimado':
        return 'border-rose-700/40 bg-rose-50 text-rose-900';
    }
  }

  switch (nivel) {
    case 'optima':
      return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300';
    case 'moderada':
      return 'border-sky-400/45 bg-sky-500/15 text-sky-200';
    case 'severa':
      return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
    case 'no_observable_estimado':
      return 'border-rose-400/45 bg-rose-500/15 text-rose-200';
  }
}

function formatearMargenMagnitudOcular(margen: number | null): string {
  if (margen === null || !Number.isFinite(margen)) return '';
  const signo = margen >= 0 ? '+' : '';
  return `${signo}${margen.toFixed(1).replace('.', ',')} mag`;
}

function normalizarClaveBusquedaSimulador(texto: string): string {
  return normalizarTextoBusqueda(texto)
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function leerObjetivoInicialDesdeStorage(
  catalogo: readonly ObjetivoReferenciaTelescopio[]
): string {
  try {
    const raw = localStorage.getItem(CLAVE_CONFIGURACION_TELESCOPIO);
    if (!raw) return 'Moon';
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return 'Moon';
    const candidato = (parsed as Record<string, unknown>).objetivoId;
    if (typeof candidato !== 'string' || candidato.trim().length === 0) {
      return 'Moon';
    }
    const limpio = candidato.trim();
    const mayus = limpio.toUpperCase();
    const messierNorm = normalizarIdMessier(limpio);
    const ngcNorm = normalizarIdNgcIc(limpio);
    const encontrado = catalogo.find((item) => {
      if (item.id.toUpperCase() === mayus) return true;
      if (messierNorm && item.id.toUpperCase() === messierNorm) return true;
      if (ngcNorm && normalizarIdNgcIc(item.id) === ngcNorm) return true;
      return false;
    });
    return encontrado ? encontrado.id : 'Moon';
  } catch {
    return 'Moon';
  }
}

const ORIGENES_CATALOGO_UI: readonly {
  id: FiltroOrigenCatalogoSimulador;
  etiqueta: string;
}[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'sistema_solar', etiqueta: 'Sistema Solar' },
  { id: 'messier', etiqueta: 'Messier' },
  { id: 'ngc_ic', etiqueta: 'NGC/IC' },
];

const IDS_LUNA_O_PLANETA_BRILLANTE = new Set([
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
]);

interface SeleccionOcularComparador {
  focalOcularMm: number;
  fovAparenteGrados: number;
}

interface VisorOcularSvgProps {
  tema: TemaVisual;
  objetivo: ObjetivoVisorOptico;
  metricas: MetricasOpticas;
  escalaVisor: EscalaObjetoVisorSvg;
  opticaOcular: ConfiguracionOpticaOcular;
  paletaVisor: PaletaVisorSvg;
  mostrarFotoObjetivo: boolean;
  urlFotoObjetivo?: string | null;
  onErrorFoto: (url: string) => void;
  descripcionVisor: string;
  claseAncho?: string;
  idFiltroRojo?: string;
  simularCieloReal?: boolean;
  visibilidadOcular?: ResultadoVisibilidadOcularSimulada | null;
}

const VisorOcularSvg = memo(function VisorOcularSvg({
  tema,
  objetivo,
  metricas,
  escalaVisor,
  opticaOcular,
  paletaVisor,
  mostrarFotoObjetivo,
  urlFotoObjetivo,
  onErrorFoto,
  descripcionVisor,
  claseAncho = 'max-w-60',
  idFiltroRojo = ID_FILTRO_ROJO_ASTRONOMICO,
  simularCieloReal = false,
  visibilidadOcular = null,
}: Readonly<VisorOcularSvgProps>) {
  const clipOcularId = useId();
  const gradGalaxiaId = useId();
  const gradNebulosaId = useId();
  const gradGlobularId = useId();
  const gradVineteoId = useId();
  const blurOpticoId = useId();
  const diametroFotoOcularPx = escalaVisor.radioPx * 2;

  const aplicarCieloReal = Boolean(simularCieloReal && visibilidadOcular);
  const factorFondoCielo =
    aplicarCieloReal && visibilidadOcular ? visibilidadOcular.factorFondoCielo : 0;
  const opacidadVeloCielo =
    factorFondoCielo > 0 ? Number((factorFondoCielo * 0.78).toFixed(3)) : 0;
  const opacidadObjetivo =
    aplicarCieloReal && visibilidadOcular
      ? visibilidadOcular.opacidadObjetivoSugerida
      : 1;
  const desenfoqueOpticoPx =
    aplicarCieloReal &&
    visibilidadOcular &&
    visibilidadOcular.desenfoqueOpticoSugeridoPx > 0
      ? visibilidadOcular.desenfoqueOpticoSugeridoPx
      : 0;
  const colorVeloCielo = obtenerColorVeloCieloVisor(tema);

  return (
    <div
      data-visor-ocular-svg="true"
      className={`w-full ${claseAncho} aspect-square relative mx-auto`}
    >
      <svg
        viewBox="0 0 240 240"
        role="img"
        aria-label={descripcionVisor}
        className={`w-full h-full rounded-2xl border ${
          tema === 'rojo' ? 'border-[#991b1b]' : 'border-current/20'
        }`}
      >
        <defs>
          <clipPath id={clipOcularId}>
            <circle cx={CENTRO_SVG} cy={CENTRO_SVG} r={RADIO_CAMPO_SVG} />
          </clipPath>
          <radialGradient id={gradGalaxiaId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={paletaVisor.galaxiaNucleo} stopOpacity="0.95" />
            <stop offset="45%" stopColor={paletaVisor.galaxiaHalo} stopOpacity="0.55" />
            <stop offset="100%" stopColor={paletaVisor.galaxiaHalo} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={gradNebulosaId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={paletaVisor.nebulosaInterior} stopOpacity="0.85" />
            <stop offset="55%" stopColor={paletaVisor.nebulosaExterior} stopOpacity="0.45" />
            <stop offset="100%" stopColor={paletaVisor.nebulosaExterior} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={gradGlobularId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={paletaVisor.cumuloEstrella} stopOpacity="0.95" />
            <stop offset="45%" stopColor={paletaVisor.cumuloEstrella} stopOpacity="0.45" />
            <stop offset="100%" stopColor={paletaVisor.cumuloEstrella} stopOpacity="0" />
          </radialGradient>
          {/* Viñeteado óptico periférico progresivo en el 12 % exterior del diafragma de campo */}
          <radialGradient id={gradVineteoId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0" />
            <stop offset="88%" stopColor="#000000" stopOpacity="0" />
            <stop offset="94%" stopColor="#000000" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.88" />
          </radialGradient>
          {tema === 'rojo' && (
            <filter id={idFiltroRojo} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
            </filter>
          )}
          {desenfoqueOpticoPx > 0 && (
            <filter id={blurOpticoId} colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation={desenfoqueOpticoPx} />
            </filter>
          )}
        </defs>

        <rect width="240" height="240" fill={paletaVisor.fondoExterior} />
        <circle
          cx={CENTRO_SVG}
          cy={CENTRO_SVG}
          r={RADIO_CAMPO_SVG}
          fill={paletaVisor.fondoOcular}
        />

        {/* Contenido recortado al diafragma de campo circular */}
        <g clipPath={`url(#${clipOcularId})`}>
          {/* Velo de fondo de cielo (Bortle / Luna) — cero en Sol y espectro rojo puro sobre #000000 en tema rojo */}
          {opacidadVeloCielo > 0 && (
            <circle
              cx={CENTRO_SVG}
              cy={CENTRO_SVG}
              r={RADIO_CAMPO_SVG}
              fill={colorVeloCielo}
              opacity={opacidadVeloCielo}
              pointerEvents="none"
              data-velo-cielo-ocular="activo"
            />
          )}

          {/* Campo estelar y astro con simulación opcional de seeing atmosférico */}
          <g
            className={opticaOcular.simularTurbulencia ? 'ocular-seeing-activo' : undefined}
            style={{ transformOrigin: `${CENTRO_SVG}px ${CENTRO_SVG}px` }}
            data-seeing-ocular={opticaOcular.simularTurbulencia ? 'activo' : 'inactivo'}
          >
            {/* Estrellas tenues de fondo */}
            {ESTRELLAS_FONDO_VISOR.map((est, idx) => (
              <circle
                key={idx}
                cx={CENTRO_SVG + est.x * RADIO_CAMPO_SVG}
                cy={CENTRO_SVG + est.y * RADIO_CAMPO_SVG}
                r={est.r}
                fill={paletaVisor.estrellaFondo}
                opacity={Number((est.o * Math.max(0.28, 1 - factorFondoCielo * 0.6)).toFixed(3))}
              />
            ))}

            {/* Objeto astronómico escalado a su tamaño angular real con degradación orientativa opcional */}
            <g
              opacity={opacidadObjetivo}
              filter={desenfoqueOpticoPx > 0 ? `url(#${blurOpticoId})` : undefined}
              data-contraste-objetivo-ocular={opacidadObjetivo}
            >
              {mostrarFotoObjetivo && urlFotoObjetivo ? (
                <image
                  href={urlFotoObjetivo}
                  x={CENTRO_SVG - escalaVisor.radioPx}
                  y={CENTRO_SVG - escalaVisor.radioPx}
                  width={diametroFotoOcularPx}
                  height={diametroFotoOcularPx}
                  preserveAspectRatio="xMidYMid meet"
                  filter={tema === 'rojo' ? `url(#${idFiltroRojo})` : undefined}
                  style={tema === 'rojo' ? undefined : { mixBlendMode: 'lighten' }}
                  data-foto-ocular={urlFotoObjetivo}
                  onError={() => onErrorFoto(urlFotoObjetivo)}
                />
              ) : (
                renderizarAstroVectorial(
                  objetivo.forma,
                  escalaVisor.radioPx,
                  paletaVisor,
                  gradGalaxiaId,
                  gradNebulosaId,
                  gradGlobularId,
                  objetivo.id
                )
              )}
            </g>
          </g>

          {/* Retícula fina de colimación y centrado (activable) */}
          {opticaOcular.mostrarReticula && (
            <g data-reticula-ocular="activa" pointerEvents="none">
              <circle
                cx={CENTRO_SVG}
                cy={CENTRO_SVG}
                r={RADIO_CAMPO_SVG * 0.5}
                fill="none"
                stroke={paletaVisor.reticula}
                strokeWidth="0.6"
                strokeDasharray="3 4"
                opacity="0.34"
              />
              <circle
                cx={CENTRO_SVG}
                cy={CENTRO_SVG}
                r="11"
                fill="none"
                stroke={paletaVisor.reticula}
                strokeWidth="0.55"
                opacity="0.45"
              />
              {/* Cruz de centrado con abertura central de 5 px para no ocultar astros puntuales */}
              <line
                x1={CENTRO_SVG - RADIO_CAMPO_SVG}
                y1={CENTRO_SVG}
                x2={CENTRO_SVG - 5}
                y2={CENTRO_SVG}
                stroke={paletaVisor.reticula}
                strokeWidth="0.55"
                opacity="0.38"
              />
              <line
                x1={CENTRO_SVG + 5}
                y1={CENTRO_SVG}
                x2={CENTRO_SVG + RADIO_CAMPO_SVG}
                y2={CENTRO_SVG}
                stroke={paletaVisor.reticula}
                strokeWidth="0.55"
                opacity="0.38"
              />
              <line
                x1={CENTRO_SVG}
                y1={CENTRO_SVG - RADIO_CAMPO_SVG}
                x2={CENTRO_SVG}
                y2={CENTRO_SVG - 5}
                stroke={paletaVisor.reticula}
                strokeWidth="0.55"
                opacity="0.38"
              />
              <line
                x1={CENTRO_SVG}
                y1={CENTRO_SVG + 5}
                x2={CENTRO_SVG}
                y2={CENTRO_SVG + RADIO_CAMPO_SVG}
                stroke={paletaVisor.reticula}
                strokeWidth="0.55"
                opacity="0.38"
              />
            </g>
          )}

          {/* Viñeteado óptico periférico en el 12 % exterior del campo */}
          <circle
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            r={RADIO_CAMPO_SVG}
            fill={`url(#${gradVineteoId})`}
            data-vineteo-ocular="activo"
            pointerEvents="none"
          />

          {/* Barra calibrada de escala angular real (25 % del diámetro del campo) en arcmin */}
          <g data-escala-ocular="arcmin" pointerEvents="none" opacity="0.82">
            <line
              x1={CENTRO_SVG - LONGITUD_BARRA_ESCALA_SVG / 2}
              y1={CENTRO_SVG + RADIO_CAMPO_SVG - 17}
              x2={CENTRO_SVG + LONGITUD_BARRA_ESCALA_SVG / 2}
              y2={CENTRO_SVG + RADIO_CAMPO_SVG - 17}
              stroke={paletaVisor.textoEscala}
              strokeWidth="0.85"
            />
            <line
              x1={CENTRO_SVG - LONGITUD_BARRA_ESCALA_SVG / 2}
              y1={CENTRO_SVG + RADIO_CAMPO_SVG - 20}
              x2={CENTRO_SVG - LONGITUD_BARRA_ESCALA_SVG / 2}
              y2={CENTRO_SVG + RADIO_CAMPO_SVG - 14}
              stroke={paletaVisor.textoEscala}
              strokeWidth="0.85"
            />
            <line
              x1={CENTRO_SVG + LONGITUD_BARRA_ESCALA_SVG / 2}
              y1={CENTRO_SVG + RADIO_CAMPO_SVG - 20}
              x2={CENTRO_SVG + LONGITUD_BARRA_ESCALA_SVG / 2}
              y2={CENTRO_SVG + RADIO_CAMPO_SVG - 14}
              stroke={paletaVisor.textoEscala}
              strokeWidth="0.85"
            />
            <text
              x={CENTRO_SVG}
              y={CENTRO_SVG + RADIO_CAMPO_SVG - 21}
              textAnchor="middle"
              fill={paletaVisor.textoEscala}
              fontSize="7.5"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
            >
              {formatearEscalaArcmin(metricas.campoRealArcmin * 0.25)} arcmin
            </text>
          </g>

          {/* Anillo interior graduado de escala angular perimetral */}
          <g data-anillo-graduado="ocular" pointerEvents="none">
            {MARCAS_ANILLO_OCULAR.map((marca, idx) => (
              <line
                key={idx}
                x1={marca.x1}
                y1={marca.y1}
                x2={marca.x2}
                y2={marca.y2}
                stroke={paletaVisor.reticula}
                strokeWidth={marca.destacada ? '0.9' : '0.55'}
                opacity={marca.destacada ? '0.68' : '0.38'}
              />
            ))}
          </g>
        </g>

        {/* Aro exterior del ocular */}
        <circle
          cx={CENTRO_SVG}
          cy={CENTRO_SVG}
          r={RADIO_CAMPO_SVG}
          fill="none"
          stroke={paletaVisor.bordeOcular}
          strokeWidth="2"
        />

        {/* Etiquetas angulares del campo */}
        <text
          x={CENTRO_SVG}
          y="13"
          textAnchor="middle"
          fill={paletaVisor.textoEscala}
          fontSize="9"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          FOV {metricas.campoRealArcmin.toFixed(1)}&apos; · {metricas.aumentos.toFixed(0)}×
        </text>
        <text
          x={CENTRO_SVG}
          y="234"
          textAnchor="middle"
          fill={paletaVisor.textoEscala}
          fontSize="8.5"
          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        >
          Ø astro {formatearDiametroAngular(objetivo.diametroArcmin)}
        </text>
      </svg>
    </div>
  );
});

function formatearCampoAngular(campoGrados: number, campoArcmin: number): string {
  if (campoGrados >= 1) {
    return `${campoGrados.toFixed(2)}° (${campoArcmin.toFixed(0)}')`;
  }
  return `${campoArcmin.toFixed(1)}' (${campoGrados.toFixed(2)}°)`;
}

const CATEGORIAS_OBJETIVOS_UI: readonly {
  id: CategoriaObjetivoTelescopio;
  etiqueta: string;
}[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'sistema_solar', etiqueta: 'Sistema Solar' },
  { id: 'galaxias', etiqueta: 'Galaxias' },
  { id: 'nebulosas', etiqueta: 'Nebulosas' },
  { id: 'cumulos', etiqueta: 'Cúmulos' },
];

function formatearDiametroAngular(diametroArcmin: number): string {
  if (diametroArcmin < 1) {
    return `${(diametroArcmin * 60).toFixed(0)}"`;
  }
  if (diametroArcmin >= 10) {
    return `${diametroArcmin.toFixed(0)}'`;
  }
  return `${diametroArcmin.toFixed(1)}'`;
}

function renderizarAstroVectorial(
  forma: FormaAstroVisor,
  radioPx: number,
  paleta: PaletaVisorSvg,
  idGradienteGalaxia: string,
  idGradienteNebulosa: string,
  idGradienteGlobular: string,
  objetivoId: string
) {
  switch (forma) {
    case 'luna':
      return (
        <g>
          <circle cx={CENTRO_SVG} cy={CENTRO_SVG} r={radioPx} fill={paleta.lunaBase} />
          {radioPx >= 8 && (
            <>
              <ellipse
                cx={CENTRO_SVG - radioPx * 0.28}
                cy={CENTRO_SVG - radioPx * 0.18}
                rx={radioPx * 0.26}
                ry={radioPx * 0.2}
                fill={paleta.lunaCrater}
                opacity="0.38"
              />
              <ellipse
                cx={CENTRO_SVG + radioPx * 0.22}
                cy={CENTRO_SVG + radioPx * 0.12}
                rx={radioPx * 0.3}
                ry={radioPx * 0.22}
                fill={paleta.lunaCrater}
                opacity="0.32"
              />
              <circle
                cx={CENTRO_SVG - radioPx * 0.08}
                cy={CENTRO_SVG + radioPx * 0.36}
                r={radioPx * 0.14}
                fill={paleta.lunaCrater}
                opacity="0.28"
              />
            </>
          )}
        </g>
      );

    case 'saturno': {
      const radioGlobo = Math.max(2.2, radioPx * 0.44);
      const radioAnilloX = Math.max(4.5, radioPx);
      const radioAnilloY = Math.max(1.5, radioPx * 0.3);
      return (
        <g transform={`rotate(-22 ${CENTRO_SVG} ${CENTRO_SVG})`}>
          <ellipse
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            rx={radioAnilloX}
            ry={radioAnilloY}
            fill="none"
            stroke={paleta.saturnoAnillo}
            strokeWidth={Math.max(1.2, radioPx * 0.14)}
            opacity="0.88"
          />
          <circle cx={CENTRO_SVG} cy={CENTRO_SVG} r={radioGlobo} fill={paleta.planetaBase} />
          {radioGlobo >= 6 && (
            <line
              x1={CENTRO_SVG - radioGlobo * 0.9}
              y1={CENTRO_SVG - radioGlobo * 0.18}
              x2={CENTRO_SVG + radioGlobo * 0.9}
              y2={CENTRO_SVG - radioGlobo * 0.18}
              stroke={paleta.planetaBanda}
              strokeWidth={Math.max(1, radioGlobo * 0.18)}
              opacity="0.55"
            />
          )}
        </g>
      );
    }

    case 'jupiter':
      return (
        <g>
          <circle cx={CENTRO_SVG} cy={CENTRO_SVG} r={radioPx} fill={paleta.planetaBase} />
          {radioPx >= 5 && (
            <>
              <rect
                x={CENTRO_SVG - radioPx * 0.92}
                y={CENTRO_SVG - radioPx * 0.38}
                width={radioPx * 1.84}
                height={Math.max(1.2, radioPx * 0.2)}
                rx={radioPx * 0.08}
                fill={paleta.planetaBanda}
                opacity="0.65"
              />
              <rect
                x={CENTRO_SVG - radioPx * 0.94}
                y={CENTRO_SVG + radioPx * 0.12}
                width={radioPx * 1.88}
                height={Math.max(1.2, radioPx * 0.22)}
                rx={radioPx * 0.08}
                fill={paleta.planetaBanda}
                opacity="0.7"
              />
              {radioPx >= 10 && (
                <ellipse
                  cx={CENTRO_SVG + radioPx * 0.28}
                  cy={CENTRO_SVG + radioPx * 0.24}
                  rx={radioPx * 0.18}
                  ry={radioPx * 0.11}
                  fill={paleta.planetaDetalle}
                  opacity="0.9"
                />
              )}
            </>
          )}
        </g>
      );

    case 'planeta':
      return (
        <circle
          cx={CENTRO_SVG}
          cy={CENTRO_SVG}
          r={radioPx}
          fill={paleta.planetaBase}
          opacity="0.95"
        />
      );

    case 'galaxia':
      return (
        <g transform={`rotate(-32 ${CENTRO_SVG} ${CENTRO_SVG})`}>
          <ellipse
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            rx={radioPx}
            ry={Math.max(2.5, radioPx * 0.42)}
            fill={`url(#${idGradienteGalaxia})`}
            opacity="0.92"
          />
          <ellipse
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            rx={Math.max(2, radioPx * 0.24)}
            ry={Math.max(1.5, radioPx * 0.16)}
            fill={paleta.galaxiaNucleo}
            opacity="0.95"
          />
        </g>
      );

    case 'nebulosa': {
      const esAnillo = objetivoId.toUpperCase() === 'M57';
      if (esAnillo) {
        return (
          <g>
            <ellipse
              cx={CENTRO_SVG}
              cy={CENTRO_SVG}
              rx={radioPx}
              ry={Math.max(2.5, radioPx * 0.78)}
              fill="none"
              stroke={paleta.nebulosaExterior}
              strokeWidth={Math.max(1.8, radioPx * 0.32)}
              opacity="0.88"
            />
            <ellipse
              cx={CENTRO_SVG}
              cy={CENTRO_SVG}
              rx={Math.max(1.5, radioPx * 0.72)}
              ry={Math.max(1.2, radioPx * 0.56)}
              fill="none"
              stroke={paleta.nebulosaInterior}
              strokeWidth={Math.max(1, radioPx * 0.14)}
              opacity="0.7"
            />
          </g>
        );
      }
      return (
        <g>
          <circle
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            r={radioPx}
            fill={`url(#${idGradienteNebulosa})`}
            opacity="0.9"
          />
          <ellipse
            cx={CENTRO_SVG - radioPx * 0.18}
            cy={CENTRO_SVG + radioPx * 0.1}
            rx={Math.max(2, radioPx * 0.55)}
            ry={Math.max(2, radioPx * 0.36)}
            fill={paleta.nebulosaInterior}
            opacity="0.35"
          />
        </g>
      );
    }

    case 'cumulo_globular':
      return (
        <g>
          <circle
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            r={radioPx}
            fill={`url(#${idGradienteGlobular})`}
            opacity="0.92"
          />
          {PUNTOS_CUMULO_GLOBULAR.map((p, idx) => (
            <circle
              key={idx}
              cx={CENTRO_SVG + p.dx * radioPx}
              cy={CENTRO_SVG + p.dy * radioPx}
              r={Math.max(0.7, Math.min(1.6, p.r * (radioPx / 24)))}
              fill={paleta.cumuloEstrella}
              opacity={p.o}
            />
          ))}
        </g>
      );

    case 'cumulo_abierto':
      return (
        <g>
          <circle
            cx={CENTRO_SVG}
            cy={CENTRO_SVG}
            r={radioPx}
            fill="none"
            stroke={paleta.reticula}
            strokeDasharray="3 3"
            strokeWidth="0.75"
            opacity="0.35"
          />
          {PUNTOS_CUMULO_ABIERTO.map((p, idx) => (
            <circle
              key={idx}
              cx={CENTRO_SVG + p.dx * radioPx}
              cy={CENTRO_SVG + p.dy * radioPx}
              r={Math.max(1.1, Math.min(2.4, p.r))}
              fill={paleta.cumuloEstrella}
              opacity={p.o}
            />
          ))}
        </g>
      );

    case 'estrella': {
      const brazo = Math.max(5, radioPx * 2.4);
      return (
        <g>
          <line
            x1={CENTRO_SVG - brazo}
            y1={CENTRO_SVG}
            x2={CENTRO_SVG + brazo}
            y2={CENTRO_SVG}
            stroke={paleta.estrellaPico}
            strokeWidth="0.9"
            opacity="0.7"
          />
          <line
            x1={CENTRO_SVG}
            y1={CENTRO_SVG - brazo}
            x2={CENTRO_SVG}
            y2={CENTRO_SVG + brazo}
            stroke={paleta.estrellaPico}
            strokeWidth="0.9"
            opacity="0.7"
          />
          <circle cx={CENTRO_SVG} cy={CENTRO_SVG} r={radioPx} fill={paleta.estrellaPico} />
        </g>
      );
    }
  }
}

export const SimuladorTelescopio = memo(function SimuladorTelescopio({
  tema: temaProp,
  claseTarjeta: claseTarjetaProp,
  astroSeleccionado: astroProp,
  cuerpos: cuerposProp,
  magnitudLimiteCielo: magnitudProp,
  idSeccion,
}: Readonly<SimuladorTelescopioProps>) {
  const obs = useObservatorio();
  const tema = temaProp ?? obs.tema;
  const claseTarjeta = claseTarjetaProp ?? CLASES_TARJETA_RESPALDO[tema];
  const astroSeleccionado =
    astroProp !== undefined ? astroProp : obs.astroSeleccionado;
  const cuerpos = cuerposProp ?? obs.cuerpos;
  const magnitudLimiteCielo =
    magnitudProp ?? obs.calidadCielo.magnitudLimiteVisible;
  const tituloId = useId();
  const buscadorObjetivoId = useId();
  const presetSelectId = useId();
  const aperturaId = useId();
  const focalTuboId = useId();
  const focalOcularId = useId();
  const fovAparenteId = useId();

  const [config, setConfig] = useState<ConfiguracionTelescopio>(() =>
    leerConfiguracionTelescopioGuardada()
  );
  const [modoComparador, setModoComparador] = useState<boolean>(false);
  const [ocularB, setOcularB] = useState<SeleccionOcularComparador>(() => {
    const inicial = leerConfiguracionTelescopioGuardada();
    return inicial.focalOcularMm === 10
      ? { focalOcularMm: 25, fovAparenteGrados: 52 }
      : { focalOcularMm: 10, fovAparenteGrados: 52 };
  });
  const [ocularCuaderno, setOcularCuaderno] = useState<'A' | 'B'>('A');
  const [opticaOcular, setOpticaOcular] = useState<ConfiguracionOpticaOcular>({
    mostrarReticula: true,
    simularTurbulencia: false,
  });
  const [camposTexto, setCamposTexto] = useState<CamposTextoOptica>(() =>
    configACamposTexto(config)
  );
  const catalogoObjetivos = useMemo(() => obtenerCatalogoObjetivosTelescopio(), []);

  const [estadoCieloOcular, setEstadoCieloOcular] = useState<EstadoSimulacionCieloOcular>({
    simularCieloReal: true,
    filtroOrigen: 'todos',
  });
  const [objetivoManualId, setObjetivoManualId] = useState<string>(() =>
    leerObjetivoInicialDesdeStorage(obtenerCatalogoObjetivosTelescopio())
  );
  const [categoriaObjetivo, setCategoriaObjetivo] =
    useState<CategoriaObjetivoTelescopio>('todos');
  const [consultaObjetivo, setConsultaObjetivo] = useState<string>('');
  const [urlFotoConError, setUrlFotoConError] = useState<string | null>(null);
  const [maletinDesplegado, setMaletinDesplegado] = useState<boolean>(false);
  const selectMaletinTuboId = useId();
  const selectMaletinOcularAId = useId();
  const selectMaletinOcularBId = useId();
  const selectMaletinBarlowId = useId();

  const conteosPorOrigen = useMemo<Readonly<Record<FiltroOrigenCatalogoSimulador, number>>>(() => {
    let sistemaSolar = 0;
    let messier = 0;
    let ngcIc = 0;
    for (const item of catalogoObjetivos) {
      if (item.origenCatalogo === 'sistema_solar') sistemaSolar += 1;
      else if (item.origenCatalogo === 'messier') messier += 1;
      else if (item.origenCatalogo === 'ngc_ic') ngcIc += 1;
    }
    return {
      todos: catalogoObjetivos.length,
      sistema_solar: sistemaSolar,
      messier,
      ngc_ic: ngcIc,
    };
  }, [catalogoObjetivos]);

  const objetivosFiltrados = useMemo(() => {
    const consultaNorm = normalizarClaveBusquedaSimulador(consultaObjetivo);
    const consultaCompacta = consultaNorm.replace(/\s+/g, '');
    return catalogoObjetivos.filter((item) => {
      if (
        estadoCieloOcular.filtroOrigen !== 'todos' &&
        item.origenCatalogo !== estadoCieloOcular.filtroOrigen
      ) {
        return false;
      }
      if (categoriaObjetivo !== 'todos' && item.categoria !== categoriaObjetivo) {
        return false;
      }
      if (!consultaNorm) return true;
      const textoIndexado = normalizarClaveBusquedaSimulador(
        `${item.id} ${item.nombre} ${item.subtitulo} ${item.codigoConstelacion ?? ''}`
      );
      if (textoIndexado.includes(consultaNorm)) return true;
      return textoIndexado.replace(/\s+/g, '').includes(consultaCompacta);
    });
  }, [catalogoObjetivos, estadoCieloOcular.filtroOrigen, categoriaObjetivo, consultaObjetivo]);

  useEffect(() => {
    guardarConfiguracionTelescopio(config);
  }, [config]);

  useEffect(() => {
    return suscribirConfiguracionTelescopio((siguiente) => {
      setConfig(siguiente);
      setCamposTexto(configACamposTexto(siguiente));
    });
  }, []);

  const configB = useMemo<ConfiguracionTelescopio>(
    () => ({
      aperturaMm: config.aperturaMm,
      focalTuboMm: config.focalTuboMm,
      barlow: config.barlow,
      focalOcularMm: ocularB.focalOcularMm,
      fovAparenteGrados: ocularB.fovAparenteGrados,
    }),
    [
      config.aperturaMm,
      config.focalTuboMm,
      config.barlow,
      ocularB.focalOcularMm,
      ocularB.fovAparenteGrados,
    ]
  );

  const metricas = useMemo(() => calcularMetricasOpticas(config), [config]);
  const metricasB = useMemo(() => calcularMetricasOpticas(configB), [configB]);

  const alertasOpticasA = useMemo(() => evaluarAlertasOpticasOcular(metricas), [metricas]);
  const alertasOpticasB = useMemo(() => evaluarAlertasOpticasOcular(metricasB), [metricasB]);

  const sincronizadoConMapa =
    astroSeleccionado !== null && astroSeleccionado.categoria !== 'constelacion';

  const objetivo = useMemo(
    () => resolverObjetivoVisor(astroSeleccionado, cuerpos, objetivoManualId),
    [astroSeleccionado, cuerpos, objetivoManualId]
  );

  const objetivoCatalogoActivo = useMemo<ObjetivoReferenciaTelescopio | null>(() => {
    const idMayus = objetivo.id.toUpperCase();
    const idNgcNorm = normalizarIdNgcIc(objetivo.id);
    return (
      catalogoObjetivos.find((item) => {
        if (item.id.toUpperCase() === idMayus) return true;
        if (idNgcNorm && normalizarIdNgcIc(item.id) === idNgcNorm) return true;
        return false;
      }) ?? null
    );
  }, [catalogoObjetivos, objetivo.id]);

  const origenObjetivoActivo: Exclude<FiltroOrigenCatalogoSimulador, 'todos'> =
    objetivoCatalogoActivo?.origenCatalogo ??
    (astroSeleccionado?.categoria === 'messier' ? 'messier' : 'sistema_solar');

  const zonaHorariaActiva = useMemo(
    () =>
      normalizarZonaHoraria(
        obs.ubicacion.timezone,
        obs.ubicacion.latitud,
        obs.ubicacion.longitud
      ),
    [obs.ubicacion.timezone, obs.ubicacion.latitud, obs.ubicacion.longitud]
  );

  // Iluminación lunar anclada a `lunarData` (fechaMediodiaCivil / claveDiaCivil), aislada del Time-Lapse
  const iluminacionLunarPaso5 = useMemo(() => {
    const valorCrudo =
      obs.lunarData && Number.isFinite(obs.lunarData.illumination)
        ? Math.min(100, Math.max(0, obs.lunarData.illumination))
        : 0;
    return Math.round(valorCrudo / 5) * 5;
  }, [obs.lunarData]);

  const aperturaSimuladaRedondeada = Math.round(config.aperturaMm);

  const contextoObservabilidadSimulador = useMemo(() => {
    const base = construirContextoObservabilidadReal({
      claveDiaCivil: obs.claveDiaCivil,
      ubicacion: {
        latitud: obs.ubicacion.latitud,
        longitud: obs.ubicacion.longitud,
        altitud: obs.ubicacion.altitud,
        nombre: obs.ubicacion.nombre,
        timezone: zonaHorariaActiva,
      },
      escalaBortle: obs.bortleActual,
      iluminacionLunarPorcentaje: iluminacionLunarPaso5,
      perfilHorizonte: obs.perfilHorizonte,
    });
    return {
      ...base,
      aperturaMm: aperturaSimuladaRedondeada,
      nombreEquipoActivo: `Tubo simulado (${aperturaSimuladaRedondeada} mm)`,
    };
  }, [
    obs.claveDiaCivil,
    obs.ubicacion.latitud,
    obs.ubicacion.longitud,
    obs.ubicacion.altitud,
    obs.ubicacion.nombre,
    zonaHorariaActiva,
    obs.bortleActual,
    iluminacionLunarPaso5,
    obs.perfilHorizonte,
    aperturaSimuladaRedondeada,
  ]);

  const resumenObservabilidadMessier = useMemo(() => {
    if (origenObjetivoActivo !== 'messier') return null;
    return evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER,
      contexto: contextoObservabilidadSimulador,
      perfilHorizonte: obs.perfilHorizonte,
    });
  }, [origenObjetivoActivo, contextoObservabilidadSimulador, obs.perfilHorizonte]);

  const resumenObservabilidadNgcIc = useMemo(() => {
    if (origenObjetivoActivo !== 'ngc_ic') return null;
    return evaluarObservabilidadCatalogo({
      catalogo: 'ngc_ic',
      objetos: CATALOGO_NGC_IC_CURADO,
      contexto: contextoObservabilidadSimulador,
      perfilHorizonte: obs.perfilHorizonte,
    });
  }, [origenObjetivoActivo, contextoObservabilidadSimulador, obs.perfilHorizonte]);

  const evaluacionObservabilidadObjetivo = useMemo<EvaluacionObservabilidadObjeto | null>(
    () =>
      obtenerEvaluacionObservabilidadDeObjetivo(
        { id: objetivo.id, origenCatalogo: origenObjetivoActivo },
        resumenObservabilidadMessier?.evaluacionesPorId ?? {},
        resumenObservabilidadNgcIc?.evaluacionesPorId ?? {}
      ),
    [
      objetivo.id,
      origenObjetivoActivo,
      resumenObservabilidadMessier,
      resumenObservabilidadNgcIc,
    ]
  );

  const notaMaletinObservabilidad = useMemo<string | null>(() => {
    const tuboMaletin = obs.resumenTrenOpticoActivo.telescopio;
    if (!tuboMaletin) {
      return `Evaluado con el tubo simulado (${aperturaSimuladaRedondeada} mm) · sin telescopio activo en Mi Maletín.`;
    }
    if (Math.round(tuboMaletin.aperturaMm) !== aperturaSimuladaRedondeada) {
      return `Evaluado con el tubo simulado (${aperturaSimuladaRedondeada} mm); tu maletín activo usa ${tuboMaletin.nombre} (${Math.round(tuboMaletin.aperturaMm)} mm).`;
    }
    return null;
  }, [obs.resumenTrenOpticoActivo.telescopio, aperturaSimuladaRedondeada]);

  const esObjetivoSolar = objetivo.id === 'Sun';
  const esLunaOPlanetaBrillante = IDS_LUNA_O_PLANETA_BRILLANTE.has(objetivo.id);
  const tipoObjetoVisibilidad =
    objetivoCatalogoActivo?.tipoObjetoCatalogo ?? objetivo.forma;

  const visibilidadOcularA = useMemo<ResultadoVisibilidadOcularSimulada>(
    () =>
      evaluarVisibilidadVisualEnOcular({
        aperturaMm: config.aperturaMm,
        pupilaSalidaMm: metricas.pupilaSalidaMm,
        aumento: metricas.aumentos,
        escalaBortle: obs.bortleActual,
        iluminacionLunarPorcentaje: iluminacionLunarPaso5,
        magnitudAparente: objetivo.magnitud,
        ejeMayorArcmin: objetivo.diametroArcmin,
        tipoObjeto: tipoObjetoVisibilidad,
        esSolar: esObjetivoSolar,
        esLunaOPlanetaBrillante,
      }),
    [
      config.aperturaMm,
      metricas.pupilaSalidaMm,
      metricas.aumentos,
      obs.bortleActual,
      iluminacionLunarPaso5,
      objetivo.magnitud,
      objetivo.diametroArcmin,
      tipoObjetoVisibilidad,
      esObjetivoSolar,
      esLunaOPlanetaBrillante,
    ]
  );

  const visibilidadOcularB = useMemo<ResultadoVisibilidadOcularSimulada>(
    () =>
      evaluarVisibilidadVisualEnOcular({
        aperturaMm: configB.aperturaMm,
        pupilaSalidaMm: metricasB.pupilaSalidaMm,
        aumento: metricasB.aumentos,
        escalaBortle: obs.bortleActual,
        iluminacionLunarPorcentaje: iluminacionLunarPaso5,
        magnitudAparente: objetivo.magnitud,
        ejeMayorArcmin: objetivo.diametroArcmin,
        tipoObjeto: tipoObjetoVisibilidad,
        esSolar: esObjetivoSolar,
        esLunaOPlanetaBrillante,
      }),
    [
      configB.aperturaMm,
      metricasB.pupilaSalidaMm,
      metricasB.aumentos,
      obs.bortleActual,
      iluminacionLunarPaso5,
      objetivo.magnitud,
      objetivo.diametroArcmin,
      tipoObjetoVisibilidad,
      esObjetivoSolar,
      esLunaOPlanetaBrillante,
    ]
  );

  const escalaVisor = useMemo(
    () =>
      calcularEscalaObjetoVisor(
        objetivo.diametroArcmin,
        metricas.campoRealArcmin,
        RADIO_CAMPO_SVG
      ),
    [objetivo.diametroArcmin, metricas.campoRealArcmin]
  );

  const escalaVisorB = useMemo(
    () =>
      calcularEscalaObjetoVisor(
        objetivo.diametroArcmin,
        metricasB.campoRealArcmin,
        RADIO_CAMPO_SVG
      ),
    [objetivo.diametroArcmin, metricasB.campoRealArcmin]
  );

  const comparativaA = useMemo(
    () =>
      calcularComparativaOcular(
        config,
        objetivo.diametroArcmin,
        `Ocular A (${config.focalOcularMm} mm · ${config.fovAparenteGrados}°)`
      ),
    [config, objetivo.diametroArcmin]
  );

  const comparativaB = useMemo(
    () =>
      calcularComparativaOcular(
        configB,
        objetivo.diametroArcmin,
        `Ocular B (${configB.focalOcularMm} mm · ${configB.fovAparenteGrados}°)`
      ),
    [configB, objetivo.diametroArcmin]
  );

  const urlFotoObjetivo = useMemo(
    () => obtenerUrlFotografiaAstro(objetivo.id),
    [objetivo.id]
  );
  const mostrarFotoObjetivo =
    Boolean(urlFotoObjetivo) && urlFotoConError !== urlFotoObjetivo;

  const paletaVisor = useMemo(() => obtenerPaletaVisor(tema), [tema]);
  const claseFoco = useMemo(() => obtenerClaseFocoControl(tema), [tema]);

  const presetActivoId = useMemo(() => {
    const encontrado = PRESETS_TELESCOPIOS.find(
      (p) =>
        p.configuracion.aperturaMm === config.aperturaMm &&
        p.configuracion.focalTuboMm === config.focalTuboMm
    );
    return encontrado?.id ?? 'personalizado';
  }, [config.aperturaMm, config.focalTuboMm]);

  const aplicarConfig = (nueva: ConfiguracionTelescopio) => {
    setConfig(nueva);
    setCamposTexto(configACamposTexto(nueva));
  };

  const manejarSeleccionPreset = (idPreset: string) => {
    const preset = PRESETS_TELESCOPIOS.find((p) => p.id === idPreset);
    if (!preset) return;
    aplicarConfig({ ...preset.configuracion });
  };

  const manejarSeleccionOcular = (focalOcularMm: number, fovAparenteGrados: number) => {
    aplicarConfig({
      ...config,
      focalOcularMm,
      fovAparenteGrados,
    });
  };

  const manejarSeleccionOcularB = (focalOcularMm: number, fovAparenteGrados: number) => {
    setOcularB({ focalOcularMm, fovAparenteGrados });
  };

  const manejarSeleccionBarlow = (barlow: MultiplicadorBarlow) => {
    setConfig((prev) => ({ ...prev, barlow }));
  };

  const totalPiezasMaletin =
    obs.maletinOptico.telescopios.length +
    obs.maletinOptico.oculares.length +
    obs.maletinOptico.barlows.length +
    obs.maletinOptico.camaras.length;

  const aplicarTrenDesdeMaletin = (
    override?: {
      telescopioId?: string | null;
      ocularAId?: string | null;
      ocularBId?: string | null;
      barlowId?: string | null;
    }
  ) => {
    const tuboId =
      override && 'telescopioId' in override
        ? override.telescopioId
        : obs.maletinOptico.telescopioActivoId;
    const ocAId =
      override && 'ocularAId' in override
        ? override.ocularAId
        : obs.maletinOptico.ocularAId;
    const ocBId =
      override && 'ocularBId' in override
        ? override.ocularBId
        : obs.maletinOptico.ocularBId;
    const barId =
      override && 'barlowId' in override
        ? override.barlowId
        : obs.maletinOptico.barlowActivoId;

    const tubo = obs.maletinOptico.telescopios.find((t) => t.id === tuboId) ?? null;
    const ocA = obs.maletinOptico.oculares.find((o) => o.id === ocAId) ?? null;
    const ocB = obs.maletinOptico.oculares.find((o) => o.id === ocBId) ?? null;
    const barlow = obs.maletinOptico.barlows.find((b) => b.id === barId) ?? null;

    const barlowSimulador: MultiplicadorBarlow =
      barlow && (barlow.factor === 2 || barlow.factor === 3) ? barlow.factor : 1;
    const factorExtraBarlow =
      barlow && barlow.factor !== 2 && barlow.factor !== 3 ? barlow.factor : 1;

    aplicarConfig({
      aperturaMm: tubo ? tubo.aperturaMm : config.aperturaMm,
      focalTuboMm: tubo
        ? Number((tubo.focalMm * factorExtraBarlow).toFixed(1))
        : config.focalTuboMm,
      focalOcularMm: ocA ? ocA.focalMm : config.focalOcularMm,
      fovAparenteGrados: ocA ? ocA.campoAparenteGrados : config.fovAparenteGrados,
      barlow: barlow ? barlowSimulador : 1,
    });

    if (ocB) {
      setOcularB({
        focalOcularMm: ocB.focalMm,
        fovAparenteGrados: ocB.campoAparenteGrados,
      });
    }
  };

  const manejarCambioCampoNumerico = (campo: CampoNumericoOptica, valorTexto: string) => {
    setCamposTexto((prev) => ({ ...prev, [campo]: valorTexto }));
    const limpio = valorTexto.trim().replace(',', '.');
    if (limpio === '') return;
    const numero = Number(limpio);
    const rango = RANGOS_TELESCOPIO[campo];
    if (!Number.isFinite(numero) || numero < rango.min || numero > rango.max) {
      return;
    }
    setConfig((prev) => ({ ...prev, [campo]: numero }));
  };

  const manejarBlurCampoNumerico = (campo: CampoNumericoOptica) => {
    setCamposTexto((prev) => ({ ...prev, [campo]: String(config[campo]) }));
  };

  const configParaCuaderno = modoComparador && ocularCuaderno === 'B' ? configB : config;

  const manejarAnotarEnCuaderno = () => {
    const equipoOptico = formatearResumenEquipoOptico(configParaCuaderno);
    const astroIdCuaderno =
      origenObjetivoActivo === 'ngc_ic'
        ? normalizarIdNgcIc(objetivo.id) ?? objetivo.id
        : objetivo.id;
    obs.abrirCuadernoConContexto({
      astroId: astroIdCuaderno,
      nombreAstro: objetivo.nombre,
      equipoOptico,
    });
  };

  const alternarSimularCieloReal = () => {
    setEstadoCieloOcular((prev) => ({
      ...prev,
      simularCieloReal: !prev.simularCieloReal,
    }));
  };

  const restablecerFiltrosObjetivos = () => {
    setEstadoCieloOcular((prev) => ({
      ...prev,
      filtroOrigen: 'todos',
    }));
    setCategoriaObjetivo('todos');
    setConsultaObjetivo('');
  };

  const claseEsquemaInput = tema === 'claro' ? '[color-scheme:light]' : '[color-scheme:dark]';

  const descripcionVisor = `${objetivo.nombre} (${formatearDiametroAngular(
    objetivo.diametroArcmin
  )}) visto a ${metricas.aumentos.toFixed(0)} aumentos con un campo visual real de ${formatearCampoAngular(
    metricas.campoRealGrados,
    metricas.campoRealArcmin
  )}${
    escalaVisor.desbordaCampo
      ? '. El objeto supera el campo visual actual y aparece recortado.'
      : ''
  }`;

  const descripcionVisorB = `Ocular B: ${objetivo.nombre} (${formatearDiametroAngular(
    objetivo.diametroArcmin
  )}) visto a ${metricasB.aumentos.toFixed(0)} aumentos con un campo visual real de ${formatearCampoAngular(
    metricasB.campoRealGrados,
    metricasB.campoRealArcmin
  )}${
    escalaVisorB.desbordaCampo
      ? '. El objeto supera el campo visual actual y aparece recortado.'
      : ''
  }`;

  const alertaVisibilidadMagnitud =
    objetivo.magnitud !== null && objetivo.magnitud > metricas.magnitudLimiteEquipo;

  const aTieneMayorAumento = comparativaA.aumento > comparativaB.aumento + 0.05;
  const bTieneMayorAumento = comparativaB.aumento > comparativaA.aumento + 0.05;
  const aTieneMayorCampo = comparativaA.campoRealArcmin > comparativaB.campoRealArcmin + 0.05;
  const bTieneMayorCampo = comparativaB.campoRealArcmin > comparativaA.campoRealArcmin + 0.05;

  return (
    <section
      id={idSeccion}
      aria-labelledby={tituloId}
      className={`p-4 rounded-2xl border space-y-4 min-w-0 ${claseTarjeta}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            id={tituloId}
            className="font-semibold text-sm uppercase tracking-wider opacity-80 flex items-center gap-2"
          >
            <Telescope className="w-4 h-4 shrink-0" aria-hidden="true" />
            Simulador de Telescopio y FOV Real
          </h2>
          <p className="text-xs opacity-70 mt-0.5">
            Proporción angular real en ocular según tu tubo, ocular y lente Barlow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Modo de visualización del simulador"
            className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
              tema === 'rojo'
                ? 'border-[#991b1b] bg-[#000000]'
                : tema === 'claro'
                  ? 'border-slate-300 bg-slate-100/80'
                  : 'border-slate-700/80 bg-slate-950/60'
            }`}
          >
            <button
              type="button"
              aria-pressed={!modoComparador}
              onClick={() => setModoComparador(false)}
              className={`min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                tema,
                !modoComparador
              )} ${claseFoco}`}
            >
              <Square className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Vista simple</span>
            </button>
            <button
              type="button"
              aria-pressed={modoComparador}
              onClick={() => setModoComparador(true)}
              className={`min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                tema,
                modoComparador
              )} ${claseFoco}`}
            >
              <Columns2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Comparar oculares</span>
            </button>
          </div>

          <button
            type="button"
            aria-expanded={maletinDesplegado}
            onClick={() => setMaletinDesplegado((prev) => !prev)}
            className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
              tema,
              maletinDesplegado
            )} ${claseFoco}`}
          >
            <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Mi Maletín</span>
            {totalPiezasMaletin > 0 && (
              <span className="dato-tabular font-mono text-[10px] opacity-85">
                ({totalPiezasMaletin})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={manejarAnotarEnCuaderno}
            aria-label={
              modoComparador
                ? `Anotar ${objetivo.nombre} en el Cuaderno de Campo con el Ocular ${ocularCuaderno}`
                : `Anotar ${objetivo.nombre} en el Cuaderno de Campo con el equipo óptico activo`
            }
            className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
              tema,
              true
            )} ${claseFoco}`}
          >
            <BookText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Anotar en Cuaderno</span>
          </button>

          <button
            type="button"
            onClick={() => {
              aplicarConfig({ ...CONFIGURACION_TELESCOPIO_POR_DEFECTO });
              setOcularB({ focalOcularMm: 10, fovAparenteGrados: 52 });
              setOcularCuaderno('A');
            }}
            className={`min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
              tema,
              false
            )} ${claseFoco}`}
            title="Restablecer equipo por defecto (Newton 130/650 · 25 mm)"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Por defecto</span>
          </button>
        </div>
      </div>

      {/* Selector compacto de equipo propio del Maletín Óptico (si el usuario ha guardado piezas) */}
      {totalPiezasMaletin > 0 && (
        <div
          className={`p-3 rounded-xl border space-y-2.5 min-w-0 ${obtenerClaseTablaComparativa(
            tema
          )}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider opacity-80 inline-flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Equipo desde Mi Maletín</span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {obs.maletinOptico.oculares.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    const nuevoA = obs.maletinOptico.ocularBId;
                    const nuevoB = obs.maletinOptico.ocularAId;
                    obs.intercambiarOcularesActivosMaletin();
                    aplicarTrenDesdeMaletin({ ocularAId: nuevoA, ocularBId: nuevoB });
                  }}
                  className={`min-h-11 inline-flex items-center gap-1 px-2.5 rounded-lg border text-xs cursor-pointer ${obtenerClasePildora(
                    tema,
                    false
                  )} ${claseFoco}`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>A ↔ B</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => aplicarTrenDesdeMaletin()}
                className={`min-h-11 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${obtenerClasePildora(
                  tema,
                  true
                )} ${claseFoco}`}
              >
                Aplicar tren activo
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
            {obs.maletinOptico.telescopios.length > 0 && (
              <label htmlFor={selectMaletinTuboId} className="space-y-1 min-w-0">
                <span className="block text-[10px] opacity-75">Telescopio</span>
                <select
                  id={selectMaletinTuboId}
                  value={obs.maletinOptico.telescopioActivoId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    obs.seleccionarEquipoActivoMaletin('telescopio', id);
                    aplicarTrenDesdeMaletin({ telescopioId: id });
                  }}
                  className={`w-full min-h-11 px-2.5 rounded-lg border border-current/25 bg-transparent text-xs ${claseEsquemaInput} ${claseFoco}`}
                >
                  {obs.maletinOptico.telescopios.map((t) => (
                    <option key={t.id} value={t.id} className={obtenerClaseOptionSelect(tema)}>
                      {t.nombre} ({t.aperturaMm}/{t.focalMm})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {obs.maletinOptico.oculares.length > 0 && (
              <label htmlFor={selectMaletinOcularAId} className="space-y-1 min-w-0">
                <span className="block text-[10px] opacity-75">Ocular A</span>
                <select
                  id={selectMaletinOcularAId}
                  value={obs.maletinOptico.ocularAId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    obs.seleccionarEquipoActivoMaletin('ocularA', id);
                    aplicarTrenDesdeMaletin({ ocularAId: id });
                  }}
                  className={`w-full min-h-11 px-2.5 rounded-lg border border-current/25 bg-transparent text-xs ${claseEsquemaInput} ${claseFoco}`}
                >
                  {obs.maletinOptico.oculares.map((o) => (
                    <option key={o.id} value={o.id} className={obtenerClaseOptionSelect(tema)}>
                      {o.nombre} ({o.focalMm} mm)
                    </option>
                  ))}
                </select>
              </label>
            )}

            {obs.maletinOptico.oculares.length > 0 && (
              <label htmlFor={selectMaletinOcularBId} className="space-y-1 min-w-0">
                <span className="block text-[10px] opacity-75">Ocular B</span>
                <select
                  id={selectMaletinOcularBId}
                  value={obs.maletinOptico.ocularBId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    obs.seleccionarEquipoActivoMaletin('ocularB', id);
                    aplicarTrenDesdeMaletin({ ocularBId: id });
                  }}
                  className={`w-full min-h-11 px-2.5 rounded-lg border border-current/25 bg-transparent text-xs ${claseEsquemaInput} ${claseFoco}`}
                >
                  <option value="" className={obtenerClaseOptionSelect(tema)}>
                    Sin Ocular B
                  </option>
                  {obs.maletinOptico.oculares.map((o) => (
                    <option key={o.id} value={o.id} className={obtenerClaseOptionSelect(tema)}>
                      {o.nombre} ({o.focalMm} mm)
                    </option>
                  ))}
                </select>
              </label>
            )}

            {obs.maletinOptico.barlows.length > 0 && (
              <label htmlFor={selectMaletinBarlowId} className="space-y-1 min-w-0">
                <span className="block text-[10px] opacity-75">Lente Barlow</span>
                <select
                  id={selectMaletinBarlowId}
                  value={obs.maletinOptico.barlowActivoId ?? ''}
                  onChange={(e) => {
                    const id = e.target.value || null;
                    obs.seleccionarEquipoActivoMaletin('barlow', id);
                    aplicarTrenDesdeMaletin({ barlowId: id });
                  }}
                  className={`w-full min-h-11 px-2.5 rounded-lg border border-current/25 bg-transparent text-xs ${claseEsquemaInput} ${claseFoco}`}
                >
                  <option value="" className={obtenerClaseOptionSelect(tema)}>
                    Sin Barlow (1×)
                  </option>
                  {obs.maletinOptico.barlows.map((b) => (
                    <option key={b.id} value={b.id} className={obtenerClaseOptionSelect(tema)}>
                      {b.nombre} ({b.factor}×)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      )}

      {/* Panel desplegable de gestión del Maletín Óptico SSOT */}
      {maletinDesplegado && (
        <MaletinOpticoPanel
          tema={tema}
          onCerrar={() => setMaletinDesplegado(false)}
        />
      )}

      {/* Modo Comparador A/B lado a lado */}
      {modoComparador && (
        <div className="space-y-4 min-w-0" data-comparador-oculares="activo">
          {/* Encabezado compartido: objetivo + controles ópticos + selector de ocular para Cuaderno */}
          <div
            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${obtenerClaseTablaComparativa(
              tema
            )}`}
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold truncate">
                {objetivo.nombre}{' '}
                <span className="font-mono dato-tabular opacity-75">
                  ({formatearDiametroAngular(objetivo.diametroArcmin)})
                </span>
              </p>
              <p className="text-[11px] opacity-75">
                Tubo compartido: {config.aperturaMm}/{config.focalTuboMm} mm · Barlow {config.barlow}×
                {sincronizadoConMapa ? ' · Sincronizado con el mapa' : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] opacity-75">Para Cuaderno:</span>
              <div
                role="group"
                aria-label="Seleccionar ocular para anotar en el Cuaderno de Campo"
                className="inline-flex items-center gap-1"
              >
                <button
                  type="button"
                  aria-pressed={ocularCuaderno === 'A'}
                  onClick={() => setOcularCuaderno('A')}
                  className={`min-h-11 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                    tema,
                    ocularCuaderno === 'A'
                  )} ${claseFoco}`}
                >
                  Ocular A
                </button>
                <button
                  type="button"
                  aria-pressed={ocularCuaderno === 'B'}
                  onClick={() => setOcularCuaderno('B')}
                  className={`min-h-11 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                    tema,
                    ocularCuaderno === 'B'
                  )} ${claseFoco}`}
                >
                  Ocular B
                </button>
              </div>
            </div>
          </div>

          {/* Visores A y B lado a lado en escritorio (>= 768px) y apilados en móvil */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start min-w-0">
            {/* Tarjeta Ocular A */}
            <div
              data-visor-comparador="A"
              className={`p-3.5 rounded-2xl border space-y-3 min-w-0 ${obtenerClasePanelComparador(
                tema,
                ocularCuaderno === 'A'
              )}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider">Ocular A</h3>
                  <p className="text-[11px] font-mono dato-tabular opacity-80">
                    {config.focalOcularMm} mm · {config.fovAparenteGrados}° ·{' '}
                    {metricas.aumentos.toFixed(0)}×
                  </p>
                </div>
                <div
                  className="flex flex-wrap gap-1"
                  role="group"
                  aria-label="Selector rápido de Ocular A"
                >
                  {OCULARES_COMUNES.map((ocular) => {
                    const activo = config.focalOcularMm === ocular.focalOcularMm;
                    return (
                      <button
                        key={`A-${ocular.focalOcularMm}`}
                        type="button"
                        aria-pressed={activo}
                        aria-label={`Ocular A ${ocular.etiqueta}`}
                        title={ocular.descripcion}
                        onClick={() =>
                          manejarSeleccionOcular(ocular.focalOcularMm, ocular.fovAparenteGrados)
                        }
                        className={`min-h-11 px-2.5 py-1 rounded-lg border text-xs font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                          tema,
                          activo
                        )} ${claseFoco}`}
                      >
                        {ocular.etiqueta}
                      </button>
                    );
                  })}
                </div>
              </div>

              <VisorOcularSvg
                tema={tema}
                objetivo={objetivo}
                metricas={metricas}
                escalaVisor={escalaVisor}
                opticaOcular={opticaOcular}
                paletaVisor={paletaVisor}
                mostrarFotoObjetivo={mostrarFotoObjetivo}
                urlFotoObjetivo={urlFotoObjetivo}
                onErrorFoto={(url) => setUrlFotoConError(url)}
                descripcionVisor={`Ocular A: ${descripcionVisor}`}
                claseAncho="max-w-56"
                simularCieloReal={estadoCieloOcular.simularCieloReal}
                visibilidadOcular={visibilidadOcularA}
              />

              {escalaVisor.desbordaCampo && (
                <p
                  role="status"
                  className={`text-[11px] px-2.5 py-1.5 rounded-lg border leading-snug ${obtenerClaseAvisoDesborde(
                    tema
                  )}`}
                >
                  Desborda el campo real ({metricas.campoRealArcmin.toFixed(1)}&apos;).
                </p>
              )}

              {alertasOpticasA.length > 0 && (
                <div className="space-y-1.5">
                  {alertasOpticasA.map((alerta) => (
                    <p
                      key={`alerta-A-${alerta.codigo}`}
                      role="status"
                      className={`flex items-start gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border leading-snug ${obtenerClaseAlertaLimite(
                        tema
                      )}`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{alerta.mensaje}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>

            {/* Tarjeta Ocular B */}
            <div
              data-visor-comparador="B"
              className={`p-3.5 rounded-2xl border space-y-3 min-w-0 ${obtenerClasePanelComparador(
                tema,
                ocularCuaderno === 'B'
              )}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider">Ocular B</h3>
                  <p className="text-[11px] font-mono dato-tabular opacity-80">
                    {configB.focalOcularMm} mm · {configB.fovAparenteGrados}° ·{' '}
                    {metricasB.aumentos.toFixed(0)}×
                  </p>
                </div>
                <div
                  className="flex flex-wrap gap-1"
                  role="group"
                  aria-label="Selector rápido de Ocular B"
                >
                  {OCULARES_COMUNES.map((ocular) => {
                    const activo = ocularB.focalOcularMm === ocular.focalOcularMm;
                    return (
                      <button
                        key={`B-${ocular.focalOcularMm}`}
                        type="button"
                        aria-pressed={activo}
                        aria-label={`Ocular B ${ocular.etiqueta}`}
                        title={ocular.descripcion}
                        onClick={() =>
                          manejarSeleccionOcularB(ocular.focalOcularMm, ocular.fovAparenteGrados)
                        }
                        className={`min-h-11 px-2.5 py-1 rounded-lg border text-xs font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                          tema,
                          activo
                        )} ${claseFoco}`}
                      >
                        {ocular.etiqueta}
                      </button>
                    );
                  })}
                </div>
              </div>

              <VisorOcularSvg
                tema={tema}
                objetivo={objetivo}
                metricas={metricasB}
                escalaVisor={escalaVisorB}
                opticaOcular={opticaOcular}
                paletaVisor={paletaVisor}
                mostrarFotoObjetivo={mostrarFotoObjetivo}
                urlFotoObjetivo={urlFotoObjetivo}
                onErrorFoto={(url) => setUrlFotoConError(url)}
                descripcionVisor={descripcionVisorB}
                claseAncho="max-w-56"
                idFiltroRojo={`${ID_FILTRO_ROJO_ASTRONOMICO}-b`}
                simularCieloReal={estadoCieloOcular.simularCieloReal}
                visibilidadOcular={visibilidadOcularB}
              />

              {escalaVisorB.desbordaCampo && (
                <p
                  role="status"
                  className={`text-[11px] px-2.5 py-1.5 rounded-lg border leading-snug ${obtenerClaseAvisoDesborde(
                    tema
                  )}`}
                >
                  Desborda el campo real ({metricasB.campoRealArcmin.toFixed(1)}&apos;).
                </p>
              )}

              {alertasOpticasB.length > 0 && (
                <div className="space-y-1.5">
                  {alertasOpticasB.map((alerta) => (
                    <p
                      key={`alerta-B-${alerta.codigo}`}
                      role="status"
                      className={`flex items-start gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border leading-snug ${obtenerClaseAlertaLimite(
                        tema
                      )}`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{alerta.mensaje}</span>
                    </p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Controles ópticos compartidos (retícula, seeing y velo de cielo real) */}
          <div className="space-y-1.5 text-center">
            <div
              className="flex flex-wrap items-center justify-center gap-2"
              role="group"
              aria-label="Controles ópticos compartidos de ambos visores"
            >
              <button
                type="button"
                aria-pressed={estadoCieloOcular.simularCieloReal}
                onClick={alternarSimularCieloReal}
                className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                  tema,
                  estadoCieloOcular.simularCieloReal
                )} ${claseFoco}`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Simular cielo real</span>
              </button>
              <button
                type="button"
                aria-pressed={opticaOcular.mostrarReticula}
                onClick={() =>
                  setOpticaOcular((prev) => ({
                    ...prev,
                    mostrarReticula: !prev.mostrarReticula,
                  }))
                }
                className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                  tema,
                  opticaOcular.mostrarReticula
                )} ${claseFoco}`}
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Retícula de centrado</span>
              </button>
              <button
                type="button"
                aria-pressed={opticaOcular.simularTurbulencia}
                onClick={() =>
                  setOpticaOcular((prev) => ({
                    ...prev,
                    simularTurbulencia: !prev.simularTurbulencia,
                  }))
                }
                className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                  tema,
                  opticaOcular.simularTurbulencia
                )} ${claseFoco}`}
              >
                <Waves className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Simular seeing</span>
              </button>
            </div>
            {visibilidadOcularA.esEstimacionOrientativa && (
              <p className="text-[11px] opacity-75 dato-tabular">
                Estimación orientativa · Bortle {obs.bortleActual} · Luna {iluminacionLunarPaso5} %
              </p>
            )}
          </div>

          {/* Tabla comparativa compacta con tipografía .dato-tabular */}
          <div
            className={`rounded-xl border overflow-x-auto ${obtenerClaseTablaComparativa(tema)}`}
          >
            <table
              className="w-full text-xs border-collapse"
              aria-label="Comparativa óptica entre Ocular A y Ocular B"
            >
              <thead>
                <tr className={`border-b ${obtenerClaseDivisorTabla(tema)}`}>
                  <th
                    scope="col"
                    className="text-left px-3 py-2 text-[10px] uppercase tracking-wider opacity-75 font-semibold"
                  >
                    Métrica óptica
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2 text-[10px] uppercase tracking-wider font-semibold"
                  >
                    Ocular A ({config.focalOcularMm} mm)
                  </th>
                  <th
                    scope="col"
                    className="text-right px-3 py-2 text-[10px] uppercase tracking-wider font-semibold"
                  >
                    Ocular B ({configB.focalOcularMm} mm)
                  </th>
                </tr>
              </thead>
              <tbody className="font-mono dato-tabular">
                <tr className={`border-b ${obtenerClaseDivisorTabla(tema)}`}>
                  <th scope="row" className="text-left px-3 py-2 font-sans font-medium opacity-85">
                    Aumento
                  </th>
                  <td
                    className={`text-right px-3 py-2 ${
                      aTieneMayorAumento ? obtenerClaseCeldaDestacada(tema) : ''
                    }`}
                  >
                    {comparativaA.aumento.toFixed(0)}×
                    {aTieneMayorAumento && (
                      <span className="ml-1 text-[10px] font-sans opacity-80">· Mayor</span>
                    )}
                  </td>
                  <td
                    className={`text-right px-3 py-2 ${
                      bTieneMayorAumento ? obtenerClaseCeldaDestacada(tema) : ''
                    }`}
                  >
                    {comparativaB.aumento.toFixed(0)}×
                    {bTieneMayorAumento && (
                      <span className="ml-1 text-[10px] font-sans opacity-80">· Mayor</span>
                    )}
                  </td>
                </tr>

                <tr className={`border-b ${obtenerClaseDivisorTabla(tema)}`}>
                  <th scope="row" className="text-left px-3 py-2 font-sans font-medium opacity-85">
                    Campo real
                  </th>
                  <td
                    className={`text-right px-3 py-2 ${
                      aTieneMayorCampo ? obtenerClaseCeldaDestacada(tema) : ''
                    }`}
                  >
                    {comparativaA.campoRealGrados.toFixed(2)}° ({comparativaA.campoRealArcmin.toFixed(1)}
                    &apos;)
                    {aTieneMayorCampo && (
                      <span className="ml-1 text-[10px] font-sans opacity-80">· Mayor</span>
                    )}
                  </td>
                  <td
                    className={`text-right px-3 py-2 ${
                      bTieneMayorCampo ? obtenerClaseCeldaDestacada(tema) : ''
                    }`}
                  >
                    {comparativaB.campoRealGrados.toFixed(2)}° ({comparativaB.campoRealArcmin.toFixed(1)}
                    &apos;)
                    {bTieneMayorCampo && (
                      <span className="ml-1 text-[10px] font-sans opacity-80">· Mayor</span>
                    )}
                  </td>
                </tr>

                <tr className={`border-b ${obtenerClaseDivisorTabla(tema)}`}>
                  <th scope="row" className="text-left px-3 py-2 font-sans font-medium opacity-85">
                    Pupila de salida
                  </th>
                  <td className="text-right px-3 py-2">
                    {comparativaA.pupilaSalidaMm.toFixed(1)} mm
                  </td>
                  <td className="text-right px-3 py-2">
                    {comparativaB.pupilaSalidaMm.toFixed(1)} mm
                  </td>
                </tr>

                <tr className={`border-b ${obtenerClaseDivisorTabla(tema)}`}>
                  <th scope="row" className="text-left px-3 py-2 font-sans font-medium opacity-85">
                    Encuadre del astro
                  </th>
                  <td className="text-right px-3 py-2">
                    {formatearCoberturaAstroPct(comparativaA.coberturaAstroPct)}
                  </td>
                  <td className="text-right px-3 py-2">
                    {formatearCoberturaAstroPct(comparativaB.coberturaAstroPct)}
                  </td>
                </tr>

                <tr>
                  <th scope="row" className="text-left px-3 py-2 font-sans font-medium opacity-85">
                    Visibilidad estimada
                  </th>
                  <td className="text-right px-3 py-2">
                    <span className="font-sans font-medium">
                      {visibilidadOcularA.etiquetaResumen}
                    </span>
                    {visibilidadOcularA.margenMagnitud !== null && (
                      <span className="block text-[10px] opacity-80">
                        ({formatearMargenMagnitudOcular(visibilidadOcularA.margenMagnitud)})
                      </span>
                    )}
                  </td>
                  <td className="text-right px-3 py-2">
                    <span className="font-sans font-medium">
                      {visibilidadOcularB.etiquetaResumen}
                    </span>
                    {visibilidadOcularB.margenMagnitud !== null && (
                      <span className="block text-[10px] opacity-80">
                        ({formatearMargenMagnitudOcular(visibilidadOcularB.margenMagnitud)})
                      </span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {(visibilidadOcularA.avisos.length > 0 || visibilidadOcularB.avisos.length > 0) && (
            <div
              className={`rounded-xl border p-2.5 space-y-2 text-[11px] min-w-0 ${obtenerClaseTablaComparativa(
                tema
              )}`}
              data-avisos-visibilidad-comparador="true"
            >
              <p className="font-semibold uppercase tracking-wider text-[10px] opacity-80">
                Avisos de visibilidad ocular (Estimación orientativa)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                <div className="space-y-1 min-w-0">
                  <p className="font-mono font-semibold text-[10px] opacity-80">Ocular A</p>
                  {visibilidadOcularA.avisos.length === 0 ? (
                    <p className="opacity-70">Sin avisos específicos.</p>
                  ) : (
                    <ul className="space-y-1">
                      {visibilidadOcularA.avisos.map((aviso, idx) => (
                        <li
                          key={`vis-A-${idx}`}
                          className={`px-2 py-1 rounded-lg border leading-snug break-words ${obtenerClaseAlertaLimite(
                            tema
                          )}`}
                        >
                          {aviso}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="space-y-1 min-w-0">
                  <p className="font-mono font-semibold text-[10px] opacity-80">Ocular B</p>
                  {visibilidadOcularB.avisos.length === 0 ? (
                    <p className="opacity-70">Sin avisos específicos.</p>
                  ) : (
                    <ul className="space-y-1">
                      {visibilidadOcularB.avisos.map((aviso, idx) => (
                        <li
                          key={`vis-B-${idx}`}
                          className={`px-2 py-1 rounded-lg border leading-snug break-words ${obtenerClaseAlertaLimite(
                            tema
                          )}`}
                        >
                          {aviso}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Contenido principal: Visor ocular (en vista simple) + Controles ópticos */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Columna Visor Ocular SVG (solo en vista simple) */}
        {!modoComparador && (
          <div className="md:col-span-5 flex flex-col items-center space-y-2.5">
            <VisorOcularSvg
              tema={tema}
              objetivo={objetivo}
              metricas={metricas}
              escalaVisor={escalaVisor}
              opticaOcular={opticaOcular}
              paletaVisor={paletaVisor}
              mostrarFotoObjetivo={mostrarFotoObjetivo}
              urlFotoObjetivo={urlFotoObjetivo}
              onErrorFoto={(url) => setUrlFotoConError(url)}
              descripcionVisor={descripcionVisor}
              simularCieloReal={estadoCieloOcular.simularCieloReal}
              visibilidadOcular={visibilidadOcularA}
            />

            {/* Controles ópticos del ocular: Simular cielo real, retícula y seeing */}
            <div
              className="w-full flex flex-wrap items-center justify-center gap-1.5"
              role="group"
              aria-label="Controles ópticos del ocular"
            >
              <button
                type="button"
                aria-pressed={estadoCieloOcular.simularCieloReal}
                onClick={alternarSimularCieloReal}
                className={`min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                  tema,
                  estadoCieloOcular.simularCieloReal
                )} ${claseFoco}`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Simular cielo real</span>
              </button>
              <button
                type="button"
                aria-pressed={opticaOcular.mostrarReticula}
                onClick={() =>
                  setOpticaOcular((prev) => ({
                    ...prev,
                    mostrarReticula: !prev.mostrarReticula,
                  }))
                }
                className={`min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                  tema,
                  opticaOcular.mostrarReticula
                )} ${claseFoco}`}
              >
                <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Retícula de centrado</span>
              </button>
              <button
                type="button"
                aria-pressed={opticaOcular.simularTurbulencia}
                onClick={() =>
                  setOpticaOcular((prev) => ({
                    ...prev,
                    simularTurbulencia: !prev.simularTurbulencia,
                  }))
                }
                className={`min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                  tema,
                  opticaOcular.simularTurbulencia
                )} ${claseFoco}`}
              >
                <Waves className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Simular seeing</span>
              </button>
            </div>

            {/* Resumen orientativo de visibilidad visual en el ocular */}
            <div
              className={`w-full rounded-xl border p-2.5 space-y-1.5 text-left min-w-0 ${obtenerClaseTablaComparativa(
                tema
              )}`}
              data-visibilidad-ocular-resumen="true"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className={`dato-tabular inline-flex items-center font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseNivelVisibilidad(
                    visibilidadOcularA.nivel,
                    tema
                  )}`}
                >
                  {visibilidadOcularA.etiquetaResumen}
                  {visibilidadOcularA.margenMagnitud !== null
                    ? ` · ${formatearMargenMagnitudOcular(visibilidadOcularA.margenMagnitud)}`
                    : ''}
                </span>
                {visibilidadOcularA.esEstimacionOrientativa && (
                  <span className="text-[10px] opacity-75">Estimación orientativa</span>
                )}
              </div>
              <p className="text-[10px] font-mono dato-tabular opacity-75">
                Bortle {obs.bortleActual} · Luna {iluminacionLunarPaso5} % · Lím. ~
                {visibilidadOcularA.magnitudLimiteEfectiva.toFixed(1).replace('.', ',')} mag
              </p>
              {visibilidadOcularA.avisos.length > 0 && (
                <ul className="space-y-1 pt-0.5">
                  {visibilidadOcularA.avisos.map((aviso, idx) => (
                    <li
                      key={`vis-simple-${idx}`}
                      className={`text-[11px] px-2 py-1 rounded-lg border leading-snug break-words ${obtenerClaseAlertaLimite(
                        tema
                      )}`}
                    >
                      {aviso}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="w-full text-center space-y-1">
              <p className="text-xs font-semibold truncate">{objetivo.nombre}</p>
              <p className="text-[11px] opacity-75">
                {objetivo.subtitulo}
                {objetivo.magnitud !== null ? ` · Mag ${objetivo.magnitud.toFixed(1)}` : ''}
              </p>
              {sincronizadoConMapa && (
                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border border-current/25 opacity-80">
                  <Eye className="w-3 h-3" aria-hidden="true" />
                  Sincronizado con el mapa
                </span>
              )}
            </div>

            {escalaVisor.desbordaCampo && (
              <p
                role="status"
                className={`w-full text-[11px] px-2.5 py-2 rounded-lg border leading-snug ${obtenerClaseAvisoDesborde(
                  tema
                )}`}
              >
                El objeto ({formatearDiametroAngular(objetivo.diametroArcmin)}) desborda el campo
                visual actual ({metricas.campoRealArcmin.toFixed(1)}&apos;). Prueba un ocular de mayor
                focal o reduce el Barlow.
              </p>
            )}

            {escalaVisor.esPuntual && !escalaVisor.desbordaCampo && (
              <p className="w-full text-[11px] opacity-70 text-center leading-snug">
                Disco angular muy pequeño a {metricas.aumentos.toFixed(0)}×; se muestra con tamaño
                mínimo visible.
              </p>
            )}
          </div>
        )}

        {/* Columna Controles y Parámetros Ópticos */}
        <div className={`${modoComparador ? 'md:col-span-12' : 'md:col-span-7'} space-y-3.5`}>
          {/* Bloque de Observabilidad Real del objetivo seleccionado */}
          <div
            data-observabilidad-simulador="true"
            className={`rounded-xl border p-3 space-y-1.5 text-xs min-w-0 ${obtenerClaseTablaComparativa(
              tema
            )}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              {evaluacionObservabilidadObjetivo ? (
                <InsigniaObservabilidadObjeto
                  evaluacion={evaluacionObservabilidadObjetivo}
                  tema={tema}
                />
              ) : (
                <span className="font-mono text-[11px] font-semibold opacity-85">
                  Sistema Solar · Observación directa
                </span>
              )}
              <span className="dato-tabular font-mono text-[10px] opacity-75">
                Esta noche · {zonaHorariaActiva}
              </span>
            </div>

            {evaluacionObservabilidadObjetivo ? (
              <div className="space-y-1 min-w-0">
                <p className="text-xs leading-snug opacity-90">
                  {evaluacionObservabilidadObjetivo.motivoPrincipal}
                </p>
                <p className="dato-tabular font-mono text-[11px] opacity-80">
                  Alt. máx. {Math.round(evaluacionObservabilidadObjetivo.altitudMaximaGrados)}°
                  {evaluacionObservabilidadObjetivo.horaCulminacion
                    ? ` · Culmina ${evaluacionObservabilidadObjetivo.horaCulminacion}`
                    : ''}
                  {evaluacionObservabilidadObjetivo.ventanaInicioHora &&
                  evaluacionObservabilidadObjetivo.ventanaFinHora
                    ? ` · Ventana ${evaluacionObservabilidadObjetivo.ventanaInicioHora}–${evaluacionObservabilidadObjetivo.ventanaFinHora}`
                    : ''}
                </p>
                {notaMaletinObservabilidad && (
                  <p className="text-[10px] opacity-70 leading-snug">
                    {notaMaletinObservabilidad}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[11px] opacity-80 leading-snug">
                {esObjetivoSolar
                  ? 'Astro diurno: requiere filtro solar homologado ISO 12312-2. No aplica evaluación nocturna DSO.'
                  : 'Cuerpo del Sistema Solar: su visibilidad depende de su elongación, fase y altura instantánea sobre el horizonte.'}
              </p>
            )}
          </div>

          {/* Selector completo de objetivos SSOT (Sistema Solar + 110 Messier + 78 NGC/IC) cuando no hay astro sincronizado */}
          {!sincronizadoConMapa && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label
                  htmlFor={buscadorObjetivoId}
                  className="block text-[11px] font-medium uppercase tracking-wider opacity-70"
                >
                  Catálogo de objetivos ({catalogoObjetivos.length})
                </label>
                <span className="font-mono dato-tabular text-[10px] opacity-70">
                  {objetivosFiltrados.length} visibles
                </span>
              </div>

              {/* Chips de filtro por catálogo de origen (Todos, Sistema Solar, Messier, NGC/IC) */}
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Filtrar objetivos por catálogo de origen"
              >
                {ORIGENES_CATALOGO_UI.map((origen) => {
                  const activo = estadoCieloOcular.filtroOrigen === origen.id;
                  return (
                    <button
                      key={origen.id}
                      type="button"
                      aria-pressed={activo}
                      onClick={() =>
                        setEstadoCieloOcular((prev) => ({
                          ...prev,
                          filtroOrigen: origen.id,
                        }))
                      }
                      className={`dato-tabular min-h-11 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                        tema,
                        activo
                      )} ${claseFoco}`}
                    >
                      <span>{origen.etiqueta}</span>{' '}
                      <span className="font-mono text-[10px] opacity-85">
                        ({conteosPorOrigen[origen.id]})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Píldoras de filtro rápido por categoría */}
              <div
                className="flex flex-wrap gap-1.5"
                role="group"
                aria-label="Filtrar objetivos por categoría"
              >
                {CATEGORIAS_OBJETIVOS_UI.map((cat) => {
                  const activa = categoriaObjetivo === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => setCategoriaObjetivo(cat.id)}
                      className={`min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                        tema,
                        activa
                      )} ${claseFoco}`}
                    >
                      {cat.etiqueta}
                    </button>
                  );
                })}
              </div>

              {/* Buscador rápido por código o nombre */}
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 opacity-60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={buscadorObjetivoId}
                  type="search"
                  value={consultaObjetivo}
                  onChange={(e) => setConsultaObjetivo(e.target.value)}
                  placeholder="Buscar objetivo (M31, NGC 7000, Andrómeda, Saturno…)"
                  aria-label="Buscar objetivo en el simulador de telescopio"
                  className={`w-full min-h-11 sm:min-h-9 pl-8 pr-11 sm:pr-8 py-1 rounded-lg border border-current/25 bg-transparent text-xs ${claseEsquemaInput} ${claseFoco}`}
                />
                {consultaObjetivo.trim().length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConsultaObjetivo('')}
                    aria-label="Limpiar búsqueda de objetivo"
                    className={`absolute right-0.5 sm:right-1.5 top-1/2 -translate-y-1/2 grid place-items-center min-w-11 min-h-11 sm:min-w-7 sm:min-h-7 rounded opacity-70 hover:opacity-100 cursor-pointer ${claseFoco}`}
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Lista filtrada de objetivos */}
              <div
                className="max-h-44 overflow-y-auto rounded-xl border border-current/15 p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5"
                role="group"
                aria-label="Objetivos de referencia del simulador"
              >
                {objetivosFiltrados.length === 0 ? (
                  <div className="col-span-full flex flex-col items-center justify-center gap-2 py-3 text-center">
                    <p className="text-xs opacity-75">
                      No hay objetivos que coincidan con los filtros actuales
                      {consultaObjetivo.trim() ? ` («${consultaObjetivo.trim()}»)` : ''}.
                    </p>
                    <button
                      type="button"
                      onClick={restablecerFiltrosObjetivos}
                      className={`min-h-11 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                        tema,
                        true
                      )} ${claseFoco}`}
                    >
                      Mostrar todos
                    </button>
                  </div>
                ) : (
                  objetivosFiltrados.map((item) => {
                    const activo = objetivo.id.toUpperCase() === item.id.toUpperCase();
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={activo}
                        onClick={() => setObjetivoManualId(item.id)}
                        className={`min-h-11 sm:min-h-9 px-2.5 py-1.5 rounded-lg border text-left text-xs cursor-pointer transition-colors motion-reduce:transition-none flex items-center justify-between gap-2 ${obtenerClasePildora(
                          tema,
                          activo
                        )} ${claseFoco}`}
                      >
                        <span className="truncate font-medium">{item.nombre}</span>{' '}
                        <span className="font-mono dato-tabular text-[10px] opacity-75 shrink-0">
                          {formatearDiametroAngular(item.diametroArcmin)}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {objetivo.id === 'Sun' && (
            <div
              role="alert"
              className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-xs ${obtenerClaseAlertaLimite(
                tema
              )}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Advertencia de seguridad solar:</strong> nunca apuntes un telescopio ni
                prismáticos al Sol sin un filtro solar homologado ISO 12312-2 fijado en la
                apertura frontal.
              </span>
            </div>
          )}

          {/* Preset de telescopio */}
          <div className="space-y-1">
            <label
              htmlFor={presetSelectId}
              className="block text-[11px] font-medium uppercase tracking-wider opacity-70"
            >
              Equipo predefinido (tubo)
            </label>
            <select
              id={presetSelectId}
              value={presetActivoId}
              onChange={(e) => manejarSeleccionPreset(e.target.value)}
              className={`w-full min-h-11 sm:min-h-9 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent text-xs cursor-pointer ${claseEsquemaInput} ${claseFoco}`}
            >
              {PRESETS_TELESCOPIOS.map((preset) => (
                <option
                  key={preset.id}
                  value={preset.id}
                  className={obtenerClaseOptionSelect(tema)}
                >
                  {preset.nombre} — {preset.resumen}
                </option>
              ))}
              {presetActivoId === 'personalizado' && (
                <option value="personalizado" className={obtenerClaseOptionSelect(tema)}>
                  Personalizado ({config.aperturaMm} mm / {config.focalTuboMm} mm)
                </option>
              )}
            </select>
          </div>

          {/* Píldoras de Ocular + Barlow */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium uppercase tracking-wider opacity-70">
                Oculares rápidos
              </span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Oculares comunes">
                {OCULARES_COMUNES.map((ocular) => {
                  const activo = config.focalOcularMm === ocular.focalOcularMm;
                  return (
                    <button
                      key={ocular.focalOcularMm}
                      type="button"
                      aria-pressed={activo}
                      title={ocular.descripcion}
                      onClick={() =>
                        manejarSeleccionOcular(ocular.focalOcularMm, ocular.fovAparenteGrados)
                      }
                      className={`min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border text-xs font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                        tema,
                        activo
                      )} ${claseFoco}`}
                    >
                      {ocular.etiqueta}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-medium uppercase tracking-wider opacity-70">
                  Lente Barlow
                </span>
                <AyudaGlosario
                  terminoId="barlow-y-dawes"
                  alineacion="fin"
                  onAbrirDiccionario={() => obs.setSeccionActiva('guia')}
                />
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Multiplicador Barlow">
                {MULTIPLICADORES_BARLOW.map((mult) => {
                  const activo = config.barlow === mult;
                  return (
                    <button
                      key={mult}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => manejarSeleccionBarlow(mult)}
                      className={`min-h-11 sm:min-h-8 px-3 py-1 rounded-lg border text-xs font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                        tema,
                        activo
                      )} ${claseFoco}`}
                    >
                      {mult}×
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Inputs numéricos finos */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="space-y-1">
              <label htmlFor={aperturaId} className="block text-[11px] opacity-75">
                Apertura (mm)
              </label>
              <input
                id={aperturaId}
                type="number"
                inputMode="decimal"
                min={RANGOS_TELESCOPIO.aperturaMm.min}
                max={RANGOS_TELESCOPIO.aperturaMm.max}
                step="1"
                value={camposTexto.aperturaMm}
                onChange={(e) => manejarCambioCampoNumerico('aperturaMm', e.target.value)}
                onBlur={() => manejarBlurCampoNumerico('aperturaMm')}
                className={`w-full min-h-11 sm:min-h-9 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput} ${claseFoco}`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={focalTuboId} className="block text-[11px] opacity-75">
                Focal del tubo (mm)
              </label>
              <input
                id={focalTuboId}
                type="number"
                inputMode="decimal"
                min={RANGOS_TELESCOPIO.focalTuboMm.min}
                max={RANGOS_TELESCOPIO.focalTuboMm.max}
                step="10"
                value={camposTexto.focalTuboMm}
                onChange={(e) => manejarCambioCampoNumerico('focalTuboMm', e.target.value)}
                onBlur={() => manejarBlurCampoNumerico('focalTuboMm')}
                className={`w-full min-h-11 sm:min-h-9 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput} ${claseFoco}`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={focalOcularId} className="block text-[11px] opacity-75">
                {modoComparador ? 'Focal ocular A (mm)' : 'Focal ocular (mm)'}
              </label>
              <input
                id={focalOcularId}
                type="number"
                inputMode="decimal"
                min={RANGOS_TELESCOPIO.focalOcularMm.min}
                max={RANGOS_TELESCOPIO.focalOcularMm.max}
                step="0.5"
                value={camposTexto.focalOcularMm}
                onChange={(e) => manejarCambioCampoNumerico('focalOcularMm', e.target.value)}
                onBlur={() => manejarBlurCampoNumerico('focalOcularMm')}
                className={`w-full min-h-11 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput} ${claseFoco}`}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor={fovAparenteId} className="block text-[11px] opacity-75">
                {modoComparador ? 'FOV aparente A (°)' : 'FOV aparente (°)'}
              </label>
              <input
                id={fovAparenteId}
                type="number"
                inputMode="decimal"
                min={RANGOS_TELESCOPIO.fovAparenteGrados.min}
                max={RANGOS_TELESCOPIO.fovAparenteGrados.max}
                step="1"
                value={camposTexto.fovAparenteGrados}
                onChange={(e) => manejarCambioCampoNumerico('fovAparenteGrados', e.target.value)}
                onBlur={() => manejarBlurCampoNumerico('fovAparenteGrados')}
                className={`w-full min-h-11 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput} ${claseFoco}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Alertas ópticas en vista simple (límite útil y pupila de salida extrema) */}
      {!modoComparador && alertasOpticasA.length > 0 && (
        <div className="space-y-2">
          {alertasOpticasA.map((alerta) => (
            <div
              key={alerta.codigo}
              role="alert"
              className={`flex items-start gap-2 px-3 py-2 rounded-xl border text-xs ${obtenerClaseAlertaLimite(
                tema
              )}`}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{alerta.mensaje}</span>
            </div>
          ))}
        </div>
      )}

      {/* Panel de métricas ópticas (vista simple) */}
      {!modoComparador && (
        <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-xs">
          <div className={`p-2.5 rounded-xl border ${obtenerClaseTarjetaMetrica(tema)}`}>
            <dt className="text-[10px] uppercase tracking-wider opacity-70">Aumentos</dt>
            <dd className="font-mono dato-tabular font-bold text-sm mt-0.5">
              {metricas.aumentos.toFixed(0)}×
            </dd>
            <dd className="font-mono dato-tabular text-[10px] opacity-70">
              Máx {metricas.aumentoMaximoUtil.toFixed(0)}×
            </dd>
          </div>

          <div className={`p-2.5 rounded-xl border ${obtenerClaseTarjetaMetrica(tema)}`}>
            <dt className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider opacity-70">
              <span>Campo real</span>
              <AyudaGlosario
                terminoId="campo-real-fov"
                alineacion="centro"
                onAbrirDiccionario={() => obs.setSeccionActiva('guia')}
              />
            </dt>
            <dd className="font-mono dato-tabular font-bold text-sm mt-0.5">
              {metricas.campoRealGrados.toFixed(2)}°
            </dd>
            <dd className="font-mono dato-tabular text-[10px] opacity-70">
              {metricas.campoRealArcmin.toFixed(1)}&apos;
            </dd>
          </div>

          <div className={`p-2.5 rounded-xl border ${obtenerClaseTarjetaMetrica(tema)}`}>
            <dt className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wider opacity-70">
              <span>Pupila salida</span>
              <AyudaGlosario
                terminoId="pupila-de-salida"
                alineacion="centro"
                onAbrirDiccionario={() => obs.setSeccionActiva('guia')}
              />
            </dt>
            <dd className="font-mono dato-tabular font-bold text-sm mt-0.5">
              {metricas.pupilaSalidaMm.toFixed(1)} mm
            </dd>
            <dd className="font-mono dato-tabular text-[10px] opacity-70">
              Rayleigh {metricas.resolucionRayleighArcsec.toFixed(2)}&quot;
            </dd>
          </div>

          <div className={`p-2.5 rounded-xl border ${obtenerClaseTarjetaMetrica(tema)}`}>
            <dt className="text-[10px] uppercase tracking-wider opacity-70">Relación focal</dt>
            <dd className="font-mono dato-tabular font-bold text-sm mt-0.5">
              f/{metricas.relacionFocal.toFixed(1)}
            </dd>
            <dd className="font-mono dato-tabular text-[10px] opacity-70">
              {config.aperturaMm}/{config.focalTuboMm} mm
            </dd>
          </div>

          <div
            className={`p-2.5 rounded-xl border col-span-2 sm:col-span-1 ${obtenerClaseTarjetaMetrica(
              tema
            )}`}
          >
            <dt className="text-[10px] uppercase tracking-wider opacity-70">Mag. límite</dt>
            <dd className="font-mono dato-tabular font-bold text-sm mt-0.5">
              {metricas.magnitudLimiteEquipo.toFixed(1)}
            </dd>
            <dd className="font-mono dato-tabular text-[10px] opacity-70">
              {typeof magnitudLimiteCielo === 'number' && Number.isFinite(magnitudLimiteCielo)
                ? `Cielo ${magnitudLimiteCielo.toFixed(1)}`
                : 'Límite teórico'}
            </dd>
          </div>
        </dl>
      )}

      {alertaVisibilidadMagnitud && (
        <p className="text-[11px] opacity-75">
          Nota: la magnitud aparente de este objeto ({objetivo.magnitud?.toFixed(1)}) supera la
          magnitud límite teórica del equipo ({metricas.magnitudLimiteEquipo.toFixed(1)}).
        </p>
      )}
    </section>
  );
});

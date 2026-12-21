import type {
  AstroSeleccionado,
  CategoriaAstro,
  CelestialThemePalette,
  ConfiguracionEncuadreBoveda,
  ConstelacionCalculada,
  ConstelacionInteractivaMapa,
  CuerpoCeleste,
  EstrellaCalculada,
  InstrumentoObservacion,
  MessierCalculado,
  ParametrosProyeccionBoveda,
  PasoStarHopping,
  PasoVisibleSatelite,
  PuntoProyectadoBoveda,
  PuntoTrayectoria,
  PuntoTrayectoriaSatelite,
  RutaStarHopping,
  TemaVisual,
  TipoObjetoMessier,
} from '../types/astronomy';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import { obtenerEtiquetaCortaSatelite } from '../data/satelitesBrillantes';
import {
  DISTANCIA_CAMARA_BOVEDA_3D,
  FACTOR_RADIO_BOVEDA_3D,
  calcularBaseY3D,
  desplazarEnPlanoTangenteHorizontal,
  equatorialToHorizontal,
  proyectarCoordenadasHorizontales,
  proyectarCoordenadasHorizontalesBase,
  recortarSegmentoAlHorizonte,
  type PuntoHorizontal,
} from './skyProjection';

/** Estado solar instantáneo para modular el gradiente crepuscular de la bóveda celeste. */
export interface EstadoCrepusculoBoveda {
  altitudSolDeg: number;
  azimutSolDeg: number;
}

type TriplaRgb = readonly [number, number, number];

interface ParadaCrepusculoOscuro {
  readonly altitudDeg: number;
  readonly cenit: TriplaRgb;
  readonly medio: TriplaRgb;
  readonly bajo: TriplaRgb;
  readonly horizonte: TriplaRgb;
  readonly borde: TriplaRgb;
  readonly intensidadCalida: number;
}

/**
 * Paradas cromáticas calibradas para `tema === 'oscuro'` desde noche astronómica cerrada (<= -18°)
 * hasta cielo diurno (> 0°), preservando siempre alto contraste para estrellas y constelaciones.
 */
const PARADAS_CREPUSCULO_OSCURO: readonly ParadaCrepusculoOscuro[] = [
  {
    altitudDeg: -18,
    cenit: [3, 7, 20],
    medio: [6, 17, 40],
    bajo: [12, 31, 66],
    horizonte: [18, 46, 88],
    borde: [25, 63, 112],
    intensidadCalida: 0,
  },
  {
    altitudDeg: -12,
    cenit: [4, 11, 28],
    medio: [10, 24, 54],
    bajo: [17, 41, 82],
    horizonte: [25, 58, 106],
    borde: [36, 75, 126],
    intensidadCalida: 0.06,
  },
  {
    altitudDeg: -6,
    cenit: [7, 19, 46],
    medio: [16, 38, 78],
    bajo: [26, 56, 104],
    horizonte: [36, 72, 122],
    borde: [54, 88, 134],
    intensidadCalida: 0.17,
  },
  {
    altitudDeg: 0,
    cenit: [12, 32, 68],
    medio: [24, 56, 106],
    bajo: [38, 76, 128],
    horizonte: [54, 92, 140],
    borde: [76, 108, 148],
    intensidadCalida: 0.25,
  },
  {
    altitudDeg: 18,
    cenit: [18, 48, 94],
    medio: [34, 76, 132],
    bajo: [52, 98, 152],
    horizonte: [68, 116, 168],
    borde: [90, 134, 180],
    intensidadCalida: 0.12,
  },
];

function interpolarRgbCadena(a: TriplaRgb, b: TriplaRgb, t: number): string {
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r}, ${g}, ${bl})`;
}

interface PaletaCrepusculoCalculada {
  readonly cenit: string;
  readonly medio: string;
  readonly bajo: string;
  readonly horizonte: string;
  readonly borde: string;
  readonly intensidadCalida: number;
}

const PALETA_CREPUSCULO_NOCHE_OSCURA: PaletaCrepusculoCalculada = {
  cenit: 'rgb(3, 7, 20)',
  medio: 'rgb(6, 17, 40)',
  bajo: 'rgb(12, 31, 66)',
  horizonte: 'rgb(18, 46, 88)',
  borde: 'rgb(25, 63, 112)',
  intensidadCalida: 0,
};

const PALETA_CREPUSCULO_DIA_OSCURO: PaletaCrepusculoCalculada = {
  cenit: 'rgb(18, 48, 94)',
  medio: 'rgb(34, 76, 132)',
  bajo: 'rgb(52, 98, 152)',
  horizonte: 'rgb(68, 116, 168)',
  borde: 'rgb(90, 134, 180)',
  intensidadCalida: 0.12,
};

/**
 * Interpola de forma continua el cielo oscuro según la altitud solar (`EstadoCrepusculoBoveda`):
 * noche cerrada (<= -18°), crepúsculo astronómico (-18°..-12°), náutico (-12°..-6°),
 * civil (-6°..0°) y día (> 0°).
 * En noche cerrada y día pleno devuelve constantes precalculadas sin asignar objetos por fotograma.
 */
function calcularPaletaCrepusculoOscuro(
  estadoCrepusculo?: EstadoCrepusculoBoveda
): PaletaCrepusculoCalculada {
  const alt =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? estadoCrepusculo.altitudSolDeg
      : -24;

  const primera = PARADAS_CREPUSCULO_OSCURO[0];
  if (alt <= primera.altitudDeg) {
    return PALETA_CREPUSCULO_NOCHE_OSCURA;
  }

  const ultima = PARADAS_CREPUSCULO_OSCURO[PARADAS_CREPUSCULO_OSCURO.length - 1];
  if (alt >= ultima.altitudDeg) {
    return PALETA_CREPUSCULO_DIA_OSCURO;
  }

  for (let i = 0; i < PARADAS_CREPUSCULO_OSCURO.length - 1; i++) {
    const p0 = PARADAS_CREPUSCULO_OSCURO[i];
    const p1 = PARADAS_CREPUSCULO_OSCURO[i + 1];
    if (alt >= p0.altitudDeg && alt <= p1.altitudDeg) {
      const t = (alt - p0.altitudDeg) / (p1.altitudDeg - p0.altitudDeg);
      return {
        cenit: interpolarRgbCadena(p0.cenit, p1.cenit, t),
        medio: interpolarRgbCadena(p0.medio, p1.medio, t),
        bajo: interpolarRgbCadena(p0.bajo, p1.bajo, t),
        horizonte: interpolarRgbCadena(p0.horizonte, p1.horizonte, t),
        borde: interpolarRgbCadena(p0.borde, p1.borde, t),
        intensidadCalida: p0.intensidadCalida + (p1.intensidadCalida - p0.intensidadCalida) * t,
      };
    }
  }

  return PALETA_CREPUSCULO_NOCHE_OSCURA;
}

/**
 * Dibuja un resplandor crepuscular cálido y tenue orientado hacia el acimut solar sobre el horizonte.
 * Se omite siempre fuera de `tema === 'oscuro'` (garantizando sellado absoluto en Filtro Rojo).
 */
function dibujarResplandorCrepuscularSolar(
  ctx: CanvasRenderingContext2D,
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  estadoCrepusculo: EstadoCrepusculoBoveda | undefined,
  intensidadCalida: number,
  radioResplandor: number,
  recortarDisco2D: boolean
): void {
  if (
    tema !== 'oscuro' ||
    !estadoCrepusculo ||
    !Number.isFinite(estadoCrepusculo.azimutSolDeg) ||
    intensidadCalida <= 0.01 ||
    !(radioResplandor > 0)
  ) {
    return;
  }

  const posSolHorizonte = proyectarCoordenadasHorizontalesBase(
    0,
    estadoCrepusculo.azimutSolDeg,
    parametros
  );
  if (!Number.isFinite(posSolHorizonte.x) || !Number.isFinite(posSolHorizonte.y)) return;

  ctx.save();
  if (recortarDisco2D) {
    const radioClip = parametros.incluirBajoHorizonte
      ? parametros.radioHorizonte * 0.5
      : parametros.radioHorizonte;
    ctx.beginPath();
    ctx.arc(parametros.centroX, parametros.centroY, radioClip, 0, Math.PI * 2);
    ctx.clip();
  }

  const alfaNucleo = Math.min(0.28, intensidadCalida).toFixed(3);
  const alfaMedio = Math.min(0.14, intensidadCalida * 0.5).toFixed(3);
  const alfaExterior = Math.min(0.06, intensidadCalida * 0.22).toFixed(3);

  const gradSol = ctx.createRadialGradient(
    posSolHorizonte.x,
    posSolHorizonte.y,
    0,
    posSolHorizonte.x,
    posSolHorizonte.y,
    radioResplandor
  );
  gradSol.addColorStop(0, `rgba(251, 146, 60, ${alfaNucleo})`);
  gradSol.addColorStop(0.36, `rgba(217, 119, 6, ${alfaMedio})`);
  gradSol.addColorStop(0.68, `rgba(56, 189, 248, ${alfaExterior})`);
  gradSol.addColorStop(1, 'rgba(15, 23, 42, 0)');

  ctx.beginPath();
  ctx.arc(posSolHorizonte.x, posSolHorizonte.y, radioResplandor, 0, Math.PI * 2);
  ctx.fillStyle = gradSol;
  ctx.fill();
  ctx.restore();
}

/** Nodo ecuatorial J2000 sobre el plano galáctico (b = 0°) para trazar la banda de la Vía Láctea. */
export interface NodoGalacticoJ2000 {
  readonly raHoras: number;
  readonly decGrados: number;
}

/**
 * Polilínea ligera y cerrada de 25 nodos sobre el plano galáctico (l = 0°…360°, b = 0°, época J2000).
 * Recorre Sagitario (centro galáctico), Cisne, Casiopea, Auriga/Tauro, Carina y Cruz del Sur.
 */
export const NODOS_VIA_LACTEA_J2000: readonly NodoGalacticoJ2000[] = [
  { raHoras: 17.76, decGrados: -28.94 },
  { raHoras: 18.298, decGrados: -15.9 },
  { raHoras: 18.768, decGrados: -2.61 },
  { raHoras: 19.229, decGrados: 10.72 },
  { raHoras: 19.732, decGrados: 23.89 },
  { raHoras: 20.349, decGrados: 36.61 },
  { raHoras: 21.2, decGrados: 48.33 },
  { raHoras: 22.5, decGrados: 57.86 },
  { raHoras: 0.43, decGrados: 62.73 },
  { raHoras: 2.532, decGrados: 60.5 },
  { raHoras: 4.074, decGrados: 52.42 },
  { raHoras: 5.07, decGrados: 41.35 },
  { raHoras: 5.76, decGrados: 28.94 },
  { raHoras: 6.298, decGrados: 15.9 },
  { raHoras: 6.768, decGrados: 2.61 },
  { raHoras: 7.229, decGrados: -10.72 },
  { raHoras: 7.732, decGrados: -23.89 },
  { raHoras: 8.349, decGrados: -36.61 },
  { raHoras: 9.2, decGrados: -48.33 },
  { raHoras: 10.5, decGrados: -57.86 },
  { raHoras: 12.43, decGrados: -62.73 },
  { raHoras: 14.532, decGrados: -60.5 },
  { raHoras: 16.074, decGrados: -52.42 },
  { raHoras: 17.07, decGrados: -41.35 },
  { raHoras: 17.76, decGrados: -28.94 },
];

/** Opacidad máxima por nodo para la bruma difusa de la Vía Láctea (sin restar legibilidad). */
export const OPACIDAD_MAXIMA_VIA_LACTEA = 0.022;

const SUBDIVISIONES_VIA_LACTEA = 3;
const ALTITUD_MINIMA_VIA_LACTEA_DEG = 4;
const RANGO_ATENUACION_HORIZONTE_DEG = 16;
const FACTOR_LIMBO_ESFERA_3D =
  DISTANCIA_CAMARA_BOVEDA_3D /
  Math.sqrt(DISTANCIA_CAMARA_BOVEDA_3D * DISTANCIA_CAMARA_BOVEDA_3D - 1);

const IDS_PLANETAS_HALO_INTENSO = new Set(['Venus', 'Jupiter', 'Mars', 'Saturn']);
const ANILLOS_ALTITUD_2D_SOBRE_HORIZONTE = [30, 60] as const;
const ANILLOS_ALTITUD_2D_CON_BAJO_HORIZONTE = [60, 30, -30, -60] as const;
const CACHE_HEX_RGB = new Map<string, string>();
const MAX_CACHE_HEX_RGB = 64;

/** Convierte un color hexadecimal `#rrggbb` en tripleta `r, g, b` para gradientes `rgba(...)`, con caché acotada. */
function hexARgbTriplet(hex: string, fallbackRgb = '248, 250, 252'): string {
  const limpio = hex.trim();
  const enCache = CACHE_HEX_RGB.get(limpio);
  if (enCache !== undefined) return enCache;
  if (!/^#[0-9a-fA-F]{6}$/.test(limpio)) return fallbackRgb;
  const r = Number.parseInt(limpio.slice(1, 3), 16);
  const g = Number.parseInt(limpio.slice(3, 5), 16);
  const b = Number.parseInt(limpio.slice(5, 7), 16);
  const resultado = `${r}, ${g}, ${b}`;
  if (CACHE_HEX_RGB.size < MAX_CACHE_HEX_RGB) {
    CACHE_HEX_RGB.set(limpio, resultado);
  }
  return resultado;
}

/**
 * Convierte la polilínea ecuatorial J2000 de la Vía Láctea a coordenadas horizontales
 * para un observador y fecha concretos mediante `equatorialToHorizontal` (`astronomy-engine`).
 */
export function calcularNodosViaLacteaHorizontales(
  latitud: number,
  longitud: number,
  fecha: Date
): PuntoHorizontal[] {
  if (
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud) ||
    !(fecha instanceof Date) ||
    Number.isNaN(fecha.getTime())
  ) {
    return [];
  }
  const observador = { latitude: latitud, longitude: longitud, date: fecha };
  return NODOS_VIA_LACTEA_J2000.map((nodo) => {
    const hor = equatorialToHorizontal(nodo.raHoras, nodo.decGrados, observador);
    return { altitud: hor.altitudeDeg, acimut: hor.azimuthDeg };
  });
}

export interface PuntoProyectado {
  x: number;
  y: number;
  escala: number;
  profundidad: number;
}

export interface ObjetoHover {
  id: string;
  categoria: CategoriaAstro;
  nombreCorto: string;
  nombre: string;
  subtitulo: string;
  altitud: number;
  acimut: number;
  magnitud: number | null;
  x: number;
  y: number;
}

export interface ConstelacionInteractiva {
  codigo: string;
  nombreEs: string;
  nombreLatin: string;
  centroAltitud: number;
  centroAcimut: number;
  xCentro: number;
  yCentro: number;
  segmentos2D: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

export interface CajaEtiqueta {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface EtiquetaPendiente {
  texto: string;
  x: number;
  y: number;
  color: string;
  fuente: string;
  alineacion: CanvasTextAlign;
  altura: number;
  sombraContraste?: boolean;
}

export const ETIQUETA_TIPO_MESSIER: Readonly<Record<TipoObjetoMessier, string>> = {
  Galaxia: 'Galaxia',
  Nebulosa: 'Nebulosa',
  CumuloGlobular: 'Cúmulo globular',
  CumuloAbierto: 'Cúmulo abierto',
  RemanenteSupernova: 'Remanente supernova',
  Asterismo: 'Asterismo',
};

export const ETIQUETA_INSTRUMENTO: Readonly<Record<InstrumentoObservacion, string>> = {
  'Ojo desnudo': 'Ojo desnudo',
  Prismaticos: 'Prismáticos',
  Telescopio: 'Telescopio',
};

/** Umbrales de histéresis espacial (px lógicos) y estabilización temporal de hover en la bóveda. */
export const RADIO_CAPTURA_HOVER_PX = 12;
export const RADIO_RETENCION_HOVER_PX = 24;
export const RADIO_DESPLAZAMIENTO_HOVER_PX = 8;
export const RETARDO_ESTABILIZACION_HOVER_MS = 70;

const PRIORIDAD_CATEGORIA_HOVER: Readonly<Record<CategoriaAstro, number>> = {
  cuerpo: 4,
  messier: 3,
  estrella: 2,
  constelacion: 1,
};

/** Calcula la distancia euclídea mínima entre un punto `(px, py)` y el segmento `[(x1, y1), (x2, y2)]`. */
export function distanciaPuntoASegmento(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function convertirConstelacionAObjetoHover(constelacion: ConstelacionInteractiva): ObjetoHover {
  return {
    id: constelacion.codigo,
    categoria: 'constelacion',
    nombreCorto: constelacion.nombreEs,
    nombre: constelacion.nombreEs,
    subtitulo: `Constelación · ${constelacion.nombreLatin}`,
    altitud: constelacion.centroAltitud,
    acimut: constelacion.centroAcimut,
    magnitud: null,
    x: constelacion.xCentro,
    y: constelacion.yCentro,
  };
}

function distanciaAConstelacionBase(
  xBase: number,
  yBase: number,
  constelacion: ConstelacionInteractiva
): number {
  let distMin = Math.hypot(constelacion.xCentro - xBase, constelacion.yCentro - yBase);
  for (const seg of constelacion.segmentos2D) {
    const dSeg = distanciaPuntoASegmento(xBase, yBase, seg.x1, seg.y1, seg.x2, seg.y2);
    if (dSeg < distMin) {
      distMin = dSeg;
    }
  }
  return distMin;
}

/**
 * Resuelve el astro bajo el puntero aplicando histéresis espacial para eliminar vibraciones:
 * - Sin objetivo fijado: exige distancia `<= 12 px` lógicos.
 * - Con objetivo fijado: lo retiene hasta superar `24 px` lógicos, salvo que aparezca otro astro
 *   significativamente más cercano (`< 8 px` lógicos) y más brillante (menor magnitud).
 */
export function resolverAstroHoverConHisteresis(
  xBase: number,
  yBase: number,
  nivelZoom: number,
  actual: ObjetoHover | null,
  interactivos: readonly ObjetoHover[],
  constelaciones: readonly ConstelacionInteractiva[]
): ObjetoHover | null {
  if (!Number.isFinite(xBase) || !Number.isFinite(yBase)) return null;
  const zoomSeguro = Number.isFinite(nivelZoom) && nivelZoom > 0 ? nivelZoom : 1;

  if (actual) {
    let actualizado: ObjetoHover | null = null;
    let distActualLogica = Number.POSITIVE_INFINITY;

    if (actual.categoria === 'constelacion') {
      const constEncontrada = constelaciones.find((c) => c.codigo === actual.id);
      if (constEncontrada) {
        distActualLogica = distanciaAConstelacionBase(xBase, yBase, constEncontrada) * zoomSeguro;
        actualizado = convertirConstelacionAObjetoHover(constEncontrada);
      }
    } else {
      const puntoEncontrado = interactivos.find(
        (item) => item.id === actual.id && item.categoria === actual.categoria
      );
      if (puntoEncontrado) {
        distActualLogica = Math.hypot(puntoEncontrado.x - xBase, puntoEncontrado.y - yBase) * zoomSeguro;
        actualizado = puntoEncontrado;
      }
    }

    if (actualizado && distActualLogica <= RADIO_RETENCION_HOVER_PX) {
      const magActual = actualizado.magnitud ?? 99;
      let mejorReemplazo: { obj: ObjetoHover; dist: number; mag: number } | null = null;

      for (const candidato of interactivos) {
        if (candidato.categoria === 'constelacion') continue;
        if (candidato.id === actualizado.id && candidato.categoria === actualizado.categoria) continue;
        const distLogica = Math.hypot(candidato.x - xBase, candidato.y - yBase) * zoomSeguro;
        if (distLogica >= RADIO_DESPLAZAMIENTO_HOVER_PX) continue;
        const magCandidato = candidato.magnitud ?? 99;
        if (magCandidato >= magActual) continue;
        if (actualizado.categoria !== 'constelacion' && distLogica >= distActualLogica) continue;

        if (
          !mejorReemplazo ||
          magCandidato < mejorReemplazo.mag ||
          (magCandidato === mejorReemplazo.mag && distLogica < mejorReemplazo.dist)
        ) {
          mejorReemplazo = { obj: candidato, dist: distLogica, mag: magCandidato };
        }
      }

      return mejorReemplazo ? mejorReemplazo.obj : actualizado;
    }
  }

  // Captura inicial (sin astro fijado o fuera del radio de retención de 24 px): exigir <= 12 px lógicos
  const candidatos: Array<{ obj: ObjetoHover; dist: number }> = [];
  let distMin = RADIO_CAPTURA_HOVER_PX;

  for (const obj of interactivos) {
    if (obj.categoria === 'constelacion') continue;
    const distLogica = Math.hypot(obj.x - xBase, obj.y - yBase) * zoomSeguro;
    if (distLogica <= RADIO_CAPTURA_HOVER_PX) {
      candidatos.push({ obj, dist: distLogica });
      if (distLogica < distMin) distMin = distLogica;
    }
  }

  if (candidatos.length > 0) {
    const cercanos = candidatos.filter((c) => c.dist <= distMin + 4);
    cercanos.sort((a, b) => {
      const diffPrio =
        PRIORIDAD_CATEGORIA_HOVER[b.obj.categoria] - PRIORIDAD_CATEGORIA_HOVER[a.obj.categoria];
      if (diffPrio !== 0) return diffPrio;
      const diffDist = a.dist - b.dist;
      if (Math.abs(diffDist) > 1.5) return diffDist;
      return (a.obj.magnitud ?? 99) - (b.obj.magnitud ?? 99);
    });
    return cercanos[0].obj;
  }

  let mejorConst: ConstelacionInteractiva | null = null;
  let distConstMin = RADIO_CAPTURA_HOVER_PX;

  for (const constelacion of constelaciones) {
    const distLogica = distanciaAConstelacionBase(xBase, yBase, constelacion) * zoomSeguro;
    if (distLogica <= distConstMin) {
      distConstMin = distLogica;
      mejorConst = constelacion;
    }
  }

  return mejorConst ? convertirConstelacionAObjetoHover(mejorConst) : null;
}

const CARDINALES = [
  { label: 'N', az: 0, destacar: true },
  { label: 'NE', az: 45, destacar: false },
  { label: 'E', az: 90, destacar: false },
  { label: 'SE', az: 135, destacar: false },
  { label: 'S', az: 180, destacar: false },
  { label: 'SO', az: 225, destacar: false },
  { label: 'O', az: 270, destacar: false },
  { label: 'NO', az: 315, destacar: false },
] as const;

export function adaptarPuntoProyectado(punto: PuntoProyectadoBoveda): PuntoProyectado {
  return {
    x: punto.x,
    y: punto.y,
    escala: punto.escala ?? 1,
    profundidad: punto.profundidad ?? 0,
  };
}

export function calcularEscalaFuenteZoom(nivelZoom: number): number {
  return nivelZoom > 1 ? 1 / Math.pow(nivelZoom, 0.85) : 1;
}

export function dibujarTextoConHalo(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  colorTexto: string,
  colorHalo: string,
  grosorHalo = 3
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = grosorHalo;
  ctx.strokeStyle = colorHalo;
  ctx.strokeText(texto, x, y);
  ctx.fillStyle = colorTexto;
  ctx.fillText(texto, x, y);
  ctx.restore();
}

export function obtenerColorEstrellaBV(
  bv: number | undefined,
  tema: TemaVisual,
  fallback: string
): string {
  if (tema === 'rojo') return fallback;
  if (bv === undefined || !Number.isFinite(bv)) return fallback;
  if (tema === 'claro') {
    if (bv < 0.0) return '#1d4ed8';
    if (bv < 0.4) return '#1e40af';
    if (bv < 0.8) return '#0f172a';
    if (bv < 1.3) return '#92400e';
    return '#991b1b';
  }
  // Espectro estelar natural en modo oscuro (O/B azulado -> A/F blanco-azulado -> G dorado suave -> K/M anaranjado-rojizo)
  if (bv < 0.0) return '#93c5fd';
  if (bv < 0.35) return '#e0f2fe';
  if (bv < 0.9) return '#fde68a';
  if (bv < 1.4) return '#fdba74';
  return '#fb923c';
}

export function intentarReservarEtiqueta(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  cajas: CajaEtiqueta[],
  anchoCanvas: number,
  altoCanvas: number,
  alineacion: CanvasTextAlign = 'left',
  alturaTexto = 11
): boolean {
  const ancho = ctx.measureText(texto).width;
  const margen = 3;
  const x1 =
    alineacion === 'center'
      ? x - ancho / 2
      : alineacion === 'right'
        ? x - ancho
        : x;
  const x2 = x1 + ancho;
  const y1 = y - alturaTexto;
  const y2 = y + 2;

  if (x1 < 10 || x2 > anchoCanvas - 10 || y1 < 10 || y2 > altoCanvas - 10) {
    return false;
  }

  for (const caja of cajas) {
    const separaX = x2 + margen < caja.x1 || x1 - margen > caja.x2;
    const separaY = y2 + margen < caja.y1 || y1 - margen > caja.y2;
    if (!separaX && !separaY) {
      return false;
    }
  }

  cajas.push({ x1, y1, x2, y2 });
  return true;
}

/**
 * Dibuja la retícula cenital astronómica minimalista (`+` de precisión, aro discontinuo tenue y `90°`)
 * para la vista `2d` del planisferio cenital, respetando los 3 temas visuales.
 */
function dibujarReticulaCenital2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  escala: number
): void {
  const radioAro = 7.5 * escala;
  const huecoCentro = 2.2 * escala;
  const largoBrazo = 9.5 * escala;

  const colores =
    tema === 'rojo'
      ? {
          cruz: 'rgba(239, 68, 68, 0.72)',
          aro: 'rgba(220, 38, 38, 0.5)',
          punto: 'rgba(239, 68, 68, 0.85)',
          etiqueta: 'rgba(239, 68, 68, 0.75)',
        }
      : tema === 'claro'
        ? {
            cruz: 'rgba(3, 105, 161, 0.72)',
            aro: 'rgba(2, 132, 199, 0.45)',
            punto: 'rgba(3, 105, 161, 0.85)',
            etiqueta: 'rgba(12, 74, 110, 0.78)',
          }
        : {
            cruz: 'rgba(125, 211, 252, 0.68)',
            aro: 'rgba(56, 189, 248, 0.42)',
            punto: 'rgba(186, 230, 253, 0.82)',
            etiqueta: 'rgba(125, 211, 252, 0.72)',
          };

  ctx.save();

  // Aro discontinuo tenue del cenit
  ctx.beginPath();
  ctx.setLineDash([2.2 * escala, 2.2 * escala]);
  ctx.arc(x, y, radioAro, 0, Math.PI * 2);
  ctx.lineWidth = 0.9 * escala;
  ctx.strokeStyle = colores.aro;
  ctx.stroke();
  ctx.setLineDash([]);

  // Cruz de precisión (+) con pequeño hueco central para no tapar astros cenitales
  ctx.beginPath();
  ctx.moveTo(x - largoBrazo, y);
  ctx.lineTo(x - huecoCentro, y);
  ctx.moveTo(x + huecoCentro, y);
  ctx.lineTo(x + largoBrazo, y);
  ctx.moveTo(x, y - largoBrazo);
  ctx.lineTo(x, y - huecoCentro);
  ctx.moveTo(x, y + huecoCentro);
  ctx.lineTo(x, y + largoBrazo);
  ctx.lineWidth = 1 * escala;
  ctx.lineCap = 'round';
  ctx.strokeStyle = colores.cruz;
  ctx.stroke();

  // Punto cenital mínimo
  ctx.beginPath();
  ctx.arc(x, y, 1 * escala, 0, Math.PI * 2);
  ctx.fillStyle = colores.punto;
  ctx.fill();

  // Etiqueta discreta 90° junto a la retícula cenital
  ctx.font = `${(9 * escala).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = colores.etiqueta;
  ctx.fillText('90°', x + radioAro + 2.5 * escala, y - radioAro + 2 * escala);

  ctx.restore();
}

/**
 * Dibuja la referencia del observador en la bóveda celeste respetando los 3 temas visuales:
 * - En modo `'2d'` (planisferio cenital): retícula cenital minimalista (`+`, aro discontinuo y `90°`).
 * - En modo `'3d'` (bóveda): silueta vectorial del observador sobre el centro del plano horizontal.
 * En modo Filtro Rojo (`tema === 'rojo'`) emplea estrictamente negro puro y rojo.
 */
export function dibujarMarcadorObservador(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  nivelZoom = 1,
  modo: '2d' | '3d' = '3d'
): void {
  const escala = 1 / Math.sqrt(Math.max(1, nivelZoom));

  if (modo === '2d') {
    dibujarReticulaCenital2D(ctx, x, y, tema, escala);
    return;
  }

  const radioHalo = 16 * escala;
  const radioAnillo = 10.5 * escala;

  const colores =
    tema === 'rojo'
      ? {
          haloInicio: 'rgba(220, 38, 38, 0.28)',
          haloFin: 'rgba(220, 38, 38, 0)',
          fondoAnillo: 'rgba(0, 0, 0, 0.88)',
          bordeAnillo: 'rgba(239, 68, 68, 0.85)',
          silueta: '#ef4444',
          marcas: 'rgba(220, 38, 38, 0.72)',
        }
      : tema === 'claro'
        ? {
            haloInicio: 'rgba(29, 78, 216, 0.18)',
            haloFin: 'rgba(29, 78, 216, 0)',
            fondoAnillo: 'rgba(248, 250, 252, 0.9)',
            bordeAnillo: 'rgba(29, 78, 216, 0.82)',
            silueta: '#1e3a8a',
            marcas: 'rgba(29, 78, 216, 0.65)',
          }
        : {
            haloInicio: 'rgba(56, 189, 248, 0.24)',
            haloFin: 'rgba(56, 189, 248, 0)',
            fondoAnillo: 'rgba(2, 6, 23, 0.72)',
            bordeAnillo: 'rgba(56, 189, 248, 0.78)',
            silueta: '#e0f2fe',
            marcas: 'rgba(56, 189, 248, 0.65)',
          };

  ctx.save();

  // Halo radial suave de estación del observador sobre el plano del horizonte
  const gradHalo = ctx.createRadialGradient(x, y, radioAnillo * 0.4, x, y, radioHalo);
  gradHalo.addColorStop(0, colores.haloInicio);
  gradHalo.addColorStop(1, colores.haloFin);
  ctx.beginPath();
  ctx.arc(x, y, radioHalo, 0, Math.PI * 2);
  ctx.fillStyle = gradHalo;
  ctx.fill();

  // Pequeñas marcas cardinales de retícula alrededor del anillo
  const inicioMarca = radioAnillo + 1.4 * escala;
  const finMarca = inicioMarca + 2.6 * escala;
  ctx.strokeStyle = colores.marcas;
  ctx.lineWidth = 1.15 * escala;
  ctx.beginPath();
  ctx.moveTo(x - finMarca, y);
  ctx.lineTo(x - inicioMarca, y);
  ctx.moveTo(x + inicioMarca, y);
  ctx.lineTo(x + finMarca, y);
  ctx.moveTo(x, y - finMarca);
  ctx.lineTo(x, y - inicioMarca);
  ctx.moveTo(x, y + inicioMarca);
  ctx.lineTo(x, y + finMarca);
  ctx.stroke();

  // Anillo base de posición
  ctx.beginPath();
  ctx.arc(x, y, radioAnillo, 0, Math.PI * 2);
  ctx.fillStyle = colores.fondoAnillo;
  ctx.fill();
  ctx.lineWidth = 1.25 * escala;
  ctx.strokeStyle = colores.bordeAnillo;
  ctx.stroke();

  // Silueta minimalista de persona: cabeza + hombros/torso estilizados
  ctx.fillStyle = colores.silueta;
  ctx.beginPath();
  ctx.arc(x, y - 3.1 * escala, 2.45 * escala, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x - 4.7 * escala, y + 5.7 * escala);
  ctx.quadraticCurveTo(x - 4.7 * escala, y + 0.5 * escala, x, y + 0.5 * escala);
  ctx.quadraticCurveTo(x + 4.7 * escala, y + 0.5 * escala, x + 4.7 * escala, y + 5.7 * escala);
  ctx.quadraticCurveTo(x, y + 7.2 * escala, x - 4.7 * escala, y + 5.7 * escala);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Color RGB (formato `r, g, b`) del halo atmosférico por tema: cian orbital, cobalto técnico o carmesí. */
function obtenerRgbHaloAtmosferico(tema: TemaVisual): string {
  if (tema === 'rojo') return '220, 38, 38';
  if (tema === 'claro') return '2, 132, 199';
  return '56, 189, 248';
}

/** Color de sombra/resplandor seguro por tema (estrictamente rojo en Filtro Rojo). */
function obtenerColorResplandorHorizonte(tema: TemaVisual): string {
  if (tema === 'rojo') return 'rgba(239, 68, 68, 0.52)';
  if (tema === 'claro') return 'rgba(2, 132, 199, 0.32)';
  return 'rgba(56, 189, 248, 0.58)';
}

/**
 * Halo atmosférico bioluminiscente exterior alrededor del disco del horizonte (vista 2D).
 * En tema oscuro combina cian eléctrico e índigo orbital; en Filtro Rojo emplea solo carmesí.
 */
export function dibujarHaloAtmosferico(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  tema: TemaVisual
): void {
  if (!(radio > 0)) return;
  const rgb = obtenerRgbHaloAtmosferico(tema);
  const intensidad = tema === 'claro' ? 0.22 : tema === 'rojo' ? 0.34 : 0.38;
  const halo = ctx.createRadialGradient(cx, cy, radio * 0.94, cx, cy, radio * 1.13);
  halo.addColorStop(0, `rgba(${rgb}, ${intensidad})`);
  if (tema === 'oscuro') {
    halo.addColorStop(0.55, 'rgba(99, 102, 241, 0.16)');
  } else if (tema === 'rojo') {
    halo.addColorStop(0.55, 'rgba(153, 27, 27, 0.16)');
  } else {
    halo.addColorStop(0.55, 'rgba(29, 78, 216, 0.08)');
  }
  halo.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.beginPath();
  ctx.arc(cx, cy, radio * 1.13, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();
}

/**
 * Dibuja el doble anillo azimutal graduado alrededor del horizonte 2D:
 * aro exterior calibrado y marcas radiales cada 15° (finas) y 45°/90° (destacadas).
 */
function dibujarAnilloAzimutal2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  factorTrazo: number,
  azimutCamaraDeg = 0
): void {
  const separacionAro = 4.5 * factorTrazo;
  const radioExterior = radio + separacionAro;
  const azimutSeguro = Number.isFinite(azimutCamaraDeg) ? azimutCamaraDeg : 0;
  const colorAroExterior =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.48)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.38)';
  const colorMarcaFina =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.5)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.52)'
        : 'rgba(125, 211, 252, 0.45)';
  const colorMarcaDestacada =
    tema === 'rojo' ? '#ef4444' : tema === 'claro' ? '#0c4a6e' : paleta.horizonLine;

  ctx.save();

  // Segundo anillo concéntrico exterior de instrumento óptico
  ctx.beginPath();
  ctx.arc(cx, cy, radioExterior, 0, Math.PI * 2);
  ctx.lineWidth = 1 * factorTrazo;
  ctx.strokeStyle = colorAroExterior;
  ctx.stroke();

  // Marcas finas cada 15° (excluyendo múltiplos de 45°) sincronizadas con la rotación 2D
  ctx.beginPath();
  for (let az = 0; az < 360; az += 15) {
    if (az % 45 === 0) continue;
    const rad = ((az - azimutSeguro) * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const rFin = radioExterior + 2.6 * factorTrazo;
    ctx.moveTo(cx - radio * sinA, cy - radio * cosA);
    ctx.lineTo(cx - rFin * sinA, cy - rFin * cosA);
  }
  ctx.lineWidth = 0.9 * factorTrazo;
  ctx.strokeStyle = colorMarcaFina;
  ctx.stroke();

  // Marcas destacadas cada 45° y 90° sincronizadas con la rotación 2D
  ctx.beginPath();
  for (let az = 0; az < 360; az += 45) {
    const rad = ((az - azimutSeguro) * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const esPrincipal = az % 90 === 0;
    const rInicio = radio - (esPrincipal ? 2.5 : 1.2) * factorTrazo;
    const rFin = radioExterior + (esPrincipal ? 5.2 : 3.6) * factorTrazo;
    ctx.moveTo(cx - rInicio * sinA, cy - rInicio * cosA);
    ctx.lineTo(cx - rFin * sinA, cy - rFin * cosA);
  }
  ctx.lineWidth = 1.5 * factorTrazo;
  ctx.strokeStyle = colorMarcaDestacada;
  ctx.stroke();

  ctx.restore();
}

export function dibujarBaseMapa2D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  incluirBajoHorizonte = false,
  nivelZoom = 1,
  estadoCrepusculo?: EstadoCrepusculoBoveda
): void {
  const { centroX: cx, centroY: cy, radioHorizonte: radio } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);

  ctx.fillStyle = paleta.background;
  ctx.fillRect(0, 0, ancho, alto);
  dibujarHaloAtmosferico(ctx, cx, cy, radio, tema);

  const paletaCrepusculo =
    tema === 'oscuro' ? calcularPaletaCrepusculoOscuro(estadoCrepusculo) : null;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radio);
  if (tema === 'claro') {
    if (incluirBajoHorizonte) {
      grad.addColorStop(0, '#d5e6fb');
      grad.addColorStop(0.45, '#edf5ff');
      grad.addColorStop(0.52, '#d4e4f7');
      grad.addColorStop(1, '#c4d9f2');
    } else {
      grad.addColorStop(0, '#d5e6fb');
      grad.addColorStop(0.56, paleta.domeSurface);
      grad.addColorStop(0.88, '#eef6ff');
      grad.addColorStop(1, '#c6dff9');
    }
  } else if (tema === 'rojo') {
    if (incluirBajoHorizonte) {
      grad.addColorStop(0, '#000000');
      grad.addColorStop(0.38, '#090000');
      grad.addColorStop(0.49, '#240303');
      grad.addColorStop(0.53, '#080000');
      grad.addColorStop(1, '#000000');
    } else {
      grad.addColorStop(0, '#000000');
      grad.addColorStop(0.56, '#090000');
      grad.addColorStop(0.86, '#1a0202');
      grad.addColorStop(1, '#2f0505');
    }
  } else if (incluirBajoHorizonte && paletaCrepusculo) {
    grad.addColorStop(0, paletaCrepusculo.cenit);
    grad.addColorStop(0.36, paletaCrepusculo.medio);
    grad.addColorStop(0.49, paletaCrepusculo.horizonte);
    grad.addColorStop(0.52, '#070e1f');
    grad.addColorStop(1, '#04070f');
  } else if (paletaCrepusculo) {
    grad.addColorStop(0, paletaCrepusculo.cenit);
    grad.addColorStop(0.48, paletaCrepusculo.medio);
    grad.addColorStop(0.82, paletaCrepusculo.bajo);
    grad.addColorStop(0.94, paletaCrepusculo.horizonte);
    grad.addColorStop(1, paletaCrepusculo.borde);
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  if (paletaCrepusculo && estadoCrepusculo) {
    dibujarResplandorCrepuscularSolar(
      ctx,
      parametros,
      tema,
      estadoCrepusculo,
      paletaCrepusculo.intensidadCalida,
      radio * 0.72,
      true
    );
  }

  // Aro principal del horizonte con resplandor atmosférico controlado (elemento singular)
  ctx.save();
  ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
  ctx.shadowBlur = tema === 'claro' ? 6 : 12;
  ctx.lineWidth = (incluirBajoHorizonte ? 1.35 : 2) * factorTrazo;
  ctx.strokeStyle = incluirBajoHorizonte ? paleta.gridPrimary : paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  const azimutCamaraSeguro = Number.isFinite(parametros.azimutCamaraDeg)
    ? parametros.azimutCamaraDeg
    : 0;
  dibujarAnilloAzimutal2D(ctx, cx, cy, radio, paleta, tema, factorTrazo, azimutCamaraSeguro);

  if (incluirBajoHorizonte) {
    // Línea sólida del horizonte real (altitud = 0°) a mitad de radio en vista de esfera completa
    ctx.save();
    ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
    ctx.shadowBlur = tema === 'claro' ? 4 : 9;
    ctx.beginPath();
    ctx.arc(cx, cy, radio * 0.5, 0, Math.PI * 2);
    ctx.lineWidth = 2 * factorTrazo;
    ctx.strokeStyle = paleta.horizonLine;
    ctx.stroke();
    ctx.restore();
  }

  // Círculos concéntricos ultra-tenues de elevación (30° y 60° + negativos bajo horizonte)
  ctx.strokeStyle =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.24)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.24)'
        : 'rgba(125, 211, 252, 0.18)';
  ctx.lineWidth = (tema === 'claro' ? 0.95 : 0.85) * factorTrazo;
  ctx.setLineDash([4 * factorTrazo, 4 * factorTrazo]);

  const anillos = incluirBajoHorizonte
    ? ANILLOS_ALTITUD_2D_CON_BAJO_HORIZONTE
    : ANILLOS_ALTITUD_2D_SOBRE_HORIZONTE;
  const divisorAnillos = incluirBajoHorizonte ? 180 : 90;
  for (const alt of anillos) {
    const rAnillo = radio * ((90 - alt) / divisorAnillos);
    ctx.beginPath();
    ctx.arc(cx, cy, rAnillo, 0, Math.PI * 2);
    ctx.stroke();
  }

  const anguloMeridianoRad = (-azimutCamaraSeguro * Math.PI) / 180;
  const sinMer = Math.sin(anguloMeridianoRad);
  const cosMer = Math.cos(anguloMeridianoRad);
  ctx.strokeStyle = paleta.gridSecondary;
  ctx.beginPath();
  ctx.moveTo(cx - radio * sinMer, cy - radio * cosMer);
  ctx.lineTo(cx + radio * sinMer, cy + radio * cosMer);
  ctx.moveTo(cx - radio * cosMer, cy + radio * sinMer);
  ctx.lineTo(cx + radio * cosMer, cy - radio * sinMer);
  ctx.stroke();
  ctx.setLineDash([]);

  // Etiquetas tabulares discretas de elevación (30°, 60°) sincronizadas con zoom y encuadre
  ctx.save();
  const tamanoEtiquetaAlt = (9.2 * escalaFuente).toFixed(2);
  ctx.font = `500 ${tamanoEtiquetaAlt}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  const colorEtiquetaAlt =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.56)'
      : tema === 'claro'
        ? 'rgba(12, 74, 110, 0.58)'
        : 'rgba(148, 163, 184, 0.58)';
  for (const alt of ANILLOS_ALTITUD_2D_SOBRE_HORIZONTE) {
    const posEtiqueta = proyectarCoordenadasHorizontalesBase(alt, azimutCamaraSeguro, parametros);
    ctx.fillStyle = colorEtiquetaAlt;
    ctx.fillText(
      `${alt}°`,
      posEtiqueta.x + 4 * escalaFuente,
      posEtiqueta.y - 2.5 * escalaFuente
    );
  }
  ctx.restore();

  ctx.font = `bold ${tamanoCardinal}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const parametrosCardinales: ParametrosProyeccionBoveda = {
    ...parametros,
    incluirBajoHorizonte: false,
  };
  for (const { label, az, destacar } of CARDINALES) {
    const pos = proyectarCoordenadasHorizontalesBase(-7, az, parametrosCardinales);
    const colorTexto = destacar ? paleta.highlightAccent : paleta.labelText;
    if (tema === 'claro') {
      dibujarTextoConHalo(
        ctx,
        label,
        pos.x,
        pos.y,
        colorTexto,
        paleta.labelHalo,
        3.2 * escalaFuente
      );
    } else {
      ctx.fillStyle = colorTexto;
      ctx.fillText(label, pos.x, pos.y);
    }
  }
}

export function dibujarBaseMapa3D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1,
  estadoCrepusculo?: EstadoCrepusculoBoveda
): void {
  const { centroX: cx, centroY: cy, azimutCamaraDeg } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);
  const radioAtmosfera = Math.max(ancho, alto) * 0.56;

  ctx.fillStyle = paleta.background;
  ctx.fillRect(0, 0, ancho, alto);

  const paletaCrepusculo =
    tema === 'oscuro' ? calcularPaletaCrepusculoOscuro(estadoCrepusculo) : null;

  // Gradiente radial desde el cenit profundo hacia un resplandor atmosférico tenue en el horizonte
  const cenit = proyectarCoordenadasHorizontalesBase(90, azimutCamaraDeg, parametros);
  const gradCupula = ctx.createRadialGradient(cenit.x, cenit.y, 6, cx, cy, radioAtmosfera);
  if (tema === 'claro') {
    gradCupula.addColorStop(0, '#d5e6fb');
    gradCupula.addColorStop(0.52, paleta.domeSurface);
    gradCupula.addColorStop(0.82, '#eef6ff');
    gradCupula.addColorStop(1, paleta.background);
  } else if (tema === 'rojo') {
    gradCupula.addColorStop(0, '#000000');
    gradCupula.addColorStop(0.54, '#0a0000');
    gradCupula.addColorStop(0.82, '#240303');
    gradCupula.addColorStop(1, '#000000');
  } else if (paletaCrepusculo) {
    gradCupula.addColorStop(0, paletaCrepusculo.cenit);
    gradCupula.addColorStop(0.46, paletaCrepusculo.medio);
    gradCupula.addColorStop(0.76, paletaCrepusculo.horizonte);
    gradCupula.addColorStop(0.88, paletaCrepusculo.borde);
    gradCupula.addColorStop(1, paleta.background);
  }
  ctx.fillStyle = gradCupula;
  ctx.fillRect(0, 0, ancho, alto);

  if (paletaCrepusculo && estadoCrepusculo) {
    dibujarResplandorCrepuscularSolar(
      ctx,
      parametros,
      tema,
      estadoCrepusculo,
      paletaCrepusculo.intensidadCalida,
      radioAtmosfera * 0.62,
      false
    );
  }

  // Plano del horizonte (alt = 0°) con doble anillo graduado y resplandor controlado
  ctx.beginPath();
  const pasos = 72;
  for (let i = 0; i <= pasos; i++) {
    const az = (i / pasos) * 360;
    const p = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  if (tema === 'claro') {
    ctx.save();
    ctx.globalAlpha = paleta.domeOpacity;
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.restore();
  } else {
    const centroHorizonte = proyectarCoordenadasHorizontalesBase(0, azimutCamaraDeg, {
      ...parametros,
      factorRadio: 0,
    });
    const gradHorizonte = ctx.createRadialGradient(
      centroHorizonte.x,
      centroHorizonte.y,
      4,
      centroHorizonte.x,
      centroHorizonte.y,
      parametros.radioHorizonte
    );
    if (tema === 'rojo') {
      gradHorizonte.addColorStop(0, 'rgba(14, 0, 0, 0.72)');
      gradHorizonte.addColorStop(0.78, 'rgba(28, 2, 2, 0.62)');
      gradHorizonte.addColorStop(1, 'rgba(48, 6, 6, 0.56)');
    } else {
      gradHorizonte.addColorStop(0, 'rgba(6, 13, 28, 0.74)');
      gradHorizonte.addColorStop(0.75, 'rgba(11, 24, 48, 0.64)');
      gradHorizonte.addColorStop(1, 'rgba(22, 52, 92, 0.54)');
    }
    ctx.fillStyle = gradHorizonte;
    ctx.fill();
  }

  ctx.save();
  ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
  ctx.shadowBlur = tema === 'claro' ? 5 : 11;
  ctx.lineWidth = (tema === 'claro' ? 2 : 1.9) * factorTrazo;
  ctx.strokeStyle = paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  // Segundo anillo exterior calibrado en el plano del horizonte 3D
  const parametrosAroExterior: ParametrosProyeccionBoveda = {
    ...parametros,
    factorRadio: 1.038,
  };
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= pasos; i++) {
    const az = (i / pasos) * 360;
    const p = proyectarCoordenadasHorizontalesBase(0, az, parametrosAroExterior);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.lineWidth = 1 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.48)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.36)';
  ctx.stroke();

  // Marcas radiales finas cada 15° y destacadas cada 45°/90° en el perímetro 3D
  const parametrosMarca15: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.045 };
  const parametrosMarca45: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.058 };
  const parametrosMarca90: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.072 };

  ctx.beginPath();
  for (let az = 0; az < 360; az += 15) {
    if (az % 45 === 0) continue;
    const p0 = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    const p1 = proyectarCoordenadasHorizontalesBase(0, az, parametrosMarca15);
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
  }
  ctx.lineWidth = 0.9 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.5)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.5)'
        : 'rgba(125, 211, 252, 0.45)';
  ctx.stroke();

  ctx.beginPath();
  for (let az = 0; az < 360; az += 45) {
    const p0 = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    const p1 = proyectarCoordenadasHorizontalesBase(
      0,
      az,
      az % 90 === 0 ? parametrosMarca90 : parametrosMarca45
    );
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
  }
  ctx.lineWidth = 1.45 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo' ? '#ef4444' : tema === 'claro' ? '#0c4a6e' : paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  // Anillos de altitud 30° y 60° en 3D
  ctx.strokeStyle = paleta.gridPrimary;
  ctx.lineWidth = (tema === 'claro' ? 1.15 : 1) * factorTrazo;
  ctx.setLineDash([4 * factorTrazo, 4 * factorTrazo]);

  for (const alt of [30, 60]) {
    ctx.beginPath();
    for (let i = 0; i <= pasos; i++) {
      const az = (i / pasos) * 360;
      const p = proyectarCoordenadasHorizontalesBase(alt, az, parametros);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // Meridianos principales (N-S y E-O) sobre la cúpula
  ctx.strokeStyle = paleta.gridSecondary;
  for (const azBase of [0, 90]) {
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const ang = (i / 36) * 180;
      const alt = ang <= 90 ? ang : 180 - ang;
      const az = ang <= 90 ? azBase : azBase + 180;
      const p = proyectarCoordenadasHorizontalesBase(alt, az, parametros);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Puntos cardinales en el perímetro del horizonte 3D
  ctx.font = `bold ${tamanoCardinal}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const parametrosCardinales: ParametrosProyeccionBoveda = {
    ...parametros,
    factorRadio: 1.12,
  };
  for (const { label, az, destacar } of CARDINALES) {
    const p = proyectarCoordenadasHorizontalesBase(0, az, parametrosCardinales);
    const profundidad = p.profundidad ?? 0;
    const alpha =
      tema === 'claro'
        ? Math.max(0.75, Math.min(1, 0.85 + profundidad * 0.2))
        : Math.max(0.45, Math.min(1, 0.72 + profundidad * 0.3));
    const colorTexto = destacar ? paleta.highlightAccent : paleta.labelText;
    ctx.globalAlpha = alpha;
    if (tema === 'claro') {
      dibujarTextoConHalo(
        ctx,
        label,
        p.x,
        p.y,
        colorTexto,
        paleta.labelHalo,
        3.2 * escalaFuente
      );
    } else {
      ctx.fillStyle = colorTexto;
      ctx.fillText(label, p.x, p.y);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * Dibuja una bruma galáctica difusa de la Vía Láctea mediante una cadena de gradientes radiales
 * suaves (`createRadialGradient`) interpolados sobre la polilínea ecuatorial galáctica (J2000) y
 * proyectados con `proyectarCoordenadasHorizontales`.
 * Atenúa gradualmente la opacidad cerca del horizonte (`alt > 4°`) y recorta siempre al interior
 * de la bóveda (`ctx.clip()`) para evitar bordes duros y preservar el sellado en Filtro Rojo.
 */
export function dibujarViaLacteaSutil(
  ctx: CanvasRenderingContext2D,
  nodosHorizontales: readonly PuntoHorizontal[],
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  nivelZoom = 1
): void {
  if (nodosHorizontales.length < 2 || !(parametros.radioHorizonte > 0)) return;

  // Comprobación rápida sin asignar memoria: si ningún nodo supera 4°, no hay bruma visible
  let hayTramoVisible = false;
  for (let i = 0; i < nodosHorizontales.length; i++) {
    if (nodosHorizontales[i].altitud > ALTITUD_MINIMA_VIA_LACTEA_DEG) {
      hayTramoVisible = true;
      break;
    }
  }
  if (!hayTramoVisible) return;

  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: false,
  };

  const rgb =
    tema === 'rojo'
      ? '185, 28, 28'
      : tema === 'claro'
        ? '71, 85, 105'
        : '165, 195, 235';
  const escalaTema = tema === 'claro' ? 0.7 : 1;
  const factorZoom = 1 / Math.pow(Math.max(1, nivelZoom), 0.2);
  const radioBase = parametros.radioHorizonte * 0.16 * factorZoom;

  ctx.save();

  // Recorte estricto al interior de la bóveda del horizonte para evitar desbordes
  ctx.beginPath();
  if (parametros.modo === '2d') {
    const radioHorizonteReal = parametros.incluirBajoHorizonte
      ? parametros.radioHorizonte * 0.5
      : parametros.radioHorizonte;
    ctx.arc(parametros.centroX, parametros.centroY, radioHorizonteReal, 0, Math.PI * 2);
  } else {
    const pasosHorizonte = 24;
    for (let i = 0; i <= pasosHorizonte; i++) {
      const az = parametros.azimutCamaraDeg + 90 + (i / pasosHorizonte) * 180;
      const p = proyectarCoordenadasHorizontalesBase(0, az, parametrosEnLienzo);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    const radioLimbo3D =
      parametros.radioHorizonte * FACTOR_RADIO_BOVEDA_3D * FACTOR_LIMBO_ESFERA_3D;
    const baseY = calcularBaseY3D(
      parametros.centroY,
      parametros.radioHorizonte,
      parametros.altitudCamaraDeg
    );
    ctx.arc(parametros.centroX, baseY, radioLimbo3D, 0, Math.PI, true);
    ctx.closePath();
  }
  ctx.clip();

  ctx.globalAlpha = 1;

  for (let i = 0; i < nodosHorizontales.length - 1; i++) {
    const desde = nodosHorizontales[i];
    const hasta = nodosHorizontales[i + 1];
    if (
      desde.altitud <= ALTITUD_MINIMA_VIA_LACTEA_DEG &&
      hasta.altitud <= ALTITUD_MINIMA_VIA_LACTEA_DEG
    ) {
      continue;
    }

    const deltaAz = ((hasta.acimut - desde.acimut + 540) % 360) - 180;
    for (let paso = 0; paso < SUBDIVISIONES_VIA_LACTEA; paso++) {
      const t = paso / SUBDIVISIONES_VIA_LACTEA;
      const altitudDeg = desde.altitud + (hasta.altitud - desde.altitud) * t;
      if (altitudDeg <= ALTITUD_MINIMA_VIA_LACTEA_DEG) continue;

      const factorHorizonte = Math.max(
        0,
        Math.min(1, (altitudDeg - ALTITUD_MINIMA_VIA_LACTEA_DEG) / RANGO_ATENUACION_HORIZONTE_DEG)
      );
      if (factorHorizonte <= 0) continue;

      const acimutDeg = (((desde.acimut + deltaAz * t) % 360) + 360) % 360;
      const punto = proyectarCoordenadasHorizontales(altitudDeg, acimutDeg, parametrosEnLienzo);
      if (!punto.visible || !Number.isFinite(punto.x) || !Number.isFinite(punto.y)) continue;

      const escalaPerspectiva =
        parametros.modo === '3d'
          ? Math.max(0.75, Math.min(1.25, punto.escala ?? 1))
          : 1;
      const radio = radioBase * escalaPerspectiva;
      const alfaCentro = OPACIDAD_MAXIMA_VIA_LACTEA * factorHorizonte * escalaTema;
      const alfaMedio = 0.009 * factorHorizonte * escalaTema;

      const grad = ctx.createRadialGradient(punto.x, punto.y, 0, punto.x, punto.y, radio);
      grad.addColorStop(0, `rgba(${rgb}, ${alfaCentro.toFixed(4)})`);
      grad.addColorStop(0.5, `rgba(${rgb}, ${alfaMedio.toFixed(4)})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);

      ctx.beginPath();
      ctx.arc(punto.x, punto.y, radio, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  ctx.restore();
}

export function dibujarConstelaciones(
  ctx: CanvasRenderingContext2D,
  constelaciones: ConstelacionCalculada[],
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  interactivasConstelacion: ConstelacionInteractiva[],
  soloPorEncimaHorizonte: boolean,
  destacada = false,
  nivelZoom = 1,
  constelacionesMapaOut?: ConstelacionInteractivaMapa[],
  messierPorConstelacion?: ReadonlyMap<
    string,
    ReadonlyArray<{ id: string; nombre: string; magnitud: number }>
  >
): EtiquetaPendiente[] {
  const etiquetas: EtiquetaPendiente[] = [];
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteConst = ((destacada ? 12 : 9) * escalaFuente).toFixed(2);

  ctx.save();
  ctx.strokeStyle = destacada
    ? tema === 'rojo'
      ? '#ef4444'
      : paleta.highlightAccent
    : paleta.constellationLine;
  ctx.lineWidth =
    (destacada ? (tema === 'claro' ? 2.4 : 2.1) : tema === 'claro' ? 1.25 : 1.0) *
    factorTrazo;
  ctx.lineCap = 'round';

  for (const constelacion of constelaciones) {
    const segmentos2D: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    let sumaX = 0;
    let sumaY = 0;
    let conteoPuntos = 0;

    for (const segmento of constelacion.segmentos) {
      let desde = segmento.desde;
      let hasta = segmento.hasta;
      let esBajoHorizonte = false;

      if (soloPorEncimaHorizonte) {
        const recortado = recortarSegmentoAlHorizonte(desde, hasta);
        if (!recortado) continue;
        desde = recortado.desde;
        hasta = recortado.hasta;
      } else {
        esBajoHorizonte = desde.altitud < 0 || hasta.altitud < 0;
      }

      const p1 = proyectarFn(desde.altitud, desde.acimut);
      const p2 = proyectarFn(hasta.altitud, hasta.acimut);

      ctx.globalAlpha = esBajoHorizonte ? (destacada ? 0.55 : 0.4) : 1;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      segmentos2D.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
      sumaX += p1.x + p2.x;
      sumaY += p1.y + p2.y;
      conteoPuntos += 2;
    }

    ctx.globalAlpha = 1;

    if (segmentos2D.length > 0) {
      const posCentro =
        !soloPorEncimaHorizonte || constelacion.centroAltitud >= 0
          ? proyectarFn(constelacion.centroAltitud, constelacion.centroAcimut)
          : { x: sumaX / conteoPuntos, y: sumaY / conteoPuntos };

      interactivasConstelacion.push({
        codigo: constelacion.codigo,
        nombreEs: constelacion.nombreEs,
        nombreLatin: constelacion.nombreLatin,
        centroAltitud: constelacion.centroAltitud,
        centroAcimut: constelacion.centroAcimut,
        xCentro: posCentro.x,
        yCentro: posCentro.y,
        segmentos2D,
      });

      if (constelacionesMapaOut && constelacion.centroAltitud > 6) {
        constelacionesMapaOut.push({
          id: constelacion.codigo,
          nombre: constelacion.nombreEs,
          codigoIAU: constelacion.codigo,
          xEtiqueta: posCentro.x,
          yEtiqueta: posCentro.y,
          azimutCentroDeg: constelacion.centroAcimut,
          altitudCentroDeg: constelacion.centroAltitud,
          objetosMessierVisibles: messierPorConstelacion?.get(constelacion.codigo) ?? [],
        });
      }

      if (destacada || (!soloPorEncimaHorizonte || constelacion.centroAltitud >= 5)) {
        etiquetas.push({
          texto: constelacion.nombreEs,
          x: posCentro.x,
          y: posCentro.y,
          color: destacada
            ? tema === 'rojo'
              ? '#ef4444'
              : paleta.highlightAccent
            : tema === 'claro'
              ? '#1e3a8a'
              : paleta.labelText,
          fuente: destacada
            ? `bold ${tamanoFuenteConst}px system-ui, sans-serif`
            : tema === 'claro'
              ? `600 ${tamanoFuenteConst}px system-ui, sans-serif`
              : `${tamanoFuenteConst}px system-ui, sans-serif`,
          alineacion: 'center',
          altura: (destacada ? 12 : 9) * escalaFuente,
        });
      }
    }
  }

  ctx.restore();
  return etiquetas;
}

/**
 * Resalta una constelación seleccionada sobre el lienzo con halo suave en sus aristas IAU,
 * trazo de mayor intensidad y nodos destacados en sus vértices estelares,
 * respetando el recorte al horizonte (`alt = 0°`) y el sellado rojo en `tema === 'rojo'`.
 */
export function dibujarConstelacionResaltada(
  ctx: CanvasRenderingContext2D,
  constelacion: ConstelacionCalculada,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente | null {
  if (constelacion.segmentos.length === 0) return null;

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuente = (12.5 * escalaFuente).toFixed(2);

  const colores =
    tema === 'rojo'
      ? {
          haloLinea: 'rgba(220, 38, 38, 0.34)',
          linea: '#ef4444',
          sombra: 'rgba(220, 38, 38, 0.72)',
          haloNodo: 'rgba(220, 38, 38, 0.32)',
          nodo: '#ef4444',
          bordeNodo: '#991b1b',
          etiqueta: '#ef4444',
        }
      : tema === 'claro'
        ? {
            haloLinea: 'rgba(2, 132, 199, 0.24)',
            linea: '#0369a1',
            sombra: 'rgba(2, 132, 199, 0.34)',
            haloNodo: 'rgba(2, 132, 199, 0.24)',
            nodo: '#0c4a6e',
            bordeNodo: '#0284c7',
            etiqueta: '#0c4a6e',
          }
        : {
            haloLinea: 'rgba(56, 189, 248, 0.32)',
            linea: '#7dd3fc',
            sombra: 'rgba(56, 189, 248, 0.65)',
            haloNodo: 'rgba(56, 189, 248, 0.32)',
            nodo: '#e0f2fe',
            bordeNodo: paleta.highlightAccent,
            etiqueta: '#7dd3fc',
          };

  const segmentosProyectados: Array<{
    p1: PuntoProyectado;
    p2: PuntoProyectado;
    bajoHorizonte: boolean;
  }> = [];
  const verticesUnicos = new Map<string, { x: number; y: number; bajoHorizonte: boolean }>();

  const registrarVertice = (punto: PuntoHorizontal, proyectado: PuntoProyectado) => {
    if (soloPorEncimaHorizonte && punto.altitud < 0) return;
    const clave = `${Math.round(proyectado.x * 2)}:${Math.round(proyectado.y * 2)}`;
    if (!verticesUnicos.has(clave)) {
      verticesUnicos.set(clave, {
        x: proyectado.x,
        y: proyectado.y,
        bajoHorizonte: punto.altitud < 0,
      });
    }
  };

  let sumaX = 0;
  let sumaY = 0;
  let conteoPuntos = 0;

  for (const segmento of constelacion.segmentos) {
    let desde = segmento.desde;
    let hasta = segmento.hasta;
    let bajoHorizonte = false;

    if (soloPorEncimaHorizonte) {
      const recortado = recortarSegmentoAlHorizonte(desde, hasta);
      if (!recortado) continue;
      desde = recortado.desde;
      hasta = recortado.hasta;
    } else {
      bajoHorizonte = desde.altitud < 0 || hasta.altitud < 0;
    }

    const p1 = proyectarFn(desde.altitud, desde.acimut);
    const p2 = proyectarFn(hasta.altitud, hasta.acimut);

    segmentosProyectados.push({ p1, p2, bajoHorizonte });
    sumaX += p1.x + p2.x;
    sumaY += p1.y + p2.y;
    conteoPuntos += 2;

    if (!soloPorEncimaHorizonte || segmento.desde.altitud >= 0) {
      registrarVertice(desde, p1);
    }
    if (!soloPorEncimaHorizonte || segmento.hasta.altitud >= 0) {
      registrarVertice(hasta, p2);
    }
  }

  if (segmentosProyectados.length === 0) return null;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pasada 1: halo suave envolvente de las aristas IAU
  ctx.strokeStyle = colores.haloLinea;
  ctx.lineWidth = 5.4 * factorTrazo;
  for (const seg of segmentosProyectados) {
    ctx.globalAlpha = seg.bajoHorizonte ? 0.35 : 0.9;
    ctx.beginPath();
    ctx.moveTo(seg.p1.x, seg.p1.y);
    ctx.lineTo(seg.p2.x, seg.p2.y);
    ctx.stroke();
  }

  // Pasada 2: trazos principales resaltados
  ctx.strokeStyle = colores.linea;
  ctx.lineWidth = (tema === 'claro' ? 2.4 : 2.15) * factorTrazo;
  ctx.shadowColor = colores.sombra;
  ctx.shadowBlur = tema === 'claro' ? 4 : 9;
  for (const seg of segmentosProyectados) {
    ctx.globalAlpha = seg.bajoHorizonte ? 0.52 : 1;
    ctx.beginPath();
    ctx.moveTo(seg.p1.x, seg.p1.y);
    ctx.lineTo(seg.p2.x, seg.p2.y);
    ctx.stroke();
  }

  // Pasada 3: nodos destacados en vértices estelares
  ctx.shadowBlur = 0;
  for (const vertice of verticesUnicos.values()) {
    ctx.globalAlpha = vertice.bajoHorizonte ? 0.45 : 0.95;

    ctx.beginPath();
    ctx.arc(vertice.x, vertice.y, 5.2 * factorTrazo, 0, Math.PI * 2);
    ctx.fillStyle = colores.haloNodo;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(vertice.x, vertice.y, 2.5 * factorTrazo, 0, Math.PI * 2);
    ctx.fillStyle = colores.nodo;
    ctx.fill();
    ctx.lineWidth = 1 * factorTrazo;
    ctx.strokeStyle = colores.bordeNodo;
    ctx.stroke();
  }

  ctx.restore();

  const posCentro =
    !soloPorEncimaHorizonte || constelacion.centroAltitud >= 0
      ? proyectarFn(constelacion.centroAltitud, constelacion.centroAcimut)
      : { x: sumaX / conteoPuntos, y: sumaY / conteoPuntos };

  return {
    texto: `${constelacion.nombreEs} (${constelacion.codigo})`,
    x: posCentro.x,
    y: posCentro.y,
    color: colores.etiqueta,
    fuente: `bold ${tamanoFuente}px system-ui, sans-serif`,
    alineacion: 'center',
    altura: 13 * escalaFuente,
    sombraContraste: true,
  };
}

/** Segmento de ruta de star-hopping ya transformado a coordenadas horizontales para el instante activo. */
export interface PasoStarHoppingHorizontal {
  readonly paso: PasoStarHopping;
  readonly desde: PuntoHorizontal;
  readonly hasta: PuntoHorizontal;
}

/**
 * Transforma los pasos ecuatoriales J2000 de una `RutaStarHopping` a coordenadas horizontales
 * delegando la conversión y precesión a `equatorialToHorizontal` (`astronomy-engine`).
 */
export function convertirRutaStarHoppingAHorizontal(
  ruta: RutaStarHopping,
  latitud: number,
  longitud: number,
  fecha: Date
): PasoStarHoppingHorizontal[] {
  if (
    ruta.pasos.length === 0 ||
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud) ||
    !(fecha instanceof Date) ||
    Number.isNaN(fecha.getTime())
  ) {
    return [];
  }

  const observador = { latitude: latitud, longitude: longitud, date: fecha };
  return ruta.pasos.map((paso) => {
    const origen = equatorialToHorizontal(paso.raOrigenHoras, paso.decOrigenDeg, observador);
    const destino = equatorialToHorizontal(paso.raDestinoHoras, paso.decDestinoDeg, observador);
    return {
      paso,
      desde: { altitud: origen.altitudeDeg, acimut: origen.azimuthDeg },
      hasta: { altitud: destino.altitudeDeg, acimut: destino.azimuthDeg },
    };
  });
}

/**
 * Renderiza la ruta guiada de *star-hopping* sobre `<canvas>` proyectando sus pasos con
 * `proyectarCoordenadasHorizontales`:
 * - Aro guía alrededor de la estrella brillante de partida (`estrellaGuiaNombre`).
 * - Segmentos discontinuos (`setLineDash([6, 5])`) con punta de flecha direccional hacia el objetivo.
 * - Etiqueta tabular con la separación angular de cada salto (ej. `4.8°`) cuando `nivelZoom >= 1.1`
 *   o la ruta tiene pocos pasos.
 * En `tema === 'rojo'` emplea exclusivamente espectro rojo sobre negro puro.
 */
export function dibujarRutaStarHopping(
  ctx: CanvasRenderingContext2D,
  ruta: RutaStarHopping,
  pasosHorizontales: readonly PasoStarHoppingHorizontal[],
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  if (pasosHorizontales.length === 0 || !(parametros.radioHorizonte > 0)) return [];

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const mostrarGrados = nivelZoom >= 1.1 || pasosHorizontales.length <= 3;

  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: !soloPorEncimaHorizonte,
  };

  const colores =
    tema === 'rojo'
      ? {
          haloGuia: 'rgba(220, 38, 38, 0.26)',
          aroGuia: '#ef4444',
          linea: 'rgba(239, 68, 68, 0.92)',
          flecha: '#ef4444',
          puente: '#dc2626',
          etiquetaFondo: 'rgba(0, 0, 0, 0.9)',
          etiquetaBorde: 'rgba(153, 27, 27, 0.92)',
          etiquetaTexto: '#ef4444',
        }
      : tema === 'claro'
        ? {
            haloGuia: 'rgba(217, 119, 6, 0.2)',
            aroGuia: '#b45309',
            linea: 'rgba(180, 83, 9, 0.9)',
            flecha: '#92400e',
            puente: '#b45309',
            etiquetaFondo: 'rgba(255, 251, 235, 0.94)',
            etiquetaBorde: 'rgba(180, 83, 9, 0.48)',
            etiquetaTexto: '#78350f',
          }
        : {
            haloGuia: 'rgba(251, 191, 36, 0.24)',
            aroGuia: '#fbbf24',
            linea: 'rgba(251, 191, 36, 0.88)',
            flecha: '#fde68a',
            puente: '#fbbf24',
            etiquetaFondo: 'rgba(2, 6, 23, 0.88)',
            etiquetaBorde: 'rgba(251, 191, 36, 0.48)',
            etiquetaTexto: '#fde68a',
          };

  const etiquetas: EtiquetaPendiente[] = [];
  const dashBase = [6 * factorTrazo, 5 * factorTrazo];

  ctx.save();

  // Aro guía alrededor de la estrella brillante de partida
  const primerPaso = pasosHorizontales[0];
  if (primerPaso && (!soloPorEncimaHorizonte || primerPaso.desde.altitud >= 0)) {
    const posGuia = proyectarCoordenadasHorizontales(
      primerPaso.desde.altitud,
      primerPaso.desde.acimut,
      parametrosEnLienzo
    );
    if (posGuia.visible && Number.isFinite(posGuia.x) && Number.isFinite(posGuia.y)) {
      const radioGuia = 10.5 * factorTrazo;
      ctx.globalAlpha = primerPaso.desde.altitud < 0 ? 0.45 : 1;

      ctx.beginPath();
      ctx.arc(posGuia.x, posGuia.y, radioGuia + 3.2 * factorTrazo, 0, Math.PI * 2);
      ctx.fillStyle = colores.haloGuia;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(posGuia.x, posGuia.y, radioGuia, 0, Math.PI * 2);
      ctx.lineWidth = 1.65 * factorTrazo;
      ctx.strokeStyle = colores.aroGuia;
      ctx.stroke();

      etiquetas.push({
        texto: `${ruta.estrellaGuiaNombre} (guía)`,
        x: posGuia.x + radioGuia + 4 * escalaFuente,
        y: posGuia.y - 3 * escalaFuente,
        color: colores.etiquetaTexto,
        fuente: `600 ${(10.5 * escalaFuente).toFixed(2)}px system-ui, sans-serif`,
        alineacion: 'left',
        altura: 11 * escalaFuente,
        sombraContraste: true,
      });
    }
  }

  // Segmentos discontinuos, flechas direccionales, nodos puente y etiquetas de grados
  for (let i = 0; i < pasosHorizontales.length; i++) {
    const item = pasosHorizontales[i];
    let desde = item.desde;
    let hasta = item.hasta;
    let esBajoHorizonte = false;

    if (soloPorEncimaHorizonte) {
      const recortado = recortarSegmentoAlHorizonte(desde, hasta);
      if (!recortado) continue;
      desde = recortado.desde;
      hasta = recortado.hasta;
    } else {
      esBajoHorizonte = desde.altitud < 0 || hasta.altitud < 0;
    }

    const p1 = proyectarCoordenadasHorizontales(desde.altitud, desde.acimut, parametrosEnLienzo);
    const p2 = proyectarCoordenadasHorizontales(hasta.altitud, hasta.acimut, parametrosEnLienzo);
    if (
      !p1.visible ||
      !p2.visible ||
      !Number.isFinite(p1.x) ||
      !Number.isFinite(p1.y) ||
      !Number.isFinite(p2.x) ||
      !Number.isFinite(p2.y)
    ) {
      continue;
    }

    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const longitudPx = Math.hypot(dx, dy);
    if (longitudPx < 2) continue;

    ctx.globalAlpha = esBajoHorizonte ? 0.45 : 0.96;

    // Segmento discontinuo [6, 5]
    ctx.beginPath();
    ctx.setLineDash(dashBase);
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineWidth = 1.65 * factorTrazo;
    ctx.lineCap = 'round';
    ctx.strokeStyle = colores.linea;
    ctx.stroke();
    ctx.setLineDash([]);

    // Punta de flecha direccional sutil hacia el destino
    if (longitudPx >= 10 * factorTrazo) {
      const angulo = Math.atan2(dy, dx);
      const retroceso = Math.min(longitudPx * 0.25, 9 * factorTrazo);
      const puntaX = p2.x - Math.cos(angulo) * retroceso;
      const puntaY = p2.y - Math.sin(angulo) * retroceso;
      const largoAla = 6.5 * factorTrazo;
      const apertura = 0.46;

      ctx.beginPath();
      ctx.moveTo(
        puntaX - Math.cos(angulo - apertura) * largoAla,
        puntaY - Math.sin(angulo - apertura) * largoAla
      );
      ctx.lineTo(puntaX, puntaY);
      ctx.lineTo(
        puntaX - Math.cos(angulo + apertura) * largoAla,
        puntaY - Math.sin(angulo + apertura) * largoAla
      );
      ctx.lineWidth = 1.6 * factorTrazo;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = colores.flecha;
      ctx.stroke();
    }

    // Marcador discreto en estrellas puente intermedias
    const esUltimoPaso = i === pasosHorizontales.length - 1;
    if (!esUltimoPaso && (!soloPorEncimaHorizonte || item.hasta.altitud >= 0)) {
      ctx.beginPath();
      ctx.arc(p2.x, p2.y, 4.6 * factorTrazo, 0, Math.PI * 2);
      ctx.lineWidth = 1.3 * factorTrazo;
      ctx.strokeStyle = colores.puente;
      ctx.stroke();
    }

    // Etiqueta tabular compacta con la separación angular de cada salto (ej. "4.8°")
    if (mostrarGrados && longitudPx >= 12 * factorTrazo) {
      const textoGrados = `${item.paso.separacionAngularDeg.toFixed(1)}°`;
      const medioX = (p1.x + p2.x) / 2;
      const medioY = (p1.y + p2.y) / 2;
      const perpX = (-dy / longitudPx) * (10 * escalaFuente);
      const perpY = (dx / longitudPx) * (10 * escalaFuente);
      const ex = medioX + perpX;
      const ey = medioY + perpY;

      const tamanoPx = 9.5 * escalaFuente;
      ctx.font = `600 ${tamanoPx.toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const anchoTexto = ctx.measureText(textoGrados).width;
      const padX = 4 * escalaFuente;
      const altoCaja = 13 * escalaFuente;
      const anchoCaja = anchoTexto + padX * 2;

      const cajaX = ex - anchoCaja / 2;
      const cajaY = ey - altoCaja / 2;
      ctx.fillStyle = colores.etiquetaFondo;
      ctx.fillRect(cajaX, cajaY, anchoCaja, altoCaja);
      ctx.beginPath();
      ctx.moveTo(cajaX, cajaY);
      ctx.lineTo(cajaX + anchoCaja, cajaY);
      ctx.lineTo(cajaX + anchoCaja, cajaY + altoCaja);
      ctx.lineTo(cajaX, cajaY + altoCaja);
      ctx.closePath();
      ctx.lineWidth = 0.9 * factorTrazo;
      ctx.strokeStyle = colores.etiquetaBorde;
      ctx.stroke();

      ctx.fillStyle = colores.etiquetaTexto;
      ctx.fillText(textoGrados, ex, ey);
    }
  }

  ctx.setLineDash([]);
  ctx.restore();

  return etiquetas;
}

export function dibujarEstrellas(
  ctx: CanvasRenderingContext2D,
  estrellas: EstrellaCalculada[],
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  interactivos: ObjetoHover[],
  soloPorEncimaHorizonte: boolean,
  magnitudLimiteVisible?: number,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteEstrella = (11.5 * escalaFuente).toFixed(2);
  const magMaxEtiqueta = nivelZoom > 2.5 ? 4.0 : nivelZoom > 1.5 ? 3.2 : 2.1;
  const maxEtiquetas = nivelZoom > 2.5 ? 72 : nivelZoom > 1.5 ? 48 : 24;
  const factorRadioEstrella = 1 / Math.sqrt(nivelZoom);
  const limiteMagnitud =
    typeof magnitudLimiteVisible === 'number' && Number.isFinite(magnitudLimiteVisible)
      ? magnitudLimiteVisible
      : Number.POSITIVE_INFINITY;

  const visibles = estrellas
    .filter((est) => (!soloPorEncimaHorizonte || est.altitud >= 0) && est.magnitud <= limiteMagnitud)
    .map((est) => ({ pos: proyectarFn(est.altitud, est.acimut), data: est }))
    .sort((a, b) => a.pos.profundidad - b.pos.profundidad);

  const candidatasEtiquetas: { mag: number; etiqueta: EtiquetaPendiente }[] = [];

  for (const { pos, data } of visibles) {
    const tamanoBase = Math.max(1.0, 3.6 - data.magnitud * 0.62);
    const tamano =
      tamanoBase * Math.max(0.75, Math.min(1.25, pos.escala)) * factorRadioEstrella;
    const colorEstrella = obtenerColorEstrellaBV(
      data.indiceColorBV,
      tema,
      paleta.starDefault
    );
    const esBajoHorizonte = data.altitud < 0;

    ctx.save();
    if (esBajoHorizonte) {
      ctx.globalAlpha = 0.4;
    }

    // Difracción sutil y halo radial suave para estrellas brillantes (mag < 1.6)
    if (data.magnitud < 1.6) {
      const factorBrillo = Math.min(1, Math.max(0.35, (1.6 - data.magnitud) / 3.0));
      const radioHalo = tamano * (2.9 + factorBrillo * 1.45);
      const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, radioHalo);
      const rgbEstrella =
        tema === 'rojo'
          ? ''
          : hexARgbTriplet(colorEstrella, tema === 'claro' ? '15, 23, 42' : '248, 250, 252');
      if (tema === 'rojo') {
        const alfaCentro = (0.3 + factorBrillo * 0.14).toFixed(3);
        const alfaMedio = (0.12 + factorBrillo * 0.07).toFixed(3);
        const alfaBorde = (0.04 + factorBrillo * 0.03).toFixed(3);
        halo.addColorStop(0, `rgba(239, 68, 68, ${alfaCentro})`);
        halo.addColorStop(0.35, `rgba(220, 38, 38, ${alfaMedio})`);
        halo.addColorStop(0.7, `rgba(153, 27, 27, ${alfaBorde})`);
        halo.addColorStop(1, 'rgba(153, 27, 27, 0)');
      } else if (tema === 'claro') {
        const alfaCentro = (0.2 + factorBrillo * 0.12).toFixed(3);
        const alfaMedio = (0.08 + factorBrillo * 0.05).toFixed(3);
        halo.addColorStop(0, `rgba(${rgbEstrella}, ${alfaCentro})`);
        halo.addColorStop(0.42, `rgba(${rgbEstrella}, ${alfaMedio})`);
        halo.addColorStop(1, `rgba(${rgbEstrella}, 0)`);
      } else {
        const alfaCentro = (0.42 + factorBrillo * 0.22).toFixed(3);
        const alfaMedio = (0.18 + factorBrillo * 0.11).toFixed(3);
        const alfaBorde = (0.05 + factorBrillo * 0.04).toFixed(3);
        halo.addColorStop(0, `rgba(${rgbEstrella}, ${alfaCentro})`);
        halo.addColorStop(0.34, `rgba(${rgbEstrella}, ${alfaMedio})`);
        halo.addColorStop(0.68, `rgba(${rgbEstrella}, ${alfaBorde})`);
        halo.addColorStop(1, `rgba(${rgbEstrella}, 0)`);
      }
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radioHalo, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // 4 puntas de difracción finas con degradado transparente en los extremos para estrellas más brillantes (mag < 0.8)
      if (data.magnitud < 0.8) {
        const escalaZoomEspiga = 1 + Math.min(0.45, Math.max(0, nivelZoom - 1) * 0.12);
        const largoEspiga = tamano * (2.5 + factorBrillo * 1.35) * escalaZoomEspiga;
        const rgbDifraccion = tema === 'rojo' ? '239, 68, 68' : rgbEstrella;
        const alfaPico =
          tema === 'rojo'
            ? (0.42 + factorBrillo * 0.14).toFixed(3)
            : tema === 'claro'
              ? (0.28 + factorBrillo * 0.12).toFixed(3)
              : (0.48 + factorBrillo * 0.18).toFixed(3);
        const colorCentroEspiga = `rgba(${rgbDifraccion}, ${alfaPico})`;
        const colorExtremoEspiga = `rgba(${rgbDifraccion}, 0)`;

        ctx.lineCap = 'round';
        ctx.lineWidth = 0.75 * factorRadioEstrella;

        const soportaGradienteLineal = typeof ctx.createLinearGradient === 'function';

        // Eje horizontal (puntas izquierda y derecha)
        ctx.beginPath();
        ctx.moveTo(pos.x - largoEspiga, pos.y);
        ctx.lineTo(pos.x + largoEspiga, pos.y);
        if (soportaGradienteLineal) {
          const gradH = ctx.createLinearGradient(
            pos.x - largoEspiga,
            pos.y,
            pos.x + largoEspiga,
            pos.y
          );
          gradH.addColorStop(0, colorExtremoEspiga);
          gradH.addColorStop(0.5, colorCentroEspiga);
          gradH.addColorStop(1, colorExtremoEspiga);
          ctx.strokeStyle = gradH;
        } else {
          ctx.strokeStyle = colorCentroEspiga;
        }
        ctx.stroke();

        // Eje vertical (puntas superior e inferior)
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y - largoEspiga);
        ctx.lineTo(pos.x, pos.y + largoEspiga);
        if (soportaGradienteLineal) {
          const gradV = ctx.createLinearGradient(
            pos.x,
            pos.y - largoEspiga,
            pos.x,
            pos.y + largoEspiga
          );
          gradV.addColorStop(0, colorExtremoEspiga);
          gradV.addColorStop(0.5, colorCentroEspiga);
          gradV.addColorStop(1, colorExtremoEspiga);
          ctx.strokeStyle = gradV;
        } else {
          ctx.strokeStyle = colorCentroEspiga;
        }
        ctx.stroke();
      }
    }

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, tamano, 0, Math.PI * 2);
    ctx.fillStyle = colorEstrella;
    ctx.fill();

    // Núcleo estelar nítido en estrellas brillantes (solo en oscuro; en rojo se preserva espectro rojo puro)
    if (data.magnitud < 1.6 && tema === 'oscuro') {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, tamano * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      ctx.fill();
    }
    ctx.restore();

    if (data.nombre && data.magnitud <= magMaxEtiqueta) {
      candidatasEtiquetas.push({
        mag: data.magnitud,
        etiqueta: {
          texto: data.nombre,
          x: pos.x + tamano + 4 * escalaFuente,
          y: pos.y + 3 * escalaFuente,
          color: paleta.labelText,
          fuente:
            tema === 'claro'
              ? `600 ${tamanoFuenteEstrella}px system-ui, sans-serif`
              : `${tamanoFuenteEstrella}px system-ui, sans-serif`,
          alineacion: 'left',
          altura: 12 * escalaFuente,
        },
      });
    }

    const nombreVisible = data.nombre ?? data.id;
    interactivos.push({
      id: data.id,
      categoria: 'estrella',
      nombreCorto: nombreVisible,
      nombre: nombreVisible,
      subtitulo: data.nombre ? `Estrella (${data.id})` : `Estrella ${data.id}`,
      altitud: data.altitud,
      acimut: data.acimut,
      magnitud: data.magnitud,
      x: pos.x,
      y: pos.y,
    });
  }

  return candidatasEtiquetas
    .sort((a, b) => a.mag - b.mag)
    .slice(0, maxEtiquetas)
    .map((item) => item.etiqueta);
}

export function dibujarSimboloMessier(
  ctx: CanvasRenderingContext2D,
  tipo: TipoObjetoMessier,
  x: number,
  y: number,
  r: number,
  color: string,
  factorTrazo = 1
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3 * factorTrazo;

  if (tipo === 'Galaxia') {
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.15, r * 0.62, -0.45, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tipo === 'CumuloGlobular') {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    ctx.moveTo(x - r * 0.9, y);
    ctx.lineTo(x + r * 0.9, y);
    ctx.moveTo(x, y - r * 0.9);
    ctx.lineTo(x, y + r * 0.9);
    ctx.stroke();
  } else if (tipo === 'CumuloAbierto') {
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tipo === 'Nebulosa' || tipo === 'RemanenteSupernova') {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.95);
    ctx.lineTo(x + r * 0.9, y + r * 0.75);
    ctx.lineTo(x - r * 0.9, y + r * 0.75);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

export function dibujarMessier(
  ctx: CanvasRenderingContext2D,
  messier: MessierCalculado[],
  tema: TemaVisual,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  interactivos: ObjetoHover[],
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteMessier = (11 * escalaFuente).toFixed(2);
  const magMaxMessier = nivelZoom > 2.5 ? 11.0 : nivelZoom > 1.5 ? 9.5 : 8.0;
  const maxEtiquetasMessier = nivelZoom > 2.5 ? 90 : nivelZoom > 1.5 ? 55 : 28;
  const colorMessier =
    tema === 'rojo' ? '#dc2626' : tema === 'claro' ? '#047857' : '#34d399';
  const visibles = messier
    .filter((obj) => !soloPorEncimaHorizonte || obj.altitud >= 0)
    .sort((a, b) => a.magnitud - b.magnitud);

  const etiquetas: EtiquetaPendiente[] = [];
  const mostrarTodosEtiquetados = visibles.length <= 25;

  for (const obj of visibles) {
    const pos = proyectarFn(obj.altitud, obj.acimut);
    const r = 5.5 * Math.max(0.8, Math.min(1.2, pos.escala)) * factorTrazo;

    ctx.save();
    if (obj.altitud < 0) {
      ctx.globalAlpha = 0.42;
    }
    dibujarSimboloMessier(ctx, obj.tipo, pos.x, pos.y, r, colorMessier, factorTrazo);
    ctx.restore();

    if (
      (mostrarTodosEtiquetados || obj.magnitud <= magMaxMessier) &&
      etiquetas.length < maxEtiquetasMessier
    ) {
      etiquetas.push({
        texto: obj.id,
        x: pos.x + r + 3 * escalaFuente,
        y: pos.y + 3 * escalaFuente,
        color: colorMessier,
        fuente: `${tamanoFuenteMessier}px ui-monospace, monospace`,
        alineacion: 'left',
        altura: 11 * escalaFuente,
      });
    }

    const nombreVisible = obj.nombreComun
      ? `${obj.id} · ${obj.nombreComun}`
      : `${obj.id} · ${obj.nombreNGC}`;

    interactivos.push({
      id: obj.id,
      categoria: 'messier',
      nombreCorto: nombreVisible,
      nombre: nombreVisible,
      subtitulo: `${ETIQUETA_TIPO_MESSIER[obj.tipo]} · ${obtenerNombreConstelacionIAU(
        obj.constelacionIAU
      )} · ${ETIQUETA_INSTRUMENTO[obj.instrumentoMinimo]} · ${obj.tamanoArcmin}'`,
      altitud: obj.altitud,
      acimut: obj.acimut,
      magnitud: obj.magnitud,
      x: pos.x,
      y: pos.y,
    });
  }

  return etiquetas;
}

export function dibujarCuerpos(
  ctx: CanvasRenderingContext2D,
  cuerpos: CuerpoCeleste[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  interactivos: ObjetoHover[],
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteCuerpo = (13 * escalaFuente).toFixed(2);

  const visibles = cuerpos
    .filter((c) => !soloPorEncimaHorizonte || c.altitud > 0)
    .map((c) => ({ cuerpo: c, pos: proyectarFn(c.altitud, c.acimut) }))
    .sort((a, b) => a.pos.profundidad - b.pos.profundidad);

  const etiquetas: EtiquetaPendiente[] = [];

  for (const { cuerpo, pos } of visibles) {
    const colorCuerpo = tema === 'rojo' ? '#ff2a2a' : cuerpo.color;
    const rBase = cuerpo.tipo === 'luna' ? 7 : 5.5;
    const rCuerpo = rBase * Math.max(0.8, Math.min(1.25, pos.escala)) * factorTrazo;

    ctx.save();
    if (cuerpo.altitud <= 0) {
      ctx.globalAlpha = 0.45;
    }

    // Halo radial suave y atmosférico alrededor de planetas visibles y la Luna
    const esLuna = cuerpo.tipo === 'luna' || cuerpo.id === 'Moon';
    const esPlanetaDestacado = esLuna || IDS_PLANETAS_HALO_INTENSO.has(cuerpo.id);
    const fraccionIluminadaLuna = esLuna
      ? Math.max(
          0.12,
          Math.min(
            1,
            typeof cuerpo.iluminacion === 'number' && Number.isFinite(cuerpo.iluminacion)
              ? cuerpo.iluminacion / 100
              : 0.5
          )
        )
      : 0;

    // Resplandor atmosférico extendido para la Luna sobre el horizonte, proporcional a su fracción iluminada
    if (esLuna && cuerpo.altitud > 0) {
      const radioAtmosferaLuna = rCuerpo * (3.6 + fraccionIluminadaLuna * 4.2) + 4 * factorTrazo;
      const haloAtmLuna = ctx.createRadialGradient(
        pos.x,
        pos.y,
        rCuerpo * 0.9,
        pos.x,
        pos.y,
        radioAtmosferaLuna
      );
      if (tema === 'rojo') {
        const a0 = (0.08 + fraccionIluminadaLuna * 0.18).toFixed(3);
        const a1 = (0.03 + fraccionIluminadaLuna * 0.08).toFixed(3);
        haloAtmLuna.addColorStop(0, `rgba(220, 38, 38, ${a0})`);
        haloAtmLuna.addColorStop(0.5, `rgba(153, 27, 27, ${a1})`);
        haloAtmLuna.addColorStop(1, 'rgba(153, 27, 27, 0)');
      } else if (tema === 'claro') {
        const a0 = (0.06 + fraccionIluminadaLuna * 0.14).toFixed(3);
        haloAtmLuna.addColorStop(0, `rgba(71, 85, 105, ${a0})`);
        haloAtmLuna.addColorStop(1, 'rgba(71, 85, 105, 0)');
      } else {
        const a0 = (0.1 + fraccionIluminadaLuna * 0.24).toFixed(3);
        const a1 = (0.04 + fraccionIluminadaLuna * 0.11).toFixed(3);
        haloAtmLuna.addColorStop(0, `rgba(226, 232, 240, ${a0})`);
        haloAtmLuna.addColorStop(0.45, `rgba(148, 163, 184, ${a1})`);
        haloAtmLuna.addColorStop(1, 'rgba(148, 163, 184, 0)');
      }
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radioAtmosferaLuna, 0, Math.PI * 2);
      ctx.fillStyle = haloAtmLuna;
      ctx.fill();
    }

    const radioHaloCuerpo =
      (esPlanetaDestacado ? rCuerpo * 3.05 : rCuerpo * 2.3) + 2.5 * factorTrazo;
    const haloCuerpo = ctx.createRadialGradient(
      pos.x,
      pos.y,
      rCuerpo * 0.35,
      pos.x,
      pos.y,
      radioHaloCuerpo
    );
    if (tema === 'rojo') {
      haloCuerpo.addColorStop(0, esPlanetaDestacado ? 'rgba(239, 68, 68, 0.36)' : 'rgba(220, 38, 38, 0.26)');
      haloCuerpo.addColorStop(0.45, 'rgba(220, 38, 38, 0.14)');
      haloCuerpo.addColorStop(0.78, 'rgba(153, 27, 27, 0.04)');
      haloCuerpo.addColorStop(1, 'rgba(153, 27, 27, 0)');
    } else if (tema === 'claro') {
      const rgb = hexARgbTriplet(colorCuerpo, '15, 23, 42');
      haloCuerpo.addColorStop(0, esPlanetaDestacado ? `rgba(${rgb}, 0.3)` : 'rgba(15, 23, 42, 0.18)');
      haloCuerpo.addColorStop(0.55, 'rgba(15, 23, 42, 0.09)');
      haloCuerpo.addColorStop(1, 'rgba(15, 23, 42, 0)');
    } else {
      const rgb = hexARgbTriplet(colorCuerpo, '248, 250, 252');
      haloCuerpo.addColorStop(0, esPlanetaDestacado ? `rgba(${rgb}, 0.44)` : `rgba(${rgb}, 0.28)`);
      haloCuerpo.addColorStop(0.42, esPlanetaDestacado ? `rgba(${rgb}, 0.2)` : `rgba(${rgb}, 0.11)`);
      haloCuerpo.addColorStop(0.75, `rgba(${rgb}, 0.05)`);
      haloCuerpo.addColorStop(1, `rgba(${rgb}, 0)`);
    }
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radioHaloCuerpo, 0, Math.PI * 2);
    ctx.fillStyle = haloCuerpo;
    ctx.fill();

    // Anillo inclinado de Saturno
    const esSaturno = cuerpo.id === 'Saturn' || cuerpo.nombre === 'Saturno';
    if (esSaturno) {
      ctx.save();
      ctx.strokeStyle =
        tema === 'rojo' ? '#dc2626' : tema === 'claro' ? '#92400e' : '#fde68a';
      ctx.lineWidth = (tema === 'claro' ? 1.8 : 1.6) * factorTrazo;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rCuerpo * 2.15, rCuerpo * 0.72, -0.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Disco del cuerpo
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, rCuerpo, 0, Math.PI * 2);
    ctx.fillStyle = colorCuerpo;
    ctx.fill();
    if (tema === 'claro') {
      ctx.lineWidth = 1.25 * factorTrazo;
      ctx.strokeStyle = paleta.horizonLine;
      ctx.stroke();
    }
    ctx.restore();

    etiquetas.push({
      texto: cuerpo.nombre,
      x: pos.x + rCuerpo + (esSaturno ? 10 : 6) * escalaFuente,
      y: pos.y + 4 * escalaFuente,
      color: tema === 'claro' ? paleta.labelText : colorCuerpo,
      fuente: `600 ${tamanoFuenteCuerpo}px system-ui, sans-serif`,
      alineacion: 'left',
      altura: 13 * escalaFuente,
      sombraContraste: true,
    });

    interactivos.push({
      id: cuerpo.id,
      categoria: 'cuerpo',
      nombreCorto: cuerpo.nombre,
      nombre: cuerpo.nombre,
      subtitulo: cuerpo.faseLunar ? `${cuerpo.faseLunar} (${cuerpo.iluminacion}%)` : 'Planeta',
      altitud: cuerpo.altitud,
      acimut: cuerpo.acimut,
      magnitud: cuerpo.magnitud,
      x: pos.x,
      y: pos.y,
    });
  }

  return etiquetas;
}

export function dibujarEtiquetasPrioritarias(
  ctx: CanvasRenderingContext2D,
  grupos: readonly EtiquetaPendiente[][],
  anchoCanvas: number,
  altoCanvas: number,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1,
  cajasIniciales: readonly CajaEtiqueta[] = []
): void {
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const cajas: CajaEtiqueta[] = [...cajasIniciales];
  ctx.save();

  for (const grupo of grupos) {
    for (const etiqueta of grupo) {
      ctx.font = etiqueta.fuente;
      if (
        intentarReservarEtiqueta(
          ctx,
          etiqueta.texto,
          etiqueta.x,
          etiqueta.y,
          cajas,
          anchoCanvas,
          altoCanvas,
          etiqueta.alineacion,
          etiqueta.altura
        )
      ) {
        ctx.textAlign = etiqueta.alineacion;
        if (tema === 'claro') {
          dibujarTextoConHalo(
            ctx,
            etiqueta.texto,
            etiqueta.x,
            etiqueta.y,
            etiqueta.color,
            paleta.labelHalo,
            3 * escalaFuente
          );
        } else if (etiqueta.sombraContraste) {
          ctx.save();
          ctx.shadowColor = tema === 'rojo' ? 'rgba(0, 0, 0, 0.95)' : 'rgba(2, 6, 23, 0.9)';
          ctx.shadowBlur = 3;
          ctx.fillStyle = etiqueta.color;
          ctx.fillText(etiqueta.texto, etiqueta.x, etiqueta.y);
          ctx.restore();
        } else {
          ctx.fillStyle = etiqueta.color;
          ctx.fillText(etiqueta.texto, etiqueta.x, etiqueta.y);
        }
      }
    }
  }

  ctx.restore();
}

export function dibujarTrayectoria(
  ctx: CanvasRenderingContext2D,
  trayectoria: PuntoTrayectoria[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): void {
  if (trayectoria.length === 0) return;

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteHora = (9 * escalaFuente).toFixed(2);

  const colorLinea =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.8)'
      : tema === 'claro'
        ? 'rgba(29, 78, 216, 0.82)'
        : 'rgba(56, 189, 248, 0.78)';
  const colorPunto =
    tema === 'rojo' ? '#ff3b3b' : tema === 'claro' ? paleta.highlightAccent : '#7dd3fc';
  const colorTexto =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.92)'
      : tema === 'claro'
        ? paleta.labelText
        : 'rgba(186, 230, 253, 0.9)';

  ctx.save();
  ctx.strokeStyle = colorLinea;
  ctx.lineWidth = 1.6 * factorTrazo;
  ctx.setLineDash([5 * factorTrazo, 5 * factorTrazo]);
  ctx.beginPath();

  let enTrazo = false;
  const puntosVisibles: { pos: PuntoProyectado; horaEtiqueta: string; indice: number }[] = [];

  for (let i = 0; i < trayectoria.length; i++) {
    const punto = trayectoria[i];
    if (!soloPorEncimaHorizonte || punto.altitud > 0) {
      const pos = proyectarFn(punto.altitud, punto.acimut);
      if (!enTrazo) {
        ctx.moveTo(pos.x, pos.y);
        enTrazo = true;
      } else {
        ctx.lineTo(pos.x, pos.y);
      }
      puntosVisibles.push({ pos, horaEtiqueta: punto.horaEtiqueta, indice: i });
    } else {
      enTrazo = false;
    }
  }

  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `${tamanoFuenteHora}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (const { pos, horaEtiqueta, indice } of puntosVisibles) {
    // Mostrar marcadores horarios discretos cada hora (índices pares)
    if (indice % 2 !== 0) continue;

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.3 * factorTrazo, 0, Math.PI * 2);
    ctx.fillStyle = colorPunto;
    ctx.fill();

    if (tema === 'claro') {
      dibujarTextoConHalo(
        ctx,
        horaEtiqueta,
        pos.x,
        pos.y - 5 * escalaFuente,
        colorTexto,
        paleta.labelHalo,
        2.8 * escalaFuente
      );
    } else {
      ctx.fillStyle = colorTexto;
      ctx.fillText(horaEtiqueta, pos.x, pos.y - 5 * escalaFuente);
    }
  }

  ctx.restore();
}

export function dibujarReticulaSeleccion(
  ctx: CanvasRenderingContext2D,
  astroSeleccionado: AstroSeleccionado | null,
  interactivos: ObjetoHover[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  fasePulso: number,
  nivelZoom = 1
): void {
  if (!astroSeleccionado) return;

  const objetivo = interactivos.find(
    (item) => item.id === astroSeleccionado.id && item.categoria === astroSeleccionado.categoria
  );
  if (!objetivo) return;

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const colorPrincipal = tema === 'rojo' ? '#ef4444' : paleta.highlightAccent;
  const colorResplandor =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.72)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.75)';
  const radioBase = (objetivo.categoria === 'cuerpo' ? 14.5 : 11.5) * factorTrazo;
  const radioPulso = radioBase + fasePulso * 5 * factorTrazo;

  ctx.save();
  ctx.strokeStyle = colorPrincipal;
  ctx.shadowColor = colorResplandor;
  ctx.shadowBlur = tema === 'claro' ? 5 : 10;

  // Anillo exterior pulsante con halo holográfico de seguimiento orbital
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioPulso, 0, Math.PI * 2);
  ctx.globalAlpha = 0.88 - fasePulso * 0.46;
  ctx.lineWidth = 1.65 * factorTrazo;
  ctx.stroke();

  // Anillo interior discontinuo de calibración
  ctx.globalAlpha = 0.96;
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase - factorTrazo, 0, Math.PI * 2);
  ctx.lineWidth = 1.25 * factorTrazo;
  ctx.setLineDash([3.2 * factorTrazo, 3.2 * factorTrazo]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cuatro marcas cardinales de mira + cuatro escuadras diagonales de fijación de blanco
  const tamMarca = 5.2 * factorTrazo;
  const inicio = radioBase + 1.2 * factorTrazo;
  ctx.beginPath();
  ctx.moveTo(objetivo.x - inicio - tamMarca, objetivo.y);
  ctx.lineTo(objetivo.x - inicio, objetivo.y);
  ctx.moveTo(objetivo.x + inicio, objetivo.y);
  ctx.lineTo(objetivo.x + inicio + tamMarca, objetivo.y);
  ctx.moveTo(objetivo.x, objetivo.y - inicio - tamMarca);
  ctx.lineTo(objetivo.x, objetivo.y - inicio);
  ctx.moveTo(objetivo.x, objetivo.y + inicio);
  ctx.lineTo(objetivo.x, objetivo.y + inicio + tamMarca);

  // Escuadras tácticas de fijación en las 4 esquinas del objetivo
  const offsetEsquina = radioBase + 2.5 * factorTrazo;
  const brazoEsquina = 3.6 * factorTrazo;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const ex = objetivo.x + sx * offsetEsquina;
      const ey = objetivo.y + sy * offsetEsquina;
      ctx.moveTo(ex - sx * brazoEsquina, ey);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex, ey - sy * brazoEsquina);
    }
  }
  ctx.lineWidth = 1.45 * factorTrazo;
  ctx.stroke();

  ctx.restore();
}

/**
 * Dibuja un anillo sutil y estable de preselección (hover) sobre `<canvas>` para el astro
 * apuntado por el puntero, diferenciado visualmente de `dibujarReticulaSeleccion` (sin pulso
 * nervioso) y compatible con los 3 temas (`oscuro`, `claro` y `rojo` estricto).
 */
export function dibujarIndicadorHover(
  ctx: CanvasRenderingContext2D,
  hoverAstro: ObjetoHover | null,
  astroSeleccionado: AstroSeleccionado | null,
  interactivos: readonly ObjetoHover[],
  tema: TemaVisual,
  nivelZoom = 1
): void {
  if (!hoverAstro) return;
  if (
    astroSeleccionado &&
    astroSeleccionado.id === hoverAstro.id &&
    astroSeleccionado.categoria === hoverAstro.categoria
  ) {
    return;
  }

  const objetivo =
    hoverAstro.categoria === 'constelacion'
      ? hoverAstro
      : (interactivos.find(
          (item) => item.id === hoverAstro.id && item.categoria === hoverAstro.categoria
        ) ?? hoverAstro);

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const radioBase = (objetivo.categoria === 'cuerpo' ? 12.5 : 9.5) * factorTrazo;

  const colores =
    tema === 'rojo'
      ? {
          anillo: 'rgba(239, 68, 68, 0.78)',
          halo: 'rgba(220, 38, 38, 0.18)',
          marcas: 'rgba(220, 38, 38, 0.68)',
        }
      : tema === 'claro'
        ? {
            anillo: 'rgba(2, 132, 199, 0.8)',
            halo: 'rgba(2, 132, 199, 0.14)',
            marcas: 'rgba(3, 105, 161, 0.72)',
          }
        : {
            anillo: 'rgba(125, 211, 252, 0.82)',
            halo: 'rgba(56, 189, 248, 0.16)',
            marcas: 'rgba(125, 211, 252, 0.7)',
          };

  ctx.save();

  // Halo suave estático alrededor del astro preseleccionado
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase + 2.5 * factorTrazo, 0, Math.PI * 2);
  ctx.fillStyle = colores.halo;
  ctx.fill();

  // Aro fino de preselección sin pulso
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase, 0, Math.PI * 2);
  ctx.lineWidth = 1.2 * factorTrazo;
  ctx.strokeStyle = colores.anillo;
  ctx.stroke();

  // Cuatro marcas discretas exteriores
  const inicio = radioBase + 1.5 * factorTrazo;
  const fin = inicio + 3 * factorTrazo;
  ctx.beginPath();
  ctx.moveTo(objetivo.x - fin, objetivo.y);
  ctx.lineTo(objetivo.x - inicio, objetivo.y);
  ctx.moveTo(objetivo.x + inicio, objetivo.y);
  ctx.lineTo(objetivo.x + fin, objetivo.y);
  ctx.moveTo(objetivo.x, objetivo.y - fin);
  ctx.lineTo(objetivo.x, objetivo.y - inicio);
  ctx.moveTo(objetivo.x, objetivo.y + inicio);
  ctx.lineTo(objetivo.x, objetivo.y + fin);
  ctx.lineWidth = 1 * factorTrazo;
  ctx.strokeStyle = colores.marcas;
  ctx.stroke();

  ctx.restore();
}

const INTERVALO_MARCA_MINUTO_SATELITE_MS = 60_000;

/**
 * Dibuja un icono vectorial de satélite (cuerpo central y paneles solares orientados
 * respecto a la tangente del arco orbital) estrictamente sellado en los 3 temas.
 */
function dibujarIconoSateliteVectorial(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  anguloTangenteRad: number,
  escala: number,
  enVivo: boolean,
  colores: {
    sateliteHalo: string;
    sateliteCuerpo: string;
    satelitePanel: string;
    sateliteBorde: string;
  }
): void {
  const radioHalo = (enVivo ? 15 : 11) * escala;
  const cosA = Math.cos(anguloTangenteRad);
  const sinA = Math.sin(anguloTangenteRad);

  const transformar = (lx: number, ly: number): { px: number; py: number } => ({
    px: x + lx * cosA - ly * sinA,
    py: y + lx * sinA + ly * cosA,
  });

  const trazarRectRotado = (x0: number, y0: number, w: number, h: number) => {
    const p1 = transformar(x0, y0);
    const p2 = transformar(x0 + w, y0);
    const p3 = transformar(x0 + w, y0 + h);
    const p4 = transformar(x0, y0 + h);
    ctx.beginPath();
    ctx.moveTo(p1.px, p1.py);
    ctx.lineTo(p2.px, p2.py);
    ctx.lineTo(p3.px, p3.py);
    ctx.lineTo(p4.px, p4.py);
    ctx.closePath();
  };

  ctx.save();

  // Halo radial suave de adquisición orbital
  const halo = ctx.createRadialGradient(x, y, 1.5 * escala, x, y, radioHalo);
  halo.addColorStop(0, colores.sateliteHalo);
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.beginPath();
  ctx.arc(x, y, radioHalo, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  // Brazos y paneles solares laterales
  const anchoPanel = 5.4 * escala;
  const altoPanel = 3.2 * escala;
  const separacionPanel = 2.8 * escala;
  const braIzq = transformar(-(separacionPanel + anchoPanel), 0);
  const braDer = transformar(separacionPanel + anchoPanel, 0);

  ctx.strokeStyle = colores.sateliteCuerpo;
  ctx.lineWidth = 1.15 * escala;
  ctx.beginPath();
  ctx.moveTo(braIzq.px, braIzq.py);
  ctx.lineTo(braDer.px, braDer.py);
  ctx.stroke();

  ctx.fillStyle = colores.satelitePanel;
  ctx.strokeStyle = colores.sateliteBorde;
  ctx.lineWidth = 0.85 * escala;

  // Panel izquierdo
  trazarRectRotado(-(separacionPanel + anchoPanel), -altoPanel / 2, anchoPanel, altoPanel);
  ctx.fill();
  ctx.stroke();

  // Panel derecho
  trazarRectRotado(separacionPanel, -altoPanel / 2, anchoPanel, altoPanel);
  ctx.fill();
  ctx.stroke();

  // Cuerpo central del satélite (módulo/chasis)
  const ladoBus = 4.2 * escala;
  ctx.fillStyle = colores.sateliteCuerpo;
  trazarRectRotado(-ladoBus / 2, -ladoBus / 2, ladoBus, ladoBus);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

/**
 * Renderiza el arco de un pase visible de satélite sobre el horizonte (`puntosArco` proyectados
 * con `proyectarCoordenadasHorizontales`), marcadores discretos de `Entrada`, `Culminación` y
 * `Salida`, puntos de paso cada minuto e icono vectorial con etiqueta tabular (`EEI · Mag -3.2`).
 * En `tema === 'rojo'` emplea exclusivamente espectro rojo sobre negro puro (`#000000`).
 */
export function dibujarPaseSatelite(
  ctx: CanvasRenderingContext2D,
  pase: PasoVisibleSatelite,
  puntoActual: PuntoTrayectoriaSatelite | null,
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const puntos = pase.puntosArco;
  if (puntos.length === 0 || !(parametros.radioHorizonte > 0)) return [];

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: false,
  };

  const colores =
    tema === 'rojo'
      ? {
          arcoHalo: 'rgba(153, 27, 27, 0.36)',
          arco: '#ef4444',
          marcaMinuto: '#dc2626',
          marcaHito: '#ef4444',
          marcaHitoFondo: '#000000',
          sateliteHalo: 'rgba(220, 38, 38, 0.38)',
          sateliteCuerpo: '#ef4444',
          satelitePanel: '#dc2626',
          sateliteBorde: '#450a0a',
          etiqueta: '#ef4444',
          etiquetaSecundaria: '#dc2626',
        }
      : tema === 'claro'
        ? {
            arcoHalo: 'rgba(2, 132, 199, 0.22)',
            arco: '#0369a1',
            marcaMinuto: '#0284c7',
            marcaHito: '#0c4a6e',
            marcaHitoFondo: '#f8fafc',
            sateliteHalo: 'rgba(2, 132, 199, 0.28)',
            sateliteCuerpo: '#0369a1',
            satelitePanel: '#0284c7',
            sateliteBorde: '#ffffff',
            etiqueta: '#0c4a6e',
            etiquetaSecundaria: '#0369a1',
          }
        : {
            arcoHalo: 'rgba(56, 189, 248, 0.3)',
            arco: '#38bdf8',
            marcaMinuto: '#7dd3fc',
            marcaHito: '#e0f2fe',
            marcaHitoFondo: '#020617',
            sateliteHalo: 'rgba(56, 189, 248, 0.44)',
            sateliteCuerpo: '#f8fafc',
            satelitePanel: '#38bdf8',
            sateliteBorde: '#020617',
            etiqueta: '#e0f2fe',
            etiquetaSecundaria: '#7dd3fc',
          };

  const etiquetas: EtiquetaPendiente[] = [];
  const total = puntos.length;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pasada 1: halo orbital suave
  ctx.beginPath();
  let enTrazo = false;
  for (let i = 0; i < total; i++) {
    const pt = puntos[i];
    if (pt.altitudDeg < 0) {
      enTrazo = false;
      continue;
    }
    const pos = proyectarCoordenadasHorizontales(pt.altitudDeg, pt.azimutDeg, parametrosEnLienzo);
    if (!pos.visible) {
      enTrazo = false;
      continue;
    }
    if (!enTrazo) {
      ctx.moveTo(pos.x, pos.y);
      enTrazo = true;
    } else {
      ctx.lineTo(pos.x, pos.y);
    }
  }
  ctx.strokeStyle = colores.arcoHalo;
  ctx.lineWidth = 5.2 * factorTrazo;
  ctx.stroke();

  // Pasada 2: línea de trayectoria orbital definida
  ctx.strokeStyle = colores.arco;
  ctx.lineWidth = 1.9 * factorTrazo;
  ctx.setLineDash([6 * factorTrazo, 3.5 * factorTrazo]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Puntos de paso cada minuto sobre el arco
  let siguienteMinutoMs = pase.inicioMs + INTERVALO_MARCA_MINUTO_SATELITE_MS;
  ctx.fillStyle = colores.marcaMinuto;
  for (let i = 1; i < total - 1; i++) {
    const pt = puntos[i];
    if (pt.timestampMs < siguienteMinutoMs) continue;
    while (siguienteMinutoMs <= pt.timestampMs) {
      siguienteMinutoMs += INTERVALO_MARCA_MINUTO_SATELITE_MS;
    }
    if (pt.altitudDeg < 0) continue;
    const pos = proyectarCoordenadasHorizontales(pt.altitudDeg, pt.azimutDeg, parametrosEnLienzo);
    if (!pos.visible) continue;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.35 * factorTrazo, 0, Math.PI * 2);
    ctx.fill();
  }

  // Marcadores discretos de Entrada, Culminación y Salida
  const puntoInicio = puntos[0];
  const puntoFin = puntos[total - 1];
  const posInicio = proyectarCoordenadasHorizontales(
    Math.max(0, puntoInicio.altitudDeg),
    puntoInicio.azimutDeg,
    parametrosEnLienzo
  );
  const posCulminacion = proyectarCoordenadasHorizontales(
    pase.altitudMaximaDeg,
    pase.azimutCulminacionDeg,
    parametrosEnLienzo
  );
  const posFin = proyectarCoordenadasHorizontales(
    Math.max(0, puntoFin.altitudDeg),
    puntoFin.azimutDeg,
    parametrosEnLienzo
  );

  const dibujarHito = (x: number, y: number, esRombo: boolean) => {
    const r = (esRombo ? 4.4 : 3.4) * factorTrazo;
    ctx.beginPath();
    if (esRombo) {
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
    } else {
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = colores.marcaHitoFondo;
    ctx.fill();
    ctx.lineWidth = 1.45 * factorTrazo;
    ctx.strokeStyle = colores.marcaHito;
    ctx.stroke();
  };

  const fuenteHito = `600 ${(9.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
  if (posInicio.visible) {
    dibujarHito(posInicio.x, posInicio.y, false);
    etiquetas.push({
      texto: `Entrada ${pase.horaInicioTexto}`,
      x: posInicio.x + 6 * escalaFuente,
      y: posInicio.y - 4 * escalaFuente,
      color: colores.etiquetaSecundaria,
      fuente: fuenteHito,
      alineacion: 'left',
      altura: 10 * escalaFuente,
      sombraContraste: true,
    });
  }
  if (posCulminacion.visible) {
    dibujarHito(posCulminacion.x, posCulminacion.y, true);
    etiquetas.push({
      texto: `Culminación ${Math.round(pase.altitudMaximaDeg)}°`,
      x: posCulminacion.x,
      y: posCulminacion.y - 9 * escalaFuente,
      color: colores.etiquetaSecundaria,
      fuente: fuenteHito,
      alineacion: 'center',
      altura: 10 * escalaFuente,
      sombraContraste: true,
    });
  }
  if (posFin.visible && total > 1) {
    dibujarHito(posFin.x, posFin.y, false);
    etiquetas.push({
      texto: `Salida ${pase.horaFinTexto}`,
      x: posFin.x + 6 * escalaFuente,
      y: posFin.y + 11 * escalaFuente,
      color: colores.etiquetaSecundaria,
      fuente: fuenteHito,
      alineacion: 'left',
      altura: 10 * escalaFuente,
      sombraContraste: true,
    });
  }

  // Icono vectorial del satélite en su posición instantánea (o en culminación al previsualizar)
  const enVivo = Boolean(puntoActual && puntoActual.altitudDeg >= 0);
  const altIcono = enVivo && puntoActual ? puntoActual.altitudDeg : pase.altitudMaximaDeg;
  const azIcono = enVivo && puntoActual ? puntoActual.azimutDeg : pase.azimutCulminacionDeg;
  const posIcono = proyectarCoordenadasHorizontales(altIcono, azIcono, parametrosEnLienzo);

  if (posIcono.visible) {
    let anguloTangenteRad = -0.35;
    if (posInicio.visible && posFin.visible) {
      const dxArco = posFin.x - posInicio.x;
      const dyArco = posFin.y - posInicio.y;
      if (Math.hypot(dxArco, dyArco) > 2) {
        anguloTangenteRad = Math.atan2(dyArco, dxArco);
      }
    }

    dibujarIconoSateliteVectorial(
      ctx,
      posIcono.x,
      posIcono.y,
      anguloTangenteRad,
      factorTrazo,
      enVivo,
      colores
    );

    const etiquetaCorta = obtenerEtiquetaCortaSatelite(pase.sateliteId, pase.nombreSatelite);
    const magTexto =
      pase.magnitudEstimada >= 0
        ? `+${pase.magnitudEstimada.toFixed(1)}`
        : pase.magnitudEstimada.toFixed(1);
    etiquetas.unshift({
      texto: `${etiquetaCorta} · Mag ${magTexto}`,
      x: posIcono.x + 12 * escalaFuente,
      y: posIcono.y + 4 * escalaFuente,
      color: colores.etiqueta,
      fuente: `700 ${(11.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
      alineacion: 'left',
      altura: 12 * escalaFuente,
      sombraContraste: true,
    });
  }

  ctx.restore();
  return etiquetas;
}

/**
 * Proyecta y traza la retícula de encuadre/mosaico de astrofotografía directamente
 * sobre el `<canvas>` de la Bóveda Celeste (`O(1)` por panel: 4 esquinas por panel
 * proyectadas desde el plano tangente local del objetivo en 2D o 3D).
 * Recorta segmentos bajo el horizonte y descarta saltos espurios detrás de la cámara.
 * En `tema === 'rojo'` emplea exclusivamente espectro rojo sobre negro puro.
 */
export function dibujarReticulaEncuadreBoveda(
  ctx: CanvasRenderingContext2D,
  encuadre: ConfiguracionEncuadreBoveda,
  posicionCentro: PuntoHorizontal,
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  if (
    !encuadre.activa ||
    !Number.isFinite(posicionCentro.altitud) ||
    !Number.isFinite(posicionCentro.acimut) ||
    !(encuadre.fovPanelAnchoDeg > 0) ||
    !(encuadre.fovPanelAltoDeg > 0) ||
    !(parametros.radioHorizonte > 0)
  ) {
    return [];
  }

  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: !soloPorEncimaHorizonte,
  };

  const colores =
    tema === 'rojo'
      ? {
          rellenoPanel: 'rgba(153, 27, 27, 0.14)',
          bordePanel: '#ef4444',
          bordeSecundario: 'rgba(220, 38, 38, 0.72)',
          esquinas: '#ef4444',
          cruzCentro: 'rgba(220, 38, 38, 0.85)',
          etiqueta: '#ef4444',
        }
      : tema === 'claro'
        ? {
            rellenoPanel: 'rgba(2, 132, 199, 0.12)',
            bordePanel: '#0369a1',
            bordeSecundario: 'rgba(3, 105, 161, 0.65)',
            esquinas: '#0c4a6e',
            cruzCentro: 'rgba(3, 105, 161, 0.8)',
            etiqueta: '#0c4a6e',
          }
        : {
            rellenoPanel: 'rgba(56, 189, 248, 0.11)',
            bordePanel: '#38bdf8',
            bordeSecundario: 'rgba(125, 211, 252, 0.65)',
            esquinas: '#e0f2fe',
            cruzCentro: 'rgba(125, 211, 252, 0.85)',
            etiqueta: '#bae6fd',
          };

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const maxSaltoPx = Math.max(parametros.tamanoLogico, parametros.radioHorizonte * 2) * 1.1;

  const panelesX = Math.max(1, Math.min(3, Math.round(encuadre.panelesX)));
  const panelesY = Math.max(1, Math.min(3, Math.round(encuadre.panelesY)));
  const solapamientoFrac = Math.max(0, Math.min(50, encuadre.solapamientoPct)) / 100;
  const anchoDeg = Math.min(120, encuadre.fovPanelAnchoDeg);
  const altoDeg = Math.min(120, encuadre.fovPanelAltoDeg);
  const pasoXDeg = anchoDeg * (1 - solapamientoFrac);
  const pasoYDeg = altoDeg * (1 - solapamientoFrac);
  const centroColumna = (panelesX - 1) / 2;
  const centroFila = (panelesY - 1) / 2;
  const esMosaico = panelesX > 1 || panelesY > 1;

  const etiquetas: EtiquetaPendiente[] = [];
  let anclaEtiqueta: { x: number; y: number } | null = null;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let fila = 0; fila < panelesY; fila += 1) {
    for (let columna = 0; columna < panelesX; columna += 1) {
      const dxCentro = (columna - centroColumna) * pasoXDeg;
      const dyCentro = (fila - centroFila) * pasoYDeg;
      const medioAncho = anchoDeg / 2;
      const medioAlto = altoDeg / 2;

      const esquinasHor: readonly PuntoHorizontal[] = [
        desplazarEnPlanoTangenteHorizontal(
          posicionCentro.altitud,
          posicionCentro.acimut,
          dxCentro - medioAncho,
          dyCentro + medioAlto,
          encuadre.rotacionGrados
        ),
        desplazarEnPlanoTangenteHorizontal(
          posicionCentro.altitud,
          posicionCentro.acimut,
          dxCentro + medioAncho,
          dyCentro + medioAlto,
          encuadre.rotacionGrados
        ),
        desplazarEnPlanoTangenteHorizontal(
          posicionCentro.altitud,
          posicionCentro.acimut,
          dxCentro + medioAncho,
          dyCentro - medioAlto,
          encuadre.rotacionGrados
        ),
        desplazarEnPlanoTangenteHorizontal(
          posicionCentro.altitud,
          posicionCentro.acimut,
          dxCentro - medioAncho,
          dyCentro - medioAlto,
          encuadre.rotacionGrados
        ),
      ];

      const esquinasProy = esquinasHor.map((pt) =>
        proyectarCoordenadasHorizontales(pt.altitud, pt.acimut, parametrosEnLienzo)
      );

      // Relleno translúcido solo cuando las 4 esquinas son válidas y no hay saltos de proyección
      const todasVisibles = esquinasProy.every(
        (p) => p.visible && Number.isFinite(p.x) && Number.isFinite(p.y)
      );
      if (todasVisibles) {
        let sinSaltos = true;
        for (let i = 0; i < 4; i += 1) {
          const pA = esquinasProy[i];
          const pB = esquinasProy[(i + 1) % 4];
          if (Math.hypot(pB.x - pA.x, pB.y - pA.y) > maxSaltoPx) {
            sinSaltos = false;
            break;
          }
        }
        if (sinSaltos) {
          ctx.beginPath();
          ctx.moveTo(esquinasProy[0].x, esquinasProy[0].y);
          ctx.lineTo(esquinasProy[1].x, esquinasProy[1].y);
          ctx.lineTo(esquinasProy[2].x, esquinasProy[2].y);
          ctx.lineTo(esquinasProy[3].x, esquinasProy[3].y);
          ctx.closePath();
          ctx.fillStyle = colores.rellenoPanel;
          ctx.fill();

          if (!anclaEtiqueta || esquinasProy[0].y < anclaEtiqueta.y) {
            anclaEtiqueta = {
              x: (esquinasProy[0].x + esquinasProy[1].x) / 2,
              y: Math.min(esquinasProy[0].y, esquinasProy[1].y),
            };
          }
        }
      }

      // Trazado seguro arista a arista con recorte al horizonte
      ctx.strokeStyle = esMosaico ? colores.bordeSecundario : colores.bordePanel;
      ctx.lineWidth = (esMosaico ? 1.2 : 1.55) * factorTrazo;
      ctx.beginPath();
      for (let i = 0; i < 4; i += 1) {
        const aHor = esquinasHor[i];
        const bHor = esquinasHor[(i + 1) % 4];
        const segmento = soloPorEncimaHorizonte
          ? recortarSegmentoAlHorizonte(aHor, bHor)
          : { desde: aHor, hasta: bHor };
        if (!segmento) continue;

        const p1 = proyectarCoordenadasHorizontales(
          segmento.desde.altitud,
          segmento.desde.acimut,
          parametrosEnLienzo
        );
        const p2 = proyectarCoordenadasHorizontales(
          segmento.hasta.altitud,
          segmento.hasta.acimut,
          parametrosEnLienzo
        );
        if (
          !p1.visible ||
          !p2.visible ||
          !Number.isFinite(p1.x) ||
          !Number.isFinite(p1.y) ||
          !Number.isFinite(p2.x) ||
          !Number.isFinite(p2.y)
        ) {
          continue;
        }
        if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > maxSaltoPx) {
          continue;
        }
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);

        if (!anclaEtiqueta || p1.y < anclaEtiqueta.y) {
          anclaEtiqueta = { x: (p1.x + p2.x) / 2, y: Math.min(p1.y, p2.y) };
        }
      }
      ctx.stroke();

      // Esquinas destacadas del panel (solo si el panel completo es visible sin saltos)
      if (todasVisibles) {
        ctx.strokeStyle = colores.esquinas;
        ctx.lineWidth = 1.8 * factorTrazo;
        ctx.beginPath();
        for (let i = 0; i < 4; i += 1) {
          const pCur = esquinasProy[i];
          const pNext = esquinasProy[(i + 1) % 4];
          const pPrev = esquinasProy[(i + 3) % 4];
          const dNext = Math.hypot(pNext.x - pCur.x, pNext.y - pCur.y);
          const dPrev = Math.hypot(pPrev.x - pCur.x, pPrev.y - pCur.y);
          if (dNext > 4 && dNext <= maxSaltoPx && dPrev > 4 && dPrev <= maxSaltoPx) {
            const lenNext = Math.min(7 * factorTrazo, dNext * 0.22);
            const lenPrev = Math.min(7 * factorTrazo, dPrev * 0.22);
            ctx.moveTo(
              pCur.x + ((pPrev.x - pCur.x) / dPrev) * lenPrev,
              pCur.y + ((pPrev.y - pCur.y) / dPrev) * lenPrev
            );
            ctx.lineTo(pCur.x, pCur.y);
            ctx.lineTo(
              pCur.x + ((pNext.x - pCur.x) / dNext) * lenNext,
              pCur.y + ((pNext.y - pCur.y) / dNext) * lenNext
            );
          }
        }
        ctx.stroke();
      }
    }
  }

  // Marca discreta del centro del encuadre
  const centroProy = proyectarCoordenadasHorizontales(
    posicionCentro.altitud,
    posicionCentro.acimut,
    parametrosEnLienzo
  );
  if (centroProy.visible && Number.isFinite(centroProy.x) && Number.isFinite(centroProy.y)) {
    const rCruz = 4.5 * factorTrazo;
    ctx.strokeStyle = colores.cruzCentro;
    ctx.lineWidth = 1.15 * factorTrazo;
    ctx.beginPath();
    ctx.moveTo(centroProy.x - rCruz, centroProy.y);
    ctx.lineTo(centroProy.x + rCruz, centroProy.y);
    ctx.moveTo(centroProy.x, centroProy.y - rCruz);
    ctx.lineTo(centroProy.x, centroProy.y + rCruz);
    ctx.stroke();

    const ancla = anclaEtiqueta ?? { x: centroProy.x, y: centroProy.y - 10 * escalaFuente };
    const sufijoMosaico = esMosaico ? ` · ${panelesX}×${panelesY}` : '';
    const etiquetaFinal = `${encuadre.etiquetaOptica}${sufijoMosaico}`.slice(0, 44);
    etiquetas.push({
      texto: etiquetaFinal,
      x: ancla.x,
      y: ancla.y - 6 * escalaFuente,
      color: colores.etiqueta,
      fuente: `600 ${(10 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
      alineacion: 'center',
      altura: 11 * escalaFuente,
      sombraContraste: true,
    });
  }

  ctx.restore();
  return etiquetas;
}

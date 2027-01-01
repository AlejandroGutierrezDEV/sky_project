import type {
  AstroSeleccionado,
  CajaEtiquetaLienzo,
  CategoriaAstro,
  CelestialThemePalette,
  ConfiguracionEncuadreBoveda,
  ConstelacionCalculada,
  ConstelacionInteractivaMapa,
  CuerpoCeleste,
  DatosReticulaOpticaBoveda,
  EscalaBortle,
  EstadoReglaAngularBoveda,
  EstrellaCalculada,
  EstrellaMicroFondo,
  InstrumentoObservacion,
  MessierCalculado,
  OpcionesIconoObservador,
  ParametrosProyeccionBoveda,
  PasoStarHopping,
  PasoVisibleSatelite,
  PerfilHorizonteLocal,
  PerfilLodBoveda,
  PuntoProyectadoBoveda,
  PuntoTrayectoria,
  PuntoTrayectoriaSatelite,
  RutaStarHopping,
  SegmentoGuiaCeleste,
  TemaVisual,
  TipoObjetoMessier,
} from '../types/astronomy';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import { obtenerEtiquetaCortaSatelite } from '../data/satelitesBrillantes';
import { BORTLE_POR_DEFECTO, normalizarEscalaBortle } from './astronomia/calidadCielo';
import {
  DIAMETRO_MINIMO_TELRAD_ESCALA_PX,
  calcularMarcasMeridianoLocal,
} from './astronomia/guiasCelestesBoveda';
import {
  calcularFactorExtincionAtmosferica,
  calcularFactoresVisibilidadSolarBoveda,
  calcularParametrosMorfologiaDso,
} from './astronomia/lodBoveda';
import {
  esHorizonteDespejado,
  limpiarCacheMuestrasHorizonte,
  obtenerMuestrasHorizonte,
} from './astronomia/perfilHorizonte';
import {
  PAD_COLISION_ETIQUETA_DEFECTO,
  PRIORIDAD_ETIQUETA_LIENZO,
  resolverColisionesEtiquetas,
} from './etiquetasLienzo';
import {
  calcularMedicionAngular,
  formatearLecturaMedicionAngular,
  interpolarArcoGeodesico,
} from './medicionAngular';
import {
  DISTANCIA_CAMARA_BOVEDA_3D,
  FACTOR_RADIO_BOVEDA_3D,
  aplicarTransformacionZoomBoveda,
  calcularBaseY3D,
  calcularEasedOutCubico,
  desplazarEnPlanoTangenteHorizontal,
  equatorialToHorizontal,
  normalizarDeltaAngularDeg,
  normalizeDegrees,
  proyectarCoordenadasHorizontales,
  proyectarCoordenadasHorizontalesBase,
  proyectarLoteEcuatorialAHorizontal,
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

function mezclarTriplasRgb(a: TriplaRgb, b: TriplaRgb, pesoB: number): TriplaRgb {
  const w = Math.max(0, Math.min(1, pesoB));
  return [
    Math.round(a[0] + (b[0] - a[0]) * w),
    Math.round(a[1] + (b[1] - a[1]) * w),
    Math.round(a[2] + (b[2] - a[2]) * w),
  ];
}

function triplaARgbCadena(tripla: TriplaRgb): string {
  return `rgb(${tripla[0]}, ${tripla[1]}, ${tripla[2]})`;
}

/** Parámetros atmosféricos derivados de la escala Bortle y la altitud solar instantánea. */
export interface ParametrosCupulaBortle {
  readonly bortleNormalizado: EscalaBortle;
  readonly intensidadCupula: number;
  readonly intensidadEfectiva: number;
  readonly esCieloOscuro: boolean;
  readonly esCupulaUrbana: boolean;
}

const CURVA_CUPULA_POR_BORTLE: Readonly<Record<EscalaBortle, number>> = {
  1: 0,
  2: 0.03,
  3: 0.07,
  4: 0.15,
  5: 0.26,
  6: 0.38,
  7: 0.54,
  8: 0.72,
  9: 0.88,
};

/**
 * Calcula la curva de cúpula lumínica según la escala Bortle (1–9) y la altura solar actual:
 * - Bajo Bortle <= 3: cielo profundo de máximo contraste en el cenit.
 * - Bajo Bortle >= 7: cúpula difusa en el horizonte (`alt < 25°`), atenuada en pleno día.
 */
export function calcularParametrosCupulaBortle(
  bortle: EscalaBortle,
  altitudSolDeg: number
): ParametrosCupulaBortle {
  const bortleNormalizado = normalizarEscalaBortle(bortle);
  const intensidadCupula = CURVA_CUPULA_POR_BORTLE[bortleNormalizado];
  const altSegura = Number.isFinite(altitudSolDeg) ? altitudSolDeg : -24;
  // Durante noche cerrada y crepúsculo astronómico la cúpula Bortle actúa al 100%; de día se atenúa
  const factorNoche =
    altSegura <= -12
      ? 1
      : altSegura >= 0
        ? 0.12
        : 1 - ((altSegura + 12) / 12) * 0.88;

  return {
    bortleNormalizado,
    intensidadCupula,
    intensidadEfectiva: Number((intensidadCupula * factorNoche).toFixed(4)),
    esCieloOscuro: bortleNormalizado <= 3,
    esCupulaUrbana: bortleNormalizado >= 7,
  };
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

const RGB_CENIT_OSCURO_PROFUNDO: TriplaRgb = [2, 4, 14];
const RGB_HORIZONTE_URBANO_BAJO: TriplaRgb = [74, 52, 42];
const RGB_HORIZONTE_URBANO_MEDIO: TriplaRgb = [118, 72, 42];
const RGB_HORIZONTE_URBANO_BORDE: TriplaRgb = [148, 86, 44];

/**
 * Interpola de forma continua el cielo oscuro según la altitud solar (`EstadoCrepusculoBoveda`)
 * y modula la cúpula atmosférica por contaminación lumínica (`EscalaBortle` 1–9).
 * En Bortle 4 durante noche cerrada o día pleno reutiliza constantes precalculadas sin asignaciones extra.
 */
function calcularPaletaCrepusculoOscuro(
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  bortle: EscalaBortle = BORTLE_POR_DEFECTO
): PaletaCrepusculoCalculada {
  const alt =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? estadoCrepusculo.altitudSolDeg
      : -24;
  const cupula = calcularParametrosCupulaBortle(bortle, alt);

  const primera = PARADAS_CREPUSCULO_OSCURO[0];
  const ultima = PARADAS_CREPUSCULO_OSCURO[PARADAS_CREPUSCULO_OSCURO.length - 1];

  if (cupula.bortleNormalizado === BORTLE_POR_DEFECTO) {
    if (alt <= primera.altitudDeg) {
      return PALETA_CREPUSCULO_NOCHE_OSCURA;
    }
    if (alt >= ultima.altitudDeg) {
      return PALETA_CREPUSCULO_DIA_OSCURO;
    }
  }

  let cenitTripla: TriplaRgb = primera.cenit;
  let medioTripla: TriplaRgb = primera.medio;
  let bajoTripla: TriplaRgb = primera.bajo;
  let horizonteTripla: TriplaRgb = primera.horizonte;
  let bordeTripla: TriplaRgb = primera.borde;
  let intensidadCalida = primera.intensidadCalida;

  if (alt >= ultima.altitudDeg) {
    cenitTripla = ultima.cenit;
    medioTripla = ultima.medio;
    bajoTripla = ultima.bajo;
    horizonteTripla = ultima.horizonte;
    bordeTripla = ultima.borde;
    intensidadCalida = ultima.intensidadCalida;
  } else if (alt > primera.altitudDeg) {
    for (let i = 0; i < PARADAS_CREPUSCULO_OSCURO.length - 1; i++) {
      const p0 = PARADAS_CREPUSCULO_OSCURO[i];
      const p1 = PARADAS_CREPUSCULO_OSCURO[i + 1];
      if (alt >= p0.altitudDeg && alt <= p1.altitudDeg) {
        const t = (alt - p0.altitudDeg) / (p1.altitudDeg - p0.altitudDeg);
        cenitTripla = mezclarTriplasRgb(p0.cenit, p1.cenit, t);
        medioTripla = mezclarTriplasRgb(p0.medio, p1.medio, t);
        bajoTripla = mezclarTriplasRgb(p0.bajo, p1.bajo, t);
        horizonteTripla = mezclarTriplasRgb(p0.horizonte, p1.horizonte, t);
        bordeTripla = mezclarTriplasRgb(p0.borde, p1.borde, t);
        intensidadCalida = p0.intensidadCalida + (p1.intensidadCalida - p0.intensidadCalida) * t;
        break;
      }
    }
  }

  if (cupula.esCieloOscuro) {
    // Contraste máximo en el cenit para Bortle 1–3
    const profundidadOscura = (4 - cupula.bortleNormalizado) / 3;
    const pesoOscuro = profundidadOscura * (alt <= -12 ? 0.65 : 0.25);
    cenitTripla = mezclarTriplasRgb(cenitTripla, RGB_CENIT_OSCURO_PROFUNDO, pesoOscuro);
    medioTripla = mezclarTriplasRgb(medioTripla, [4, 11, 28], pesoOscuro * 0.75);
    bajoTripla = mezclarTriplasRgb(bajoTripla, [8, 21, 48], pesoOscuro * 0.55);
  } else if (cupula.bortleNormalizado >= 5) {
    // Cúpula cálida/urbana difusa progresiva cerca del horizonte (especialmente marcada en Bortle >= 7, alt < 25°)
    const pesoUrbano = cupula.intensidadEfectiva;
    const factorExtraUrbano = cupula.esCupulaUrbana ? 1 : 0.45;
    cenitTripla = mezclarTriplasRgb(cenitTripla, [14, 21, 38], pesoUrbano * 0.28 * factorExtraUrbano);
    medioTripla = mezclarTriplasRgb(medioTripla, [26, 36, 58], pesoUrbano * 0.35 * factorExtraUrbano);
    bajoTripla = mezclarTriplasRgb(bajoTripla, RGB_HORIZONTE_URBANO_BAJO, pesoUrbano * 0.52 * factorExtraUrbano);
    horizonteTripla = mezclarTriplasRgb(
      horizonteTripla,
      RGB_HORIZONTE_URBANO_MEDIO,
      pesoUrbano * 0.74 * factorExtraUrbano
    );
    bordeTripla = mezclarTriplasRgb(
      bordeTripla,
      RGB_HORIZONTE_URBANO_BORDE,
      pesoUrbano * 0.88 * factorExtraUrbano
    );
  }

  return {
    cenit: triplaARgbCadena(cenitTripla),
    medio: triplaARgbCadena(medioTripla),
    bajo: triplaARgbCadena(bajoTripla),
    horizonte: triplaARgbCadena(horizonteTripla),
    borde: triplaARgbCadena(bordeTripla),
    intensidadCalida,
  };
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
  id?: string;
  texto: string;
  x: number;
  y: number;
  color: string;
  fuente: string;
  alineacion: CanvasTextAlign;
  altura: number;
  prioridad?: number;
  lineaBase?: CanvasTextBaseline;
  sombraContraste?: boolean;
  /** Opacidad opcional en `[0, 1]` modulada por el perfil LOD. */
  opacidad?: number;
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

/** Nivel de zoom a partir del cual se oculta el icono de observador para no tapar astros. */
export const UMBRAL_ZOOM_OCULTAR_OBSERVADOR = 1.35;

/**
 * Calcula la opacidad discreta del marcador del observador según contexto de proyección,
 * nivel de zoom e interacción activa (astro seleccionado, retícula de encuadre o regla angular).
 * Devuelve `0` en modo 3D sin AR, con `zoom > 1.35×` o durante cualquier interacción activa.
 */
export function calcularOpacidadIconoObservador(
  opciones: Readonly<OpcionesIconoObservador>
): number {
  if (!opciones.visibleEnContexto || opciones.hayInteraccionActiva) {
    return 0;
  }
  const zoomSeguro = Number.isFinite(opciones.zoom) ? opciones.zoom : 1;
  if (zoomSeguro > UMBRAL_ZOOM_OCULTAR_OBSERVADOR) {
    return 0;
  }
  const progresoZoom = Math.max(
    0,
    Math.min(1, (zoomSeguro - 1) / (UMBRAL_ZOOM_OCULTAR_OBSERVADOR - 1))
  );
  return Number((0.56 * (1 - progresoZoom * 0.72)).toFixed(3));
}

/**
 * Dibuja la retícula cenital astronómica minimalista (`+` discreto, aro discontinuo tenue y `90°`)
 * para la vista `2d` del planisferio cenital, con radio reducido y baja opacidad para nunca tapar astros.
 */
function dibujarReticulaCenital2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  escala: number,
  opacidad: number
): void {
  const radioAro = 5.8 * escala;
  const huecoCentro = 2.0 * escala;
  const largoBrazo = 7.4 * escala;

  const colores =
    tema === 'rojo'
      ? {
          cruz: 'rgba(220, 38, 38, 0.72)',
          aro: 'rgba(153, 27, 27, 0.52)',
          punto: 'rgba(239, 68, 68, 0.78)',
          etiqueta: 'rgba(220, 38, 38, 0.7)',
        }
      : tema === 'claro'
        ? {
            cruz: 'rgba(3, 105, 161, 0.68)',
            aro: 'rgba(2, 132, 199, 0.42)',
            punto: 'rgba(3, 105, 161, 0.8)',
            etiqueta: 'rgba(12, 74, 110, 0.72)',
          }
        : {
            cruz: 'rgba(125, 211, 252, 0.65)',
            aro: 'rgba(56, 189, 248, 0.4)',
            punto: 'rgba(186, 230, 253, 0.78)',
            etiqueta: 'rgba(125, 211, 252, 0.68)',
          };

  ctx.save();
  ctx.globalAlpha = opacidad;

  // Aro discontinuo tenue del cenit
  ctx.beginPath();
  ctx.setLineDash([2.0 * escala, 2.2 * escala]);
  ctx.arc(x, y, radioAro, 0, Math.PI * 2);
  ctx.lineWidth = 0.85 * escala;
  ctx.strokeStyle = colores.aro;
  ctx.stroke();
  ctx.setLineDash([]);

  // Cruz de precisión (+) con hueco central para no tapar astros cenitales
  ctx.beginPath();
  ctx.moveTo(x - largoBrazo, y);
  ctx.lineTo(x - huecoCentro, y);
  ctx.moveTo(x + huecoCentro, y);
  ctx.lineTo(x + largoBrazo, y);
  ctx.moveTo(x, y - largoBrazo);
  ctx.lineTo(x, y - huecoCentro);
  ctx.moveTo(x, y + huecoCentro);
  ctx.lineTo(x, y + largoBrazo);
  ctx.lineWidth = 0.9 * escala;
  ctx.lineCap = 'round';
  ctx.strokeStyle = colores.cruz;
  ctx.stroke();

  // Punto cenital mínimo
  ctx.beginPath();
  ctx.arc(x, y, 0.9 * escala, 0, Math.PI * 2);
  ctx.fillStyle = colores.punto;
  ctx.fill();

  // Etiqueta discreta 90° junto a la retícula cenital
  ctx.font = `${(8.5 * escala).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = colores.etiqueta;
  ctx.fillText('90°', x + radioAro + 2.2 * escala, y - radioAro + 1.8 * escala);

  ctx.restore();
}

/**
 * Dibuja la referencia discreta del observador en la bóveda celeste respetando `OpcionesIconoObservador`:
 * - En modo 3D sin AR, con `zoom > 1.35×` o con interacción activa (astro seleccionado, encuadre o regla):
 *   se oculta completamente para no estorbar ni tapar astros.
 * - En modo `'2d'` cenital sin zoom: retícula cenital minimalista (`+`, aro discontinuo y `90°`).
 * - En modo `'3d'` únicamente cuando `visibleEnContexto: true` (AR activo): marca minimalista de horizonte.
 * Devuelve `true` si el marcador se dibujó en el lienzo, o `false` si fue ocultado.
 */
export function dibujarMarcadorObservador(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  nivelZoom = 1,
  modo: '2d' | '3d' = '3d',
  opciones?: Readonly<OpcionesIconoObservador>
): boolean {
  const opcionesEfectivas: OpcionesIconoObservador = opciones ?? {
    visibleEnContexto: modo === '2d',
    zoom: nivelZoom,
    hayInteraccionActiva: false,
  };
  const opacidad = calcularOpacidadIconoObservador(opcionesEfectivas);
  if (opacidad <= 0) {
    return false;
  }

  const escala = 1 / Math.sqrt(Math.max(1, nivelZoom));

  if (modo === '2d') {
    dibujarReticulaCenital2D(ctx, x, y, tema, escala, opacidad);
    return true;
  }

  // En modo 3D con AR activo: aro compacto y marcas discretas sobre el origen del horizonte (sin silueta intrusiva)
  const radioAnillo = 6.8 * escala;

  const colores =
    tema === 'rojo'
      ? {
          fondoAnillo: 'rgba(0, 0, 0, 0.72)',
          bordeAnillo: 'rgba(220, 38, 38, 0.78)',
          nucleo: '#ef4444',
          marcas: 'rgba(153, 27, 27, 0.68)',
        }
      : tema === 'claro'
        ? {
            fondoAnillo: 'rgba(248, 250, 252, 0.76)',
            bordeAnillo: 'rgba(29, 78, 216, 0.72)',
            nucleo: '#1e3a8a',
            marcas: 'rgba(29, 78, 216, 0.58)',
          }
        : {
            fondoAnillo: 'rgba(2, 6, 23, 0.64)',
            bordeAnillo: 'rgba(56, 189, 248, 0.7)',
            nucleo: '#bae6fd',
            marcas: 'rgba(56, 189, 248, 0.56)',
          };

  ctx.save();
  ctx.globalAlpha = opacidad;

  // Pequeñas marcas cardinales discretas
  const inicioMarca = radioAnillo + 1.2 * escala;
  const finMarca = inicioMarca + 2.2 * escala;
  ctx.strokeStyle = colores.marcas;
  ctx.lineWidth = 1.0 * escala;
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

  // Aro compacto de posición AR
  ctx.beginPath();
  ctx.arc(x, y, radioAnillo, 0, Math.PI * 2);
  ctx.fillStyle = colores.fondoAnillo;
  ctx.fill();
  ctx.lineWidth = 1.05 * escala;
  ctx.strokeStyle = colores.bordeAnillo;
  ctx.stroke();

  // Punto central mínimo del observador
  ctx.beginPath();
  ctx.arc(x, y, 1.8 * escala, 0, Math.PI * 2);
  ctx.fillStyle = colores.nucleo;
  ctx.fill();

  ctx.restore();
  return true;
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
 * Cuando `mostrarGraduacionFina` es `false` (modo LOD limpio), mantiene únicamente
 * las 4 marcas cardinales discretas cada 90° para despejar el perímetro celeste.
 */
function dibujarAnilloAzimutal2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  factorTrazo: number,
  azimutCamaraDeg = 0,
  mostrarGraduacionFina = true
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

  if (mostrarGraduacionFina) {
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
  }

  // Marcas destacadas cada 45°/90° (o solo cardinales 90° en modo LOD limpio)
  const pasoDestacado = mostrarGraduacionFina ? 45 : 90;
  ctx.beginPath();
  for (let az = 0; az < 360; az += pasoDestacado) {
    const rad = ((az - azimutSeguro) * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const esPrincipal = az % 90 === 0;
    const rInicio = radio - (esPrincipal ? 2.5 : 1.2) * factorTrazo;
    const rFin = mostrarGraduacionFina
      ? radioExterior + (esPrincipal ? 5.2 : 3.6) * factorTrazo
      : radio + 4.4 * factorTrazo;
    ctx.moveTo(cx - rInicio * sinA, cy - rInicio * cosA);
    ctx.lineTo(cx - rFin * sinA, cy - rFin * cosA);
  }
  ctx.lineWidth = (mostrarGraduacionFina ? 1.5 : 1.25) * factorTrazo;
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
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  bortle: EscalaBortle = BORTLE_POR_DEFECTO,
  perfilLod?: PerfilLodBoveda
): void {
  const { centroX: cx, centroY: cy, radioHorizonte: radio } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);
  const altSolActual =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? estadoCrepusculo.altitudSolDeg
      : -24;
  const cupulaBortle = calcularParametrosCupulaBortle(bortle, altSolActual);
  const mostrarAnillos = perfilLod ? perfilLod.mostrarAnillosCenitales : true;
  const mostrarGraduacionFina = perfilLod ? perfilLod.mostrarGraduacionFinaAzimutal : true;

  ctx.fillStyle = paleta.background;
  ctx.fillRect(0, 0, ancho, alto);
  dibujarHaloAtmosferico(ctx, cx, cy, radio, tema);

  const paletaCrepusculo =
    tema === 'oscuro' ? calcularPaletaCrepusculoOscuro(estadoCrepusculo, bortle) : null;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, radio);
  if (tema === 'claro') {
    const hazeUrbana = cupulaBortle.esCupulaUrbana;
    if (incluirBajoHorizonte) {
      grad.addColorStop(0, '#d5e6fb');
      grad.addColorStop(0.45, '#edf5ff');
      grad.addColorStop(0.52, hazeUrbana ? '#e2e8f0' : '#d4e4f7');
      grad.addColorStop(1, '#c4d9f2');
    } else {
      grad.addColorStop(0, cupulaBortle.esCieloOscuro ? '#cfe2fa' : '#d5e6fb');
      grad.addColorStop(0.56, paleta.domeSurface);
      grad.addColorStop(0.84, hazeUrbana ? '#f1f5f9' : '#eef6ff');
      grad.addColorStop(0.94, hazeUrbana ? '#e2ebf6' : '#dceafb');
      grad.addColorStop(1, hazeUrbana ? '#dbe6f4' : '#c6dff9');
    }
  } else if (tema === 'rojo') {
    const rojoBajo = cupulaBortle.esCupulaUrbana
      ? '#2b0404'
      : cupulaBortle.esCieloOscuro
        ? '#0f0101'
        : '#1a0202';
    const rojoExtincion = cupulaBortle.esCupulaUrbana
      ? '#3a0606'
      : cupulaBortle.esCieloOscuro
        ? '#160202'
        : '#240303';
    const rojoBorde = cupulaBortle.esCupulaUrbana
      ? '#450a0a'
      : cupulaBortle.esCieloOscuro
        ? '#1d0202'
        : '#2f0505';
    if (incluirBajoHorizonte) {
      grad.addColorStop(0, '#000000');
      grad.addColorStop(0.38, '#090000');
      grad.addColorStop(0.49, cupulaBortle.esCupulaUrbana ? '#3b0707' : '#240303');
      grad.addColorStop(0.53, '#080000');
      grad.addColorStop(1, '#000000');
    } else {
      grad.addColorStop(0, '#000000');
      grad.addColorStop(0.56, cupulaBortle.esCieloOscuro ? '#040000' : '#090000');
      grad.addColorStop(0.76, rojoBajo);
      grad.addColorStop(0.91, rojoExtincion);
      grad.addColorStop(1, rojoBorde);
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
    grad.addColorStop(0.73, paletaCrepusculo.bajo);
    grad.addColorStop(0.88, paletaCrepusculo.horizonte);
    grad.addColorStop(0.95, paletaCrepusculo.borde);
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
  ctx.shadowBlur = tema === 'claro' ? 3 : 6;
  ctx.lineWidth = (incluirBajoHorizonte ? 1.35 : 1.85) * factorTrazo;
  ctx.strokeStyle = incluirBajoHorizonte ? paleta.gridPrimary : paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  const azimutCamaraSeguro = Number.isFinite(parametros.azimutCamaraDeg)
    ? parametros.azimutCamaraDeg
    : 0;
  dibujarAnilloAzimutal2D(
    ctx,
    cx,
    cy,
    radio,
    paleta,
    tema,
    factorTrazo,
    azimutCamaraSeguro,
    mostrarGraduacionFina
  );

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

  if (mostrarAnillos) {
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
  }

  ctx.font = `bold ${tamanoCardinal}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const parametrosCardinales: ParametrosProyeccionBoveda = {
    ...parametros,
    incluirBajoHorizonte: false,
  };
  for (const { label, az, destacar } of CARDINALES) {
    if (!mostrarGraduacionFina && az % 90 !== 0) continue;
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

/**
 * Traza la silueta exterior exacta de la semiesfera celeste 3D (`alt >= 0°`):
 * combina el arco frontal del horizonte (`alt = 0°`) con el arco superior del limbo
 * proyectado en perspectiva, garantizando continuidad C1 sin picos ni desbordes.
 */
function trazarContornoCupula3D(
  ctx: CanvasRenderingContext2D,
  parametros: ParametrosProyeccionBoveda
): { radioLimbo3D: number; baseY: number } {
  const parametrosSinZoom: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: false,
  };
  const radioLimbo3D =
    parametros.radioHorizonte * FACTOR_RADIO_BOVEDA_3D * FACTOR_LIMBO_ESFERA_3D;
  const baseY = calcularBaseY3D(
    parametros.centroY,
    parametros.radioHorizonte,
    parametros.altitudCamaraDeg
  );

  const tiltRad = (parametros.altitudCamaraDeg * Math.PI) / 180;
  const denom = DISTANCIA_CAMARA_BOVEDA_3D * Math.cos(tiltRad);

  ctx.beginPath();
  if (denom > 1.001) {
    // Ángulo exacto de tangencia entre el ecuador del horizonte (alt = 0°) y el limbo (zRot = 1/D)
    const alphaDeg = (Math.acos(-1 / denom) * 180) / Math.PI;
    const azInicio = alphaDeg;
    const azFin = 360 - alphaDeg;
    const pasosArco = 36;

    let puntoIzq = { x: parametros.centroX - radioLimbo3D, y: baseY };
    let puntoDer = { x: parametros.centroX + radioLimbo3D, y: baseY };

    for (let i = 0; i <= pasosArco; i += 1) {
      const azRel = azInicio + ((azFin - azInicio) * i) / pasosArco;
      const p = proyectarCoordenadasHorizontalesBase(
        0,
        parametros.azimutCamaraDeg + azRel,
        parametrosSinZoom
      );
      if (i === 0) {
        ctx.moveTo(p.x, p.y);
        puntoIzq = p;
      } else {
        ctx.lineTo(p.x, p.y);
      }
      if (i === pasosArco) {
        puntoDer = p;
      }
    }

    const angDer = Math.atan2(puntoDer.y - baseY, puntoDer.x - parametros.centroX);
    const angIzq = Math.atan2(puntoIzq.y - baseY, puntoIzq.x - parametros.centroX);
    ctx.arc(parametros.centroX, baseY, radioLimbo3D, angDer, angIzq, true);
    ctx.closePath();
  } else {
    // Inclinación muy alta (~cenital): el contorno visible coincide con el anillo cerrado del horizonte
    const pasosHorizonte = 72;
    for (let i = 0; i <= pasosHorizonte; i += 1) {
      const az = (i / pasosHorizonte) * 360;
      const p = proyectarCoordenadasHorizontalesBase(0, az, parametrosSinZoom);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
  }

  return { radioLimbo3D, baseY };
}

export function dibujarBaseMapa3D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1,
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  bortle: EscalaBortle = BORTLE_POR_DEFECTO,
  perfilLod?: PerfilLodBoveda
): void {
  const { centroX: cx, centroY: cy, azimutCamaraDeg } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);
  const altSolActual =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? estadoCrepusculo.altitudSolDeg
      : -24;
  const cupulaBortle = calcularParametrosCupulaBortle(bortle, altSolActual);
  const mostrarAnillos = perfilLod ? perfilLod.mostrarAnillosCenitales : true;
  const mostrarGraduacionFina = perfilLod ? perfilLod.mostrarGraduacionFinaAzimutal : true;

  // 1. Fondo exterior del observatorio (nunca inundado por el cielo diurno)
  ctx.fillStyle = tema === 'rojo' ? '#000000' : paleta.background;
  ctx.fillRect(0, 0, ancho, alto);

  const paletaCrepusculo =
    tema === 'oscuro' ? calcularPaletaCrepusculoOscuro(estadoCrepusculo, bortle) : null;

  // 2. Atmósfera diurna/crepuscular/nocturna recortada estrictamente dentro de la cúpula celeste 3D
  ctx.save();
  const { radioLimbo3D, baseY } = trazarContornoCupula3D(ctx, parametros);
  ctx.clip();

  const radioAtmosfera = Math.max(parametros.radioHorizonte * 1.12, radioLimbo3D * 1.18);
  const cenit = proyectarCoordenadasHorizontalesBase(90, azimutCamaraDeg, parametros);
  const gradCupula = ctx.createRadialGradient(
    cenit.x,
    cenit.y,
    6,
    cx,
    Math.min(cy, baseY),
    radioAtmosfera
  );
  if (tema === 'claro') {
    gradCupula.addColorStop(0, cupulaBortle.esCieloOscuro ? '#cfe2fa' : '#d5e6fb');
    gradCupula.addColorStop(0.54, paleta.domeSurface);
    gradCupula.addColorStop(0.84, cupulaBortle.esCupulaUrbana ? '#f1f5f9' : '#eef6ff');
    gradCupula.addColorStop(1, cupulaBortle.esCupulaUrbana ? '#dbe6f4' : '#cfe3fa');
  } else if (tema === 'rojo') {
    gradCupula.addColorStop(0, '#000000');
    gradCupula.addColorStop(0.54, cupulaBortle.esCieloOscuro ? '#050000' : '#0a0000');
    gradCupula.addColorStop(
      0.84,
      cupulaBortle.esCupulaUrbana ? '#3b0707' : cupulaBortle.esCieloOscuro ? '#160202' : '#240303'
    );
    gradCupula.addColorStop(1, cupulaBortle.esCupulaUrbana ? '#450a0a' : '#2a0404');
  } else if (paletaCrepusculo) {
    gradCupula.addColorStop(0, paletaCrepusculo.cenit);
    gradCupula.addColorStop(0.46, paletaCrepusculo.medio);
    gradCupula.addColorStop(0.74, paletaCrepusculo.bajo);
    gradCupula.addColorStop(0.88, paletaCrepusculo.horizonte);
    gradCupula.addColorStop(1, paletaCrepusculo.borde);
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
      radioAtmosfera * 0.68,
      false
    );
  }
  ctx.restore();

  // Contorno sutil del limbo de la cúpula celeste para separar con nitidez el domo del fondo exterior
  ctx.save();
  trazarContornoCupula3D(ctx, parametros);
  ctx.lineWidth = 1.0 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo'
      ? 'rgba(153, 27, 27, 0.55)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.34)'
        : 'rgba(125, 211, 252, 0.24)';
  ctx.stroke();
  ctx.restore();

  // 3. Plano interior del horizonte (alt = 0°): transición atmosférica/terreno elegante y coherente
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
    ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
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
      gradHorizonte.addColorStop(0, 'rgba(14, 0, 0, 0.54)');
      gradHorizonte.addColorStop(0.76, 'rgba(28, 2, 2, 0.46)');
      gradHorizonte.addColorStop(1, 'rgba(52, 6, 6, 0.4)');
    } else {
      // Interpola suavemente el plano del horizonte entre noche cerrada (<= -12°) y pleno día (>= 4°)
      const factorLuzHorizonte = Math.max(0, Math.min(1, (altSolActual + 12) / 16));
      const centroRgb = mezclarTriplasRgb([5, 12, 26], [16, 44, 78], factorLuzHorizonte);
      const medioRgb = mezclarTriplasRgb([10, 22, 46], [28, 66, 108], factorLuzHorizonte);
      const bordeRgb = mezclarTriplasRgb([20, 46, 84], [58, 108, 158], factorLuzHorizonte);
      const alfaCentro = (0.44 - factorLuzHorizonte * 0.14).toFixed(3);
      const alfaMedio = (0.36 - factorLuzHorizonte * 0.1).toFixed(3);
      const alfaBorde = (0.28 - factorLuzHorizonte * 0.04).toFixed(3);
      gradHorizonte.addColorStop(
        0,
        `rgba(${centroRgb[0]}, ${centroRgb[1]}, ${centroRgb[2]}, ${alfaCentro})`
      );
      gradHorizonte.addColorStop(
        0.75,
        `rgba(${medioRgb[0]}, ${medioRgb[1]}, ${medioRgb[2]}, ${alfaMedio})`
      );
      gradHorizonte.addColorStop(
        1,
        `rgba(${bordeRgb[0]}, ${bordeRgb[1]}, ${bordeRgb[2]}, ${alfaBorde})`
      );
    }
    ctx.fillStyle = gradHorizonte;
    ctx.fill();
  }

  ctx.save();
  ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
  ctx.shadowBlur = tema === 'claro' ? 3 : 6;
  ctx.lineWidth = (tema === 'claro' ? 1.85 : 1.75) * factorTrazo;
  ctx.strokeStyle = paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  // Graduación azimutal exterior 3D: completa o minimalista (solo 90°) según perfil LOD
  ctx.save();
  const parametrosMarca45: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.058 };
  const parametrosMarca90: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.072 };

  if (mostrarGraduacionFina) {
    const parametrosAroExterior: ParametrosProyeccionBoveda = {
      ...parametros,
      factorRadio: 1.038,
    };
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

    const parametrosMarca15: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.045 };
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
  }

  const pasoDestacado3D = mostrarGraduacionFina ? 45 : 90;
  ctx.beginPath();
  for (let az = 0; az < 360; az += pasoDestacado3D) {
    const p0 = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    const p1 = proyectarCoordenadasHorizontalesBase(
      0,
      az,
      az % 90 === 0 ? parametrosMarca90 : parametrosMarca45
    );
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
  }
  ctx.lineWidth = (mostrarGraduacionFina ? 1.45 : 1.25) * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo' ? '#ef4444' : tema === 'claro' ? '#0c4a6e' : paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  if (mostrarAnillos) {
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
  }

  // Puntos cardinales en el perímetro del horizonte 3D
  ctx.font = `bold ${tamanoCardinal}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const parametrosCardinales: ParametrosProyeccionBoveda = {
    ...parametros,
    factorRadio: 1.12,
  };
  for (const { label, az, destacar } of CARDINALES) {
    if (!mostrarGraduacionFina && az % 90 !== 0) continue;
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

interface CacheBufferViaLactea {
  clave: string;
  canvas: HTMLCanvasElement;
}

let cacheBufferViaLactea: CacheBufferViaLactea | null = null;

/** Libera explícitamente la memoria del buffer offscreen cacheado de la Vía Láctea y muestras de horizonte. */
export function limpiarCacheViaLacteaOffscreen(): void {
  if (cacheBufferViaLactea) {
    cacheBufferViaLactea.canvas.width = 0;
    cacheBufferViaLactea.canvas.height = 0;
    cacheBufferViaLactea = null;
  }
  limpiarCacheMuestrasHorizonte();
}

function cuantizarDimensionBucket(valor: number): number {
  const seguro = Number.isFinite(valor) && valor > 0 ? valor : 128;
  return Math.max(128, Math.min(384, Math.ceil(seguro / 64) * 64));
}

/** Generador pseudoaleatorio determinista (LCG) para motas de polvo/nebulosidad sin parpadeo. */
function crearPrngDeterminista(semillaInicial: number): () => number {
  let estado = semillaInicial >>> 0;
  return () => {
    estado = (Math.imul(estado, 1_664_525) + 1_013_904_223) >>> 0;
    return estado / 4_294_967_296;
  };
}

/**
 * Crea o reutiliza un único `<canvas>` offscreen cuadrado cacheado por `(tema, ladoBucket)`
 * con capas procedurales de bruma galáctica, motas de polvo y filamentos tenues.
 * Al normalizar por `Math.min(ancho, alto)` evita realocar memoria al girar entre vertical y horizontal.
 * En entornos sin soporte de canvas 2D offscreen (p. ej. jsdom/Vitest) devuelve `null` de forma segura.
 */
export function obtenerBufferViaLacteaOffscreen(
  tema: TemaVisual,
  anchoReferencia: number,
  altoReferencia: number
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }

  const anchoValido = Number.isFinite(anchoReferencia) && anchoReferencia > 0 ? anchoReferencia : 128;
  const altoValido = Number.isFinite(altoReferencia) && altoReferencia > 0 ? altoReferencia : 128;
  const ladoBucket = cuantizarDimensionBucket(Math.min(anchoValido, altoValido));
  const anchoBucket = ladoBucket;
  const altoBucket = ladoBucket;
  const clave = `${tema}:${anchoBucket}x${altoBucket}`;

  if (cacheBufferViaLactea && cacheBufferViaLactea.clave === clave) {
    return cacheBufferViaLactea.canvas;
  }

  let canvasOff: HTMLCanvasElement;
  if (cacheBufferViaLactea) {
    canvasOff = cacheBufferViaLactea.canvas;
  } else {
    canvasOff = document.createElement('canvas');
  }
  canvasOff.width = anchoBucket;
  canvasOff.height = altoBucket;

  let ctxOff: CanvasRenderingContext2D | null;
  try {
    ctxOff = canvasOff.getContext('2d');
  } catch {
    limpiarCacheViaLacteaOffscreen();
    return null;
  }
  if (!ctxOff || typeof ctxOff.createRadialGradient !== 'function') {
    limpiarCacheViaLacteaOffscreen();
    return null;
  }

  ctxOff.clearRect(0, 0, anchoBucket, altoBucket);

  const cx = anchoBucket / 2;
  const cy = altoBucket / 2;
  const radioMax = Math.min(cx, cy);
  const paletaNebula =
    tema === 'rojo'
      ? {
          bruma: '185, 28, 28',
          mota: '220, 38, 38',
          polvo: '69, 10, 10',
        }
      : tema === 'claro'
        ? {
            bruma: '71, 85, 105',
            mota: '100, 116, 139',
            polvo: '51, 65, 85',
          }
        : {
            bruma: '148, 184, 232',
            mota: '196, 218, 252',
            polvo: '30, 41, 78',
          };

  // Capa 1: halo galáctico difuso a lo largo del plano galáctico
  const gradBase = ctxOff.createRadialGradient(cx, cy, 0, cx, cy, radioMax);
  gradBase.addColorStop(0, `rgba(${paletaNebula.bruma}, 0.28)`);
  gradBase.addColorStop(0.36, `rgba(${paletaNebula.bruma}, 0.16)`);
  gradBase.addColorStop(0.68, `rgba(${paletaNebula.polvo}, 0.06)`);
  gradBase.addColorStop(1, `rgba(${paletaNebula.bruma}, 0)`);
  ctxOff.beginPath();
  ctxOff.arc(cx, cy, radioMax, 0, Math.PI * 2);
  ctxOff.fillStyle = gradBase;
  ctxOff.fill();

  // Capa 2: grumos suaves de nubes estelares más densas hacia el eje galáctico + motas finas
  const prng = crearPrngDeterminista(anchoBucket * 73856093 + altoBucket * 19349663);
  const totalNubes = 28;
  for (let i = 0; i < totalNubes; i += 1) {
    const uX = (prng() * 2 - 1) * radioMax * 0.72;
    const uY = (prng() * 2 - 1) * radioMax * 0.42;
    const nx = cx + uX;
    const ny = cy + uY;
    const distNorm = Math.min(1, Math.hypot(uX, uY) / radioMax);
    const rn = radioMax * (0.14 + prng() * 0.24);
    const alfa = (0.055 + prng() * 0.075) * (1 - distNorm * 0.75);
    const gradNube = ctxOff.createRadialGradient(nx, ny, 0, nx, ny, rn);
    gradNube.addColorStop(0, `rgba(${paletaNebula.mota}, ${alfa.toFixed(4)})`);
    gradNube.addColorStop(0.55, `rgba(${paletaNebula.bruma}, ${(alfa * 0.42).toFixed(4)})`);
    gradNube.addColorStop(1, `rgba(${paletaNebula.bruma}, 0)`);
    ctxOff.beginPath();
    ctxOff.arc(nx, ny, rn, 0, Math.PI * 2);
    ctxOff.fillStyle = gradNube;
    ctxOff.fill();
  }

  const totalMotas = 58;
  for (let i = 0; i < totalMotas; i += 1) {
    const uX = (prng() * 2 - 1) * radioMax * 0.78;
    const uY = (prng() * 2 - 1) * radioMax * 0.56;
    const mx = cx + uX;
    const my = cy + uY;
    const distNorm = Math.min(1, Math.hypot(uX, uY) / radioMax);
    const rMota = 0.65 + prng() * 1.25;
    const alfaMota = (0.08 + prng() * 0.14) * (1 - distNorm * 0.8);
    ctxOff.beginPath();
    ctxOff.arc(mx, my, rMota, 0, Math.PI * 2);
    ctxOff.fillStyle = `rgba(${paletaNebula.mota}, ${alfaMota.toFixed(4)})`;
    ctxOff.fill();
  }

  // Capa 3: Gran Grieta central de polvo oscuro mediante atenuación orgánica determinista
  ctxOff.save();
  if ('globalCompositeOperation' in ctxOff) {
    ctxOff.globalCompositeOperation = 'destination-out';
  }
  const segmentosGrieta = 14;
  for (let i = 0; i < segmentosGrieta; i += 1) {
    const t = i / (segmentosGrieta - 1);
    const gx = cx + (t - 0.5) * radioMax * 1.38;
    const gy = cy + Math.sin(t * Math.PI * 2.2) * radioMax * 0.08 + (prng() - 0.5) * radioMax * 0.06;
    const radioGrieta = radioMax * (0.08 + prng() * 0.09);
    const fuerzaCentro = 1 - Math.abs(t - 0.5) * 1.45;
    const alfaRecorte = Math.max(0.08, Math.min(0.42, (0.24 + prng() * 0.18) * fuerzaCentro));
    const gradGrieta = ctxOff.createRadialGradient(gx, gy, 0, gx, gy, radioGrieta);
    gradGrieta.addColorStop(0, `rgba(0, 0, 0, ${alfaRecorte.toFixed(4)})`);
    gradGrieta.addColorStop(0.6, `rgba(0, 0, 0, ${(alfaRecorte * 0.45).toFixed(4)})`);
    gradGrieta.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctxOff.beginPath();
    ctxOff.arc(gx, gy, radioGrieta, 0, Math.PI * 2);
    ctxOff.fillStyle = gradGrieta;
    ctxOff.fill();
  }
  ctxOff.restore();

  cacheBufferViaLactea = {
    clave,
    canvas: canvasOff,
  };
  return canvasOff;
}

/**
 * Calcula un factor `[0, 1]` de contraste crepuscular para estructuras tenues (Vía Láctea y micro-campo)
 * delegando en la función SSOT `calcularFactoresVisibilidadSolarBoveda`.
 */
function calcularFactorCrepusculoCieloProfundo(estadoCrepusculo?: EstadoCrepusculoBoveda): number {
  if (!estadoCrepusculo || !Number.isFinite(estadoCrepusculo.altitudSolDeg)) {
    return 1;
  }
  return calcularFactoresVisibilidadSolarBoveda(estadoCrepusculo.altitudSolDeg).factorCieloProfundo;
}

/**
 * Factor de densidad natural a lo largo del plano galáctico:
 * acentúa las nubes estelares hacia Sagitario (centro galáctico) y Cisne
 * frente al anticentro galáctico (Tauro/Auriga).
 */
function calcularFactorBrazoGalactico(indiceNodo: number): number {
  // Nodos 0..3 y 21..24: Sagitario/Escorpio/Carina; 4..7: Águila/Cisne
  if (indiceNodo <= 3 || indiceNodo >= 21) return 1.0;
  if (indiceNodo <= 7) return 0.9;
  if (indiceNodo >= 17) return 0.84;
  return 0.64;
}

/**
 * Dibuja una bruma galáctica difusa multicapa de la Vía Láctea mediante gradientes radiales
 * suaves (`createRadialGradient`) y buffer offscreen procedural con nubes estelares y Gran Grieta
 * por `(tema, ladoBucket)` proyectados con `proyectarCoordenadasHorizontales`.
 * Modula su intensidad por contaminación lumínica Bortle y fase crepuscular, y recorta
 * siempre al interior de la bóveda (`ctx.clip()`) preservando el sellado en Filtro Rojo.
 */
export function dibujarViaLacteaSutil(
  ctx: CanvasRenderingContext2D,
  nodosHorizontales: readonly PuntoHorizontal[],
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  nivelZoom = 1,
  bortle: EscalaBortle = BORTLE_POR_DEFECTO,
  estadoCrepusculo?: EstadoCrepusculoBoveda
): void {
  if (nodosHorizontales.length < 2 || !(parametros.radioHorizonte > 0)) return;

  const factorCrepusculo = calcularFactorCrepusculoCieloProfundo(estadoCrepusculo);
  if (factorCrepusculo <= 0.01) return;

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

  const bortleSeguro = normalizarEscalaBortle(bortle);
  const factorBortleViaLactea =
    bortleSeguro <= 3
      ? 1
      : bortleSeguro <= 5
        ? 0.78
        : bortleSeguro <= 7
          ? 0.38
          : 0.12;

  const rgb =
    tema === 'rojo'
      ? '185, 28, 28'
      : tema === 'claro'
        ? '71, 85, 105'
        : '165, 195, 235';
  const escalaTema = tema === 'claro' ? 0.52 : tema === 'rojo' ? 0.88 : 1;
  const factorZoom = 1 / Math.pow(Math.max(1, nivelZoom), 0.2);
  const radioBase = parametros.radioHorizonte * 0.16 * factorZoom;
  const bufferNebulosidad = obtenerBufferViaLacteaOffscreen(
    tema,
    parametros.anchoLogico ?? parametros.tamanoLogico,
    parametros.altoLogico ?? parametros.tamanoLogico
  );
  const puedeEstamparBuffer =
    bufferNebulosidad !== null && typeof ctx.drawImage === 'function';
  const soportaRotacionSprite =
    typeof ctx.translate === 'function' && typeof ctx.rotate === 'function';

  ctx.save();

  // Recorte estricto al interior de la bóveda del horizonte para evitar desbordes
  if (parametros.modo === '2d') {
    const radioHorizonteReal = parametros.incluirBajoHorizonte
      ? parametros.radioHorizonte * 0.5
      : parametros.radioHorizonte;
    ctx.beginPath();
    ctx.arc(parametros.centroX, parametros.centroY, radioHorizonteReal, 0, Math.PI * 2);
  } else {
    trazarContornoCupula3D(ctx, parametrosEnLienzo);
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

    const factorBrazo = calcularFactorBrazoGalactico(i);
    const deltaAz = normalizarDeltaAngularDeg(desde.acimut, hasta.acimut);
    for (let paso = 0; paso < SUBDIVISIONES_VIA_LACTEA; paso++) {
      const t = paso / SUBDIVISIONES_VIA_LACTEA;
      const altitudDeg = desde.altitud + (hasta.altitud - desde.altitud) * t;
      if (altitudDeg <= ALTITUD_MINIMA_VIA_LACTEA_DEG) continue;

      const factorHorizonte = Math.max(
        0,
        Math.min(1, (altitudDeg - ALTITUD_MINIMA_VIA_LACTEA_DEG) / RANGO_ATENUACION_HORIZONTE_DEG)
      );
      if (factorHorizonte <= 0) continue;

      const acimutDeg = normalizeDegrees(desde.acimut + deltaAz * t);
      const punto = proyectarCoordenadasHorizontales(altitudDeg, acimutDeg, parametrosEnLienzo);
      if (!punto.visible || !Number.isFinite(punto.x) || !Number.isFinite(punto.y)) continue;

      const escalaPerspectiva =
        parametros.modo === '3d'
          ? Math.max(0.75, Math.min(1.25, punto.escala ?? 1))
          : 1;
      const radio = radioBase * escalaPerspectiva;
      const intensidadLocal =
        factorHorizonte * escalaTema * factorBortleViaLactea * factorCrepusculo * factorBrazo;
      const alfaCentro = Math.min(OPACIDAD_MAXIMA_VIA_LACTEA, OPACIDAD_MAXIMA_VIA_LACTEA * intensidadLocal);
      const alfaMedio = Math.min(OPACIDAD_MAXIMA_VIA_LACTEA, 0.009 * intensidadLocal);

      const grad = ctx.createRadialGradient(punto.x, punto.y, 0, punto.x, punto.y, radio);
      grad.addColorStop(0, `rgba(${rgb}, ${alfaCentro.toFixed(4)})`);
      grad.addColorStop(0.5, `rgba(${rgb}, ${alfaMedio.toFixed(4)})`);
      grad.addColorStop(1, `rgba(${rgb}, 0)`);

      ctx.beginPath();
      ctx.arc(punto.x, punto.y, radio, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Estampado orientado del buffer offscreen multicapa (nubes estelares + Gran Grieta)
      if (puedeEstamparBuffer && paso === 0) {
        const diametroSprite = radio * 2.25;
        const alfaSprite = Number((0.15 * intensidadLocal).toFixed(4));
        if (alfaSprite > 0.003) {
          ctx.save();
          ctx.globalAlpha = alfaSprite;
          if (soportaRotacionSprite) {
            const puntoSiguiente = proyectarCoordenadasHorizontales(
              hasta.altitud,
              hasta.acimut,
              parametrosEnLienzo
            );
            const anguloTangente =
              puntoSiguiente.visible &&
              Number.isFinite(puntoSiguiente.x) &&
              Number.isFinite(puntoSiguiente.y)
                ? Math.atan2(puntoSiguiente.y - punto.y, puntoSiguiente.x - punto.x)
                : 0;
            ctx.translate(punto.x, punto.y);
            ctx.rotate(anguloTangente);
            ctx.drawImage(
              bufferNebulosidad,
              -diametroSprite / 2,
              -diametroSprite / 2,
              diametroSprite,
              diametroSprite
            );
          } else {
            ctx.drawImage(
              bufferNebulosidad,
              punto.x - diametroSprite / 2,
              punto.y - diametroSprite / 2,
              diametroSprite,
              diametroSprite
            );
          }
          ctx.restore();
        }
      }
    }
  }

  ctx.restore();
}

/** Estrella del micro-campo de fondo ya transformada a coordenadas horizontales. */
export interface EstrellaMicroHorizontal {
  readonly altitud: number;
  readonly acimut: number;
  readonly magnitudAparente: number;
  readonly indiceColorBV: number;
}

/**
 * Transforma un micro-campo estelar ecuatorial (`generarMicroCampoEstelar`) a coordenadas
 * horizontales reutilizando una única matriz `Rotation_EQJ_HOR` de `astronomy-engine`.
 * Garantiza que las estrellas de fondo giren solidariamente con la esfera celeste.
 */
export function calcularMicroCampoHorizontal(
  estrellasMicro: readonly EstrellaMicroFondo[],
  latitud: number,
  longitud: number,
  fecha: Date
): EstrellaMicroHorizontal[] {
  if (
    estrellasMicro.length === 0 ||
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud) ||
    !(fecha instanceof Date) ||
    Number.isNaN(fecha.getTime())
  ) {
    return [];
  }

  const proyectadas = proyectarLoteEcuatorialAHorizontal(estrellasMicro, {
    latitude: latitud,
    longitude: longitud,
    date: fecha,
  });

  const resultado: EstrellaMicroHorizontal[] = [];
  for (let i = 0; i < proyectadas.length; i += 1) {
    const est = estrellasMicro[i];
    const hor = proyectadas[i];
    resultado.push({
      altitud: hor.altitudeDeg,
      acimut: hor.azimuthDeg,
      magnitudAparente: est.magnitudAparente,
      indiceColorBV: est.indiceColorBV,
    });
  }
  return resultado;
}

/**
 * Renderiza el micro-campo estelar ecuatorial de fondo con atenuación realista por Bortle,
 * fase crepuscular y extinción atmosférica cerca del horizonte (`0°–12°`).
 * Sin animación de centelleo continua para ahorrar CPU/batería; sellado a rojo puro en Filtro Rojo.
 */
export function dibujarMicroCampoEstelar(
  ctx: CanvasRenderingContext2D,
  microEstrellas: readonly EstrellaMicroHorizontal[],
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  tema: TemaVisual,
  soloPorEncimaHorizonte: boolean,
  bortle: EscalaBortle = BORTLE_POR_DEFECTO,
  nivelZoom = 1,
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  perfilLod?: PerfilLodBoveda
): void {
  if (microEstrellas.length === 0) return;
  if (perfilLod && !perfilLod.mostrarMicroCampoFondo) return;

  const factorCrepusculo = calcularFactorCrepusculoCieloProfundo(estadoCrepusculo);
  if (factorCrepusculo <= 0.02) return;

  const bortleSeguro = normalizarEscalaBortle(bortle);
  // Cielos oscuros (Bortle 1–3) revelan el micro-campo con claridad natural; urbanos (8–9) lo atenúan mucho
  const factorBortle =
    bortleSeguro <= 3
      ? 1
      : bortleSeguro <= 5
        ? 0.72
        : bortleSeguro <= 7
          ? 0.42
          : 0.2;
  const factorZoom = Math.min(1.25, 0.85 + Math.max(0, nivelZoom - 1) * 0.12);
  const escalaRadio = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const factorTema = tema === 'claro' ? 0.36 : tema === 'rojo' ? 0.72 : 0.84;

  // Límite de magnitud efectiva del micro-campo según Bortle y zoom
  const magCorteBortle =
    bortleSeguro <= 3 ? 6.2 : bortleSeguro <= 5 ? 5.85 : bortleSeguro <= 7 ? 5.3 : 4.85;
  const magCorte = Math.min(6.2, magCorteBortle + Math.max(0, nivelZoom - 1) * 0.22);

  ctx.save();
  for (let i = 0; i < microEstrellas.length; i += 1) {
    const est = microEstrellas[i];
    if (soloPorEncimaHorizonte && est.altitud < 1) continue;
    if (est.magnitudAparente > magCorte) continue;

    const factorExtincion =
      est.altitud >= 0 ? calcularFactorExtincionAtmosferica(est.altitud) : 0.18;
    const brilloNorm = Math.max(0.18, Math.min(1, (6.35 - est.magnitudAparente) / 2.2));
    const alfa = Math.min(
      0.72,
      brilloNorm * factorExtincion * factorBortle * factorCrepusculo * factorZoom * factorTema
    );
    if (alfa < 0.03) continue;

    const pos = proyectarFn(est.altitud, est.acimut);
    if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y)) continue;

    const radio = (0.55 + brilloNorm * 0.5) * Math.max(0.8, Math.min(1.15, pos.escala)) * escalaRadio;
    ctx.globalAlpha = Number(alfa.toFixed(3));
    if (tema === 'rojo') {
      ctx.fillStyle = brilloNorm > 0.6 ? '#dc2626' : '#991b1b';
    } else if (tema === 'claro') {
      ctx.fillStyle = '#475569';
    } else {
      ctx.fillStyle = obtenerColorEstrellaBV(est.indiceColorBV, 'oscuro', '#cbd5e1');
    }

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, radio, 0, Math.PI * 2);
    ctx.fill();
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
  >,
  perfilLod?: PerfilLodBoveda,
  estadoCrepusculo?: EstadoCrepusculoBoveda
): EtiquetaPendiente[] {
  const candidatasEtiquetas: Array<{ altitud: number; etiqueta: EtiquetaPendiente }> = [];
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteConst = ((destacada ? 12.5 : 11) * escalaFuente).toFixed(2);
  const factoresSolar =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? calcularFactoresVisibilidadSolarBoveda(estadoCrepusculo.altitudSolDeg)
      : null;
  const modulacionSolarLineas =
    !destacada && factoresSolar ? 0.42 + 0.58 * factoresSolar.factorEstrellasDebiles : 1;
  const opacidadLineaBase = destacada
    ? 1
    : (perfilLod ? Math.max(0.08, Math.min(1, perfilLod.opacidadConstelaciones)) : 1) *
      modulacionSolarLineas;
  const opacidadEtiquetaConst = destacada
    ? 1
    : (perfilLod ? Math.max(0.15, Math.min(1, perfilLod.opacidadEtiquetasConstelaciones)) : 1) *
      (factoresSolar?.esDia ? 0.72 : 1);
  const maxEtiquetasBaseConst =
    !destacada && perfilLod ? perfilLod.maxEtiquetasConstelaciones : Number.POSITIVE_INFINITY;
  const maxEtiquetasConst =
    !destacada && factoresSolar?.esDia
      ? Math.min(maxEtiquetasBaseConst, 5)
      : maxEtiquetasBaseConst;

  ctx.save();
  ctx.strokeStyle = destacada
    ? tema === 'rojo'
      ? '#ef4444'
      : paleta.highlightAccent
    : paleta.constellationLine;
  ctx.lineWidth =
    (destacada ? (tema === 'claro' ? 2.4 : 2.1) : tema === 'claro' ? 1.15 : 0.92) *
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

      ctx.globalAlpha = esBajoHorizonte
        ? (destacada ? 0.55 : 0.4) * opacidadLineaBase
        : opacidadLineaBase;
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

      const umbralAltitudEtiqueta =
        !destacada && factoresSolar?.esDia
          ? 24
          : !destacada && perfilLod && perfilLod.densidad === 'limpia' && nivelZoom < 1.6
            ? 18
            : 5;
      if (destacada || (!soloPorEncimaHorizonte || constelacion.centroAltitud >= umbralAltitudEtiqueta)) {
        candidatasEtiquetas.push({
          altitud: constelacion.centroAltitud,
          etiqueta: {
            id: `const-${constelacion.codigo}`,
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
                : `500 ${tamanoFuenteConst}px system-ui, sans-serif`,
            alineacion: 'center',
            altura: (destacada ? 12.5 : 11) * escalaFuente,
            prioridad: destacada
              ? PRIORIDAD_ETIQUETA_LIENZO.ASTRO_SELECCIONADO
              : PRIORIDAD_ETIQUETA_LIENZO.CONSTELACION,
            opacidad: opacidadEtiquetaConst,
          },
        });
      }
    }
  }

  ctx.restore();
  if (!destacada && candidatasEtiquetas.length > maxEtiquetasConst) {
    candidatasEtiquetas.sort((a, b) => b.altitud - a.altitud);
    return candidatasEtiquetas.slice(0, maxEtiquetasConst).map((item) => item.etiqueta);
  }
  return candidatasEtiquetas.map((item) => item.etiqueta);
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
    id: `const-sel-${constelacion.codigo}`,
    texto: `${constelacion.nombreEs} (${constelacion.codigo})`,
    x: posCentro.x,
    y: posCentro.y,
    color: colores.etiqueta,
    fuente: `bold ${tamanoFuente}px system-ui, sans-serif`,
    alineacion: 'center',
    altura: 13 * escalaFuente,
    prioridad: PRIORIDAD_ETIQUETA_LIENZO.ASTRO_SELECCIONADO,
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
        id: `starhop-${ruta.objetivoId}`,
        texto: `${ruta.estrellaGuiaNombre} (guía)`,
        x: posGuia.x + radioGuia + 4 * escalaFuente,
        y: posGuia.y - 3 * escalaFuente,
        color: colores.etiquetaTexto,
        fuente: `600 ${(10.5 * escalaFuente).toFixed(2)}px system-ui, sans-serif`,
        alineacion: 'left',
        altura: 11 * escalaFuente,
        prioridad: PRIORIDAD_ETIQUETA_LIENZO.ASTRO_SELECCIONADO,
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

/**
 * Devuelve la tripleta RGB calibrada del halo espectral de una estrella brillante por índice B-V.
 * En `tema === 'rojo'` garantiza espectro estrictamente monocromático rojo.
 */
function obtenerRgbHaloEspectralBV(
  bv: number | undefined,
  tema: TemaVisual,
  colorEstrella: string
): string {
  if (tema === 'rojo') return '239, 68, 68';
  if (bv === undefined || !Number.isFinite(bv)) {
    return hexARgbTriplet(colorEstrella, tema === 'claro' ? '15, 23, 42' : '248, 250, 252');
  }
  if (tema === 'claro') {
    if (bv < 0.0) return '29, 78, 216';
    if (bv < 0.45) return '30, 64, 175';
    if (bv < 0.9) return '15, 23, 42';
    if (bv < 1.35) return '146, 64, 14';
    return '153, 27, 27';
  }
  // Calibración espectral realista en cielo nocturno (O/B -> A -> F -> G -> K -> M)
  if (bv < -0.08) return '147, 197, 253';
  if (bv < 0.25) return '224, 242, 254';
  if (bv < 0.58) return '254, 249, 195';
  if (bv < 0.92) return '253, 224, 71';
  if (bv < 1.4) return '253, 186, 116';
  return '251, 146, 60';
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
  nivelZoom = 1,
  perfilLod?: PerfilLodBoveda,
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  idEstrellaSeleccionada?: string | null
): EtiquetaPendiente[] {
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteEstrella = (11.5 * escalaFuente).toFixed(2);
  const factoresSolar =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? calcularFactoresVisibilidadSolarBoveda(estadoCrepusculo.altitudSolDeg)
      : null;
  const factorEstrellasDebiles = factoresSolar ? factoresSolar.factorEstrellasDebiles : 1;
  const factorHalosEstelares = factoresSolar ? factoresSolar.factorHalosEstelares : 1;

  const magMaxEtiquetaBase = nivelZoom > 2.5 ? 4.0 : nivelZoom > 1.5 ? 3.2 : 2.1;
  const magMaxEtiquetaLod = perfilLod
    ? perfilLod.densidad === 'limpia' && nivelZoom < 1.5
      ? 1.55
      : Math.min(magMaxEtiquetaBase, perfilLod.magnitudLimiteEstrellas - 0.6)
    : magMaxEtiquetaBase;
  const magMaxEtiqueta = factoresSolar?.esDia
    ? Math.min(magMaxEtiquetaLod, 0.8)
    : magMaxEtiquetaLod;

  const maxEtiquetasBase = nivelZoom > 2.5 ? 72 : nivelZoom > 1.5 ? 48 : 24;
  const maxEtiquetasLod = perfilLod ? perfilLod.maxEtiquetasEstrellas : maxEtiquetasBase;
  const maxEtiquetas = factoresSolar?.esDia ? Math.min(maxEtiquetasLod, 4) : maxEtiquetasLod;
  const opacidadEtiquetaEstrella =
    (perfilLod ? Math.max(0.2, Math.min(1, perfilLod.opacidadEtiquetasEstrellas)) : 1) *
    (factoresSolar?.esDia ? 0.82 : 1);
  const factorRadioEstrella = 1 / Math.sqrt(nivelZoom);

  const limiteExterno =
    typeof magnitudLimiteVisible === 'number' && Number.isFinite(magnitudLimiteVisible)
      ? magnitudLimiteVisible
      : Number.POSITIVE_INFINITY;
  const limiteLod = perfilLod ? perfilLod.magnitudLimiteEstrellas : Number.POSITIVE_INFINITY;
  const limiteSolar =
    factorEstrellasDebiles < 1
      ? 1.2 + factorEstrellasDebiles * 5.4
      : Number.POSITIVE_INFINITY;
  const limiteMagnitud = Math.min(limiteExterno, limiteLod, limiteSolar);

  const visibles = estrellas
    .filter(
      (est) =>
        (!soloPorEncimaHorizonte || est.altitud >= 0) &&
        (est.magnitud <= limiteMagnitud ||
          (idEstrellaSeleccionada != null && est.id === idEstrellaSeleccionada))
    )
    .map((est) => ({ pos: proyectarFn(est.altitud, est.acimut), data: est }))
    .sort((a, b) => a.pos.profundidad - b.pos.profundidad);

  const candidatasEtiquetas: { mag: number; etiqueta: EtiquetaPendiente }[] = [];

  for (const { pos, data } of visibles) {
    // Óptica refinada: núcleos puntuales más nítidos evitando discos "de pegatina"
    const tamanoBase = Math.max(0.85, 3.05 - data.magnitud * 0.54);
    const tamano =
      tamanoBase * Math.max(0.75, Math.min(1.22, pos.escala)) * factorRadioEstrella;
    const colorEstrella = obtenerColorEstrellaBV(
      data.indiceColorBV,
      tema,
      paleta.starDefault
    );
    const esBajoHorizonte = data.altitud < 0;
    const factorExtincion = esBajoHorizonte
      ? 0.4
      : calcularFactorExtincionAtmosferica(data.altitud);
    const esSeleccionada = idEstrellaSeleccionada != null && data.id === idEstrellaSeleccionada;
    const factorVisSolar =
      esSeleccionada || factorEstrellasDebiles >= 0.999
        ? 1
        : 0.42 + 0.58 * factorEstrellasDebiles;
    const alfaFinalEstrella = factorExtincion * factorVisSolar;

    ctx.save();
    if (alfaFinalEstrella < 0.999) {
      ctx.globalAlpha = Number(alfaFinalEstrella.toFixed(3));
    }

    // Difracción sutil y halo radial gradual según B-V y magnitud para estrellas brillantes (mag < 1.6),
    // atenuados en crepúsculo y suprimidos a pleno día (factorHalosEstelares === 0)
    if (data.magnitud < 1.6 && factorHalosEstelares > 0.04) {
      const factorBrillo =
        Math.min(1, Math.max(0.32, (1.6 - data.magnitud) / 3.0)) * factorHalosEstelares;
      const radioHalo = tamano * (3.15 + factorBrillo * 1.55);
      const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, radioHalo);
      const rgbEstrella = obtenerRgbHaloEspectralBV(data.indiceColorBV, tema, colorEstrella);
      if (tema === 'rojo') {
        const alfaCentro = ((0.28 + factorBrillo * 0.14) * factorHalosEstelares).toFixed(3);
        const alfaMedio = ((0.11 + factorBrillo * 0.06) * factorHalosEstelares).toFixed(3);
        const alfaBorde = ((0.035 + factorBrillo * 0.025) * factorHalosEstelares).toFixed(3);
        halo.addColorStop(0, `rgba(239, 68, 68, ${alfaCentro})`);
        halo.addColorStop(0.32, `rgba(220, 38, 38, ${alfaMedio})`);
        halo.addColorStop(0.68, `rgba(153, 27, 27, ${alfaBorde})`);
        halo.addColorStop(1, 'rgba(153, 27, 27, 0)');
      } else if (tema === 'claro') {
        const alfaCentro = ((0.16 + factorBrillo * 0.1) * factorHalosEstelares).toFixed(3);
        const alfaMedio = ((0.06 + factorBrillo * 0.04) * factorHalosEstelares).toFixed(3);
        halo.addColorStop(0, `rgba(${rgbEstrella}, ${alfaCentro})`);
        halo.addColorStop(0.42, `rgba(${rgbEstrella}, ${alfaMedio})`);
        halo.addColorStop(1, `rgba(${rgbEstrella}, 0)`);
      } else {
        const alfaCentro = ((0.38 + factorBrillo * 0.22) * factorHalosEstelares).toFixed(3);
        const alfaMedio = ((0.15 + factorBrillo * 0.1) * factorHalosEstelares).toFixed(3);
        const alfaBorde = ((0.045 + factorBrillo * 0.035) * factorHalosEstelares).toFixed(3);
        halo.addColorStop(0, `rgba(${rgbEstrella}, ${alfaCentro})`);
        halo.addColorStop(0.32, `rgba(${rgbEstrella}, ${alfaMedio})`);
        halo.addColorStop(0.66, `rgba(${rgbEstrella}, ${alfaBorde})`);
        halo.addColorStop(1, `rgba(${rgbEstrella}, 0)`);
      }
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radioHalo, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();

      // 4 puntas de difracción muy finas y sutiles limitadas a mag < 0.8 (atenuadas en claro, crepúsculo y bajo zoom < 1.2x)
      if (data.magnitud < 0.8) {
        const factorAtenuacionZoom = (nivelZoom < 1.2 ? 0.56 : 1) * factorHalosEstelares;
        const escalaZoomEspiga = 1 + Math.min(0.4, Math.max(0, nivelZoom - 1) * 0.1);
        const largoEspiga =
          tamano * (2.25 + factorBrillo * 1.15) * escalaZoomEspiga * (nivelZoom < 1.2 ? 0.82 : 1);
        const rgbDifraccion = tema === 'rojo' ? '239, 68, 68' : rgbEstrella;
        const alfaBaseEspiga =
          tema === 'rojo'
            ? (0.34 + factorBrillo * 0.12) * factorAtenuacionZoom
            : tema === 'claro'
              ? (0.16 + factorBrillo * 0.08) * factorAtenuacionZoom
              : (0.38 + factorBrillo * 0.16) * factorAtenuacionZoom;
        const colorCentroEspiga = `rgba(${rgbDifraccion}, ${alfaBaseEspiga.toFixed(3)})`;
        const colorExtremoEspiga = `rgba(${rgbDifraccion}, 0)`;

        ctx.lineCap = 'round';
        ctx.lineWidth = 0.58 * factorRadioEstrella;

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

    // Núcleo estelar puntual nítido en estrellas brillantes (solo en oscuro; en rojo se preserva espectro rojo puro)
    if (data.magnitud < 1.8 && tema === 'oscuro') {
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, Math.max(0.5, tamano * 0.44), 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
      ctx.fill();
    }
    ctx.restore();

    if (data.nombre && data.magnitud <= magMaxEtiqueta) {
      candidatasEtiquetas.push({
        mag: data.magnitud,
        etiqueta: {
          id: `est-${data.id}`,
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
          prioridad:
            data.magnitud < 1.5
              ? PRIORIDAD_ETIQUETA_LIENZO.ESTRELLA_BRILLANTE
              : PRIORIDAD_ETIQUETA_LIENZO.ESTRELLA_SECUNDARIA,
          opacidad: opacidadEtiquetaEstrella,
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

/**
 * Renderiza la morfología nítida y proporcional de un objeto de cielo profundo (DSO):
 * - En vistas de campo amplio (`nivelZoom < 2.0×` sin selección): iconos geométricos
 *   limpios y contenidos sin manchas difusas grandes.
 * - Al acercar (`nivelZoom >= 2.0×`) o cuando el objeto está seleccionado/en foco:
 *   emerge progresivamente la morfología difusa detallada (halo multicapa, núcleo suave).
 * En `tema === 'rojo'` utiliza exclusivamente espectro rojo calibrado.
 */
function dibujarMorfologiaDsoSutil(
  ctx: CanvasRenderingContext2D,
  obj: MessierCalculado,
  x: number,
  y: number,
  escalaPerspectiva: number,
  escalaDetalle: number,
  factorTrazo: number,
  tema: TemaVisual,
  colorContorno: string,
  nivelZoom = 1,
  mostrarDetalleCompleto = false
): number {
  const params = calcularParametrosMorfologiaDso(
    obj.id,
    obj.tipo,
    obj.magnitud,
    escalaDetalle,
    factorTrazo
  );
  const factorDetalleZoom = mostrarDetalleCompleto
    ? 1
    : Math.min(1, Math.max(0, (nivelZoom - 1.5) / 1.0));
  const factorTamanoCampoAmplio = 0.84 + 0.16 * factorDetalleZoom;
  const r = params.radioPx * escalaPerspectiva * factorTamanoCampoAmplio;

  const rgbRelleno =
    tema === 'rojo'
      ? '220, 38, 38'
      : tema === 'claro'
        ? '4, 120, 87'
        : params.tipo === 'galaxia'
          ? '226, 232, 240'
          : params.tipo === 'nebulosa'
            ? '110, 231, 183'
            : params.tipo === 'cumulo_globular'
              ? '253, 230, 138'
              : '147, 197, 253';

  const rgbNucleo =
    tema === 'rojo'
      ? '239, 68, 68'
      : tema === 'claro'
        ? '6, 95, 70'
        : params.tipo === 'cumulo_globular'
          ? '254, 243, 199'
          : '241, 245, 249';

  ctx.save();
  ctx.strokeStyle = colorContorno;
  ctx.lineWidth = 1.0 * factorTrazo;

  if (params.tipo === 'galaxia') {
    const rx = r * (1.18 + 0.16 * factorDetalleZoom);
    const ry = rx * params.elipticidad;
    if (typeof ctx.ellipse === 'function') {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, params.anguloPosicionRad, 0, Math.PI * 2);
      const alfaRelleno = params.opacidad * (0.09 + 0.14 * factorDetalleZoom);
      ctx.fillStyle = `rgba(${rgbRelleno}, ${alfaRelleno.toFixed(3)})`;
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(x, y, rx * 0.34, ry * 0.38, params.anguloPosicionRad, 0, Math.PI * 2);
      const alfaNucleo = params.opacidad * (0.28 + 0.22 * factorDetalleZoom);
      ctx.fillStyle = `rgba(${rgbNucleo}, ${alfaNucleo.toFixed(3)})`;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (params.tipo === 'nebulosa') {
    const radioHalo = r * (0.9 + 0.55 * factorDetalleZoom);
    const alfaCentro = params.opacidad * (0.14 + 0.2 * factorDetalleZoom);
    const gradNeb = ctx.createRadialGradient(x, y, 0, x, y, radioHalo);
    gradNeb.addColorStop(0, `rgba(${rgbRelleno}, ${alfaCentro.toFixed(3)})`);
    gradNeb.addColorStop(0.55, `rgba(${rgbRelleno}, ${(alfaCentro * 0.35).toFixed(3)})`);
    gradNeb.addColorStop(1, `rgba(${rgbRelleno}, 0)`);
    ctx.beginPath();
    ctx.arc(x, y, radioHalo, 0, Math.PI * 2);
    ctx.fillStyle = gradNeb;
    ctx.fill();

    // Segunda nube orgánica reservada para vistas ampliadas (>= 1.8x) o selección explícita
    if (factorDetalleZoom > 0.25) {
      const dxNeb = Math.cos(params.anguloPosicionRad) * r * 0.34;
      const dyNeb = Math.sin(params.anguloPosicionRad) * r * 0.34;
      const gradNeb2 = ctx.createRadialGradient(
        x + dxNeb,
        y + dyNeb,
        0,
        x + dxNeb,
        y + dyNeb,
        r * 0.95
      );
      gradNeb2.addColorStop(
        0,
        `rgba(${rgbRelleno}, ${(params.opacidad * 0.2 * factorDetalleZoom).toFixed(3)})`
      );
      gradNeb2.addColorStop(1, `rgba(${rgbRelleno}, 0)`);
      ctx.beginPath();
      ctx.arc(x + dxNeb, y + dyNeb, r * 0.95, 0, Math.PI * 2);
      ctx.fillStyle = gradNeb2;
      ctx.fill();
    }

    // Contorno romboidal limpio y nítido
    ctx.globalAlpha *= 0.82;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.85);
    ctx.lineTo(x + r * 0.85, y);
    ctx.lineTo(x, y + r * 0.85);
    ctx.lineTo(x - r * 0.85, y);
    ctx.closePath();
    ctx.stroke();
  } else if (params.tipo === 'cumulo_globular') {
    if (factorDetalleZoom > 0.2) {
      const radioHalo = r * (1.0 + 0.28 * factorDetalleZoom);
      const gradGlob = ctx.createRadialGradient(x, y, 0, x, y, radioHalo);
      gradGlob.addColorStop(
        0,
        `rgba(${rgbNucleo}, ${(params.opacidad * 0.56 * factorDetalleZoom).toFixed(3)})`
      );
      gradGlob.addColorStop(
        0.48,
        `rgba(${rgbRelleno}, ${(params.opacidad * 0.22 * factorDetalleZoom).toFixed(3)})`
      );
      gradGlob.addColorStop(1, `rgba(${rgbRelleno}, 0)`);
      ctx.beginPath();
      ctx.arc(x, y, radioHalo, 0, Math.PI * 2);
      ctx.fillStyle = gradGlob;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.8, r * 0.28), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgbNucleo}, ${(params.opacidad * 0.55).toFixed(3)})`;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x, y, r * 0.82, 0, Math.PI * 2);
    ctx.moveTo(x - r * 0.82, y);
    ctx.lineTo(x + r * 0.82, y);
    ctx.moveTo(x, y - r * 0.82);
    ctx.lineTo(x, y + r * 0.82);
    ctx.stroke();
  } else if (params.tipo === 'cumulo_abierto') {
    const cantidadMiembros = factorDetalleZoom > 0.25 ? 6 : 4;
    ctx.fillStyle = `rgba(${rgbNucleo}, ${(params.opacidad * 0.78).toFixed(3)})`;
    for (let k = 0; k < cantidadMiembros; k += 1) {
      const ang = params.anguloPosicionRad + k * 1.0472 + (k % 2) * 0.22;
      const dist = r * (0.24 + ((k * 37) % 10) * 0.055);
      const px = x + Math.cos(ang) * dist;
      const py = y + Math.sin(ang) * dist;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.6, 0.82 * factorTrazo), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.setLineDash([2 * factorTrazo, 2 * factorTrazo]);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    dibujarSimboloMessier(ctx, obj.tipo, x, y, r, colorContorno, factorTrazo);
  }

  ctx.restore();
  return r;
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
  nivelZoom = 1,
  perfilLod?: PerfilLodBoveda,
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  idsForzadosVisibles?: ReadonlySet<string>
): EtiquetaPendiente[] {
  const factoresSolar =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? calcularFactoresVisibilidadSolarBoveda(estadoCrepusculo.altitudSolDeg)
      : null;
  const factorCieloProfundo = factoresSolar ? factoresSolar.factorCieloProfundo : 1;

  // En pleno día (factorCieloProfundo <= 0.02) se ocultan los DSO salvo selección/ayuda activa explícita
  const soloForzadosPorSol = factorCieloProfundo <= 0.02;
  if (soloForzadosPorSol && (!idsForzadosVisibles || idsForzadosVisibles.size === 0)) {
    return [];
  }

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteMessier = (11 * escalaFuente).toFixed(2);
  const magMaxMessierBase = nivelZoom > 2.5 ? 11.0 : nivelZoom > 1.5 ? 9.5 : 8.0;
  const magMaxMessier = perfilLod
    ? perfilLod.densidad === 'limpia' && nivelZoom < 1.5
      ? 6.5
      : magMaxMessierBase
    : magMaxMessierBase;
  const maxEtiquetasBase = nivelZoom > 2.5 ? 90 : nivelZoom > 1.5 ? 55 : 28;
  const maxEtiquetasMessier = perfilLod ? perfilLod.maxEtiquetasMessier : maxEtiquetasBase;
  const escalaDetalle = perfilLod ? perfilLod.escalaDetalleMessier : 1;
  const colorMessier =
    tema === 'rojo' ? '#dc2626' : tema === 'claro' ? '#047857' : '#34d399';
  const visibles = messier
    .filter(
      (obj) =>
        (!soloPorEncimaHorizonte || obj.altitud >= 0) &&
        (!soloForzadosPorSol || Boolean(idsForzadosVisibles?.has(obj.id)))
    )
    .sort((a, b) => a.magnitud - b.magnitud);

  const etiquetas: EtiquetaPendiente[] = [];
  const mostrarTodosEtiquetados = visibles.length <= 25 && !perfilLod;

  for (const obj of visibles) {
    const esForzado = Boolean(idsForzadosVisibles?.has(obj.id));
    const pos = proyectarFn(obj.altitud, obj.acimut);
    const escalaPersp = Math.max(0.8, Math.min(1.2, pos.escala));
    const factorExtincion =
      obj.altitud < 0 ? 0.42 : calcularFactorExtincionAtmosferica(obj.altitud);
    const factorSolarObjeto = esForzado ? 1 : factorCieloProfundo;
    const alfaObjeto = factorExtincion * factorSolarObjeto;

    ctx.save();
    if (alfaObjeto < 0.999) {
      ctx.globalAlpha = Number(alfaObjeto.toFixed(3));
    }
    const r =
      soloForzadosPorSol && esForzado
        ? (() => {
            const radioIndicador = Math.max(3.4, 4.4 * factorTrazo * escalaPersp);
            dibujarSimboloMessier(
              ctx,
              obj.tipo,
              pos.x,
              pos.y,
              radioIndicador,
              colorMessier,
              factorTrazo
            );
            return radioIndicador;
          })()
        : dibujarMorfologiaDsoSutil(
            ctx,
            obj,
            pos.x,
            pos.y,
            escalaPersp,
            escalaDetalle,
            factorTrazo,
            tema,
            colorMessier,
            nivelZoom,
            esForzado
          );
    ctx.restore();

    if (
      (esForzado || mostrarTodosEtiquetados || obj.magnitud <= magMaxMessier) &&
      etiquetas.length < maxEtiquetasMessier
    ) {
      etiquetas.push({
        id: `messier-${obj.id}`,
        texto: obj.id,
        x: pos.x + r + 3 * escalaFuente,
        y: pos.y + 3 * escalaFuente,
        color: colorMessier,
        fuente: `${tamanoFuenteMessier}px ui-monospace, monospace`,
        alineacion: 'left',
        altura: 11 * escalaFuente,
        prioridad: PRIORIDAD_ETIQUETA_LIENZO.MESSIER,
        opacidad:
          (perfilLod ? perfilLod.opacidadEtiquetasEstrellas : 1) *
          (esForzado ? 1 : Math.max(0.35, factorCieloProfundo)),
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

    // Resplandor atmosférico orgánico multi-parada para la Luna sobre el horizonte,
    // proporcional a su iluminación y transparencia atmosférica (sin bandas ni bordes duros)
    if (esLuna && cuerpo.altitud > 0) {
      const transparenciaAtm = 0.65 + 0.35 * calcularFactorExtincionAtmosferica(cuerpo.altitud);
      const radioAtmosferaLuna = rCuerpo * (3.8 + fraccionIluminadaLuna * 4.4) + 4 * factorTrazo;
      const haloAtmLuna = ctx.createRadialGradient(
        pos.x,
        pos.y,
        rCuerpo * 0.85,
        pos.x,
        pos.y,
        radioAtmosferaLuna
      );
      if (tema === 'rojo') {
        const a0 = ((0.08 + fraccionIluminadaLuna * 0.16) * transparenciaAtm).toFixed(3);
        const a1 = ((0.045 + fraccionIluminadaLuna * 0.09) * transparenciaAtm).toFixed(3);
        const a2 = ((0.018 + fraccionIluminadaLuna * 0.04) * transparenciaAtm).toFixed(3);
        haloAtmLuna.addColorStop(0, `rgba(220, 38, 38, ${a0})`);
        haloAtmLuna.addColorStop(0.28, `rgba(185, 28, 28, ${a1})`);
        haloAtmLuna.addColorStop(0.62, `rgba(153, 27, 27, ${a2})`);
        haloAtmLuna.addColorStop(1, 'rgba(153, 27, 27, 0)');
      } else if (tema === 'claro') {
        const a0 = ((0.055 + fraccionIluminadaLuna * 0.12) * transparenciaAtm).toFixed(3);
        const a1 = ((0.024 + fraccionIluminadaLuna * 0.05) * transparenciaAtm).toFixed(3);
        haloAtmLuna.addColorStop(0, `rgba(71, 85, 105, ${a0})`);
        haloAtmLuna.addColorStop(0.45, `rgba(71, 85, 105, ${a1})`);
        haloAtmLuna.addColorStop(1, 'rgba(71, 85, 105, 0)');
      } else {
        const a0 = ((0.09 + fraccionIluminadaLuna * 0.22) * transparenciaAtm).toFixed(3);
        const a1 = ((0.048 + fraccionIluminadaLuna * 0.12) * transparenciaAtm).toFixed(3);
        const a2 = ((0.018 + fraccionIluminadaLuna * 0.045) * transparenciaAtm).toFixed(3);
        haloAtmLuna.addColorStop(0, `rgba(226, 232, 240, ${a0})`);
        haloAtmLuna.addColorStop(0.28, `rgba(186, 210, 236, ${a1})`);
        haloAtmLuna.addColorStop(0.62, `rgba(148, 163, 184, ${a2})`);
        haloAtmLuna.addColorStop(1, 'rgba(148, 163, 184, 0)');
      }
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radioAtmosferaLuna, 0, Math.PI * 2);
      ctx.fillStyle = haloAtmLuna;
      ctx.fill();
    }

    const radioHaloCuerpo =
      (esPlanetaDestacado ? rCuerpo * 3.15 : rCuerpo * 2.35) + 2.5 * factorTrazo;
    const haloCuerpo = ctx.createRadialGradient(
      pos.x,
      pos.y,
      rCuerpo * 0.35,
      pos.x,
      pos.y,
      radioHaloCuerpo
    );
    if (tema === 'rojo') {
      haloCuerpo.addColorStop(0, esPlanetaDestacado ? 'rgba(239, 68, 68, 0.34)' : 'rgba(220, 38, 38, 0.24)');
      haloCuerpo.addColorStop(0.35, 'rgba(220, 38, 38, 0.15)');
      haloCuerpo.addColorStop(0.68, 'rgba(153, 27, 27, 0.05)');
      haloCuerpo.addColorStop(1, 'rgba(153, 27, 27, 0)');
    } else if (tema === 'claro') {
      const rgb = hexARgbTriplet(colorCuerpo, '15, 23, 42');
      haloCuerpo.addColorStop(0, esPlanetaDestacado ? `rgba(${rgb}, 0.28)` : 'rgba(15, 23, 42, 0.16)');
      haloCuerpo.addColorStop(0.45, 'rgba(15, 23, 42, 0.08)');
      haloCuerpo.addColorStop(0.78, 'rgba(15, 23, 42, 0.025)');
      haloCuerpo.addColorStop(1, 'rgba(15, 23, 42, 0)');
    } else {
      const rgb = hexARgbTriplet(colorCuerpo, '248, 250, 252');
      haloCuerpo.addColorStop(0, esPlanetaDestacado ? `rgba(${rgb}, 0.42)` : `rgba(${rgb}, 0.26)`);
      haloCuerpo.addColorStop(0.34, esPlanetaDestacado ? `rgba(${rgb}, 0.2)` : `rgba(${rgb}, 0.11)`);
      haloCuerpo.addColorStop(0.66, esPlanetaDestacado ? `rgba(${rgb}, 0.065)` : `rgba(${rgb}, 0.035)`);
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
      id: `cuerpo-${cuerpo.id}`,
      texto: cuerpo.nombre,
      x: pos.x + rCuerpo + (esSaturno ? 10 : 6) * escalaFuente,
      y: pos.y + 4 * escalaFuente,
      color: tema === 'claro' ? paleta.labelText : colorCuerpo,
      fuente: `600 ${tamanoFuenteCuerpo}px system-ui, sans-serif`,
      alineacion: 'left',
      altura: 13 * escalaFuente,
      prioridad: PRIORIDAD_ETIQUETA_LIENZO.PLANETA_SOL_LUNA,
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
  const candidatas: CajaEtiquetaLienzo[] = [];
  const metadatosPorId = new Map<string, { sombraContraste?: boolean; opacidad?: number }>();

  ctx.save();

  for (let g = 0; g < grupos.length; g += 1) {
    const grupo = grupos[g];
    const prioridadGrupoFallback = Math.max(1, (grupos.length - g) * 10);
    for (let i = 0; i < grupo.length; i += 1) {
      const etiqueta = grupo[i];
      if (!etiqueta.texto) continue;
      ctx.font = etiqueta.fuente;
      const anchoMedido = ctx.measureText(etiqueta.texto).width;
      const idUnico = etiqueta.id ?? `g${g}-i${i}-${etiqueta.texto}`;
      metadatosPorId.set(idUnico, {
        sombraContraste: etiqueta.sombraContraste,
        opacidad: etiqueta.opacidad,
      });
      candidatas.push({
        id: idUnico,
        texto: etiqueta.texto,
        x: etiqueta.x,
        y: etiqueta.y,
        ancho: anchoMedido,
        alto: etiqueta.altura,
        prioridad: etiqueta.prioridad ?? prioridadGrupoFallback,
        alineacion: etiqueta.alineacion,
        lineaBase: etiqueta.lineaBase ?? 'alphabetic',
        colorTexto: etiqueta.color,
        colorHalo: paleta.labelHalo,
        fuente: etiqueta.fuente,
      });
    }
  }

  const resueltas = resolverColisionesEtiquetas(
    candidatas,
    { ancho: anchoCanvas, alto: altoCanvas },
    {
      padPx: PAD_COLISION_ETIQUETA_DEFECTO,
      obstaculos: cajasIniciales,
      permitirReubicacion: true,
      desplazamientoCandidatoPx: 7 * escalaFuente,
    }
  );

  for (const resuelta of resueltas) {
    const meta = metadatosPorId.get(resuelta.id);
    const opacidadEtiqueta =
      typeof meta?.opacidad === 'number' && Number.isFinite(meta.opacidad)
        ? Math.max(0.05, Math.min(1, meta.opacidad))
        : 1;
    const xTexto = nivelZoom <= 1.01 ? Math.round(resuelta.xFinal) : resuelta.xFinal;
    const yTexto = nivelZoom <= 1.01 ? Math.round(resuelta.yFinal) : resuelta.yFinal;
    ctx.font = resuelta.fuente;
    ctx.textAlign = resuelta.alineacionFinal;
    ctx.textBaseline = resuelta.lineaBase;
    ctx.globalAlpha = opacidadEtiqueta;

    // Halo fino nítido (sin shadowBlur blando) para contraste cristalino en los 3 temas
    const colorHaloContraste =
      tema === 'rojo'
        ? '#000000'
        : tema === 'claro'
          ? resuelta.colorHalo
          : meta?.sombraContraste
            ? 'rgba(2, 6, 23, 0.9)'
            : 'rgba(2, 6, 23, 0.72)';
    const grosorHalo =
      tema === 'claro'
        ? 3 * escalaFuente
        : (meta?.sombraContraste ? 2.6 : 2.1) * escalaFuente;
    dibujarTextoConHalo(
      ctx,
      resuelta.texto,
      xTexto,
      yTexto,
      resuelta.colorTexto,
      colorHaloContraste,
      grosorHalo
    );
  }
  ctx.globalAlpha = 1;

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
  nivelZoom = 1,
  movimientoReducido = false,
  progresoAdquisicion = 1
): void {
  if (!astroSeleccionado) return;

  const objetivo = interactivos.find(
    (item) => item.id === astroSeleccionado.id && item.categoria === astroSeleccionado.categoria
  );
  if (!objetivo) return;

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const faseSegura = movimientoReducido
    ? 0
    : Math.max(0, Math.min(1, Number.isFinite(fasePulso) ? fasePulso : 0.5));
  const progresoAdqSeguro = movimientoReducido
    ? 1
    : Math.max(0, Math.min(1, Number.isFinite(progresoAdquisicion) ? progresoAdquisicion : 1));
  const easedAdquisicion = calcularEasedOutCubico(progresoAdqSeguro);
  const aperturaAdquisicion = 1 - easedAdquisicion;

  const colorPrincipal = tema === 'rojo' ? '#ef4444' : paleta.highlightAccent;
  const colorAdquisicion =
    tema === 'rojo'
      ? '#991b1b'
      : tema === 'claro'
        ? '#0369a1'
        : '#7dd3fc';
  const colorOrbital =
    tema === 'rojo'
      ? 'rgba(153, 27, 27, 0.72)'
      : tema === 'claro'
        ? 'rgba(3, 105, 161, 0.55)'
        : 'rgba(125, 211, 252, 0.62)';
  const colorResplandor =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.72)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.75)';
  const radioBase = (objetivo.categoria === 'cuerpo' ? 14.5 : 11.5) * factorTrazo;
  const radioPulso = radioBase + faseSegura * 5 * factorTrazo;

  ctx.save();
  ctx.strokeStyle = colorPrincipal;
  ctx.shadowColor = colorResplandor;
  ctx.shadowBlur = tema === 'claro' ? 5 : 10;

  // Pulso de adquisición orbital: aro fino exterior que converge suavemente al iniciar/completar el vuelo
  if (aperturaAdquisicion > 0.01) {
    const radioAdquisicion = radioBase * (1.06 + aperturaAdquisicion * 1.45);
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = colorAdquisicion;
    ctx.globalAlpha = Math.max(0.18, Math.min(0.88, 0.24 + aperturaAdquisicion * 0.64));
    ctx.lineWidth = (1.1 + aperturaAdquisicion * 0.65) * factorTrazo;
    ctx.beginPath();
    ctx.arc(objetivo.x, objetivo.y, radioAdquisicion, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Anillo exterior pulsante (estático si prefers-reduced-motion: reduce)
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioPulso, 0, Math.PI * 2);
  ctx.globalAlpha = movimientoReducido ? 0.78 : 0.88 - faseSegura * 0.46;
  ctx.lineWidth = 1.65 * factorTrazo;
  ctx.stroke();

  // Anillo orbital inclinado sutil en torno al astro enfocado (micro-animación de enfoque)
  if (typeof ctx.ellipse === 'function') {
    const anguloOrbital = movimientoReducido ? -0.42 : -0.42 + (faseSegura - 0.5) * 0.34;
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = movimientoReducido ? 0.5 : 0.55 + faseSegura * 0.22;
    ctx.strokeStyle = colorOrbital;
    ctx.lineWidth = 1.05 * factorTrazo;
    ctx.beginPath();
    ctx.ellipse(
      objetivo.x,
      objetivo.y,
      radioBase * 1.48,
      radioBase * 0.54,
      anguloOrbital,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  // Anillo interior discontinuo de calibración
  ctx.globalAlpha = 0.96;
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase - factorTrazo, 0, Math.PI * 2);
  ctx.lineWidth = 1.25 * factorTrazo;
  ctx.setLineDash([3.2 * factorTrazo, 3.2 * factorTrazo]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cuatro marcas cardinales de mira + cuatro corchetes finos de adquisición que se cierran sobre el blanco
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

  // Corchetes de enfoque en las 4 esquinas (se ajustan suavemente desde el exterior hacia el objetivo)
  const offsetEsquina = radioBase + (2.5 + aperturaAdquisicion * 8.5) * factorTrazo;
  const brazoEsquina = (3.8 + aperturaAdquisicion * 1.4) * factorTrazo;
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
      id: `sat-${pase.idPase}`,
      texto: `${etiquetaCorta} · Mag ${magTexto}`,
      x: posIcono.x + 12 * escalaFuente,
      y: posIcono.y + 4 * escalaFuente,
      color: colores.etiqueta,
      fuente: `700 ${(11.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
      alineacion: 'left',
      altura: 12 * escalaFuente,
      prioridad: PRIORIDAD_ETIQUETA_LIENZO.SATELITE,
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
      id: `encuadre-${encuadre.astroId ?? 'activo'}`,
      texto: etiquetaFinal,
      x: ancla.x,
      y: ancla.y - 6 * escalaFuente,
      color: colores.etiqueta,
      fuente: `600 ${(10 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
      alineacion: 'center',
      altura: 11 * escalaFuente,
      prioridad: PRIORIDAD_ETIQUETA_LIENZO.ENCUADRE_ASTROFOTO,
      sombraContraste: true,
    });
  }

  ctx.restore();
  return etiquetas;
}

/**
 * Renderiza sobre el lienzo la regla de medición angular celeste:
 * - Marcadores de origen (`A`) y destino (`B`) proyectados con `proyectarCoordenadasHorizontales`.
 * - Arco geodésico (círculo máximo interpolado con SLERP) recortado al horizonte.
 * - Badge compacto tabular con la separación angular (`°` / `'`), estrictamente sellado en `#000000`
 *   y espectro rojo bajo `tema === 'rojo'`.
 */
export function dibujarReglaAngularBoveda(
  ctx: CanvasRenderingContext2D,
  regla: Readonly<EstadoReglaAngularBoveda>,
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): void {
  if (!regla.activa || !regla.origen || !(parametros.radioHorizonte > 0)) {
    return;
  }

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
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
          arcoHalo: 'rgba(153, 27, 27, 0.42)',
          arco: '#ef4444',
          marcadorFondo: '#000000',
          marcadorBorde: '#ef4444',
          marcadorCentro: '#dc2626',
          badgeFondo: '#000000',
          badgeBorde: '#dc2626',
          badgeTexto: '#ef4444',
        }
      : tema === 'claro'
        ? {
            arcoHalo: 'rgba(3, 105, 161, 0.2)',
            arco: '#0369a1',
            marcadorFondo: '#ffffff',
            marcadorBorde: '#0369a1',
            marcadorCentro: '#0c4a6e',
            badgeFondo: 'rgba(248, 250, 252, 0.96)',
            badgeBorde: '#0369a1',
            badgeTexto: '#0c4a6e',
          }
        : {
            arcoHalo: 'rgba(56, 189, 248, 0.28)',
            arco: '#38bdf8',
            marcadorFondo: '#020617',
            marcadorBorde: '#7dd3fc',
            marcadorCentro: '#e0f2fe',
            badgeFondo: 'rgba(2, 6, 23, 0.92)',
            badgeBorde: 'rgba(56, 189, 248, 0.72)',
            badgeTexto: '#e0f2fe',
          };

  const dibujarMarcadorPunto = (x: number, y: number, letra: 'A' | 'B') => {
    const r = 5.4 * factorTrazo;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = colores.marcadorFondo;
    ctx.fill();
    ctx.lineWidth = 1.6 * factorTrazo;
    ctx.strokeStyle = colores.marcadorBorde;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 1.9 * factorTrazo, 0, Math.PI * 2);
    ctx.fillStyle = colores.marcadorCentro;
    ctx.fill();

    ctx.font = `700 ${(9.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = colores.badgeTexto;
    ctx.fillText(letra, x, y - r - 3 * escalaFuente);
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const posOrigen = proyectarCoordenadasHorizontales(
    regla.origen.altitudDeg,
    regla.origen.azimutDeg,
    parametrosEnLienzo
  );

  if (regla.destino) {
    const puntosArco = interpolarArcoGeodesico(regla.origen, regla.destino, 28);
    const maxSaltoPx = Math.max(parametros.tamanoLogico, parametros.radioHorizonte * 2) * 0.95;

    const trazarArco = () => {
      ctx.beginPath();
      let ultimoProy: PuntoProyectadoBoveda | null = null;
      for (let i = 0; i < puntosArco.length - 1; i += 1) {
        const aHor: PuntoHorizontal = {
          altitud: puntosArco[i].altitudDeg,
          acimut: puntosArco[i].azimutDeg,
        };
        const bHor: PuntoHorizontal = {
          altitud: puntosArco[i + 1].altitudDeg,
          acimut: puntosArco[i + 1].azimutDeg,
        };
        const seg = soloPorEncimaHorizonte
          ? recortarSegmentoAlHorizonte(aHor, bHor)
          : { desde: aHor, hasta: bHor };
        if (!seg) {
          ultimoProy = null;
          continue;
        }
        const p1 = proyectarCoordenadasHorizontales(
          seg.desde.altitud,
          seg.desde.acimut,
          parametrosEnLienzo
        );
        const p2 = proyectarCoordenadasHorizontales(
          seg.hasta.altitud,
          seg.hasta.acimut,
          parametrosEnLienzo
        );
        if (
          !p1.visible ||
          !p2.visible ||
          !Number.isFinite(p1.x) ||
          !Number.isFinite(p1.y) ||
          !Number.isFinite(p2.x) ||
          !Number.isFinite(p2.y) ||
          Math.hypot(p2.x - p1.x, p2.y - p1.y) > maxSaltoPx
        ) {
          ultimoProy = null;
          continue;
        }
        if (
          !ultimoProy ||
          Math.hypot(p1.x - ultimoProy.x, p1.y - ultimoProy.y) > 2
        ) {
          ctx.moveTo(p1.x, p1.y);
        }
        ctx.lineTo(p2.x, p2.y);
        ultimoProy = p2;
      }
    };

    // Halo y arco geodésico discontinuo
    trazarArco();
    ctx.strokeStyle = colores.arcoHalo;
    ctx.lineWidth = 4.6 * factorTrazo;
    ctx.stroke();

    ctx.strokeStyle = colores.arco;
    ctx.lineWidth = 1.75 * factorTrazo;
    ctx.setLineDash([5.5 * factorTrazo, 3.5 * factorTrazo]);
    ctx.stroke();
    ctx.setLineDash([]);

    const posDestino = proyectarCoordenadasHorizontales(
      regla.destino.altitudDeg,
      regla.destino.azimutDeg,
      parametrosEnLienzo
    );
    if (posDestino.visible && Number.isFinite(posDestino.x) && Number.isFinite(posDestino.y)) {
      dibujarMarcadorPunto(posDestino.x, posDestino.y, 'B');
    }

    // Badge tabular en el punto medio del arco geodésico
    const puntoMedio = puntosArco[Math.floor(puntosArco.length / 2)] ?? regla.origen;
    const posMedio = proyectarCoordenadasHorizontales(
      puntoMedio.altitudDeg,
      puntoMedio.azimutDeg,
      parametrosEnLienzo
    );
    if (posMedio.visible && Number.isFinite(posMedio.x) && Number.isFinite(posMedio.y)) {
      const resultado = calcularMedicionAngular(regla.origen, regla.destino);
      const lectura = formatearLecturaMedicionAngular(resultado);
      const tamanoTexto = 10.5 * escalaFuente;
      ctx.font = `700 ${tamanoTexto.toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const anchoTexto = ctx.measureText(lectura).width;
      const padX = 6 * escalaFuente;
      const altoCaja = 17 * escalaFuente;
      const anchoCaja = anchoTexto + padX * 2;
      const bx = posMedio.x - anchoCaja / 2;
      const by = posMedio.y - altoCaja - 7 * escalaFuente;

      ctx.fillStyle = colores.badgeFondo;
      ctx.fillRect(bx, by, anchoCaja, altoCaja);
      ctx.lineWidth = 1.15 * factorTrazo;
      ctx.strokeStyle = colores.badgeBorde;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + anchoCaja, by);
      ctx.lineTo(bx + anchoCaja, by + altoCaja);
      ctx.lineTo(bx, by + altoCaja);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = colores.badgeTexto;
      ctx.fillText(lectura, posMedio.x, by + altoCaja / 2);
    }
  }

  if (posOrigen.visible && Number.isFinite(posOrigen.x) && Number.isFinite(posOrigen.y)) {
    dibujarMarcadorPunto(posOrigen.x, posOrigen.y, 'A');
  }

  ctx.restore();
}

/**
 * Dibuja la silueta cerrada del perfil de horizonte local sobre la Bóveda Celeste (2D y 3D),
 * muestreando las 72 direcciones cada `5°` cacheadas por firma (`obtenerMuestrasHorizonte`)
 * y proyectando mediante `proyectarCoordenadasHorizontales`.
 *
 * - No dibuja nada cuando `esHorizonteDespejado(perfil)` es `true`.
 * - Respeta rotación azimutal libre 2D/3D, inclinación 3D, zoom focal (`1.0×–5.0×`) y recorte seguro.
 * - En `tema === 'rojo'` emplea exclusivamente negro y espectro rojo puro (`#450a0a`, `#991b1b`, `#7f1d1d`).
 */
export function dibujarSiluetaHorizonteLocal(
  ctx: CanvasRenderingContext2D,
  perfil: PerfilHorizonteLocal | undefined,
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  nivelZoom = 1
): void {
  if (esHorizonteDespejado(perfil) || !(parametros.radioHorizonte > 0)) {
    return;
  }

  const muestras = obtenerMuestrasHorizonte(perfil);
  if (muestras.length < 3) return;

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
  };

  const colores =
    tema === 'rojo'
      ? {
          rellenoCresta: 'rgba(69, 10, 10, 0.48)',
          rellenoBase: 'rgba(0, 0, 0, 0.84)',
          trazo: '#991b1b',
          brilloCresta: 'rgba(220, 38, 38, 0.28)',
        }
      : tema === 'claro'
        ? {
            rellenoCresta: 'rgba(51, 65, 85, 0.14)',
            rellenoBase: 'rgba(30, 41, 59, 0.3)',
            trazo: 'rgba(51, 65, 85, 0.68)',
            brilloCresta: 'rgba(148, 163, 184, 0.32)',
          }
        : {
            rellenoCresta: 'rgba(15, 23, 42, 0.56)',
            rellenoBase: 'rgba(2, 6, 23, 0.86)',
            trazo: 'rgba(148, 163, 184, 0.62)',
            brilloCresta: 'rgba(125, 211, 252, 0.18)',
          };

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (parametros.modo === '2d') {
    const radioHorizonteCero = parametros.incluirBajoHorizonte
      ? parametros.radioHorizonte * 0.5
      : parametros.radioHorizonte;

    // Relleno anular con degradado radial de profundidad entre la cresta y el borde del horizonte 0°
    ctx.beginPath();
    ctx.arc(parametros.centroX, parametros.centroY, radioHorizonteCero, 0, Math.PI * 2);

    let primeroValido = true;
    for (let i = 0; i < muestras.length; i += 1) {
      const m = muestras[i];
      const p = proyectarCoordenadasHorizontales(
        m.altitudGrados,
        m.acimutGrados,
        parametrosEnLienzo
      );
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (primeroValido) {
        ctx.moveTo(p.x, p.y);
        primeroValido = false;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.closePath();
    if (typeof ctx.createRadialGradient === 'function') {
      const gradTerreno2D = ctx.createRadialGradient(
        parametros.centroX,
        parametros.centroY,
        radioHorizonteCero * 0.35,
        parametros.centroX,
        parametros.centroY,
        radioHorizonteCero
      );
      gradTerreno2D.addColorStop(0, colores.rellenoCresta);
      gradTerreno2D.addColorStop(1, colores.rellenoBase);
      ctx.fillStyle = gradTerreno2D;
    } else {
      ctx.fillStyle = colores.rellenoBase;
    }
    ctx.fill('evenodd');

    // Trazo delicado con halo sutil de relieve sobre el perfil de obstáculo
    ctx.beginPath();
    let iniciadoTrazo = false;
    for (let i = 0; i <= muestras.length; i += 1) {
      const m = muestras[i % muestras.length];
      const p = proyectarCoordenadasHorizontales(
        m.altitudGrados,
        m.acimutGrados,
        parametrosEnLienzo
      );
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        iniciadoTrazo = false;
        continue;
      }
      if (!iniciadoTrazo) {
        ctx.moveTo(p.x, p.y);
        iniciadoTrazo = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    ctx.lineWidth = 3.0 * factorTrazo;
    ctx.strokeStyle = colores.brilloCresta;
    ctx.stroke();

    ctx.lineWidth = 1.25 * factorTrazo;
    ctx.strokeStyle = colores.trazo;
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Proyección 3D: banda con sombreado vertical suave por segmentos contiguos válidos
  const maxSaltoPx = Math.max(parametros.tamanoLogico, parametros.radioHorizonte * 2) * 0.9;
  const total = muestras.length;
  const soportaGradienteLineal = typeof ctx.createLinearGradient === 'function';

  for (let i = 0; i < total; i += 1) {
    const m1 = muestras[i];
    const m2 = muestras[(i + 1) % total];
    if (m1.altitudGrados <= 0 && m2.altitudGrados <= 0) continue;

    const base1 = proyectarCoordenadasHorizontales(0, m1.acimutGrados, parametrosEnLienzo);
    const base2 = proyectarCoordenadasHorizontales(0, m2.acimutGrados, parametrosEnLienzo);
    const top1 = proyectarCoordenadasHorizontales(
      m1.altitudGrados,
      m1.acimutGrados,
      parametrosEnLienzo
    );
    const top2 = proyectarCoordenadasHorizontales(
      m2.altitudGrados,
      m2.acimutGrados,
      parametrosEnLienzo
    );

    if (
      !base1.visible ||
      !base2.visible ||
      !top1.visible ||
      !top2.visible ||
      !Number.isFinite(base1.x) ||
      !Number.isFinite(base1.y) ||
      !Number.isFinite(base2.x) ||
      !Number.isFinite(base2.y) ||
      !Number.isFinite(top1.x) ||
      !Number.isFinite(top1.y) ||
      !Number.isFinite(top2.x) ||
      !Number.isFinite(top2.y)
    ) {
      continue;
    }

    if (
      Math.hypot(top2.x - top1.x, top2.y - top1.y) > maxSaltoPx ||
      Math.hypot(base2.x - base1.x, base2.y - base1.y) > maxSaltoPx
    ) {
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(base1.x, base1.y);
    ctx.lineTo(top1.x, top1.y);
    ctx.lineTo(top2.x, top2.y);
    ctx.lineTo(base2.x, base2.y);
    ctx.closePath();

    if (soportaGradienteLineal) {
      const yCresta = Math.min(top1.y, top2.y);
      const yBase = Math.max(base1.y, base2.y);
      const xMedio = (base1.x + base2.x) / 2;
      const gradVertical = ctx.createLinearGradient(xMedio, yCresta, xMedio, yBase);
      gradVertical.addColorStop(0, colores.rellenoCresta);
      gradVertical.addColorStop(1, colores.rellenoBase);
      ctx.fillStyle = gradVertical;
    } else {
      ctx.fillStyle = colores.rellenoBase;
    }
    ctx.fill();
  }

  // Contorno superior delicado del perfil 3D con ligero halo de relieve
  ctx.beginPath();
  let ultimoX = Number.NaN;
  let ultimoY = Number.NaN;
  for (let i = 0; i <= total; i += 1) {
    const m = muestras[i % total];
    const p = proyectarCoordenadasHorizontales(
      m.altitudGrados,
      m.acimutGrados,
      parametrosEnLienzo
    );
    if (!p.visible || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      ultimoX = Number.NaN;
      ultimoY = Number.NaN;
      continue;
    }
    if (
      !Number.isFinite(ultimoX) ||
      !Number.isFinite(ultimoY) ||
      Math.hypot(p.x - ultimoX, p.y - ultimoY) > maxSaltoPx
    ) {
      ctx.moveTo(p.x, p.y);
    } else {
      ctx.lineTo(p.x, p.y);
    }
    ultimoX = p.x;
    ultimoY = p.y;
  }
  ctx.lineWidth = 2.8 * factorTrazo;
  ctx.strokeStyle = colores.brilloCresta;
  ctx.stroke();

  ctx.lineWidth = 1.25 * factorTrazo;
  ctx.strokeStyle = colores.trazo;
  ctx.stroke();

  ctx.restore();
}

const PRIORIDAD_ETIQUETA_GUIA_CELESTE = 18;
const PRIORIDAD_ETIQUETA_RETICULA_OPTICA = 102;
const MUESTRAS_ANILLO_RETICULA_OPTICA = 48;
const DIAMETRO_MINIMO_OCULAR_ESCALA_PX = 10;

/**
 * Calcula las cajas envolventes de las letras cardinales del horizonte (`N`, `NE`, `E`, …)
 * en coordenadas lógicas base para impedir que etiquetas secundarias (como guías celestes)
 * se solapen con los puntos cardinales en `dibujarEtiquetasPrioritarias`.
 */
export function obtenerObstaculosCardinalesBoveda(
  parametros: ParametrosProyeccionBoveda,
  nivelZoom = 1,
  mostrarGraduacionFina = true
): CajaEtiqueta[] {
  if (!(parametros.radioHorizonte > 0)) return [];

  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const semiancho = 11 * escalaFuente;
  const semialto = 9 * escalaFuente;
  const cajas: CajaEtiqueta[] = [];

  if (parametros.modo === '2d') {
    const parametrosCardinales2D: ParametrosProyeccionBoveda = {
      ...parametros,
      incluirBajoHorizonte: false,
    };
    for (const { az } of CARDINALES) {
      if (!mostrarGraduacionFina && az % 90 !== 0) continue;
      const pos = proyectarCoordenadasHorizontalesBase(-7, az, parametrosCardinales2D);
      if (Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
        cajas.push({
          x1: pos.x - semiancho,
          y1: pos.y - semialto,
          x2: pos.x + semiancho,
          y2: pos.y + semialto,
        });
      }
    }
    return cajas;
  }

  const parametrosCardinales3D: ParametrosProyeccionBoveda = {
    ...parametros,
    factorRadio: 1.12,
  };
  for (const { az } of CARDINALES) {
    if (!mostrarGraduacionFina && az % 90 !== 0) continue;
    const pos = proyectarCoordenadasHorizontalesBase(0, az, parametrosCardinales3D);
    if (Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
      cajas.push({
        x1: pos.x - semiancho,
        y1: pos.y - semialto,
        x2: pos.x + semiancho,
        y2: pos.y + semialto,
      });
    }
  }
  return cajas;
}

interface EstiloGuiaCelesteTema {
  readonly trazoVisible: string;
  readonly trazoOculto: string;
  readonly etiqueta: string;
  readonly patronVisible: readonly number[];
  readonly patronOculto: readonly number[];
  readonly grosorBase: number;
  readonly titulo: string;
}

function obtenerEstilosGuiasCelestes(
  tema: TemaVisual
): Readonly<Record<SegmentoGuiaCeleste['tipo'], EstiloGuiaCelesteTema>> {
  if (tema === 'rojo') {
    return {
      meridiano: {
        trazoVisible: 'rgba(220, 38, 38, 0.82)',
        trazoOculto: 'rgba(127, 29, 29, 0.48)',
        etiqueta: '#ef4444',
        patronVisible: [],
        patronOculto: [2.5, 4],
        grosorBase: 1.3,
        titulo: 'Meridiano',
      },
      ecuador: {
        trazoVisible: 'rgba(153, 27, 27, 0.86)',
        trazoOculto: 'rgba(69, 10, 10, 0.56)',
        etiqueta: '#dc2626',
        patronVisible: [7, 4],
        patronOculto: [2, 4.5],
        grosorBase: 1.2,
        titulo: 'Ecuador',
      },
      ecliptica: {
        trazoVisible: '#ef4444',
        trazoOculto: 'rgba(153, 27, 27, 0.48)',
        etiqueta: '#ef4444',
        patronVisible: [9, 3.5, 2, 3.5],
        patronOculto: [2, 4.5],
        grosorBase: 1.35,
        titulo: 'Eclíptica',
      },
    };
  }

  if (tema === 'claro') {
    return {
      meridiano: {
        trazoVisible: 'rgba(3, 105, 161, 0.66)',
        trazoOculto: 'rgba(100, 116, 139, 0.34)',
        etiqueta: '#0369a1',
        patronVisible: [],
        patronOculto: [2.5, 4],
        grosorBase: 1.3,
        titulo: 'Meridiano',
      },
      ecuador: {
        trazoVisible: 'rgba(67, 56, 202, 0.66)',
        trazoOculto: 'rgba(99, 102, 241, 0.28)',
        etiqueta: '#4338ca',
        patronVisible: [7, 4],
        patronOculto: [2, 4.5],
        grosorBase: 1.2,
        titulo: 'Ecuador',
      },
      ecliptica: {
        trazoVisible: 'rgba(180, 83, 9, 0.76)',
        trazoOculto: 'rgba(146, 64, 14, 0.3)',
        etiqueta: '#b45309',
        patronVisible: [9, 3.5, 2, 3.5],
        patronOculto: [2, 4.5],
        grosorBase: 1.35,
        titulo: 'Eclíptica',
      },
    };
  }

  return {
    meridiano: {
      trazoVisible: 'rgba(125, 211, 252, 0.56)',
      trazoOculto: 'rgba(71, 85, 105, 0.36)',
      etiqueta: '#7dd3fc',
      patronVisible: [],
      patronOculto: [2.5, 4],
      grosorBase: 1.25,
      titulo: 'Meridiano',
    },
    ecuador: {
      trazoVisible: 'rgba(165, 180, 252, 0.58)',
      trazoOculto: 'rgba(99, 102, 241, 0.26)',
      etiqueta: '#c7d2fe',
      patronVisible: [7, 4],
      patronOculto: [2, 4.5],
      grosorBase: 1.18,
      titulo: 'Ecuador',
    },
    ecliptica: {
      trazoVisible: 'rgba(251, 191, 36, 0.68)',
      trazoOculto: 'rgba(180, 83, 9, 0.3)',
      etiqueta: '#fcd34d',
      patronVisible: [9, 3.5, 2, 3.5],
      patronOculto: [2, 4.5],
      grosorBase: 1.32,
      titulo: 'Eclíptica',
    },
  };
}

function recortarContextoADomoBoveda(
  ctx: CanvasRenderingContext2D,
  parametrosEnLienzo: ParametrosProyeccionBoveda
): void {
  if (parametrosEnLienzo.modo === '2d') {
    const radioClip = parametrosEnLienzo.incluirBajoHorizonte
      ? parametrosEnLienzo.radioHorizonte * 0.5
      : parametrosEnLienzo.radioHorizonte;
    ctx.beginPath();
    ctx.arc(parametrosEnLienzo.centroX, parametrosEnLienzo.centroY, radioClip, 0, Math.PI * 2);
  } else {
    trazarContornoCupula3D(ctx, parametrosEnLienzo);
  }
  ctx.clip();
}

/**
 * Dibuja sobre la bóveda celeste (2D y 3D) los segmentos contiguos de las guías de planetario
 * (`meridiano`, `ecuador`, `ecliptica`), recortados estrictamente a la cúpula/horizonte,
 * diferenciando tramos ocultos tras `perfilHorizonte`, atenuando drásticamente en `'diurno'`
 * y devolviendo etiquetas discretas anticolisión para `dibujarEtiquetasPrioritarias`.
 */
export function dibujarGuiasCelestesBoveda(
  ctx: CanvasRenderingContext2D,
  segmentos: readonly SegmentoGuiaCeleste[],
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  nivelZoom = 1,
  estadoCrepusculo?: EstadoCrepusculoBoveda,
  perfilHorizonte?: PerfilHorizonteLocal | null
): EtiquetaPendiente[] {
  if (segmentos.length === 0 || !(parametros.radioHorizonte > 0)) {
    return [];
  }

  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: false,
  };

  const anchoLienzo = parametros.anchoLogico ?? parametros.tamanoLogico;
  const altoLienzo = parametros.altoLogico ?? parametros.tamanoLogico;
  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const maxSaltoPx = Math.max(28, parametros.radioHorizonte * 0.45);
  const factoresSolar =
    estadoCrepusculo && Number.isFinite(estadoCrepusculo.altitudSolDeg)
      ? calcularFactoresVisibilidadSolarBoveda(estadoCrepusculo.altitudSolDeg)
      : null;
  const esDiurno = Boolean(factoresSolar?.esDia);
  const factorOpacidadSolar = esDiurno
    ? tema === 'rojo'
      ? 0.52
      : 0.3
    : factoresSolar
      ? 0.55 + 0.45 * factoresSolar.factorEstrellasDebiles
      : 1;

  const estilos = obtenerEstilosGuiasCelestes(tema);
  const mejoresAnclas = new Map<
    SegmentoGuiaCeleste['tipo'],
    { x: number; y: number; puntuacion: number }
  >();
  let incluyeMeridiano = false;

  ctx.save();
  recortarContextoADomoBoveda(ctx, parametrosEnLienzo);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Number(Math.max(0.18, Math.min(1, factorOpacidadSolar)).toFixed(3));

  for (const segmento of segmentos) {
    if (segmento.puntos.length < 2) continue;
    if (segmento.tipo === 'meridiano') {
      incluyeMeridiano = true;
    }

    const estilo = estilos[segmento.tipo];
    const patron = segmento.sobreHorizonteLocal ? estilo.patronVisible : estilo.patronOculto;
    ctx.setLineDash(patron.map((v) => v * factorTrazo));
    ctx.strokeStyle = segmento.sobreHorizonteLocal
      ? estilo.trazoVisible
      : estilo.trazoOculto;
    ctx.lineWidth =
      (segmento.sobreHorizonteLocal ? estilo.grosorBase : estilo.grosorBase * 0.85) *
      factorTrazo;

    ctx.beginPath();
    let xPrev = Number.NaN;
    let yPrev = Number.NaN;

    for (let i = 0; i < segmento.puntos.length; i += 1) {
      const pt = segmento.puntos[i];
      if (!Number.isFinite(pt.altitud) || !Number.isFinite(pt.azimut) || pt.altitud < -0.05) {
        xPrev = Number.NaN;
        yPrev = Number.NaN;
        continue;
      }

      const pos = proyectarCoordenadasHorizontales(
        Math.max(0, pt.altitud),
        pt.azimut,
        parametrosEnLienzo
      );
      if (!pos.visible || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) {
        xPrev = Number.NaN;
        yPrev = Number.NaN;
        continue;
      }

      if (
        !Number.isFinite(xPrev) ||
        !Number.isFinite(yPrev) ||
        Math.hypot(pos.x - xPrev, pos.y - yPrev) > maxSaltoPx
      ) {
        ctx.moveTo(pos.x, pos.y);
      } else {
        ctx.lineTo(pos.x, pos.y);
      }
      xPrev = pos.x;
      yPrev = pos.y;

      // Selección determinista del mejor punto visible para etiquetar cada guía sin salir del encuadre
      if (segmento.sobreHorizonteLocal && pt.altitud >= 14 && pt.altitud <= 82) {
        const enPantalla = aplicarTransformacionZoomBoveda(pos.x, pos.y, parametros);
        const margenPantalla = 34;
        const margenBase = 18;
        const dentroPantalla =
          enPantalla.x >= margenPantalla &&
          enPantalla.x <= anchoLienzo - margenPantalla &&
          enPantalla.y >= margenPantalla &&
          enPantalla.y <= altoLienzo - margenPantalla &&
          pos.x >= margenBase &&
          pos.x <= anchoLienzo - margenBase &&
          pos.y >= margenBase &&
          pos.y <= altoLienzo - margenBase;

        if (dentroPantalla) {
          // Desplaza ligeramente la preferencia según el tipo para separar anclas cuando coinciden
          const sesgoTipo =
            segmento.tipo === 'meridiano'
              ? pt.azimut === 180
                ? 8
                : 0
              : segmento.tipo === 'ecuador'
                ? -Math.abs(pt.altitud - 38) * 0.25
                : -Math.abs(pt.altitud - 52) * 0.25;
          const puntuacion = pt.altitud + sesgoTipo;
          const actual = mejoresAnclas.get(segmento.tipo);
          if (!actual || puntuacion > actual.puntuacion) {
            mejoresAnclas.set(segmento.tipo, { x: pos.x, y: pos.y, puntuacion });
          }
        }
      }
    }

    ctx.stroke();
  }

  ctx.setLineDash([]);

  // Marcas angulares discretas cada 30° (30°, 60°, 90°) sobre el meridiano local
  if (incluyeMeridiano && !esDiurno) {
    const marcas = calcularMarcasMeridianoLocal(perfilHorizonte);
    const estiloMeridiano = estilos.meridiano;
    const largoMarcaBase = 3.6 * factorTrazo;

    for (const marca of marcas) {
      const posMarca = proyectarCoordenadasHorizontales(
        marca.altitud,
        marca.azimut,
        parametrosEnLienzo
      );
      if (!posMarca.visible || !Number.isFinite(posMarca.x) || !Number.isFinite(posMarca.y)) {
        continue;
      }

      // Vector tangente perpendicular al meridiano mediante pequeño desplazamiento Este-Oeste
      const vecinoEste = desplazarEnPlanoTangenteHorizontal(
        marca.altitud === 90 ? 89.6 : marca.altitud,
        marca.azimut,
        0.8,
        0,
        0
      );
      const posEste = proyectarCoordenadasHorizontales(
        vecinoEste.altitud,
        vecinoEste.acimut,
        parametrosEnLienzo
      );
      let ux = 1;
      let uy = 0;
      if (posEste.visible && Number.isFinite(posEste.x) && Number.isFinite(posEste.y)) {
        const dx = posEste.x - posMarca.x;
        const dy = posEste.y - posMarca.y;
        const norma = Math.hypot(dx, dy);
        if (norma > 0.2) {
          ux = dx / norma;
          uy = dy / norma;
        }
      }

      ctx.strokeStyle = marca.sobreHorizonteLocal
        ? estiloMeridiano.trazoVisible
        : estiloMeridiano.trazoOculto;
      ctx.lineWidth = (marca.altitud === 90 ? 1.35 : 1.05) * factorTrazo;
      ctx.beginPath();
      ctx.moveTo(posMarca.x - ux * largoMarcaBase, posMarca.y - uy * largoMarcaBase);
      ctx.lineTo(posMarca.x + ux * largoMarcaBase, posMarca.y + uy * largoMarcaBase);
      ctx.stroke();
    }
  }

  ctx.restore();

  if (esDiurno) {
    return [];
  }

  const etiquetas: EtiquetaPendiente[] = [];
  const tamanoFuenteGuia = (9.5 * escalaFuente).toFixed(2);
  for (const tipo of ['meridiano', 'ecuador', 'ecliptica'] as const) {
    const ancla = mejoresAnclas.get(tipo);
    if (!ancla) continue;
    const estilo = estilos[tipo];
    etiquetas.push({
      id: `guia-celeste-${tipo}`,
      texto: estilo.titulo,
      x: ancla.x + 6 * escalaFuente,
      y: ancla.y - 5 * escalaFuente,
      color: estilo.etiqueta,
      fuente: `600 ${tamanoFuenteGuia}px ui-monospace, SFMono-Regular, monospace`,
      alineacion: 'left',
      altura: 10 * escalaFuente,
      prioridad: PRIORIDAD_ETIQUETA_GUIA_CELESTE,
      sombraContraste: true,
      opacidad: 0.86,
    });
  }

  return etiquetas;
}

interface ResultadoAnilloEsfericoProyectado {
  readonly puntosHorizontales: readonly PuntoHorizontal[];
  readonly puntosProyectados: readonly PuntoProyectadoBoveda[];
  readonly diametroBasePx: number;
  readonly diametroPantallaPx: number;
  readonly ySuperiorBase: number | null;
}

function proyectarAnilloAngularBoveda(
  centroAltitud: number,
  centroAzimut: number,
  diametroGrados: number,
  parametrosEnLienzo: ParametrosProyeccionBoveda,
  nivelZoom: number
): ResultadoAnilloEsfericoProyectado {
  const radioGrados = Math.max(0.02, Math.min(60, diametroGrados / 2));
  const puntosHorizontales: PuntoHorizontal[] = new Array(
    MUESTRAS_ANILLO_RETICULA_OPTICA + 1
  );
  const puntosProyectados: PuntoProyectadoBoveda[] = new Array(
    MUESTRAS_ANILLO_RETICULA_OPTICA + 1
  );

  let ySuperiorBase: number | null = null;
  for (let i = 0; i <= MUESTRAS_ANILLO_RETICULA_OPTICA; i += 1) {
    const indice = i % MUESTRAS_ANILLO_RETICULA_OPTICA;
    const theta = (indice / MUESTRAS_ANILLO_RETICULA_OPTICA) * Math.PI * 2;
    const dxDeg = radioGrados * Math.cos(theta);
    const dyDeg = radioGrados * Math.sin(theta);
    const hor = desplazarEnPlanoTangenteHorizontal(
      centroAltitud,
      centroAzimut,
      dxDeg,
      dyDeg,
      0
    );
    const proy = proyectarCoordenadasHorizontales(
      hor.altitud,
      hor.acimut,
      parametrosEnLienzo
    );
    puntosHorizontales[i] = hor;
    puntosProyectados[i] = proy;

    if (proy.visible && Number.isFinite(proy.y)) {
      if (ySuperiorBase === null || proy.y < ySuperiorBase) {
        ySuperiorBase = proy.y;
      }
    }
  }

  let maxDiametroBase = 0;
  const mitad = MUESTRAS_ANILLO_RETICULA_OPTICA / 2;
  for (let i = 0; i < mitad; i += 1) {
    const a = puntosProyectados[i];
    const b = puntosProyectados[i + mitad];
    if (
      a.visible &&
      b.visible &&
      Number.isFinite(a.x) &&
      Number.isFinite(a.y) &&
      Number.isFinite(b.x) &&
      Number.isFinite(b.y)
    ) {
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist > maxDiametroBase) {
        maxDiametroBase = dist;
      }
    }
  }

  const zoomSeguro = Number.isFinite(nivelZoom) && nivelZoom > 0 ? nivelZoom : 1;
  return {
    puntosHorizontales,
    puntosProyectados,
    diametroBasePx: maxDiametroBase,
    diametroPantallaPx: maxDiametroBase * zoomSeguro,
    ySuperiorBase,
  };
}

function trazarAnilloEsfericoRecortado(
  ctx: CanvasRenderingContext2D,
  anillo: ResultadoAnilloEsfericoProyectado,
  parametrosEnLienzo: ParametrosProyeccionBoveda,
  soloPorEncimaHorizonte: boolean,
  maxSaltoPx: number
): void {
  ctx.beginPath();
  let xPrev = Number.NaN;
  let yPrev = Number.NaN;

  for (let i = 0; i < anillo.puntosHorizontales.length - 1; i += 1) {
    const aHor = anillo.puntosHorizontales[i];
    const bHor = anillo.puntosHorizontales[i + 1];
    const seg = soloPorEncimaHorizonte
      ? recortarSegmentoAlHorizonte(aHor, bHor)
      : { desde: aHor, hasta: bHor };
    if (!seg) {
      xPrev = Number.NaN;
      yPrev = Number.NaN;
      continue;
    }

    const p1 =
      seg.desde === aHor
        ? anillo.puntosProyectados[i]
        : proyectarCoordenadasHorizontales(
            seg.desde.altitud,
            seg.desde.acimut,
            parametrosEnLienzo
          );
    const p2 =
      seg.hasta === bHor
        ? anillo.puntosProyectados[i + 1]
        : proyectarCoordenadasHorizontales(
            seg.hasta.altitud,
            seg.hasta.acimut,
            parametrosEnLienzo
          );

    if (
      !p1.visible ||
      !p2.visible ||
      !Number.isFinite(p1.x) ||
      !Number.isFinite(p1.y) ||
      !Number.isFinite(p2.x) ||
      !Number.isFinite(p2.y) ||
      Math.hypot(p2.x - p1.x, p2.y - p1.y) > maxSaltoPx
    ) {
      xPrev = Number.NaN;
      yPrev = Number.NaN;
      continue;
    }

    if (!Number.isFinite(xPrev) || Math.hypot(p1.x - xPrev, p1.y - yPrev) > 1.5) {
      ctx.moveTo(p1.x, p1.y);
    }
    ctx.lineTo(p2.x, p2.y);
    xPrev = p2.x;
    yPrev = p2.y;
  }
}

function dibujarMiraDiscretaCentrado(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  factorTrazo: number,
  colorTrazo: string,
  colorHalo: string
): void {
  const radioAro = 6.5 * factorTrazo;
  const inicioBrazo = 8.2 * factorTrazo;
  const finBrazo = 12.2 * factorTrazo;

  ctx.save();
  ctx.strokeStyle = colorHalo;
  ctx.lineWidth = 2.6 * factorTrazo;
  ctx.beginPath();
  ctx.arc(x, y, radioAro, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = colorTrazo;
  ctx.lineWidth = 1.25 * factorTrazo;
  ctx.beginPath();
  ctx.arc(x, y, radioAro, 0, Math.PI * 2);
  ctx.moveTo(x - finBrazo, y);
  ctx.lineTo(x - inicioBrazo, y);
  ctx.moveTo(x + inicioBrazo, y);
  ctx.lineTo(x + finBrazo, y);
  ctx.moveTo(x, y - finBrazo);
  ctx.lineTo(x, y - inicioBrazo);
  ctx.moveTo(x, y + inicioBrazo);
  ctx.lineTo(x, y + finBrazo);
  ctx.stroke();
  ctx.restore();
}

/**
 * Renderiza la retícula óptica visual (`Telrad` de `0.5°/2°/4°` y/o parada de campo circular
 * del `Ocular del maletín`) a escala angular verdadera sobre la proyección 2D o 3D:
 * - Independiente de `dibujarReticulaEncuadreBoveda` (Astrofotografía).
 * - Si a zoom panorámico el anillo exterior Telrad (`4°`) mide `< 14 px` en pantalla, dibuja una
 *   mira discreta de centrado con el aviso `"Acerca zoom para ver Telrad a escala"`.
 * - Sellado estricto a `#000000` y espectro rojo bajo `tema === 'rojo'`.
 */
export function dibujarReticulaOpticaVisualBoveda(
  ctx: CanvasRenderingContext2D,
  datos: Readonly<DatosReticulaOpticaBoveda>,
  parametros: ParametrosProyeccionBoveda,
  tema: TemaVisual,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  if (
    datos.modo === 'ninguna' ||
    !(parametros.radioHorizonte > 0) ||
    !Number.isFinite(datos.centroAltitud) ||
    !Number.isFinite(datos.centroAzimut)
  ) {
    return [];
  }

  if (soloPorEncimaHorizonte && datos.centroAltitud < 0) {
    return [];
  }

  const parametrosEnLienzo: ParametrosProyeccionBoveda = {
    ...parametros,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
    incluirBajoHorizonte: !soloPorEncimaHorizonte,
  };

  const centroProy = proyectarCoordenadasHorizontales(
    datos.centroAltitud,
    datos.centroAzimut,
    parametrosEnLienzo
  );
  if (
    !centroProy.visible ||
    !Number.isFinite(centroProy.x) ||
    !Number.isFinite(centroProy.y)
  ) {
    return [];
  }

  const colores =
    tema === 'rojo'
      ? {
          telradPrincipal: '#ef4444',
          telradSecundario: 'rgba(220, 38, 38, 0.84)',
          telradHalo: 'rgba(69, 10, 10, 0.65)',
          telradEtiqueta: '#ef4444',
          ocularTrazo: '#dc2626',
          ocularHalo: 'rgba(153, 27, 27, 0.34)',
          ocularRelleno: 'rgba(69, 10, 10, 0.14)',
          ocularEtiqueta: '#ef4444',
        }
      : tema === 'claro'
        ? {
            telradPrincipal: '#b91c1c',
            telradSecundario: 'rgba(185, 28, 28, 0.82)',
            telradHalo: 'rgba(255, 255, 255, 0.72)',
            telradEtiqueta: '#991b1b',
            ocularTrazo: '#0369a1',
            ocularHalo: 'rgba(3, 105, 161, 0.24)',
            ocularRelleno: 'rgba(2, 132, 199, 0.08)',
            ocularEtiqueta: '#0c4a6e',
          }
        : {
            telradPrincipal: '#f87171',
            telradSecundario: 'rgba(239, 68, 68, 0.82)',
            telradHalo: 'rgba(2, 6, 23, 0.66)',
            telradEtiqueta: '#fca5a5',
            ocularTrazo: '#38bdf8',
            ocularHalo: 'rgba(56, 189, 248, 0.28)',
            ocularRelleno: 'rgba(56, 189, 248, 0.07)',
            ocularEtiqueta: '#bae6fd',
          };

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const maxSaltoPx = Math.max(parametros.tamanoLogico, parametros.radioHorizonte * 2) * 0.85;
  const etiquetas: EtiquetaPendiente[] = [];

  const mostrarTelrad = datos.modo === 'telrad' || datos.modo === 'ambas';
  const mostrarOcular =
    (datos.modo === 'ocular_maletin' || datos.modo === 'ambas') &&
    typeof datos.campoOcularGrados === 'number' &&
    Number.isFinite(datos.campoOcularGrados) &&
    datos.campoOcularGrados > 0;

  let miraDiscretaDibujada = false;
  let yAnclaSuperior = centroProy.y - 12 * escalaFuente;

  ctx.save();
  recortarContextoADomoBoveda(ctx, parametrosEnLienzo);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (mostrarTelrad) {
    const anilloExterior = proyectarAnilloAngularBoveda(
      datos.centroAltitud,
      datos.centroAzimut,
      datos.diametrosTelradGrados[2],
      parametrosEnLienzo,
      nivelZoom
    );

    if (anilloExterior.diametroPantallaPx < DIAMETRO_MINIMO_TELRAD_ESCALA_PX) {
      dibujarMiraDiscretaCentrado(
        ctx,
        centroProy.x,
        centroProy.y,
        factorTrazo,
        colores.telradPrincipal,
        colores.telradHalo
      );
      miraDiscretaDibujada = true;
      etiquetas.push({
        id: 'reticula-telrad-aviso-zoom',
        texto: 'Acerca zoom para ver Telrad a escala',
        x: centroProy.x,
        y: centroProy.y - 11 * escalaFuente,
        color: colores.telradEtiqueta,
        fuente: `600 ${(9.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
        alineacion: 'center',
        altura: 10.5 * escalaFuente,
        prioridad: PRIORIDAD_ETIQUETA_RETICULA_OPTICA,
        sombraContraste: true,
      });
    } else {
      const anilloInterior = proyectarAnilloAngularBoveda(
        datos.centroAltitud,
        datos.centroAzimut,
        datos.diametrosTelradGrados[0],
        parametrosEnLienzo,
        nivelZoom
      );
      const anilloMedio = proyectarAnilloAngularBoveda(
        datos.centroAltitud,
        datos.centroAzimut,
        datos.diametrosTelradGrados[1],
        parametrosEnLienzo,
        nivelZoom
      );

      for (const [indice, anillo] of [
        [0, anilloInterior],
        [1, anilloMedio],
        [2, anilloExterior],
      ] as const) {
        trazarAnilloEsfericoRecortado(
          ctx,
          anillo,
          parametrosEnLienzo,
          soloPorEncimaHorizonte,
          maxSaltoPx
        );
        ctx.strokeStyle = colores.telradHalo;
        ctx.lineWidth = 2.5 * factorTrazo;
        ctx.stroke();

        ctx.strokeStyle =
          indice === 2 ? colores.telradPrincipal : colores.telradSecundario;
        ctx.lineWidth = (indice === 0 ? 1.15 : 1.35) * factorTrazo;
        ctx.stroke();
      }

      // Marcas radiales clásicas del Telrad entre los anillos de 2.0° (r=1.0°) y 4.0° (r=2.0°)
      ctx.strokeStyle = colores.telradSecundario;
      ctx.lineWidth = 1.05 * factorTrazo;
      ctx.beginPath();
      for (const [dxUnit, dyUnit] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const inicioHor = desplazarEnPlanoTangenteHorizontal(
          datos.centroAltitud,
          datos.centroAzimut,
          dxUnit * 1.08,
          dyUnit * 1.08,
          0
        );
        const finHor = desplazarEnPlanoTangenteHorizontal(
          datos.centroAltitud,
          datos.centroAzimut,
          dxUnit * 1.92,
          dyUnit * 1.92,
          0
        );
        const segMarca = soloPorEncimaHorizonte
          ? recortarSegmentoAlHorizonte(inicioHor, finHor)
          : { desde: inicioHor, hasta: finHor };
        if (!segMarca) continue;
        const p1 = proyectarCoordenadasHorizontales(
          segMarca.desde.altitud,
          segMarca.desde.acimut,
          parametrosEnLienzo
        );
        const p2 = proyectarCoordenadasHorizontales(
          segMarca.hasta.altitud,
          segMarca.hasta.acimut,
          parametrosEnLienzo
        );
        if (
          p1.visible &&
          p2.visible &&
          Number.isFinite(p1.x) &&
          Number.isFinite(p1.y) &&
          Number.isFinite(p2.x) &&
          Number.isFinite(p2.y) &&
          Math.hypot(p2.x - p1.x, p2.y - p1.y) <= maxSaltoPx
        ) {
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
        }
      }
      ctx.stroke();

      if (anilloExterior.ySuperiorBase !== null) {
        yAnclaSuperior = Math.min(yAnclaSuperior, anilloExterior.ySuperiorBase);
      }

      etiquetas.push({
        id: 'reticula-telrad-escala',
        texto: 'Telrad 0,5° · 2° · 4°',
        x: centroProy.x,
        y: yAnclaSuperior - 5 * escalaFuente,
        color: colores.telradEtiqueta,
        fuente: `600 ${(9.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
        alineacion: 'center',
        altura: 10.5 * escalaFuente,
        prioridad: PRIORIDAD_ETIQUETA_RETICULA_OPTICA,
        sombraContraste: true,
      });
    }
  }

  if (mostrarOcular && datos.campoOcularGrados !== null) {
    const anilloOcular = proyectarAnilloAngularBoveda(
      datos.centroAltitud,
      datos.centroAzimut,
      datos.campoOcularGrados,
      parametrosEnLienzo,
      nivelZoom
    );

    if (anilloOcular.diametroPantallaPx < DIAMETRO_MINIMO_OCULAR_ESCALA_PX) {
      if (!miraDiscretaDibujada) {
        dibujarMiraDiscretaCentrado(
          ctx,
          centroProy.x,
          centroProy.y,
          factorTrazo,
          colores.ocularTrazo,
          colores.ocularHalo
        );
      }
      if (datos.etiquetaOcular) {
        const textoCompacto = mostrarTelrad
          ? datos.etiquetaOcular
          : `${datos.etiquetaOcular} · Acerca zoom`;
        etiquetas.push({
          id: 'reticula-ocular-etiqueta',
          texto: textoCompacto,
          x: centroProy.x,
          y: centroProy.y + 18 * escalaFuente,
          color: colores.ocularEtiqueta,
          fuente: `600 ${(9.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
          alineacion: 'center',
          altura: 10.5 * escalaFuente,
          prioridad: PRIORIDAD_ETIQUETA_RETICULA_OPTICA,
          sombraContraste: true,
        });
      }
    } else {
      trazarAnilloEsfericoRecortado(
        ctx,
        anilloOcular,
        parametrosEnLienzo,
        soloPorEncimaHorizonte,
        maxSaltoPx
      );
      ctx.fillStyle = colores.ocularRelleno;
      ctx.fill();

      ctx.strokeStyle = colores.ocularHalo;
      ctx.lineWidth = 3.2 * factorTrazo;
      ctx.stroke();

      ctx.strokeStyle = colores.ocularTrazo;
      ctx.lineWidth = 1.5 * factorTrazo;
      if (mostrarTelrad) {
        ctx.setLineDash([5 * factorTrazo, 3 * factorTrazo]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      if (datos.etiquetaOcular) {
        const yOcular =
          mostrarTelrad
            ? centroProy.y + anilloOcular.diametroBasePx / 2 + 12 * escalaFuente
            : (anilloOcular.ySuperiorBase ?? yAnclaSuperior) - 5 * escalaFuente;
        etiquetas.push({
          id: 'reticula-ocular-etiqueta',
          texto: datos.etiquetaOcular,
          x: centroProy.x,
          y: yOcular,
          color: colores.ocularEtiqueta,
          fuente: `600 ${(9.5 * escalaFuente).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`,
          alineacion: 'center',
          altura: 10.5 * escalaFuente,
          prioridad: PRIORIDAD_ETIQUETA_RETICULA_OPTICA,
          sombraContraste: true,
        });
      }
    }
  }

  ctx.restore();
  return etiquetas;
}

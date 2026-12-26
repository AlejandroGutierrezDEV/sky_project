import * as Astronomy from 'astronomy-engine';
import type {
  CuerpoOrreryEstado,
  EscalaOrrery,
  EstadoCamaraOrrery,
  GeometriaLeaderLineOrrery,
  ResumenAlineacionOrrery,
  SegmentoOrbitaProfundidad,
  TemaVisual,
  TrayectoriaOrbitalOrrery,
} from '../../types/astronomy';

export type { GeometriaLeaderLineOrrery, SegmentoOrbitaProfundidad } from '../../types/astronomy';

const MS_POR_DIA = 86_400_000;
const RAD_A_GRADOS = 180 / Math.PI;

/** Límite máximo de desplazamiento del scrubber del Orrery (±10 años ≈ ±3652 días). */
export const DIAS_MAX_SCRUBBER_ORRERY = 3652;

/** Distancia radial exterior de referencia (Neptuno en afelio ≈ 30.33 UA). */
export const RADIO_REFERENCIA_NEPTUNO_UA = 30.5;

/** Factor de compresión logarítmica calibrado para distinguir Mercurio–Neptuno con claridad. */
const FACTOR_COMPRESION_RADIAL = 2.2;
const DENOMINADOR_COMPRESION = Math.log1p(
  RADIO_REFERENCIA_NEPTUNO_UA * FACTOR_COMPRESION_RADIAL
);

/** Límites de zoom y cámara del Orrery 3D. */
export const ZOOM_MIN_ORRERY = 0.55;
export const ZOOM_MAX_ORRERY = 4.0;
export const INCLINACION_MIN_ORRERY = 0.06;
export const INCLINACION_MAX_ORRERY = Math.PI / 2 - 0.04;
export const DISTANCIA_CAMARA_ORRERY = 3.5;

export const CAMARA_ORRERY_INICIAL: EstadoCamaraOrrery = {
  rotacionZRad: -0.65,
  inclinacionRad: 0.96,
  zoom: 1.0,
  objetivoX: 0,
  objetivoY: 0,
  objetivoZ: 0,
};

/** Número de segmentos de cada órbita completa cacheada (entre 64 y 96). */
const VERTICES_ORBITA_ORRERY = 80;

/** Tope máximo de entradas en caché LRU de trayectorias orbitales. */
const MAX_ENTRADAS_CACHE_TRAYECTORIAS = 16;

interface DefinicionPlanetaOrrery {
  readonly id: string;
  readonly body: Astronomy.Body;
  readonly nombre: string;
  readonly radioVisualPx: number;
  readonly colorBaseOscuro: string;
  readonly colorBaseClaro: string;
  readonly colorBaseRojo: string;
}

/**
 * Definición SSOT de los 8 planetas calculados vía `astronomy-engine`.
 * Los colores rojos cumplen estrictamente espectro rojo puro (R dominante, G <= 80, B <= 80).
 */
const DEFINICION_PLANETAS_ORRERY: ReadonlyArray<DefinicionPlanetaOrrery> = [
  {
    id: 'Mercury',
    body: Astronomy.Body.Mercury,
    nombre: 'Mercurio',
    radioVisualPx: 4.5,
    colorBaseOscuro: '#cbd5e1',
    colorBaseClaro: '#475569',
    colorBaseRojo: '#991b1b',
  },
  {
    id: 'Venus',
    body: Astronomy.Body.Venus,
    nombre: 'Venus',
    radioVisualPx: 6.2,
    colorBaseOscuro: '#fef08a',
    colorBaseClaro: '#b45309',
    colorBaseRojo: '#dc2626',
  },
  {
    id: 'Earth',
    body: Astronomy.Body.Earth,
    nombre: 'Tierra',
    radioVisualPx: 6.6,
    colorBaseOscuro: '#38bdf8',
    colorBaseClaro: '#0284c7',
    colorBaseRojo: '#ef4444',
  },
  {
    id: 'Mars',
    body: Astronomy.Body.Mars,
    nombre: 'Marte',
    radioVisualPx: 5.4,
    colorBaseOscuro: '#f87171',
    colorBaseClaro: '#dc2626',
    colorBaseRojo: '#dc2626',
  },
  {
    id: 'Jupiter',
    body: Astronomy.Body.Jupiter,
    nombre: 'Júpiter',
    radioVisualPx: 10.5,
    colorBaseOscuro: '#fdba74',
    colorBaseClaro: '#c2410c',
    colorBaseRojo: '#ef4444',
  },
  {
    id: 'Saturn',
    body: Astronomy.Body.Saturn,
    nombre: 'Saturno',
    radioVisualPx: 9.2,
    colorBaseOscuro: '#fde047',
    colorBaseClaro: '#a16207',
    colorBaseRojo: '#dc2626',
  },
  {
    id: 'Uranus',
    body: Astronomy.Body.Uranus,
    nombre: 'Urano',
    radioVisualPx: 7.4,
    colorBaseOscuro: '#67e8f9',
    colorBaseClaro: '#0e7490',
    colorBaseRojo: '#b91c1c',
  },
  {
    id: 'Neptune',
    body: Astronomy.Body.Neptune,
    nombre: 'Neptuno',
    radioVisualPx: 7.2,
    colorBaseOscuro: '#60a5fa',
    colorBaseClaro: '#1d4ed8',
    colorBaseRojo: '#991b1b',
  },
];

export const IDS_PLANETAS_OBSERVABLES_BOVEDA: ReadonlySet<string> = new Set([
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
]);

/** Matriz ortogonal constante J2000 Ecuatorial (EQJ) -> Eclíptica J2000 (ECL). */
const ROTACION_EQJ_ECL = Astronomy.Rotation_EQJ_ECL();

const cacheTrayectorias = new Map<string, ReadonlyArray<TrayectoriaOrbitalOrrery>>();

export interface PuntoEscena3D {
  x: number;
  y: number;
  z: number;
}

export interface PuntoProyectadoOrrery3D {
  x: number;
  y: number;
  profundidad: number;
  escala: number;
  visible: boolean;
}

export interface EstadoOrreryCalculado {
  fecha: Date;
  escala: EscalaOrrery;
  cuerpos: ReadonlyArray<CuerpoOrreryEstado>;
  alineaciones: Readonly<Record<string, ResumenAlineacionOrrery>>;
}

/** Opacidad base segura de un segmento orbital cuando el rango Z es degenerado o inválido. */
export const OPACIDAD_ORBITA_BASE_SEGURA = 0.45;

export interface PaletaLienzoOrrery {
  fondoInicio: string;
  fondoFin: string;
  ejeEquinoccio: string;
  orbitaBase: string;
  orbitaSeleccionada: string;
  orbitaBaseTrazo: string;
  orbitaSeleccionadaTrazo: string;
  marcaNodoOrbital: string;
  leaderLine: string;
  lineaTierraPlaneta: string;
  haloSolCentro: string;
  haloSolMedio: string;
  haloSolExterior: string;
  anilloSaturno: string;
  anilloSaturnoBorde: string;
  reticulaSeleccion: string;
  indicadorTierra: string;
  etiquetaTexto: string;
  etiquetaTextoSeleccionado: string;
  etiquetaHalo: string;
}

/**
 * Devuelve la paleta completa del `<canvas>` 3D para cada tema visual.
 * En `tema === 'rojo'` sella el lienzo a negro OLED `#000000` y espectro rojo puro.
 */
export function obtenerPaletaOrrery(tema: TemaVisual): PaletaLienzoOrrery {
  if (tema === 'rojo') {
    return {
      fondoInicio: '#000000',
      fondoFin: '#000000',
      ejeEquinoccio: 'rgba(153, 27, 27, 0.48)',
      orbitaBase: 'rgba(153, 27, 27, 0.55)',
      orbitaSeleccionada: 'rgba(239, 68, 68, 0.92)',
      orbitaBaseTrazo: '#dc2626',
      orbitaSeleccionadaTrazo: '#ef4444',
      marcaNodoOrbital: '#dc2626',
      leaderLine: 'rgba(239, 68, 68, 0.85)',
      lineaTierraPlaneta: 'rgba(220, 38, 38, 0.78)',
      haloSolCentro: 'rgba(239, 68, 68, 0.95)',
      haloSolMedio: 'rgba(220, 38, 38, 0.36)',
      haloSolExterior: 'rgba(127, 29, 29, 0)',
      anilloSaturno: 'rgba(220, 38, 38, 0.45)',
      anilloSaturnoBorde: 'rgba(239, 68, 68, 0.78)',
      reticulaSeleccion: '#ef4444',
      indicadorTierra: 'rgba(239, 68, 68, 0.72)',
      etiquetaTexto: '#dc2626',
      etiquetaTextoSeleccionado: '#ef4444',
      etiquetaHalo: '#000000',
    };
  }

  if (tema === 'claro') {
    return {
      fondoInicio: '#f8fafc',
      fondoFin: '#e2e8f0',
      ejeEquinoccio: 'rgba(2, 132, 199, 0.24)',
      orbitaBase: 'rgba(51, 65, 85, 0.28)',
      orbitaSeleccionada: 'rgba(2, 132, 199, 0.85)',
      orbitaBaseTrazo: '#475569',
      orbitaSeleccionadaTrazo: '#0284c7',
      marcaNodoOrbital: 'rgba(2, 132, 199, 0.72)',
      leaderLine: 'rgba(2, 132, 199, 0.82)',
      lineaTierraPlaneta: 'rgba(2, 132, 199, 0.65)',
      haloSolCentro: 'rgba(245, 158, 11, 0.95)',
      haloSolMedio: 'rgba(245, 158, 11, 0.32)',
      haloSolExterior: 'rgba(245, 158, 11, 0)',
      anilloSaturno: 'rgba(180, 83, 9, 0.36)',
      anilloSaturnoBorde: 'rgba(146, 64, 14, 0.68)',
      reticulaSeleccion: '#0284c7',
      indicadorTierra: 'rgba(2, 132, 199, 0.6)',
      etiquetaTexto: '#1e293b',
      etiquetaTextoSeleccionado: '#0369a1',
      etiquetaHalo: 'rgba(248, 250, 252, 0.92)',
    };
  }

  return {
    fondoInicio: '#040b18',
    fondoFin: '#020617',
    ejeEquinoccio: 'rgba(56, 189, 248, 0.2)',
    orbitaBase: 'rgba(148, 163, 184, 0.28)',
    orbitaSeleccionada: 'rgba(56, 189, 248, 0.88)',
    orbitaBaseTrazo: '#94a3b8',
    orbitaSeleccionadaTrazo: '#38bdf8',
    marcaNodoOrbital: 'rgba(125, 211, 252, 0.72)',
    leaderLine: 'rgba(56, 189, 248, 0.82)',
    lineaTierraPlaneta: 'rgba(56, 189, 248, 0.68)',
    haloSolCentro: 'rgba(253, 224, 71, 0.96)',
    haloSolMedio: 'rgba(251, 191, 36, 0.34)',
    haloSolExterior: 'rgba(245, 158, 11, 0)',
    anilloSaturno: 'rgba(253, 224, 71, 0.34)',
    anilloSaturnoBorde: 'rgba(254, 240, 138, 0.68)',
    reticulaSeleccion: '#38bdf8',
    indicadorTierra: 'rgba(56, 189, 248, 0.7)',
    etiquetaTexto: '#cbd5e1',
    etiquetaTextoSeleccionado: '#7dd3fc',
    etiquetaHalo: 'rgba(2, 6, 23, 0.9)',
  };
}

/** Obtiene el color base de un cuerpo según el tema visual activo. */
export function obtenerColorCuerpoOrrery(
  cuerpo: Readonly<
    Pick<CuerpoOrreryEstado, 'colorBaseOscuro' | 'colorBaseClaro' | 'colorBaseRojo'>
  >,
  tema: TemaVisual
): string {
  if (tema === 'rojo') return cuerpo.colorBaseRojo;
  if (tema === 'claro') return cuerpo.colorBaseClaro;
  return cuerpo.colorBaseOscuro;
}

/** Acota un valor numérico finito a un rango seguro. */
function acotarNumero(valor: number, min: number, max: number, respaldo: number): number {
  if (!Number.isFinite(valor)) return respaldo;
  return Math.max(min, Math.min(max, valor));
}

/** Garantiza una fecha válida para cálculos orbitales. */
export function normalizarFechaOrrery(fecha: Date): Date {
  if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) {
    return new Date(fecha.getTime());
  }
  return new Date();
}

/** Acota el desplazamiento en días del scrubber al intervalo `[-3652, +3652]` (±10 años). */
export function acotarOffsetDiasOrrery(dias: number): number {
  if (!Number.isFinite(dias)) return 0;
  return Math.max(-DIAS_MAX_SCRUBBER_ORRERY, Math.min(DIAS_MAX_SCRUBBER_ORRERY, dias));
}

/** Aplica un desplazamiento de días acotado sobre una fecha base válida. */
export function calcularFechaConOffsetOrrery(fechaBase: Date, offsetDias: number): Date {
  const baseValida = normalizarFechaOrrery(fechaBase);
  const diasSeguros = acotarOffsetDiasOrrery(offsetDias);
  return new Date(baseValida.getTime() + diasSeguros * MS_POR_DIA);
}

/** Normaliza los parámetros de cámara del Orrery dentro de rangos seguros. */
export function normalizarCamaraOrrery(
  camara: Readonly<EstadoCamaraOrrery>
): EstadoCamaraOrrery {
  return {
    rotacionZRad: Number.isFinite(camara.rotacionZRad)
      ? camara.rotacionZRad
      : CAMARA_ORRERY_INICIAL.rotacionZRad,
    inclinacionRad: acotarNumero(
      camara.inclinacionRad,
      INCLINACION_MIN_ORRERY,
      INCLINACION_MAX_ORRERY,
      CAMARA_ORRERY_INICIAL.inclinacionRad
    ),
    zoom: acotarNumero(
      camara.zoom,
      ZOOM_MIN_ORRERY,
      ZOOM_MAX_ORRERY,
      CAMARA_ORRERY_INICIAL.zoom
    ),
    objetivoX: acotarNumero(camara.objetivoX, -2.5, 2.5, 0),
    objetivoY: acotarNumero(camara.objetivoY, -2.5, 2.5, 0),
    objetivoZ: acotarNumero(camara.objetivoZ, -2.5, 2.5, 0),
  };
}

/**
 * Transforma una distancia heliocéntrica en UA a radio normalizado de escena `[0..~1]`:
 * - `'comprimida'`: compresión logarítmica suave estrictamente creciente (distingue Mercurio–Neptuno).
 * - `'proporcional'`: relación lineal exacta respecto al radio de referencia de Neptuno.
 */
export function calcularEscalaRadialUa(distanciaUa: number, escala: EscalaOrrery): number {
  if (!Number.isFinite(distanciaUa) || distanciaUa <= 0) return 0;
  if (escala === 'proporcional') {
    return distanciaUa / RADIO_REFERENCIA_NEPTUNO_UA;
  }
  return Math.log1p(distanciaUa * FACTOR_COMPRESION_RADIAL) / DENOMINADOR_COMPRESION;
}

/**
 * Convierte un vector heliocéntrico eclíptico en UA a coordenadas de escena 3D preservando
 * su orientación tridimensional e inclinación eclíptica real.
 */
export function escalarVectorUaAEscena(
  xUa: number,
  yUa: number,
  zUa: number,
  escala: EscalaOrrery
): PuntoEscena3D {
  if (!Number.isFinite(xUa) || !Number.isFinite(yUa) || !Number.isFinite(zUa)) {
    return { x: 0, y: 0, z: 0 };
  }
  const radioUa = Math.hypot(xUa, yUa, zUa);
  if (radioUa <= 1e-9) {
    return { x: 0, y: 0, z: 0 };
  }
  const radioEscena = calcularEscalaRadialUa(radioUa, escala);
  const factor = radioEscena / radioUa;
  return {
    x: xUa * factor,
    y: yUa * factor,
    z: zUa * factor,
  };
}

/** Obtiene las coordenadas heliocéntricas eclípticas J2000 (UA) de un cuerpo con `astronomy-engine`. */
function calcularPosicionHeliocentricaEclipticaUa(
  body: Astronomy.Body,
  fecha: Date
): PuntoEscena3D {
  const vecEqj = Astronomy.HelioVector(body, fecha);
  const vecEcl = Astronomy.RotateVector(ROTACION_EQJ_ECL, vecEqj);
  return {
    x: Number.isFinite(vecEcl.x) ? vecEcl.x : 0,
    y: Number.isFinite(vecEcl.y) ? vecEcl.y : 0,
    z: Number.isFinite(vecEcl.z) ? vecEcl.z : 0,
  };
}

/**
 * Calcula la elongación real Sol–Tierra–Planeta y clasifica alineaciones principales:
 * - `'oposicion'`: elongación >= 165°
 * - `'conjuncion'`: elongación <= 15°
 * - `'cuadratura'`: elongación dentro de 90° ± 10°
 */
export function calcularResumenAlineacion(
  tierra: Readonly<Pick<CuerpoOrreryEstado, 'id' | 'xUa' | 'yUa' | 'zUa'>>,
  planeta: Readonly<Pick<CuerpoOrreryEstado, 'id' | 'xUa' | 'yUa' | 'zUa'>>
): ResumenAlineacionOrrery {
  if (planeta.id === 'Sun' || planeta.id === 'Earth') {
    return {
      planetaId: planeta.id,
      etiqueta: 'ninguna',
      elongacionDeg: 0,
    };
  }

  // Vector Tierra -> Sol
  const vsx = -tierra.xUa;
  const vsy = -tierra.yUa;
  const vsz = -tierra.zUa;
  const normaSol = Math.hypot(vsx, vsy, vsz);

  // Vector Tierra -> Planeta
  const vpx = planeta.xUa - tierra.xUa;
  const vpy = planeta.yUa - tierra.yUa;
  const vpz = planeta.zUa - tierra.zUa;
  const normaPlaneta = Math.hypot(vpx, vpy, vpz);

  if (
    !Number.isFinite(normaSol) ||
    !Number.isFinite(normaPlaneta) ||
    normaSol <= 1e-9 ||
    normaPlaneta <= 1e-9
  ) {
    return {
      planetaId: planeta.id,
      etiqueta: 'ninguna',
      elongacionDeg: 0,
    };
  }

  const productoEscalar = vsx * vpx + vsy * vpy + vsz * vpz;
  const coseno = Math.max(-1, Math.min(1, productoEscalar / (normaSol * normaPlaneta)));
  const elongacionDeg = Number((Math.acos(coseno) * RAD_A_GRADOS).toFixed(1));

  let etiqueta: ResumenAlineacionOrrery['etiqueta'] = 'ninguna';
  if (elongacionDeg >= 165) {
    etiqueta = 'oposicion';
  } else if (elongacionDeg <= 15) {
    etiqueta = 'conjuncion';
  } else if (Math.abs(elongacionDeg - 90) <= 10) {
    etiqueta = 'cuadratura';
  }

  return {
    planetaId: planeta.id,
    etiqueta,
    elongacionDeg,
  };
}

/**
 * Calcula el estado instantáneo del Sistema Solar (Sol + 8 planetas) en una fecha dada
 * usando exclusivamente `astronomy-engine`.
 */
export function calcularEstadoOrrery(
  fecha: Date,
  escala: EscalaOrrery = 'comprimida'
): EstadoOrreryCalculado {
  const fechaValida = normalizarFechaOrrery(fecha);
  const posTierra = calcularPosicionHeliocentricaEclipticaUa(Astronomy.Body.Earth, fechaValida);
  const distSolTierra = Math.hypot(posTierra.x, posTierra.y, posTierra.z);

  const sol: CuerpoOrreryEstado = {
    id: 'Sun',
    nombre: 'Sol',
    xUa: 0,
    yUa: 0,
    zUa: 0,
    distanciaSolUa: 0,
    distanciaTierraUa: Number(distSolTierra.toFixed(4)),
    magnitudAparente: null,
    faseIluminada: null,
    radioVisualPx: 14,
    colorBaseOscuro: '#fbbf24',
    colorBaseClaro: '#d97706',
    colorBaseRojo: '#ef4444',
  };

  const cuerpos: CuerpoOrreryEstado[] = [sol];
  let estadoTierra: CuerpoOrreryEstado | null = null;

  for (const def of DEFINICION_PLANETAS_ORRERY) {
    const pos =
      def.body === Astronomy.Body.Earth
        ? posTierra
        : calcularPosicionHeliocentricaEclipticaUa(def.body, fechaValida);
    const distanciaSolUa = Math.hypot(pos.x, pos.y, pos.z);
    const distanciaEuclideaTierra =
      def.body === Astronomy.Body.Earth
        ? 0
        : Math.hypot(pos.x - posTierra.x, pos.y - posTierra.y, pos.z - posTierra.z);

    let magnitudAparente: number | null = null;
    let faseIluminada: number | null = null;
    let distanciaTierraUa = distanciaEuclideaTierra;

    if (def.body !== Astronomy.Body.Earth) {
      try {
        const illum = Astronomy.Illumination(def.body, fechaValida);
        if (Number.isFinite(illum.mag)) {
          magnitudAparente = Number(illum.mag.toFixed(2));
        }
        if (Number.isFinite(illum.phase_fraction)) {
          faseIluminada = Number(Math.max(0, Math.min(1, illum.phase_fraction)).toFixed(4));
        }
        if (Number.isFinite(illum.geo_dist) && illum.geo_dist > 0) {
          distanciaTierraUa = illum.geo_dist;
        }
      } catch {
        // Conserva magnitud/fase nulas y distancia euclídea calculada
      }
    }

    const estadoCuerpo: CuerpoOrreryEstado = {
      id: def.id,
      nombre: def.nombre,
      xUa: pos.x,
      yUa: pos.y,
      zUa: pos.z,
      distanciaSolUa: Number(distanciaSolUa.toFixed(4)),
      distanciaTierraUa: Number(distanciaTierraUa.toFixed(4)),
      magnitudAparente,
      faseIluminada,
      radioVisualPx: def.radioVisualPx,
      colorBaseOscuro: def.colorBaseOscuro,
      colorBaseClaro: def.colorBaseClaro,
      colorBaseRojo: def.colorBaseRojo,
    };

    if (def.body === Astronomy.Body.Earth) {
      estadoTierra = estadoCuerpo;
    }
    cuerpos.push(estadoCuerpo);
  }

  const alineaciones: Record<string, ResumenAlineacionOrrery> = {};
  if (estadoTierra) {
    for (const cuerpo of cuerpos) {
      alineaciones[cuerpo.id] = calcularResumenAlineacion(estadoTierra, cuerpo);
    }
  }

  return {
    fecha: fechaValida,
    escala,
    cuerpos,
    alineaciones,
  };
}

/**
 * Genera y cachea las elipses orbitales completas (80 vértices por planeta) usando
 * el periodo orbital real de `astronomy-engine`. La caché LRU se indexa por año UTC
 * para evitar recálculos durante el arrastre o la reproducción temporal.
 */
export function calcularTrayectoriasOrbitales(
  fechaReferencia: Date
): ReadonlyArray<TrayectoriaOrbitalOrrery> {
  const fechaValida = normalizarFechaOrrery(fechaReferencia);
  const claveAnio = String(fechaValida.getUTCFullYear());
  const existente = cacheTrayectorias.get(claveAnio);
  if (existente) {
    // Refresca posición LRU
    cacheTrayectorias.delete(claveAnio);
    cacheTrayectorias.set(claveAnio, existente);
    return existente;
  }

  const epocaAnioMs = Date.UTC(fechaValida.getUTCFullYear(), 6, 1, 0, 0, 0);
  const trayectorias: TrayectoriaOrbitalOrrery[] = DEFINICION_PLANETAS_ORRERY.map((def) => {
    const periodoDias = Astronomy.PlanetOrbitalPeriod(def.body);
    const pasoDias = periodoDias / VERTICES_ORBITA_ORRERY;
    const inicioMs = epocaAnioMs - (periodoDias / 2) * MS_POR_DIA;
    const puntosUa: Array<{ x: number; y: number; z: number }> = [];

    for (let i = 0; i <= VERTICES_ORBITA_ORRERY; i += 1) {
      const instante = new Date(inicioMs + i * pasoDias * MS_POR_DIA);
      puntosUa.push(calcularPosicionHeliocentricaEclipticaUa(def.body, instante));
    }

    return {
      id: def.id,
      puntosUa,
    };
  });

  if (cacheTrayectorias.size >= MAX_ENTRADAS_CACHE_TRAYECTORIAS) {
    const primeraClave = cacheTrayectorias.keys().next().value;
    if (primeraClave !== undefined) {
      cacheTrayectorias.delete(primeraClave);
    }
  }
  cacheTrayectorias.set(claveAnio, trayectorias);

  return trayectorias;
}

/** Limpia la caché interna de trayectorias (útil en pruebas unitarias). */
export function limpiarCacheTrayectoriasOrrery(): void {
  cacheTrayectorias.clear();
}

/**
 * Proyecta un punto 3D en coordenadas de escena del Orrery al plano 2D del `<canvas>`
 * aplicando rotación azimutal Z, inclinación polar y perspectiva con profundidad Z para
 * ordenación del pintor (*depth sorting*).
 */
export function proyectarPuntoOrrery3D(
  puntoEscena: Readonly<PuntoEscena3D>,
  camara: Readonly<EstadoCamaraOrrery>,
  ancho: number,
  alto: number
): PuntoProyectadoOrrery3D {
  if (
    !Number.isFinite(ancho) ||
    !Number.isFinite(alto) ||
    ancho <= 0 ||
    alto <= 0 ||
    !Number.isFinite(puntoEscena.x) ||
    !Number.isFinite(puntoEscena.y) ||
    !Number.isFinite(puntoEscena.z)
  ) {
    return { x: 0, y: 0, profundidad: Number.POSITIVE_INFINITY, escala: 0, visible: false };
  }

  const cam = normalizarCamaraOrrery(camara);
  const dx = puntoEscena.x - cam.objetivoX;
  const dy = puntoEscena.y - cam.objetivoY;
  const dz = puntoEscena.z - cam.objetivoZ;

  // 1. Rotación azimutal alrededor del eje Z eclíptico
  const cosZ = Math.cos(cam.rotacionZRad);
  const sinZ = Math.sin(cam.rotacionZRad);
  const rx = dx * cosZ - dy * sinZ;
  const ry = dx * sinZ + dy * cosZ;
  const rz = dz;

  // 2. Inclinación polar (0 = vista cenital mirando -Z; PI/2 = plano eclíptico de canto)
  const cosI = Math.cos(cam.inclinacionRad);
  const sinI = Math.sin(cam.inclinacionRad);
  const camX = rx;
  const camY = ry * cosI + rz * sinI;
  const camZ = -ry * sinI + rz * cosI;

  // 3. Perspectiva respecto a la cámara situada a +DISTANCIA_CAMARA_ORRERY
  const profundidad = DISTANCIA_CAMARA_ORRERY - camZ;
  if (!Number.isFinite(profundidad) || profundidad <= 0.18) {
    return { x: ancho / 2, y: alto / 2, profundidad: 0.18, escala: 0, visible: false };
  }

  const perspectiva = DISTANCIA_CAMARA_ORRERY / profundidad;
  const escalaBase = Math.min(ancho, alto) * 0.42 * cam.zoom;
  const x = ancho / 2 + camX * escalaBase * perspectiva;
  const y = alto / 2 - camY * escalaBase * perspectiva;
  const escala = perspectiva * cam.zoom;

  return {
    x,
    y,
    profundidad,
    escala,
    visible: Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(escala),
  };
}

/** Formatea una etiqueta humana en español para el estado de alineación planetaria. */
export function formatearEtiquetaAlineacion(
  etiqueta: ResumenAlineacionOrrery['etiqueta']
): string {
  if (etiqueta === 'oposicion') return 'Oposición';
  if (etiqueta === 'conjuncion') return 'Conjunción';
  if (etiqueta === 'cuadratura') return 'Cuadratura';
  return 'Elongación intermedia';
}

/**
 * Modula la opacidad de un segmento orbital según su profundidad `z` proyectada
 * (`zMin` = primer plano cercano a cámara, `zMax` = fondo lejano).
 * - Órbita estándar: `[0.18, 0.75]`.
 * - Órbita del planeta seleccionado: `[0.34, 0.95]`.
 * - Ante `NaN`, `Infinity` o rango degenerado (`zMin >= zMax`), devuelve `0.45`.
 */
export function calcularOpacidadProfundidadOrbita(
  z: number,
  zMin: number,
  zMax: number,
  esSeleccionada: boolean
): number {
  if (
    !Number.isFinite(z) ||
    !Number.isFinite(zMin) ||
    !Number.isFinite(zMax) ||
    zMax <= zMin ||
    Math.abs(zMax - zMin) < 1e-9
  ) {
    return OPACIDAD_ORBITA_BASE_SEGURA;
  }

  const profundidadNorm = Math.max(0, Math.min(1, (zMax - z) / (zMax - zMin)));
  const minOpacidad = esSeleccionada ? 0.34 : 0.18;
  const maxOpacidad = esSeleccionada ? 0.95 : 0.75;
  return Number((minOpacidad + profundidadNorm * (maxOpacidad - minOpacidad)).toFixed(4));
}

/**
 * Construye los segmentos 2D de una órbita ya proyectada con su profundidad normalizada
 * `[0 = fondo lejano, 1 = primer plano]` y opacidad Z modulada, sin recalcular efemérides.
 */
export function construirSegmentosOrbitaProfundidad(
  puntosProyectados: ReadonlyArray<PuntoProyectadoOrrery3D>,
  esSeleccionada: boolean
): SegmentoOrbitaProfundidad[] {
  if (puntosProyectados.length < 2) return [];

  let zMin = Number.POSITIVE_INFINITY;
  let zMax = Number.NEGATIVE_INFINITY;
  for (const p of puntosProyectados) {
    if (!p.visible || !Number.isFinite(p.profundidad)) continue;
    if (p.profundidad < zMin) zMin = p.profundidad;
    if (p.profundidad > zMax) zMax = p.profundidad;
  }

  const rangoValido = Number.isFinite(zMin) && Number.isFinite(zMax) && zMax - zMin > 1e-9;
  const segmentos: SegmentoOrbitaProfundidad[] = [];

  for (let i = 0; i < puntosProyectados.length - 1; i += 1) {
    const p1 = puntosProyectados[i];
    const p2 = puntosProyectados[i + 1];
    if (!p1.visible || !p2.visible) continue;

    const zMedio = (p1.profundidad + p2.profundidad) * 0.5;
    const profundidadNorm = rangoValido
      ? Math.max(0, Math.min(1, (zMax - zMedio) / (zMax - zMin)))
      : 0.5;
    const opacidad = calcularOpacidadProfundidadOrbita(zMedio, zMin, zMax, esSeleccionada);

    segmentos.push({
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      profundidadNorm,
      opacidad,
    });
  }

  return segmentos;
}

/**
 * Localiza el índice del perihelio (mínima distancia heliocéntrica) dentro de una trayectoria
 * orbital ya cacheada, evitando cálculos astronómicos adicionales por fotograma.
 */
export function encontrarIndicePerihelioTrayectoria(
  puntosUa: ReadonlyArray<{ x: number; y: number; z: number }>
): number {
  if (puntosUa.length === 0) return -1;
  let indiceMin = -1;
  let distSqMin = Number.POSITIVE_INFINITY;

  for (let i = 0; i < puntosUa.length; i += 1) {
    const p = puntosUa[i];
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
    const distSq = p.x * p.x + p.y * p.y + p.z * p.z;
    if (distSq < distSqMin) {
      distSqMin = distSq;
      indiceMin = i;
    }
  }

  return indiceMin;
}

/**
 * Calcula la geometría de la *leader line* quebrada (`origen → codo → ancla`) para el cuerpo
 * seleccionado en el Orrery 3D. Cuando el planeta cae en la mitad derecha del lienzo, quiebra
 * automáticamente hacia la izquierda (`alineacion: 'right'`) para evitar recortes en el borde.
 */
export function calcularGeometriaLeaderLine(
  punto: Readonly<{ x: number; y: number }>,
  anchoLienzo: number,
  altoLienzo: number,
  radioCuerpoPx = 6
): GeometriaLeaderLineOrrery {
  const anchoSeguro = Number.isFinite(anchoLienzo) && anchoLienzo > 0 ? anchoLienzo : 360;
  const altoSeguro = Number.isFinite(altoLienzo) && altoLienzo > 0 ? altoLienzo : 320;
  const origenX = Number.isFinite(punto.x)
    ? Math.max(0, Math.min(anchoSeguro, punto.x))
    : anchoSeguro * 0.5;
  const origenY = Number.isFinite(punto.y)
    ? Math.max(0, Math.min(altoSeguro, punto.y))
    : altoSeguro * 0.5;
  const radioSeguro =
    Number.isFinite(radioCuerpoPx) && radioCuerpoPx > 0 ? Math.min(28, radioCuerpoPx) : 6;

  const haciaIzquierda = origenX > anchoSeguro * 0.5;
  const direccionX = haciaIzquierda ? -1 : 1;
  const direccionY = origenY < 46 ? 1 : -1;

  const margenBorde = 12;
  const tramoDiag = Math.max(14, radioSeguro + 10);
  const tramoHorizontal = 22;

  const codoX = Math.max(
    margenBorde,
    Math.min(anchoSeguro - margenBorde, origenX + direccionX * tramoDiag)
  );
  const codoY = Math.max(
    margenBorde + 6,
    Math.min(altoSeguro - margenBorde - 6, origenY + direccionY * tramoDiag)
  );
  const anclaX = Math.max(
    margenBorde,
    Math.min(anchoSeguro - margenBorde, codoX + direccionX * tramoHorizontal)
  );

  return {
    origenX,
    origenY,
    codoX,
    codoY,
    anclaX,
    anclaY: codoY,
    alineacion: haciaIzquierda ? 'right' : 'left',
  };
}

import * as Astronomy from 'astronomy-engine';
import type {
  EstadoAnimacionCamaraBoveda,
  EstrellaCatalogo,
  OverlayInferiorBoveda,
  ParametrosProyeccionBoveda,
  PuntoProyectadoBoveda,
  ResultadoPasoAnimacionCamara,
} from '../types/astronomy';
import type {
  HorizontalCoordinates,
  ProjectedPoint,
  ProjectedStar,
  SpectralClass,
  StarCatalogEntry,
  StarChartObserver,
} from '../types/starChart';

export type {
  EstadoAnimacionCamaraBoveda,
  ParametrosProyeccionBoveda,
  PuntoProyectadoBoveda,
  ResultadoPasoAnimacionCamara,
};

/** Límites oficiales de zoom interactivo de la bóveda celeste. */
export const ZOOM_MINIMO_BOVEDA = 1.0;
export const ZOOM_MAXIMO_BOVEDA = 5.0;

const DEG_TO_RAD = Math.PI / 180;
const MS_PER_DAY = 86_400_000;
const UNIX_EPOCH_JD = 2_440_587.5;

/** Constantes geométricas unificadas para la proyección 3D de la bóveda celeste. */
export const DISTANCIA_CAMARA_BOVEDA_3D = 2.9;
export const FACTOR_RADIO_BOVEDA_3D = 0.86;
export const FACTOR_DESPLAZAMIENTO_BASE_3D = 0.25;

/** Altitud mínima segura para evitar la singularidad en el nadir (-90°) en proyección estereográfica. */
export const ALTITUD_MINIMA_ESTEREOGRAFICA = -85;

const SPECTRAL_COLORS: Readonly<Record<SpectralClass, string>> = {
  O: '#9bb8ff',
  B: '#b6ccff',
  A: '#e8efff',
  F: '#fbf8ee',
  G: '#fff0c2',
  K: '#ffd29d',
  M: '#ffad75',
};

const SPECTRAL_LABELS: Readonly<Record<SpectralClass, string>> = {
  O: 'O · Azul intensa',
  B: 'B · Azul-blanca',
  A: 'A · Blanca azulada',
  F: 'F · Blanca cálida',
  G: 'G · Amarilla',
  K: 'K · Naranja suave',
  M: 'M · Naranja-rojiza',
};

/** Acota un valor numérico dentro del rango inclusivo [min, max]. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Normaliza un ángulo en grados al intervalo [0, 360). */
export function normalizeDegrees(deg: number): number {
  const normalized = ((deg % 360) + 360) % 360;
  return normalized === 360 || Object.is(normalized, -0) ? 0 : normalized;
}

/**
 * Calcula el arco angular más corto desde `origenDeg` hasta `destinoDeg` dentro de `[-180, 180]`.
 * Protege frente a valores no finitos devolviendo `0`.
 */
export function normalizarDeltaAngularDeg(origenDeg: number, destinoDeg: number): number {
  if (!Number.isFinite(origenDeg) || !Number.isFinite(destinoDeg)) {
    return 0;
  }
  const origenNorm = normalizeDegrees(origenDeg);
  const destinoNorm = normalizeDegrees(destinoDeg);
  const delta = ((destinoNorm - origenNorm + 540) % 360) - 180;
  return normalizarCero(delta);
}

/**
 * Curva de desaceleración orbital cúbica (*ease-out* cúbica) acotada estrictamente a `[0, 1]`.
 * Protege contra valores `NaN` o infinitos.
 */
export function calcularEasedOutCubico(t: number): number {
  if (!Number.isFinite(t)) return 0;
  const tAcotado = clamp(t, 0, 1);
  return 1 - Math.pow(1 - tAcotado, 3);
}

/**
 * Evalúa de forma pura el estado de cámara (`zoom`, `panX`, `panY` y `azimutDeg` por el camino
 * angular más corto) para un instante `ahoraMs`, acotando `t` en `[0, 1]` y protegiendo contra `NaN`
 * o duraciones no positivas (`duracionMs <= 0`).
 */
export function evaluarAnimacionCamaraBoveda(
  animacion: Readonly<EstadoAnimacionCamaraBoveda>,
  ahoraMs: number
): ResultadoPasoAnimacionCamara {
  const origenZoomSeguro = Number.isFinite(animacion.origenZoom)
    ? clamp(animacion.origenZoom, ZOOM_MINIMO_BOVEDA, ZOOM_MAXIMO_BOVEDA)
    : ZOOM_MINIMO_BOVEDA;
  const destinoZoomSeguro = Number.isFinite(animacion.destinoZoom)
    ? clamp(animacion.destinoZoom, ZOOM_MINIMO_BOVEDA, ZOOM_MAXIMO_BOVEDA)
    : origenZoomSeguro;
  const origenPanXSeguro = Number.isFinite(animacion.origenPanX) ? animacion.origenPanX : 0;
  const origenPanYSeguro = Number.isFinite(animacion.origenPanY) ? animacion.origenPanY : 0;
  const destinoPanXSeguro = Number.isFinite(animacion.destinoPanX)
    ? animacion.destinoPanX
    : origenPanXSeguro;
  const destinoPanYSeguro = Number.isFinite(animacion.destinoPanY)
    ? animacion.destinoPanY
    : origenPanYSeguro;
  const origenAzSeguro = Number.isFinite(animacion.origenAzimutDeg)
    ? normalizeDegrees(animacion.origenAzimutDeg)
    : 0;
  const destinoAzSeguro = Number.isFinite(animacion.destinoAzimutDeg)
    ? normalizeDegrees(animacion.destinoAzimutDeg)
    : origenAzSeguro;

  if (!animacion.activa || !Number.isFinite(animacion.duracionMs) || animacion.duracionMs <= 0) {
    return {
      zoom: destinoZoomSeguro,
      panX: normalizarCero(destinoPanXSeguro),
      panY: normalizarCero(destinoPanYSeguro),
      azimutDeg: destinoAzSeguro,
      finalizada: true,
    };
  }

  const tBruto =
    Number.isFinite(ahoraMs) && Number.isFinite(animacion.inicioMs)
      ? (ahoraMs - animacion.inicioMs) / animacion.duracionMs
      : 1;
  const tAcotado = clamp(tBruto, 0, 1);
  const eased = calcularEasedOutCubico(tAcotado);
  const deltaAz = normalizarDeltaAngularDeg(origenAzSeguro, destinoAzSeguro);

  return {
    zoom: clamp(
      origenZoomSeguro + (destinoZoomSeguro - origenZoomSeguro) * eased,
      ZOOM_MINIMO_BOVEDA,
      ZOOM_MAXIMO_BOVEDA
    ),
    panX: normalizarCero(origenPanXSeguro + (destinoPanXSeguro - origenPanXSeguro) * eased),
    panY: normalizarCero(origenPanYSeguro + (destinoPanYSeguro - origenPanYSeguro) * eased),
    azimutDeg: normalizeDegrees(origenAzSeguro + deltaAz * eased),
    finalizada: tAcotado >= 1,
  };
}

/** Valida que un observador tenga coordenadas en rango y fecha válida. */
export function isValidStarChartObserver(observer: StarChartObserver): boolean {
  return (
    Number.isFinite(observer.latitude) &&
    observer.latitude >= -90 &&
    observer.latitude <= 90 &&
    Number.isFinite(observer.longitude) &&
    observer.longitude >= -180 &&
    observer.longitude <= 180 &&
    observer.date instanceof Date &&
    !Number.isNaN(observer.date.getTime())
  );
}

/** Convierte una fecha JavaScript (UTC) a Fecha Juliana (JD). */
export function toJulianDate(date: Date): number {
  return date.getTime() / MS_PER_DAY + UNIX_EPOCH_JD;
}

/**
 * Calcula el Tiempo Sidéreo Local (LST) en grados [0, 360)
 * delegando el Tiempo Sidéreo Aparente de Greenwich a `astronomy-engine`
 * y sumando la longitud del observador (Este positivo).
 */
export function getLocalSiderealTimeDeg(date: Date, longitudeDeg: number): number {
  if (!(date instanceof Date) || Number.isNaN(date.getTime()) || !Number.isFinite(longitudeDeg)) {
    return 0;
  }
  const gastHoras = Astronomy.SiderealTime(date);
  return normalizeDegrees(gastHoras * 15 + longitudeDeg);
}

/**
 * Transforma coordenadas ecuatoriales J2000 (RA en horas, Dec en grados)
 * a coordenadas horizontales (Altitud en [-90, 90], Azimut en [0, 360) desde N hacia E)
 * aplicando precesión J2000 → fecha y refracción estándar mediante `astronomy-engine`.
 * Garantiza valores finitos sin NaN en los polos celestes (dec = ±90°) y geográficos (lat = ±90°).
 */
export function equatorialToHorizontal(
  raHours: number,
  decDeg: number,
  observer: StarChartObserver
): HorizontalCoordinates {
  if (
    !Number.isFinite(raHours) ||
    !Number.isFinite(decDeg) ||
    !isValidStarChartObserver(observer)
  ) {
    return { altitudeDeg: 0, azimuthDeg: 0 };
  }

  const latAcotada = clamp(observer.latitude, -90, 90);
  const lonAcotada = clamp(observer.longitude, -180, 180);
  const decAcotada = clamp(decDeg, -90, 90);
  const raNormalizadaGrados = normalizeDegrees(raHours * 15);

  const observador = new Astronomy.Observer(latAcotada, lonAcotada, 0);
  const rotacion = Astronomy.Rotation_EQJ_HOR(observer.date, observador);
  const esferaJ2000 = new Astronomy.Spherical(decAcotada, raNormalizadaGrados, 1);
  const vectorJ2000 = Astronomy.VectorFromSphere(esferaJ2000, observer.date);
  const vectorHor = Astronomy.RotateVector(rotacion, vectorJ2000);
  const horizontal = Astronomy.HorizonFromVector(vectorHor, 'normal');

  const altitudeDeg = Number.isFinite(horizontal.lat) ? clamp(horizontal.lat, -90, 90) : 0;
  const azimuthDeg = Number.isFinite(horizontal.lon) ? normalizeDegrees(horizontal.lon) : 0;

  return { altitudeDeg, azimuthDeg };
}

/**
 * Transforma un lote de coordenadas ecuatoriales J2000 a horizontales reutilizando una
 * única instancia `Astronomy.Observer` y matriz `Rotation_EQJ_HOR` para todo el lote.
 * Preserva exactamente la misma precisión de `equatorialToHorizontal` (`astronomy-engine`).
 */
export function proyectarLoteEcuatorialAHorizontal(
  puntos: ReadonlyArray<{ readonly raHoras: number; readonly decGrados: number }>,
  observer: StarChartObserver
): HorizontalCoordinates[] {
  if (puntos.length === 0 || !isValidStarChartObserver(observer)) {
    return [];
  }

  const latAcotada = clamp(observer.latitude, -90, 90);
  const lonAcotada = clamp(observer.longitude, -180, 180);
  const observador = new Astronomy.Observer(latAcotada, lonAcotada, 0);
  const rotacion = Astronomy.Rotation_EQJ_HOR(observer.date, observador);

  const resultado: HorizontalCoordinates[] = new Array(puntos.length);
  for (let i = 0; i < puntos.length; i += 1) {
    const punto = puntos[i];
    if (!Number.isFinite(punto.raHoras) || !Number.isFinite(punto.decGrados)) {
      resultado[i] = { altitudeDeg: -90, azimuthDeg: 0 };
      continue;
    }
    const decAcotada = clamp(punto.decGrados, -90, 90);
    const raNormalizadaGrados = normalizeDegrees(punto.raHoras * 15);
    const esferaJ2000 = new Astronomy.Spherical(decAcotada, raNormalizadaGrados, 1);
    const vectorJ2000 = Astronomy.VectorFromSphere(esferaJ2000, observer.date);
    const vectorHor = Astronomy.RotateVector(rotacion, vectorJ2000);
    const horizontal = Astronomy.HorizonFromVector(vectorHor, 'normal');

    resultado[i] = {
      altitudeDeg: Number.isFinite(horizontal.lat) ? clamp(horizontal.lat, -90, 90) : 0,
      azimuthDeg: Number.isFinite(horizontal.lon) ? normalizeDegrees(horizontal.lon) : 0,
    };
  }

  return resultado;
}

export interface PuntoHorizontal {
  altitud: number;
  acimut: number;
}

/**
 * Recorta un segmento en coordenadas horizontales al plano del horizonte (`altitud = 0°`)
 * mediante interpolación lineal usando el camino angular más corto en azimut.
 * Devuelve `null` si todo el segmento queda bajo el horizonte o tiene longitud nula sobre él.
 */
export function recortarSegmentoAlHorizonte(
  desde: PuntoHorizontal,
  hasta: PuntoHorizontal
): { desde: PuntoHorizontal; hasta: PuntoHorizontal } | null {
  const a1 = desde.altitud;
  const a2 = hasta.altitud;

  if (!Number.isFinite(a1) || !Number.isFinite(a2)) return null;
  if (!Number.isFinite(desde.acimut) || !Number.isFinite(hasta.acimut)) return null;

  if (a1 < 0 && a2 < 0) return null;
  if ((a1 <= 0 && a2 < 0) || (a2 <= 0 && a1 < 0)) return null;
  if (a1 >= 0 && a2 >= 0) {
    return { desde, hasta };
  }

  const deltaAlt = a2 - a1;
  if (deltaAlt === 0) return null;

  const t = (0 - a1) / deltaAlt;
  const deltaAz = normalizarDeltaAngularDeg(desde.acimut, hasta.acimut);
  const acimutCruce = normalizeDegrees(desde.acimut + t * deltaAz);
  const puntoHorizonte: PuntoHorizontal = { altitud: 0, acimut: acimutCruce };

  if (a1 > 0) {
    return { desde, hasta: puntoHorizonte };
  }
  return { desde: puntoHorizonte, hasta };
}

/**
 * Convierte el índice de color B-V a la clase espectral principal (O, B, A, F, G, K, M).
 */
export function indiceColorBVAClaseEspectral(indiceColorBV?: number): SpectralClass {
  if (indiceColorBV === undefined || !Number.isFinite(indiceColorBV)) return 'A';
  if (indiceColorBV < -0.22) return 'O';
  if (indiceColorBV < 0.0) return 'B';
  if (indiceColorBV < 0.3) return 'A';
  if (indiceColorBV < 0.58) return 'F';
  if (indiceColorBV < 0.82) return 'G';
  if (indiceColorBV < 1.4) return 'K';
  return 'M';
}

/**
 * Adapta el catálogo estelar único (`CATALOGO_ESTRELLAS`) al formato de entrada de la Carta Astronómica.
 */
export function adaptarEstrellasParaCarta(
  estrellas: readonly EstrellaCatalogo[]
): StarCatalogEntry[] {
  return estrellas.map((estrella) => {
    const partes = estrella.id.trim().split(/\s+/);
    const sufijo = partes[partes.length - 1] ?? '';
    const codigoIAU = /^[A-Za-z]{3}$/.test(sufijo) ? sufijo.toUpperCase() : '—';

    return {
      id: estrella.id,
      name: estrella.nombre ?? estrella.id,
      constellation: codigoIAU,
      raHours: estrella.raHoras,
      decDeg: estrella.decGrados,
      magnitude: estrella.magnitud,
      spectralClass: indiceColorBVAClaseEspectral(estrella.indiceColorBV),
    };
  });
}

/**
 * Proyección estereográfica cenital sobre un disco de radio `radius`.
 * Convención celeste mirando hacia el cenit:
 * - Norte (0°) arriba: y = centerY - r
 * - Este (90°) a la izquierda: x = centerX - r
 * - Sur (180°) abajo: y = centerY + r
 * - Oeste (270°) a la derecha: x = centerX + r
 */
export function projectStereographic(
  altDeg: number,
  azDeg: number,
  centerX: number,
  centerY: number,
  radius: number
): ProjectedPoint {
  if (!Number.isFinite(altDeg) || !Number.isFinite(azDeg) || !Number.isFinite(radius) || radius <= 0) {
    return { x: centerX, y: centerY };
  }
  // Evita singularidad y estiramientos extremos cerca del nadir (alt <= -85°)
  const safeAlt = clamp(altDeg, ALTITUD_MINIMA_ESTEREOGRAFICA, 90);
  const zenithDistanceRad = ((90 - safeAlt) / 2) * DEG_TO_RAD;
  const cosZenith = Math.cos(zenithDistanceRad);
  const projectedRadius =
    Math.abs(cosZenith) < 1e-6 ? radius : radius * (Math.sin(zenithDistanceRad) / cosZenith);
  const azRad = azDeg * DEG_TO_RAD;

  return {
    x: centerX - projectedRadius * Math.sin(azRad),
    y: centerY - projectedRadius * Math.cos(azRad),
  };
}

/** Convierte la magnitud aparente en radio visual de estrella (píxeles CSS). */
export function magnitudeToRadius(magnitude: number): number {
  return clamp(4.35 - magnitude * 0.62, 1.35, 5.4);
}

/** Devuelve el color sutil realista asociado a una clase espectral. */
export function getSpectralColor(spectralClass: SpectralClass): string {
  return SPECTRAL_COLORS[spectralClass];
}

/** Devuelve una descripción legible en español de la clase espectral. */
export function getSpectralLabel(spectralClass: SpectralClass): string {
  return SPECTRAL_LABELS[spectralClass];
}

/** Convierte un azimut en grados [0, 360) a abreviatura cardinal en español. */
export function azimuthToCardinal(azimuthDeg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'] as const;
  const normalized = normalizeDegrees(azimuthDeg);
  const index = Math.round(normalized / 45) % dirs.length;
  return dirs[index] ?? 'N';
}

/**
 * Localiza la estrella visible más cercana al punto (x, y) dentro del radio `hitRadius`.
 * Si varias estrellas están dentro del radio, devuelve la de menor distancia euclídea.
 */
export function findNearestStar(
  x: number,
  y: number,
  stars: ReadonlyArray<ProjectedStar>,
  hitRadius = 16
): ProjectedStar | null {
  if (!Number.isFinite(x) || !Number.isFinite(y) || hitRadius <= 0) {
    return null;
  }

  let nearest: ProjectedStar | null = null;
  let minDistance = hitRadius;

  for (const candidate of stars) {
    if (!candidate.visible) continue;
    const dist = Math.hypot(candidate.x - x, candidate.y - y);
    if (dist <= minDistance) {
      minDistance = dist;
      nearest = candidate;
    }
  }

  return nearest;
}

/** Rectángulo CSS del elemento `<canvas>` devuelto por `getBoundingClientRect()`. */
export interface RectanguloLienzo {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Resultado de transformar un puntero CSS a coordenadas lógicas del lienzo y base (sin zoom/pan). */
export interface CoordenadasPunteroLogicas {
  xLogico: number;
  yLogico: number;
  xBase: number;
  yBase: number;
  escalaCssX: number;
  escalaCssY: number;
}

/**
 * Calcula la ordenada base `baseY` del plano del horizonte (estación del observador)
 * en la proyección 3D de la bóveda para mantener el domo centrado en cualquier inclinación.
 */
export function calcularBaseY3D(
  centroY: number,
  radioHorizonte: number,
  altitudCamaraDeg: number
): number {
  const radio3D = radioHorizonte * FACTOR_RADIO_BOVEDA_3D;
  const tiltRad = altitudCamaraDeg * DEG_TO_RAD;
  return centroY + radio3D * FACTOR_DESPLAZAMIENTO_BASE_3D * Math.cos(tiltRad);
}

function normalizarCero(valor: number): number {
  return Object.is(valor, -0) || Math.abs(valor) < 1e-12 ? 0 : valor;
}

/** Estado de zoom y desplazamiento (pan) lógico de la bóveda celeste. */
export interface EstadoZoomBoveda {
  nivelZoom: number;
  desplazamientoX: number;
  desplazamientoY: number;
}

/**
 * Calcula el nuevo nivel de zoom acotado a `[1.0, 5.0]` y el desplazamiento lógico `(desplazamientoX, desplazamientoY)`
 * para mantener exactamente inmóvil el punto del cielo situado bajo `(focoLogicoX, focoLogicoY)`.
 * Acota el pan dentro de `±(lado * (nuevoZoom - 1)) / 2` y restablece el origen al volver a `<= 1.001`.
 */
export function calcularZoomFocalBoveda(
  estadoActual: EstadoZoomBoveda,
  nuevoZoomRaw: number,
  focoLogicoX: number,
  focoLogicoY: number,
  anchoLogico: number,
  altoLogico: number
): EstadoZoomBoveda {
  const nuevoZoomSeguro = Number.isFinite(nuevoZoomRaw) ? nuevoZoomRaw : ZOOM_MINIMO_BOVEDA;
  const nuevoZoom = Math.max(
    ZOOM_MINIMO_BOVEDA,
    Math.min(ZOOM_MAXIMO_BOVEDA, Math.round(nuevoZoomSeguro * 100) / 100)
  );
  if (nuevoZoom <= ZOOM_MINIMO_BOVEDA + 0.001) {
    return { nivelZoom: ZOOM_MINIMO_BOVEDA, desplazamientoX: 0, desplazamientoY: 0 };
  }

  const anchoSeguro = Number.isFinite(anchoLogico) && anchoLogico > 0 ? anchoLogico : 0;
  const altoSeguro = Number.isFinite(altoLogico) && altoLogico > 0 ? altoLogico : 0;
  const cx = anchoSeguro / 2;
  const cy = altoSeguro / 2;
  const zoomAnterior =
    Number.isFinite(estadoActual.nivelZoom) && estadoActual.nivelZoom > 0
      ? estadoActual.nivelZoom
      : ZOOM_MINIMO_BOVEDA;
  const desplActualX = Number.isFinite(estadoActual.desplazamientoX)
    ? estadoActual.desplazamientoX
    : 0;
  const desplActualY = Number.isFinite(estadoActual.desplazamientoY)
    ? estadoActual.desplazamientoY
    : 0;
  const focoXSeguro = Number.isFinite(focoLogicoX) ? focoLogicoX : cx;
  const focoYSeguro = Number.isFinite(focoLogicoY) ? focoLogicoY : cy;

  // Punto base del cielo bajo el cursor antes de cambiar el zoom
  const baseX = (focoXSeguro - (cx + desplActualX)) / zoomAnterior + cx;
  const baseY = (focoYSeguro - (cy + desplActualY)) / zoomAnterior + cy;
  // Nuevo desplazamiento para que baseX/baseY siga exactamente debajo de focoLogicoX/focoLogicoY
  const despXBruto = focoXSeguro - cx - (baseX - cx) * nuevoZoom;
  const despYBruto = focoYSeguro - cy - (baseY - cy) * nuevoZoom;
  const limiteX = (anchoSeguro * (nuevoZoom - 1)) / 2;
  const limiteY = (altoSeguro * (nuevoZoom - 1)) / 2;

  return {
    nivelZoom: nuevoZoom,
    desplazamientoX: normalizarCero(Math.max(-limiteX, Math.min(limiteX, despXBruto))),
    desplazamientoY: normalizarCero(Math.max(-limiteY, Math.min(limiteY, despYBruto))),
  };
}

/**
 * Aplica la transformación de zoom y desplazamiento (pan) desde coordenadas lógicas base
 * hasta coordenadas lógicas visibles en pantalla.
 */
export function aplicarTransformacionZoomBoveda(
  xBase: number,
  yBase: number,
  parametros: Pick<
    ParametrosProyeccionBoveda,
    'centroX' | 'centroY' | 'nivelZoom' | 'desplazamientoX' | 'desplazamientoY'
  >
): { x: number; y: number } {
  const zoomSeguro =
    Number.isFinite(parametros.nivelZoom) && parametros.nivelZoom > 0 ? parametros.nivelZoom : 1;
  const dx = Number.isFinite(parametros.desplazamientoX) ? parametros.desplazamientoX : 0;
  const dy = Number.isFinite(parametros.desplazamientoY) ? parametros.desplazamientoY : 0;

  return {
    x: (xBase - parametros.centroX) * zoomSeguro + parametros.centroX + dx,
    y: (yBase - parametros.centroY) * zoomSeguro + parametros.centroY + dy,
  };
}

/**
 * Aplica la transformación inversa de zoom y desplazamiento (pan) para recuperar
 * las coordenadas lógicas base usadas por el renderizado y `puntosInteractivosRef`.
 */
export function invertirTransformacionZoomBoveda(
  xLogico: number,
  yLogico: number,
  parametros: Pick<
    ParametrosProyeccionBoveda,
    'centroX' | 'centroY' | 'nivelZoom' | 'desplazamientoX' | 'desplazamientoY'
  >
): { x: number; y: number } {
  const zoomSeguro =
    Number.isFinite(parametros.nivelZoom) && parametros.nivelZoom > 0 ? parametros.nivelZoom : 1;
  const dx = Number.isFinite(parametros.desplazamientoX) ? parametros.desplazamientoX : 0;
  const dy = Number.isFinite(parametros.desplazamientoY) ? parametros.desplazamientoY : 0;

  return {
    x: (xLogico - parametros.centroX - dx) / zoomSeguro + parametros.centroX,
    y: (yLogico - parametros.centroY - dy) / zoomSeguro + parametros.centroY,
  };
}

/**
 * Proyecta coordenadas horizontales `(altitudDeg, acimutDeg)` al espacio lógico base
 * del lienzo (antes de aplicar la matriz de zoom y desplazamiento del `<canvas>`).
 */
export function proyectarCoordenadasHorizontalesBase(
  altitudDeg: number,
  acimutDeg: number,
  parametros: ParametrosProyeccionBoveda
): PuntoProyectadoBoveda {
  if (
    !Number.isFinite(altitudDeg) ||
    !Number.isFinite(acimutDeg) ||
    !Number.isFinite(parametros.radioHorizonte) ||
    parametros.radioHorizonte <= 0
  ) {
    return {
      x: parametros.centroX,
      y: parametros.centroY,
      visible: false,
      profundidad: 0,
      escala: 1,
    };
  }

  const incluirBajoHorizonte = Boolean(parametros.incluirBajoHorizonte);

  if (parametros.modo === '2d') {
    const divisor = incluirBajoHorizonte ? 180 : 90;
    const radioProyectado = parametros.radioHorizonte * ((90 - altitudDeg) / divisor);
    const azimutCamaraSeguro = Number.isFinite(parametros.azimutCamaraDeg)
      ? parametros.azimutCamaraDeg
      : 0;
    const acimutRad = (acimutDeg - azimutCamaraSeguro) * DEG_TO_RAD;

    return {
      x: parametros.centroX - radioProyectado * Math.sin(acimutRad),
      y: parametros.centroY - radioProyectado * Math.cos(acimutRad),
      visible: incluirBajoHorizonte ? altitudDeg >= -90 : altitudDeg >= 0,
      profundidad: 0,
      escala: 1,
    };
  }

  const factorRadio =
    parametros.factorRadio !== undefined && Number.isFinite(parametros.factorRadio)
      ? parametros.factorRadio
      : 1;
  const altRad = altitudDeg * DEG_TO_RAD;
  const azRel = (acimutDeg - parametros.azimutCamaraDeg) * DEG_TO_RAD;
  const cosAlt = Math.cos(altRad) * factorRadio;

  const x3 = -cosAlt * Math.sin(azRel);
  const y3 = Math.sin(altRad) * factorRadio;
  const z3 = -cosAlt * Math.cos(azRel);

  const tiltRad = parametros.altitudCamaraDeg * DEG_TO_RAD;
  const yRot = y3 * Math.cos(tiltRad) - z3 * Math.sin(tiltRad);
  const zRot = y3 * Math.sin(tiltRad) + z3 * Math.cos(tiltRad);

  const denominador = DISTANCIA_CAMARA_BOVEDA_3D - zRot;
  if (denominador <= 0.05) {
    return {
      x: parametros.centroX,
      y: parametros.centroY,
      visible: false,
      profundidad: zRot,
      escala: 0,
    };
  }

  const escala = DISTANCIA_CAMARA_BOVEDA_3D / denominador;
  const radio3D = parametros.radioHorizonte * FACTOR_RADIO_BOVEDA_3D;
  const baseY = calcularBaseY3D(
    parametros.centroY,
    parametros.radioHorizonte,
    parametros.altitudCamaraDeg
  );

  return {
    x: parametros.centroX + x3 * radio3D * escala,
    y: baseY - yRot * radio3D * escala,
    visible: incluirBajoHorizonte ? altitudDeg >= -90 : altitudDeg >= 0,
    profundidad: zRot,
    escala,
  };
}

/**
 * Proyecta coordenadas horizontales `(altitudDeg, acimutDeg)` al espacio lógico final
 * visible en pantalla, incluyendo el nivel de zoom y desplazamiento (`pan`) activos.
 * Comparte exactamente las mismas fórmulas y constantes que el renderizado y el hit-testing.
 */
export function proyectarCoordenadasHorizontales(
  altitudDeg: number,
  acimutDeg: number,
  parametros: ParametrosProyeccionBoveda
): PuntoProyectadoBoveda {
  const base = proyectarCoordenadasHorizontalesBase(altitudDeg, acimutDeg, parametros);
  const transformado = aplicarTransformacionZoomBoveda(base.x, base.y, parametros);
  return {
    ...base,
    x: transformado.x,
    y: transformado.y,
  };
}

/**
 * Convierte coordenadas de puntero CSS `(clientX, clientY)` sobre el `<canvas>`
 * a coordenadas lógicas visibles y a coordenadas lógicas base (invirtiendo escala CSS
 * y transformación de zoom/pan). Devuelve `null` si el rectángulo del lienzo es inválido.
 */
export function convertirPunteroACoordenadasLogicas(
  clientX: number,
  clientY: number,
  rect: RectanguloLienzo,
  parametros: ParametrosProyeccionBoveda
): CoordenadasPunteroLogicas | null {
  if (
    !Number.isFinite(clientX) ||
    !Number.isFinite(clientY) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    return null;
  }

  const anchoLogico =
    parametros.anchoLogico !== undefined &&
    Number.isFinite(parametros.anchoLogico) &&
    parametros.anchoLogico > 0
      ? parametros.anchoLogico
      : parametros.tamanoLogico;
  const altoLogico =
    parametros.altoLogico !== undefined &&
    Number.isFinite(parametros.altoLogico) &&
    parametros.altoLogico > 0
      ? parametros.altoLogico
      : parametros.tamanoLogico;

  if (!Number.isFinite(anchoLogico) || !Number.isFinite(altoLogico) || anchoLogico <= 0 || altoLogico <= 0) {
    return null;
  }

  const escalaCssX = anchoLogico / rect.width;
  const escalaCssY = altoLogico / rect.height;
  const xLogico = (clientX - rect.left) * escalaCssX;
  const yLogico = (clientY - rect.top) * escalaCssY;
  const base = invertirTransformacionZoomBoveda(xLogico, yLogico, parametros);

  return {
    xLogico,
    yLogico,
    xBase: base.x,
    yBase: base.y,
    escalaCssX,
    escalaCssY,
  };
}

export const RADIO_CLIC_ASTRO_PUNTUAL_PX = 14;
export const RADIO_CLIC_CONSTELACION_PX = 26;
export const RADIO_CLIC_ASTRO_TACTIL_PX = 22;
export const RADIO_CLIC_CONSTELACION_TACTIL_PX = 32;
const UMBRAL_ZOOM_RADIO_TACTIL = 1.5;

/**
 * Calcula los radios lógicos de captura sobre el `<canvas>` según tipo de puntero/viewport y zoom.
 * En móvil/táctil con `nivelZoom < 1.5` amplía a 22 px para astros puntuales y 32 px para constelaciones.
 */
export function calcularRadiosCapturaCanvas(
  esMovilOTactil: boolean,
  nivelZoom: number
): { radioAstroPx: number; radioConstelacionPx: number } {
  const ampliar = esMovilOTactil && nivelZoom < UMBRAL_ZOOM_RADIO_TACTIL;
  return {
    radioAstroPx: ampliar ? RADIO_CLIC_ASTRO_TACTIL_PX : RADIO_CLIC_ASTRO_PUNTUAL_PX,
    radioConstelacionPx: ampliar ? RADIO_CLIC_CONSTELACION_TACTIL_PX : RADIO_CLIC_CONSTELACION_PX,
  };
}

/**
 * Resuelve de forma determinista el único overlay inferior activo de la bóveda celeste
 * siguiendo prioridad estricta: satélite > astro > constelación > tour > ninguno.
 */
export function resolverOverlayInferiorBoveda(params: {
  hayPaseSatelite: boolean;
  hayAstroPuntual: boolean;
  hayConstelacionSeleccionada: boolean;
  tourActivo: boolean;
  fichaAbierta: boolean;
}): OverlayInferiorBoveda {
  if (params.fichaAbierta) return 'ninguno';
  if (params.hayPaseSatelite) return 'satelite';
  if (params.hayAstroPuntual) return 'astro';
  if (params.hayConstelacionSeleccionada) return 'constelacion';
  if (params.tourActivo) return 'tour';
  return 'ninguno';
}

const LIMITE_DESPLAZAMIENTO_TANGENTE_DEG = 72;

/**
 * Desplaza una dirección horizontal `(altCentroDeg, azCentroDeg)` sobre su plano tangente local
 * aplicando primero la rotación `rotacionGrados` (ángulo de posición en grados) y una proyección
 * gnomónica exacta sobre la esfera celeste (rectas del sensor → círculos máximos reales).
 * Complejidad `O(1)` por esquina, sin NaN en el cenit ni el nadir.
 */
export function desplazarEnPlanoTangenteHorizontal(
  altCentroDeg: number,
  azCentroDeg: number,
  dxDeg: number,
  dyDeg: number,
  rotacionGrados: number
): PuntoHorizontal {
  if (
    !Number.isFinite(altCentroDeg) ||
    !Number.isFinite(azCentroDeg) ||
    !Number.isFinite(dxDeg) ||
    !Number.isFinite(dyDeg)
  ) {
    return { altitud: 0, acimut: 0 };
  }

  const altSegura = clamp(altCentroDeg, -90, 90);
  const azSeguro = normalizeDegrees(azCentroDeg);
  const dxAcotado = clamp(dxDeg, -LIMITE_DESPLAZAMIENTO_TANGENTE_DEG, LIMITE_DESPLAZAMIENTO_TANGENTE_DEG);
  const dyAcotado = clamp(dyDeg, -LIMITE_DESPLAZAMIENTO_TANGENTE_DEG, LIMITE_DESPLAZAMIENTO_TANGENTE_DEG);
  const rotRad = (Number.isFinite(rotacionGrados) ? rotacionGrados : 0) * DEG_TO_RAD;

  const altRad = altSegura * DEG_TO_RAD;
  const azRad = azSeguro * DEG_TO_RAD;
  const cosAlt = Math.cos(altRad);
  const sinAlt = Math.sin(altRad);
  const sinAz = Math.sin(azRad);
  const cosAz = Math.cos(azRad);

  // Vector unitario hacia el astro en marco local (x = Este, y = Norte, z = Cenit)
  const px = cosAlt * sinAz;
  const py = cosAlt * cosAz;
  const pz = sinAlt;

  // Base tangente ortonormal (uEste, uNorte) con respaldo seguro en el cenit/nadir
  let uEx = cosAz;
  let uEy = -sinAz;
  const uEz = 0;

  let uNx = -sinAlt * sinAz;
  let uNy = -sinAlt * cosAz;
  let uNz = cosAlt;

  if (Math.abs(cosAlt) < 1e-4) {
    uEx = 1;
    uEy = 0;
    uNx = 0;
    uNy = sinAlt >= 0 ? -1 : 1;
    uNz = 0;
  }

  const cosRot = Math.cos(rotRad);
  const sinRot = Math.sin(rotRad);

  // Base rotada por el ángulo de cámara
  const ex = uEx * cosRot + uNx * sinRot;
  const ey = uEy * cosRot + uNy * sinRot;
  const ez = uEz * cosRot + uNz * sinRot;

  const fx = -uEx * sinRot + uNx * cosRot;
  const fy = -uEy * sinRot + uNy * cosRot;
  const fz = -uEz * sinRot + uNz * cosRot;

  const tx = Math.tan(dxAcotado * DEG_TO_RAD);
  const ty = Math.tan(dyAcotado * DEG_TO_RAD);

  const vx = px + tx * ex + ty * fx;
  const vy = py + tx * ey + ty * fy;
  const vz = pz + tx * ez + ty * fz;

  const norma = Math.hypot(vx, vy, vz);
  if (!(norma > 0)) {
    return { altitud: altSegura, acimut: azSeguro };
  }

  const altitud = Math.asin(clamp(vz / norma, -1, 1)) * (180 / Math.PI);
  const acimut = normalizeDegrees(Math.atan2(vx / norma, vy / norma) * (180 / Math.PI));

  return {
    altitud: Number.isFinite(altitud) ? clamp(altitud, -90, 90) : altSegura,
    acimut: Number.isFinite(acimut) ? acimut : azSeguro,
  };
}

/**
 * Invierte la proyección base de la bóveda (`2d` o `3d`) para convertir un punto lógico base
 * `(xBase, yBase)` en coordenadas horizontales celestes `(altitud, acimut)`.
 * Devuelve `null` si el punto cae fuera del disco/hemisferio visible o si los parámetros no son válidos.
 */
export function desproyectarPuntoBovedaAHorizontal(
  xBase: number,
  yBase: number,
  parametros: ParametrosProyeccionBoveda
): PuntoHorizontal | null {
  if (
    !Number.isFinite(xBase) ||
    !Number.isFinite(yBase) ||
    !Number.isFinite(parametros.radioHorizonte) ||
    parametros.radioHorizonte <= 0
  ) {
    return null;
  }

  const incluirBajoHorizonte = Boolean(parametros.incluirBajoHorizonte);
  const azimutCamaraSeguro = Number.isFinite(parametros.azimutCamaraDeg)
    ? parametros.azimutCamaraDeg
    : 0;

  if (parametros.modo === '2d') {
    const dx = xBase - parametros.centroX;
    const dy = yBase - parametros.centroY;
    const radioPx = Math.hypot(dx, dy);
    if (!incluirBajoHorizonte && radioPx > parametros.radioHorizonte * 1.02) {
      return null;
    }
    const radioAcotado = Math.min(radioPx, parametros.radioHorizonte);
    const divisor = incluirBajoHorizonte ? 180 : 90;
    const altitud = clamp(
      90 - (radioAcotado / parametros.radioHorizonte) * divisor,
      incluirBajoHorizonte ? -90 : 0,
      90
    );
    const azRelDeg = radioPx < 1e-6 ? 0 : Math.atan2(-dx, -dy) * (180 / Math.PI);
    const acimut = normalizeDegrees(azRelDeg + azimutCamaraSeguro);
    return { altitud, acimut };
  }

  const radio3D = parametros.radioHorizonte * FACTOR_RADIO_BOVEDA_3D;
  if (!(radio3D > 0)) return null;

  const baseY = calcularBaseY3D(
    parametros.centroY,
    parametros.radioHorizonte,
    parametros.altitudCamaraDeg
  );
  const u = (xBase - parametros.centroX) / radio3D;
  const v = (baseY - yBase) / radio3D;
  const D = DISTANCIA_CAMARA_BOVEDA_3D;

  const aCoef = 1 + (u * u + v * v) / (D * D);
  const bCoef = -2 * D;
  const cCoef = D * D - 1;
  const discriminante = bCoef * bCoef - 4 * aCoef * cCoef;
  if (discriminante < 0) return null;

  const raiz = Math.sqrt(Math.max(0, discriminante));
  const kCerca = (2 * D - raiz) / (2 * aCoef);
  const kLejos = (2 * D + raiz) / (2 * aCoef);

  const tiltRad = parametros.altitudCamaraDeg * DEG_TO_RAD;
  const cosTilt = Math.cos(tiltRad);
  const sinTilt = Math.sin(tiltRad);

  const evaluarRaiz = (k: number): PuntoHorizontal | null => {
    if (!(k > 0.05)) return null;
    const zRot = D - k;
    const x3 = (u / D) * k;
    const yRot = (v / D) * k;
    const y3 = yRot * cosTilt + zRot * sinTilt;
    const z3 = -yRot * sinTilt + zRot * cosTilt;
    const altitud = clamp(Math.asin(clamp(y3, -1, 1)) * (180 / Math.PI), -90, 90);
    const azRelDeg = Math.atan2(-x3, -z3) * (180 / Math.PI);
    const acimut = normalizeDegrees(azRelDeg + azimutCamaraSeguro);
    return { altitud, acimut };
  };

  const puntoDomoInterior = evaluarRaiz(kLejos);
  const puntoDomoFrente = evaluarRaiz(kCerca);

  if (!incluirBajoHorizonte) {
    const interiorValido = puntoDomoInterior !== null && puntoDomoInterior.altitud >= 0;
    const frenteValido = puntoDomoFrente !== null && puntoDomoFrente.altitud >= 0;
    if (interiorValido) return puntoDomoInterior;
    if (frenteValido) return puntoDomoFrente;
    return null;
  }

  return puntoDomoInterior ?? puntoDomoFrente;
}

import type {
  EvaluacionOcultacionHorizonte,
  IdPresetHorizonte,
  PerfilHorizonteLocal,
  PresetHorizonteLocal,
  PuntoHorizonteLocal,
  ResumenPerfilHorizonte,
} from '../../types/astronomy';

/** Altitud máxima admitida para un obstáculo local sobre el horizonte (grados). */
export const ALTITUD_MAXIMA_HORIZONTE_GRADOS = 75;

const PASO_MUESTREO_HORIZONTE_GRADOS = 5;
const TOTAL_MUESTRAS_HORIZONTE = 360 / PASO_MUESTREO_HORIZONTE_GRADOS; // 72 pasos de 5°
const MAX_ENTRADAS_CACHE_MUESTRAS = 32;
const DEG_A_RAD = Math.PI / 180;

export interface SectorHorizonteCardinal {
  readonly acimutGrados: number;
  readonly etiqueta: string;
  readonly nombreCompleto: string;
}

/** Los 8 sectores cardinales e intercardinales fijos de calibración del horizonte local. */
export const SECTORES_HORIZONTE_CARDINALES: ReadonlyArray<SectorHorizonteCardinal> = [
  { acimutGrados: 0, etiqueta: 'N', nombreCompleto: 'Norte' },
  { acimutGrados: 45, etiqueta: 'NE', nombreCompleto: 'Noreste' },
  { acimutGrados: 90, etiqueta: 'E', nombreCompleto: 'Este' },
  { acimutGrados: 135, etiqueta: 'SE', nombreCompleto: 'Sureste' },
  { acimutGrados: 180, etiqueta: 'S', nombreCompleto: 'Sur' },
  { acimutGrados: 225, etiqueta: 'SO', nombreCompleto: 'Suroeste' },
  { acimutGrados: 270, etiqueta: 'O', nombreCompleto: 'Oeste' },
  { acimutGrados: 315, etiqueta: 'NO', nombreCompleto: 'Noroeste' },
] as const;

const IDS_PRESET_VALIDOS: ReadonlySet<IdPresetHorizonte> = new Set([
  'despejado',
  'campo_abierto',
  'urbano_balcon',
  'azotea_edificios',
  'montana_valle',
  'personalizado',
]);

function crearPuntosCardinales(
  altitudes: readonly [number, number, number, number, number, number, number, number]
): ReadonlyArray<PuntoHorizonteLocal> {
  return SECTORES_HORIZONTE_CARDINALES.map((sector, idx) => ({
    acimutGrados: sector.acimutGrados,
    altitudGrados: altitudes[idx],
  }));
}

/** Presets curados de horizonte local para distintos entornos de observación. */
export const PRESETS_HORIZONTE_LOCAL: ReadonlyArray<PresetHorizonteLocal> = [
  {
    id: 'despejado',
    nombre: 'Despejado',
    descripcion: 'Horizonte astronómico limpio a 0° en los 360° sin obstáculos.',
    puntos: crearPuntosCardinales([0, 0, 0, 0, 0, 0, 0, 0]),
  },
  {
    id: 'campo_abierto',
    nombre: 'Campo abierto',
    descripcion: 'Arboleda y relieve bajo típico de entorno rural (5°–10°).',
    puntos: crearPuntosCardinales([10, 5, 5, 5, 5, 10, 10, 10]),
  },
  {
    id: 'urbano_balcon',
    nombre: 'Balcón urbano',
    descripcion: 'Fachada trasera bloqueada (hasta 65°) y apertura hacia un cuadrante.',
    puntos: crearPuntosCardinales([65, 55, 35, 20, 15, 20, 40, 55]),
  },
  {
    id: 'azotea_edificios',
    nombre: 'Azotea',
    descripcion: 'Bloques urbanos y azoteas cercanas alrededor del observatorio (20°–35°).',
    puntos: crearPuntosCardinales([30, 25, 35, 25, 20, 30, 35, 25]),
  },
  {
    id: 'montana_valle',
    nombre: 'Montaña',
    descripcion: 'Laderas y crestas pronunciadas en un valle de montaña (15°–40°).',
    puntos: crearPuntosCardinales([35, 40, 25, 15, 15, 25, 35, 30]),
  },
] as const;

/** Perfil de horizonte completamente despejado (0° en los 8 sectores cardinales). */
export const PERFIL_HORIZONTE_DESPEJADO: PerfilHorizonteLocal = {
  idPreset: 'despejado',
  puntos: PRESETS_HORIZONTE_LOCAL[0].puntos,
};

const cacheMuestrasHorizonte = new Map<string, ReadonlyArray<PuntoHorizonteLocal>>();

function normalizarCero(valor: number): number {
  return Object.is(valor, -0) || valor === 0 ? 0 : valor;
}

function acotarAltitudHorizonte(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  const clamped = Math.min(ALTITUD_MAXIMA_HORIZONTE_GRADOS, Math.max(0, valor));
  return normalizarCero(clamped);
}

/**
 * Normaliza cualquier ángulo finito en grados al intervalo `[0, 360)`,
 * evitando `-0` y devolviendo `0` ante `NaN` o `±Infinity`.
 */
export function normalizarAcimutGrados(valor: number): number {
  if (!Number.isFinite(valor)) return 0;
  const normalizado = ((valor % 360) + 360) % 360;
  if (normalizado >= 360 || Object.is(normalizado, -0) || normalizado === 0) {
    return 0;
  }
  return normalizado;
}

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esIdPresetValido(valor: unknown): valor is IdPresetHorizonte {
  return typeof valor === 'string' && IDS_PRESET_VALIDOS.has(valor as IdPresetHorizonte);
}

/**
 * Valida y normaliza defensivamente cualquier entrada a un `PerfilHorizonteLocal` íntegro.
 * Nunca lanza errores ante `null`, `undefined`, JSON corrupto, arrays vacíos, puntos
 * desordenados, duplicados ni valores fuera de rango.
 */
export function normalizarPerfilHorizonte(entrada: unknown): PerfilHorizonteLocal {
  if (!esObjetoPlano(entrada) || !Array.isArray(entrada.puntos) || entrada.puntos.length === 0) {
    return {
      idPreset: PERFIL_HORIZONTE_DESPEJADO.idPreset,
      puntos: PERFIL_HORIZONTE_DESPEJADO.puntos.map((p) => ({ ...p })),
    };
  }

  // Deduplica acimuts idénticos de forma determinista conservando el último valor válido
  const porAcimut = new Map<number, PuntoHorizonteLocal>();

  for (const item of entrada.puntos) {
    if (!esObjetoPlano(item)) continue;
    const acimutCrudo = item.acimutGrados;
    const altitudCruda = item.altitudGrados;
    if (typeof acimutCrudo !== 'number' || !Number.isFinite(acimutCrudo)) continue;
    if (typeof altitudCruda !== 'number' || !Number.isFinite(altitudCruda)) continue;

    const acimutGrados = normalizarAcimutGrados(acimutCrudo);
    const altitudGrados = acotarAltitudHorizonte(altitudCruda);
    porAcimut.set(acimutGrados, { acimutGrados, altitudGrados });
  }

  if (porAcimut.size === 0) {
    return {
      idPreset: PERFIL_HORIZONTE_DESPEJADO.idPreset,
      puntos: PERFIL_HORIZONTE_DESPEJADO.puntos.map((p) => ({ ...p })),
    };
  }

  const puntosOrdenados = Array.from(porAcimut.values()).sort(
    (a, b) => a.acimutGrados - b.acimutGrados
  );
  const todosCero = puntosOrdenados.every((p) => p.altitudGrados <= 0);

  let idPreset: IdPresetHorizonte = esIdPresetValido(entrada.idPreset)
    ? entrada.idPreset
    : todosCero
      ? 'despejado'
      : 'personalizado';

  if (idPreset === 'despejado' && !todosCero) {
    idPreset = 'personalizado';
  }

  return {
    idPreset,
    puntos: puntosOrdenados,
  };
}

/**
 * Construye una copia limpia de uno de los presets curados de horizonte local.
 */
export function construirPerfilDesdePreset(
  idPreset: Exclude<IdPresetHorizonte, 'personalizado'>
): PerfilHorizonteLocal {
  const preset = PRESETS_HORIZONTE_LOCAL.find((p) => p.id === idPreset);
  if (!preset) {
    return {
      idPreset: 'despejado',
      puntos: PERFIL_HORIZONTE_DESPEJADO.puntos.map((p) => ({ ...p })),
    };
  }
  return {
    idPreset: preset.id,
    puntos: preset.puntos.map((p) => ({ ...p })),
  };
}

/**
 * Indica si un perfil de horizonte carece de obstrucciones reales (`0°` en todos los puntos).
 */
export function esHorizonteDespejado(perfil?: PerfilHorizonteLocal | null): boolean {
  if (!perfil || !Array.isArray(perfil.puntos) || perfil.puntos.length === 0) {
    return true;
  }
  for (const punto of perfil.puntos) {
    if (
      punto &&
      typeof punto.altitudGrados === 'number' &&
      Number.isFinite(punto.altitudGrados) &&
      punto.altitudGrados > 0
    ) {
      return false;
    }
  }
  return true;
}

function obtenerPuntosOrdenadosSeguros(
  perfil?: PerfilHorizonteLocal | null
): ReadonlyArray<PuntoHorizonteLocal> {
  if (!perfil || !Array.isArray(perfil.puntos) || perfil.puntos.length === 0) {
    return [];
  }

  let ordenadoYValido = true;
  let previoAz = -1;
  for (const p of perfil.puntos) {
    if (
      !p ||
      typeof p.acimutGrados !== 'number' ||
      !Number.isFinite(p.acimutGrados) ||
      typeof p.altitudGrados !== 'number' ||
      !Number.isFinite(p.altitudGrados) ||
      p.acimutGrados < 0 ||
      p.acimutGrados >= 360 ||
      p.altitudGrados < 0 ||
      p.altitudGrados > ALTITUD_MAXIMA_HORIZONTE_GRADOS ||
      p.acimutGrados <= previoAz
    ) {
      ordenadoYValido = false;
      break;
    }
    previoAz = p.acimutGrados;
  }

  if (ordenadoYValido) {
    return perfil.puntos;
  }
  return normalizarPerfilHorizonte(perfil).puntos;
}

/**
 * Interpola linealmente en círculo la altitud del horizonte local para un acimut dado,
 * envolviendo el tramo `p[último] → p[0] + 360°` al cruzar el Norte (`0°`).
 */
export function interpolarAltitudHorizonte(
  acimutGrados: number,
  perfil?: PerfilHorizonteLocal | null
): number {
  const puntos = obtenerPuntosOrdenadosSeguros(perfil);
  if (puntos.length === 0) return 0;
  if (puntos.length === 1) {
    return acotarAltitudHorizonte(puntos[0].altitudGrados);
  }

  const az = normalizarAcimutGrados(acimutGrados);
  const primero = puntos[0];
  const ultimo = puntos[puntos.length - 1];

  // Tramo circular que envuelve el Norte (0° / 360°)
  if (az < primero.acimutGrados || az >= ultimo.acimutGrados) {
    const azInicio = ultimo.acimutGrados;
    const azFin = primero.acimutGrados + 360;
    const azEvaluado = az < primero.acimutGrados ? az + 360 : az;
    const rango = azFin - azInicio;
    const t = rango > 0 ? (azEvaluado - azInicio) / rango : 0;
    const interpolado =
      ultimo.altitudGrados + (primero.altitudGrados - ultimo.altitudGrados) * t;
    return acotarAltitudHorizonte(interpolado);
  }

  for (let i = 0; i < puntos.length - 1; i += 1) {
    const a = puntos[i];
    const b = puntos[i + 1];
    if (az >= a.acimutGrados && az <= b.acimutGrados) {
      const rango = b.acimutGrados - a.acimutGrados;
      const t = rango > 0 ? (az - a.acimutGrados) / rango : 0;
      const interpolado = a.altitudGrados + (b.altitudGrados - a.altitudGrados) * t;
      return acotarAltitudHorizonte(interpolado);
    }
  }

  return acotarAltitudHorizonte(primero.altitudGrados);
}

/**
 * Evalúa si un astro en `(acimutGrados, altitudAstroGrados)` queda oculto tras el
 * horizonte local. En la frontera exacta (`altitudAstroGrados === altitudHorizonteGrados`)
 * el astro se considera visible (`oculto: false`, `margenGrados: 0`).
 */
export function evaluarOcultacionHorizonte(
  acimutGrados: number,
  altitudAstroGrados: number,
  perfil?: PerfilHorizonteLocal | null
): EvaluacionOcultacionHorizonte {
  const acimutNorm = normalizarAcimutGrados(acimutGrados);
  const altAstro = Number.isFinite(altitudAstroGrados) ? altitudAstroGrados : 0;
  const altHorizonte = interpolarAltitudHorizonte(acimutNorm, perfil);
  const margenGrados = normalizarCero(altAstro - altHorizonte);

  return {
    acimutGrados: acimutNorm,
    altitudAstroGrados: normalizarCero(altAstro),
    altitudHorizonteGrados: altHorizonte,
    margenGrados,
    oculto: altAstro < altHorizonte,
  };
}

/**
 * Genera una firma determinista estable para invalidación de cachés LRU y memoización.
 * Devuelve `'despejado'` si todos los puntos están a `0°`.
 */
export function generarFirmaPerfilHorizonte(
  perfil?: PerfilHorizonteLocal | null
): string {
  if (esHorizonteDespejado(perfil)) {
    return 'despejado';
  }
  const normalizado = normalizarPerfilHorizonte(perfil);
  if (normalizado.puntos.every((p) => Math.round(p.altitudGrados) <= 0)) {
    return 'despejado';
  }
  return normalizado.puntos
    .map((p) => `${Math.round(p.acimutGrados)}:${Math.round(p.altitudGrados)}`)
    .join('|');
}

/**
 * Obtiene las 72 muestras cada `5°` del perfil de horizonte (0°..355°) cacheadas
 * por firma determinista para evitar asignaciones por fotograma en Canvas/SVG.
 */
export function obtenerMuestrasHorizonte(
  perfil?: PerfilHorizonteLocal | null
): ReadonlyArray<PuntoHorizonteLocal> {
  const firma = generarFirmaPerfilHorizonte(perfil);
  const existente = cacheMuestrasHorizonte.get(firma);
  if (existente) {
    cacheMuestrasHorizonte.delete(firma);
    cacheMuestrasHorizonte.set(firma, existente);
    return existente;
  }

  const muestras: PuntoHorizonteLocal[] = [];
  if (firma === 'despejado') {
    for (let i = 0; i < TOTAL_MUESTRAS_HORIZONTE; i += 1) {
      muestras.push({ acimutGrados: i * PASO_MUESTREO_HORIZONTE_GRADOS, altitudGrados: 0 });
    }
  } else {
    const normalizado = normalizarPerfilHorizonte(perfil);
    for (let i = 0; i < TOTAL_MUESTRAS_HORIZONTE; i += 1) {
      const az = i * PASO_MUESTREO_HORIZONTE_GRADOS;
      muestras.push({
        acimutGrados: az,
        altitudGrados: interpolarAltitudHorizonte(az, normalizado),
      });
    }
  }

  if (cacheMuestrasHorizonte.size >= MAX_ENTRADAS_CACHE_MUESTRAS) {
    const primeraClave = cacheMuestrasHorizonte.keys().next().value;
    if (typeof primeraClave === 'string') {
      cacheMuestrasHorizonte.delete(primeraClave);
    }
  }
  cacheMuestrasHorizonte.set(firma, muestras);
  return muestras;
}

/**
 * Libera la caché LRU de muestras del perfil de horizonte local.
 */
export function limpiarCacheMuestrasHorizonte(): void {
  cacheMuestrasHorizonte.clear();
}

/**
 * Calcula el porcentaje del hemisferio celeste obstruido (0..100) ponderado por ángulo sólido
 * integrando `sin(altitud)` sobre las 72 direcciones cada `5°`.
 */
export function calcularPorcentajeCieloObstruido(
  perfil?: PerfilHorizonteLocal | null
): number {
  if (esHorizonteDespejado(perfil)) return 0;
  const muestras = obtenerMuestrasHorizonte(perfil);
  if (muestras.length === 0) return 0;

  let sumaSenos = 0;
  for (const muestra of muestras) {
    const alt = acotarAltitudHorizonte(muestra.altitudGrados);
    sumaSenos += Math.sin(alt * DEG_A_RAD);
  }
  const porcentaje = (sumaSenos / muestras.length) * 100;
  if (!Number.isFinite(porcentaje)) return 0;
  return Number(Math.min(100, Math.max(0, porcentaje)).toFixed(1));
}

/**
 * Construye el resumen estadístico y determinista del perfil de horizonte local.
 */
export function resumirPerfilHorizonte(
  perfil?: PerfilHorizonteLocal | null
): ResumenPerfilHorizonte {
  const firma = generarFirmaPerfilHorizonte(perfil);
  if (firma === 'despejado') {
    return {
      esDespejado: true,
      firma: 'despejado',
      altitudMinimaGrados: 0,
      altitudMaximaGrados: 0,
      altitudMediaGrados: 0,
      porcentajeCieloObstruido: 0,
    };
  }

  const muestras = obtenerMuestrasHorizonte(perfil);
  let minima = ALTITUD_MAXIMA_HORIZONTE_GRADOS;
  let maxima = 0;
  let suma = 0;

  for (const muestra of muestras) {
    const alt = acotarAltitudHorizonte(muestra.altitudGrados);
    if (alt < minima) minima = alt;
    if (alt > maxima) maxima = alt;
    suma += alt;
  }

  const media = muestras.length > 0 ? suma / muestras.length : 0;

  return {
    esDespejado: false,
    firma,
    altitudMinimaGrados: Number(minima.toFixed(1)),
    altitudMaximaGrados: Number(maxima.toFixed(1)),
    altitudMediaGrados: Number(media.toFixed(1)),
    porcentajeCieloObstruido: calcularPorcentajeCieloObstruido(perfil),
  };
}

/**
 * Rota circularmente todos los acimuts del perfil en `desplazamientoGrados` (ej. `±45°`),
 * normalizando a `[0, 360)` y manteniendo el orden ascendente.
 */
export function rotarPerfilHorizonte(
  perfil: PerfilHorizonteLocal,
  desplazamientoGrados: number
): PerfilHorizonteLocal {
  const normalizado = normalizarPerfilHorizonte(perfil);
  const delta = Number.isFinite(desplazamientoGrados) ? desplazamientoGrados : 0;

  const puntosRotados = normalizado.puntos
    .map((p) => ({
      acimutGrados: normalizarAcimutGrados(p.acimutGrados + delta),
      altitudGrados: p.altitudGrados,
    }))
    .sort((a, b) => a.acimutGrados - b.acimutGrados);

  const esDespejado = puntosRotados.every((p) => p.altitudGrados <= 0);
  return {
    idPreset: esDespejado ? 'despejado' : 'personalizado',
    puntos: puntosRotados,
  };
}

/**
 * Actualiza (o inserta) la altitud de un sector específico en el perfil de horizonte,
 * devolviendo un nuevo perfil inmutable, validado y ordenado.
 */
export function actualizarSectorHorizonte(
  perfil: PerfilHorizonteLocal,
  acimutGrados: number,
  altitudGrados: number
): PerfilHorizonteLocal {
  const normalizado = normalizarPerfilHorizonte(perfil);
  const acimutNorm = normalizarAcimutGrados(acimutGrados);
  const altitudSegura = acotarAltitudHorizonte(altitudGrados);

  const mapa = new Map<number, PuntoHorizonteLocal>();
  for (const p of normalizado.puntos) {
    mapa.set(p.acimutGrados, { ...p });
  }
  mapa.set(acimutNorm, {
    acimutGrados: acimutNorm,
    altitudGrados: altitudSegura,
  });

  const puntos = Array.from(mapa.values()).sort((a, b) => a.acimutGrados - b.acimutGrados);
  const esDespejado = puntos.every((p) => p.altitudGrados <= 0);

  return {
    idPreset: esDespejado ? 'despejado' : 'personalizado',
    puntos,
  };
}

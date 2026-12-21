/**
 * Motor Cinético Nativo SSOT (0 dependencias externas).
 * Centraliza curvas geométricas de precisión, cálculo de retrasos escalonados
 * (lineal y radial) y detección defensiva de movimiento reducido.
 */

export type CurvaCinetica = 'resorte_preciso' | 'desaceleracion_orbital' | 'lineal_calibrada';

export interface OpcionesEscalonado {
  /** Índice del elemento dentro de la rejilla o lista */
  indice: number;
  /** Retraso base entre elementos en milisegundos (por defecto 45 ms) */
  pasoMs?: number;
  /** Retraso máximo acotado para evitar esperas largas (por defecto 360 ms) */
  maximoMs?: number;
  /** Desfase inicial antes del primer elemento en milisegundos (por defecto 0) */
  inicioMs?: number;
}

export interface ConfiguracionEscalonadoRadial {
  indice: number;
  totalColumnas: number;
  totalFilas: number;
  pasoMs?: number;
  maximoMs?: number;
}

export const PASO_ESCALONADO_DEFECTO_MS = 45;
export const MAXIMO_ESCALONADO_DEFECTO_MS = 360;

/** Curvas cubic-bezier calibradas con precisión geométrica sin rebote excesivo. */
export const CURVAS_CINETICAS: Readonly<Record<CurvaCinetica, string>> = {
  resorte_preciso: 'cubic-bezier(0.16, 1, 0.3, 1)',
  desaceleracion_orbital: 'cubic-bezier(0.22, 1, 0.36, 1)',
  lineal_calibrada: 'cubic-bezier(0.4, 0, 0.2, 1)',
} as const;

function sanitizarNoNegativo(valor: number | undefined, defecto: number): number {
  if (valor === undefined || !Number.isFinite(valor)) {
    return defecto;
  }
  return Math.max(0, valor);
}

/**
 * Calcula un retraso escalonado lineal en milisegundos, siempre finito,
 * no negativo (`>= 0`) y acotado a `maximoMs`.
 */
export function calcularRetrasoEscalonado(opciones: Readonly<OpcionesEscalonado>): number {
  const indiceSeguro = Number.isFinite(opciones.indice)
    ? Math.max(0, Math.floor(opciones.indice))
    : 0;
  const pasoSeguro = sanitizarNoNegativo(opciones.pasoMs, PASO_ESCALONADO_DEFECTO_MS);
  const maximoSeguro = sanitizarNoNegativo(opciones.maximoMs, MAXIMO_ESCALONADO_DEFECTO_MS);
  const inicioSeguro = sanitizarNoNegativo(opciones.inicioMs, 0);

  const retrasoBruto = inicioSeguro + indiceSeguro * pasoSeguro;
  if (!Number.isFinite(retrasoBruto)) {
    return Math.round(maximoSeguro);
  }

  return Math.round(Math.min(maximoSeguro, Math.max(0, retrasoBruto)));
}

/**
 * Calcula un retraso escalonado radial a partir de la distancia euclidiana
 * desde el centro geométrico de una rejilla (`totalColumnas × totalFilas`),
 * acotado a `maximoMs`.
 */
export function calcularRetrasoRadial(config: Readonly<ConfiguracionEscalonadoRadial>): number {
  const columnas = Number.isFinite(config.totalColumnas)
    ? Math.max(1, Math.floor(config.totalColumnas))
    : 1;
  const filas = Number.isFinite(config.totalFilas)
    ? Math.max(1, Math.floor(config.totalFilas))
    : 1;
  const totalCeldas = columnas * filas;
  const indiceSeguro = Number.isFinite(config.indice)
    ? Math.max(0, Math.min(totalCeldas - 1, Math.floor(config.indice)))
    : 0;

  const pasoSeguro = sanitizarNoNegativo(config.pasoMs, PASO_ESCALONADO_DEFECTO_MS);
  const maximoSeguro = sanitizarNoNegativo(config.maximoMs, MAXIMO_ESCALONADO_DEFECTO_MS);

  const columna = indiceSeguro % columnas;
  const fila = Math.floor(indiceSeguro / columnas);
  const centroColumna = (columnas - 1) / 2;
  const centroFila = (filas - 1) / 2;

  const distancia = Math.hypot(columna - centroColumna, fila - centroFila);
  const retrasoBruto = distancia * pasoSeguro;

  if (!Number.isFinite(retrasoBruto)) {
    return Math.round(maximoSeguro);
  }

  return Math.round(Math.min(maximoSeguro, Math.max(0, retrasoBruto)));
}

/**
 * Detecta de forma defensiva si el usuario solicita movimiento reducido
 * (`prefers-reduced-motion: reduce`), seguro en SSR y entornos jsdom.
 */
export function detectarMovimientoReducido(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  try {
    const consulta = window.matchMedia('(prefers-reduced-motion: reduce)');
    return Boolean(consulta?.matches);
  } catch {
    return false;
  }
}

import type { SateliteCatalogoSSOT } from '../types/astronomy';

/**
 * Época de referencia base (UTC) para la propagación orbital offline de los satélites
 * artificiales más brillantes observables a simple vista.
 */
const EPOCA_REFERENCIA_SATELITES_MS = Date.UTC(2026, 0, 1, 0, 0, 0, 0);

/**
 * Catálogo SSOT de los 4 objetos artificiales más brillantes y frecuentes a simple vista:
 * EEI (Estación Espacial Internacional), Estación Tiangong, Telescopio Espacial Hubble y NOAA-19.
 */
export const CATALOGO_SATELITES_BRILLANTES: readonly SateliteCatalogoSSOT[] = [
  {
    id: 'iss',
    nombre: 'EEI (Estación Espacial Internacional)',
    codigoNorad: '25544',
    categoria: 'estacion_espacial',
    altitudMediaKm: 420,
    inclinacionDeg: 51.64,
    periodoMinutos: 92.9,
    magnitudBase: -3.2,
    raanReferenciaDeg: 215.4,
    anomaliaMediaReferenciaDeg: 38.0,
    epocaReferenciaMs: EPOCA_REFERENCIA_SATELITES_MS,
  },
  {
    id: 'tiangong',
    nombre: 'Estación Tiangong',
    codigoNorad: '48274',
    categoria: 'estacion_espacial',
    altitudMediaKm: 390,
    inclinacionDeg: 41.47,
    periodoMinutos: 92.3,
    magnitudBase: -1.8,
    raanReferenciaDeg: 142.8,
    anomaliaMediaReferenciaDeg: 164.5,
    epocaReferenciaMs: EPOCA_REFERENCIA_SATELITES_MS,
  },
  {
    id: 'hubble',
    nombre: 'Telescopio Espacial Hubble',
    codigoNorad: '20580',
    categoria: 'telescopio',
    altitudMediaKm: 535,
    inclinacionDeg: 28.47,
    periodoMinutos: 95.4,
    magnitudBase: 1.5,
    raanReferenciaDeg: 68.2,
    anomaliaMediaReferenciaDeg: 282.0,
    epocaReferenciaMs: EPOCA_REFERENCIA_SATELITES_MS,
  },
  {
    id: 'noaa-19',
    nombre: 'NOAA-19',
    codigoNorad: '33591',
    categoria: 'satelite_brillante',
    altitudMediaKm: 855,
    inclinacionDeg: 98.7,
    periodoMinutos: 102.1,
    magnitudBase: 2.2,
    raanReferenciaDeg: 18.6,
    anomaliaMediaReferenciaDeg: 112.0,
    epocaReferenciaMs: EPOCA_REFERENCIA_SATELITES_MS,
  },
] as const;

/** Devuelve una etiqueta corta y legible para el lienzo `<canvas>` de cada satélite del catálogo. */
export function obtenerEtiquetaCortaSatelite(sateliteId: string, nombreCompleto: string): string {
  if (sateliteId === 'iss') return 'EEI';
  if (sateliteId === 'tiangong') return 'Tiangong';
  if (sateliteId === 'hubble') return 'Hubble';
  if (sateliteId === 'noaa-19') return 'NOAA-19';
  return nombreCompleto.split(' ')[0] || nombreCompleto;
}

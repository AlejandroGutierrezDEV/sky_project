import * as Astronomy from 'astronomy-engine';
import { LLUVIAS_ESTRELLAS } from '../../data/meteorShowers';
import type {
  LluviaAnual,
  ResultadoTasaHorariaReal,
  Ubicacion,
} from '../../types/astronomy';
import {
  crearFechaUTCDesdeCivil,
  normalizarZonaHoraria,
  obtenerComponentesDiaCivil,
} from '../lunarCalculations';

/** Índice poblacional estándar de meteoros (r ≈ 2.5) usado para corregir el THZ por magnitud límite. */
export const INDICE_POBLACIONAL_ESTANDAR = 2.5;

/** Magnitud límite cenital de referencia en la definición del THZ (ZHR) de la IMO. */
export const MAGNITUD_REFERENCIA_THZ = 6.5;

/** Umbral máximo de nubosidad (%) a partir del cual se considera imposible observar meteoros. */
export const UMBRAL_NUBOSIDAD_MAXIMA_PCT = 90;

const MS_POR_DIA = 86_400_000;

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function esEntradaValida(lluvia: LluviaAnual, fecha: Date, ubicacion: Ubicacion): boolean {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return false;
  if (
    !Number.isFinite(ubicacion.latitud) ||
    ubicacion.latitud < -90 ||
    ubicacion.latitud > 90
  ) {
    return false;
  }
  if (
    !Number.isFinite(ubicacion.longitud) ||
    ubicacion.longitud < -180 ||
    ubicacion.longitud > 180
  ) {
    return false;
  }
  if (!Number.isFinite(ubicacion.altitud)) return false;
  if (!Number.isFinite(lluvia.raRadiante) || !Number.isFinite(lluvia.decRadiante)) {
    return false;
  }
  return true;
}

/**
 * Proyecta las coordenadas ecuatoriales J2000 de un radiante a su altitud local (grados)
 * aplicando precesión a la fecha y refracción atmosférica estándar con `astronomy-engine`.
 */
export function calcularAltitudRadiante(
  raJ2000Horas: number,
  decJ2000Grados: number,
  fecha: Date,
  ubicacion: Ubicacion
): number {
  const observador = new Astronomy.Observer(
    ubicacion.latitud,
    ubicacion.longitud,
    ubicacion.altitud
  );

  // Precesión exacta de época J2000 (EQJ) a ecuador de la fecha (EQD)
  const rotacionEqjEqd = Astronomy.Rotation_EQJ_EQD(fecha);
  const esferaJ2000 = new Astronomy.Spherical(decJ2000Grados, raJ2000Horas * 15, 1);
  const vectorJ2000 = Astronomy.VectorFromSphere(esferaJ2000, fecha);
  const vectorFecha = Astronomy.RotateVector(rotacionEqjEqd, vectorJ2000);
  const ecuatorialFecha = Astronomy.EquatorFromVector(vectorFecha);

  const horizontal = Astronomy.Horizon(
    fecha,
    observador,
    ecuatorialFecha.ra,
    ecuatorialFecha.dec,
    'normal'
  );

  return horizontal.altitude;
}

/**
 * Calcula la tasa horaria observable real (ZHR efectivo) para una lluvia de meteoros
 * en una fecha, ubicación, magnitud límite visible (Bortle + Luna) y nubosidad dadas.
 *
 * Aplica:
 * - Factor geométrico de elevación del radiante: `sin(h)` para `h > 0°`, `0` si `h <= 0°`.
 * - Penalización por magnitud límite visible: `r^(LM - 6.5)` con `r = 2.5` (acotado a `[0, 1]`).
 * - Atenuación por nubosidad: `1 - nubes / 100`, o `0` si la nubosidad supera el 90%.
 */
export function calcularTasaMeteorosObservable(
  lluvia: LluviaAnual,
  fecha: Date,
  ubicacion: Ubicacion,
  magnitudLimiteVisible: number,
  nubesPct: number
): ResultadoTasaHorariaReal {
  const zhrNominal = Number.isFinite(lluvia.thz) ? Math.max(0, lluvia.thz) : 0;

  if (!esEntradaValida(lluvia, fecha, ubicacion)) {
    return {
      zhrNominal,
      tasaEstimadaHora: 0,
      altitudRadianteGrados: -90,
      factorVisibilidad: 0,
    };
  }

  const altitudReal = calcularAltitudRadiante(
    lluvia.raRadiante,
    lluvia.decRadiante,
    fecha,
    ubicacion
  );
  const altitudRadianteGrados = Number(altitudReal.toFixed(1));

  const nubes = Number.isFinite(nubesPct) ? acotar(nubesPct, 0, 100) : 0;
  const lm = Number.isFinite(magnitudLimiteVisible)
    ? acotar(magnitudLimiteVisible, 0, 8.5)
    : MAGNITUD_REFERENCIA_THZ;

  if (altitudReal <= 0 || nubes > UMBRAL_NUBOSIDAD_MAXIMA_PCT || zhrNominal === 0) {
    return {
      zhrNominal,
      tasaEstimadaHora: 0,
      altitudRadianteGrados,
      factorVisibilidad: 0,
    };
  }

  const factorElevacion = acotar(Math.sin((altitudReal * Math.PI) / 180), 0, 1);
  const factorMagnitud = acotar(
    Math.pow(INDICE_POBLACIONAL_ESTANDAR, lm - MAGNITUD_REFERENCIA_THZ),
    0,
    1
  );
  const factorNubes = acotar(1 - nubes / 100, 0, 1);

  const factorCompuesto = acotar(factorElevacion * factorMagnitud * factorNubes, 0, 1);
  const factorVisibilidad = Number(factorCompuesto.toFixed(3));
  const tasaEstimadaHora = Number((zhrNominal * factorCompuesto).toFixed(1));

  return {
    zhrNominal,
    tasaEstimadaHora,
    altitudRadianteGrados,
    factorVisibilidad,
  };
}

export function obtenerLluviaPorId(id: string | null | undefined): LluviaAnual | null {
  if (!id) return null;
  return LLUVIAS_ESTRELLAS.find((lluvia) => lluvia.id === id) ?? null;
}

export interface LluviaCercanaResultado {
  lluvia: LluviaAnual;
  diasHastaPico: number;
}

/**
 * Encuentra la lluvia de estrellas más cercana en el calendario (pasada reciente o próxima)
 * evaluada en la zona horaria IANA del observatorio.
 */
export function seleccionarLluviaMasCercana(
  fecha: Date,
  timezone?: string
): LluviaCercanaResultado {
  const fechaValida =
    fecha instanceof Date && !Number.isNaN(fecha.getTime()) ? fecha : new Date();
  const tzSegura = normalizarZonaHoraria(timezone);
  const { anio, mes, dia } = obtenerComponentesDiaCivil(fechaValida, tzSegura);
  const referenciaMs = Date.UTC(anio, mes - 1, dia);

  let mejorLluvia: LluviaAnual = LLUVIAS_ESTRELLAS[0];
  let menorDistancia = Number.POSITIVE_INFINITY;
  let diasFirmadosMejor = 0;

  for (const lluvia of LLUVIAS_ESTRELLAS) {
    const candidatosAnio = [anio - 1, anio, anio + 1];
    for (const anioCandidato of candidatosAnio) {
      const picoUtc = crearFechaUTCDesdeCivil(
        anioCandidato,
        lluvia.mesPico,
        lluvia.diaPico,
        23,
        30,
        tzSegura
      );
      const compPico = obtenerComponentesDiaCivil(picoUtc, tzSegura);
      const picoMs = Date.UTC(compPico.anio, compPico.mes - 1, compPico.dia);
      const diasFirmados = Math.round((picoMs - referenciaMs) / MS_POR_DIA);
      const distancia = Math.abs(diasFirmados);

      if (
        distancia < menorDistancia ||
        (distancia === menorDistancia && diasFirmados >= 0 && diasFirmadosMejor < 0)
      ) {
        menorDistancia = distancia;
        mejorLluvia = lluvia;
        diasFirmadosMejor = diasFirmados;
      }
    }
  }

  return {
    lluvia: mejorLluvia,
    diasHastaPico: diasFirmadosMejor,
  };
}

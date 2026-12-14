import { useCallback, useMemo, useState } from 'react';
import { calcularConstelaciones } from '../core/skyCalculator';
import { CATALOGO_ESTRELLAS } from '../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../data/messier110';
import type { ClaveDiaCivil, ConstelacionCalculada, Ubicacion } from '../types/astronomy';
import {
  normalizarZonaHoraria,
  obtenerFechaReferenciaDiaCivil,
} from '../utils/lunarCalculations';

const GRADOS_A_RADIANES = Math.PI / 180;

/** Altitud mínima sobre el horizonte (°) para incluir una constelación en el tour nocturno. */
export const ALTITUD_MINIMA_TOUR_DEG = 16;

/** Límites del número de constelaciones recomendadas en un recorrido guiado. */
export const MINIMO_PASOS_TOUR = 6;
export const MAXIMO_PASOS_TOUR = 8;
export const PASOS_TOUR_POR_DEFECTO = 7;

interface MetricasProminenciaConstelacion {
  puntajeEstelar: number;
  cantidadMessier: number;
  tieneMessierBrillante: boolean;
}

let cacheProminenciaConstelaciones: Map<string, MetricasProminenciaConstelacion> | null = null;

function extraerCodigoIAUDesdeIdEstrella(idEstrella: string): string | null {
  const partes = idEstrella.trim().split(/\s+/);
  const sufijo = partes[partes.length - 1] ?? '';
  return /^[A-Za-z]{3}$/.test(sufijo) ? sufijo.toUpperCase() : null;
}

function obtenerIndiceProminencia(): ReadonlyMap<string, MetricasProminenciaConstelacion> {
  if (cacheProminenciaConstelaciones) {
    return cacheProminenciaConstelaciones;
  }

  const mapa = new Map<string, MetricasProminenciaConstelacion>();
  const obtenerOCrear = (codigo: string): MetricasProminenciaConstelacion => {
    let actual = mapa.get(codigo);
    if (!actual) {
      actual = {
        puntajeEstelar: 0,
        cantidadMessier: 0,
        tieneMessierBrillante: false,
      };
      mapa.set(codigo, actual);
    }
    return actual;
  };

  for (const estrella of CATALOGO_ESTRELLAS) {
    const codigo = extraerCodigoIAUDesdeIdEstrella(estrella.id);
    if (!codigo) continue;
    const metrica = obtenerOCrear(codigo);
    const aporteBrillo = Math.max(0.2, 4.2 - estrella.magnitud);
    const bonoPrimeraMag = estrella.magnitud <= 1.5 ? 6.0 : estrella.magnitud <= 2.5 ? 2.4 : 0;
    const bonoNombre = estrella.nombre ? 0.5 : 0;
    metrica.puntajeEstelar += aporteBrillo + bonoPrimeraMag + bonoNombre;
  }

  for (const messier of CATALOGO_MESSIER) {
    const codigo = messier.constelacionIAU.toUpperCase();
    const metrica = obtenerOCrear(codigo);
    metrica.cantidadMessier += 1;
    if (messier.magnitud <= 6.5) {
      metrica.tieneMessierBrillante = true;
    }
  }

  cacheProminenciaConstelaciones = mapa;
  return mapa;
}

/**
 * Calcula la componente horizontal Este-Oeste sobre la esfera celeste:
 * `-1` corresponde al Oeste exacto (se pone antes) y `+1` al Este exacto (culmina más tarde).
 */
export function calcularComponenteOesteAEste(altitudDeg: number, acimutDeg: number): number {
  const altRad = altitudDeg * GRADOS_A_RADIANES;
  const azRad = acimutDeg * GRADOS_A_RADIANES;
  return Math.cos(altRad) * Math.sin(azRad);
}

/**
 * Extrae la hora local entera `[0..23]` de un instante en una zona horaria IANA explícita
 * sin depender nunca de la zona horaria del navegador.
 */
export function obtenerHoraLocalEnZona(fecha: Date, timezone: string): number {
  const fechaValida = fecha instanceof Date && !Number.isNaN(fecha.getTime()) ? fecha : new Date();
  const tzSegura = normalizarZonaHoraria(timezone);
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: tzSegura,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(fechaValida);

  const parteHora = partes.find((p) => p.type === 'hour');
  const hora = parteHora ? Number(parteHora.value) : 22;
  if (!Number.isFinite(hora)) return 22;
  return hora === 24 ? 0 : Math.max(0, Math.min(23, Math.trunc(hora)));
}

function calcularProminenciaConstelacion(constelacion: ConstelacionCalculada): number {
  const indice = obtenerIndiceProminencia();
  const metrica = indice.get(constelacion.codigo.toUpperCase());

  const puntajeEstelar = metrica ? Math.min(48, metrica.puntajeEstelar) : 0;
  const puntajeMessier = metrica
    ? Math.min(5, metrica.cantidadMessier) * 1.6 + (metrica.tieneMessierBrillante ? 2.6 : 0)
    : 0;
  const puntajeAsterismo = Math.min(10, constelacion.segmentos.length) * 0.5;
  const bonoAltitud =
    constelacion.centroAltitud >= 25 && constelacion.centroAltitud <= 82
      ? 3.0
      : constelacion.centroAltitud >= 20
        ? 1.5
        : 0;

  return puntajeEstelar + puntajeMessier + puntajeAsterismo + bonoAltitud;
}

/**
 * Filtra las constelaciones visibles sobre `ALTITUD_MINIMA_TOUR_DEG` (`16°`),
 * elige las 6–8 más prominentes y las ordena de Oeste a Este para observar primero
 * las que se ponen antes y continuar hacia las que culminan más tarde.
 */
export function seleccionarConstelacionesTour(
  constelaciones: readonly ConstelacionCalculada[],
  maxPasos = PASOS_TOUR_POR_DEFECTO
): ConstelacionCalculada[] {
  const limite = Number.isFinite(maxPasos)
    ? Math.max(MINIMO_PASOS_TOUR, Math.min(MAXIMO_PASOS_TOUR, Math.trunc(maxPasos)))
    : PASOS_TOUR_POR_DEFECTO;

  const candidatas = constelaciones
    .filter(
      (c) =>
        Number.isFinite(c.centroAltitud) &&
        Number.isFinite(c.centroAcimut) &&
        c.centroAltitud >= ALTITUD_MINIMA_TOUR_DEG &&
        c.segmentos.length > 0
    )
    .map((constelacion) => ({
      constelacion,
      prominencia: calcularProminenciaConstelacion(constelacion),
    }))
    .sort((a, b) => {
      if (b.prominencia !== a.prominencia) return b.prominencia - a.prominencia;
      return b.constelacion.centroAltitud - a.constelacion.centroAltitud;
    })
    .slice(0, limite)
    .map((item) => item.constelacion);

  return candidatas.sort((a, b) => {
    const compA = calcularComponenteOesteAEste(a.centroAltitud, a.centroAcimut);
    const compB = calcularComponenteOesteAEste(b.centroAltitud, b.centroAcimut);
    if (Math.abs(compA - compB) > 1e-4) return compA - compB;
    return a.codigo.localeCompare(b.codigo);
  });
}

export interface OpcionesTourConstelaciones {
  claveDiaCivil: ClaveDiaCivil;
  ubicacion: Ubicacion;
  /** Hora local entera `[0..23]` en la zona horaria IANA del observatorio (por defecto 22). */
  horaLocalReferencia?: number;
  /** Número objetivo de constelaciones (acotado entre 6 y 8, por defecto 7). */
  maxPasos?: number;
  /** Constelaciones ya proyectadas en la sesión (evita recalcular `astronomy-engine` al montar). */
  constelacionesIniciales?: readonly ConstelacionCalculada[];
}

const LIMITE_CACHE_TOUR = 24;
const cacheSecuenciaTour = new Map<string, readonly ConstelacionCalculada[]>();

function guardarEnCacheTour(
  clave: string,
  secuencia: readonly ConstelacionCalculada[]
): void {
  if (cacheSecuenciaTour.size >= LIMITE_CACHE_TOUR) {
    const primeraClave = cacheSecuenciaTour.keys().next().value;
    if (typeof primeraClave === 'string') {
      cacheSecuenciaTour.delete(primeraClave);
    }
  }
  cacheSecuenciaTour.set(clave, secuencia);
}

export interface ResultadoTourConstelaciones {
  activo: boolean;
  constelaciones: readonly ConstelacionCalculada[];
  indiceActivo: number;
  totalPasos: number;
  constelacionActual: ConstelacionCalculada | null;
  iniciarTour: () => ConstelacionCalculada | null;
  cerrarTour: () => void;
  siguientePaso: () => ConstelacionCalculada | null;
  pasoAnterior: () => ConstelacionCalculada | null;
  irAPaso: (indice: number) => ConstelacionCalculada | null;
}

/**
 * Hook de gestión del modo "Tour de Esta Noche":
 * calcula y memoiza por `claveDiaCivil`, ubicación y hora de referencia de la sesión
 * la secuencia ordenada de 6 a 8 constelaciones más prominentes visibles (`alt >= 16°`)
 * de Oeste a Este, sin recalcular en cada fotograma ni durante el Time-Lapse.
 */
export function useTourConstelaciones({
  claveDiaCivil,
  ubicacion,
  horaLocalReferencia = 22,
  maxPasos = PASOS_TOUR_POR_DEFECTO,
  constelacionesIniciales,
}: OpcionesTourConstelaciones): ResultadoTourConstelaciones {
  const [activo, setActivo] = useState(false);
  const [indiceSolicitado, setIndiceSolicitado] = useState(0);

  const zonaHoraria = normalizarZonaHoraria(
    ubicacion.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );
  const horaLocalSegura = Number.isFinite(horaLocalReferencia)
    ? Math.max(0, Math.min(23, Math.trunc(horaLocalReferencia)))
    : 22;
  const latitud = ubicacion.latitud;
  const longitud = ubicacion.longitud;
  const altitud = ubicacion.altitud;

  const claveCache = `${claveDiaCivil}|${latitud.toFixed(2)}|${longitud.toFixed(2)}|${Math.round(
    altitud
  )}|${zonaHoraria}|${horaLocalSegura}|${maxPasos}`;

  // Congela la referencia inicial de la sesión ligada a su clave inicial (día civil + ubicación)
  const [instantaneaInicial] = useState<{
    clave: string;
    constelaciones: readonly ConstelacionCalculada[] | undefined;
  }>(() => ({
    clave: claveCache,
    constelaciones: constelacionesIniciales,
  }));

  const constelaciones = useMemo<readonly ConstelacionCalculada[]>(() => {
    const enCache = cacheSecuenciaTour.get(claveCache);
    if (enCache) {
      return enCache;
    }

    if (
      instantaneaInicial.clave === claveCache &&
      instantaneaInicial.constelaciones &&
      instantaneaInicial.constelaciones.length >= 60
    ) {
      const seleccionadas = seleccionarConstelacionesTour(
        instantaneaInicial.constelaciones,
        maxPasos
      );
      guardarEnCacheTour(claveCache, seleccionadas);
      return seleccionadas;
    }

    const fechaAncla = obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHoraria, horaLocalSegura);
    const ubicacionCalculo: Ubicacion = {
      latitud,
      longitud,
      altitud,
      nombre: '',
      timezone: zonaHoraria,
    };
    const calculadas = calcularConstelaciones(fechaAncla, ubicacionCalculo);
    const seleccionadas = seleccionarConstelacionesTour(calculadas, maxPasos);
    guardarEnCacheTour(claveCache, seleccionadas);
    return seleccionadas;
  }, [
    claveCache,
    claveDiaCivil,
    latitud,
    longitud,
    altitud,
    zonaHoraria,
    horaLocalSegura,
    maxPasos,
    instantaneaInicial,
  ]);

  const totalPasos = constelaciones.length;
  const indiceActivo =
    totalPasos === 0 ? 0 : Math.max(0, Math.min(totalPasos - 1, indiceSolicitado));
  const constelacionActual = activo && totalPasos > 0 ? constelaciones[indiceActivo] ?? null : null;

  const iniciarTour = useCallback((): ConstelacionCalculada | null => {
    if (constelaciones.length === 0) return null;
    setIndiceSolicitado(0);
    setActivo(true);
    return constelaciones[0] ?? null;
  }, [constelaciones]);

  const cerrarTour = useCallback(() => {
    setActivo(false);
  }, []);

  const irAPaso = useCallback(
    (indice: number): ConstelacionCalculada | null => {
      if (constelaciones.length === 0) return null;
      const acotado = Math.max(0, Math.min(constelaciones.length - 1, Math.trunc(indice)));
      setIndiceSolicitado(acotado);
      setActivo(true);
      return constelaciones[acotado] ?? null;
    },
    [constelaciones]
  );

  const siguientePaso = useCallback((): ConstelacionCalculada | null => {
    if (constelaciones.length === 0) return null;
    const siguiente = Math.min(constelaciones.length - 1, indiceActivo + 1);
    setIndiceSolicitado(siguiente);
    setActivo(true);
    return constelaciones[siguiente] ?? null;
  }, [constelaciones, indiceActivo]);

  const pasoAnterior = useCallback((): ConstelacionCalculada | null => {
    if (constelaciones.length === 0) return null;
    const anterior = Math.max(0, indiceActivo - 1);
    setIndiceSolicitado(anterior);
    setActivo(true);
    return constelaciones[anterior] ?? null;
  }, [constelaciones, indiceActivo]);

  return {
    activo: activo && totalPasos > 0,
    constelaciones,
    indiceActivo,
    totalPasos,
    constelacionActual,
    iniciarTour,
    cerrarTour,
    siguientePaso,
    pasoAnterior,
    irAPaso,
  };
}

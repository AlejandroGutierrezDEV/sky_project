import * as Astronomy from 'astronomy-engine';
import { CATALOGO_SATELITES_BRILLANTES } from '../../data/satelitesBrillantes';
import type {
  ClaveDiaCivil,
  PasoVisibleSatelite,
  PuntoTrayectoriaSatelite,
  SateliteCatalogoSSOT,
} from '../../types/astronomy';
import {
  formatearHoraEnZona,
  normalizarZonaHoraria,
  obtenerFechaReferenciaDiaCivil,
} from '../lunarCalculations';
import { normalizeDegrees } from '../skyProjection';

const DEG_TO_RAD = Math.PI / 180;
const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 3_600_000;

/** Radio medio terrestre (km) usado para el modelo orbital y el cono de sombra terrestre. */
export const RADIO_TIERRA_KM = 6371.0;
const RADIO_ECUATORIAL_TIERRA_KM = 6378.137;
/** Armónico zonal J2 terrestre para la regresión nodal realista de órbitas LEO. */
const COEFICIENTE_J2_TIERRA = 1.08262668e-3;

/** Umbral máximo de altitud solar del observador para visibilidad (crepúsculo civil o noche). */
export const ALTITUD_SOL_MAX_OBSERVADOR_DEG = -6;
/** Altitud máxima mínima exigida en culminación para considerar un pase observable destacado. */
export const ALTITUD_MINIMA_PASE_SATELITE_DEG = 15;

const PASO_EXPLORACION_GRUESA_MS = 60_000;
const PASO_EXPLORACION_DIURNA_MS = 300_000;
const UMBRAL_SALTO_DIURNO_SOL_DEG = -3;
const INTERVALO_RECALCULO_SOL_GEOCENTRICO_MS = 600_000;
/** Seno de -3.7°: margen geométrico conservador (> oblatura WGS84 + refracción) para prefiltrar horizonte. */
const SENO_MARGEN_HORIZONTE_PREFILTRO = -0.065;
const PASO_MUESTREO_FINO_MS = 10_000;
const MARGEN_REFINAMIENTO_MS = 90_000;
const VENTANA_HORAS_DEFECTO = 24;
const LIMITE_CACHE_PASOS_SATELITES = 24;

const cachePasosSatelites = new Map<string, readonly PasoVisibleSatelite[]>();

function guardarEnCachePasosSatelites(
  clave: string,
  pasos: readonly PasoVisibleSatelite[]
): void {
  if (cachePasosSatelites.size >= LIMITE_CACHE_PASOS_SATELITES) {
    const primeraClave = cachePasosSatelites.keys().next().value;
    if (typeof primeraClave === 'string') {
      cachePasosSatelites.delete(primeraClave);
    }
  }
  cachePasosSatelites.set(clave, pasos);
}

export interface Vector3DKm {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface EstadoSateliteInstante {
  timestampMs: number;
  azimutDeg: number;
  altitudDeg: number;
  altitudSolDeg: number;
  iluminadoPorSol: boolean;
  distanciaKm: number;
  visible: boolean;
}

export interface OpcionesPasosSatelites {
  latitud: number;
  longitud: number;
  altitudMetros?: number;
  claveDiaCivil: ClaveDiaCivil;
  timezone: string;
  catalogo?: readonly SateliteCatalogoSSOT[];
  altitudMinimaDeg?: number;
  ventanaHoras?: number;
}

function diferenciaAngularCorta(origenDeg: number, destinoDeg: number): number {
  return ((((destinoDeg - origenDeg) % 360) + 540) % 360) - 180;
}

/**
 * Calcula la posición geocéntrica del satélite en kilómetros dentro del marco ecuatorial
 * verdadero de la fecha (EQD), incorporando el movimiento medio y la regresión nodal J2.
 */
export function calcularPosicionSateliteGeocenKm(
  satelite: SateliteCatalogoSSOT,
  timestampMs: number
): Vector3DKm {
  const radioOrbitalKm = RADIO_TIERRA_KM + satelite.altitudMediaKm;
  const deltaMinutos = (timestampMs - satelite.epocaReferenciaMs) / MS_POR_MINUTO;

  const movimientoMedioDegMin = 360 / satelite.periodoMinutos;
  const inclinacionRad = satelite.inclinacionDeg * DEG_TO_RAD;
  const cosInc = Math.cos(inclinacionRad);
  const sinInc = Math.sin(inclinacionRad);

  // Regresión nodal J2 (deg/min): dOmega/dt = -1.5 * n * J2 * (R_eq / a)^2 * cos(i)
  const relacionRadio = RADIO_ECUATORIAL_TIERRA_KM / radioOrbitalKm;
  const regresionNodalDegMin =
    -1.5 * movimientoMedioDegMin * COEFICIENTE_J2_TIERRA * relacionRadio * relacionRadio * cosInc;

  const raanRad = (satelite.raanReferenciaDeg + regresionNodalDegMin * deltaMinutos) * DEG_TO_RAD;
  const argumentoLatitudRad =
    (satelite.anomaliaMediaReferenciaDeg + movimientoMedioDegMin * deltaMinutos) * DEG_TO_RAD;

  const cosRaan = Math.cos(raanRad);
  const sinRaan = Math.sin(raanRad);
  const cosU = Math.cos(argumentoLatitudRad);
  const sinU = Math.sin(argumentoLatitudRad);

  return {
    x: radioOrbitalKm * (cosRaan * cosU - sinRaan * sinU * cosInc),
    y: radioOrbitalKm * (sinRaan * cosU + cosRaan * sinU * cosInc),
    z: radioOrbitalKm * (sinU * sinInc),
  };
}

/**
 * Comprueba si un satélite en posición geocéntrica `posicionSateliteKm` permanece iluminado por el Sol
 * (fuera del cono cilíndrico de sombra terrestre de radio `radioTierraKm`).
 */
export function estaSateliteIluminadoPorSol(
  posicionSateliteKm: Vector3DKm,
  vectorUnitarioSol: Vector3DKm,
  radioTierraKm = RADIO_TIERRA_KM
): boolean {
  const proyeccionSobreSol =
    posicionSateliteKm.x * vectorUnitarioSol.x +
    posicionSateliteKm.y * vectorUnitarioSol.y +
    posicionSateliteKm.z * vectorUnitarioSol.z;

  // En el hemisferio diurno de la Tierra el satélite siempre recibe luz solar directa
  if (proyeccionSobreSol >= 0) {
    return true;
  }

  // En el lado nocturno, medir distancia perpendicular al eje de sombra terrestre
  const perpX = posicionSateliteKm.x - proyeccionSobreSol * vectorUnitarioSol.x;
  const perpY = posicionSateliteKm.y - proyeccionSobreSol * vectorUnitarioSol.y;
  const perpZ = posicionSateliteKm.z - proyeccionSobreSol * vectorUnitarioSol.z;
  const distanciaAlEjeSombra = Math.hypot(perpX, perpY, perpZ);

  return distanciaAlEjeSombra > radioTierraKm;
}

interface VectorSolarGeocen {
  raHoras: number;
  decGrados: number;
  vectorUnitarioSolEqd: Vector3DKm;
}

interface ContextoSolarBase {
  fecha: Date;
  tiempoAstro: Astronomy.AstroTime;
  altitudSolDeg: number;
  vectorUnitarioSolEqd: Vector3DKm;
}

interface ContextoSolarYObservador extends ContextoSolarBase {
  posicionObservadorEqdKm: Vector3DKm;
}

function calcularVectorSolarGeocen(tiempoAstro: Astronomy.AstroTime): VectorSolarGeocen {
  // Posición solar geocéntrica mediante Astronomy.SunPosition rotada al ecuador de la fecha (EQD)
  const posicionSolEcliptica = Astronomy.SunPosition(tiempoAstro);
  const rotacionEqjEqd = Astronomy.Rotation_EQJ_EQD(tiempoAstro);
  const vectorSolEqd = Astronomy.RotateVector(rotacionEqjEqd, posicionSolEcliptica.vec);

  const normaSol = Math.hypot(vectorSolEqd.x, vectorSolEqd.y, vectorSolEqd.z) || 1;
  const vectorUnitarioSolEqd: Vector3DKm = {
    x: vectorSolEqd.x / normaSol,
    y: vectorSolEqd.y / normaSol,
    z: vectorSolEqd.z / normaSol,
  };

  const ecuatorialSol = Astronomy.EquatorFromVector(vectorSolEqd);
  return {
    raHoras: ecuatorialSol.ra,
    decGrados: ecuatorialSol.dec,
    vectorUnitarioSolEqd,
  };
}

function calcularContextoSolarBase(
  timestampMs: number,
  observador: Astronomy.Observer,
  solGeocenCache?: VectorSolarGeocen
): ContextoSolarBase {
  const fecha = new Date(timestampMs);
  const tiempoAstro = Astronomy.MakeTime(fecha);
  const solGeocen = solGeocenCache ?? calcularVectorSolarGeocen(tiempoAstro);

  const horizontalSol = Astronomy.Horizon(
    tiempoAstro,
    observador,
    solGeocen.raHoras,
    solGeocen.decGrados,
    'normal'
  );

  return {
    fecha,
    tiempoAstro,
    altitudSolDeg: horizontalSol.altitude,
    vectorUnitarioSolEqd: solGeocen.vectorUnitarioSolEqd,
  };
}

function completarContextoObservador(
  solar: ContextoSolarBase,
  observador: Astronomy.Observer
): ContextoSolarYObservador {
  // Vector geocéntrico del observador en EQD convertido de UA a km
  const vecObsAu = Astronomy.ObserverVector(solar.tiempoAstro, observador, true);
  return {
    ...solar,
    posicionObservadorEqdKm: {
      x: vecObsAu.x * Astronomy.KM_PER_AU,
      y: vecObsAu.y * Astronomy.KM_PER_AU,
      z: vecObsAu.z * Astronomy.KM_PER_AU,
    },
  };
}

function calcularContextoSolarYObservador(
  timestampMs: number,
  observador: Astronomy.Observer
): ContextoSolarYObservador {
  return completarContextoObservador(calcularContextoSolarBase(timestampMs, observador), observador);
}

function evaluarSateliteConContexto(
  satelite: SateliteCatalogoSSOT,
  timestampMs: number,
  observador: Astronomy.Observer,
  contexto: ContextoSolarYObservador
): EstadoSateliteInstante {
  const posSatKm = calcularPosicionSateliteGeocenKm(satelite, timestampMs);
  const dx = posSatKm.x - contexto.posicionObservadorEqdKm.x;
  const dy = posSatKm.y - contexto.posicionObservadorEqdKm.y;
  const dz = posSatKm.z - contexto.posicionObservadorEqdKm.z;
  const distanciaKm = Math.hypot(dx, dy, dz);

  const vecTopocentrico = new Astronomy.Vector(dx, dy, dz, contexto.tiempoAstro);
  const ecuatorialSat = Astronomy.EquatorFromVector(vecTopocentrico);
  const horizontalSat = Astronomy.Horizon(
    contexto.tiempoAstro,
    observador,
    ecuatorialSat.ra,
    ecuatorialSat.dec,
    'normal'
  );

  const iluminadoPorSol = estaSateliteIluminadoPorSol(
    posSatKm,
    contexto.vectorUnitarioSolEqd,
    RADIO_TIERRA_KM
  );
  const altitudDeg = horizontalSat.altitude;
  const azimutDeg = normalizeDegrees(horizontalSat.azimuth);
  const visible =
    contexto.altitudSolDeg < ALTITUD_SOL_MAX_OBSERVADOR_DEG &&
    altitudDeg >= 0 &&
    iluminadoPorSol;

  return {
    timestampMs,
    azimutDeg,
    altitudDeg,
    altitudSolDeg: contexto.altitudSolDeg,
    iluminadoPorSol,
    distanciaKm,
    visible,
  };
}

/**
 * Evalúa la posición topocéntrica, la elevación solar local y la iluminación directa del satélite
 * en un instante concreto mediante `astronomy-engine`.
 */
export function evaluarEstadoSateliteEnInstante(
  satelite: SateliteCatalogoSSOT,
  timestampMs: number,
  latitud: number,
  longitud: number,
  altitudMetros = 0
): EstadoSateliteInstante {
  const altSegura = Number.isFinite(altitudMetros)
    ? Math.max(-500, Math.min(9000, altitudMetros))
    : 0;
  const observador = new Astronomy.Observer(latitud, longitud, altSegura);
  const contexto = calcularContextoSolarYObservador(timestampMs, observador);
  return evaluarSateliteConContexto(satelite, timestampMs, observador, contexto);
}

function estimarMagnitudEnCulminacion(
  satelite: SateliteCatalogoSSOT,
  distanciaCulminacionKm: number
): number {
  // Referencia normalizada a ~60° de elevación (distancia ~ 1.155 * altitudMediaKm)
  const distanciaReferenciaKm = Math.max(150, satelite.altitudMediaKm * 1.155);
  const distanciaSegura = Math.max(100, distanciaCulminacionKm);
  const correccionDistancia = 5 * Math.log10(distanciaSegura / distanciaReferenciaKm);
  return Number((satelite.magnitudBase + correccionDistancia).toFixed(1));
}

function construirPasoDesdeMuestras(
  satelite: SateliteCatalogoSSOT,
  muestras: readonly EstadoSateliteInstante[],
  timezone: string,
  altitudMinimaDeg: number
): PasoVisibleSatelite | null {
  if (muestras.length < 2) return null;

  let indiceCulminacion = 0;
  let altitudMaxima = muestras[0].altitudDeg;
  for (let i = 1; i < muestras.length; i++) {
    if (muestras[i].altitudDeg > altitudMaxima) {
      altitudMaxima = muestras[i].altitudDeg;
      indiceCulminacion = i;
    }
  }

  if (altitudMaxima < altitudMinimaDeg) {
    return null;
  }

  const primero = muestras[0];
  const pico = muestras[indiceCulminacion];
  const ultimo = muestras[muestras.length - 1];

  const puntosArco: PuntoTrayectoriaSatelite[] = muestras.map((m) => ({
    timestampMs: m.timestampMs,
    azimutDeg: Number(m.azimutDeg.toFixed(1)),
    altitudDeg: Number(m.altitudDeg.toFixed(1)),
    iluminadoPorSol: m.iluminadoPorSol,
  }));

  return {
    idPase: `${satelite.id}-${primero.timestampMs}`,
    sateliteId: satelite.id,
    nombreSatelite: satelite.nombre,
    categoria: satelite.categoria,
    inicioMs: primero.timestampMs,
    culminacionMs: pico.timestampMs,
    finMs: ultimo.timestampMs,
    horaInicioTexto: formatearHoraEnZona(new Date(primero.timestampMs), timezone),
    horaCulminacionTexto: formatearHoraEnZona(new Date(pico.timestampMs), timezone),
    horaFinTexto: formatearHoraEnZona(new Date(ultimo.timestampMs), timezone),
    azimutInicioDeg: Number(primero.azimutDeg.toFixed(1)),
    altitudMaximaDeg: Number(pico.altitudDeg.toFixed(1)),
    azimutCulminacionDeg: Number(pico.azimutDeg.toFixed(1)),
    azimutFinDeg: Number(ultimo.azimutDeg.toFixed(1)),
    magnitudEstimada: estimarMagnitudEnCulminacion(satelite, pico.distanciaKm),
    puntosArco,
  };
}

/**
 * Calcula de forma 100% offline los próximos pasos visibles de los satélites brillantes
 * durante las próximas 24 horas desde el inicio del día civil (`claveDiaCivil`) en la zona
 * horaria IANA explícita del observatorio.
 *
 * Exige simultáneamente:
 * 1. Observador en crepúsculo o noche (`altitudSolDeg < -6°`).
 * 2. Satélite sobre el horizonte (`altitudDeg >= 0°`) e iluminado por el Sol fuera del cono de sombra.
 * 3. Culminación observable (`altitudMaximaDeg >= 15°` por defecto).
 */
export function calcularProximosPasosSatelites(
  opciones: OpcionesPasosSatelites
): PasoVisibleSatelite[] {
  const { latitud, longitud } = opciones;
  if (
    !Number.isFinite(latitud) ||
    latitud < -90 ||
    latitud > 90 ||
    !Number.isFinite(longitud) ||
    longitud < -180 ||
    longitud > 180
  ) {
    return [];
  }

  const altitudSegura =
    typeof opciones.altitudMetros === 'number' && Number.isFinite(opciones.altitudMetros)
      ? Math.max(-500, Math.min(9000, opciones.altitudMetros))
      : 0;
  const timezoneSegura = normalizarZonaHoraria(opciones.timezone, latitud, longitud);
  const catalogo = opciones.catalogo ?? CATALOGO_SATELITES_BRILLANTES;
  const altitudMinimaDeg =
    typeof opciones.altitudMinimaDeg === 'number' && Number.isFinite(opciones.altitudMinimaDeg)
      ? Math.max(0, Math.min(89, opciones.altitudMinimaDeg))
      : ALTITUD_MINIMA_PASE_SATELITE_DEG;
  const ventanaHoras =
    typeof opciones.ventanaHoras === 'number' &&
    Number.isFinite(opciones.ventanaHoras) &&
    opciones.ventanaHoras > 0
      ? Math.min(72, opciones.ventanaHoras)
      : VENTANA_HORAS_DEFECTO;

  if (catalogo.length === 0) return [];

  const usaCatalogoSSOT =
    opciones.catalogo === undefined || opciones.catalogo === CATALOGO_SATELITES_BRILLANTES;
  const claveCache = usaCatalogoSSOT
    ? `${opciones.claveDiaCivil}|${latitud.toFixed(2)}|${longitud.toFixed(2)}|${Math.round(
        altitudSegura
      )}|${timezoneSegura}|${altitudMinimaDeg.toFixed(1)}|${ventanaHoras.toFixed(1)}`
    : null;

  if (claveCache !== null) {
    const enCache = cachePasosSatelites.get(claveCache);
    if (enCache) {
      return [...enCache];
    }
  }

  const fechaInicioVentana = obtenerFechaReferenciaDiaCivil(
    opciones.claveDiaCivil,
    timezoneSegura,
    0
  );
  const inicioVentanaMs = fechaInicioVentana.getTime();
  if (!Number.isFinite(inicioVentanaMs)) return [];
  const finVentanaMs = inicioVentanaMs + Math.round(ventanaHoras * MS_POR_HORA);

  const observador = new Astronomy.Observer(latitud, longitud, altitudSegura);

  // Pasada 1 (gruesa cada 30 s en crepúsculo/noche y 5 min en pleno día): detectar ventanas candidatas
  const ventanasCandidatas = new Map<string, Array<{ inicioMs: number; finMs: number }>>();
  const ventanaAbierta = new Map<string, { inicioMs: number; finMs: number }>();
  let solGeocenActual: VectorSolarGeocen | null = null;
  let tsSolGeocenActual = Number.NEGATIVE_INFINITY;

  for (let ts = inicioVentanaMs; ts <= finVentanaMs; ) {
    if (
      solGeocenActual === null ||
      ts - tsSolGeocenActual >= INTERVALO_RECALCULO_SOL_GEOCENTRICO_MS
    ) {
      solGeocenActual = calcularVectorSolarGeocen(Astronomy.MakeTime(new Date(ts)));
      tsSolGeocenActual = ts;
    }

    const solar = calcularContextoSolarBase(ts, observador, solGeocenActual);

    // Si es de día, cerrar cualquier ventana candidata abierta y avanzar sin propagar satélites
    if (solar.altitudSolDeg >= ALTITUD_SOL_MAX_OBSERVADOR_DEG + 0.5) {
      for (const [satId, abierta] of ventanaAbierta.entries()) {
        const lista = ventanasCandidatas.get(satId) ?? [];
        lista.push(abierta);
        ventanasCandidatas.set(satId, lista);
      }
      ventanaAbierta.clear();
      // El Sol varía como máximo ~0.25°/min: con altitud > -3° avanzar 5 min garantiza no saltar el crepúsculo (-5.5°)
      ts +=
        solar.altitudSolDeg > UMBRAL_SALTO_DIURNO_SOL_DEG
          ? PASO_EXPLORACION_DIURNA_MS
          : PASO_EXPLORACION_GRUESA_MS;
      continue;
    }

    const contexto = completarContextoObservador(solar, observador);
    const obsPos = contexto.posicionObservadorEqdKm;
    const normaObs = Math.hypot(obsPos.x, obsPos.y, obsPos.z) || 1;
    const obsUx = obsPos.x / normaObs;
    const obsUy = obsPos.y / normaObs;
    const obsUz = obsPos.z / normaObs;

    for (const satelite of catalogo) {
      const posSatKm = calcularPosicionSateliteGeocenKm(satelite, ts);
      let candidata = false;

      // Prefiltro geométrico O(1): descartar satélites en sombra o en el hemisferio opuesto sin invocar Horizon
      if (estaSateliteIluminadoPorSol(posSatKm, contexto.vectorUnitarioSolEqd, RADIO_TIERRA_KM)) {
        const dx = posSatKm.x - obsPos.x;
        const dy = posSatKm.y - obsPos.y;
        const dz = posSatKm.z - obsPos.z;
        const distanciaKm = Math.hypot(dx, dy, dz);
        if (
          distanciaKm > 0 &&
          dx * obsUx + dy * obsUy + dz * obsUz >= SENO_MARGEN_HORIZONTE_PREFILTRO * distanciaKm
        ) {
          const estado = evaluarSateliteConContexto(satelite, ts, observador, contexto);
          candidata = estado.altitudDeg >= -2 && estado.iluminadoPorSol;
        }
      }

      const abierta = ventanaAbierta.get(satelite.id);

      if (candidata) {
        if (abierta) {
          abierta.finMs = ts;
        } else {
          ventanaAbierta.set(satelite.id, { inicioMs: ts, finMs: ts });
        }
      } else if (abierta) {
        const lista = ventanasCandidatas.get(satelite.id) ?? [];
        lista.push(abierta);
        ventanasCandidatas.set(satelite.id, lista);
        ventanaAbierta.delete(satelite.id);
      }
    }

    ts += PASO_EXPLORACION_GRUESA_MS;
  }

  for (const [satId, abierta] of ventanaAbierta.entries()) {
    const lista = ventanasCandidatas.get(satId) ?? [];
    lista.push(abierta);
    ventanasCandidatas.set(satId, lista);
  }

  // Pasada 2 (fina cada 10 s): muestrear con precisión cada ventana candidata
  const pasos: PasoVisibleSatelite[] = [];

  for (const satelite of catalogo) {
    const ventanas = ventanasCandidatas.get(satelite.id);
    if (!ventanas || ventanas.length === 0) continue;

    for (const ventana of ventanas) {
      const inicioRefinado = Math.max(inicioVentanaMs, ventana.inicioMs - MARGEN_REFINAMIENTO_MS);
      const finRefinado = Math.min(finVentanaMs, ventana.finMs + MARGEN_REFINAMIENTO_MS);
      const solGeocenVentana = calcularVectorSolarGeocen(
        Astronomy.MakeTime(new Date(Math.round((inicioRefinado + finRefinado) / 2)))
      );
      let tramoActual: EstadoSateliteInstante[] = [];

      for (let ts = inicioRefinado; ts <= finRefinado; ts += PASO_MUESTREO_FINO_MS) {
        const solar = calcularContextoSolarBase(ts, observador, solGeocenVentana);
        const contexto = completarContextoObservador(solar, observador);
        const estado = evaluarSateliteConContexto(satelite, ts, observador, contexto);

        if (estado.visible) {
          tramoActual.push(estado);
        } else if (tramoActual.length > 0) {
          const paso = construirPasoDesdeMuestras(
            satelite,
            tramoActual,
            timezoneSegura,
            altitudMinimaDeg
          );
          if (paso) pasos.push(paso);
          tramoActual = [];
        }
      }

      if (tramoActual.length > 0) {
        const paso = construirPasoDesdeMuestras(
          satelite,
          tramoActual,
          timezoneSegura,
          altitudMinimaDeg
        );
        if (paso) pasos.push(paso);
      }
    }
  }

  pasos.sort((a, b) => a.inicioMs - b.inicioMs || b.altitudMaximaDeg - a.altitudMaximaDeg);
  if (claveCache !== null) {
    guardarEnCachePasosSatelites(claveCache, pasos);
  }
  return pasos;
}

/**
 * Interpola en tiempo constante `O(1)` la posición horizontal `(azimutDeg, altitudDeg)` del satélite
 * dentro de un `PasoVisibleSatelite` para el instante `timestampMs`.
 *
 * Devuelve `null` si el instante queda fuera del intervalo `[inicioMs, finMs]` del pase.
 */
export function interpolarPosicionSateliteEnPase(
  pase: PasoVisibleSatelite,
  timestampMs: number
): PuntoTrayectoriaSatelite | null {
  if (!Number.isFinite(timestampMs)) return null;

  const puntos = pase.puntosArco;
  const total = puntos.length;
  if (total === 0) return null;

  const inicio = puntos[0].timestampMs;
  const fin = puntos[total - 1].timestampMs;
  if (timestampMs < Math.min(pase.inicioMs, inicio) || timestampMs > Math.max(pase.finMs, fin)) {
    return null;
  }

  if (total === 1 || timestampMs <= inicio) {
    return puntos[0];
  }
  if (timestampMs >= fin) {
    return puntos[total - 1];
  }

  // Índice directo O(1) aprovechando el muestreo uniforme de `puntosArco`
  const duracionTotal = fin - inicio;
  const pasoMedio = duracionTotal / (total - 1);
  let indice = Math.max(0, Math.min(total - 2, Math.floor((timestampMs - inicio) / pasoMedio)));

  // Ajuste local acotado si un pase externo tuviera intervalos ligeramente no uniformes
  if (puntos[indice].timestampMs > timestampMs || puntos[indice + 1].timestampMs < timestampMs) {
    let izq = 0;
    let der = total - 2;
    while (izq <= der) {
      const mid = (izq + der) >> 1;
      if (puntos[mid].timestampMs <= timestampMs && puntos[mid + 1].timestampMs >= timestampMs) {
        indice = mid;
        break;
      }
      if (puntos[mid].timestampMs > timestampMs) {
        der = mid - 1;
      } else {
        izq = mid + 1;
      }
    }
  }

  const p0 = puntos[indice];
  const p1 = puntos[indice + 1];
  const tramoMs = p1.timestampMs - p0.timestampMs;
  const fraccion = tramoMs > 0 ? Math.max(0, Math.min(1, (timestampMs - p0.timestampMs) / tramoMs)) : 0;

  const deltaAz = diferenciaAngularCorta(p0.azimutDeg, p1.azimutDeg);
  const azimutDeg = normalizeDegrees(p0.azimutDeg + deltaAz * fraccion);
  const altitudDeg = p0.altitudDeg + (p1.altitudDeg - p0.altitudDeg) * fraccion;

  return {
    timestampMs,
    azimutDeg: Number(azimutDeg.toFixed(2)),
    altitudDeg: Number(altitudDeg.toFixed(2)),
    iluminadoPorSol: fraccion < 0.5 ? p0.iluminadoPorSol : p1.iluminadoPorSol,
  };
}

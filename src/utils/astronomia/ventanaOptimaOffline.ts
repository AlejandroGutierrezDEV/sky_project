import * as Astronomy from 'astronomy-engine';
import type {
  CandidatoVentanaNocturna,
  CondicionesMeteo,
  EfemerideAnual,
  EscalaBortle,
  MuestraNubosidadExterna,
  NivelRecomendacionVentana,
  ParametrosAnalisisVentanaOptima,
  PerfilHorizonteLocal,
  ResumenPerfilHorizonte,
  ResumenVentanasOptimas,
  TipoFuenteNubesVentana,
  Ubicacion,
} from '../../types/astronomy';
import {
  crearFechaUTCDesdeCivil,
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
} from '../lunarCalculations';
import {
  BORTLE_POR_DEFECTO,
  calcularIndiceObservacionNocturna,
  normalizarEscalaBortle,
} from './calidadCielo';
import {
  desplazarClaveDiaCivil,
  obtenerSiglaZonaHorariaIANA,
} from './comparadorNoches';
import {
  calcularCurvaAltitudNocturna,
  formatearHoraCurvaIANA,
} from './curvaAltitud';
import { resumirPerfilHorizonte } from './perfilHorizonte';

const DIAS_HORIZONTE_DEFECTO = 7;
const DIAS_HORIZONTE_MIN = 1;
const DIAS_HORIZONTE_MAX = 14;
const UMBRAL_ALERTA_DEFECTO = 65;
const MAX_ENTRADAS_CACHE_VENTANAS = 24;
const PASO_MUESTREO_MS = 30 * 60_000;
const MARGEN_MUESTRA_NUBES_MS = 30 * 60_000;
const HORA_INICIO_NOCHE_LOCAL = 18;
const HORA_FIN_NOCHE_LOCAL = 8;
const UMBRAL_SOL_ASTRONOMICO_DEG = -18;
const UMBRAL_SOL_NAUTICO_DEG = -12;
const MAX_OBJETIVOS_EVALUADOS = 5;
const PATRON_CLAVE_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;

interface MuestraNubosidadNormalizada {
  instanteMs: number;
  nubosidadPorcentaje: number;
}

interface MuestraNocturnaInterna {
  instanteMs: number;
  altitudSolDeg: number;
  altitudLunaDeg: number;
}

const cacheVentanasOptimas = new Map<string, ResumenVentanasOptimas>();

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function esClaveDiaCivilValida(clave: unknown): clave is string {
  if (typeof clave !== 'string') return false;
  const coincidencia = PATRON_CLAVE_DIA.exec(clave.trim());
  if (!coincidencia) return false;
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  if (anio < 1900 || anio > 2200 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

function sanitizarLatitud(valor: number): number {
  return Number.isFinite(valor) ? acotar(valor, -90, 90) : 0;
}

function sanitizarLongitud(valor: number): number {
  return Number.isFinite(valor) ? acotar(valor, -180, 180) : 0;
}

function sanitizarBortle(valor: number): EscalaBortle {
  if (!Number.isFinite(valor)) return BORTLE_POR_DEFECTO;
  return normalizarEscalaBortle(Math.round(acotar(valor, 1, 9)));
}

function sanitizarDiasHorizonte(valor: number | undefined): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return DIAS_HORIZONTE_DEFECTO;
  }
  return Math.round(acotar(Math.trunc(valor), DIAS_HORIZONTE_MIN, DIAS_HORIZONTE_MAX));
}

function sanitizarUmbralAlerta(valor: number | undefined): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return UMBRAL_ALERTA_DEFECTO;
  }
  return Math.round(acotar(valor, 0, 100));
}

function normalizarMuestrasNubosidad(
  muestras?: ReadonlyArray<MuestraNubosidadExterna>
): MuestraNubosidadNormalizada[] {
  if (!Array.isArray(muestras) || muestras.length === 0) return [];
  const resultado: MuestraNubosidadNormalizada[] = [];
  for (const muestra of muestras) {
    if (!muestra || typeof muestra.instanteIso !== 'string') continue;
    const ms = Date.parse(muestra.instanteIso);
    if (!Number.isFinite(ms)) continue;
    if (typeof muestra.nubosidadPorcentaje !== 'number' || !Number.isFinite(muestra.nubosidadPorcentaje)) {
      continue;
    }
    resultado.push({
      instanteMs: ms,
      nubosidadPorcentaje: acotar(muestra.nubosidadPorcentaje, 0, 100),
    });
  }
  resultado.sort((a, b) => a.instanteMs - b.instanteMs);
  return resultado;
}

/**
 * Extrae las muestras horarias de nubosidad disponibles en el objeto `CondicionesMeteo`
 * ya cargado por el servicio Open-Meteo SSOT, sin disparar peticiones de red adicionales.
 */
export function extraerMuestrasNubosidadDesdeMeteo(
  meteo: CondicionesMeteo | null | undefined
): ReadonlyArray<MuestraNubosidadExterna> {
  if (!meteo) return [];
  if (Array.isArray(meteo.horariosNubosidad48h) && meteo.horariosNubosidad48h.length > 0) {
    return meteo.horariosNubosidad48h;
  }
  if (!Array.isArray(meteo.proximasHoras) || meteo.proximasHoras.length === 0) {
    return [];
  }
  return meteo.proximasHoras.map((franja) => ({
    instanteIso: franja.fechaISO,
    nubosidadPorcentaje: franja.nubesTotal,
  }));
}

/**
 * Construye una firma determinista y compacta de la previsión de nubes para caché LRU
 * y memoización en React, evitando recalcular por referencias de array nuevas con los mismos datos.
 */
export function construirFirmaPrevisionNubes(
  muestras?: ReadonlyArray<MuestraNubosidadExterna>
): string {
  if (!Array.isArray(muestras) || muestras.length === 0) return 'sin-nubes';
  const partes: string[] = [];
  for (const m of muestras) {
    if (!m || typeof m.instanteIso !== 'string' || !Number.isFinite(m.nubosidadPorcentaje)) {
      continue;
    }
    partes.push(`${m.instanteIso}:${Math.round(acotar(m.nubosidadPorcentaje, 0, 100))}`);
  }
  return partes.length > 0 ? partes.join(',') : 'sin-nubes';
}

function construirFirmaObjetivos(objetivosIds?: ReadonlyArray<string>): string {
  if (!Array.isArray(objetivosIds) || objetivosIds.length === 0) return 'general';
  const unicos = Array.from(
    new Set(objetivosIds.map((id) => id.trim()).filter((id) => id.length > 0))
  ).sort();
  return unicos.length > 0 ? unicos.join(',') : 'general';
}

function calcularLimitesNocheLocal(
  claveDiaCivil: string,
  zonaHorariaIANA: string
): { inicioMs: number; finMs: number } {
  const coincidencia = PATRON_CLAVE_DIA.exec(claveDiaCivil);
  const anio = coincidencia ? Number(coincidencia[1]) : 2026;
  const mes = coincidencia ? Number(coincidencia[2]) : 1;
  const dia = coincidencia ? Number(coincidencia[3]) : 1;

  const inicioDate = crearFechaUTCDesdeCivil(
    anio,
    mes,
    dia,
    HORA_INICIO_NOCHE_LOCAL,
    0,
    zonaHorariaIANA
  );

  const diaSiguienteClave = desplazarClaveDiaCivil(claveDiaCivil, 1);
  const sigMatch = PATRON_CLAVE_DIA.exec(diaSiguienteClave);
  const anioSig = sigMatch ? Number(sigMatch[1]) : anio;
  const mesSig = sigMatch ? Number(sigMatch[2]) : mes;
  const diaSig = sigMatch ? Number(sigMatch[3]) : dia + 1;

  const finDate = crearFechaUTCDesdeCivil(
    anioSig,
    mesSig,
    diaSig,
    HORA_FIN_NOCHE_LOCAL,
    0,
    zonaHorariaIANA
  );

  const inicioMs = inicioDate.getTime();
  let finMs = finDate.getTime();
  if (!Number.isFinite(finMs) || finMs <= inicioMs) {
    finMs = inicioMs + 14 * 3_600_000;
  }
  return { inicioMs, finMs };
}

function encontrarMejorBloqueOscuro(
  muestras: ReadonlyArray<MuestraNocturnaInterna>,
  umbralSolDeg: number
): MuestraNocturnaInterna[] {
  let mejorBloque: MuestraNocturnaInterna[] = [];
  let bloqueActual: MuestraNocturnaInterna[] = [];

  for (const muestra of muestras) {
    if (muestra.altitudSolDeg <= umbralSolDeg) {
      bloqueActual.push(muestra);
    } else if (bloqueActual.length > 0) {
      if (bloqueActual.length > mejorBloque.length) {
        mejorBloque = bloqueActual;
      }
      bloqueActual = [];
    }
  }
  if (bloqueActual.length > mejorBloque.length) {
    mejorBloque = bloqueActual;
  }
  return mejorBloque;
}

function evaluarAjusteObjetivosPlan(
  objetivosIds: ReadonlyArray<string>,
  claveDiaCivil: string,
  ubicacion: Ubicacion,
  perfilHorizonte?: PerfilHorizonteLocal
): number {
  if (objetivosIds.length === 0) return 0;
  const muestraObjetivos = objetivosIds.slice(0, MAX_OBJETIVOS_EVALUADOS);
  let conVentana = 0;
  let evaluables = 0;

  for (const id of muestraObjetivos) {
    const idLimpio = id.replace(/^(?:messier|estrella)-/i, '');
    const curva = calcularCurvaAltitudNocturna({
      astroId: idLimpio,
      nombreAstro: idLimpio,
      ubicacion,
      claveDiaCivil,
      perfilHorizonte,
    });
    if (curva.puntos.length === 0) continue;
    evaluables += 1;
    if (curva.ventanaOptima !== null && !curva.nuncaCulminaSobreHorizonte) {
      conVentana += 1;
    }
  }

  if (evaluables === 0) return 0;
  const proporcion = conVentana / evaluables;
  // +5 si todos los objetivos tienen buena ventana, hasta -10 si ninguno es observable
  return Math.round((proporcion - 0.5) * 14);
}

function clasificarNivelVentana(
  puntuacionTotal: number,
  tieneOscuridad: boolean
): NivelRecomendacionVentana {
  if (!tieneOscuridad) return 'limitada';
  if (puntuacionTotal >= 80) return 'optima';
  if (puntuacionTotal >= 65) return 'favorable';
  if (puntuacionTotal >= 45) return 'aceptable';
  return 'limitada';
}

function determinarFactorLimitanteVentana(params: {
  tieneOscuridad: boolean;
  tieneOscuridadAstronomica: boolean;
  nubosidadMedia: number | null;
  iluminacionLunarPct: number;
  iluminacionEfectiva: number;
  escalaBortle: EscalaBortle;
  puntuacionTotal: number;
  resumenHorizonte: ResumenPerfilHorizonte;
}): string {
  if (!params.tieneOscuridad) {
    return 'Sin oscuridad astronómica ni náutica (crepúsculo continuo)';
  }
  if (params.nubosidadMedia !== null && params.nubosidadMedia >= 75) {
    return `Nubosidad prevista alta (${params.nubosidadMedia}%)`;
  }
  if (params.nubosidadMedia !== null && params.nubosidadMedia >= 45) {
    return `Nubosidad moderada prevista (${params.nubosidadMedia}%)`;
  }
  if (!params.tieneOscuridadAstronomica) {
    return 'Sin noche astronómica completa (solo crepúsculo náutico)';
  }
  if (
    !params.resumenHorizonte.esDespejado &&
    params.resumenHorizonte.porcentajeCieloObstruido >= 35
  ) {
    return `Horizonte local obstruido (${Math.round(params.resumenHorizonte.porcentajeCieloObstruido)}% del cielo)`;
  }
  if (params.iluminacionEfectiva >= 55) {
    return `Brillo lunar intenso (${params.iluminacionLunarPct}% iluminada)`;
  }
  if (params.escalaBortle >= 7) {
    return `Contaminación lumínica urbana (Bortle ${params.escalaBortle})`;
  }
  if (params.iluminacionEfectiva >= 30) {
    return `Presencia lunar moderada (${params.iluminacionLunarPct}% iluminada)`;
  }
  if (params.nubosidadMedia === null && params.puntuacionTotal >= 65) {
    return 'Cálculo astronómico offline (sin previsión de nubes)';
  }
  if (params.puntuacionTotal >= 80) {
    return 'Cielo oscuro y despejado, ventana óptima';
  }
  return `Contaminación lumínica moderada (Bortle ${params.escalaBortle})`;
}

function evaluarNocheIndividual(params: {
  claveDiaCivil: string;
  latitud: number;
  longitud: number;
  zonaHorariaIANA: string;
  escalaBortle: EscalaBortle;
  observador: Astronomy.Observer;
  ubicacion: Ubicacion;
  muestrasNubes: ReadonlyArray<MuestraNubosidadNormalizada>;
  objetivosIds: ReadonlyArray<string>;
  perfilHorizonte?: PerfilHorizonteLocal;
  resumenHorizonte: ResumenPerfilHorizonte;
}): CandidatoVentanaNocturna {
  const {
    claveDiaCivil,
    zonaHorariaIANA,
    escalaBortle,
    observador,
    ubicacion,
    muestrasNubes,
    objetivosIds,
    perfilHorizonte,
    resumenHorizonte,
  } = params;

  const { inicioMs, finMs } = calcularLimitesNocheLocal(claveDiaCivil, zonaHorariaIANA);
  const muestras: MuestraNocturnaInterna[] = [];

  for (let instanteMs = inicioMs; instanteMs <= finMs; instanteMs += PASO_MUESTREO_MS) {
    const fechaPaso = new Date(instanteMs);
    const eqSol = Astronomy.Equator(Astronomy.Body.Sun, fechaPaso, observador, true, true);
    const horSol = Astronomy.Horizon(fechaPaso, observador, eqSol.ra, eqSol.dec, 'normal');

    const eqLuna = Astronomy.Equator(Astronomy.Body.Moon, fechaPaso, observador, true, true);
    const horLuna = Astronomy.Horizon(fechaPaso, observador, eqLuna.ra, eqLuna.dec, 'normal');

    muestras.push({
      instanteMs,
      altitudSolDeg: Number.isFinite(horSol.altitude) ? horSol.altitude : 0,
      altitudLunaDeg: Number.isFinite(horLuna.altitude) ? horLuna.altitude : -90,
    });
  }

  let bloqueOscuro = encontrarMejorBloqueOscuro(muestras, UMBRAL_SOL_ASTRONOMICO_DEG);
  const tieneOscuridadAstronomica = bloqueOscuro.length > 0;

  if (!tieneOscuridadAstronomica) {
    bloqueOscuro = encontrarMejorBloqueOscuro(muestras, UMBRAL_SOL_NAUTICO_DEG);
  }

  const tieneOscuridad = bloqueOscuro.length > 0;

  // Respaldo seguro para latitudes polares en verano (sol de medianoche / crepúsculo civil)
  if (!tieneOscuridad) {
    const inicioRespaldoMs = inicioMs + 4 * 3_600_000;
    const finRespaldoMs = Math.min(finMs, inicioRespaldoMs + 4 * 3_600_000);
    const medioRespaldoMs = Math.round((inicioRespaldoMs + finRespaldoMs) / 2);
    let iluminacionPct: number;
    try {
      const brillo = Astronomy.Illumination(Astronomy.Body.Moon, new Date(medioRespaldoMs));
      iluminacionPct = Math.round(acotar(brillo.phase_fraction, 0, 1) * 100);
    } catch {
      iluminacionPct = 0;
    }

    const muestrasEnFranja = muestrasNubes.filter(
      (m) =>
        m.instanteMs >= inicioRespaldoMs - MARGEN_MUESTRA_NUBES_MS &&
        m.instanteMs <= finRespaldoMs + MARGEN_MUESTRA_NUBES_MS
    );
    const tieneNubes = muestrasEnFranja.length > 0;
    const nubosidadMedia = tieneNubes
      ? Math.round(
          muestrasEnFranja.reduce((acc, m) => acc + m.nubosidadPorcentaje, 0) /
            muestrasEnFranja.length
        )
      : null;

    const puntuacionAstroPolar = 18;
    const puntuacionTotalPolar =
      nubosidadMedia !== null
        ? Math.round(acotar(puntuacionAstroPolar * (1 - (nubosidadMedia / 100) * 0.5), 0, 25))
        : puntuacionAstroPolar;

    return {
      claveDiaCivil,
      inicioIso: new Date(inicioRespaldoMs).toISOString(),
      finIso: new Date(finRespaldoMs).toISOString(),
      duracionMinutos: 0,
      puntuacionTotal: puntuacionTotalPolar,
      puntuacionAstronomica: puntuacionAstroPolar,
      nivel: 'limitada',
      iluminacionLunarPorcentaje: iluminacionPct,
      lunaBajoHorizontePorcentaje: 0,
      fuenteNubes: tieneNubes ? 'open_meteo_48h' : 'solo_astronomica',
      nubosidadMediaPorcentaje: nubosidadMedia,
      factorLimitanteTexto: 'Sin oscuridad astronómica ni náutica (crepúsculo continuo)',
      esMejorVentana: false,
    };
  }

  const inicioVentanaMs = bloqueOscuro[0].instanteMs;
  const finVentanaMs =
    bloqueOscuro.length > 1
      ? bloqueOscuro[bloqueOscuro.length - 1].instanteMs
      : inicioVentanaMs + PASO_MUESTREO_MS;
  const duracionMinutos = Math.max(
    30,
    Math.round((finVentanaMs - inicioVentanaMs) / 60_000)
  );

  const puntoMedioMs = Math.round((inicioVentanaMs + finVentanaMs) / 2);
  let iluminacionLunarPorcentaje: number;
  try {
    const brillo = Astronomy.Illumination(Astronomy.Body.Moon, new Date(puntoMedioMs));
    iluminacionLunarPorcentaje = Math.round(acotar(brillo.phase_fraction, 0, 1) * 100);
  } catch {
    iluminacionLunarPorcentaje = 0;
  }

  const muestrasLunaBajoHorizonte = bloqueOscuro.filter((m) => m.altitudLunaDeg <= 0).length;
  const lunaBajoHorizontePorcentaje = Math.round(
    (muestrasLunaBajoHorizonte / bloqueOscuro.length) * 100
  );

  // Cuando la Luna está bajo el horizonte durante la mayor parte de la ventana, su impacto cae drásticamente
  const fraccionLunaVisible = 1 - (lunaBajoHorizontePorcentaje / 100) * 0.85;
  const iluminacionEfectiva = acotar(iluminacionLunarPorcentaje * fraccionLunaVisible, 0, 100);

  // Base astronómica SSOT (sin nubes) desde calidadCielo.ts
  const indiceBase = calcularIndiceObservacionNocturna({
    escalaBortle,
    nubosidadPorcentaje: 0,
    iluminacionLunarPorcentaje: iluminacionEfectiva,
    tieneVentanaAstronomica: tieneOscuridadAstronomica,
  });

  // Ajuste por impacto lunar real en horizonte de 7 días, duración útil y obstrucción local
  const penalizacionLunarExtra = Math.round((iluminacionEfectiva / 100) * 26);
  const penalizacionDuracion = duracionMinutos < 120 ? Math.round(((120 - duracionMinutos) / 120) * 12) : 0;
  const ajusteObjetivos = evaluarAjusteObjetivosPlan(
    objetivosIds,
    claveDiaCivil,
    ubicacion,
    perfilHorizonte
  );
  const penalizacionHorizonte = resumenHorizonte.esDespejado
    ? 0
    : Math.round(
        acotar(resumenHorizonte.porcentajeCieloObstruido / 100, 0, 1) * 26
      );

  let puntuacionAstronomicaBruta =
    indiceBase.puntuacion -
    penalizacionLunarExtra -
    penalizacionDuracion -
    penalizacionHorizonte +
    ajusteObjetivos;
  if (!tieneOscuridadAstronomica) {
    puntuacionAstronomicaBruta = Math.min(54, puntuacionAstronomicaBruta);
  }
  const puntuacionAstronomica = Math.round(acotar(puntuacionAstronomicaBruta, 0, 100));

  // Cobertura Open-Meteo 48 h estricta (jamás extrapolar a días sin muestras reales)
  const muestrasEnVentana = muestrasNubes.filter(
    (m) =>
      m.instanteMs >= inicioVentanaMs - MARGEN_MUESTRA_NUBES_MS &&
      m.instanteMs <= finVentanaMs + MARGEN_MUESTRA_NUBES_MS
  );
  const fuenteNubes: TipoFuenteNubesVentana =
    muestrasEnVentana.length > 0 ? 'open_meteo_48h' : 'solo_astronomica';

  const nubosidadMediaPorcentaje =
    fuenteNubes === 'open_meteo_48h'
      ? Math.round(
          acotar(
            muestrasEnVentana.reduce((acc, m) => acc + m.nubosidadPorcentaje, 0) /
              muestrasEnVentana.length,
            0,
            100
          )
        )
      : null;

  let puntuacionTotal = puntuacionAstronomica;
  if (nubosidadMediaPorcentaje !== null && nubosidadMediaPorcentaje > 15) {
    const fraccionPenalizacion = ((nubosidadMediaPorcentaje - 15) / 85) * 0.82;
    puntuacionTotal = Math.round(
      acotar(puntuacionAstronomica * (1 - fraccionPenalizacion), 0, 100)
    );
  }

  const nivel = clasificarNivelVentana(puntuacionTotal, true);
  const factorLimitanteTexto = determinarFactorLimitanteVentana({
    tieneOscuridad: true,
    tieneOscuridadAstronomica,
    nubosidadMedia: nubosidadMediaPorcentaje,
    iluminacionLunarPct: iluminacionLunarPorcentaje,
    iluminacionEfectiva,
    escalaBortle,
    puntuacionTotal,
    resumenHorizonte,
  });

  return {
    claveDiaCivil,
    inicioIso: new Date(inicioVentanaMs).toISOString(),
    finIso: new Date(finVentanaMs).toISOString(),
    duracionMinutos,
    puntuacionTotal,
    puntuacionAstronomica,
    nivel,
    iluminacionLunarPorcentaje,
    lunaBajoHorizontePorcentaje,
    fuenteNubes,
    nubosidadMediaPorcentaje,
    factorLimitanteTexto,
    esMejorVentana: false,
  };
}

function compararCandidatosMejor(
  a: CandidatoVentanaNocturna,
  b: CandidatoVentanaNocturna
): number {
  if (b.puntuacionTotal !== a.puntuacionTotal) {
    return b.puntuacionTotal - a.puntuacionTotal;
  }
  const nubesA = a.fuenteNubes === 'open_meteo_48h' ? 1 : 0;
  const nubesB = b.fuenteNubes === 'open_meteo_48h' ? 1 : 0;
  if (nubesB !== nubesA) {
    return nubesB - nubesA;
  }
  if (b.puntuacionAstronomica !== a.puntuacionAstronomica) {
    return b.puntuacionAstronomica - a.puntuacionAstronomica;
  }
  if (b.duracionMinutos !== a.duracionMinutos) {
    return b.duracionMinutos - a.duracionMinutos;
  }
  return a.claveDiaCivil.localeCompare(b.claveDiaCivil);
}

function guardarEnCacheLru(clave: string, valor: ResumenVentanasOptimas): void {
  if (cacheVentanasOptimas.has(clave)) {
    cacheVentanasOptimas.delete(clave);
  } else if (cacheVentanasOptimas.size >= MAX_ENTRADAS_CACHE_VENTANAS) {
    const primeraClave = cacheVentanasOptimas.keys().next().value;
    if (typeof primeraClave === 'string') {
      cacheVentanasOptimas.delete(primeraClave);
    }
  }
  cacheVentanasOptimas.set(clave, valor);
}

/**
 * Limpia la caché LRU en memoria del analizador de ventanas óptimas.
 */
export function limpiarCacheVentanasOptimas(): void {
  cacheVentanasOptimas.clear();
}

/**
 * Analiza de forma determinista y 100% offline las próximas `N` noches (7 por defecto)
 * combinando oscuridad astronómica/náutica, fase y altura lunar, escala Bortle,
 * objetivos opcionales del Planificador y previsión de nubes Open-Meteo 48 h cuando exista.
 *
 * Nunca depende de `Date.now()` ni del reloj por segundo del Time-Lapse.
 */
export function analizarVentanasOptimasOffline(
  parametros: ParametrosAnalisisVentanaOptima
): ResumenVentanasOptimas {
  const latitud = sanitizarLatitud(parametros.latitud);
  const longitud = sanitizarLongitud(parametros.longitud);
  const zonaHorariaIANA = normalizarZonaHoraria(
    parametros.zonaHorariaIANA,
    latitud,
    longitud
  );
  const escalaBortle = sanitizarBortle(parametros.escalaBortle);
  const diasEvaluados = sanitizarDiasHorizonte(parametros.diasHorizonte);
  const umbralAlerta = sanitizarUmbralAlerta(parametros.umbralPuntuacionAlerta);
  const claveDiaCivilBase = esClaveDiaCivilValida(parametros.claveDiaCivilInicio)
    ? parametros.claveDiaCivilInicio.trim()
    : obtenerClaveDiaCivil(new Date(), zonaHorariaIANA);

  const firmaObjetivos = construirFirmaObjetivos(parametros.objetivosIds);
  const firmaPrevisionNubes = construirFirmaPrevisionNubes(parametros.horariosNubosidad48h);
  const resumenHorizonte = resumirPerfilHorizonte(parametros.perfilHorizonte);

  const claveCache = [
    claveDiaCivilBase,
    String(diasEvaluados),
    latitud.toFixed(3),
    longitud.toFixed(3),
    zonaHorariaIANA,
    String(escalaBortle),
    String(umbralAlerta),
    firmaObjetivos,
    firmaPrevisionNubes,
    resumenHorizonte.firma,
  ].join('|');

  const enCache = cacheVentanasOptimas.get(claveCache);
  if (enCache) {
    // Refrescar orden LRU
    cacheVentanasOptimas.delete(claveCache);
    cacheVentanasOptimas.set(claveCache, enCache);
    return enCache;
  }

  const muestrasNubes = normalizarMuestrasNubosidad(parametros.horariosNubosidad48h);
  const objetivosIds =
    Array.isArray(parametros.objetivosIds) && parametros.objetivosIds.length > 0
      ? Array.from(
          new Set(parametros.objetivosIds.map((id) => id.trim()).filter((id) => id.length > 0))
        )
      : [];

  const observador = new Astronomy.Observer(latitud, longitud, 0);
  const ubicacion: Ubicacion = {
    nombre: 'Observatorio',
    latitud,
    longitud,
    altitud: 0,
    bortle: escalaBortle,
    timezone: zonaHorariaIANA,
  };

  const evaluadas: CandidatoVentanaNocturna[] = [];
  for (let i = 0; i < diasEvaluados; i += 1) {
    const claveDia = desplazarClaveDiaCivil(claveDiaCivilBase, i);
    evaluadas.push(
      evaluarNocheIndividual({
        claveDiaCivil: claveDia,
        latitud,
        longitud,
        zonaHorariaIANA,
        escalaBortle,
        observador,
        ubicacion,
        muestrasNubes,
        objetivosIds,
        perfilHorizonte: parametros.perfilHorizonte,
        resumenHorizonte,
      })
    );
  }

  const ordenadasParaMejor = [...evaluadas].sort(compararCandidatosMejor);
  const claveMejor = ordenadasParaMejor[0]?.claveDiaCivil ?? null;

  const ventanas: CandidatoVentanaNocturna[] = evaluadas.map((ventana) => ({
    ...ventana,
    esMejorVentana: claveMejor !== null && ventana.claveDiaCivil === claveMejor,
  }));

  const mejorVentana = ventanas.find((v) => v.esMejorVentana) ?? null;
  const tienePrevisionNubes = ventanas.some((v) => v.fuenteNubes === 'open_meteo_48h');

  const alertaRecomendada =
    mejorVentana !== null &&
    mejorVentana.puntuacionTotal >= umbralAlerta &&
    mejorVentana.duracionMinutos > 0;

  let motivoSinAlerta: string | null = null;
  if (!alertaRecomendada) {
    if (!mejorVentana) {
      motivoSinAlerta = 'No se encontraron ventanas nocturnas evaluables en el horizonte indicado.';
    } else if (mejorVentana.duracionMinutos === 0) {
      motivoSinAlerta = `${mejorVentana.factorLimitanteTexto}. Ninguna noche ofrece oscuridad suficiente.`;
    } else {
      motivoSinAlerta = `${mejorVentana.factorLimitanteTexto}; ninguna noche alcanza ${umbralAlerta}/100. La menos desfavorable es ${mejorVentana.claveDiaCivil} (${mejorVentana.puntuacionTotal}/100).`;
    }
  }

  const resumen: ResumenVentanasOptimas = {
    claveDiaCivilBase,
    zonaHorariaIANA,
    diasEvaluados,
    mejorVentana,
    ventanas,
    alertaRecomendada,
    motivoSinAlerta,
    tienePrevisionNubes,
  };

  guardarEnCacheLru(claveCache, resumen);
  return resumen;
}

/**
 * Formatea la franja horaria de una ventana nocturna en la zona horaria IANA explícita (`HH:mm–HH:mm`).
 */
export function formatearFranjaVentanaIana(
  inicioIso: string,
  finIso: string,
  zonaHorariaIANA: string
): string {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIANA);
  const inicioMs = Date.parse(inicioIso);
  const finMs = Date.parse(finIso);
  if (!Number.isFinite(inicioMs) || !Number.isFinite(finMs)) return '—';
  const hInicio = formatearHoraCurvaIANA(inicioMs, tzSegura);
  const hFin = formatearHoraCurvaIANA(finMs, tzSegura);
  return `${hInicio}–${hFin}`;
}

/**
 * Construye un evento compatible con `generarContenidoIcsEvento` (`exportarCalendarioIcs.ts`)
 * a partir de una ventana nocturna evaluada, incluyendo puntuación, iluminación lunar,
 * previsión de nubes o nota offline, factor limitante y referencia de zona horaria IANA.
 */
export function construirEventoIcsVentanaOptima(
  ventana: CandidatoVentanaNocturna,
  zonaHorariaIANA: string,
  nombreUbicacion?: string
): EfemerideAnual {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIANA);
  const siglaZona = obtenerSiglaZonaHorariaIANA(ventana.claveDiaCivil, tzSegura);
  const franjaLocal = formatearFranjaVentanaIana(ventana.inicioIso, ventana.finIso, tzSegura);
  const horarioLocalTexto = `${franjaLocal} ${siglaZona}`;

  const inicioMs = Date.parse(ventana.inicioIso);
  const finMs = Date.parse(ventana.finIso);
  const inicioValidoMs = Number.isFinite(inicioMs) ? inicioMs : Date.UTC(2026, 0, 1, 21, 0);
  const finValidoMs =
    Number.isFinite(finMs) && finMs > inicioValidoMs
      ? finMs
      : inicioValidoMs + Math.max(30, ventana.duracionMinutos || 60) * 60_000;
  const picoMs = Math.round((inicioValidoMs + finValidoMs) / 2);

  const textoNubes =
    ventana.fuenteNubes === 'open_meteo_48h' && ventana.nubosidadMediaPorcentaje !== null
      ? `Nubosidad media prevista (Open-Meteo 48 h): ${ventana.nubosidadMediaPorcentaje}%`
      : 'Cálculo astronómico offline (sin previsión de nubes)';

  const metricaNubesCorta =
    ventana.nubosidadMediaPorcentaje !== null
      ? `Nubes ${ventana.nubosidadMediaPorcentaje}%`
      : 'Offline astronómico';

  const lineasDetalle: string[] = [
    `Puntuación de observación: ${ventana.puntuacionTotal}/100 (astronómica ${ventana.puntuacionAstronomica}/100).`,
    `Iluminación lunar: ${ventana.iluminacionLunarPorcentaje}% (Luna bajo el horizonte el ${ventana.lunaBajoHorizontePorcentaje}% de la ventana).`,
    `${textoNubes}.`,
    `Factor principal: ${ventana.factorLimitanteTexto}.`,
    `Zona horaria de referencia (IANA): ${tzSegura} (${siglaZona}).`,
  ];

  if (nombreUbicacion && nombreUbicacion.trim().length > 0) {
    lineasDetalle.push(`Observatorio: ${nombreUbicacion.trim()}.`);
  }

  return {
    id: `ventana-optima-${ventana.claveDiaCivil}`,
    categoria: 'fase_lunar',
    titulo: `Ventana óptima de observación (${ventana.puntuacionTotal}/100)`,
    subtitulo: `Puntuación ${ventana.puntuacionTotal}/100 · Luna ${ventana.iluminacionLunarPorcentaje}%`,
    claveDiaCivil: ventana.claveDiaCivil,
    claveMes: ventana.claveDiaCivil.slice(0, 7),
    instanteInicioIsoUtc: new Date(inicioValidoMs).toISOString(),
    instantePicoIsoUtc: new Date(picoMs).toISOString(),
    instanteFinIsoUtc: new Date(finValidoMs).toISOString(),
    horarioLocalTexto,
    metricaResumen: `${ventana.puntuacionTotal}/100 · Luna ${ventana.iluminacionLunarPorcentaje}% · ${metricaNubesCorta}`,
    astroIdBoveda: null,
    visibilidadLocal:
      ventana.nivel === 'optima' || ventana.nivel === 'favorable'
        ? 'optima'
        : ventana.nivel === 'aceptable'
          ? 'parcial_horizonte'
          : 'no_visible',
    altitudPicoDeg: null,
    resumenVisibilidad: ventana.factorLimitanteTexto,
    descripcionDetalle: lineasDetalle.join('\n'),
  };
}

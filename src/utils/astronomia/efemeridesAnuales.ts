import * as Astronomy from 'astronomy-engine';
import { evaluarCondicionLunarLluvia } from '../../core/eventsCalculator';
import { LLUVIAS_ESTRELLAS } from '../../data/meteorShowers';
import type {
  ContactoEclipse,
  DetalleEclipseEfemeride,
  EfemerideAnual,
  EstadoVisibilidadLocal,
  FaseContactoEclipse,
  InterferenciaLunarLluvia,
  ParametrosEfemeridesAnuales,
  TipoEclipse,
  Ubicacion,
} from '../../types/astronomy';
import {
  crearFechaUTCDesdeCivil,
  formatearHoraEnZona,
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
  obtenerComponentesDiaCivil,
} from '../lunarCalculations';
import { calcularAltitudRadiante } from './tasaMeteoros';

/** Límite rígido de iteraciones para búsquedas planetarias/eclipses de astronomy-engine. */
const MAX_ITERACIONES_BUSQUEDA = 64;
/** Límite rígido para ciclos lunares (~29.5 días, hasta 18 meses = ~76 eventos). */
const MAX_ITERACIONES_LUNARES = 96;
/** Capacidad máxima de la caché LRU de efemérides anuales. */
const MAX_ENTRADAS_CACHE_LRU = 16;

const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 3_600_000;
const MS_POR_DIA = 86_400_000;

const RADIO_SOLAR_KM = 695_700;
const RADIO_ECUATORIAL_TIERRA_KM = 6_378.137;
/** Factor de agrandamiento atmosférico terrestre de Danjon para los conos de sombra lunar. */
const FACTOR_ATMOSFERA_DANJON = 1.01;

export const UMBRAL_SUPERLUNA_KM = 360_000;
export const UMBRAL_MICROLUNA_KM = 405_000;

export const NOTA_SEGURIDAD_SOLAR_ISO =
  'PELIGRO OCULAR: Nunca observes el Sol a simple vista ni con prismáticos o telescopio sin un filtro solar certificado ISO 12312-2 colocado en la abertura frontal.';

export const NOTA_SEGURIDAD_LUNAR =
  'Observación completamente segura a simple vista, con prismáticos o mediante telescopio sin necesidad de filtros protectores.';

const cacheEfemeridesLru = new Map<string, ReadonlyArray<EfemerideAnual>>();
const cacheFmtAbrevZona = new Map<string, Intl.DateTimeFormat>();
const cacheFmtFechaCorta = new Map<string, Intl.DateTimeFormat>();
const cacheFmtHora24 = new Map<string, Intl.DateTimeFormat>();
const cacheFmtMesLargo = new Map<string, Intl.DateTimeFormat>();

function obtenerFmtAbrevZona(tzSegura: string): Intl.DateTimeFormat {
  let fmt = cacheFmtAbrevZona.get(tzSegura);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('es-ES', {
      timeZone: tzSegura,
      timeZoneName: 'short',
    });
    cacheFmtAbrevZona.set(tzSegura, fmt);
  }
  return fmt;
}

function obtenerFmtFechaCorta(tzSegura: string): Intl.DateTimeFormat {
  let fmt = cacheFmtFechaCorta.get(tzSegura);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('es-ES', {
      timeZone: tzSegura,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    cacheFmtFechaCorta.set(tzSegura, fmt);
  }
  return fmt;
}

function obtenerFmtHora24(tzSegura: string): Intl.DateTimeFormat {
  let fmt = cacheFmtHora24.get(tzSegura);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('es-ES', {
      timeZone: tzSegura,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    cacheFmtHora24.set(tzSegura, fmt);
  }
  return fmt;
}

function obtenerFmtMesLargo(tzSegura: string): Intl.DateTimeFormat {
  let fmt = cacheFmtMesLargo.get(tzSegura);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('es-ES', {
      timeZone: tzSegura,
      month: 'long',
      year: 'numeric',
    });
    cacheFmtMesLargo.set(tzSegura, fmt);
  }
  return fmt;
}

const PLANETAS_EXTERIORES: ReadonlyArray<{
  body: Astronomy.Body;
  nombre: string;
  idBoveda: string;
}> = [
  { body: Astronomy.Body.Mars, nombre: 'Marte', idBoveda: 'Mars' },
  { body: Astronomy.Body.Jupiter, nombre: 'Júpiter', idBoveda: 'Jupiter' },
  { body: Astronomy.Body.Saturn, nombre: 'Saturno', idBoveda: 'Saturn' },
  { body: Astronomy.Body.Uranus, nombre: 'Urano', idBoveda: 'Uranus' },
  { body: Astronomy.Body.Neptune, nombre: 'Neptuno', idBoveda: 'Neptune' },
];

const PLANETAS_INTERIORES: ReadonlyArray<{
  body: Astronomy.Body;
  nombre: string;
  idBoveda: string;
}> = [
  { body: Astronomy.Body.Mercury, nombre: 'Mercurio', idBoveda: 'Mercury' },
  { body: Astronomy.Body.Venus, nombre: 'Venus', idBoveda: 'Venus' },
];

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function formatearMilesEs(entero: number): string {
  const redondeado = Math.round(entero);
  return String(redondeado).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * Vacía la caché LRU del motor anual de efemérides (útil para aislamiento en pruebas unitarias).
 */
export function limpiarCacheEfemeridesAnuales(): void {
  cacheEfemeridesLru.clear();
}

/**
 * Obtiene la clave de día civil `YYYY-MM-DD` en la zona horaria IANA indicada.
 */
export function obtenerClaveDiaCivilIana(fecha: Date, zonaHorariaIana: string): string {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  return obtenerClaveDiaCivil(fecha, tzSegura);
}

/**
 * Obtiene la clave mensual `YYYY-MM` en la zona horaria IANA indicada.
 */
export function obtenerClaveMesIana(fecha: Date, zonaHorariaIana: string): string {
  return obtenerClaveDiaCivilIana(fecha, zonaHorariaIana).slice(0, 7);
}

/**
 * Formatea fecha corta (ej. "12 ago 2026") en la zona horaria IANA reutilizando instancia cacheada.
 */
export function formatearFechaCortaIana(fecha: Date, zonaHorariaIana: string): string {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return '—';
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  try {
    return obtenerFmtFechaCorta(tzSegura).format(fecha);
  } catch {
    return obtenerClaveDiaCivil(fecha, tzSegura);
  }
}

function formatearHoraCacheadaIana(fecha: Date, tzSegura: string): string {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return '—';
  try {
    return obtenerFmtHora24(tzSegura).format(fecha);
  } catch {
    return formatearHoraEnZona(fecha, tzSegura);
  }
}

/**
 * Obtiene la abreviatura horaria local (`CET`, `CEST`, `GMT-3`, `UTC`, etc.) para un instante dado
 * respetando cambios de horario de verano/invierno (DST) en la zona IANA.
 */
export function obtenerAbreviaturaZonaIana(fecha: Date, zonaHorariaIana: string): string {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return 'UTC';
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  try {
    const partes = obtenerFmtAbrevZona(tzSegura).formatToParts(fecha);
    const zonaParte = partes.find((p) => p.type === 'timeZoneName');
    return zonaParte && zonaParte.value.trim().length > 0 ? zonaParte.value.trim() : tzSegura;
  } catch {
    return tzSegura;
  }
}

/**
 * Formatea fecha y hora completas en español para la zona horaria IANA del observatorio
 * (ej. "12 ago 2026, 20:29 CEST").
 */
export function formatearFechaHoraIana(fecha: Date, zonaHorariaIana: string): string {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) return '—';
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  try {
    const fechaTexto = obtenerFmtFechaCorta(tzSegura).format(fecha);
    const horaTexto = formatearHoraCacheadaIana(fecha, tzSegura);
    const abrev = obtenerAbreviaturaZonaIana(fecha, tzSegura);
    return `${fechaTexto}, ${horaTexto} ${abrev}`;
  } catch {
    return `${obtenerClaveDiaCivil(fecha, tzSegura)} ${formatearHoraEnZona(fecha, tzSegura)}`;
  }
}

/**
 * Formatea el título legible de una clave mensual `YYYY-MM` en español (ej. "Agosto de 2026").
 */
export function formatearEtiquetaMesIana(claveMes: string, zonaHorariaIana: string): string {
  const coincidencia = /^(\d{4})-(\d{2})$/.exec(claveMes.trim());
  if (!coincidencia) return claveMes;
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  if (mes < 1 || mes > 12) return claveMes;
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  const fechaRef = crearFechaUTCDesdeCivil(anio, mes, 15, 12, 0, tzSegura);
  try {
    const crudo = obtenerFmtMesLargo(tzSegura).format(fechaRef);
    return crudo.charAt(0).toUpperCase() + crudo.slice(1);
  } catch {
    return claveMes;
  }
}

function formatearRangoHorarioEvento(
  inicio: Date,
  pico: Date,
  fin: Date,
  zonaHorariaIana: string
): string {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  const abrev = obtenerAbreviaturaZonaIana(pico, tzSegura);
  if (Math.abs(fin.getTime() - inicio.getTime()) < MS_POR_MINUTO) {
    return `${formatearHoraCacheadaIana(pico, tzSegura)} ${abrev}`;
  }
  return `${formatearHoraCacheadaIana(inicio, tzSegura)}–${formatearHoraCacheadaIana(fin, tzSegura)} ${abrev}`;
}

function diasEnMesCivil(anio: number, mes1a12: number): number {
  return new Date(Date.UTC(anio, mes1a12, 0)).getUTCDate();
}

function parsearClaveDiaCivilSegura(
  claveCruda: string,
  zonaHorariaIana: string
): { anio: number; mes: number; dia: number; claveDiaCivil: string } {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(claveCruda.trim());
  if (coincidencia) {
    const anio = Number(coincidencia[1]);
    const mes = Number(coincidencia[2]);
    const dia = Number(coincidencia[3]);
    if (
      Number.isFinite(anio) &&
      anio >= 1900 &&
      anio <= 2200 &&
      mes >= 1 &&
      mes <= 12 &&
      dia >= 1 &&
      dia <= diasEnMesCivil(anio, mes)
    ) {
      return {
        anio,
        mes,
        dia,
        claveDiaCivil: `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`,
      };
    }
  }
  return obtenerComponentesDiaCivil(new Date(), zonaHorariaIana);
}

function calcularLimitesVentanaAnualUtc(
  claveInicio: { anio: number; mes: number; dia: number },
  mesesVentana: number,
  zonaHorariaIana: string
): { inicioUtc: Date; finUtc: Date; anioInicio: number; anioFin: number } {
  const inicioUtc = crearFechaUTCDesdeCivil(
    claveInicio.anio,
    claveInicio.mes,
    claveInicio.dia,
    0,
    0,
    zonaHorariaIana
  );

  const indiceMesTotal = (claveInicio.mes - 1) + mesesVentana;
  const anioDestino = claveInicio.anio + Math.floor(indiceMesTotal / 12);
  const mesDestino = (indiceMesTotal % 12) + 1;
  const diaDestino = Math.min(claveInicio.dia, diasEnMesCivil(anioDestino, mesDestino));

  const finExclusivo = crearFechaUTCDesdeCivil(
    anioDestino,
    mesDestino,
    diaDestino,
    0,
    0,
    zonaHorariaIana
  );
  const finUtc = new Date(Math.max(inicioUtc.getTime() + MS_POR_DIA, finExclusivo.getTime() - 1));

  return {
    inicioUtc,
    finUtc,
    anioInicio: claveInicio.anio,
    anioFin: anioDestino,
  };
}

function calcularCoordenadasHorizontalesCuerpo(
  cuerpo: Astronomy.Body,
  fecha: Date,
  observador: Astronomy.Observer
): { altitudDeg: number; azimutDeg: number } {
  const eq = Astronomy.Equator(cuerpo, fecha, observador, true, true);
  const hor = Astronomy.Horizon(fecha, observador, eq.ra, eq.dec, 'normal');
  return {
    altitudDeg: Number(hor.altitude.toFixed(1)),
    azimutDeg: Number(hor.azimuth.toFixed(1)),
  };
}

/**
 * Calcula la fracción del disco principal (radio = 1) cubierta por un disco ocultador
 * de radio `radioOcultador` cuya distancia entre centros es `distancia`.
 */
export function calcularFraccionAreaSolapadaDiscos(
  radioOcultador: number,
  distancia: number
): number {
  if (!Number.isFinite(radioOcultador) || !Number.isFinite(distancia) || radioOcultador <= 0) {
    return 0;
  }
  const r1 = 1;
  const r2 = radioOcultador;
  const d = Math.max(0, distancia);

  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) {
    if (r2 >= r1) return 1;
    return acotar((r2 * r2) / (r1 * r1), 0, 1);
  }

  const cosAlfa = acotar((d * d + r1 * r1 - r2 * r2) / (2 * d * r1), -1, 1);
  const cosBeta = acotar((d * d + r2 * r2 - r1 * r1) / (2 * d * r2), -1, 1);
  const terminoRaiz = Math.max(
    0,
    (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)
  );

  const areaInterseccion =
    r1 * r1 * Math.acos(cosAlfa) +
    r2 * r2 * Math.acos(cosBeta) -
    0.5 * Math.sqrt(terminoRaiz);

  return acotar(areaInterseccion / (Math.PI * r1 * r1), 0, 1);
}

/**
 * Invierte numéricamente `calcularFraccionAreaSolapadaDiscos` por bisección para obtener
 * la distancia normalizada entre centros que produce `fraccionObjetivo` en `[0, 1]`.
 */
function invertirDistanciaDesdeFraccionSolapada(
  radioOcultador: number,
  fraccionObjetivo: number
): number {
  const maxFraccionPosible = radioOcultador >= 1 ? 1 : radioOcultador * radioOcultador;
  const objetivo = acotar(fraccionObjetivo, 0, maxFraccionPosible);

  if (objetivo <= 0.0001) return radioOcultador + 1;
  if (objetivo >= maxFraccionPosible - 0.0001) {
    return Math.abs(1 - radioOcultador);
  }

  let inf = Math.abs(1 - radioOcultador);
  let sup = 1 + radioOcultador;

  for (let i = 0; i < 28; i += 1) {
    const medio = 0.5 * (inf + sup);
    const fraccion = calcularFraccionAreaSolapadaDiscos(radioOcultador, medio);
    if (fraccion > objetivo) {
      inf = medio;
    } else {
      sup = medio;
    }
  }

  return Number((0.5 * (inf + sup)).toFixed(4));
}

function calcularRadiosSombraLunarNorm(instantePico: Date): {
  radioUmbraNorm: number;
  radioPenumbraNorm: number;
} {
  try {
    const libracion = Astronomy.Libration(instantePico);
    const ilumSol = Astronomy.Illumination(Astronomy.Body.Sun, instantePico);
    const semiDiamLunaDeg = Math.max(0.22, libracion.diam_deg / 2);
    const distSolKm = Math.max(140_000_000, ilumSol.geo_dist * Astronomy.KM_PER_AU);

    const paralajeLunaDeg =
      Math.asin(acotar(RADIO_ECUATORIAL_TIERRA_KM / libracion.dist_km, 0.01, 0.03)) *
      Astronomy.RAD2DEG;
    const paralajeSolDeg =
      Math.asin(RADIO_ECUATORIAL_TIERRA_KM / distSolKm) * Astronomy.RAD2DEG;
    const semiDiamSolDeg = Math.asin(RADIO_SOLAR_KM / distSolKm) * Astronomy.RAD2DEG;

    const radioUmbraDeg =
      FACTOR_ATMOSFERA_DANJON * (paralajeLunaDeg + paralajeSolDeg - semiDiamSolDeg);
    const radioPenumbraDeg =
      FACTOR_ATMOSFERA_DANJON * (paralajeLunaDeg + paralajeSolDeg + semiDiamSolDeg);

    return {
      radioUmbraNorm: Number(acotar(radioUmbraDeg / semiDiamLunaDeg, 2.3, 3.1).toFixed(4)),
      radioPenumbraNorm: Number(acotar(radioPenumbraDeg / semiDiamLunaDeg, 4.1, 5.4).toFixed(4)),
    };
  } catch {
    return {
      radioUmbraNorm: 2.65,
      radioPenumbraNorm: 4.72,
    };
  }
}

function calcularRadioLunarSobreSolNorm(instantePico: Date, tipo: TipoEclipse): number {
  let razon = 1.0;
  try {
    const libracion = Astronomy.Libration(instantePico);
    const ilumSol = Astronomy.Illumination(Astronomy.Body.Sun, instantePico);
    const distSolKm = Math.max(140_000_000, ilumSol.geo_dist * Astronomy.KM_PER_AU);
    const diamSolDeg = 2 * Math.asin(RADIO_SOLAR_KM / distSolKm) * Astronomy.RAD2DEG;
    if (diamSolDeg > 0.1) {
      razon = libracion.diam_deg / diamSolDeg;
    }
  } catch {
    razon = tipo === 'solar_anular' ? 0.95 : 1.03;
  }

  if (tipo === 'solar_total') {
    return Number(acotar(Math.max(1.018, razon), 1.018, 1.09).toFixed(4));
  }
  if (tipo === 'solar_anular') {
    return Number(acotar(Math.min(0.982, razon), 0.89, 0.982).toFixed(4));
  }
  return Number(acotar(razon, 0.9, 1.08).toFixed(4));
}

function construirContacto(
  codigo: FaseContactoEclipse,
  etiqueta: string,
  fecha: Date,
  altitudDeg: number,
  zonaHorariaIana: string
): ContactoEclipse {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  return {
    codigo,
    etiqueta,
    instanteIsoUtc: fecha.toISOString(),
    horaLocalTexto: formatearHoraCacheadaIana(fecha, tzSegura),
    altitudDeg: Number(altitudDeg.toFixed(1)),
  };
}

function estimarAltitudCulminacionSuperior(
  cuerpo: Astronomy.Body,
  fecha: Date,
  observador: Astronomy.Observer
): number {
  const eq = Astronomy.Equator(cuerpo, fecha, observador, true, true);
  const altGeom = acotar(90 - Math.abs(observador.latitude - eq.dec), -90, 90);
  const refraccion = Astronomy.Refraction('normal', altGeom);
  return Number(acotar(altGeom + refraccion, -90, 90).toFixed(1));
}

function generarEclipsesLunares(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];
  let previoPicoMs = -Infinity;
  let eclipse: Astronomy.LunarEclipseInfo;

  try {
    eclipse = Astronomy.SearchLunarEclipse(new Date(inicioMs - 2 * MS_POR_DIA));
  } catch {
    return resultados;
  }

  for (let iter = 0; iter < MAX_ITERACIONES_BUSQUEDA; iter += 1) {
    const fechaPico = eclipse.peak.date;
    const picoMs = fechaPico.getTime();
    if (!Number.isFinite(picoMs) || picoMs <= previoPicoMs) {
      break;
    }
    previoPicoMs = picoMs;

    if (picoMs > finMs + 2 * MS_POR_DIA) {
      break;
    }

    if (picoMs >= inicioMs && picoMs <= finMs) {
      const kindStr = String(eclipse.kind).toLowerCase();
      const tipo: TipoEclipse =
        kindStr === 'total'
          ? 'lunar_total'
          : kindStr === 'partial'
            ? 'lunar_parcial'
            : 'lunar_penumbral';

      const sdPenum =
        Number.isFinite(eclipse.sd_penum) && eclipse.sd_penum > 0 ? eclipse.sd_penum : 90;
      const sdPartial =
        Number.isFinite(eclipse.sd_partial) && eclipse.sd_partial > 0 ? eclipse.sd_partial : 0;
      const sdTotal =
        Number.isFinite(eclipse.sd_total) && eclipse.sd_total > 0 ? eclipse.sd_total : 0;

      const fechaP1 = new Date(picoMs - sdPenum * MS_POR_MINUTO);
      const fechaP4 = new Date(picoMs + sdPenum * MS_POR_MINUTO);

      const contactos: ContactoEclipse[] = [];
      const posP1 = calcularCoordenadasHorizontalesCuerpo(
        Astronomy.Body.Moon,
        fechaP1,
        observador
      );
      contactos.push(
        construirContacto('P1', 'Entrada en penumbra', fechaP1, posP1.altitudDeg, zonaHorariaIana)
      );

      if (sdPartial > 0) {
        const fechaU1 = new Date(picoMs - sdPartial * MS_POR_MINUTO);
        const posU1 = calcularCoordenadasHorizontalesCuerpo(
          Astronomy.Body.Moon,
          fechaU1,
          observador
        );
        contactos.push(
          construirContacto('U1', 'Entrada en umbra', fechaU1, posU1.altitudDeg, zonaHorariaIana)
        );
      }

      if (sdTotal > 0) {
        const fechaU2 = new Date(picoMs - sdTotal * MS_POR_MINUTO);
        const posU2 = calcularCoordenadasHorizontalesCuerpo(
          Astronomy.Body.Moon,
          fechaU2,
          observador
        );
        contactos.push(
          construirContacto('U2', 'Inicio de totalidad', fechaU2, posU2.altitudDeg, zonaHorariaIana)
        );
      }

      const posMax = calcularCoordenadasHorizontalesCuerpo(
        Astronomy.Body.Moon,
        fechaPico,
        observador
      );
      contactos.push(
        construirContacto('MAX', 'Máximo del eclipse', fechaPico, posMax.altitudDeg, zonaHorariaIana)
      );

      if (sdTotal > 0) {
        const fechaU3 = new Date(picoMs + sdTotal * MS_POR_MINUTO);
        const posU3 = calcularCoordenadasHorizontalesCuerpo(
          Astronomy.Body.Moon,
          fechaU3,
          observador
        );
        contactos.push(
          construirContacto('U3', 'Fin de totalidad', fechaU3, posU3.altitudDeg, zonaHorariaIana)
        );
      }

      if (sdPartial > 0) {
        const fechaU4 = new Date(picoMs + sdPartial * MS_POR_MINUTO);
        const posU4 = calcularCoordenadasHorizontalesCuerpo(
          Astronomy.Body.Moon,
          fechaU4,
          observador
        );
        contactos.push(
          construirContacto('U4', 'Salida de umbra', fechaU4, posU4.altitudDeg, zonaHorariaIana)
        );
      }

      const posP4 = calcularCoordenadasHorizontalesCuerpo(
        Astronomy.Body.Moon,
        fechaP4,
        observador
      );
      contactos.push(
        construirContacto('P4', 'Salida de penumbra', fechaP4, posP4.altitudDeg, zonaHorariaIana)
      );

      const { radioUmbraNorm, radioPenumbraNorm } = calcularRadiosSombraLunarNorm(fechaPico);
      let separacionMinimaNorm: number;
      let magnitud: number;
      let oscurecimientoPct: number;

      if (tipo === 'lunar_total') {
        const denom = Math.max(1, sdPartial * sdPartial - sdTotal * sdTotal);
        const vCuadrado = (4 * radioUmbraNorm) / denom;
        const dMinCuadrado = Math.max(
          0,
          Math.pow(radioUmbraNorm - 1, 2) - vCuadrado * sdTotal * sdTotal
        );
        separacionMinimaNorm = Number(
          Math.min(radioUmbraNorm - 1.01, Math.sqrt(dMinCuadrado)).toFixed(4)
        );
        magnitud = Number(((radioUmbraNorm + 1 - separacionMinimaNorm) / 2).toFixed(2));
        oscurecimientoPct = 100;
      } else if (tipo === 'lunar_parcial') {
        const fraccionSegura = acotar(eclipse.obscuration, 0.01, 0.99);
        oscurecimientoPct = Math.round(fraccionSegura * 100);
        separacionMinimaNorm = invertirDistanciaDesdeFraccionSolapada(
          radioUmbraNorm,
          fraccionSegura
        );
        magnitud = Number(((radioUmbraNorm + 1 - separacionMinimaNorm) / 2).toFixed(2));
      } else {
        // Eclipse penumbral: la Luna transita únicamente por la penumbra sin tocar la umbra
        const velocidadMediaNormMin = 0.034;
        const cuerdaMediaNorm = velocidadMediaNormMin * sdPenum;
        const dMinBruto = Math.sqrt(
          Math.max(0, Math.pow(radioPenumbraNorm + 1, 2) - cuerdaMediaNorm * cuerdaMediaNorm)
        );
        separacionMinimaNorm = Number(
          acotar(dMinBruto, radioUmbraNorm + 1.04, radioPenumbraNorm + 0.92).toFixed(4)
        );
        magnitud = Number(((radioPenumbraNorm + 1 - separacionMinimaNorm) / 2).toFixed(2));
        oscurecimientoPct = 0;
      }

      const duracionTotalMin = Math.max(1, Math.round(sdPenum * 2));
      const duracionFaseMaximaMin = sdTotal > 0 ? Math.max(1, Math.round(sdTotal * 2)) : null;

      const altMax = posMax.altitudDeg;
      const maxAltContactos = Math.max(...contactos.map((c) => c.altitudDeg));

      let visibilidadLocal: EstadoVisibilidadLocal;
      let resumenVisibilidad: string;
      if (altMax >= 10) {
        visibilidadLocal = 'optima';
        resumenVisibilidad = `Visible en máximo a ${altMax.toFixed(1)}° sobre el horizonte`;
      } else if (maxAltContactos > 0) {
        visibilidadLocal = 'parcial_horizonte';
        resumenVisibilidad =
          altMax > 0
            ? `Visible cerca del horizonte (máximo a ${altMax.toFixed(1)}°)`
            : `Visible parcialmente al orto/ocaso lunar (máx. local ${maxAltContactos.toFixed(1)}°)`;
      } else {
        visibilidadLocal = 'no_visible';
        resumenVisibilidad = `No visible desde tu ubicación actual (Luna a ${altMax.toFixed(1)}°)`;
      }

      const etiquetaTipo =
        tipo === 'lunar_total'
          ? 'Eclipse Lunar Total'
          : tipo === 'lunar_parcial'
            ? 'Eclipse Lunar Parcial'
            : 'Eclipse Lunar Penumbral';

      const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
      const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

      const detalleEclipse: DetalleEclipseEfemeride = {
        tipo,
        magnitud,
        oscurecimientoPct,
        duracionTotalMin,
        duracionFaseMaximaMin,
        instanteInicioIsoUtc: fechaP1.toISOString(),
        instanteMaximoIsoUtc: fechaPico.toISOString(),
        instanteFinIsoUtc: fechaP4.toISOString(),
        separacionMinimaNorm,
        radioOcultadorNorm: radioUmbraNorm,
        radioPenumbraNorm,
        contactos,
        notaSeguridad: NOTA_SEGURIDAD_LUNAR,
      };

      const metricaResumen =
        tipo === 'lunar_penumbral'
          ? `Mag. pen. ${magnitud.toFixed(2)}`
          : `Mag ${magnitud.toFixed(2)} · Umbra ${oscurecimientoPct}%`;

      resultados.push({
        id: `eclipse-lunar-${claveDia}`,
        categoria: 'eclipse_lunar',
        titulo: etiquetaTipo,
        subtitulo:
          duracionFaseMaximaMin !== null
            ? `Totalidad de ${duracionFaseMaximaMin} min · Duración total ${duracionTotalMin} min`
            : `Duración total ${duracionTotalMin} min entre P1 y P4`,
        claveDiaCivil: claveDia,
        claveMes,
        instanteInicioIsoUtc: fechaP1.toISOString(),
        instantePicoIsoUtc: fechaPico.toISOString(),
        instanteFinIsoUtc: fechaP4.toISOString(),
        horarioLocalTexto: formatearRangoHorarioEvento(
          fechaP1,
          fechaPico,
          fechaP4,
          zonaHorariaIana
        ),
        metricaResumen,
        astroIdBoveda: 'Moon',
        visibilidadLocal,
        altitudPicoDeg: altMax,
        resumenVisibilidad,
        descripcionDetalle: `${etiquetaTipo} con magnitud ${magnitud.toFixed(2)}. ${resumenVisibilidad}.`,
        eclipse: detalleEclipse,
      });
    }

    try {
      eclipse = Astronomy.NextLunarEclipse(eclipse.peak);
    } catch {
      break;
    }
  }

  return resultados;
}

function clasificarTipoEclipseSolar(kind: Astronomy.EclipseKind | string): TipoEclipse {
  const limpio = String(kind).toLowerCase();
  if (limpio === 'total') return 'solar_total';
  if (limpio === 'annular') return 'solar_anular';
  return 'solar_parcial';
}

function nombreLegibleEclipseSolar(tipo: TipoEclipse): string {
  switch (tipo) {
    case 'solar_total':
      return 'Eclipse Solar Total';
    case 'solar_anular':
      return 'Eclipse Solar Anular';
    case 'solar_hibrido':
      return 'Eclipse Solar Híbrido';
    case 'solar_parcial':
      return 'Eclipse Solar Parcial';
    default:
      return 'Eclipse Solar';
  }
}

function construirContactosSolaresDesdeInfoLocal(
  infoSimulacion: Astronomy.LocalSolarEclipseInfo,
  observadorUsuario: Astronomy.Observer,
  usarAltitudesDirectas: boolean,
  zonaHorariaIana: string
): ContactoEclipse[] {
  const resolverAltitud = (ev: Astronomy.EclipseEvent): number => {
    if (usarAltitudesDirectas && Number.isFinite(ev.altitude)) {
      return Number(ev.altitude.toFixed(1));
    }
    return calcularCoordenadasHorizontalesCuerpo(
      Astronomy.Body.Sun,
      ev.time.date,
      observadorUsuario
    ).altitudDeg;
  };

  const esAnular = String(infoSimulacion.kind).toLowerCase() === 'annular';
  const contactos: ContactoEclipse[] = [
    construirContacto(
      'C1',
      'Inicio de eclipse parcial',
      infoSimulacion.partial_begin.time.date,
      resolverAltitud(infoSimulacion.partial_begin),
      zonaHorariaIana
    ),
  ];

  if (infoSimulacion.total_begin) {
    contactos.push(
      construirContacto(
        'C2',
        esAnular ? 'Inicio de anularidad' : 'Inicio de totalidad',
        infoSimulacion.total_begin.time.date,
        resolverAltitud(infoSimulacion.total_begin),
        zonaHorariaIana
      )
    );
  }

  contactos.push(
    construirContacto(
      'MAX',
      'Máximo del eclipse',
      infoSimulacion.peak.time.date,
      resolverAltitud(infoSimulacion.peak),
      zonaHorariaIana
    )
  );

  if (infoSimulacion.total_end) {
    contactos.push(
      construirContacto(
        'C3',
        esAnular ? 'Fin de anularidad' : 'Fin de totalidad',
        infoSimulacion.total_end.time.date,
        resolverAltitud(infoSimulacion.total_end),
        zonaHorariaIana
      )
    );
  }

  contactos.push(
    construirContacto(
      'C4',
      'Fin de eclipse parcial',
      infoSimulacion.partial_end.time.date,
      resolverAltitud(infoSimulacion.partial_end),
      zonaHorariaIana
    )
  );

  return contactos;
}

function generarEclipsesSolares(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];
  let previoGlobalMs = -Infinity;
  let global: Astronomy.GlobalSolarEclipseInfo;

  try {
    global = Astronomy.SearchGlobalSolarEclipse(new Date(inicioMs - 2 * MS_POR_DIA));
  } catch {
    return resultados;
  }

  for (let iter = 0; iter < MAX_ITERACIONES_BUSQUEDA; iter += 1) {
    const picoGlobalMs = global.peak.date.getTime();
    if (!Number.isFinite(picoGlobalMs) || picoGlobalMs <= previoGlobalMs) {
      break;
    }
    previoGlobalMs = picoGlobalMs;

    if (picoGlobalMs > finMs + 2 * MS_POR_DIA) {
      break;
    }

    const tipoGlobal = clasificarTipoEclipseSolar(global.kind);
    let coincidenciaLocal: Astronomy.LocalSolarEclipseInfo | null = null;

    try {
      const candidatoLocal = Astronomy.SearchLocalSolarEclipse(
        new Date(picoGlobalMs - 3 * MS_POR_DIA),
        observador
      );
      const difMs = Math.abs(candidatoLocal.peak.time.date.getTime() - picoGlobalMs);
      if (difMs <= 5 * MS_POR_DIA && candidatoLocal.obscuration > 0.0005) {
        coincidenciaLocal = candidatoLocal;
      }
    } catch {
      coincidenciaLocal = null;
    }

    let visibilidadLocal: EstadoVisibilidadLocal;
    let resumenVisibilidad: string;
    let contactos: ContactoEclipse[];
    let tipoSimulacion: TipoEclipse;
    let oscurecimientoFraccion: number;
    let fechaInicio: Date;
    let fechaMaximo: Date;
    let fechaFin: Date;
    let duracionFaseMaximaMin: number | null = null;

    if (coincidenciaLocal) {
      const contactosCandidatos = construirContactosSolaresDesdeInfoLocal(
        coincidenciaLocal,
        observador,
        true,
        zonaHorariaIana
      );
      const altMaxLocal = Number(coincidenciaLocal.peak.altitude.toFixed(1));
      const maxAltAlgunaFase = Math.max(...contactosCandidatos.map((c) => c.altitudDeg));

      if (maxAltAlgunaFase > 0) {
        contactos = contactosCandidatos;
        tipoSimulacion = clasificarTipoEclipseSolar(coincidenciaLocal.kind);
        oscurecimientoFraccion = acotar(coincidenciaLocal.obscuration, 0, 1);
        fechaInicio = coincidenciaLocal.partial_begin.time.date;
        fechaMaximo = coincidenciaLocal.peak.time.date;
        fechaFin = coincidenciaLocal.partial_end.time.date;

        if (coincidenciaLocal.total_begin && coincidenciaLocal.total_end) {
          const difMaxMin =
            (coincidenciaLocal.total_end.time.date.getTime() -
              coincidenciaLocal.total_begin.time.date.getTime()) /
            MS_POR_MINUTO;
          duracionFaseMaximaMin = Number(Math.max(0.1, difMaxMin).toFixed(1));
        }

        if (altMaxLocal >= 10) {
          visibilidadLocal = 'optima';
          resumenVisibilidad = `Visible localmente (${Math.round(oscurecimientoFraccion * 100)}% ocultación · Sol a ${altMaxLocal.toFixed(1)}°)`;
        } else {
          visibilidadLocal = 'parcial_horizonte';
          resumenVisibilidad =
            altMaxLocal > 0
              ? `Visible a baja altura sobre el horizonte (Sol a ${altMaxLocal.toFixed(1)}° en máximo)`
              : `Visible parcialmente al amanecer/atardecer (máx. altitud ${maxAltAlgunaFase.toFixed(1)}°)`;
        }
      } else {
        // El cono intersecta la coordenada pero cuando allí es de noche (Sol < 0°)
        visibilidadLocal = 'no_visible';
        resumenVisibilidad = `No visible desde tu ubicación actual (ocurre de noche, Sol a ${altMaxLocal.toFixed(1)}°)`;
        contactos = contactosCandidatos;
        tipoSimulacion = clasificarTipoEclipseSolar(coincidenciaLocal.kind);
        oscurecimientoFraccion = acotar(coincidenciaLocal.obscuration, 0, 1);
        fechaInicio = coincidenciaLocal.partial_begin.time.date;
        fechaMaximo = coincidenciaLocal.peak.time.date;
        fechaFin = coincidenciaLocal.partial_end.time.date;
      }
    } else {
      // No toca en absoluto la ubicación actual: conservamos contactos globales educativos
      visibilidadLocal = 'no_visible';
      resumenVisibilidad = 'No visible desde tu ubicación actual';
      tipoSimulacion = tipoGlobal;

      let infoGlobalReferencia: Astronomy.LocalSolarEclipseInfo | null = null;
      if (typeof global.latitude === 'number' && typeof global.longitude === 'number') {
        try {
          const obsPuntoMaximo = new Astronomy.Observer(global.latitude, global.longitude, 0);
          const candRef = Astronomy.SearchLocalSolarEclipse(
            new Date(picoGlobalMs - 3 * MS_POR_DIA),
            obsPuntoMaximo
          );
          if (Math.abs(candRef.peak.time.date.getTime() - picoGlobalMs) <= 5 * MS_POR_DIA) {
            infoGlobalReferencia = candRef;
          }
        } catch {
          infoGlobalReferencia = null;
        }
      }

      if (infoGlobalReferencia) {
        contactos = construirContactosSolaresDesdeInfoLocal(
          infoGlobalReferencia,
          observador,
          false,
          zonaHorariaIana
        );
        oscurecimientoFraccion = acotar(
          infoGlobalReferencia.obscuration ?? global.obscuration ?? 0.9,
          0.05,
          1
        );
        fechaInicio = infoGlobalReferencia.partial_begin.time.date;
        fechaMaximo = infoGlobalReferencia.peak.time.date;
        fechaFin = infoGlobalReferencia.partial_end.time.date;
        if (infoGlobalReferencia.total_begin && infoGlobalReferencia.total_end) {
          const difMaxMin =
            (infoGlobalReferencia.total_end.time.date.getTime() -
              infoGlobalReferencia.total_begin.time.date.getTime()) /
            MS_POR_MINUTO;
          duracionFaseMaximaMin = Number(Math.max(0.1, difMaxMin).toFixed(1));
        }
      } else {
        // Eclipse global parcial sin eje central sobre la superficie terrestre
        fechaMaximo = global.peak.date;
        fechaInicio = new Date(picoGlobalMs - 85 * MS_POR_MINUTO);
        fechaFin = new Date(picoGlobalMs + 85 * MS_POR_MINUTO);
        const factorDistancia = Number.isFinite(global.distance)
          ? acotar(1 - (global.distance - RADIO_ECUATORIAL_TIERRA_KM) / 3400, 0.15, 0.85)
          : 0.45;
        oscurecimientoFraccion = factorDistancia;
        contactos = [
          construirContacto(
            'C1',
            'Inicio global de fase parcial',
            fechaInicio,
            calcularCoordenadasHorizontalesCuerpo(Astronomy.Body.Sun, fechaInicio, observador)
              .altitudDeg,
            zonaHorariaIana
          ),
          construirContacto(
            'MAX',
            'Máximo global del eclipse',
            fechaMaximo,
            calcularCoordenadasHorizontalesCuerpo(Astronomy.Body.Sun, fechaMaximo, observador)
              .altitudDeg,
            zonaHorariaIana
          ),
          construirContacto(
            'C4',
            'Fin global de fase parcial',
            fechaFin,
            calcularCoordenadasHorizontalesCuerpo(Astronomy.Body.Sun, fechaFin, observador)
              .altitudDeg,
            zonaHorariaIana
          ),
        ];
      }
    }

    const picoEfectivoMs = fechaMaximo.getTime();
    if (picoEfectivoMs >= inicioMs && picoEfectivoMs <= finMs) {
      const radioOcultadorNorm = calcularRadioLunarSobreSolNorm(fechaMaximo, tipoSimulacion);
      const oscurecimientoPct = Math.round(oscurecimientoFraccion * 100);
      let separacionMinimaNorm: number;

      if (tipoSimulacion === 'solar_total' && duracionFaseMaximaMin !== null) {
        separacionMinimaNorm = Number(
          Math.max(0, (radioOcultadorNorm - 1) * 0.35).toFixed(4)
        );
      } else if (tipoSimulacion === 'solar_anular' && duracionFaseMaximaMin !== null) {
        separacionMinimaNorm = Number(
          Math.max(0, (1 - radioOcultadorNorm) * 0.35).toFixed(4)
        );
      } else {
        separacionMinimaNorm = invertirDistanciaDesdeFraccionSolapada(
          radioOcultadorNorm,
          oscurecimientoFraccion
        );
      }

      const magnitud = Number(
        Math.max(0, (radioOcultadorNorm + 1 - separacionMinimaNorm) / 2).toFixed(2)
      );
      const duracionTotalMin = Math.max(
        1,
        Math.round((fechaFin.getTime() - fechaInicio.getTime()) / MS_POR_MINUTO)
      );

      const contactoMax = contactos.find((c) => c.codigo === 'MAX');
      const altitudPicoDeg = contactoMax
        ? contactoMax.altitudDeg
        : calcularCoordenadasHorizontalesCuerpo(Astronomy.Body.Sun, fechaMaximo, observador)
            .altitudDeg;

      const titulo =
        visibilidadLocal !== 'no_visible'
          ? nombreLegibleEclipseSolar(tipoSimulacion)
          : nombreLegibleEclipseSolar(tipoGlobal);

      let subtitulo: string;
      if (visibilidadLocal === 'no_visible') {
        subtitulo = `${nombreLegibleEclipseSolar(tipoGlobal)} a escala planetaria · No visible desde tu ubicación actual`;
      } else if (tipoSimulacion !== tipoGlobal) {
        subtitulo = `Visible como parcial en tu ubicación (${nombreLegibleEclipseSolar(tipoGlobal).toLowerCase()} en su franja central)`;
      } else if (duracionFaseMaximaMin !== null) {
        const palabraFase = tipoSimulacion === 'solar_anular' ? 'Anularidad' : 'Totalidad';
        subtitulo = `${palabraFase} de ${duracionFaseMaximaMin} min · Duración total ${duracionTotalMin} min`;
      } else {
        subtitulo = `Ocultación solar máxima del ${oscurecimientoPct}% · Duración ${duracionTotalMin} min`;
      }

      const claveDia = obtenerClaveDiaCivilIana(fechaMaximo, zonaHorariaIana);
      const claveMes = obtenerClaveMesIana(fechaMaximo, zonaHorariaIana);

      const detalleEclipse: DetalleEclipseEfemeride = {
        tipo: tipoSimulacion,
        magnitud,
        oscurecimientoPct,
        duracionTotalMin,
        duracionFaseMaximaMin,
        instanteInicioIsoUtc: fechaInicio.toISOString(),
        instanteMaximoIsoUtc: fechaMaximo.toISOString(),
        instanteFinIsoUtc: fechaFin.toISOString(),
        separacionMinimaNorm,
        radioOcultadorNorm,
        radioPenumbraNorm: 0,
        contactos,
        notaSeguridad: NOTA_SEGURIDAD_SOLAR_ISO,
      };

      const metricaResumen =
        visibilidadLocal === 'no_visible'
          ? `Global (${oscurecimientoPct}%) · No visible`
          : `Ocultación ${oscurecimientoPct}% · Mag ${magnitud.toFixed(2)}`;

      resultados.push({
        id: `eclipse-solar-${claveDia}`,
        categoria: 'eclipse_solar',
        titulo,
        subtitulo,
        claveDiaCivil: claveDia,
        claveMes,
        instanteInicioIsoUtc: fechaInicio.toISOString(),
        instantePicoIsoUtc: fechaMaximo.toISOString(),
        instanteFinIsoUtc: fechaFin.toISOString(),
        horarioLocalTexto: formatearRangoHorarioEvento(
          fechaInicio,
          fechaMaximo,
          fechaFin,
          zonaHorariaIana
        ),
        metricaResumen,
        astroIdBoveda: null,
        visibilidadLocal,
        altitudPicoDeg,
        resumenVisibilidad,
        descripcionDetalle: `${titulo}. ${resumenVisibilidad}. ${NOTA_SEGURIDAD_SOLAR_ISO}`,
        eclipse: detalleEclipse,
      });
    }

    try {
      global = Astronomy.NextGlobalSolarEclipse(global.peak);
    } catch {
      break;
    }
  }

  return resultados;
}

function generarOposicionesPlanetarias(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];

  for (const planeta of PLANETAS_EXTERIORES) {
    let cursor = new Date(inicioMs - MS_POR_DIA);
    let previoMs = -Infinity;

    for (let iter = 0; iter < MAX_ITERACIONES_BUSQUEDA; iter += 1) {
      let instanteOposicion: Astronomy.AstroTime;
      try {
        instanteOposicion = Astronomy.SearchRelativeLongitude(planeta.body, 0, cursor);
      } catch {
        break;
      }

      const fechaPico = instanteOposicion.date;
      const picoMs = fechaPico.getTime();
      if (!Number.isFinite(picoMs) || picoMs <= previoMs) {
        break;
      }
      previoMs = picoMs;

      if (picoMs > finMs) {
        break;
      }

      if (picoMs >= inicioMs) {
        const iluminacion = Astronomy.Illumination(planeta.body, fechaPico);
        const mag = Number(iluminacion.mag.toFixed(1));
        const distUa = Number(iluminacion.geo_dist.toFixed(2));

        let altCulminacion = calcularCoordenadasHorizontalesCuerpo(
          planeta.body,
          fechaPico,
          observador
        ).altitudDeg;

        try {
          const culm = Astronomy.SearchHourAngle(
            planeta.body,
            observador,
            0,
            new Date(picoMs - 12 * MS_POR_HORA),
            1
          );
          altCulminacion = Number(culm.hor.altitude.toFixed(1));
        } catch {
          // Conserva altitud directa
        }

        const visibilidadLocal: EstadoVisibilidadLocal =
          altCulminacion >= 20
            ? 'optima'
            : altCulminacion > 0
              ? 'parcial_horizonte'
              : 'no_visible';

        const resumenVisibilidad =
          visibilidadLocal === 'optima'
            ? `Visible toda la noche · Culmina a ${altCulminacion.toFixed(1)}°`
            : visibilidadLocal === 'parcial_horizonte'
              ? `Culminación baja sobre el horizonte (${altCulminacion.toFixed(1)}°)`
              : `No visible desde tu latitud (culmina a ${altCulminacion.toFixed(1)}°)`;

        const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
        const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

        resultados.push({
          id: `oposicion-${planeta.idBoveda.toLowerCase()}-${claveDia}`,
          categoria: 'oposicion',
          titulo: `Oposición de ${planeta.nombre}`,
          subtitulo: `Máximo brillo anual y menor distancia a la Tierra (${distUa} UA)`,
          claveDiaCivil: claveDia,
          claveMes,
          instanteInicioIsoUtc: fechaPico.toISOString(),
          instantePicoIsoUtc: fechaPico.toISOString(),
          instanteFinIsoUtc: fechaPico.toISOString(),
          horarioLocalTexto: formatearRangoHorarioEvento(
            fechaPico,
            fechaPico,
            fechaPico,
            zonaHorariaIana
          ),
          metricaResumen: `Mag ${mag > 0 ? `+${mag.toFixed(1)}` : mag.toFixed(1)} · ${distUa} UA`,
          astroIdBoveda: planeta.idBoveda,
          visibilidadLocal,
          altitudPicoDeg: altCulminacion,
          resumenVisibilidad,
          descripcionDetalle: `${planeta.nombre} se sitúa opuesto al Sol visto desde la Tierra, brillando con magnitud ${mag.toFixed(1)} a ${distUa} UA. ${resumenVisibilidad}.`,
        });
      }

      cursor = new Date(picoMs + 40 * MS_POR_DIA);
    }
  }

  return resultados;
}

function generarElongacionesInteriores(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];

  for (const planeta of PLANETAS_INTERIORES) {
    let cursor = new Date(inicioMs - MS_POR_DIA);
    let previoMs = -Infinity;

    for (let iter = 0; iter < MAX_ITERACIONES_BUSQUEDA; iter += 1) {
      let ev: Astronomy.ElongationEvent;
      try {
        ev = Astronomy.SearchMaxElongation(planeta.body, cursor);
      } catch {
        break;
      }

      const fechaPico = ev.time.date;
      const picoMs = fechaPico.getTime();
      if (!Number.isFinite(picoMs) || picoMs <= previoMs) {
        break;
      }
      previoMs = picoMs;

      if (picoMs > finMs) {
        break;
      }

      if (picoMs >= inicioMs) {
        const esMatutina = ev.visibility === 'morning';
        const orientacionTexto = esMatutina
          ? 'occidental (matutina, al amanecer)'
          : 'oriental (vespertina, al atardecer)';
        const elongDeg = Number(ev.elongation.toFixed(1));
        const mag = Number(Astronomy.Illumination(planeta.body, fechaPico).mag.toFixed(1));

        // Evalúa la altitud del planeta en el orto (matutina) u ocaso solar (vespertina)
        let altCrepuscular = calcularCoordenadasHorizontalesCuerpo(
          planeta.body,
          fechaPico,
          observador
        ).altitudDeg;

        try {
          const direccionSol = esMatutina ? 1 : -1;
          const eventoSol = Astronomy.SearchRiseSet(
            Astronomy.Body.Sun,
            observador,
            direccionSol,
            new Date(picoMs - 14 * MS_POR_HORA),
            1.5
          );
          if (eventoSol) {
            altCrepuscular = calcularCoordenadasHorizontalesCuerpo(
              planeta.body,
              eventoSol.date,
              observador
            ).altitudDeg;
          }
        } catch {
          // Conserva altitud directa
        }

        const visibilidadLocal: EstadoVisibilidadLocal =
          altCrepuscular >= 10
            ? 'optima'
            : altCrepuscular > 2
              ? 'parcial_horizonte'
              : 'no_visible';

        const momentoDia = esMatutina ? 'al amanecer (Este)' : 'al atardecer (Oeste)';
        const resumenVisibilidad =
          visibilidadLocal === 'optima'
            ? `Óptimo ${momentoDia} · ${altCrepuscular.toFixed(1)}° con el Sol en el horizonte`
            : visibilidadLocal === 'parcial_horizonte'
              ? `Bajo en el crepúsculo ${momentoDia} (${altCrepuscular.toFixed(1)}°)`
              : `Inmerso en el resplandor solar o bajo el horizonte (${altCrepuscular.toFixed(1)}°)`;

        const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
        const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

        resultados.push({
          id: `elongacion-${planeta.idBoveda.toLowerCase()}-${claveDia}`,
          categoria: 'elongacion',
          titulo: `Máxima elongación de ${planeta.nombre}`,
          subtitulo: `Elongación ${orientacionTexto}`,
          claveDiaCivil: claveDia,
          claveMes,
          instanteInicioIsoUtc: fechaPico.toISOString(),
          instantePicoIsoUtc: fechaPico.toISOString(),
          instanteFinIsoUtc: fechaPico.toISOString(),
          horarioLocalTexto: formatearRangoHorarioEvento(
            fechaPico,
            fechaPico,
            fechaPico,
            zonaHorariaIana
          ),
          metricaResumen: `Elong. ${elongDeg}° · Mag ${mag.toFixed(1)}`,
          astroIdBoveda: planeta.idBoveda,
          visibilidadLocal,
          altitudPicoDeg: altCrepuscular,
          resumenVisibilidad,
          descripcionDetalle: `${planeta.nombre} alcanza su mayor separación angular respecto al Sol (${elongDeg}°). ${resumenVisibilidad}.`,
        });
      }

      cursor = new Date(picoMs + 18 * MS_POR_DIA);
    }
  }

  return resultados;
}

function generarFasesLunares(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];
  let previoMs = -Infinity;
  let cuarto: Astronomy.MoonQuarter;

  try {
    cuarto = Astronomy.SearchMoonQuarter(new Date(inicioMs - MS_POR_HORA));
  } catch {
    return resultados;
  }

  for (let iter = 0; iter < MAX_ITERACIONES_LUNARES; iter += 1) {
    const fechaPico = cuarto.time.date;
    const picoMs = fechaPico.getTime();
    if (!Number.isFinite(picoMs) || picoMs <= previoMs) {
      break;
    }
    previoMs = picoMs;

    if (picoMs > finMs) {
      break;
    }

    if (picoMs >= inicioMs) {
      const distKm = Math.round(Astronomy.Libration(cuarto.time).dist_km);
      const distTexto = `${formatearMilesEs(distKm)} km`;
      const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
      const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

      let titulo: string;
      let subtitulo: string;
      let metricaResumen: string;
      let visibilidadLocal: EstadoVisibilidadLocal;
      let altitudPicoDeg: number | null = null;
      let resumenVisibilidad: string;
      let descripcionDetalle: string;

      if (cuarto.quarter === 0) {
        titulo = 'Luna Nueva';
        subtitulo = `Conjunción lunar · Noche óptima sin brillo lunar (${distTexto})`;
        metricaResumen = `Ilum. 0% · ${distTexto}`;
        const eqSol = Astronomy.Equator(Astronomy.Body.Sun, fechaPico, observador, true, true);
        const nadirSolarDeg = -90 + Math.abs(observador.latitude + eqSol.dec);
        const hayOscuridad = nadirSolarDeg <= -6;
        visibilidadLocal = hayOscuridad ? 'optima' : 'parcial_horizonte';
        resumenVisibilidad = hayOscuridad
          ? 'Noche sin interferencia lunar: ventana ideal para cielo profundo y catálogo Messier'
          : 'Luna Nueva durante crepúsculo polar continuo en tu latitud';
        descripcionDetalle = `Instante de conjunción geocéntrica Sol-Luna (${distTexto}). ${resumenVisibilidad}.`;
      } else {
        if (cuarto.quarter === 2) {
          if (distKm <= UMBRAL_SUPERLUNA_KM) {
            titulo = 'Superluna (Luna Llena)';
            subtitulo = `Luna Llena próxima al perigeo · Distancia ${distTexto}`;
          } else if (distKm >= UMBRAL_MICROLUNA_KM) {
            titulo = 'Microluna (Luna Llena)';
            subtitulo = `Luna Llena próxima al apogeo · Distancia ${distTexto}`;
          } else {
            titulo = 'Luna Llena';
            subtitulo = `Plenilunio · Distancia Tierra-Luna ${distTexto}`;
          }
          metricaResumen = `${distTexto} · 100%`;
        } else if (cuarto.quarter === 1) {
          titulo = 'Cuarto Creciente';
          subtitulo = `Relieve óptimo a lo largo del terminador vespertino (${distTexto})`;
          metricaResumen = `Ilum. 50% · ${distTexto}`;
        } else {
          titulo = 'Cuarto Menguante';
          subtitulo = `Observación lunar de madrugada sobre el terminador (${distTexto})`;
          metricaResumen = `Ilum. 50% · ${distTexto}`;
        }

        altitudPicoDeg = estimarAltitudCulminacionSuperior(
          Astronomy.Body.Moon,
          fechaPico,
          observador
        );

        visibilidadLocal =
          altitudPicoDeg >= 15
            ? 'optima'
            : altitudPicoDeg > 0
              ? 'parcial_horizonte'
              : 'no_visible';
        resumenVisibilidad =
          visibilidadLocal === 'optima'
            ? `Culminación local a ${altitudPicoDeg.toFixed(1)}° sobre el horizonte`
            : visibilidadLocal === 'parcial_horizonte'
              ? `Culminación baja sobre el horizonte (${altitudPicoDeg.toFixed(1)}°)`
              : `Bajo el horizonte durante este día civil (${altitudPicoDeg.toFixed(1)}°)`;
        descripcionDetalle = `${titulo} a una distancia geocéntrica de ${distTexto}. ${resumenVisibilidad}.`;
      }

      resultados.push({
        id: `fase-lunar-q${cuarto.quarter}-${claveDia}`,
        categoria: 'fase_lunar',
        titulo,
        subtitulo,
        claveDiaCivil: claveDia,
        claveMes,
        instanteInicioIsoUtc: fechaPico.toISOString(),
        instantePicoIsoUtc: fechaPico.toISOString(),
        instanteFinIsoUtc: fechaPico.toISOString(),
        horarioLocalTexto: formatearRangoHorarioEvento(
          fechaPico,
          fechaPico,
          fechaPico,
          zonaHorariaIana
        ),
        metricaResumen,
        astroIdBoveda: 'Moon',
        visibilidadLocal,
        altitudPicoDeg,
        resumenVisibilidad,
        descripcionDetalle,
      });
    }

    try {
      cuarto = Astronomy.NextMoonQuarter(cuarto);
    } catch {
      break;
    }
  }

  return resultados;
}

function generarApsidesLunares(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];
  let previoMs = -Infinity;
  let apsis: Astronomy.Apsis;

  try {
    apsis = Astronomy.SearchLunarApsis(new Date(inicioMs - MS_POR_HORA));
  } catch {
    return resultados;
  }

  for (let iter = 0; iter < MAX_ITERACIONES_LUNARES; iter += 1) {
    const fechaPico = apsis.time.date;
    const picoMs = fechaPico.getTime();
    if (!Number.isFinite(picoMs) || picoMs <= previoMs) {
      break;
    }
    previoMs = picoMs;

    if (picoMs > finMs) {
      break;
    }

    if (picoMs >= inicioMs) {
      const esPerigeo = apsis.kind === Astronomy.ApsisKind.Pericenter;
      const distKm = Math.round(apsis.dist_km);
      const distTexto = `${formatearMilesEs(distKm)} km`;
      const diamArcmin = Number((Astronomy.Libration(apsis.time).diam_deg * 60).toFixed(1));
      const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
      const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

      const altCulm = estimarAltitudCulminacionSuperior(
        Astronomy.Body.Moon,
        fechaPico,
        observador
      );

      const visibilidadLocal: EstadoVisibilidadLocal =
        altCulm >= 15 ? 'optima' : altCulm > 0 ? 'parcial_horizonte' : 'no_visible';
      const resumenVisibilidad =
        visibilidadLocal !== 'no_visible'
          ? `Diámetro aparente ${diamArcmin}' · Culmina a ${altCulm.toFixed(1)}°`
          : `Luna bajo el horizonte en tu latitud (${altCulm.toFixed(1)}°)`;

      const titulo = esPerigeo ? 'Perigeo lunar' : 'Apogeo lunar';
      const subtitulo = esPerigeo
        ? `Mínima distancia orbital Tierra-Luna del ciclo (${distTexto})`
        : `Máxima distancia orbital Tierra-Luna del ciclo (${distTexto})`;

      resultados.push({
        id: `apside-lunar-${esPerigeo ? 'perigeo' : 'apogeo'}-${claveDia}`,
        categoria: 'apside_lunar',
        titulo,
        subtitulo,
        claveDiaCivil: claveDia,
        claveMes,
        instanteInicioIsoUtc: fechaPico.toISOString(),
        instantePicoIsoUtc: fechaPico.toISOString(),
        instanteFinIsoUtc: fechaPico.toISOString(),
        horarioLocalTexto: formatearRangoHorarioEvento(
          fechaPico,
          fechaPico,
          fechaPico,
          zonaHorariaIana
        ),
        metricaResumen: `${distTexto} · ${diamArcmin}'`,
        astroIdBoveda: 'Moon',
        visibilidadLocal,
        altitudPicoDeg: altCulm,
        resumenVisibilidad,
        descripcionDetalle: `${titulo}: centro lunar a ${distTexto} de la Tierra con diámetro aparente de ${diamArcmin} minutos de arco.`,
      });
    }

    try {
      apsis = Astronomy.NextLunarApsis(apsis);
    } catch {
      break;
    }
  }

  return resultados;
}

function obtenerTextosEstacion(
  codigo: 'marzo' | 'junio' | 'septiembre' | 'diciembre',
  latitud: number
): { titulo: string; subtitulo: string; metrica: string } {
  const esSur = latitud < -0.5;
  const esNorte = latitud > 0.5;

  switch (codigo) {
    case 'marzo':
      return {
        titulo: 'Equinoccio de marzo',
        subtitulo: esSur
          ? 'Inicio del otoño austral (primavera boreal)'
          : esNorte
            ? 'Inicio de la primavera boreal (otoño austral)'
            : 'Cruce solar del ecuador celeste (Sur → Norte)',
        metrica: 'Long. solar 0°',
      };
    case 'junio':
      return {
        titulo: 'Solsticio de junio',
        subtitulo: esSur
          ? 'Inicio del invierno austral (noche más larga del año en el Sur)'
          : esNorte
            ? 'Inicio del verano boreal (noche más corta del año en el Norte)'
            : 'Máxima declinación norte del Sol (+23.4°)',
        metrica: 'Long. solar 90°',
      };
    case 'septiembre':
      return {
        titulo: 'Equinoccio de septiembre',
        subtitulo: esSur
          ? 'Inicio de la primavera austral (otoño boreal)'
          : esNorte
            ? 'Inicio del otoño boreal (primavera austral)'
            : 'Cruce solar del ecuador celeste (Norte → Sur)',
        metrica: 'Long. solar 180°',
      };
    case 'diciembre':
      return {
        titulo: 'Solsticio de diciembre',
        subtitulo: esSur
          ? 'Inicio del verano austral (noche más corta del año en el Sur)'
          : esNorte
            ? 'Inicio del invierno boreal (noche más larga del año en el Norte)'
            : 'Máxima declinación sur del Sol (−23.4°)',
        metrica: 'Long. solar 270°',
      };
  }
}

function generarEstaciones(
  inicioMs: number,
  finMs: number,
  anioInicio: number,
  anioFin: number,
  latitud: number,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];

  for (let anio = anioInicio - 1; anio <= anioFin + 1; anio += 1) {
    let estaciones: Astronomy.SeasonInfo;
    try {
      estaciones = Astronomy.Seasons(anio);
    } catch {
      continue;
    }

    const hitos: ReadonlyArray<{
      codigo: 'marzo' | 'junio' | 'septiembre' | 'diciembre';
      tiempo: Astronomy.AstroTime;
    }> = [
      { codigo: 'marzo', tiempo: estaciones.mar_equinox },
      { codigo: 'junio', tiempo: estaciones.jun_solstice },
      { codigo: 'septiembre', tiempo: estaciones.sep_equinox },
      { codigo: 'diciembre', tiempo: estaciones.dec_solstice },
    ];

    for (const hito of hitos) {
      const fechaPico = hito.tiempo.date;
      const picoMs = fechaPico.getTime();
      if (!Number.isFinite(picoMs) || picoMs < inicioMs || picoMs > finMs) {
        continue;
      }

      const textos = obtenerTextosEstacion(hito.codigo, latitud);
      const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
      const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

      resultados.push({
        id: `estacion-${hito.codigo}-${anio}`,
        categoria: 'estacion',
        titulo: textos.titulo,
        subtitulo: textos.subtitulo,
        claveDiaCivil: claveDia,
        claveMes,
        instanteInicioIsoUtc: fechaPico.toISOString(),
        instantePicoIsoUtc: fechaPico.toISOString(),
        instanteFinIsoUtc: fechaPico.toISOString(),
        horarioLocalTexto: formatearRangoHorarioEvento(
          fechaPico,
          fechaPico,
          fechaPico,
          zonaHorariaIana
        ),
        metricaResumen: textos.metrica,
        astroIdBoveda: null,
        visibilidadLocal: 'optima',
        altitudPicoDeg: null,
        resumenVisibilidad: `Efeméride astronómica estacional (${formatearFechaHoraIana(fechaPico, zonaHorariaIana)})`,
        descripcionDetalle: `${textos.titulo}: ${textos.subtitulo}. Instante exacto calculado sobre la longitud eclíptica aparente del Sol.`,
      });
    }
  }

  return resultados;
}

function describirCondicionLunarTexto(condicion: InterferenciaLunarLluvia): string {
  switch (condicion) {
    case 'favorable':
      return 'luna favorable';
    case 'moderada':
      return 'interferencia lunar moderada';
    case 'desfavorable':
      return 'interferencia lunar alta';
  }
}

function generarLluviasMeteoros(
  inicioMs: number,
  finMs: number,
  anioInicio: number,
  anioFin: number,
  ubicacion: Ubicacion,
  observador: Astronomy.Observer,
  zonaHorariaIana: string
): EfemerideAnual[] {
  const resultados: EfemerideAnual[] = [];

  for (let anio = anioInicio - 1; anio <= anioFin + 1; anio += 1) {
    for (const lluvia of LLUVIAS_ESTRELLAS) {
      const fechaPico = crearFechaUTCDesdeCivil(
        anio,
        lluvia.mesPico,
        lluvia.diaPico,
        23,
        30,
        zonaHorariaIana
      );
      const picoMs = fechaPico.getTime();
      if (!Number.isFinite(picoMs) || picoMs < inicioMs || picoMs > finMs) {
        continue;
      }

      const inicioNoche = crearFechaUTCDesdeCivil(
        anio,
        lluvia.mesPico,
        lluvia.diaPico,
        22,
        0,
        zonaHorariaIana
      );
      const finNoche = new Date(inicioNoche.getTime() + 6.5 * MS_POR_HORA);

      // Muestreo horario nocturno (22:00 a 04:00 locales) para hallar la máxima elevación del radiante
      let altMaxRadiante = -90;
      for (let h = 0; h <= 6; h += 1) {
        const tMuestra = new Date(inicioNoche.getTime() + h * MS_POR_HORA);
        const alt = calcularAltitudRadiante(
          lluvia.raRadiante,
          lluvia.decRadiante,
          tMuestra,
          ubicacion
        );
        if (alt > altMaxRadiante) {
          altMaxRadiante = alt;
        }
      }
      const altRedondeada = Number(altMaxRadiante.toFixed(1));

      const { iluminacionLunarPico, interferenciaLunar } = evaluarCondicionLunarLluvia(
        fechaPico,
        observador
      );

      let visibilidadLocal: EstadoVisibilidadLocal;
      let resumenVisibilidad: string;
      const condTexto = describirCondicionLunarTexto(interferenciaLunar);

      if (altRedondeada <= 0) {
        visibilidadLocal = 'no_visible';
        resumenVisibilidad = `No visible desde tu latitud (radiante en ${lluvia.radiante} bajo el horizonte: ${altRedondeada.toFixed(1)}°)`;
      } else if (altRedondeada >= 20 && interferenciaLunar !== 'desfavorable') {
        visibilidadLocal = 'optima';
        resumenVisibilidad = `Radiante hasta ${altRedondeada.toFixed(1)}° · ${condTexto} (Luna ${iluminacionLunarPico}%)`;
      } else {
        visibilidadLocal = 'parcial_horizonte';
        resumenVisibilidad =
          altRedondeada < 20
            ? `Radiante a baja altura (${altRedondeada.toFixed(1)}°) · ${condTexto} (Luna ${iluminacionLunarPico}%)`
            : `Radiante a ${altRedondeada.toFixed(1)}° con ${condTexto} (Luna ${iluminacionLunarPico}%)`;
      }

      const claveDia = obtenerClaveDiaCivilIana(fechaPico, zonaHorariaIana);
      const claveMes = obtenerClaveMesIana(fechaPico, zonaHorariaIana);

      resultados.push({
        id: `lluvia-${lluvia.id}-${anio}`,
        categoria: 'lluvia_meteoros',
        titulo: `Máximo de ${lluvia.nombre}`,
        subtitulo: `Radiante en ${lluvia.radiante} · Condición: ${condTexto}`,
        claveDiaCivil: claveDia,
        claveMes,
        instanteInicioIsoUtc: inicioNoche.toISOString(),
        instantePicoIsoUtc: fechaPico.toISOString(),
        instanteFinIsoUtc: finNoche.toISOString(),
        horarioLocalTexto: formatearRangoHorarioEvento(
          inicioNoche,
          fechaPico,
          finNoche,
          zonaHorariaIana
        ),
        metricaResumen: `THZ ${lluvia.thz} · Luna ${iluminacionLunarPico}%`,
        astroIdBoveda: null,
        visibilidadLocal,
        altitudPicoDeg: altRedondeada,
        resumenVisibilidad,
        descripcionDetalle: `Lluvia anual ${lluvia.nombre} con THZ ideal de ${lluvia.thz} meteoros/hora y radiante en ${lluvia.radiante}. ${resumenVisibilidad}.`,
      });
    }
  }

  return resultados;
}

/**
 * Calcula el catálogo cronológico completo de efemérides astronómicas anuales
 * para la ubicación y zona horaria IANA del observatorio, memoizado mediante caché LRU.
 */
export function calcularEfemeridesAnuales(
  parametros: ParametrosEfemeridesAnuales
): EfemerideAnual[] {
  const latitudSegura = Number.isFinite(parametros.latitud)
    ? acotar(parametros.latitud, -90, 90)
    : 0;
  const longitudSegura = Number.isFinite(parametros.longitud)
    ? acotar(parametros.longitud, -180, 180)
    : 0;
  const elevacionSegura =
    typeof parametros.elevacionMetros === 'number' && Number.isFinite(parametros.elevacionMetros)
      ? acotar(parametros.elevacionMetros, -500, 9000)
      : 0;
  const mesesVentana =
    typeof parametros.mesesVentana === 'number' && Number.isFinite(parametros.mesesVentana)
      ? Math.round(acotar(parametros.mesesVentana, 1, 18))
      : 12;

  const tzSegura = normalizarZonaHoraria(
    parametros.zonaHorariaIana,
    latitudSegura,
    longitudSegura
  );
  const compInicio = parsearClaveDiaCivilSegura(
    parametros.claveDiaCivilInicio ?? '',
    tzSegura
  );

  const claveCache = [
    compInicio.claveDiaCivil,
    mesesVentana,
    latitudSegura.toFixed(2),
    longitudSegura.toFixed(2),
    Math.round(elevacionSegura / 50) * 50,
    tzSegura,
  ].join('|');

  const cacheada = cacheEfemeridesLru.get(claveCache);
  if (cacheada) {
    // Promoción LRU
    cacheEfemeridesLru.delete(claveCache);
    cacheEfemeridesLru.set(claveCache, cacheada);
    return [...cacheada];
  }

  const { inicioUtc, finUtc, anioInicio, anioFin } = calcularLimitesVentanaAnualUtc(
    compInicio,
    mesesVentana,
    tzSegura
  );
  const inicioMs = inicioUtc.getTime();
  const finMs = finUtc.getTime();

  const observador = new Astronomy.Observer(latitudSegura, longitudSegura, elevacionSegura);
  const ubicacion: Ubicacion = {
    latitud: latitudSegura,
    longitud: longitudSegura,
    altitud: elevacionSegura,
    nombre: '',
    timezone: tzSegura,
  };

  const todosEventos: EfemerideAnual[] = [
    ...generarEclipsesLunares(inicioMs, finMs, observador, tzSegura),
    ...generarEclipsesSolares(inicioMs, finMs, observador, tzSegura),
    ...generarOposicionesPlanetarias(inicioMs, finMs, observador, tzSegura),
    ...generarElongacionesInteriores(inicioMs, finMs, observador, tzSegura),
    ...generarFasesLunares(inicioMs, finMs, observador, tzSegura),
    ...generarApsidesLunares(inicioMs, finMs, observador, tzSegura),
    ...generarEstaciones(inicioMs, finMs, anioInicio, anioFin, latitudSegura, tzSegura),
    ...generarLluviasMeteoros(
      inicioMs,
      finMs,
      anioInicio,
      anioFin,
      ubicacion,
      observador,
      tzSegura
    ),
  ];

  todosEventos.sort((a, b) => {
    const dif = Date.parse(a.instantePicoIsoUtc) - Date.parse(b.instantePicoIsoUtc);
    if (dif !== 0) return dif;
    return a.id.localeCompare(b.id);
  });

  if (cacheEfemeridesLru.size >= MAX_ENTRADAS_CACHE_LRU) {
    const claveMasAntigua = cacheEfemeridesLru.keys().next().value;
    if (typeof claveMasAntigua === 'string') {
      cacheEfemeridesLru.delete(claveMasAntigua);
    }
  }
  cacheEfemeridesLru.set(claveCache, todosEventos);

  return [...todosEventos];
}

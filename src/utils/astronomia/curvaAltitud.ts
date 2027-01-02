import * as Astronomy from 'astronomy-engine';
import { esEntradaAstronomicaValida } from '../../core/skyCalculator';
import { CONSTELACIONES_IAU } from '../../data/constelacionesIAU';
import { CATALOGO_ESTRELLAS } from '../../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { obtenerObjetoNgcIcPorId } from '../../data/ngcIcCurado';
import type {
  ClaveDiaCivil,
  DatosCurvaAltitudNocturna,
  NivelRiesgoLunarPlan,
  PerfilHorizonteLocal,
  PuntoCurvaAltitud,
  ResumenVentanaPlanObjetivo,
  Ubicacion,
  VentanaOptimaAstro,
} from '../../types/astronomy';
import {
  crearFechaUTCDesdeCivil,
  normalizarZonaHoraria,
  obtenerComponentesDiaCivil,
  obtenerFechaReferenciaDiaCivil,
} from '../lunarCalculations';
import {
  generarFirmaPerfilHorizonte,
  interpolarAltitudHorizonte,
  normalizarAcimutGrados,
} from './perfilHorizonte';

const PASO_MUESTREO_MS = 15 * 60_000;
const HORA_INICIO_VENTANA_LOCAL = 18;
const HORA_FIN_VENTANA_LOCAL = 8;
const UMBRAL_NOCHE_ASTRONOMICA_DEG = -18;
const UMBRAL_CREPUSCULO_NAUTICO_DEG = -12;
const UMBRAL_CREPUSCULO_CIVIL_DEG = -6;
const UMBRAL_ALTITUD_OPTIMA_DEG = 20;
const UMBRAL_ALTITUD_MINIMA_DEG = 10;
export const ALTITUD_MINIMA_OBSERVABLE_PLAN_DEG = 15;
const MAX_ENTRADAS_CACHE_CURVA = 64;

const cacheFormateadoresHora = new Map<string, Intl.DateTimeFormat>();
const cacheCurvasAltitud = new Map<string, DatosCurvaAltitudNocturna>();

const MAPA_CUERPOS_SOLARES: Readonly<Record<string, Astronomy.Body>> = {
  sun: Astronomy.Body.Sun,
  sol: Astronomy.Body.Sun,
  moon: Astronomy.Body.Moon,
  luna: Astronomy.Body.Moon,
  mercury: Astronomy.Body.Mercury,
  mercurio: Astronomy.Body.Mercury,
  venus: Astronomy.Body.Venus,
  mars: Astronomy.Body.Mars,
  marte: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter,
  júpiter: Astronomy.Body.Jupiter,
  saturn: Astronomy.Body.Saturn,
  saturno: Astronomy.Body.Saturn,
  uranus: Astronomy.Body.Uranus,
  urano: Astronomy.Body.Uranus,
  neptune: Astronomy.Body.Neptune,
  neptuno: Astronomy.Body.Neptune,
};

export interface ParametrosCurvaAltitud {
  /** Identificador del astro (ej. 'Jupiter', 'planeta-Jupiter', 'Moon', 'M31', 'Sirius') */
  astroId: string;
  /** Nombre legible del astro */
  nombreAstro: string;
  /** Categoría opcional para acotar la resolución del astro */
  categoria?: 'cuerpo' | 'planeta' | 'luna' | 'estrella' | 'messier' | 'constelacion' | 'ngc_ic';
  /** Coordenadas ecuatoriales J2000 opcionales (evitan búsqueda en catálogo o permiten astros personalizados) */
  raHoras?: number;
  decGrados?: number;
  /** Ubicación del observatorio (latitud, longitud, altitud y zona IANA) */
  ubicacion: Ubicacion;
  /** Clave de día civil YYYY-MM-DD en la zona horaria IANA del observatorio */
  claveDiaCivil: ClaveDiaCivil;
  /** Perfil de horizonte local opcional para evaluar ocultación real por acimut */
  perfilHorizonte?: PerfilHorizonteLocal;
}

type AstroResuelto =
  | { tipo: 'cuerpo'; cuerpo: Astronomy.Body }
  | { tipo: 'ecuatorial'; raHorasJ2000: number; decGradosJ2000: number };

function obtenerFormateadorHoraLocal(timeZone: string): Intl.DateTimeFormat {
  const existente = cacheFormateadoresHora.get(timeZone);
  if (existente) return existente;
  const nuevo = new Intl.DateTimeFormat('es-ES', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  cacheFormateadoresHora.set(timeZone, nuevo);
  return nuevo;
}

/**
 * Formatea un instante UTC como `HH:mm` en la zona horaria IANA explícita del observatorio,
 * manejando cambios de horario (DST) y normalizando `24:xx` a `00:xx`.
 */
export function formatearHoraCurvaIANA(instanteMs: number, timeZone: string): string {
  const fecha = new Date(instanteMs);
  if (Number.isNaN(fecha.getTime())) return '--:--';
  try {
    const texto = obtenerFormateadorHoraLocal(timeZone).format(fecha);
    return texto.replace(/^24:/, '00:');
  } catch {
    const h = String(fecha.getUTCHours()).padStart(2, '0');
    const m = String(fecha.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
}

function resolverCuerpoSistemaSolar(astroId: string): Astronomy.Body | null {
  const limpio = astroId.trim().toLowerCase();
  if (limpio.length === 0) return null;
  const sinPrefijo = limpio.startsWith('planeta-') ? limpio.slice('planeta-'.length) : limpio;
  return MAPA_CUERPOS_SOLARES[sinPrefijo] ?? null;
}

function calcularCentroideConstelacionJ2000(
  segmentos: ReadonlyArray<[[number, number], [number, number]]>
): { raHorasJ2000: number; decGradosJ2000: number } | null {
  if (segmentos.length === 0) return null;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const [desde, hasta] of segmentos) {
    for (const [raH, decD] of [desde, hasta]) {
      const raRad = (raH * 15 * Math.PI) / 180;
      const decRad = (decD * Math.PI) / 180;
      const cosDec = Math.cos(decRad);
      sx += cosDec * Math.cos(raRad);
      sy += cosDec * Math.sin(raRad);
      sz += Math.sin(decRad);
    }
  }
  const norma = Math.hypot(sx, sy, sz);
  if (norma === 0) return null;
  const decRad = Math.asin(Math.max(-1, Math.min(1, sz / norma)));
  const raRad = Math.atan2(sy, sx);
  const raHoras = ((((raRad * 180) / Math.PI / 15) % 24) + 24) % 24;
  const decGrados = (decRad * 180) / Math.PI;
  return { raHorasJ2000: raHoras, decGradosJ2000: decGrados };
}

function resolverAstroParaCurva(parametros: ParametrosCurvaAltitud): AstroResuelto | null {
  const cuerpo = resolverCuerpoSistemaSolar(parametros.astroId);
  if (cuerpo !== null) {
    return { tipo: 'cuerpo', cuerpo };
  }

  if (
    typeof parametros.raHoras === 'number' &&
    Number.isFinite(parametros.raHoras) &&
    typeof parametros.decGrados === 'number' &&
    Number.isFinite(parametros.decGrados) &&
    parametros.decGrados >= -90 &&
    parametros.decGrados <= 90
  ) {
    return {
      tipo: 'ecuatorial',
      raHorasJ2000: ((parametros.raHoras % 24) + 24) % 24,
      decGradosJ2000: parametros.decGrados,
    };
  }

  const idBuscado = parametros.astroId.trim().toLowerCase();
  if (idBuscado.length === 0) return null;

  if (!parametros.categoria || parametros.categoria === 'messier') {
    const messier = CATALOGO_MESSIER.find((m) => m.id.toLowerCase() === idBuscado);
    if (messier) {
      return {
        tipo: 'ecuatorial',
        raHorasJ2000: messier.raHoras,
        decGradosJ2000: messier.decGrados,
      };
    }
  }

  if (!parametros.categoria || parametros.categoria === 'ngc_ic') {
    const ngcIc = obtenerObjetoNgcIcPorId(parametros.astroId);
    if (ngcIc) {
      return {
        tipo: 'ecuatorial',
        raHorasJ2000: ngcIc.raHoras,
        decGradosJ2000: ngcIc.decGrados,
      };
    }
  }

  if (!parametros.categoria || parametros.categoria === 'estrella') {
    const estrella = CATALOGO_ESTRELLAS.find(
      (e) =>
        e.id.toLowerCase() === idBuscado ||
        (typeof e.nombre === 'string' && e.nombre.toLowerCase() === idBuscado)
    );
    if (estrella) {
      return {
        tipo: 'ecuatorial',
        raHorasJ2000: estrella.raHoras,
        decGradosJ2000: estrella.decGrados,
      };
    }
  }

  if (!parametros.categoria || parametros.categoria === 'constelacion') {
    const constelacion = CONSTELACIONES_IAU.find((c) => c.codigo.toLowerCase() === idBuscado);
    if (constelacion) {
      const centroide = calcularCentroideConstelacionJ2000(constelacion.segmentos);
      if (centroide) {
        return { tipo: 'ecuatorial', ...centroide };
      }
    }
  }

  return null;
}

function precesarJ2000AFecha(
  raJ2000Horas: number,
  decJ2000Grados: number,
  fecha: Date
): { ra: number; dec: number } {
  const rotacion = Astronomy.Rotation_EQJ_EQD(fecha);
  const esferaJ2000 = new Astronomy.Spherical(decJ2000Grados, raJ2000Horas * 15, 1);
  const vectorJ2000 = Astronomy.VectorFromSphere(esferaJ2000, fecha);
  const vectorFecha = Astronomy.RotateVector(rotacion, vectorJ2000);
  const ecuatorialFecha = Astronomy.EquatorFromVector(vectorFecha);
  return { ra: ecuatorialFecha.ra, dec: ecuatorialFecha.dec };
}

function buscarCruceCrepusculoMs(
  observador: Astronomy.Observer,
  direccion: 1 | -1,
  fechaInicio: Date,
  limiteDias: number,
  umbralDeg: number,
  minMs: number,
  maxMs: number
): number | null {
  try {
    const evento = Astronomy.SearchAltitude(
      Astronomy.Body.Sun,
      observador,
      direccion,
      fechaInicio,
      limiteDias,
      umbralDeg
    );
    if (!evento) return null;
    const ms = evento.date.getTime();
    if (ms >= minMs && ms <= maxMs) {
      return ms;
    }
    return null;
  } catch {
    return null;
  }
}

function calcularLimitesVentanaNocturnaCivil(
  claveDiaCivil: ClaveDiaCivil,
  timezone: string
): { inicioMs: number; finMs: number; fechaMediodia: Date; claveNormalizada: ClaveDiaCivil } {
  const fechaMediodia = obtenerFechaReferenciaDiaCivil(claveDiaCivil, timezone, 12);
  const { anio, mes, dia, claveDiaCivil: claveNormalizada } = obtenerComponentesDiaCivil(
    fechaMediodia,
    timezone
  );

  const inicioDate = crearFechaUTCDesdeCivil(
    anio,
    mes,
    dia,
    HORA_INICIO_VENTANA_LOCAL,
    0,
    timezone
  );

  const diaSiguienteUTC = new Date(Date.UTC(anio, mes - 1, dia + 1));
  const finDate = crearFechaUTCDesdeCivil(
    diaSiguienteUTC.getUTCFullYear(),
    diaSiguienteUTC.getUTCMonth() + 1,
    diaSiguienteUTC.getUTCDate(),
    HORA_FIN_VENTANA_LOCAL,
    0,
    timezone
  );

  const inicioMs = inicioDate.getTime();
  let finMs = finDate.getTime();
  if (finMs <= inicioMs) {
    finMs = inicioMs + 14 * 3_600_000;
  }

  return { inicioMs, finMs, fechaMediodia, claveNormalizada };
}

function calcularPenalizacionLunar(
  bloque: ReadonlyArray<PuntoCurvaAltitud>,
  esLunaPropia: boolean
): VentanaOptimaAstro['penalizacionLunar'] {
  if (esLunaPropia || bloque.length === 0) return 'nula';

  const altitudesLunaPositivas = bloque
    .map((p) => p.altitudLunaDeg)
    .filter((alt) => alt >= 0);

  if (altitudesLunaPositivas.length === 0) {
    return 'nula';
  }

  const instanteMedioMs =
    (bloque[0].instanteMs + bloque[bloque.length - 1].instanteMs) / 2;
  const iluminacionFraccion = Astronomy.Illumination(
    Astronomy.Body.Moon,
    new Date(instanteMedioMs)
  ).phase_fraction;

  const altitudMediaPositiva =
    altitudesLunaPositivas.reduce((acc, v) => acc + v, 0) / altitudesLunaPositivas.length;
  const proporcionTiempoConLuna = altitudesLunaPositivas.length / bloque.length;
  const impacto =
    iluminacionFraccion *
    Math.sin((altitudMediaPositiva * Math.PI) / 180) *
    proporcionTiempoConLuna;

  if (impacto < 0.08) return 'baja';
  if (impacto < 0.32) return 'moderada';
  return 'alta';
}

function calcularVentanaOptima(
  puntos: ReadonlyArray<PuntoCurvaAltitud>,
  esLunaPropia: boolean
): VentanaOptimaAstro | null {
  if (puntos.length === 0) return null;

  const umbralesOscuridad: readonly number[] = [
    UMBRAL_NOCHE_ASTRONOMICA_DEG,
    UMBRAL_CREPUSCULO_NAUTICO_DEG,
    UMBRAL_CREPUSCULO_CIVIL_DEG,
    0,
  ];

  let umbralSolElegido: number | null = null;
  let umbralAltitudElegido: number | null = null;

  for (const umbralSol of umbralesOscuridad) {
    const puntosOscuros = puntos.filter((p) => p.altitudSolDeg <= umbralSol);
    if (puntosOscuros.length === 0) continue;

    const cumpleOptimo = puntosOscuros.some((p) => {
      const horizonteLocal =
        typeof p.altitudHorizonteGrados === 'number' && Number.isFinite(p.altitudHorizonteGrados)
          ? p.altitudHorizonteGrados
          : 0;
      return p.altitudAstroDeg >= Math.max(UMBRAL_ALTITUD_OPTIMA_DEG, horizonteLocal);
    });
    if (cumpleOptimo) {
      umbralSolElegido = umbralSol;
      umbralAltitudElegido = UMBRAL_ALTITUD_OPTIMA_DEG;
      break;
    }

    const cumpleMinimo = puntosOscuros.some((p) => {
      const horizonteLocal =
        typeof p.altitudHorizonteGrados === 'number' && Number.isFinite(p.altitudHorizonteGrados)
          ? p.altitudHorizonteGrados
          : 0;
      return p.altitudAstroDeg >= Math.max(UMBRAL_ALTITUD_MINIMA_DEG, horizonteLocal);
    });
    if (cumpleMinimo && umbralSolElegido === null) {
      umbralSolElegido = umbralSol;
      umbralAltitudElegido = UMBRAL_ALTITUD_MINIMA_DEG;
    }
  }

  if (umbralSolElegido === null || umbralAltitudElegido === null) {
    return null;
  }

  // Agrupar bloques contiguos elegibles respetando el horizonte local efectivo en cada muestra
  const bloques: PuntoCurvaAltitud[][] = [];
  let bloqueActual: PuntoCurvaAltitud[] = [];

  for (const punto of puntos) {
    const horizonteLocal =
      typeof punto.altitudHorizonteGrados === 'number' &&
      Number.isFinite(punto.altitudHorizonteGrados)
        ? punto.altitudHorizonteGrados
        : 0;
    const umbralEfectivo = Math.max(umbralAltitudElegido, horizonteLocal);
    const esElegible =
      punto.altitudSolDeg <= umbralSolElegido &&
      punto.altitudAstroDeg >= umbralEfectivo;

    if (esElegible) {
      bloqueActual.push(punto);
    } else if (bloqueActual.length > 0) {
      bloques.push(bloqueActual);
      bloqueActual = [];
    }
  }
  if (bloqueActual.length > 0) {
    bloques.push(bloqueActual);
  }

  if (bloques.length === 0) return null;

  // Elegir el bloque contiguo con mayor duración (desempate por altitud media más alta)
  let mejorBloque = bloques[0];
  let mejorMedia =
    mejorBloque.reduce((acc, p) => acc + p.altitudAstroDeg, 0) / mejorBloque.length;

  for (let i = 1; i < bloques.length; i += 1) {
    const candidato = bloques[i];
    const mediaCandidato =
      candidato.reduce((acc, p) => acc + p.altitudAstroDeg, 0) / candidato.length;
    if (
      candidato.length > mejorBloque.length ||
      (candidato.length === mejorBloque.length && mediaCandidato > mejorMedia)
    ) {
      mejorBloque = candidato;
      mejorMedia = mediaCandidato;
    }
  }

  const primero = mejorBloque[0];
  const ultimo = mejorBloque[mejorBloque.length - 1];
  const duracionMinutos =
    mejorBloque.length > 1
      ? Math.round((ultimo.instanteMs - primero.instanteMs) / 60_000)
      : 15;

  let pico = primero;
  for (let i = 1; i < mejorBloque.length; i += 1) {
    if (mejorBloque[i].altitudAstroDeg > pico.altitudAstroDeg) {
      pico = mejorBloque[i];
    }
  }

  return {
    inicioMs: primero.instanteMs,
    finMs: ultimo.instanteMs,
    horaInicioTexto: primero.horaLocalTexto,
    horaFinTexto: ultimo.horaLocalTexto,
    duracionMinutos,
    altitudMaximaDeg: Number(pico.altitudAstroDeg.toFixed(1)),
    horaPicoTexto: pico.horaLocalTexto,
    penalizacionLunar: calcularPenalizacionLunar(mejorBloque, esLunaPropia),
  };
}

function guardarEnCacheCurva(clave: string, valor: DatosCurvaAltitudNocturna): void {
  if (cacheCurvasAltitud.has(clave)) {
    cacheCurvasAltitud.delete(clave);
  } else if (cacheCurvasAltitud.size >= MAX_ENTRADAS_CACHE_CURVA) {
    const primeraClave = cacheCurvasAltitud.keys().next().value;
    if (typeof primeraClave === 'string') {
      cacheCurvasAltitud.delete(primeraClave);
    }
  }
  cacheCurvasAltitud.set(clave, valor);
}

/**
 * Limpia la caché LRU en memoria de curvas de altitud nocturna (utilidad determinista para pruebas).
 */
export function limpiarCacheCurvasAltitud(): void {
  cacheCurvasAltitud.clear();
}

/**
 * Calcula la curva horaria de altitud nocturna (18:00 a 08:00 local en pasos de 15 min),
 * los crepúsculos locales y la ventana óptima de observación para un astro dado.
 *
 * Usa exclusivamente `astronomy-engine` y formatea horas en la zona IANA explícita del observatorio.
 * Incluye caché LRU acotada por `claveDiaCivil`, ubicación, astro y firma del perfil de horizonte.
 */
export function calcularCurvaAltitudNocturna(
  parametros: ParametrosCurvaAltitud
): DatosCurvaAltitudNocturna {
  const timezone = normalizarZonaHoraria(
    parametros.ubicacion.timezone,
    parametros.ubicacion.latitud,
    parametros.ubicacion.longitud
  );

  const { inicioMs, finMs, fechaMediodia, claveNormalizada } =
    calcularLimitesVentanaNocturnaCivil(parametros.claveDiaCivil, timezone);

  const firmaPerfilHorizonte = generarFirmaPerfilHorizonte(parametros.perfilHorizonte);
  const tieneHorizonteElevado = firmaPerfilHorizonte !== 'despejado';

  const claveCache = [
    claveNormalizada,
    parametros.ubicacion.latitud.toFixed(4),
    parametros.ubicacion.longitud.toFixed(4),
    Math.round(parametros.ubicacion.altitud),
    timezone,
    parametros.astroId.trim().toLowerCase(),
    parametros.categoria ?? '',
    typeof parametros.raHoras === 'number' ? parametros.raHoras.toFixed(4) : '',
    typeof parametros.decGrados === 'number' ? parametros.decGrados.toFixed(4) : '',
    firmaPerfilHorizonte,
  ].join('|');

  const enCache = cacheCurvasAltitud.get(claveCache);
  if (enCache) {
    cacheCurvasAltitud.delete(claveCache);
    cacheCurvasAltitud.set(claveCache, enCache);
    return enCache;
  }

  const resultadoVacio: DatosCurvaAltitudNocturna = {
    claveDiaCivil: claveNormalizada,
    astroId: parametros.astroId,
    nombreAstro: parametros.nombreAstro,
    puntos: [],
    ventanaOptima: null,
    crepusculos: {
      civilInicioMs: null,
      nauticoInicioMs: null,
      astronomicoInicioMs: null,
      astronomicoFinMs: null,
      nauticoFinMs: null,
      civilFinMs: null,
    },
    esCircumpolar: false,
    nuncaCulminaSobreHorizonte: true,
  };

  if (!esEntradaAstronomicaValida(fechaMediodia, parametros.ubicacion)) {
    return resultadoVacio;
  }

  const astroResuelto = resolverAstroParaCurva(parametros);
  if (!astroResuelto) {
    return resultadoVacio;
  }

  const observador = new Astronomy.Observer(
    parametros.ubicacion.latitud,
    parametros.ubicacion.longitud,
    parametros.ubicacion.altitud
  );

  const ecuatorialPrecesado =
    astroResuelto.tipo === 'ecuatorial'
      ? precesarJ2000AFecha(
          astroResuelto.raHorasJ2000,
          astroResuelto.decGradosJ2000,
          fechaMediodia
        )
      : null;

  const esLunaPropia =
    astroResuelto.tipo === 'cuerpo' && astroResuelto.cuerpo === Astronomy.Body.Moon;

  const puntos: PuntoCurvaAltitud[] = [];

  for (let instanteMs = inicioMs; instanteMs <= finMs; instanteMs += PASO_MUESTREO_MS) {
    const fechaPaso = new Date(instanteMs);

    const eqSol = Astronomy.Equator(Astronomy.Body.Sun, fechaPaso, observador, true, true);
    const horSol = Astronomy.Horizon(fechaPaso, observador, eqSol.ra, eqSol.dec, 'normal');

    const eqLuna = Astronomy.Equator(Astronomy.Body.Moon, fechaPaso, observador, true, true);
    const horLuna = Astronomy.Horizon(fechaPaso, observador, eqLuna.ra, eqLuna.dec, 'normal');

    let altitudAstroRaw: number;
    let acimutAstroRaw: number;
    if (astroResuelto.tipo === 'cuerpo') {
      if (astroResuelto.cuerpo === Astronomy.Body.Moon) {
        altitudAstroRaw = horLuna.altitude;
        acimutAstroRaw = horLuna.azimuth;
      } else if (astroResuelto.cuerpo === Astronomy.Body.Sun) {
        altitudAstroRaw = horSol.altitude;
        acimutAstroRaw = horSol.azimuth;
      } else {
        const eqAstro = Astronomy.Equator(
          astroResuelto.cuerpo,
          fechaPaso,
          observador,
          true,
          true
        );
        const horAstro = Astronomy.Horizon(
          fechaPaso,
          observador,
          eqAstro.ra,
          eqAstro.dec,
          'normal'
        );
        altitudAstroRaw = horAstro.altitude;
        acimutAstroRaw = horAstro.azimuth;
      }
    } else if (ecuatorialPrecesado) {
      const horAstro = Astronomy.Horizon(
        fechaPaso,
        observador,
        ecuatorialPrecesado.ra,
        ecuatorialPrecesado.dec,
        'normal'
      );
      altitudAstroRaw = horAstro.altitude;
      acimutAstroRaw = horAstro.azimuth;
    } else {
      altitudAstroRaw = -90;
      acimutAstroRaw = 0;
    }

    const altitudSolDeg = Number(horSol.altitude.toFixed(1));
    const altitudLunaDeg = Number(horLuna.altitude.toFixed(1));
    const altitudAstroDeg = Number(altitudAstroRaw.toFixed(1));
    const acimutAstroDeg = Number(normalizarAcimutGrados(acimutAstroRaw).toFixed(1));
    const altitudHorizonteGrados = tieneHorizonteElevado
      ? Number(interpolarAltitudHorizonte(acimutAstroDeg, parametros.perfilHorizonte).toFixed(1))
      : 0;

    puntos.push({
      instanteMs,
      horaLocalTexto: formatearHoraCurvaIANA(instanteMs, timezone),
      altitudAstroDeg,
      acimutAstroDeg,
      altitudHorizonteGrados,
      altitudLunaDeg,
      altitudSolDeg,
      esNocheAstronomica: horSol.altitude <= UMBRAL_NOCHE_ASTRONOMICA_DEG,
    });
  }

  // Búsqueda precisa de crepúsculos locales dentro de la noche activa
  const margenBusquedaMs = 4 * 3_600_000;
  const inicioBusquedaOcaso = new Date(inicioMs - margenBusquedaMs);
  const limiteBusquedaDias = (finMs - inicioMs + margenBusquedaMs * 2) / 86_400_000;
  const minCrepusculoMs = inicioMs - margenBusquedaMs;
  const maxCrepusculoMs = finMs + margenBusquedaMs;

  const civilInicioMs = buscarCruceCrepusculoMs(
    observador,
    -1,
    inicioBusquedaOcaso,
    limiteBusquedaDias,
    UMBRAL_CREPUSCULO_CIVIL_DEG,
    minCrepusculoMs,
    maxCrepusculoMs
  );
  const nauticoInicioMs = buscarCruceCrepusculoMs(
    observador,
    -1,
    inicioBusquedaOcaso,
    limiteBusquedaDias,
    UMBRAL_CREPUSCULO_NAUTICO_DEG,
    minCrepusculoMs,
    maxCrepusculoMs
  );
  const astronomicoInicioMs = buscarCruceCrepusculoMs(
    observador,
    -1,
    inicioBusquedaOcaso,
    limiteBusquedaDias,
    UMBRAL_NOCHE_ASTRONOMICA_DEG,
    minCrepusculoMs,
    maxCrepusculoMs
  );

  const baseAmanecerAstronomico = new Date(
    astronomicoInicioMs !== null ? astronomicoInicioMs + 60_000 : inicioMs
  );
  const baseAmanecerNautico = new Date(
    nauticoInicioMs !== null ? nauticoInicioMs + 60_000 : inicioMs
  );
  const baseAmanecerCivil = new Date(
    civilInicioMs !== null ? civilInicioMs + 60_000 : inicioMs
  );

  const astronomicoFinMs = buscarCruceCrepusculoMs(
    observador,
    1,
    baseAmanecerAstronomico,
    1.0,
    UMBRAL_NOCHE_ASTRONOMICA_DEG,
    minCrepusculoMs,
    maxCrepusculoMs
  );
  const nauticoFinMs = buscarCruceCrepusculoMs(
    observador,
    1,
    baseAmanecerNautico,
    1.0,
    UMBRAL_CREPUSCULO_NAUTICO_DEG,
    minCrepusculoMs,
    maxCrepusculoMs
  );
  const civilFinMs = buscarCruceCrepusculoMs(
    observador,
    1,
    baseAmanecerCivil,
    1.0,
    UMBRAL_CREPUSCULO_CIVIL_DEG,
    minCrepusculoMs,
    maxCrepusculoMs
  );

  const esCircumpolar = puntos.length > 0 && puntos.every((p) => p.altitudAstroDeg > 0);
  const maxAltitud =
    puntos.length > 0 ? Math.max(...puntos.map((p) => p.altitudAstroDeg)) : -90;
  const nuncaCulminaSobreHorizonte = maxAltitud <= 0;

  const ventanaOptima = nuncaCulminaSobreHorizonte
    ? null
    : calcularVentanaOptima(puntos, esLunaPropia);

  const resultado: DatosCurvaAltitudNocturna = {
    claveDiaCivil: claveNormalizada,
    astroId: parametros.astroId,
    nombreAstro: parametros.nombreAstro,
    puntos,
    ventanaOptima,
    crepusculos: {
      civilInicioMs,
      nauticoInicioMs,
      astronomicoInicioMs,
      astronomicoFinMs,
      nauticoFinMs,
      civilFinMs,
    },
    esCircumpolar,
    nuncaCulminaSobreHorizonte,
  };

  guardarEnCacheCurva(claveCache, resultado);
  return resultado;
}

/**
 * Formatea una duración en minutos como texto legible compacto (ej. "3 h 45 min", "45 min").
 */
export function formatearDuracionVentana(duracionMinutos: number): string {
  if (!Number.isFinite(duracionMinutos) || duracionMinutos <= 0) return '0 min';
  const horas = Math.floor(duracionMinutos / 60);
  const minutos = Math.round(duracionMinutos % 60);
  if (horas === 0) return `${minutos} min`;
  if (minutos === 0) return `${horas} h`;
  return `${horas} h ${minutos} min`;
}

export interface ParametrosResumenVentanaPlan {
  id: string;
  nombre: string;
  tipoEtiqueta: string;
  curva: DatosCurvaAltitudNocturna;
  timezone: string;
  /** Altitud mínima observable en grados (por defecto 15°) */
  altitudMinimaObservableDeg?: number;
  /** Hora de culminación de respaldo en formato HH:mm si la curva no contiene puntos */
  horaCulminacionRespaldo?: string;
  /** Altitud máxima de respaldo en grados si la curva no contiene puntos */
  altitudMaximaRespaldoDeg?: number;
}

function mapearPenalizacionARiesgoLunar(
  penalizacion: VentanaOptimaAstro['penalizacionLunar']
): NivelRiesgoLunarPlan {
  if (penalizacion === 'alta') return 'alto';
  if (penalizacion === 'moderada') return 'moderado';
  return 'bajo';
}

function esAstroLuna(astroId: string): boolean {
  const limpio = astroId.trim().toLowerCase().replace(/^planeta-/, '');
  return limpio === 'moon' || limpio === 'luna';
}

/**
 * Convierte una hora `HH:mm` dentro de la noche (18:00–08:00) a minutos desde medianoche
 * con pivote nocturno en las 18:00 (00:00–17:59 se mapean a 24:00–41:59) para ordenar
 * cronológicamente sin saltos al cruzar la medianoche.
 */
function parsearMinutosNocturnos(horaTexto: string | null | undefined): number {
  if (!horaTexto) return Number.POSITIVE_INFINITY;
  const coincidencia = /^(\d{2}):(\d{2})$/.exec(horaTexto.trim());
  if (!coincidencia) return Number.POSITIVE_INFINITY;
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (!Number.isFinite(horas) || !Number.isFinite(minutos) || horas > 23 || minutos > 59) {
    return Number.POSITIVE_INFINITY;
  }
  const horasNocturnas = horas < HORA_INICIO_VENTANA_LOCAL ? horas + 24 : horas;
  return horasNocturnas * 60 + minutos;
}

/**
 * Transforma una curva horaria nocturna ya calculada y memoizada por `claveDiaCivil`
 * en un resumen compacto para la UI, la exportación Markdown y la hoja imprimible PDF.
 */
export function construirResumenVentanaPlan(
  parametros: ParametrosResumenVentanaPlan
): ResumenVentanaPlanObjetivo {
  const {
    id,
    nombre,
    tipoEtiqueta,
    curva,
    timezone,
    altitudMinimaObservableDeg = ALTITUD_MINIMA_OBSERVABLE_PLAN_DEG,
    horaCulminacionRespaldo = '—',
    altitudMaximaRespaldoDeg = 0,
  } = parametros;

  const tzSegura = normalizarZonaHoraria(timezone);
  const puntos = curva.puntos;

  let puntoMaximo: PuntoCurvaAltitud | null = null;
  for (const punto of puntos) {
    if (!puntoMaximo || punto.altitudAstroDeg > puntoMaximo.altitudAstroDeg) {
      puntoMaximo = punto;
    }
  }

  const altitudMaximaGrados =
    puntoMaximo !== null
      ? Number(puntoMaximo.altitudAstroDeg.toFixed(1))
      : Number(
          (Number.isFinite(altitudMaximaRespaldoDeg) ? altitudMaximaRespaldoDeg : 0).toFixed(1)
        );

  const horaCulminacion =
    puntoMaximo !== null
      ? formatearHoraCurvaIANA(puntoMaximo.instanteMs, tzSegura)
      : horaCulminacionRespaldo;

  const ventana = curva.ventanaOptima;
  const tieneVentanaOptima =
    ventana !== null &&
    !curva.nuncaCulminaSobreHorizonte &&
    ventana.altitudMaximaDeg >= altitudMinimaObservableDeg;

  let horaInicioOptima: string | null = null;
  let horaFinOptima: string | null = null;
  let ventanaInicioMs: number | null = null;
  let ventanaFinMs: number | null = null;
  let inicioBarraPct: number | null = null;
  let anchoBarraPct: number | null = null;

  if (tieneVentanaOptima && ventana) {
    horaInicioOptima = formatearHoraCurvaIANA(ventana.inicioMs, tzSegura);
    horaFinOptima = formatearHoraCurvaIANA(ventana.finMs, tzSegura);
    ventanaInicioMs = ventana.inicioMs;
    ventanaFinMs = ventana.finMs;

    if (puntos.length >= 2) {
      const inicioRangoMs = puntos[0].instanteMs;
      const finRangoMs = puntos[puntos.length - 1].instanteMs;
      const duracionRangoMs = finRangoMs - inicioRangoMs;

      if (duracionRangoMs > 0) {
        const inicioCrudo = ((ventana.inicioMs - inicioRangoMs) / duracionRangoMs) * 100;
        const inicioAcotado = Math.max(0, Math.min(100, inicioCrudo));
        const finEfectivoMs =
          ventana.finMs > ventana.inicioMs
            ? ventana.finMs
            : Math.min(finRangoMs, ventana.inicioMs + PASO_MUESTREO_MS);
        const finCrudo = ((finEfectivoMs - inicioRangoMs) / duracionRangoMs) * 100;
        const finAcotado = Math.max(inicioAcotado, Math.min(100, finCrudo));
        const anchoAcotado = Math.max(0, Math.min(100 - inicioAcotado, finAcotado - inicioAcotado));

        inicioBarraPct = Number(inicioAcotado.toFixed(1));
        anchoBarraPct = Number(anchoAcotado.toFixed(1));
      }
    }
  }

  let riesgoLunar: NivelRiesgoLunarPlan;
  if (ventana) {
    riesgoLunar = mapearPenalizacionARiesgoLunar(ventana.penalizacionLunar);
  } else if (puntos.length > 0) {
    const puntosOscuros = puntos.filter((p) => p.altitudSolDeg <= UMBRAL_CREPUSCULO_CIVIL_DEG);
    const muestraLunar = puntosOscuros.length > 0 ? puntosOscuros : puntos;
    riesgoLunar = mapearPenalizacionARiesgoLunar(
      calcularPenalizacionLunar(muestraLunar, esAstroLuna(curva.astroId))
    );
  } else {
    riesgoLunar = 'bajo';
  }

  return {
    id,
    nombre,
    tipoEtiqueta,
    horaInicioOptima,
    horaFinOptima,
    horaCulminacion,
    altitudMaximaGrados,
    riesgoLunar,
    inicioBarraPct,
    anchoBarraPct,
    ventanaInicioMs,
    ventanaFinMs,
  };
}

/**
 * Comparador cronológico de ataque nocturno:
 * ordena primero por `horaInicioOptima` ascendente dentro de la noche (18:00→08:00),
 * desempata por `horaCulminacion`, y deja al final los objetivos sin ventana óptima.
 */
export function compararResumenVentanaPlan(
  a: ResumenVentanaPlanObjetivo,
  b: ResumenVentanaPlanObjetivo
): number {
  const tieneA = a.horaInicioOptima !== null;
  const tieneB = b.horaInicioOptima !== null;
  if (tieneA && !tieneB) return -1;
  if (!tieneA && tieneB) return 1;

  if (tieneA && tieneB) {
    if (a.inicioBarraPct !== null && b.inicioBarraPct !== null && a.inicioBarraPct !== b.inicioBarraPct) {
      return a.inicioBarraPct - b.inicioBarraPct;
    }
    const inicioA = parsearMinutosNocturnos(a.horaInicioOptima);
    const inicioB = parsearMinutosNocturnos(b.horaInicioOptima);
    if (inicioA !== inicioB) return inicioA - inicioB;
  }

  const culmA = parsearMinutosNocturnos(a.horaCulminacion);
  const culmB = parsearMinutosNocturnos(b.horaCulminacion);
  if (culmA !== culmB) return culmA - culmB;

  return b.altitudMaximaGrados - a.altitudMaximaGrados;
}

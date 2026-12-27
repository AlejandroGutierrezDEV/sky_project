import type {
  EfemerideAnual,
  HitoProximoResumen,
  ParametrosEfemeridesAnuales,
  ResumenProximosHitos,
} from '../../types/astronomy';
import { normalizarZonaHoraria } from '../lunarCalculations';
import {
  calcularEfemeridesAnuales,
  obtenerClaveDiaCivilIana,
} from './efemeridesAnuales';

const MS_POR_DIA = 86_400_000;
const VENTANA_DESTACADA_DIAS = 30;
const MESES_VENTANA_DEFECTO = 3;
const LIMITE_MAXIMO_HITOS = 3;

const PATRON_CLAVE_DIA_CIVIL = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Convierte una clave civil `YYYY-MM-DD` a milisegundos UTC (00:00:00Z),
 * validando el calendario gregoriano real (incluidos años bisiestos).
 * Devuelve `null` si el formato o la fecha no son válidos.
 */
function parsearClaveDiaCivilUtcMs(clave: string): number | null {
  if (typeof clave !== 'string') return null;
  const coincidencia = PATRON_CLAVE_DIA_CIVIL.exec(clave.trim());
  if (!coincidencia) return null;

  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);

  if (
    !Number.isInteger(anio) ||
    !Number.isInteger(mes) ||
    !Number.isInteger(dia) ||
    anio < 1900 ||
    anio > 2200 ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31
  ) {
    return null;
  }

  const ms = Date.UTC(anio, mes - 1, dia);
  if (!Number.isFinite(ms)) return null;

  const fechaVerificacion = new Date(ms);
  if (
    fechaVerificacion.getUTCFullYear() !== anio ||
    fechaVerificacion.getUTCMonth() !== mes - 1 ||
    fechaVerificacion.getUTCDate() !== dia
  ) {
    return null;
  }

  return ms;
}

/**
 * Calcula la diferencia entera en días civiles (`claveDestino - claveOrigen`) operando
 * exclusivamente en UTC puro sobre claves `YYYY-MM-DD`, evitando desfases de ±1 día
 * en noches de cambio de horario de verano/invierno (DST).
 * Nunca devuelve `NaN`; ante claves inválidas retorna `0`.
 */
export function calcularDiasCivilesEntre(
  claveOrigen: string,
  claveDestino: string
): number {
  const origenMs = parsearClaveDiaCivilUtcMs(claveOrigen);
  const destinoMs = parsearClaveDiaCivilUtcMs(claveDestino);
  if (origenMs === null || destinoMs === null) {
    return 0;
  }
  return Math.round((destinoMs - origenMs) / MS_POR_DIA);
}

/**
 * Formatea una cuenta atrás entera en días civiles en español compacto:
 * `"Hoy"`, `"Mañana"` o `"En N días"`.
 */
export function formatearCuentaAtrasHito(dias: number): string {
  if (!Number.isFinite(dias)) return 'Hoy';
  const diasEnteros = Math.trunc(dias);
  if (diasEnteros <= 0) return 'Hoy';
  if (diasEnteros === 1) return 'Mañana';
  return `En ${diasEnteros} días`;
}

function esFaseLunarMayor(efemeride: EfemerideAnual): boolean {
  if (efemeride.categoria !== 'fase_lunar') return false;
  const tituloNorm = efemeride.titulo.toLowerCase();
  return (
    tituloNorm.includes('superluna') ||
    tituloNorm.includes('luna nueva') ||
    tituloNorm.includes('luna llena') ||
    tituloNorm.includes('microluna') ||
    efemeride.id.startsWith('fase-lunar-q0-') ||
    efemeride.id.startsWith('fase-lunar-q2-')
  );
}

function esLluviaConLunaFavorableOModerada(efemeride: EfemerideAnual): boolean {
  if (efemeride.categoria !== 'lluvia_meteoros') return false;
  return !efemeride.subtitulo.toLowerCase().includes('interferencia lunar alta');
}

function esEventoDestacado(efemeride: EfemerideAnual): boolean {
  switch (efemeride.categoria) {
    case 'eclipse_solar':
    case 'eclipse_lunar':
    case 'oposicion':
    case 'elongacion':
    case 'estacion':
      return true;
    case 'lluvia_meteoros':
      return esLluviaConLunaFavorableOModerada(efemeride);
    case 'fase_lunar':
      return esFaseLunarMayor(efemeride);
    case 'apside_lunar':
      return false;
  }
}

function calcularPuntajeRelevancia(efemeride: EfemerideAnual): number {
  let puntajeBase = 30;
  switch (efemeride.categoria) {
    case 'eclipse_solar':
    case 'eclipse_lunar':
      puntajeBase = 100;
      break;
    case 'oposicion':
      puntajeBase = 88;
      break;
    case 'lluvia_meteoros': {
      const subtituloNorm = efemeride.subtitulo.toLowerCase();
      if (subtituloNorm.includes('luna favorable')) {
        puntajeBase = 84;
      } else if (subtituloNorm.includes('interferencia lunar moderada')) {
        puntajeBase = 76;
      } else {
        puntajeBase = 45;
      }
      break;
    }
    case 'elongacion':
      puntajeBase = 78;
      break;
    case 'fase_lunar': {
      const tituloNorm = efemeride.titulo.toLowerCase();
      if (tituloNorm.includes('superluna')) {
        puntajeBase = 74;
      } else if (
        tituloNorm.includes('luna nueva') ||
        efemeride.id.startsWith('fase-lunar-q0-')
      ) {
        puntajeBase = 66;
      } else if (esFaseLunarMayor(efemeride)) {
        puntajeBase = 64;
      } else {
        puntajeBase = 38;
      }
      break;
    }
    case 'estacion':
      puntajeBase = 58;
      break;
    case 'apside_lunar':
      puntajeBase = 30;
      break;
  }

  if (efemeride.visibilidadLocal === 'optima') {
    return puntajeBase + 25;
  }
  if (efemeride.visibilidadLocal === 'parcial_horizonte') {
    return puntajeBase + 12;
  }
  return puntajeBase - 60;
}

interface CandidatoHitoInterno {
  efemeride: EfemerideAnual;
  diasHastaHito: number;
  instantePicoMs: number;
  puntaje: number;
  destacado: boolean;
  visible: boolean;
}

function compararPorPrioridad(
  a: CandidatoHitoInterno,
  b: CandidatoHitoInterno
): number {
  if (b.puntaje !== a.puntaje) {
    return b.puntaje - a.puntaje;
  }
  if (a.instantePicoMs !== b.instantePicoMs) {
    return a.instantePicoMs - b.instantePicoMs;
  }
  return a.efemeride.id.localeCompare(b.efemeride.id);
}

function agregarDesdeNivel(
  seleccionados: CandidatoHitoInterno[],
  idsSeleccionados: Set<string>,
  candidatosNivel: CandidatoHitoInterno[],
  limite: number
): void {
  if (seleccionados.length >= limite || candidatosNivel.length === 0) return;

  const ordenados = [...candidatosNivel].sort(compararPorPrioridad);
  for (const candidato of ordenados) {
    if (seleccionados.length >= limite) break;
    if (idsSeleccionados.has(candidato.efemeride.id)) continue;
    idsSeleccionados.add(candidato.efemeride.id);
    seleccionados.push(candidato);
  }
}

/**
 * Selecciona de forma determinista y pura hasta `limite` (máximo 3) próximos hitos
 * astronómicos reutilizando la caché LRU de `calcularEfemeridesAnuales`.
 *
 * Prioriza eventos localmente visibles y de alto interés dentro de los próximos 30 días,
 * completa con los siguientes hitos relevantes de la ventana si es necesario y devuelve
 * el resultado ordenado estrictamente en orden cronológico por `instantePicoIsoUtc`.
 */
export function obtenerResumenProximosHitos(
  parametros: ParametrosEfemeridesAnuales,
  limite = LIMITE_MAXIMO_HITOS
): ResumenProximosHitos {
  const latitudSegura = Number.isFinite(parametros.latitud)
    ? parametros.latitud
    : 0;
  const longitudSegura = Number.isFinite(parametros.longitud)
    ? parametros.longitud
    : 0;
  const elevacionSegura =
    typeof parametros.elevacionMetros === 'number' &&
    Number.isFinite(parametros.elevacionMetros)
      ? parametros.elevacionMetros
      : 0;
  const tzSegura = normalizarZonaHoraria(
    parametros.zonaHorariaIana,
    latitudSegura,
    longitudSegura
  );

  const claveDiaCivilReferencia =
    parsearClaveDiaCivilUtcMs(parametros.claveDiaCivilInicio) !== null
      ? parametros.claveDiaCivilInicio.trim()
      : obtenerClaveDiaCivilIana(new Date(), tzSegura);

  const limiteSeguro =
    Number.isFinite(limite) && limite > 0
      ? Math.min(LIMITE_MAXIMO_HITOS, Math.floor(limite))
      : 0;

  if (limiteSeguro === 0) {
    return {
      claveDiaCivilReferencia,
      hitos: [],
      totalEclipsesVisiblesProximos: 0,
    };
  }

  const mesesVentana =
    typeof parametros.mesesVentana === 'number' &&
    Number.isFinite(parametros.mesesVentana)
      ? Math.round(Math.min(12, Math.max(1, parametros.mesesVentana)))
      : MESES_VENTANA_DEFECTO;

  let efemerides: EfemerideAnual[];
  try {
    efemerides = calcularEfemeridesAnuales({
      claveDiaCivilInicio: claveDiaCivilReferencia,
      latitud: latitudSegura,
      longitud: longitudSegura,
      elevacionMetros: elevacionSegura,
      zonaHorariaIana: tzSegura,
      mesesVentana,
    });
  } catch {
    return {
      claveDiaCivilReferencia,
      hitos: [],
      totalEclipsesVisiblesProximos: 0,
    };
  }

  const candidatos: CandidatoHitoInterno[] = [];
  let totalEclipsesVisiblesProximos = 0;

  for (const efemeride of efemerides) {
    if (parsearClaveDiaCivilUtcMs(efemeride.claveDiaCivil) === null) continue;
    const instantePicoMs = Date.parse(efemeride.instantePicoIsoUtc);
    if (!Number.isFinite(instantePicoMs)) continue;

    const diasHastaHito = calcularDiasCivilesEntre(
      claveDiaCivilReferencia,
      efemeride.claveDiaCivil
    );
    if (diasHastaHito < 0) continue;

    const visible = efemeride.visibilidadLocal !== 'no_visible';
    if (
      visible &&
      (efemeride.categoria === 'eclipse_lunar' ||
        efemeride.categoria === 'eclipse_solar')
    ) {
      totalEclipsesVisiblesProximos += 1;
    }

    candidatos.push({
      efemeride,
      diasHastaHito,
      instantePicoMs,
      puntaje: calcularPuntajeRelevancia(efemeride),
      destacado: esEventoDestacado(efemeride),
      visible,
    });
  }

  if (candidatos.length === 0) {
    return {
      claveDiaCivilReferencia,
      hitos: [],
      totalEclipsesVisiblesProximos: 0,
    };
  }

  const seleccionados: CandidatoHitoInterno[] = [];
  const idsSeleccionados = new Set<string>();

  // Nivel 1: eventos visibles y destacados en los próximos 30 días civiles IANA
  agregarDesdeNivel(
    seleccionados,
    idsSeleccionados,
    candidatos.filter(
      (c) => c.visible && c.destacado && c.diasHastaHito <= VENTANA_DESTACADA_DIAS
    ),
    limiteSeguro
  );

  // Nivel 2: completar con eventos visibles y destacados en el resto de la ventana
  agregarDesdeNivel(
    seleccionados,
    idsSeleccionados,
    candidatos.filter(
      (c) => c.visible && c.destacado && c.diasHastaHito > VENTANA_DESTACADA_DIAS
    ),
    limiteSeguro
  );

  // Nivel 3: completar con el resto de eventos visibles (primero <= 30 días, luego resto)
  agregarDesdeNivel(
    seleccionados,
    idsSeleccionados,
    candidatos.filter(
      (c) => c.visible && c.diasHastaHito <= VENTANA_DESTACADA_DIAS
    ),
    limiteSeguro
  );
  agregarDesdeNivel(
    seleccionados,
    idsSeleccionados,
    candidatos.filter(
      (c) => c.visible && c.diasHastaHito > VENTANA_DESTACADA_DIAS
    ),
    limiteSeguro
  );

  // Nivel 4: respaldo defensivo en latitudes extremas si aún faltan elementos
  agregarDesdeNivel(seleccionados, idsSeleccionados, candidatos, limiteSeguro);

  // Orden cronológico estricto por instantePicoIsoUtc
  seleccionados.sort((a, b) => {
    const dif = a.instantePicoMs - b.instantePicoMs;
    if (dif !== 0) return dif;
    return a.efemeride.id.localeCompare(b.efemeride.id);
  });

  const hitos: HitoProximoResumen[] = seleccionados.map((c) => ({
    efemeride: c.efemeride,
    diasHastaHito: c.diasHastaHito,
    etiquetaCuentaAtras: formatearCuentaAtrasHito(c.diasHastaHito),
    esSimulable: Boolean(c.efemeride.eclipse),
  }));

  return {
    claveDiaCivilReferencia,
    hitos,
    totalEclipsesVisiblesProximos,
  };
}

import * as Astronomy from 'astronomy-engine';
import type {
  ClaveDiaCivil,
  EstadoLunaGalileana,
  EstadoVisualLunaJupiter,
  EventoGalileanoDia,
  NombreLunaGalileana,
  SnapshotJupiterSaturno,
} from '../../types/astronomy';
import {
  normalizarZonaHoraria,
  obtenerFechaReferenciaDiaCivil,
  obtenerLimitesDiaCivilUTC,
} from '../lunarCalculations';

const RADIO_ECUATORIAL_JUPITER_UA =
  Astronomy.JUPITER_EQUATORIAL_RADIUS_KM / Astronomy.KM_PER_AU;
const APLANAMIENTO_POLAR_JUPITER =
  Astronomy.JUPITER_POLAR_RADIUS_KM / Astronomy.JUPITER_EQUATORIAL_RADIUS_KM;

/** Radio ecuatorial estándar IAU de Saturno en kilómetros (60 268 km). */
const RADIO_ECUATORIAL_SATURNO_KM = 60268;
const RADIO_ECUATORIAL_SATURNO_UA = RADIO_ECUATORIAL_SATURNO_KM / Astronomy.KM_PER_AU;

/**
 * Longitud estimada de la Gran Mancha Roja (GMR) en Sistema II joviano (época 2026)
 * y semiancho angular máximo respecto al meridiano central en que resulta distinguible.
 */
export const LONGITUD_GMR_SISTEMA_II_DEG = 72;
export const SEMIANCHO_VISIBILIDAD_GMR_DEG = 55;

/** Umbral absoluto en grados por debajo del cual los anillos de Saturno se ven de canto. */
export const UMBRAL_ANILLOS_CANTO_DEG = 1.5;

/** Paso de muestreo fijo (5 minutos) para detección de eventos galileanos del día civil. */
const PASO_MUESTREO_EVENTOS_MIN = 5;
const PASO_MUESTREO_EVENTOS_MS = PASO_MUESTREO_EVENTOS_MIN * 60_000;
const ITERACIONES_BISECCION_EVENTO = 4;
const MAX_ENTRADAS_CACHE_EVENTOS = 32;
const EPSILON_VECTOR = 1e-12;

interface Vector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const ORDEN_LUNAS_GALILEANAS: ReadonlyArray<{
  readonly clave: 'io' | 'europa' | 'ganymede' | 'callisto';
  readonly nombre: NombreLunaGalileana;
  readonly slug: string;
}> = [
  { clave: 'io', nombre: 'Io', slug: 'io' },
  { clave: 'europa', nombre: 'Europa', slug: 'europa' },
  { clave: 'ganymede', nombre: 'Ganímedes', slug: 'ganimedes' },
  { clave: 'callisto', nombre: 'Calisto', slug: 'calisto' },
];

const cacheFormateadoresHora = new Map<string, Intl.DateTimeFormat>();
const cacheEventosDia = new Map<string, ReadonlyArray<EventoGalileanoDia>>();

function acotar(valor: number, minimo: number, maximo: number): number {
  if (!Number.isFinite(valor)) return minimo;
  return Math.min(maximo, Math.max(minimo, valor));
}

function normalizarAngulo360(grados: number): number {
  if (!Number.isFinite(grados)) return 0;
  return ((grados % 360) + 360) % 360;
}

function diferenciaAngularMinimaDeg(aDeg: number, bDeg: number): number {
  const diff = Math.abs(normalizarAngulo360(aDeg) - normalizarAngulo360(bDeg));
  return diff > 180 ? 360 - diff : diff;
}

function productoEscalar(a: Vector3, b: Vector3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function productoVectorial(a: Vector3, b: Vector3): Vector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function normaVector(v: Vector3): number {
  return Math.hypot(v.x, v.y, v.z);
}

function normalizarVector(v: Vector3, respaldo: Vector3): Vector3 {
  const longitud = normaVector(v);
  if (!Number.isFinite(longitud) || longitud <= EPSILON_VECTOR) {
    return respaldo;
  }
  return {
    x: v.x / longitud,
    y: v.y / longitud,
    z: v.z / longitud,
  };
}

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
 * Formatea una fecha UTC como `HH:mm` en la zona horaria IANA explícita del observatorio,
 * normalizando `24:xx` a `00:xx` sin depender de la zona del sistema anfitrión.
 */
export function formatearHoraFenomenoIANA(fecha: Date, zonaHorariaIana: string): string {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  if (Number.isNaN(fecha.getTime())) return '--:--';
  try {
    return obtenerFormateadorHoraLocal(tzSegura).format(fecha).replace(/^24:/, '00:');
  } catch {
    const horas = String(fecha.getUTCHours()).padStart(2, '0');
    const minutos = String(fecha.getUTCMinutes()).padStart(2, '0');
    return `${horas}:${minutos}`;
  }
}

/**
 * Calcula la longitud aproximada del meridiano central de Júpiter en Sistema II (0..360°)
 * usando la formulación determinista de Meeus (Astronomical Algorithms, cap. 43) sobre época J2000
 * con corrección por tiempo de luz y ángulo de fase solar.
 */
function calcularMeridianoCentralSistemaII(
  tiempoObservacion: Astronomy.AstroTime,
  distanciaJupiterUa: number
): number {
  const d = tiempoObservacion.ut;
  const distSegura = Math.max(1, Number.isFinite(distanciaJupiterUa) ? distanciaJupiterUa : 5.2);
  const tiempoLuzDias = distSegura / Astronomy.C_AUDAY;

  // Anomalías medias y corrección de fase (Meeus, cap. 43)
  const vDeg = 172.74 + 0.00111588 * d;
  const mDeg = 357.529 + 0.9856003 * d;
  const nDeg = 20.02 + 0.0830853 * d + 0.329 * Math.sin(vDeg * Astronomy.DEG2RAD);
  const jDeg = 66.115 + 0.9025179 * d - 0.329 * Math.sin(vDeg * Astronomy.DEG2RAD);

  const aDeg =
    1.915 * Math.sin(mDeg * Astronomy.DEG2RAD) +
    0.02 * Math.sin(2 * mDeg * Astronomy.DEG2RAD);
  const bDeg =
    5.555 * Math.sin(nDeg * Astronomy.DEG2RAD) +
    0.168 * Math.sin(2 * nDeg * Astronomy.DEG2RAD);
  const kRad = (jDeg + aDeg - bDeg) * Astronomy.DEG2RAD;

  const rTierra =
    1.00014 -
    0.01671 * Math.cos(mDeg * Astronomy.DEG2RAD) -
    0.00014 * Math.cos(2 * mDeg * Astronomy.DEG2RAD);
  const senoPsi = acotar((rTierra / distSegura) * Math.sin(kRad), -1, 1);
  const psiDeg = Math.asin(senoPsi) * Astronomy.RAD2DEG;

  const meridiano = 181.62 + 870.27003539 * (d - tiempoLuzDias) + psiDeg;
  return Number(normalizarAngulo360(meridiano).toFixed(2));
}

/**
 * Calcula las coordenadas proyectadas en radios jovianos y el estado visual de las 4 lunas
 * galileanas en un instante dado (complejidad O(1)).
 */
function calcularLunasGalileanasEnInstante(fecha: Date): {
  lunas: ReadonlyArray<EstadoLunaGalileana>;
  distanciaJupiterUa: number;
  tiempoObservacion: Astronomy.AstroTime;
} {
  const tiempoObservacion = Astronomy.MakeTime(fecha);
  const vecJupiterDesdeTierra = Astronomy.GeoVector(Astronomy.Body.Jupiter, tiempoObservacion, true);
  const distanciaJupiterUa = Math.max(1e-6, vecJupiterDesdeTierra.Length());

  // Retrodatamos por tiempo de viaje de la luz (~33-53 min) para reflejar el instante observado desde la Tierra
  const tiempoEmision = tiempoObservacion.AddDays(-distanciaJupiterUa / Astronomy.C_AUDAY);
  const infoLunas = Astronomy.JupiterMoons(tiempoEmision);
  const ejeJupiter = Astronomy.RotationAxis(Astronomy.Body.Jupiter, tiempoEmision);
  const vecJupiterDesdeSol = Astronomy.HelioVector(Astronomy.Body.Jupiter, tiempoEmision);

  // Base ortonormal en el plano del cielo centrada en Júpiter:
  // +eZ hacia la Tierra, +eY hacia el norte planetario proyectado, +eX = eY × eZ (Oeste celeste a la derecha)
  const eZ = normalizarVector(
    {
      x: -vecJupiterDesdeTierra.x,
      y: -vecJupiterDesdeTierra.y,
      z: -vecJupiterDesdeTierra.z,
    },
    { x: 0, y: 0, z: 1 }
  );

  const norteBruto: Vector3 = {
    x: ejeJupiter.north.x,
    y: ejeJupiter.north.y,
    z: ejeJupiter.north.z,
  };
  const compZ = productoEscalar(norteBruto, eZ);
  const norteProyectado: Vector3 = {
    x: norteBruto.x - compZ * eZ.x,
    y: norteBruto.y - compZ * eZ.y,
    z: norteBruto.z - compZ * eZ.z,
  };
  const eY = normalizarVector(norteProyectado, { x: 0, y: 1, z: 0 });
  const eX = normalizarVector(productoVectorial(eY, eZ), { x: 1, y: 0, z: 0 });

  // Dirección antisolar (eje del cono de sombra de Júpiter)
  const uAntisolar = normalizarVector(
    {
      x: vecJupiterDesdeSol.x,
      y: vecJupiterDesdeSol.y,
      z: vecJupiterDesdeSol.z,
    },
    { x: 1, y: 0, z: 0 }
  );

  const invRadioJupiterUa = 1 / RADIO_ECUATORIAL_JUPITER_UA;

  const lunas: EstadoLunaGalileana[] = ORDEN_LUNAS_GALILEANAS.map(({ clave, nombre }) => {
    const sv = infoLunas[clave];
    const rRj: Vector3 = {
      x: sv.x * invRadioJupiterUa,
      y: sv.y * invRadioJupiterUa,
      z: sv.z * invRadioJupiterUa,
    };

    const xRadios = productoEscalar(rRj, eX);
    const yRadios = productoEscalar(rRj, eY);
    const zRadios = productoEscalar(rRj, eZ);

    // Comprobación sobre el disco achatado de Júpiter
    const radioNormalizadoDisco = Math.hypot(xRadios, yRadios / APLANAMIENTO_POLAR_JUPITER);

    // Comprobación geométrica del cilindro de sombra solar tras Júpiter
    const proyAntisolar = productoEscalar(rRj, uAntisolar);
    let enSombraJupiter = false;
    if (proyAntisolar > 0) {
      const perpX = rRj.x - proyAntisolar * uAntisolar.x;
      const perpY = rRj.y - proyAntisolar * uAntisolar.y;
      const perpZ = rRj.z - proyAntisolar * uAntisolar.z;
      const distEjeSombra = Math.hypot(perpX, perpY, perpZ);
      enSombraJupiter = distEjeSombra < 1.0;
    }

    let estado: EstadoVisualLunaJupiter = 'visible';
    let enTransito = false;

    if (radioNormalizadoDisco <= 1.0 && zRadios > 0) {
      estado = 'transito_disco';
      enTransito = true;
    } else if (radioNormalizadoDisco <= 1.0 && zRadios < 0) {
      estado = 'ocultacion_detras';
    } else if (enSombraJupiter) {
      estado = 'eclipse_sombra';
    }

    const distanciaAparenteRadios = Math.hypot(xRadios, yRadios);

    return {
      nombre,
      xRadios: Number(xRadios.toFixed(3)),
      yRadios: Number(yRadios.toFixed(3)),
      zRadios: Number(zRadios.toFixed(3)),
      estado,
      enTransito,
      distanciaAparenteRadios: Number(distanciaAparenteRadios.toFixed(3)),
    };
  });

  return { lunas, distanciaJupiterUa, tiempoObservacion };
}

/**
 * Calcula en O(1) el estado instantáneo de las 4 lunas galileanas de Júpiter,
 * la orientación estimada de la Gran Mancha Roja y la apertura de los anillos de Saturno
 * para una fecha y zona horaria IANA explícita.
 */
export function calcularSnapshotJupiterSaturno(
  fecha: Date,
  zonaHorariaIana: string
): SnapshotJupiterSaturno {
  const fechaSegura = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);

  // 1. Júpiter y sus 4 lunas galileanas
  const { lunas, distanciaJupiterUa, tiempoObservacion } =
    calcularLunasGalileanasEnInstante(fechaSegura);

  const meridianoCentralSysIIDeg = calcularMeridianoCentralSistemaII(
    tiempoObservacion,
    distanciaJupiterUa
  );
  const granManchaRojaVisible =
    diferenciaAngularMinimaDeg(meridianoCentralSysIIDeg, LONGITUD_GMR_SISTEMA_II_DEG) <=
    SEMIANCHO_VISIBILIDAD_GMR_DEG;

  const diametroAngularJupiterArcsec = Number(
    (2 * Math.atan(RADIO_ECUATORIAL_JUPITER_UA / distanciaJupiterUa) * Astronomy.RAD2DEG * 3600).toFixed(
      1
    )
  );

  // 2. Saturno y orientación de anillos mediante GeoVector + RotationAxis (eje polar IAU)
  const vecSaturnoDesdeTierra = Astronomy.GeoVector(Astronomy.Body.Saturn, tiempoObservacion, true);
  const distanciaSaturnoUa = Math.max(1e-6, vecSaturnoDesdeTierra.Length());
  const ejeSaturno = Astronomy.RotationAxis(Astronomy.Body.Saturn, tiempoObservacion);

  // Vector unitario desde Saturno hacia la Tierra: su producto escalar con el polo norte
  // de Saturno da exactamente sin(B), donde B es la latitud planetocéntrica sub-terrestre.
  const uTierraDesdeSaturno = normalizarVector(
    {
      x: -vecSaturnoDesdeTierra.x,
      y: -vecSaturnoDesdeTierra.y,
      z: -vecSaturnoDesdeTierra.z,
    },
    { x: 0, y: 0, z: 1 }
  );
  const norteSaturno = normalizarVector(
    {
      x: ejeSaturno.north.x,
      y: ejeSaturno.north.y,
      z: ejeSaturno.north.z,
    },
    { x: 0, y: 0, z: 1 }
  );

  const senoInclinacion = acotar(productoEscalar(uTierraDesdeSaturno, norteSaturno), -1, 1);
  const inclinacionAnillosDeg = Number(
    (Math.asin(senoInclinacion) * Astronomy.RAD2DEG).toFixed(2)
  );

  let hemisferioVisible: 'norte' | 'sur' | 'canto';
  if (Math.abs(inclinacionAnillosDeg) < UMBRAL_ANILLOS_CANTO_DEG) {
    hemisferioVisible = 'canto';
  } else if (inclinacionAnillosDeg > 0) {
    hemisferioVisible = 'norte';
  } else {
    hemisferioVisible = 'sur';
  }

  const diametroAngularSaturnoArcsec = Number(
    (2 * Math.atan(RADIO_ECUATORIAL_SATURNO_UA / distanciaSaturnoUa) * Astronomy.RAD2DEG * 3600).toFixed(
      1
    )
  );
  const razonAspectoAnillo = Number(
    Math.abs(Math.sin(inclinacionAnillosDeg * Astronomy.DEG2RAD)).toFixed(4)
  );

  return {
    instanteIsoUtc: fechaSegura.toISOString(),
    horaLocalTexto: formatearHoraFenomenoIANA(fechaSegura, tzSegura),
    jupiter: {
      lunas,
      meridianoCentralSysIIDeg,
      granManchaRojaVisible,
      diametroAngularArcsec: diametroAngularJupiterArcsec,
    },
    saturno: {
      inclinacionAnillosDeg,
      hemisferioVisible,
      diametroAngularArcsec: diametroAngularSaturnoArcsec,
      razonAspectoAnillo,
    },
  };
}

function describirEventoGalileano(
  luna: NombreLunaGalileana,
  tipo: EventoGalileanoDia['tipo']
): string {
  switch (tipo) {
    case 'inicio_transito':
      return `${luna} inicia tránsito sobre el disco de Júpiter`;
    case 'fin_transito':
      return `${luna} finaliza tránsito sobre el disco de Júpiter`;
    case 'inicio_ocultacion':
      return `${luna} entra en ocultación tras Júpiter`;
    case 'fin_ocultacion':
      return `${luna} reaparece tras Júpiter`;
  }
}

function refinarInstanteTransicionMs(
  inicioMs: number,
  finMs: number,
  indiceLuna: number,
  estadoDestino: 'transito_disco' | 'ocultacion_detras',
  entraEnEstado: boolean
): number {
  let lo = inicioMs;
  let hi = finMs;

  for (let i = 0; i < ITERACIONES_BISECCION_EVENTO; i += 1) {
    const mid = Math.round((lo + hi) / 2);
    const { lunas } = calcularLunasGalileanasEnInstante(new Date(mid));
    const estaEnObjetivo = lunas[indiceLuna]?.estado === estadoDestino;
    const cumplida = entraEnEstado ? estaEnObjetivo : !estaEnObjetivo;
    if (cumplida) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  return hi;
}

function guardarEnCacheEventos(
  clave: string,
  eventos: ReadonlyArray<EventoGalileanoDia>
): void {
  if (cacheEventosDia.has(clave)) {
    cacheEventosDia.delete(clave);
  } else if (cacheEventosDia.size >= MAX_ENTRADAS_CACHE_EVENTOS) {
    const masAntigua = cacheEventosDia.keys().next().value;
    if (masAntigua !== undefined) {
      cacheEventosDia.delete(masAntigua);
    }
  }
  cacheEventosDia.set(clave, eventos);
}

/**
 * Limpia la caché LRU de eventos galileanos (utilidad determinista para pruebas).
 */
export function limpiarCacheFenomenosPlanetarios(): void {
  cacheEventosDia.clear();
}

/**
 * Detecta todos los eventos de tránsito y ocultación de las 4 lunas galileanas ocurridos
 * durante el día civil `claveDiaCivil` en la zona horaria IANA `zonaHorariaIana`,
 * muestreando a intervalos fijos de 5 minutos con refinamiento por bisección y caché LRU.
 */
export function calcularEventosGalileanosDia(
  claveDiaCivil: ClaveDiaCivil,
  zonaHorariaIana: string
): EventoGalileanoDia[] {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  const fechaRef = obtenerFechaReferenciaDiaCivil(claveDiaCivil, tzSegura, 12);
  const { inicioDiaUTC, finDiaUTC, claveDiaCivil: claveNormalizada } = obtenerLimitesDiaCivilUTC(
    fechaRef,
    tzSegura
  );

  const claveCache = `${claveNormalizada}|${tzSegura}`;
  const cacheado = cacheEventosDia.get(claveCache);
  if (cacheado) {
    // Refrescar prioridad LRU
    cacheEventosDia.delete(claveCache);
    cacheEventosDia.set(claveCache, cacheado);
    return [...cacheado];
  }

  const inicioMs = inicioDiaUTC.getTime();
  const finMs = finDiaUTC.getTime();

  const eventosDetectados: Array<EventoGalileanoDia & { readonly instanteMs: number; readonly ordenLuna: number }> = [];

  let tPrevMs = inicioMs;
  let estadosPrev = calcularLunasGalileanasEnInstante(new Date(tPrevMs)).lunas;

  while (tPrevMs < finMs) {
    const muestraMs = Math.min(tPrevMs + PASO_MUESTREO_EVENTOS_MS, finMs);
    const estadosActuales = calcularLunasGalileanasEnInstante(new Date(muestraMs)).lunas;

    for (let i = 0; i < ORDEN_LUNAS_GALILEANAS.length; i += 1) {
      const prev = estadosPrev[i];
      const curr = estadosActuales[i];
      if (!prev || !curr || prev.estado === curr.estado) continue;

      const meta = ORDEN_LUNAS_GALILEANAS[i];
      const transiciones: Array<{
        tipo: EventoGalileanoDia['tipo'];
        estadoObjetivo: 'transito_disco' | 'ocultacion_detras';
        entra: boolean;
      }> = [];

      if (prev.estado !== 'transito_disco' && curr.estado === 'transito_disco') {
        transiciones.push({
          tipo: 'inicio_transito',
          estadoObjetivo: 'transito_disco',
          entra: true,
        });
      }
      if (prev.estado === 'transito_disco' && curr.estado !== 'transito_disco') {
        transiciones.push({
          tipo: 'fin_transito',
          estadoObjetivo: 'transito_disco',
          entra: false,
        });
      }
      if (prev.estado !== 'ocultacion_detras' && curr.estado === 'ocultacion_detras') {
        transiciones.push({
          tipo: 'inicio_ocultacion',
          estadoObjetivo: 'ocultacion_detras',
          entra: true,
        });
      }
      if (prev.estado === 'ocultacion_detras' && curr.estado !== 'ocultacion_detras') {
        transiciones.push({
          tipo: 'fin_ocultacion',
          estadoObjetivo: 'ocultacion_detras',
          entra: false,
        });
      }

      for (const transicion of transiciones) {
        const instanteMs = refinarInstanteTransicionMs(
          tPrevMs,
          muestraMs,
          i,
          transicion.estadoObjetivo,
          transicion.entra
        );
        if (instanteMs < inicioMs || instanteMs >= finMs) continue;

        const fechaEvento = new Date(instanteMs);
        const horaLocalTexto = formatearHoraFenomenoIANA(fechaEvento, tzSegura);
        eventosDetectados.push({
          id: `${claveNormalizada}-${meta.slug}-${transicion.tipo}-${Math.floor(instanteMs / 60_000)}`,
          luna: meta.nombre,
          tipo: transicion.tipo,
          instanteIsoUtc: fechaEvento.toISOString(),
          horaLocalTexto,
          descripcion: describirEventoGalileano(meta.nombre, transicion.tipo),
          instanteMs,
          ordenLuna: i,
        });
      }
    }

    tPrevMs = muestraMs;
    estadosPrev = estadosActuales;
  }

  eventosDetectados.sort((a, b) => {
    if (a.instanteMs !== b.instanteMs) return a.instanteMs - b.instanteMs;
    return a.ordenLuna - b.ordenLuna;
  });

  const resultadoFinal: EventoGalileanoDia[] = eventosDetectados.map(
    ({ id, luna, tipo, instanteIsoUtc, horaLocalTexto, descripcion }) => ({
      id,
      luna,
      tipo,
      instanteIsoUtc,
      horaLocalTexto,
      descripcion,
    })
  );

  guardarEnCacheEventos(claveCache, resultadoFinal);
  return [...resultadoFinal];
}

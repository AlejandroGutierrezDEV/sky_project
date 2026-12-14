import { CATALOGO_ESTRELLAS } from '../../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../../data/messier110';
import type {
  EstrellaCatalogo,
  ObjetoMessier,
  PasoStarHopping,
  RutaStarHopping,
} from '../../types/astronomy';

const GRADOS_A_RADIANES = Math.PI / 180;
const RADIANES_A_GRADOS = 180 / Math.PI;

/** Límites astronómicos del algoritmo de búsqueda de ruta de star-hopping. */
export const MAGNITUD_MAXIMA_ESTRELLA_GUIA = 3.2;
export const RADIO_MAXIMO_ESTRELLA_GUIA_DEG = 28;
export const UMBRAL_SALTO_DIRECTO_DEG = 8;
export const MAGNITUD_MAXIMA_ESTRELLA_PUENTE = 4.6;
export const MAXIMO_ESTRELLAS_PUENTE = 2;

const DISTANCIA_MINIMA_SEPARACION_DEG = 0.35;
const REDUCCION_MINIMA_SALTO_DEG = 0.5;
const FACTOR_DESVIO_MAXIMO = 1.35;

const INDICE_MESSIER_POR_ID: ReadonlyMap<string, ObjetoMessier> = new Map(
  CATALOGO_MESSIER.map((obj) => [obj.id.toUpperCase(), obj])
);

const cacheRutasStarHopping = new Map<string, RutaStarHopping | null>();

function redondearGrados(valor: number): number {
  return Math.round(valor * 100) / 100;
}

function obtenerNombreEstrella(estrella: EstrellaCatalogo): string {
  return estrella.nombre ?? estrella.id;
}

/**
 * Calcula la separación angular esférica exacta (en grados) entre dos puntos
 * ecuatoriales J2000 `(raHoras, decDeg)` mediante la fórmula del semiverseno
 * para garantizar precisión numérica incluso en separaciones pequeñas.
 */
export function calcularSeparacionAngularGrados(
  ra1Horas: number,
  dec1Deg: number,
  ra2Horas: number,
  dec2Deg: number
): number {
  if (
    !Number.isFinite(ra1Horas) ||
    !Number.isFinite(dec1Deg) ||
    !Number.isFinite(ra2Horas) ||
    !Number.isFinite(dec2Deg)
  ) {
    return Number.POSITIVE_INFINITY;
  }

  const dec1Rad = dec1Deg * GRADOS_A_RADIANES;
  const dec2Rad = dec2Deg * GRADOS_A_RADIANES;
  const deltaDecRad = dec2Rad - dec1Rad;
  const deltaRaRad = (ra2Horas - ra1Horas) * 15 * GRADOS_A_RADIANES;

  const sinMitadDec = Math.sin(deltaDecRad / 2);
  const sinMitadRa = Math.sin(deltaRaRad / 2);
  const haversine =
    sinMitadDec * sinMitadDec +
    Math.cos(dec1Rad) * Math.cos(dec2Rad) * sinMitadRa * sinMitadRa;

  const acotado = Math.max(0, Math.min(1, haversine));
  return 2 * Math.asin(Math.sqrt(acotado)) * RADIANES_A_GRADOS;
}

interface CandidataGuia {
  estrella: EstrellaCatalogo;
  distanciaDeg: number;
  puntaje: number;
}

function seleccionarEstrellaGuia(objetivo: ObjetoMessier): CandidataGuia | null {
  let mejorPreferida: CandidataGuia | null = null;
  let mejorRespaldo: CandidataGuia | null = null;

  for (const estrella of CATALOGO_ESTRELLAS) {
    if (estrella.magnitud > MAGNITUD_MAXIMA_ESTRELLA_GUIA) continue;

    const distanciaDeg = calcularSeparacionAngularGrados(
      estrella.raHoras,
      estrella.decGrados,
      objetivo.raHoras,
      objetivo.decGrados
    );

    if (!Number.isFinite(distanciaDeg) || distanciaDeg > RADIO_MAXIMO_ESTRELLA_GUIA_DEG) {
      continue;
    }

    // Equilibra proximidad angular, brillo visual y reconocimiento por nombre propio
    const puntaje =
      distanciaDeg +
      (estrella.magnitud + 1.5) * 1.8 -
      (estrella.nombre ? 1.2 : 0);

    if (distanciaDeg >= DISTANCIA_MINIMA_SEPARACION_DEG) {
      if (!mejorPreferida || puntaje < mejorPreferida.puntaje) {
        mejorPreferida = { estrella, distanciaDeg, puntaje };
      }
    } else if (distanciaDeg > 0.01) {
      if (!mejorRespaldo || puntaje < mejorRespaldo.puntaje) {
        mejorRespaldo = { estrella, distanciaDeg, puntaje };
      }
    }
  }

  return mejorPreferida ?? mejorRespaldo;
}

interface CandidataPuente {
  estrella: EstrellaCatalogo;
  distanciaPasoDeg: number;
  distanciaRestanteDeg: number;
  puntaje: number;
}

function seleccionarSiguientePuente(
  origen: EstrellaCatalogo,
  objetivo: ObjetoMessier,
  distanciaActualDeg: number,
  puentesRestantes: number,
  visitadas: ReadonlySet<string>
): CandidataPuente | null {
  let mejor: CandidataPuente | null = null;
  const pasoIdealDeg = distanciaActualDeg / (puentesRestantes + 1);

  for (const candidata of CATALOGO_ESTRELLAS) {
    if (candidata.magnitud > MAGNITUD_MAXIMA_ESTRELLA_PUENTE) continue;
    if (visitadas.has(candidata.id)) continue;

    const distanciaRestanteDeg = calcularSeparacionAngularGrados(
      candidata.raHoras,
      candidata.decGrados,
      objetivo.raHoras,
      objetivo.decGrados
    );

    if (
      !Number.isFinite(distanciaRestanteDeg) ||
      distanciaRestanteDeg < DISTANCIA_MINIMA_SEPARACION_DEG ||
      distanciaRestanteDeg >= distanciaActualDeg - REDUCCION_MINIMA_SALTO_DEG
    ) {
      continue;
    }

    const distanciaPasoDeg = calcularSeparacionAngularGrados(
      origen.raHoras,
      origen.decGrados,
      candidata.raHoras,
      candidata.decGrados
    );

    if (
      !Number.isFinite(distanciaPasoDeg) ||
      distanciaPasoDeg < REDUCCION_MINIMA_SALTO_DEG ||
      distanciaPasoDeg >= distanciaActualDeg
    ) {
      continue;
    }

    const longitudTotal = distanciaPasoDeg + distanciaRestanteDeg;
    if (longitudTotal > distanciaActualDeg * FACTOR_DESVIO_MAXIMO) {
      continue;
    }

    const desvioDeg = longitudTotal - distanciaActualDeg;
    const equilibrio = Math.abs(distanciaPasoDeg - pasoIdealDeg) * 0.35;
    const puntaje =
      desvioDeg * 3.0 +
      equilibrio +
      candidata.magnitud * 0.65 -
      (candidata.nombre ? 0.3 : 0);

    if (!mejor || puntaje < mejor.puntaje) {
      mejor = {
        estrella: candidata,
        distanciaPasoDeg,
        distanciaRestanteDeg,
        puntaje,
      };
    }
  }

  return mejor;
}

/**
 * Calcula la ruta de *star-hopping* (salto de estrellas) hacia un objeto Messier
 * reutilizando exclusivamente los catálogos SSOT (`messier110.ts` y `estrellasMag4.ts`).
 *
 * - Selecciona una estrella guía brillante (`mag <= 3.2`) dentro de un radio `<= 28°`.
 * - Si la separación directa supera `8°`, encadena hasta 2 estrellas puente (`mag <= 4.6`)
 *   que reduzcan estrictamente la distancia angular al objetivo en cada salto.
 */
export function calcularRutaStarHopping(objetivoMessierId: string): RutaStarHopping | null {
  if (typeof objetivoMessierId !== 'string') return null;
  const clave = objetivoMessierId.trim().toUpperCase();
  if (clave.length === 0) return null;

  if (cacheRutasStarHopping.has(clave)) {
    return cacheRutasStarHopping.get(clave) ?? null;
  }

  const objetivo = INDICE_MESSIER_POR_ID.get(clave);
  if (!objetivo) {
    cacheRutasStarHopping.set(clave, null);
    return null;
  }

  const guia = seleccionarEstrellaGuia(objetivo);
  if (!guia) {
    cacheRutasStarHopping.set(clave, null);
    return null;
  }

  const pasos: PasoStarHopping[] = [];
  const visitadas = new Set<string>([guia.estrella.id]);

  let actual = guia.estrella;
  let distanciaActualDeg = guia.distanciaDeg;
  let puentesUsados = 0;

  while (
    puentesUsados < MAXIMO_ESTRELLAS_PUENTE &&
    distanciaActualDeg > UMBRAL_SALTO_DIRECTO_DEG
  ) {
    const puente = seleccionarSiguientePuente(
      actual,
      objetivo,
      distanciaActualDeg,
      MAXIMO_ESTRELLAS_PUENTE - puentesUsados,
      visitadas
    );

    if (!puente) break;

    pasos.push({
      idOrigen: actual.id,
      nombreOrigen: obtenerNombreEstrella(actual),
      raOrigenHoras: actual.raHoras,
      decOrigenDeg: actual.decGrados,
      magnitudOrigen: actual.magnitud,
      idDestino: puente.estrella.id,
      nombreDestino: obtenerNombreEstrella(puente.estrella),
      raDestinoHoras: puente.estrella.raHoras,
      decDestinoDeg: puente.estrella.decGrados,
      separacionAngularDeg: redondearGrados(puente.distanciaPasoDeg),
    });

    visitadas.add(puente.estrella.id);
    actual = puente.estrella;
    distanciaActualDeg = puente.distanciaRestanteDeg;
    puentesUsados += 1;
  }

  const objetivoNombre = objetivo.nombreComun
    ? `${objetivo.id} · ${objetivo.nombreComun}`
    : `${objetivo.id} · ${objetivo.nombreNGC}`;

  pasos.push({
    idOrigen: actual.id,
    nombreOrigen: obtenerNombreEstrella(actual),
    raOrigenHoras: actual.raHoras,
    decOrigenDeg: actual.decGrados,
    magnitudOrigen: actual.magnitud,
    idDestino: objetivo.id,
    nombreDestino: objetivo.id,
    raDestinoHoras: objetivo.raHoras,
    decDestinoDeg: objetivo.decGrados,
    separacionAngularDeg: redondearGrados(distanciaActualDeg),
  });

  const separacionTotalDeg = redondearGrados(
    pasos.reduce((acum, paso) => acum + paso.separacionAngularDeg, 0)
  );

  const resultado: RutaStarHopping = {
    objetivoId: objetivo.id,
    objetivoNombre,
    estrellaGuiaNombre: obtenerNombreEstrella(guia.estrella),
    pasos,
    separacionTotalDeg,
  };

  cacheRutasStarHopping.set(clave, resultado);
  return resultado;
}

/**
 * Formatea una ruta de *star-hopping* como cadena legible para la tarjeta flotante
 * (ej. `Alpheratz → Mirach → M31 · 14.2°`).
 */
export function formatearCadenaStarHopping(ruta: RutaStarHopping): string {
  if (ruta.pasos.length === 0) return ruta.objetivoId;
  const nodos: string[] = [ruta.pasos[0].nombreOrigen];
  for (const paso of ruta.pasos) {
    nodos.push(paso.nombreDestino);
  }
  return `${nodos.join(' → ')} · ${ruta.separacionTotalDeg.toFixed(1)}°`;
}

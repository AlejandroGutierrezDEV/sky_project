import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../../data/messier110';
import type {
  CategoriaObjetoMessierMaraton,
  ObjetivoMaratonMessier,
  ProgresoConstelacionMessier,
  RegistroObservacion,
  ResumenMaratonMessier,
  TipoObjetoMessier,
} from '../../types/astronomy';
import { clamp, equatorialToHorizontal } from '../skyProjection';
import { calcularVentanaNocturna } from './culminacion';

/** Altitud mínima sobre el horizonte (en grados) para recomendar un objeto en el Maratón. */
export const ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG = 15;

/** Umbral mínimo práctico sobre el horizonte para considerar visibilidad útil. */
export const ALTITUD_MINIMA_HORIZONTE_MARATON_DEG = 10;

const PATRON_ID_MESSIER = /^(?:MESSIER[\s_-]*|M[\s_-]*)0*([1-9]\d{0,2})$/i;

const ETIQUETA_TIPO_MESSIER: Readonly<Record<TipoObjetoMessier, string>> = {
  Galaxia: 'Galaxia',
  Nebulosa: 'Nebulosa',
  CumuloGlobular: 'Cúmulo globular',
  CumuloAbierto: 'Cúmulo abierto',
  RemanenteSupernova: 'Remanente de supernova',
  Asterismo: 'Asterismo',
};

export interface ParametrosMaratonMessier {
  registros: ReadonlyArray<Pick<RegistroObservacion, 'astroId' | 'categoriaAstro'>>;
  latitud: number;
  longitud: number;
  fechaReferencia: Date;
}

/**
 * Normaliza cualquier referencia textual a un objeto Messier (`m31`, `M 31`, `M031`, `messier-31`)
 * al identificador canónico del catálogo SSOT (`M1`..`M110`).
 * Devuelve `null` si no corresponde a un objeto Messier válido.
 */
export function normalizarIdMessier(id: string): string | null {
  if (typeof id !== 'string') return null;
  const limpio = id.trim();
  if (limpio.length === 0 || limpio.length > 32) return null;

  const coincidencia = PATRON_ID_MESSIER.exec(limpio);
  if (!coincidencia) return null;

  const numero = Number.parseInt(coincidencia[1], 10);
  if (!Number.isInteger(numero) || numero < 1 || numero > 110) {
    return null;
  }

  return `M${numero}`;
}

/**
 * Extrae el conjunto único de identificadores canónicos Messier (`M1`..`M110`)
 * observados a partir de los registros del Cuaderno de Campo.
 */
export function extraerIdsMessierObservados(
  registros: ReadonlyArray<Pick<RegistroObservacion, 'astroId' | 'categoriaAstro'>>
): ReadonlySet<string> {
  const observados = new Set<string>();
  for (const registro of registros) {
    const idNormalizado = normalizarIdMessier(registro.astroId);
    if (idNormalizado !== null) {
      observados.add(idNormalizado);
    }
  }
  return observados;
}

/**
 * Clasifica el tipo del catálogo SSOT en la categoría simplificada del Maratón.
 */
export function clasificarTipoObjetoMessier(
  tipo: TipoObjetoMessier
): CategoriaObjetoMessierMaraton {
  switch (tipo) {
    case 'Galaxia':
      return 'galaxia';
    case 'Nebulosa':
      return 'nebulosa';
    case 'CumuloAbierto':
      return 'cumulo_abierto';
    case 'CumuloGlobular':
      return 'cumulo_globular';
    case 'RemanenteSupernova':
    case 'Asterismo':
      return 'otro';
  }
}

/**
 * Devuelve la etiqueta legible en español del tipo de objeto Messier.
 */
export function formatearEtiquetaTipoMessier(tipo: string): string {
  if (tipo in ETIQUETA_TIPO_MESSIER) {
    return ETIQUETA_TIPO_MESSIER[tipo as TipoObjetoMessier];
  }
  return tipo;
}

/**
 * Calcula una fecha de referencia nocturna estable para el día civil (`claveDiaCivil`)
 * a partir de la ventana nocturna astronómica local, evitando recálculos por segundo en Time-Lapse.
 */
export function calcularFechaReferenciaNocturnaMaraton(
  latitud: number,
  longitud: number,
  fechaDiaCivil: Date
): Date {
  const fechaSegura =
    fechaDiaCivil instanceof Date && !Number.isNaN(fechaDiaCivil.getTime())
      ? fechaDiaCivil
      : new Date();
  const ventana = calcularVentanaNocturna(latitud, longitud, fechaSegura);
  return ventana.inicio;
}

function extraerNumeroMessier(id: string): number {
  const numero = Number.parseInt(id.slice(1), 10);
  return Number.isFinite(numero) ? numero : 999;
}

/**
 * Puntúa un objeto Messier pendiente visible sobre el horizonte:
 * - Prioriza objetos en el sector Oeste/Suroeste (cercanos al ocaso en un maratón) y Sur.
 * - Premia mayor brillo (magnitud aparente menor) y altura cómoda sobre el horizonte.
 */
function calcularPuntuacionMaratonVisible(
  magnitud: number,
  altitudDeg: number,
  azimutDeg: number
): number {
  const magAcotada = clamp(magnitud, 1, 11.5);
  const pesoBrillo = (11.5 - magAcotada) * 4.5;
  const pesoAltura = Math.min(Math.max(altitudDeg, 0), 65) * 0.45;

  let pesoSector = 0;
  if (azimutDeg >= 200 && azimutDeg <= 310) {
    // Sector Oeste / Suroeste: prioridad alta antes de que se oculten
    pesoSector = 18;
  } else if (azimutDeg >= 135 && azimutDeg < 200) {
    // Sector Sur / Sureste: próximos a culminación meridiana
    pesoSector = 10;
  }

  return pesoBrillo + pesoAltura + pesoSector;
}

/**
 * Calcula el resumen completo del Desafío Maratón Messier (`/110`) como función pura:
 * - Cruza el catálogo SSOT (`CATALOGO_MESSIER`) con los registros del Cuaderno de Campo.
 * - Proyecta coordenadas horizontales reales mediante `equatorialToHorizontal`.
 * - Agrupa progreso por constelación IAU y determina el siguiente objetivo recomendado.
 */
export function calcularResumenMaratonMessier({
  registros,
  latitud,
  longitud,
  fechaReferencia,
}: ParametrosMaratonMessier): ResumenMaratonMessier {
  const idsObservados = extraerIdsMessierObservados(registros);
  const observador = {
    latitude: latitud,
    longitude: longitud,
    date:
      fechaReferencia instanceof Date && !Number.isNaN(fechaReferencia.getTime())
        ? fechaReferencia
        : new Date(),
  };

  interface ObjetivoIntermedio {
    id: string;
    numero: number;
    nombre: string;
    codigoConstelacion: string;
    nombreConstelacion: string;
    tipo: string;
    categoriaTipo: CategoriaObjetoMessierMaraton;
    magnitud: number;
    observado: boolean;
    altitudDeg: number;
    azimutDeg: number;
    puntuacionVisible: number;
  }

  const mapaConstelaciones = new Map<
    string,
    { codigoIAU: string; nombreConstelacion: string; total: number; observados: number }
  >();

  const intermedios: ObjetivoIntermedio[] = [];
  let totalObservados = 0;

  for (const obj of CATALOGO_MESSIER) {
    const observado = idsObservados.has(obj.id);
    if (observado) {
      totalObservados += 1;
    }

    const horizontales = equatorialToHorizontal(obj.raHoras, obj.decGrados, observador);
    const altitudDeg = Number(horizontales.altitudeDeg.toFixed(1));
    const azimutDeg = Number(horizontales.azimuthDeg.toFixed(1));
    const nombreConstelacion = obtenerNombreConstelacionIAU(obj.constelacionIAU);
    const nombre = obj.nombreComun
      ? `${obj.id} · ${obj.nombreComun}`
      : `${obj.id} · ${obj.nombreNGC}`;

    const acumulado = mapaConstelaciones.get(obj.constelacionIAU);
    if (acumulado) {
      acumulado.total += 1;
      if (observado) acumulado.observados += 1;
    } else {
      mapaConstelaciones.set(obj.constelacionIAU, {
        codigoIAU: obj.constelacionIAU,
        nombreConstelacion,
        total: 1,
        observados: observado ? 1 : 0,
      });
    }

    intermedios.push({
      id: obj.id,
      numero: extraerNumeroMessier(obj.id),
      nombre,
      codigoConstelacion: obj.constelacionIAU,
      nombreConstelacion,
      tipo: obj.tipo,
      categoriaTipo: clasificarTipoObjetoMessier(obj.tipo),
      magnitud: obj.magnitud,
      observado,
      altitudDeg,
      azimutDeg,
      puntuacionVisible: calcularPuntuacionMaratonVisible(
        obj.magnitud,
        altitudDeg,
        azimutDeg
      ),
    });
  }

  const obtenerGrupoOrden = (item: ObjetivoIntermedio): number => {
    if (item.observado) return 3;
    if (item.altitudDeg >= ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG) return 0;
    if (item.altitudDeg > ALTITUD_MINIMA_HORIZONTE_MARATON_DEG) return 1;
    return 2;
  };

  intermedios.sort((a, b) => {
    const grupoA = obtenerGrupoOrden(a);
    const grupoB = obtenerGrupoOrden(b);
    if (grupoA !== grupoB) return grupoA - grupoB;

    if (grupoA === 0 || grupoA === 1) {
      if (b.puntuacionVisible !== a.puntuacionVisible) {
        return b.puntuacionVisible - a.puntuacionVisible;
      }
      if (a.magnitud !== b.magnitud) return a.magnitud - b.magnitud;
      if (b.altitudDeg !== a.altitudDeg) return b.altitudDeg - a.altitudDeg;
      return a.numero - b.numero;
    }

    if (grupoA === 2) {
      // Pendientes bajo altura práctica: ordenar por magnitud (más brillantes) y altitud (más cercanos a salir)
      if (a.magnitud !== b.magnitud) return a.magnitud - b.magnitud;
      if (b.altitudDeg !== a.altitudDeg) return b.altitudDeg - a.altitudDeg;
      return a.numero - b.numero;
    }

    // Observados: orden del catálogo Messier
    return a.numero - b.numero;
  });

  const objetivos: ObjetivoMaratonMessier[] = intermedios.map((item, indice) => ({
    id: item.id,
    nombre: item.nombre,
    codigoConstelacion: item.codigoConstelacion,
    nombreConstelacion: item.nombreConstelacion,
    tipo: item.tipo,
    categoriaTipo: item.categoriaTipo,
    magnitud: item.magnitud,
    observado: item.observado,
    altitudDeg: item.altitudDeg,
    azimutDeg: item.azimutDeg,
    prioridadMaraton: indice + 1,
  }));

  const siguienteRecomendado =
    objetivos.find(
      (objetivo) =>
        !objetivo.observado &&
        objetivo.altitudDeg >= ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG
    ) ?? null;

  const progresoPorConstelacion: ProgresoConstelacionMessier[] = Array.from(
    mapaConstelaciones.values()
  )
    .map((item) => ({
      codigoIAU: item.codigoIAU,
      nombreConstelacion: item.nombreConstelacion,
      total: item.total,
      observados: item.observados,
      porcentaje:
        item.total > 0 ? Math.round((item.observados / item.total) * 100) : 0,
    }))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.porcentaje !== a.porcentaje) return b.porcentaje - a.porcentaje;
      return a.nombreConstelacion.localeCompare(b.nombreConstelacion, 'es');
    });

  const totalCatalogo = CATALOGO_MESSIER.length;
  const pendientes = Math.max(0, totalCatalogo - totalObservados);
  const porcentajeGlobal =
    totalCatalogo > 0
      ? Number(((totalObservados / totalCatalogo) * 100).toFixed(1))
      : 0;

  return {
    totalCatalogo,
    observados: totalObservados,
    pendientes,
    porcentajeGlobal,
    siguienteRecomendado,
    progresoPorConstelacion,
    objetivos,
  };
}

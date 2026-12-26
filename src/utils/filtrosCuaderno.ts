import type { RegistroObservacion } from '../types/astronomy';
import {
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
} from './lunarCalculations';

export type CategoriaFiltroCuaderno = 'todas' | RegistroObservacion['categoriaAstro'];

export interface CriteriosFiltroCuaderno {
  texto: string;
  categoria: CategoriaFiltroCuaderno;
  seeingMinimo: number | null; // null = cualquiera; 1..5
  fechaDesde: string; // '' o YYYY-MM-DD
  fechaHasta: string; // '' o YYYY-MM-DD
}

export interface ResultadoFiltroCuaderno<TRegistro> {
  registros: TRegistro[];
  totalOriginal: number;
  filtrosActivos: number;
}

export const FILTROS_CUADERNO_INICIALES: Readonly<CriteriosFiltroCuaderno> = {
  texto: '',
  categoria: 'todas',
  seeingMinimo: null,
  fechaDesde: '',
  fechaHasta: '',
};

const PATRON_FECHA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normaliza un texto para búsqueda insensible a mayúsculas y tildes/diacríticos.
 * No trunca el texto para permitir coincidencias en notas extensas del cuaderno.
 */
export function normalizarTextoBusqueda(texto: string): string {
  if (typeof texto !== 'string') return '';
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function esFechaCivilValida(fecha: string): boolean {
  return PATRON_FECHA_CIVIL.test(fecha.trim());
}

/**
 * Indica si ambos extremos del rango de fechas están informados con formato
 * válido `YYYY-MM-DD` y `fechaDesde` es estrictamente posterior a `fechaHasta`.
 */
export function esRangoFechasInvertido(criterios: CriteriosFiltroCuaderno): boolean {
  const desde = criterios.fechaDesde.trim();
  const hasta = criterios.fechaHasta.trim();
  if (!esFechaCivilValida(desde) || !esFechaCivilValida(hasta)) {
    return false;
  }
  return desde > hasta;
}

/**
 * Cuenta cuántos criterios de filtro distintos del valor por defecto están activos.
 */
export function contarFiltrosActivos(criterios: CriteriosFiltroCuaderno): number {
  let activos = 0;
  if (criterios.texto.trim().length > 0) activos += 1;
  if (criterios.categoria !== 'todas') activos += 1;
  if (
    typeof criterios.seeingMinimo === 'number' &&
    Number.isFinite(criterios.seeingMinimo) &&
    criterios.seeingMinimo >= 1 &&
    criterios.seeingMinimo <= 5
  ) {
    activos += 1;
  }
  if (criterios.fechaDesde.trim().length > 0) activos += 1;
  if (criterios.fechaHasta.trim().length > 0) activos += 1;
  return activos;
}

/**
 * Obtiene la fecha civil `YYYY-MM-DD` de un registro evaluada en la zona horaria IANA
 * explícita proporcionada (o la propia del registro como respaldo), evitando depender
 * del reloj local del navegador.
 */
export function obtenerClaveDiaRegistroEnZona(
  registro: Partial<
    Pick<RegistroObservacion, 'fechaIso' | 'claveDiaCivil' | 'timezone' | 'latitud' | 'longitud'>
  >,
  zonaHorariaIana?: string
): string | null {
  const tzObjetivo =
    typeof zonaHorariaIana === 'string' && zonaHorariaIana.trim().length > 0
      ? normalizarZonaHoraria(zonaHorariaIana, registro.latitud, registro.longitud)
      : typeof registro.timezone === 'string' && registro.timezone.trim().length > 0
        ? normalizarZonaHoraria(registro.timezone, registro.latitud, registro.longitud)
        : null;

  if (typeof registro.fechaIso === 'string' && registro.fechaIso.trim().length > 0) {
    const fecha = new Date(registro.fechaIso);
    if (!Number.isNaN(fecha.getTime()) && tzObjetivo) {
      return obtenerClaveDiaCivil(fecha, tzObjetivo);
    }
  }

  if (
    typeof registro.claveDiaCivil === 'string' &&
    esFechaCivilValida(registro.claveDiaCivil)
  ) {
    return registro.claveDiaCivil.trim();
  }

  return null;
}

/**
 * Filtra los registros del Cuaderno de Campo de forma pura y defensiva ante campos
 * opcionales o registros antiguos/migrados de `localStorage`.
 */
export function filtrarRegistrosCuaderno<TRegistro extends Partial<RegistroObservacion>>(
  registros: readonly TRegistro[],
  criterios: CriteriosFiltroCuaderno,
  zonaHorariaIana?: string
): ResultadoFiltroCuaderno<TRegistro> {
  const totalOriginal = registros.length;
  const filtrosActivos = contarFiltrosActivos(criterios);

  if (totalOriginal === 0 || filtrosActivos === 0) {
    return {
      registros: [...registros],
      totalOriginal,
      filtrosActivos,
    };
  }

  if (esRangoFechasInvertido(criterios)) {
    return {
      registros: [],
      totalOriginal,
      filtrosActivos,
    };
  }

  const consulta = normalizarTextoBusqueda(criterios.texto);
  const seeingMinimoValido =
    typeof criterios.seeingMinimo === 'number' &&
    Number.isFinite(criterios.seeingMinimo) &&
    criterios.seeingMinimo >= 1 &&
    criterios.seeingMinimo <= 5
      ? criterios.seeingMinimo
      : null;

  const fechaDesde = esFechaCivilValida(criterios.fechaDesde)
    ? criterios.fechaDesde.trim()
    : '';
  const fechaHasta = esFechaCivilValida(criterios.fechaHasta)
    ? criterios.fechaHasta.trim()
    : '';
  const filtraPorFecha = fechaDesde.length > 0 || fechaHasta.length > 0;

  const filtrados = registros.filter((registro) => {
    if (
      criterios.categoria !== 'todas' &&
      registro.categoriaAstro !== criterios.categoria
    ) {
      return false;
    }

    if (seeingMinimoValido !== null) {
      const seeingRegistro =
        typeof registro.seeing === 'number' && Number.isFinite(registro.seeing)
          ? registro.seeing
          : 0;
      if (seeingRegistro < seeingMinimoValido) {
        return false;
      }
    }

    if (filtraPorFecha) {
      const claveDia = obtenerClaveDiaRegistroEnZona(registro, zonaHorariaIana);
      if (!claveDia) return false;
      if (fechaDesde.length > 0 && claveDia < fechaDesde) return false;
      if (fechaHasta.length > 0 && claveDia > fechaHasta) return false;
    }

    if (consulta.length > 0) {
      const textoCombinado = normalizarTextoBusqueda(
        [
          typeof registro.nombreAstro === 'string' ? registro.nombreAstro : '',
          typeof registro.astroId === 'string' ? registro.astroId : '',
          typeof registro.notas === 'string' ? registro.notas : '',
          typeof registro.observatorioNombre === 'string'
            ? registro.observatorioNombre
            : '',
          typeof registro.equipoUsado === 'string' ? registro.equipoUsado : '',
        ].join(' ')
      );
      if (!textoCombinado.includes(consulta)) {
        return false;
      }
    }

    return true;
  });

  return {
    registros: filtrados,
    totalOriginal,
    filtrosActivos,
  };
}

import type {
  RegistroObservacion,
  ResultadoImportacionCsv,
  ValoracionSeeing,
} from '../types/astronomy';
import { normalizarEscalaBortle } from './astronomia/calidadCielo';
import { normalizarTextoBusqueda } from './filtrosCuaderno';
import {
  crearFechaUTCDesdeCivil,
  esZonaHorariaIANAValida,
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
} from './lunarCalculations';

export type { ResultadoImportacionCsv };

const BOM_UTF8 = '\uFEFF';
export const MAX_BYTES_CSV_IMPORTACION = 2 * 1024 * 1024; // 2 MB
const MAX_ERRORES_DETALLE = 5;
const LIMITE_REGISTROS_POR_DEFECTO = 250;
const MAX_LONGITUD_ID = 120;
const MAX_LONGITUD_NOMBRE = 160;
const MAX_LONGITUD_EQUIPO = 120;
const MAX_LONGITUD_NOTAS = 600;

const PATRON_FORMULA_NEUTRALIZADA = /^'[=+\-@]/;
const PATRON_CLAVE_DIA_CIVIL = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_FECHA_HORA_ES = /(\d{2})\/(\d{2})\/(\d{4})[,\s]+(\d{1,2}):(\d{2})/;
const PATRON_FECHA_HORA_ISO_LOCAL = /(\d{4})-(\d{2})-(\d{2})[T\s]+(\d{1,2}):(\d{2})/;
const PATRON_TZ_ENTRE_PARENTESIS = /\(([^()]+)\)\s*$/;

type CampoCabeceraCsv =
  | 'id'
  | 'claveDiaCivil'
  | 'fechaHoraIana'
  | 'fechaIso'
  | 'timezone'
  | 'astroId'
  | 'nombreAstro'
  | 'categoriaAstro'
  | 'observatorioNombre'
  | 'latitud'
  | 'longitud'
  | 'bortle'
  | 'seeing'
  | 'equipoUsado'
  | 'notas';

const ALIAS_CABECERA_CSV: Readonly<Record<string, CampoCabeceraCsv>> = {
  id: 'id',
  'id registro': 'id',
  'fecha civil': 'claveDiaCivil',
  'clave dia civil': 'claveDiaCivil',
  fecha: 'claveDiaCivil',
  'fecha y hora (iana)': 'fechaHoraIana',
  'fecha y hora': 'fechaHoraIana',
  'fecha hora': 'fechaHoraIana',
  'fecha iso': 'fechaIso',
  fechaiso: 'fechaIso',
  'zona horaria': 'timezone',
  timezone: 'timezone',
  iana: 'timezone',
  'id astro': 'astroId',
  astroid: 'astroId',
  astro: 'nombreAstro',
  'nombre astro': 'nombreAstro',
  objeto: 'nombreAstro',
  categoria: 'categoriaAstro',
  'categoria astro': 'categoriaAstro',
  observatorio: 'observatorioNombre',
  ubicacion: 'observatorioNombre',
  latitud: 'latitud',
  lat: 'latitud',
  longitud: 'longitud',
  lon: 'longitud',
  lng: 'longitud',
  bortle: 'bortle',
  'escala bortle': 'bortle',
  seeing: 'seeing',
  'valoracion seeing': 'seeing',
  equipo: 'equipoUsado',
  'equipo usado': 'equipoUsado',
  notas: 'notas',
  'notas de campo': 'notas',
};

const MAPA_CATEGORIA_CSV: Readonly<
  Record<string, RegistroObservacion['categoriaAstro']>
> = {
  planeta: 'planeta',
  planetas: 'planeta',
  estrella: 'estrella',
  estrellas: 'estrella',
  messier: 'messier',
  constelacion: 'constelacion',
  constelaciones: 'constelacion',
  luna: 'luna',
};

export interface OpcionesImportacionCsv {
  limiteMaximo?: number;
  zonaHorariaPorDefecto?: string;
  observatorioPorDefecto?: {
    nombre?: string;
    latitud?: number;
    longitud?: number;
    bortle?: number;
  };
  generarId?: () => string;
}

function calcularTamanoBytesUtf8(texto: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(texto).length;
  }
  return texto.length * 2;
}

function eliminarBomUtf8(texto: string): string {
  return texto.startsWith(BOM_UTF8) ? texto.slice(1) : texto;
}

/**
 * Revierte la neutralización de fórmulas (`'=`, `'+`, `'-`, `'@`) aplicada al
 * inicio exacto de celdas de texto durante `exportarCuadernoCsv`.
 */
export function desneutralizarFormulaCsv(valor: string): string {
  if (typeof valor !== 'string' || valor.length < 2) return valor;
  if (PATRON_FORMULA_NEUTRALIZADA.test(valor)) {
    return valor.slice(1);
  }
  return valor;
}

/**
 * Detecta de forma segura el separador CSV (`,` o `;`) analizando la primera
 * línea lógica fuera de campos entrecomillados.
 */
export function detectarSeparadorCsv(contenido: string): ',' | ';' {
  const limpio = eliminarBomUtf8(contenido);
  let enComillas = false;
  let comas = 0;
  let puntosYComa = 0;

  for (let i = 0; i < limpio.length; i += 1) {
    const ch = limpio[i];

    if (enComillas) {
      if (ch === '"') {
        if (limpio[i + 1] === '"') {
          i += 1;
        } else {
          enComillas = false;
        }
      }
      continue;
    }

    if (ch === '"') {
      enComillas = true;
    } else if (ch === ',') {
      comas += 1;
    } else if (ch === ';') {
      puntosYComa += 1;
    } else if (ch === '\n' || ch === '\r') {
      if (comas > 0 || puntosYComa > 0) {
        break;
      }
    }
  }

  return puntosYComa > comas ? ';' : ',';
}

/**
 * Parsea texto CSV conforme a RFC 4180 de forma nativa:
 * - Elimina BOM UTF-8 inicial si existe.
 * - Detecta automáticamente separador `,` o `;` desde la cabecera.
 * - Preserva comas, puntos y coma y saltos de línea internos dentro de celdas entrecomilladas.
 * - Desescapa comillas dobles (`""` → `"`).
 * - Omite filas completamente vacías (p. ej. salto final `CRLF`).
 */
export function parsearLineasCsvRfc4180(contenido: string): string[][] {
  if (typeof contenido !== 'string' || contenido.length === 0) {
    return [];
  }

  const texto = eliminarBomUtf8(contenido);
  if (texto.trim().length === 0) {
    return [];
  }

  const separador = detectarSeparadorCsv(texto);
  const filas: string[][] = [];
  let filaActual: string[] = [];
  let celdaActual = '';
  let enComillas = false;

  const confirmarFila = () => {
    filaActual.push(celdaActual);
    const tieneContenido = filaActual.some((celda) => celda.trim().length > 0);
    if (tieneContenido) {
      filas.push(filaActual);
    }
    filaActual = [];
    celdaActual = '';
  };

  for (let i = 0; i < texto.length; i += 1) {
    const ch = texto[i];

    if (enComillas) {
      if (ch === '"') {
        if (texto[i + 1] === '"') {
          celdaActual += '"';
          i += 1;
        } else {
          enComillas = false;
        }
      } else {
        celdaActual += ch;
      }
      continue;
    }

    if (ch === '"' && celdaActual.length === 0) {
      enComillas = true;
      continue;
    }

    if (ch === separador) {
      filaActual.push(celdaActual);
      celdaActual = '';
      continue;
    }

    if (ch === '\r') {
      if (texto[i + 1] === '\n') {
        i += 1;
      }
      confirmarFila();
      continue;
    }

    if (ch === '\n') {
      confirmarFila();
      continue;
    }

    celdaActual += ch;
  }

  if (celdaActual.length > 0 || filaActual.length > 0) {
    confirmarFila();
  }

  return filas;
}

function esFechaCalendarioValida(anio: number, mes: number, dia: number): boolean {
  if (!Number.isInteger(anio) || !Number.isInteger(mes) || !Number.isInteger(dia)) {
    return false;
  }
  if (anio < 1900 || anio > 2200 || mes < 1 || mes > 12 || dia < 1 || dia > 31) {
    return false;
  }
  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fechaUtc.getUTCFullYear() === anio &&
    fechaUtc.getUTCMonth() === mes - 1 &&
    fechaUtc.getUTCDate() === dia
  );
}

function parsearNumeroSeguro(valor: string): number | null {
  const limpio = valor.trim().replace(',', '.');
  if (limpio.length === 0) return null;
  const num = Number(limpio);
  return Number.isFinite(num) ? num : null;
}

function parsearSeeingCsv(valor: string): ValoracionSeeing | null {
  const limpio = valor.trim();
  if (limpio.length === 0) return null;
  const coincidencia = /^([1-5])(?:\s*\/\s*5)?$/.exec(limpio);
  if (!coincidencia) return null;
  return Number(coincidencia[1]) as ValoracionSeeing;
}

function generarIdFallback(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    try {
      return globalThis.crypto.randomUUID();
    } catch {
      // Continúa con respaldo local
    }
  }
  const marca = Date.now().toString(36);
  const aleatorio = Math.random().toString(36).slice(2, 10);
  return `obs-csv-${marca}-${aleatorio}`;
}

function normalizarMinutoUtc(fechaIso: string): string {
  const fecha = new Date(fechaIso);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toISOString().slice(0, 16);
}

function construirClaveCompuestaConHora(
  registro: Pick<RegistroObservacion, 'astroId' | 'nombreAstro' | 'claveDiaCivil' | 'fechaIso' | 'notas'>
): string {
  const astro = normalizarTextoBusqueda(registro.astroId || registro.nombreAstro);
  const minutoUtc = normalizarMinutoUtc(registro.fechaIso);
  const notas = normalizarTextoBusqueda(registro.notas);
  return `${astro}|${registro.claveDiaCivil}|${minutoUtc}|${notas}`;
}

function construirClaveCompuestaPorDia(
  registro: Pick<RegistroObservacion, 'astroId' | 'nombreAstro' | 'claveDiaCivil' | 'notas'>
): string {
  const astro = normalizarTextoBusqueda(registro.astroId || registro.nombreAstro);
  const notas = normalizarTextoBusqueda(registro.notas);
  return `${astro}|${registro.claveDiaCivil}|${notas}`;
}

function resolverFechaRegistroCsv(params: {
  claveDiaRaw: string;
  fechaHoraRaw: string;
  fechaIsoRaw: string;
  timezone: string;
}): { fechaIso: string; claveDiaCivil: string; tieneHoraExplicita: boolean } | null {
  const { claveDiaRaw, fechaHoraRaw, fechaIsoRaw, timezone } = params;

  const coincidenciaDia = PATRON_CLAVE_DIA_CIVIL.exec(claveDiaRaw.trim());
  let claveDiaValida: string | null = null;
  if (coincidenciaDia) {
    const anio = Number(coincidenciaDia[1]);
    const mes = Number(coincidenciaDia[2]);
    const dia = Number(coincidenciaDia[3]);
    if (esFechaCalendarioValida(anio, mes, dia)) {
      claveDiaValida = `${coincidenciaDia[1]}-${coincidenciaDia[2]}-${coincidenciaDia[3]}`;
    } else {
      return null;
    }
  } else if (claveDiaRaw.trim().length > 0) {
    return null;
  }

  // 1. Prioridad a fechaIso explícita si la columna viene informada
  if (fechaIsoRaw.trim().length > 0) {
    const fecha = new Date(fechaIsoRaw.trim());
    if (!Number.isNaN(fecha.getTime())) {
      return {
        fechaIso: fecha.toISOString(),
        claveDiaCivil: claveDiaValida ?? obtenerClaveDiaCivil(fecha, timezone),
        tieneHoraExplicita: true,
      };
    }
    return null;
  }

  // 2. Formato generado por exportarCuadernoCsv: "DD/MM/YYYY, HH:MM (IANA)" o "YYYY-MM-DD HH:MM (IANA)"
  const fechaHoraLimpia = fechaHoraRaw.trim();
  if (fechaHoraLimpia.length > 0 && !fechaHoraLimpia.startsWith('—')) {
    const matchEs = PATRON_FECHA_HORA_ES.exec(fechaHoraLimpia);
    if (matchEs) {
      const dia = Number(matchEs[1]);
      const mes = Number(matchEs[2]);
      const anio = Number(matchEs[3]);
      const hora = Number(matchEs[4]);
      const minuto = Number(matchEs[5]);
      if (
        esFechaCalendarioValida(anio, mes, dia) &&
        hora >= 0 &&
        hora <= 23 &&
        minuto >= 0 &&
        minuto <= 59
      ) {
        const fecha = crearFechaUTCDesdeCivil(anio, mes, dia, hora, minuto, timezone);
        return {
          fechaIso: fecha.toISOString(),
          claveDiaCivil: claveDiaValida ?? obtenerClaveDiaCivil(fecha, timezone),
          tieneHoraExplicita: true,
        };
      }
      return null;
    }

    const matchIsoLocal = PATRON_FECHA_HORA_ISO_LOCAL.exec(fechaHoraLimpia);
    if (matchIsoLocal) {
      const anio = Number(matchIsoLocal[1]);
      const mes = Number(matchIsoLocal[2]);
      const dia = Number(matchIsoLocal[3]);
      const hora = Number(matchIsoLocal[4]);
      const minuto = Number(matchIsoLocal[5]);
      if (
        esFechaCalendarioValida(anio, mes, dia) &&
        hora >= 0 &&
        hora <= 23 &&
        minuto >= 0 &&
        minuto <= 59
      ) {
        const fecha = crearFechaUTCDesdeCivil(anio, mes, dia, hora, minuto, timezone);
        return {
          fechaIso: fecha.toISOString(),
          claveDiaCivil: claveDiaValida ?? obtenerClaveDiaCivil(fecha, timezone),
          tieneHoraExplicita: true,
        };
      }
      return null;
    }

    // Respaldo ISO estándar en la columna de fecha y hora
    const sinParentesis = fechaHoraLimpia.replace(PATRON_TZ_ENTRE_PARENTESIS, '').trim();
    const fechaDirecta = new Date(sinParentesis);
    if (!Number.isNaN(fechaDirecta.getTime())) {
      return {
        fechaIso: fechaDirecta.toISOString(),
        claveDiaCivil: claveDiaValida ?? obtenerClaveDiaCivil(fechaDirecta, timezone),
        tieneHoraExplicita: true,
      };
    }

    if (!claveDiaValida) {
      return null;
    }
  }

  // 3. Solo claveDiaCivil (YYYY-MM-DD): anclamos a 22:00 locales en zona IANA
  if (claveDiaValida) {
    const partes = PATRON_CLAVE_DIA_CIVIL.exec(claveDiaValida);
    if (partes) {
      const fecha = crearFechaUTCDesdeCivil(
        Number(partes[1]),
        Number(partes[2]),
        Number(partes[3]),
        22,
        0,
        timezone
      );
      return {
        fechaIso: fecha.toISOString(),
        claveDiaCivil: claveDiaValida,
        tieneHoraExplicita: false,
      };
    }
  }

  return null;
}

function registrarErrorDetalle(errores: string[], mensaje: string): void {
  if (errores.length < MAX_ERRORES_DETALLE) {
    errores.push(mensaje);
  }
}

/**
 * Valida, normaliza y deduplica registros del Cuaderno de Campo a partir de un CSV
 * compatible con `exportarCuadernoCsv` (RFC 4180 + BOM UTF-8 + fórmulas neutralizadas).
 * Respeta estrictamente el límite máximo del cuaderno (250 registros por defecto).
 */
export function importarRegistrosDesdeCsv(
  contenidoCsv: string,
  existentes: readonly RegistroObservacion[],
  opciones: OpcionesImportacionCsv = {}
): ResultadoImportacionCsv<RegistroObservacion> {
  if (typeof contenidoCsv !== 'string' || contenidoCsv.trim().length === 0) {
    return {
      validos: [],
      duplicadosOmitidos: 0,
      filasInvalidas: 0,
      recortadosPorLimite: 0,
      erroresDetalle: ['El archivo CSV está vacío.'],
    };
  }

  if (calcularTamanoBytesUtf8(contenidoCsv) > MAX_BYTES_CSV_IMPORTACION) {
    return {
      validos: [],
      duplicadosOmitidos: 0,
      filasInvalidas: 0,
      recortadosPorLimite: 0,
      erroresDetalle: ['El archivo CSV supera el tamaño máximo permitido (2 MB).'],
    };
  }

  const filas = parsearLineasCsvRfc4180(contenidoCsv);
  if (filas.length === 0) {
    return {
      validos: [],
      duplicadosOmitidos: 0,
      filasInvalidas: 0,
      recortadosPorLimite: 0,
      erroresDetalle: ['El archivo CSV no contiene datos legibles.'],
    };
  }

  const cabecera = filas[0];
  const indicePorCampo = new Map<CampoCabeceraCsv, number>();

  for (let i = 0; i < cabecera.length; i += 1) {
    const claveNormalizada = normalizarTextoBusqueda(desneutralizarFormulaCsv(cabecera[i] ?? ''));
    const campo = ALIAS_CABECERA_CSV[claveNormalizada];
    if (campo && !indicePorCampo.has(campo)) {
      indicePorCampo.set(campo, i);
    }
  }

  const tieneColumnaAstro =
    indicePorCampo.has('nombreAstro') || indicePorCampo.has('astroId');
  const tieneColumnaFecha =
    indicePorCampo.has('claveDiaCivil') ||
    indicePorCampo.has('fechaHoraIana') ||
    indicePorCampo.has('fechaIso');

  if (!tieneColumnaAstro || !tieneColumnaFecha) {
    return {
      validos: [],
      duplicadosOmitidos: 0,
      filasInvalidas: 0,
      recortadosPorLimite: 0,
      erroresDetalle: [
        'Cabecera CSV incompatible: se requieren columnas de Astro y Fecha compatibles con ConSidera Astro.',
      ],
    };
  }

  if (filas.length === 1) {
    return {
      validos: [],
      duplicadosOmitidos: 0,
      filasInvalidas: 0,
      recortadosPorLimite: 0,
      erroresDetalle: ['El archivo CSV solo contiene la fila de cabecera y ningún registro.'],
    };
  }

  const limiteMaximo =
    typeof opciones.limiteMaximo === 'number' &&
    Number.isFinite(opciones.limiteMaximo) &&
    opciones.limiteMaximo >= 0
      ? Math.trunc(opciones.limiteMaximo)
      : LIMITE_REGISTROS_POR_DEFECTO;

  const capacidadDisponible = Math.max(0, limiteMaximo - existentes.length);
  const generarId = opciones.generarId ?? generarIdFallback;

  const latDefecto =
    typeof opciones.observatorioPorDefecto?.latitud === 'number' &&
    Number.isFinite(opciones.observatorioPorDefecto.latitud)
      ? Math.max(-90, Math.min(90, opciones.observatorioPorDefecto.latitud))
      : 0;
  const lonDefecto =
    typeof opciones.observatorioPorDefecto?.longitud === 'number' &&
    Number.isFinite(opciones.observatorioPorDefecto.longitud)
      ? Math.max(-180, Math.min(180, opciones.observatorioPorDefecto.longitud))
      : 0;
  const bortleDefecto = normalizarEscalaBortle(opciones.observatorioPorDefecto?.bortle ?? 4);
  const nombreObsDefecto =
    opciones.observatorioPorDefecto?.nombre?.trim() || 'Observatorio importado';
  const tzDefecto = normalizarZonaHoraria(
    opciones.zonaHorariaPorDefecto,
    latDefecto,
    lonDefecto
  );

  // Conjuntos de deduplicación determinista (existentes + nuevos ya aceptados)
  const idsVistos = new Set<string>();
  const clavesConHoraVistas = new Set<string>();
  const clavesPorDiaVistas = new Set<string>();

  for (const existente of existentes) {
    idsVistos.add(existente.id.trim());
    clavesConHoraVistas.add(construirClaveCompuestaConHora(existente));
    clavesPorDiaVistas.add(construirClaveCompuestaPorDia(existente));
  }

  const validos: RegistroObservacion[] = [];
  const erroresDetalle: string[] = [];
  let duplicadosOmitidos = 0;
  let filasInvalidas = 0;
  let recortadosPorLimite = 0;

  const leerCelda = (fila: readonly string[], campo: CampoCabeceraCsv): string => {
    const idx = indicePorCampo.get(campo);
    if (idx === undefined) return '';
    return fila[idx] ?? '';
  };

  for (let indiceFila = 1; indiceFila < filas.length; indiceFila += 1) {
    const fila = filas[indiceFila];
    const numeroFila = indiceFila + 1;

    const idRaw = desneutralizarFormulaCsv(leerCelda(fila, 'id')).trim().slice(0, MAX_LONGITUD_ID);
    const astroIdRaw = desneutralizarFormulaCsv(leerCelda(fila, 'astroId')).trim();
    const nombreAstroRaw = desneutralizarFormulaCsv(leerCelda(fila, 'nombreAstro')).trim();

    if (astroIdRaw.length === 0 && nombreAstroRaw.length === 0) {
      filasInvalidas += 1;
      registrarErrorDetalle(
        erroresDetalle,
        `Fila ${numeroFila}: falta el nombre o identificador del astro.`
      );
      continue;
    }

    const nombreAstro = (nombreAstroRaw || astroIdRaw).slice(0, MAX_LONGITUD_NOMBRE);
    const astroId = (
      astroIdRaw ||
      normalizarTextoBusqueda(nombreAstro).replace(/\s+/g, '-') ||
      nombreAstro
    ).slice(0, MAX_LONGITUD_ID);

    const categoriaRaw = normalizarTextoBusqueda(
      desneutralizarFormulaCsv(leerCelda(fila, 'categoriaAstro'))
    );
    const categoriaAstro = MAPA_CATEGORIA_CSV[categoriaRaw];
    if (!categoriaAstro) {
      filasInvalidas += 1;
      registrarErrorDetalle(
        erroresDetalle,
        `Fila ${numeroFila}: categoría no reconocida («${leerCelda(fila, 'categoriaAstro').trim() || 'vacía'}»).`
      );
      continue;
    }

    // Coordenadas (necesarias antes de inferir zona horaria si falta)
    const latRaw = leerCelda(fila, 'latitud').trim();
    const lonRaw = leerCelda(fila, 'longitud').trim();
    const latitud = latRaw.length > 0 ? parsearNumeroSeguro(latRaw) : latDefecto;
    const longitud = lonRaw.length > 0 ? parsearNumeroSeguro(lonRaw) : lonDefecto;

    if (latitud === null || latitud < -90 || latitud > 90) {
      filasInvalidas += 1;
      registrarErrorDetalle(erroresDetalle, `Fila ${numeroFila}: latitud fuera de rango.`);
      continue;
    }
    if (longitud === null || longitud < -180 || longitud > 180) {
      filasInvalidas += 1;
      registrarErrorDetalle(erroresDetalle, `Fila ${numeroFila}: longitud fuera de rango.`);
      continue;
    }

    // Zona horaria IANA (columna dedicada → paréntesis en fecha y hora → defecto)
    const tzColumna = desneutralizarFormulaCsv(leerCelda(fila, 'timezone')).trim();
    const fechaHoraRaw = desneutralizarFormulaCsv(leerCelda(fila, 'fechaHoraIana')).trim();
    const tzParentesis = PATRON_TZ_ENTRE_PARENTESIS.exec(fechaHoraRaw)?.[1]?.trim() ?? '';

    const timezone = esZonaHorariaIANAValida(tzColumna)
      ? tzColumna
      : esZonaHorariaIANAValida(tzParentesis)
        ? tzParentesis
        : normalizarZonaHoraria(tzDefecto, latitud, longitud);

    const fechaResuelta = resolverFechaRegistroCsv({
      claveDiaRaw: desneutralizarFormulaCsv(leerCelda(fila, 'claveDiaCivil')),
      fechaHoraRaw,
      fechaIsoRaw: desneutralizarFormulaCsv(leerCelda(fila, 'fechaIso')),
      timezone,
    });

    if (!fechaResuelta) {
      filasInvalidas += 1;
      registrarErrorDetalle(
        erroresDetalle,
        `Fila ${numeroFila}: fecha u hora inválida para «${nombreAstro}».`
      );
      continue;
    }

    // Bortle y Seeing
    const bortleRaw = leerCelda(fila, 'bortle').trim();
    let bortle = bortleDefecto;
    if (bortleRaw.length > 0) {
      const bortleNum = parsearNumeroSeguro(bortleRaw);
      if (bortleNum === null || bortleNum < 1 || bortleNum > 9) {
        filasInvalidas += 1;
        registrarErrorDetalle(erroresDetalle, `Fila ${numeroFila}: escala Bortle inválida.`);
        continue;
      }
      bortle = normalizarEscalaBortle(bortleNum);
    }

    const seeingRaw = desneutralizarFormulaCsv(leerCelda(fila, 'seeing')).trim();
    let seeing: ValoracionSeeing = 3;
    if (seeingRaw.length > 0) {
      const seeingParseado = parsearSeeingCsv(seeingRaw);
      if (seeingParseado === null) {
        filasInvalidas += 1;
        registrarErrorDetalle(
          erroresDetalle,
          `Fila ${numeroFila}: valoración de seeing inválida (debe ser de 1 a 5).`
        );
        continue;
      }
      seeing = seeingParseado;
    }

    const observatorioNombre =
      desneutralizarFormulaCsv(leerCelda(fila, 'observatorioNombre'))
        .trim()
        .slice(0, MAX_LONGITUD_NOMBRE) || nombreObsDefecto;
    const equipoLimpio = desneutralizarFormulaCsv(leerCelda(fila, 'equipoUsado'))
      .trim()
      .slice(0, MAX_LONGITUD_EQUIPO);
    const notasLimpias = desneutralizarFormulaCsv(leerCelda(fila, 'notas'))
      .replace(/\r\n/g, '\n')
      .trim()
      .slice(0, MAX_LONGITUD_NOTAS);

    const registroCandidato: RegistroObservacion = {
      id: idRaw.length > 0 ? idRaw : generarId(),
      astroId,
      nombreAstro,
      categoriaAstro,
      fechaIso: fechaResuelta.fechaIso,
      claveDiaCivil: fechaResuelta.claveDiaCivil,
      timezone,
      observatorioNombre,
      latitud: Number(latitud.toFixed(5)),
      longitud: Number(longitud.toFixed(5)),
      bortle,
      seeing,
      ...(equipoLimpio.length > 0 ? { equipoUsado: equipoLimpio } : {}),
      notas: notasLimpias,
    };

    const claveConHora = construirClaveCompuestaConHora(registroCandidato);
    const clavePorDia = construirClaveCompuestaPorDia(registroCandidato);

    const esDuplicadoPorId = idRaw.length > 0 && idsVistos.has(idRaw);
    const esDuplicadoPorContenido = fechaResuelta.tieneHoraExplicita
      ? clavesConHoraVistas.has(claveConHora)
      : clavesPorDiaVistas.has(clavePorDia);

    if (esDuplicadoPorId || esDuplicadoPorContenido) {
      duplicadosOmitidos += 1;
      continue;
    }

    if (validos.length >= capacidadDisponible) {
      idsVistos.add(registroCandidato.id);
      clavesConHoraVistas.add(claveConHora);
      clavesPorDiaVistas.add(clavePorDia);
      recortadosPorLimite += 1;
      continue;
    }

    idsVistos.add(registroCandidato.id);
    clavesConHoraVistas.add(claveConHora);
    clavesPorDiaVistas.add(clavePorDia);
    validos.push(registroCandidato);
  }

  return {
    validos,
    duplicadosOmitidos,
    filasInvalidas,
    recortadosPorLimite,
    erroresDetalle,
  };
}

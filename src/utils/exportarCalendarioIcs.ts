import { IDENTIDAD_MARCA } from '../data/marca';
import type {
  BloqueHorarioIcsSesion,
  CategoriaEfemeride,
  EfemerideAnual,
  OrigenSecuenciaIcs,
  ParametrosExportacionIcsSesion,
  ResultadoExportacionIcsSesion,
} from '../types/astronomy';
import {
  descargarArchivoTextoLocal,
  sanitizarSegmentoNombreArchivo,
} from './descargaArchivo';
import { formatearHoraEnZona, normalizarZonaHoraria } from './lunarCalculations';

export const LIMITE_OCTETS_LINEA_ICS = 75;
const CRLF = '\r\n';
const DURACION_EVENTO_PUNTUAL_MS = 30 * 60_000;

const ETIQUETA_CATEGORIA_ICS: Readonly<Record<CategoriaEfemeride, string>> = {
  eclipse_lunar: 'Eclipse Lunar',
  eclipse_solar: 'Eclipse Solar',
  oposicion: 'Oposición Planetaria',
  elongacion: 'Elongación Planetaria',
  fase_lunar: 'Fase Lunar',
  apside_lunar: 'Ápside Lunar',
  estacion: 'Estación Astronómica',
  lluvia_meteoros: 'Lluvia de Meteoros',
};

export interface OpcionesGeneracionIcs {
  /** Nombre del observatorio local para incluir en LOCATION y cabecera del calendario. */
  nombreObservatorio?: string;
  /** Zona horaria IANA para incluir como referencia textual en la descripción. */
  zonaHorariaIana?: string;
  /** Incluir recordatorio VALARM 60 minutos antes del evento (`-PT60M`). Por defecto `true`. */
  incluirAlarma?: boolean;
  /** Instante de generación para DTSTAMP (inyectable en pruebas deterministas). */
  fechaSelloUtc?: Date;
  /** Nombre descriptivo del calendario en `X-WR-CALNAME`. */
  nombreCalendario?: string;
}

const codificadorUtf8 = new TextEncoder();

function longitudOctetsUtf8(texto: string): number {
  return codificadorUtf8.encode(texto).length;
}

/**
 * Escapa caracteres reservados según RFC 5545 Sección 3.3.11 (`\`, `;`, `,` y saltos de línea).
 */
export function escaparTextoIcs(texto: string): string {
  if (!texto) return '';
  return texto
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Pliega una línea de propiedad iCalendar a un máximo de 75 octets UTF-8 por línea física,
 * insertando `CRLF` seguido de un espacio (`\r\n `) sin partir jamás secuencias UTF-8 multibyte
 * (como tildes españolas `áéíóú`, `ñ`, `°` o `–`).
 */
export function plegarLineaIcsUtf8(lineaSinSalto: string): string {
  const limpia = lineaSinSalto.replace(/\r\n|\r|\n/g, '');
  if (longitudOctetsUtf8(limpia) <= LIMITE_OCTETS_LINEA_ICS) {
    return limpia;
  }

  const segmentos: string[] = [];
  let segmentoActual = '';
  let octetsActuales = 0;
  let esContinuacion = false;

  for (const puntoCodigo of limpia) {
    const octetsCaracter = longitudOctetsUtf8(puntoCodigo);
    const limiteActual = esContinuacion ? LIMITE_OCTETS_LINEA_ICS - 1 : LIMITE_OCTETS_LINEA_ICS;

    if (octetsActuales + octetsCaracter > limiteActual && segmentoActual.length > 0) {
      segmentos.push(esContinuacion ? ` ${segmentoActual}` : segmentoActual);
      segmentoActual = puntoCodigo;
      octetsActuales = octetsCaracter;
      esContinuacion = true;
    } else {
      segmentoActual += puntoCodigo;
      octetsActuales += octetsCaracter;
    }
  }

  if (segmentoActual.length > 0) {
    segmentos.push(esContinuacion ? ` ${segmentoActual}` : segmentoActual);
  }

  return segmentos.join(CRLF);
}

/**
 * Formatea un objeto `Date` o cadena ISO al formato UTC estricto de RFC 5545 (`YYYYMMDDTHHMMSSZ`).
 */
export function formatearFechaUtcIcs(entrada: Date | string): string {
  const fecha = typeof entrada === 'string' ? new Date(entrada) : entrada;
  const valida =
    fecha instanceof Date && !Number.isNaN(fecha.getTime()) ? fecha : new Date(0);

  const anio = String(valida.getUTCFullYear()).padStart(4, '0');
  const mes = String(valida.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(valida.getUTCDate()).padStart(2, '0');
  const hora = String(valida.getUTCHours()).padStart(2, '0');
  const min = String(valida.getUTCMinutes()).padStart(2, '0');
  const seg = String(valida.getUTCSeconds()).padStart(2, '0');

  return `${anio}${mes}${dia}T${hora}${min}${seg}Z`;
}

function sanitizarIdentificadorUid(id: string): string {
  const limpio = id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return limpio.length > 0 ? limpio : 'evento';
}

export function construirNombreArchivoIcs(prefijo: string, sufijoFecha?: string): string {
  const nombreBase = sanitizarSegmentoNombreArchivo(prefijo, 'efemerides-skyproject');
  const sufijoLimpio =
    sufijoFecha && /^[0-9]{4}-[0-9]{2}(?:-[0-9]{2})?$/.test(sufijoFecha.trim())
      ? `-${sufijoFecha.trim()}`
      : '';
  return `${nombreBase}${sufijoLimpio}.ics`;
}

function construirBloqueVeventLineas(
  evento: EfemerideAnual,
  opciones: OpcionesGeneracionIcs,
  selloUtcTexto: string
): string[] {
  const inicioMs = Date.parse(evento.instanteInicioIsoUtc);
  const picoMs = Date.parse(evento.instantePicoIsoUtc);
  const finMs = Date.parse(evento.instanteFinIsoUtc);

  const baseInicioMs = Number.isFinite(inicioMs)
    ? inicioMs
    : Number.isFinite(picoMs)
      ? picoMs
      : Date.now();

  const finEfectivoMs =
    Number.isFinite(finMs) && finMs > baseInicioMs
      ? finMs
      : baseInicioMs + DURACION_EVENTO_PUNTUAL_MS;

  const uid = `skyproject-${sanitizarIdentificadorUid(evento.id)}@skyproject.app`;
  const categoriaTexto = ETIQUETA_CATEGORIA_ICS[evento.categoria];
  const partesDescripcion: string[] = [
    evento.subtitulo,
    `Métrica: ${evento.metricaResumen}`,
    `Horario local (${opciones.zonaHorariaIana ?? 'observatorio'}): ${evento.horarioLocalTexto}`,
    `Visibilidad: ${evento.resumenVisibilidad}`,
    evento.descripcionDetalle,
  ];

  if (evento.eclipse?.notaSeguridad) {
    partesDescripcion.push(`Seguridad: ${evento.eclipse.notaSeguridad}`);
  }

  const descripcionUnida = partesDescripcion
    .map((p) => p.trim())
    .filter((p, idx, arr) => p.length > 0 && arr.indexOf(p) === idx)
    .join('\n');

  const lineasSinPlegar: string[] = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${selloUtcTexto}`,
    `DTSTART:${formatearFechaUtcIcs(new Date(baseInicioMs))}`,
    `DTEND:${formatearFechaUtcIcs(new Date(finEfectivoMs))}`,
    `SUMMARY:${escaparTextoIcs(evento.titulo)}`,
    `CATEGORIES:${escaparTextoIcs(categoriaTexto)}`,
    `DESCRIPTION:${escaparTextoIcs(descripcionUnida)}`,
  ];

  if (opciones.nombreObservatorio && opciones.nombreObservatorio.trim().length > 0) {
    lineasSinPlegar.push(`LOCATION:${escaparTextoIcs(opciones.nombreObservatorio.trim())}`);
  }

  const incluirAlarma = opciones.incluirAlarma ?? true;
  if (incluirAlarma) {
    lineasSinPlegar.push(
      'BEGIN:VALARM',
      'TRIGGER:-PT60M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escaparTextoIcs(`Recordatorio ${IDENTIDAD_MARCA.nombreVisible}: ${evento.titulo} (${evento.horarioLocalTexto})`)}`,
      'END:VALARM'
    );
  }

  lineasSinPlegar.push('END:VEVENT');

  return lineasSinPlegar.map(plegarLineaIcsUtf8);
}

/**
 * Genera un documento `.ics` completo conforme a RFC 5545 para un único evento astronómico.
 */
export function generarContenidoIcsEvento(
  evento: EfemerideAnual,
  opciones: OpcionesGeneracionIcs = {}
): string {
  return generarContenidoIcsLista([evento], {
    ...opciones,
    nombreCalendario:
      opciones.nombreCalendario ?? `${IDENTIDAD_MARCA.nombreVisible} · ${evento.titulo}`,
  });
}

/**
 * Genera un documento `.ics` completo conforme a RFC 5545 para una colección de efemérides.
 * Si la lista está vacía, devuelve cadena vacía (`""`) para evitar descargar calendarios rotos.
 */
export function generarContenidoIcsLista(
  eventos: ReadonlyArray<EfemerideAnual>,
  opciones: OpcionesGeneracionIcs = {}
): string {
  if (eventos.length === 0) {
    return '';
  }

  const fechaSello =
    opciones.fechaSelloUtc instanceof Date && !Number.isNaN(opciones.fechaSelloUtc.getTime())
      ? opciones.fechaSelloUtc
      : new Date();
  const selloUtcTexto = formatearFechaUtcIcs(fechaSello);
  const nombreCalendario =
    opciones.nombreCalendario && opciones.nombreCalendario.trim().length > 0
      ? opciones.nombreCalendario.trim()
      : `${IDENTIDAD_MARCA.nombreVisible} — Efemérides Astronómicas`;

  const lineasCabecera = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkyProject//Observatorio Astronomico Offline//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escaparTextoIcs(nombreCalendario)}`,
  ].map(plegarLineaIcsUtf8);

  const idsIncluidos = new Set<string>();
  const lineasEventos: string[] = [];

  for (const evento of eventos) {
    if (idsIncluidos.has(evento.id)) continue;
    idsIncluidos.add(evento.id);
    lineasEventos.push(...construirBloqueVeventLineas(evento, opciones, selloUtcTexto));
  }

  if (lineasEventos.length === 0) {
    return '';
  }

  return [...lineasCabecera, ...lineasEventos, 'END:VCALENDAR'].join(CRLF) + CRLF;
}

/**
 * Dispara la descarga local offline de un archivo `.ics`, difiriendo la liberación de
 * `URL.revokeObjectURL` 1500 ms para máxima compatibilidad con WebView/Capacitor Android.
 * Devuelve `false` sin crear descarga si `contenidoIcs` está vacío.
 */
export function descargarArchivoIcs(contenidoIcs: string, nombreArchivo: string): boolean {
  const nombreFinal = nombreArchivo.toLowerCase().endsWith('.ics')
    ? nombreArchivo
    : `${nombreArchivo}.ics`;
  return descargarArchivoTextoLocal(
    contenidoIcs,
    nombreFinal,
    'text/calendar;charset=utf-8'
  );
}

const ETIQUETA_ORIGEN_ICS_SESION: Readonly<Record<OrigenSecuenciaIcs, string>> = {
  hoja_observacion: 'Hoja de observación',
  secuencia_optimizada: 'Secuencia optimizada',
  hoja_campo: 'Hoja de campo',
};

const SUFIJO_ARCHIVO_ORIGEN_ICS: Readonly<Record<OrigenSecuenciaIcs, string>> = {
  hoja_observacion: '',
  secuencia_optimizada: '-optimizada',
  hoja_campo: '-hoja-campo',
};

const DURACION_MINIMA_BLOQUE_SESION_DEFAULT_MIN = 10;

/**
 * Construye el nombre seguro del archivo `.ics` para una secuencia nocturna,
 * coherente con la marca ConSidera Astro y el origen de exportación.
 */
export function construirNombreArchivoIcsSesion(
  origen: OrigenSecuenciaIcs,
  claveDiaCivil: string
): string {
  const fechaSegura = sanitizarSegmentoNombreArchivo(claveDiaCivil, 'sesion');
  const sufijo = SUFIJO_ARCHIVO_ORIGEN_ICS[origen];
  return `considera-astro-sesion-${fechaSegura}${sufijo}.ics`;
}

function construirBloqueVeventSesionLineas(
  bloque: BloqueHorarioIcsSesion,
  indice: number,
  parametros: {
    origen: OrigenSecuenciaIcs;
    claveDiaCivil: string;
    zonaHorariaIana: string;
    ubicacionTexto: string;
    selloUtcTexto: string;
    incluirAlarma: boolean;
  }
): string[] {
  const { origen, claveDiaCivil, zonaHorariaIana, ubicacionTexto, selloUtcTexto, incluirAlarma } =
    parametros;

  const segOrigen = sanitizarSegmentoNombreArchivo(origen, 'sesion');
  const segFecha = sanitizarSegmentoNombreArchivo(claveDiaCivil, 'fecha');
  const segObjeto = sanitizarSegmentoNombreArchivo(bloque.idObjetivo, 'astro');
  const uid = `considera-astro-${segOrigen}-${segFecha}-${segObjeto}-${indice + 1}@skyproject.app`;

  const fechaInicio = new Date(bloque.inicioMs);
  const fechaFin = new Date(bloque.finMs);
  const horaInicioLocal = formatearHoraEnZona(fechaInicio, zonaHorariaIana);
  const horaFinLocal = formatearHoraEnZona(fechaFin, zonaHorariaIana);
  const duracionMin = Math.max(1, Math.round((bloque.finMs - bloque.inicioMs) / 60_000));

  const partesDescripcion: string[] = [
    `Plan: ${ETIQUETA_ORIGEN_ICS_SESION[origen]} (${claveDiaCivil})`,
    `Horario local (${zonaHorariaIana}): ${horaInicioLocal}–${horaFinLocal} (${duracionMin} min)`,
  ];

  if (bloque.constelacion && bloque.constelacion.trim().length > 0) {
    partesDescripcion.push(`Constelación: ${bloque.constelacion.trim()}`);
  }
  if (typeof bloque.magnitud === 'number' && Number.isFinite(bloque.magnitud)) {
    partesDescripcion.push(`Magnitud: ${bloque.magnitud.toFixed(1)}`);
  }
  if (
    typeof bloque.altitudMaximaGrados === 'number' &&
    Number.isFinite(bloque.altitudMaximaGrados)
  ) {
    partesDescripcion.push(`Altitud máx./media: ${Math.round(bloque.altitudMaximaGrados)}°`);
  }
  if (bloque.ocularSugerido && bloque.ocularSugerido.trim().length > 0) {
    partesDescripcion.push(`Ocular sugerido: ${bloque.ocularSugerido.trim()}`);
  }
  if (bloque.riesgoLunarEtiqueta && bloque.riesgoLunarEtiqueta.trim().length > 0) {
    partesDescripcion.push(`Riesgo lunar: ${bloque.riesgoLunarEtiqueta.trim()}`);
  }
  if (bloque.notas && bloque.notas.trim().length > 0) {
    partesDescripcion.push(`Notas: ${bloque.notas.trim()}`);
  }

  const descripcionUnida = partesDescripcion.join('\n');
  const tituloResumen = bloque.nombreObjetivo.trim() || bloque.idObjetivo.trim() || 'Objetivo nocturno';

  const lineasSinPlegar: string[] = [
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${selloUtcTexto}`,
    `DTSTART:${formatearFechaUtcIcs(fechaInicio)}`,
    `DTEND:${formatearFechaUtcIcs(fechaFin)}`,
    `SUMMARY:${escaparTextoIcs(tituloResumen)}`,
    `CATEGORIES:${escaparTextoIcs(`Sesión Nocturna,${ETIQUETA_ORIGEN_ICS_SESION[origen]}`)}`,
    `DESCRIPTION:${escaparTextoIcs(descripcionUnida)}`,
  ];

  if (ubicacionTexto.length > 0) {
    lineasSinPlegar.push(`LOCATION:${escaparTextoIcs(ubicacionTexto)}`);
  }

  if (incluirAlarma) {
    lineasSinPlegar.push(
      'BEGIN:VALARM',
      'TRIGGER:-PT60M',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escaparTextoIcs(`Inicio de sesión ${IDENTIDAD_MARCA.nombreVisible}: ${tituloResumen} (${horaInicioLocal} ${zonaHorariaIana})`)}`,
      'END:VALARM'
    );
  }

  lineasSinPlegar.push('END:VEVENT');
  return lineasSinPlegar.map(plegarLineaIcsUtf8);
}

/**
 * Construye un documento `.ics` RFC 5545 completo a partir de los bloques horarios UTC
 * de una sesión nocturna (Hoja de observación, Optimizador o Hoja de campo).
 *
 * - Ordena cronológicamente por `inicioMs` ascendente (desempate por `idObjetivo`).
 * - Descarta bloques con fechas no finitas o duración menor a `duracionMinimaMinutos` (10 min por defecto).
 * - Incluye `VALARM` (`-PT60M`) únicamente en el primer bloque cronológico cuando `incluirAlarmaInicio` es `true`.
 */
export function construirContenidoIcsSecuencia(
  parametros: ParametrosExportacionIcsSesion,
  fechaSelloUtc?: Date
): ResultadoExportacionIcsSesion {
  const nombreArchivo = construirNombreArchivoIcsSesion(
    parametros.origen,
    parametros.claveDiaCivil
  );

  const duracionMinimaMin =
    typeof parametros.duracionMinimaMinutos === 'number' &&
    Number.isFinite(parametros.duracionMinimaMinutos) &&
    parametros.duracionMinimaMinutos > 0
      ? parametros.duracionMinimaMinutos
      : DURACION_MINIMA_BLOQUE_SESION_DEFAULT_MIN;
  const duracionMinimaMs = duracionMinimaMin * 60_000;

  const bloquesValidos: BloqueHorarioIcsSesion[] = [];
  let omitidosPorVentanaInvalida = 0;

  for (const bloque of parametros.bloques) {
    const inicioValido = Number.isFinite(bloque.inicioMs);
    const finValido = Number.isFinite(bloque.finMs);
    if (!inicioValido || !finValido || bloque.finMs - bloque.inicioMs < duracionMinimaMs) {
      omitidosPorVentanaInvalida += 1;
      continue;
    }
    bloquesValidos.push(bloque);
  }

  if (bloquesValidos.length === 0) {
    const mensajeEstado =
      omitidosPorVentanaInvalida > 0
        ? `No hay objetivos con ventana horaria válida (>= ${duracionMinimaMin} min) para exportar (${omitidosPorVentanaInvalida} omitido${omitidosPorVentanaInvalida === 1 ? '' : 's'}).`
        : 'No hay objetivos con ventana horaria válida para exportar a calendario.';
    return {
      ok: false,
      nombreArchivo,
      contenidoIcs: '',
      eventosIncluidos: 0,
      omitidosPorVentanaInvalida,
      mensajeEstado,
    };
  }

  bloquesValidos.sort((a, b) => {
    if (a.inicioMs !== b.inicioMs) return a.inicioMs - b.inicioMs;
    return a.idObjetivo.localeCompare(b.idObjetivo);
  });

  const zonaHorariaIana = normalizarZonaHoraria(
    parametros.zonaHorariaIana,
    parametros.latitud,
    parametros.longitud
  );
  const fechaSello =
    fechaSelloUtc instanceof Date && !Number.isNaN(fechaSelloUtc.getTime())
      ? fechaSelloUtc
      : new Date(bloquesValidos[0].inicioMs);
  const selloUtcTexto = formatearFechaUtcIcs(fechaSello);

  const nombreCalendario = `${IDENTIDAD_MARCA.nombreVisible} — ${ETIQUETA_ORIGEN_ICS_SESION[parametros.origen]} (${parametros.claveDiaCivil})`;
  const nombreObs = parametros.nombreObservatorio.trim();
  const coordsTexto =
    Number.isFinite(parametros.latitud) && Number.isFinite(parametros.longitud)
      ? `${parametros.latitud.toFixed(3)}°, ${parametros.longitud.toFixed(3)}°`
      : '';
  const ubicacionTexto =
    nombreObs.length > 0 && coordsTexto.length > 0
      ? `${nombreObs} (${coordsTexto})`
      : nombreObs || coordsTexto;

  const lineasCabecera = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkyProject//Observatorio Astronomico Offline//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escaparTextoIcs(nombreCalendario)}`,
  ].map(plegarLineaIcsUtf8);

  const incluirAlarmaInicio = parametros.incluirAlarmaInicio ?? true;
  const lineasEventos: string[] = [];

  for (let indice = 0; indice < bloquesValidos.length; indice += 1) {
    lineasEventos.push(
      ...construirBloqueVeventSesionLineas(bloquesValidos[indice], indice, {
        origen: parametros.origen,
        claveDiaCivil: parametros.claveDiaCivil,
        zonaHorariaIana,
        ubicacionTexto,
        selloUtcTexto,
        incluirAlarma: incluirAlarmaInicio && indice === 0,
      })
    );
  }

  const contenidoIcs = [...lineasCabecera, ...lineasEventos, 'END:VCALENDAR'].join(CRLF) + CRLF;
  const totalIncluidos = bloquesValidos.length;
  const sufijoOmitidos =
    omitidosPorVentanaInvalida > 0
      ? ` (${omitidosPorVentanaInvalida} omitido${omitidosPorVentanaInvalida === 1 ? '' : 's'} sin ventana válida)`
      : '';

  return {
    ok: true,
    nombreArchivo,
    contenidoIcs,
    eventosIncluidos: totalIncluidos,
    omitidosPorVentanaInvalida,
    mensajeEstado: `Calendario exportado: ${totalIncluidos} bloque${totalIncluidos === 1 ? '' : 's'}${sufijoOmitidos} en ${nombreArchivo}.`,
  };
}

/**
 * Construye y descarga localmente el archivo `.ics` de una secuencia nocturna.
 * Si no hay bloques válidos (`ok === false`), no dispara ninguna descarga vacía.
 */
export function exportarSecuenciaNocturnaIcs(
  parametros: ParametrosExportacionIcsSesion,
  fechaSelloUtc?: Date
): ResultadoExportacionIcsSesion {
  const resultado = construirContenidoIcsSecuencia(parametros, fechaSelloUtc);
  if (!resultado.ok) {
    return resultado;
  }

  const descargado = descargarArchivoIcs(resultado.contenidoIcs, resultado.nombreArchivo);
  if (!descargado) {
    return {
      ...resultado,
      ok: false,
      mensajeEstado: 'No se pudo iniciar la descarga local del calendario (.ics).',
    };
  }

  return resultado;
}

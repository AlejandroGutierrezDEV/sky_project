import type { CategoriaEfemeride, EfemerideAnual } from '../types/astronomy';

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
  const baseLimpia = prefijo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const nombreBase = baseLimpia.length > 0 ? baseLimpia : 'efemerides-skyproject';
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
      `DESCRIPTION:${escaparTextoIcs(`Recordatorio SkyProject: ${evento.titulo} (${evento.horarioLocalTexto})`)}`,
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
    nombreCalendario: opciones.nombreCalendario ?? `SkyProject · ${evento.titulo}`,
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
      : 'SkyProject — Efemérides Astronómicas';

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
  if (
    typeof contenidoIcs !== 'string' ||
    contenidoIcs.trim().length === 0 ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  const nombreFinal = nombreArchivo.toLowerCase().endsWith('.ics')
    ? nombreArchivo
    : `${nombreArchivo}.ics`;

  const blob = new Blob([contenidoIcs], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  let descargaDisparada = false;
  try {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreFinal;
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    descargaDisparada = true;
    return true;
  } finally {
    if (descargaDisparada) {
      const revocar = () => {
        URL.revokeObjectURL(url);
      };
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        window.setTimeout(revocar, 1500);
      } else {
        globalThis.setTimeout(revocar, 1500);
      }
    } else {
      URL.revokeObjectURL(url);
    }
  }
}

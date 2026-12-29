import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EfemerideAnual } from '../../types/astronomy';
import {
  construirNombreArchivoIcs,
  descargarArchivoIcs,
  escaparTextoIcs,
  formatearFechaUtcIcs,
  generarContenidoIcsEvento,
  generarContenidoIcsLista,
  LIMITE_OCTETS_LINEA_ICS,
  plegarLineaIcsUtf8,
} from '../exportarCalendarioIcs';

const EVENTO_ECLIPSE_PRUEBA: EfemerideAnual = {
  id: 'eclipse-solar-2026-08-12',
  categoria: 'eclipse_solar',
  titulo: 'Eclipse Solar Total — Península Ibérica, Baleares; Islas',
  subtitulo: 'Totalidad de 1.7 min · Sol a 10.4° sobre el horizonte oeste–noroeste',
  claveDiaCivil: '2026-08-12',
  claveMes: '2026-08',
  instanteInicioIsoUtc: '2026-08-12T17:34:15.000Z',
  instantePicoIsoUtc: '2026-08-12T18:29:40.000Z',
  instanteFinIsoUtc: '2026-08-12T19:21:05.000Z',
  horarioLocalTexto: '19:34–21:21 CEST',
  metricaResumen: 'Ocultación 100% · Mag 1.03',
  astroIdBoveda: null,
  visibilidadLocal: 'optima',
  altitudPicoDeg: 10.4,
  resumenVisibilidad: 'Visible localmente (100% ocultación · Sol a 10.4°)',
  descripcionDetalle:
    'Observación astronómica en Sagunto / Camp de Morvedre, España; precaución ocular obligatoria\\ISO 12312-2.\nLlevar filtro certificado.',
  eclipse: {
    tipo: 'solar_total',
    magnitud: 1.03,
    oscurecimientoPct: 100,
    duracionTotalMin: 107,
    duracionFaseMaximaMin: 1.7,
    instanteInicioIsoUtc: '2026-08-12T17:34:15.000Z',
    instanteMaximoIsoUtc: '2026-08-12T18:29:40.000Z',
    instanteFinIsoUtc: '2026-08-12T19:21:05.000Z',
    separacionMinimaNorm: 0.01,
    radioOcultadorNorm: 1.03,
    radioPenumbraNorm: 0,
    contactos: [],
    notaSeguridad:
      'PELIGRO OCULAR: Nunca observes el Sol sin filtro certificado ISO 12312-2.',
  },
};

const EVENTO_PUNTUAL_PRUEBA: EfemerideAnual = {
  id: 'oposicion-jupiter-2026-01-10',
  categoria: 'oposicion',
  titulo: 'Oposición de Júpiter',
  subtitulo: 'Máximo brillo anual (4.22 UA)',
  claveDiaCivil: '2026-01-10',
  claveMes: '2026-01',
  instanteInicioIsoUtc: '2026-01-10T08:35:00.000Z',
  instantePicoIsoUtc: '2026-01-10T08:35:00.000Z',
  instanteFinIsoUtc: '2026-01-10T08:35:00.000Z',
  horarioLocalTexto: '09:35 CET',
  metricaResumen: 'Mag -2.7 · 4.22 UA',
  astroIdBoveda: 'Jupiter',
  visibilidadLocal: 'optima',
  altitudPicoDeg: 72.4,
  resumenVisibilidad: 'Visible toda la noche · Culmina a 72.4°',
  descripcionDetalle: 'Júpiter opuesto al Sol con máximo diámetro aparente.',
};

describe('Exportador de calendario RFC 5545 (.ics) offline', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('escapa caracteres reservados de RFC 5545 (\\, ;, , y saltos de línea) y formatea UTC estricto', () => {
    const escapado = escaparTextoIcs('Sagunto, Valencia; España\\Bortle 5\nSegunda línea');
    expect(escapado).toBe('Sagunto\\, Valencia\\; España\\\\Bortle 5\\nSegunda línea');

    expect(formatearFechaUtcIcs('2026-08-12T18:29:40.000Z')).toBe('20260812T182940Z');
    expect(formatearFechaUtcIcs(new Date(Date.UTC(2026, 0, 5, 3, 7, 9)))).toBe(
      '20260105T030709Z'
    );
  });

  it('pliega líneas largas a <= 75 octets UTF-8 sin romper nunca caracteres multibyte españoles (áéíóúñ°–)', () => {
    const lineaMultibyte =
      'DESCRIPTION:Observación astronómica de otoño–invierno en Peña Escabia: áéíóúÁÉÍÓÚñÑ° · Altitud máxima 78.5° sobre el horizonte sur-suroeste con atmósfera limpia.';
    const plegada = plegarLineaIcsUtf8(lineaMultibyte);

    const codificador = new TextEncoder();
    const decodificadorEsticto = new TextDecoder('utf-8', { fatal: true });
    const lineasFisicas = plegada.split('\r\n');

    expect(lineasFisicas.length).toBeGreaterThan(2);

    for (let i = 0; i < lineasFisicas.length; i += 1) {
      const linea = lineasFisicas[i];
      const bytes = codificador.encode(linea);
      expect(bytes.length).toBeLessThanOrEqual(LIMITE_OCTETS_LINEA_ICS);
      // Verifica que ningún byte UTF-8 quedó huérfano
      expect(decodificadorEsticto.decode(bytes)).toBe(linea);
      if (i > 0) {
        expect(linea.startsWith(' ')).toBe(true);
      }
    }

    // Al desplegar según RFC 5545 (eliminar CRLF + espacio), se recupera exactamente el original
    const desplegada = plegada.replace(/\r\n /g, '');
    expect(desplegada).toBe(lineaMultibyte);
  });

  it('genera un archivo .ics válido con CRLF estricto, UID determinista, VALARM opcional y múltiples eventos sin duplicar', () => {
    const fechaSello = new Date('2026-01-01T12:00:00Z');
    const icsConAlarma = generarContenidoIcsEvento(EVENTO_ECLIPSE_PRUEBA, {
      nombreObservatorio: 'Camp de Morvedre, Valencia',
      zonaHorariaIana: 'Europe/Madrid',
      incluirAlarma: true,
      fechaSelloUtc: fechaSello,
    });

    // Saltos de línea CRLF estrictos (ningún \n sin \r previo)
    const saltosSinCr = icsConAlarma.replace(/\r\n/g, '').includes('\n');
    expect(saltosSinCr).toBe(false);
    expect(icsConAlarma.endsWith('\r\n')).toBe(true);

    // Todas las líneas físicas <= 75 octets UTF-8
    const codificador = new TextEncoder();
    for (const linea of icsConAlarma.split('\r\n')) {
      expect(codificador.encode(linea).length).toBeLessThanOrEqual(LIMITE_OCTETS_LINEA_ICS);
    }

    const desplegado = icsConAlarma.replace(/\r\n /g, '\r\n');
    expect(desplegado).toContain('BEGIN:VCALENDAR\r\n');
    expect(desplegado).toContain('VERSION:2.0\r\n');
    expect(desplegado).toContain('UID:skyproject-eclipse-solar-2026-08-12@skyproject.app\r\n');
    expect(desplegado).toContain('PRODID:-//SkyProject//Observatorio Astronomico Offline//ES\r\n');
    expect(desplegado).toContain('X-WR-CALNAME:ConSidera Astro ·');
    expect(desplegado).toContain('Recordatorio ConSidera Astro:');
    expect(desplegado).toContain('DTSTAMP:20260101T120000Z\r\n');
    expect(desplegado).toContain('DTSTART:20260812T173415Z\r\n');
    expect(desplegado).toContain('DTEND:20260812T192105Z\r\n');
    expect(desplegado).toContain('LOCATION:Camp de Morvedre\\, Valencia\r\n');
    expect(desplegado).toContain('BEGIN:VALARM\r\nTRIGGER:-PT60M\r\n');
    expect(desplegado).toContain('END:VCALENDAR\r\n');

    // Lista multi-evento sin alarma y con deduplicación por id + ventana de 30 min para eventos puntuales
    const icsLista = generarContenidoIcsLista(
      [EVENTO_ECLIPSE_PRUEBA, EVENTO_PUNTUAL_PRUEBA, EVENTO_PUNTUAL_PRUEBA],
      {
        incluirAlarma: false,
        fechaSelloUtc: fechaSello,
      }
    );
    const desplegadoLista = icsLista.replace(/\r\n /g, '\r\n');
    expect(desplegadoLista.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(desplegadoLista).not.toContain('BEGIN:VALARM');
    // Evento puntual (08:35 UTC) extiende DTEND +30 min (09:05 UTC)
    expect(desplegadoLista).toContain('DTSTART:20260110T083500Z\r\n');
    expect(desplegadoLista).toContain('DTEND:20260110T090500Z\r\n');
  });

  it('evita descargar calendarios vacíos y difiere 1500 ms la liberación de Blob URL en descargas válidas', () => {
    expect(generarContenidoIcsLista([])).toBe('');
    expect(descargarArchivoIcs('', 'vacio.ics')).toBe(false);
    expect(construirNombreArchivoIcs('Máximo de Perseidas', '2026-08-12')).toBe(
      'maximo-de-perseidas-2026-08-12.ics'
    );

    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => 'blob:skyproject-ics');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const clickMock = vi.fn();
    const enlaceMock = { href: '', download: '', rel: '', click: clickMock };
    vi.stubGlobal('document', {
      createElement: vi.fn(() => enlaceMock),
      body: { appendChild: vi.fn(), removeChild: vi.fn() },
    });
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
    });

    const contenido = generarContenidoIcsEvento(EVENTO_PUNTUAL_PRUEBA);
    const resultado = descargarArchivoIcs(contenido, 'jupiter-oposicion');

    expect(resultado).toBe(true);
    expect(enlaceMock.download).toBe('jupiter-oposicion.ics');
    expect(clickMock).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:skyproject-ics');
  });
});

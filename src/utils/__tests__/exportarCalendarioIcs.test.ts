import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EfemerideAnual, ParametrosExportacionIcsSesion } from '../../types/astronomy';
import {
  construirContenidoIcsSecuencia,
  construirNombreArchivoIcs,
  construirNombreArchivoIcsSesion,
  descargarArchivoIcs,
  escaparTextoIcs,
  exportarSecuenciaNocturnaIcs,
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

describe('Exportador de secuencia nocturna de sesión (.ics RFC 5545)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('construye nombres de archivo coherentes con ConSidera Astro según el origen', () => {
    expect(construirNombreArchivoIcsSesion('hoja_observacion', '2026-12-30')).toBe(
      'considera-astro-sesion-2026-12-30.ics'
    );
    expect(construirNombreArchivoIcsSesion('secuencia_optimizada', '2026-12-30')).toBe(
      'considera-astro-sesion-2026-12-30-optimizada.ics'
    );
    expect(construirNombreArchivoIcsSesion('hoja_campo', '2026-12-30')).toBe(
      'considera-astro-sesion-2026-12-30-hoja-campo.ics'
    );
  });

  it('soporta cruces de medianoche (23:30→02:15 Europe/Madrid) y cambios DST (America/New_York y Europe/Madrid) con DTSTART/DTEND UTC exactos', () => {
    // 2026-12-30 23:30 CET = 22:30 UTC → 2026-12-31 02:15 CET = 01:15 UTC
    const inicioMadridMs = Date.UTC(2026, 11, 30, 22, 30, 0);
    const finMadridMs = Date.UTC(2026, 11, 31, 1, 15, 0);
    // Segundo bloque más temprano para verificar orden cronológico ascendente
    const inicioPrevioMs = Date.UTC(2026, 11, 30, 20, 0, 0);
    const finPrevioMs = Date.UTC(2026, 11, 30, 21, 30, 0);

    const resMadrid = construirContenidoIcsSecuencia(
      {
        origen: 'hoja_observacion',
        claveDiaCivil: '2026-12-30',
        zonaHorariaIana: 'Europe/Madrid',
        nombreObservatorio: 'Observatorio Peña Escabia, Castellón; España',
        latitud: 40.4168,
        longitud: -3.7038,
        bloques: [
          {
            idObjetivo: 'M42',
            nombreObjetivo: 'M42 · Gran Nebulosa de Orión; núcleo\\trapecio, brillante',
            inicioMs: inicioMadridMs,
            finMs: finMadridMs,
            constelacion: 'Orión',
            altitudMaximaGrados: 44.2,
            magnitud: 4.0,
            ocularSugerido: '25 mm · 48× · 1,4°',
            riesgoLunarEtiqueta: 'Bajo',
            notas: 'Usar filtro UHC; comprobar Trapecio, componentes A–D.',
          },
          {
            idObjetivo: 'M31',
            nombreObjetivo: 'M31 · Galaxia de Andrómeda',
            inicioMs: inicioPrevioMs,
            finMs: finPrevioMs,
            constelacion: 'Andrómeda',
            altitudMaximaGrados: 78.5,
            magnitud: 3.4,
          },
        ],
        incluirAlarmaInicio: true,
      },
      new Date('2026-12-30T18:00:00Z')
    );

    expect(resMadrid.ok).toBe(true);
    expect(resMadrid.eventosIncluidos).toBe(2);
    expect(resMadrid.omitidosPorVentanaInvalida).toBe(0);
    expect(resMadrid.nombreArchivo).toBe('considera-astro-sesion-2026-12-30.ics');

    // CRLF estricto y líneas físicas <= 75 octets UTF-8 sin partir multibyte
    expect(resMadrid.contenidoIcs.replace(/\r\n/g, '').includes('\n')).toBe(false);
    expect(resMadrid.contenidoIcs.endsWith('\r\n')).toBe(true);

    const codificador = new TextEncoder();
    const decodificador = new TextDecoder('utf-8', { fatal: true });
    for (const linea of resMadrid.contenidoIcs.split('\r\n')) {
      const bytes = codificador.encode(linea);
      expect(bytes.length).toBeLessThanOrEqual(LIMITE_OCTETS_LINEA_ICS);
      expect(decodificador.decode(bytes)).toBe(linea);
    }

    const desplegado = resMadrid.contenidoIcs.replace(/\r\n /g, '');
    expect(desplegado.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    // VALARM presente exactamente 1 vez (solo en el primer evento cronológico M31)
    expect(desplegado.match(/BEGIN:VALARM/g)).toHaveLength(1);
    expect(desplegado).toContain('TRIGGER:-PT60M\r\n');

    // Orden cronológico: M31 (20:00–21:30 UTC) aparece antes que M42 (22:30–01:15 UTC)
    const posM31 = desplegado.indexOf('DTSTART:20261230T200000Z');
    const posM42 = desplegado.indexOf('DTSTART:20261230T223000Z');
    expect(posM31).toBeGreaterThan(0);
    expect(posM42).toBeGreaterThan(posM31);
    expect(desplegado).toContain('DTEND:20261231T011500Z');

    // UIDs únicos y deterministas
    expect(desplegado).toContain(
      'UID:considera-astro-hoja-observacion-2026-12-30-m31-1@skyproject.app'
    );
    expect(desplegado).toContain(
      'UID:considera-astro-hoja-observacion-2026-12-30-m42-2@skyproject.app'
    );
    // Escapado RFC 5545 de ; , \
    expect(desplegado).toContain('Gran Nebulosa de Orión\\; núcleo\\\\trapecio\\, brillante');

    // Cambio DST primaveral en America/New_York (2026-03-08 01:30 EST = 06:30 UTC → 03:30 EDT = 07:30 UTC, 60 min reales)
    const dstNyInicioMs = Date.UTC(2026, 2, 8, 6, 30, 0);
    const dstNyFinMs = Date.UTC(2026, 2, 8, 7, 30, 0);
    const resDstNy = construirContenidoIcsSecuencia(
      {
        origen: 'secuencia_optimizada',
        claveDiaCivil: '2026-03-07',
        zonaHorariaIana: 'America/New_York',
        nombreObservatorio: 'Catskills Dark Sky',
        latitud: 42.1,
        longitud: -74.3,
        bloques: [
          {
            idObjetivo: 'M13',
            nombreObjetivo: 'M13 · Cúmulo de Hércules',
            inicioMs: dstNyInicioMs,
            finMs: dstNyFinMs,
          },
        ],
        incluirAlarmaInicio: false,
      },
      new Date('2026-03-07T23:00:00Z')
    );

    expect(resDstNy.ok).toBe(true);
    const desplegadoNy = resDstNy.contenidoIcs.replace(/\r\n /g, '');
    expect(desplegadoNy).toContain('DTSTART:20260308T063000Z');
    expect(desplegadoNy).toContain('DTEND:20260308T073000Z');
    // Sin alarma cuando incluirAlarmaInicio === false
    expect(desplegadoNy).not.toContain('BEGIN:VALARM');

    // Cambio DST europeo (2026-03-29 01:30 CET = 00:30 UTC → 03:30 CEST = 01:30 UTC)
    const resDstEu = construirContenidoIcsSecuencia({
      origen: 'hoja_campo',
      claveDiaCivil: '2026-03-28',
      zonaHorariaIana: 'Europe/Madrid',
      nombreObservatorio: 'Madrid',
      latitud: 40.4168,
      longitud: -3.7038,
      bloques: [
        {
          idObjetivo: 'M51',
          nombreObjetivo: 'M51 · Galaxia del Remolino',
          inicioMs: Date.UTC(2026, 2, 29, 0, 30, 0),
          finMs: Date.UTC(2026, 2, 29, 1, 30, 0),
        },
      ],
    });
    expect(resDstEu.ok).toBe(true);
    expect(resDstEu.contenidoIcs).toContain('DTSTART:20260329T003000Z');
    expect(resDstEu.contenidoIcs).toContain('DTEND:20260329T013000Z');
  });

  it('descarta bloques inválidos o cortos (< 10 min), reporta omitidos exactos y no dispara descarga si queda vacía', () => {
    const createObjectURL = vi.fn(() => 'blob:no-debe-llamarse');
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL: vi.fn() });

    const baseParams: Omit<ParametrosExportacionIcsSesion, 'bloques'> = {
      origen: 'hoja_observacion',
      claveDiaCivil: '2026-12-30',
      zonaHorariaIana: 'Europe/Madrid',
      nombreObservatorio: 'Madrid',
      latitud: 40.4168,
      longitud: -3.7038,
    };

    // Secuencia vacía
    const resVacia = exportarSecuenciaNocturnaIcs({ ...baseParams, bloques: [] });
    expect(resVacia.ok).toBe(false);
    expect(resVacia.contenidoIcs).toBe('');
    expect(resVacia.eventosIncluidos).toBe(0);
    expect(resVacia.omitidosPorVentanaInvalida).toBe(0);
    expect(createObjectURL).not.toHaveBeenCalled();

    // Bloques con NaN, invertidos y menores de 10 min
    const baseMs = Date.UTC(2026, 11, 30, 21, 0, 0);
    const resTodosInvalidos = exportarSecuenciaNocturnaIcs({
      ...baseParams,
      bloques: [
        { idObjetivo: 'A', nombreObjetivo: 'NaN', inicioMs: Number.NaN, finMs: baseMs + 3_600_000 },
        { idObjetivo: 'B', nombreObjetivo: 'Corto 9 min', inicioMs: baseMs, finMs: baseMs + 9 * 60_000 },
        { idObjetivo: 'C', nombreObjetivo: 'Invertido', inicioMs: baseMs + 30 * 60_000, finMs: baseMs },
      ],
    });
    expect(resTodosInvalidos.ok).toBe(false);
    expect(resTodosInvalidos.contenidoIcs).toBe('');
    expect(resTodosInvalidos.eventosIncluidos).toBe(0);
    expect(resTodosInvalidos.omitidosPorVentanaInvalida).toBe(3);
    expect(createObjectURL).not.toHaveBeenCalled();

    // Mezcla de válidos e inválidos
    const resMixta = construirContenidoIcsSecuencia({
      ...baseParams,
      bloques: [
        { idObjetivo: 'CORTO', nombreObjetivo: 'Corto', inicioMs: baseMs, finMs: baseMs + 5 * 60_000 },
        { idObjetivo: 'VALIDO', nombreObjetivo: 'M45 · Pléyades', inicioMs: baseMs, finMs: baseMs + 45 * 60_000 },
      ],
    });
    expect(resMixta.ok).toBe(true);
    expect(resMixta.eventosIncluidos).toBe(1);
    expect(resMixta.omitidosPorVentanaInvalida).toBe(1);
    expect(resMixta.mensajeEstado).toContain('1 bloque');
    expect(resMixta.mensajeEstado).toContain('1 omitido');
  });
});

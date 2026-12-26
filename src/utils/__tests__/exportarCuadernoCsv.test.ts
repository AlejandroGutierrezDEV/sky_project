import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RegistroObservacion } from '../../types/astronomy';
import {
  escaparCeldaCsv,
  exportarCuadernoCsv,
  exportarCuadernoMarkdown,
  generarCsvCuaderno,
  generarMarkdownCuaderno,
} from '../exportarSesion';

const REGISTRO_COMPLEJO: RegistroObservacion = {
  id: 'obs-csv-1',
  astroId: 'M42',
  nombreAstro: 'M42 · "Gran Nebulosa", Orión',
  categoriaAstro: 'messier',
  fechaIso: '2026-11-02T22:45:00.000Z',
  claveDiaCivil: '2026-11-02',
  timezone: 'Europe/Madrid',
  observatorioNombre: 'Sierra Nevada; Granada',
  latitud: -34.60372,
  longitud: -58.38159,
  bortle: 3,
  seeing: 5,
  equipoUsado: '=SUM(A1:A2) Newton 200',
  notas: '+CMD|"/C calc"!A0\nSegunda línea con "comillas" y coma, aquí.',
};

const REGISTRO_FORMULAS: RegistroObservacion = {
  id: 'obs-csv-2',
  astroId: 'Mars',
  nombreAstro: 'Marte',
  categoriaAstro: 'planeta',
  fechaIso: '2026-11-03T01:10:00.000Z',
  claveDiaCivil: '2026-11-03',
  timezone: 'Atlantic/Canary',
  observatorioNombre: '@Observatorio',
  latitud: 28.3,
  longitud: -16.51,
  bortle: 2,
  seeing: 4,
  equipoUsado: '-Filtro rojo #25',
  notas: 'Casquete polar nítido',
};

describe('Exportación CSV y selectiva del Cuaderno (exportarSesion.ts)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('escapa correctamente celdas CSV según RFC 4180 y protege contra inyección de fórmulas', () => {
    expect(escaparCeldaCsv('Texto simple')).toBe('Texto simple');
    expect(escaparCeldaCsv('Con, coma')).toBe('"Con, coma"');
    expect(escaparCeldaCsv('Con; punto y coma')).toBe('"Con; punto y coma"');
    expect(escaparCeldaCsv('Con "comillas"')).toBe('"Con ""comillas"""');
    expect(escaparCeldaCsv('Línea 1\nLínea 2')).toBe('"Línea 1\nLínea 2"');

    // Protección contra fórmulas en celdas de texto
    expect(escaparCeldaCsv('=1+1')).toBe("'=1+1");
    expect(escaparCeldaCsv('+SUM(A1:A5)')).toBe("'+SUM(A1:A5)");
    expect(escaparCeldaCsv('-2+3')).toBe("'-2+3");
    expect(escaparCeldaCsv('@WEBSERVICE("http://x")')).toBe(`"'@WEBSERVICE(""http://x"")"`);

    // Valores numéricos negativos legítimos NO se prefijan con comilla simple
    expect(escaparCeldaCsv(-34.60372, true)).toBe('-34.60372');
    expect(escaparCeldaCsv(-16.51)).toBe('-16.51');
  });

  it('genera CSV con BOM UTF-8, saltos CRLF, escape RFC 4180 y coordenadas negativas intactas', () => {
    const csv = generarCsvCuaderno([REGISTRO_COMPLEJO, REGISTRO_FORMULAS]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain(
      '\uFEFFFecha civil,Fecha y hora (IANA),Zona horaria,ID Astro,Astro,Categoría,Observatorio,Latitud,Longitud,Bortle,Seeing,Equipo,Notas\r\n'
    );
    expect(csv).toContain('"M42 · ""Gran Nebulosa"", Orión"');
    expect(csv).toContain('"Sierra Nevada; Granada"');
    expect(csv).toContain(',-34.60372,-58.38159,3,5,');
    expect(csv).toContain(`'=SUM(A1:A2) Newton 200`);
    expect(csv).toContain(
      `"'+CMD|""/C calc""!A0\nSegunda línea con ""comillas"" y coma, aquí."`
    );
    expect(csv).toContain(`'@Observatorio`);
    expect(csv).toContain(`'-Filtro rojo #25`);
  });

  it('evita descargar archivos vacíos cuando la lista de registros está vacía', () => {
    const createObjectURL = vi.fn(() => 'blob:vacio');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const csvVacio = generarCsvCuaderno([]);
    expect(csvVacio.startsWith('\uFEFF')).toBe(true);

    expect(exportarCuadernoCsv([])).toBe(false);
    expect(exportarCuadernoMarkdown([])).toBe(false);
    expect(createObjectURL).not.toHaveBeenCalled();
  });

  it('exporta selección filtrada en .csv y .md con nombre determinista y revocación diferida 1500 ms', () => {
    vi.useFakeTimers();

    const createObjectURL = vi.fn(() => 'blob:skyproject-cuaderno-csv');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });

    const clickMock = vi.fn();
    const enlacesCreados: Array<{ href: string; download: string; rel: string; click: () => void }> = [];
    vi.stubGlobal('document', {
      createElement: vi.fn(() => {
        const enlace = { href: '', download: '', rel: '', click: clickMock };
        enlacesCreados.push(enlace);
        return enlace;
      }),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    });
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
    });

    const okCsv = exportarCuadernoCsv([REGISTRO_COMPLEJO], {
      esSeleccionFiltrada: true,
      totalSinFiltro: 12,
      zonaHorariaIana: 'Europe/Madrid',
    });
    expect(okCsv).toBe(true);
    expect(enlacesCreados[0]?.download).toBe('skyproject-cuaderno-filtrados-2026-11-02.csv');

    const mdFiltrado = generarMarkdownCuaderno([REGISTRO_COMPLEJO], {
      esSeleccionFiltrada: true,
      totalSinFiltro: 12,
    });
    expect(mdFiltrado).toContain('**Selección filtrada:** 1 de 12 registros');

    const okMd = exportarCuadernoMarkdown([REGISTRO_COMPLEJO], {
      esSeleccionFiltrada: true,
      totalSinFiltro: 12,
      zonaHorariaIana: 'Europe/Madrid',
    });
    expect(okMd).toBe(true);
    expect(enlacesCreados[1]?.download).toBe('skyproject-cuaderno-filtrados-2026-11-02.md');

    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });
});

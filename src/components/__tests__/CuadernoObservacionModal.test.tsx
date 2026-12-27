// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
  },
}));

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  Haptics: { impact: vi.fn(async () => undefined) },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import { CLAVE_CUADERNO_OBSERVACION } from '../../hooks/useCuadernoObservacion';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';
import type { RegistroObservacion, TemaVisual } from '../../types/astronomy';
import { generarCsvCuaderno } from '../../utils/exportarSesion';
import { CuadernoObservacionModal } from '../CuadernoObservacionModal';

const REGISTROS_SEED: RegistroObservacion[] = [
  {
    id: 'reg-m31',
    astroId: 'M31',
    nombreAstro: 'M31 · Galaxia de Andrómeda',
    categoriaAstro: 'messier',
    fechaIso: '2026-10-10T22:00:00.000Z',
    claveDiaCivil: '2026-10-11',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Sierra de Gredos',
    latitud: 40.35,
    longitud: -5.22,
    bortle: 3,
    seeing: 5,
    equipoUsado: 'Newton 200/1000',
    notas: 'Banda de polvo nítida en visión lateral',
  },
  {
    id: 'reg-jup',
    astroId: 'Jupiter',
    nombreAstro: 'Júpiter',
    categoriaAstro: 'planeta',
    fechaIso: '2026-10-18T21:30:00.000Z',
    claveDiaCivil: '2026-10-18',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Teide',
    latitud: 28.3,
    longitud: -16.51,
    bortle: 2,
    seeing: 3,
    equipoUsado: 'Maksutov 127',
    notas: 'Bandas ecuatoriales bien marcadas',
  },
  {
    id: 'reg-luna',
    astroId: 'Moon',
    nombreAstro: 'Luna',
    categoriaAstro: 'luna',
    fechaIso: '2026-10-24T20:00:00.000Z',
    claveDiaCivil: '2026-10-24',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.42,
    longitud: -3.7,
    bortle: 8,
    seeing: 2,
    notas: 'Cráter Tycho brillante',
  },
];

function renderizarCuaderno(tema: TemaVisual = 'oscuro') {
  window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  window.localStorage.setItem(CLAVE_CUADERNO_OBSERVACION, JSON.stringify(REGISTROS_SEED));
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-10-25T21:00:00Z')}>
      <CuadernoObservacionModal embebido />
    </ObservatoryProvider>
  );
}

describe('CuadernoObservacionModal — filtros, búsqueda y exportación selectiva', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('filtra interactivamente por texto sin tildes, categoría, seeing y fechas, y permite limpiar filtros desde estado vacío', () => {
    renderizarCuaderno('oscuro');

    expect(screen.getByText(/3 de 3 registros/i)).toBeTruthy();

    // Búsqueda insensible a tildes
    const inputBusqueda = screen.getByLabelText(/Buscar en el historial del cuaderno/i);
    act(() => {
      fireEvent.change(inputBusqueda, { target: { value: 'andromeda' } });
    });
    expect(screen.getByText(/1 de 3 registros/i)).toBeTruthy();
    expect(screen.getByText('M31 · Galaxia de Andrómeda')).toBeTruthy();

    // Botón limpiar búsqueda de texto
    const btnLimpiarBusqueda = screen.getByRole('button', {
      name: /Limpiar búsqueda de texto/i,
    });
    act(() => {
      fireEvent.click(btnLimpiarBusqueda);
    });
    expect(screen.getByText(/3 de 3 registros/i)).toBeTruthy();

    // Filtro por seeing mínimo >= 4
    const selectSeeing = screen.getByLabelText(/Seeing mínimo/i);
    act(() => {
      fireEvent.change(selectSeeing, { target: { value: '4' } });
    });
    expect(screen.getByText(/1 de 3 registros/i)).toBeTruthy();

    // Combinar con categoría Planetas → 0 resultados y botones de exportación deshabilitados
    const chipPlanetas = screen.getByRole('button', { name: 'Planetas' });
    act(() => {
      fireEvent.click(chipPlanetas);
    });
    expect(screen.getByText(/0 de 3 registros/i)).toBeTruthy();
    expect(
      screen.getByText(/No hay registros que coincidan con los filtros seleccionados/i)
    ).toBeTruthy();

    const btnMd = screen.getByRole('button', { name: /Exportar \.md/i }) as HTMLButtonElement;
    const btnCsv = screen.getByRole('button', { name: /Exportar \.csv/i }) as HTMLButtonElement;
    expect(btnMd.disabled).toBe(true);
    expect(btnCsv.disabled).toBe(true);

    // Limpiar filtros restaura todos los registros
    const botonesLimpiar = screen.getAllByRole('button', { name: /Limpiar filtros/i });
    expect(botonesLimpiar.length).toBeGreaterThanOrEqual(1);
    expect(botonesLimpiar[0]?.className).toContain('min-h-11');
    act(() => {
      fireEvent.click(botonesLimpiar[0]!);
    });
    expect(screen.getByText(/3 de 3 registros/i)).toBeTruthy();
    expect(btnMd.disabled).toBe(false);
    expect(btnCsv.disabled).toBe(false);
  }, 15000);

  it('muestra aviso inline accesible cuando el rango de fechas está invertido', () => {
    renderizarCuaderno('oscuro');

    const inputDesde = screen.getByLabelText(/Desde \(fecha local\)/i);
    const inputHasta = screen.getByLabelText(/Hasta \(fecha local\)/i);

    act(() => {
      fireEvent.change(inputDesde, { target: { value: '2026-10-24' } });
      fireEvent.change(inputHasta, { target: { value: '2026-10-10' } });
    });

    expect(screen.getByText(/es posterior a «Hasta»/i)).toBeTruthy();
    expect(screen.getByText(/0 de 3 registros/i)).toBeTruthy();
  });

  it('exporta la selección filtrada en CSV y Markdown mostrando confirmación inline accesible', () => {
    const createObjectURL = vi.fn(() => 'blob:test-cuaderno');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    renderizarCuaderno('oscuro');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Messier' }));
    });
    expect(screen.getByText(/1 de 3 registros/i)).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Exportar \.csv/i }));
    });
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Exportado 1 registro filtrado en formato CSV/i)).toBeTruthy();

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Exportar \.md/i }));
    });
    expect(createObjectURL).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/Exportado 1 registro filtrado en formato Markdown/i)).toBeTruthy();
  });

  it.each<TemaVisual>(['oscuro', 'claro', 'rojo'])(
    'renderiza los controles de filtro, estadísticas, exportación e importación con áreas táctiles min-h-11 en tema %s',
    (tema) => {
      renderizarCuaderno(tema);

      const inputBusqueda = screen.getByLabelText(/Buscar en el historial del cuaderno/i);
      const selectSeeing = screen.getByLabelText(/Seeing mínimo/i);
      const btnCsv = screen.getByRole('button', { name: /Exportar \.csv/i });
      const btnImportar = screen.getByRole('button', { name: /Importar \.csv/i });

      expect(inputBusqueda.className).toContain('min-h-11');
      expect(selectSeeing.className).toContain('min-h-11');
      expect(btnCsv.className).toContain('min-h-11');
      expect(btnImportar.className).toContain('min-h-11');
      expect(screen.getByRole('region', { name: /Estadísticas del cuaderno/i })).toBeTruthy();
    }
  );

  it('sella completamente estadísticas, barras de categoría, filtros e importación en negro y rojo cuando tema="rojo"', async () => {
    const { container } = renderizarCuaderno('rojo');

    const patronColorNoRojo =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|teal-|emerald-|green-|amber-|yellow-|slate-|indigo-|violet-|rose-)/;

    expect(container.innerHTML).not.toMatch(patronColorNoRojo);

    // Activar un filtro para mostrar los botones de ámbito (Total / Filtrados) y comprobar sellado
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Messier' }));
    });
    expect(container.innerHTML).not.toMatch(patronColorNoRojo);

    // Simular importación inválida para verificar también el banner de alerta en modo rojo
    const inputArchivo = screen.getByLabelText(
      /Seleccionar archivo CSV para importar al cuaderno/i
    ) as HTMLInputElement;
    const archivoInvalido = new File(['ColumnaA,ColumnaB\n1,2'], 'invalido.csv', {
      type: 'text/csv',
    });

    await act(async () => {
      fireEvent.change(inputArchivo, { target: { files: [archivoInvalido] } });
    });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(patronColorNoRojo);
  });

  it('muestra KPIs de estadísticas, barras de distribución por categoría y permite alternar entre total y vista filtrada', async () => {
    renderizarCuaderno('oscuro');

    const seccionStats = screen.getByRole('region', { name: /Estadísticas del cuaderno/i });
    expect(seccionStats.textContent).toContain('Total en bitácora');
    expect(seccionStats.textContent).toContain('Registros');
    expect(seccionStats.textContent).toContain('Noches');
    expect(seccionStats.textContent).toContain('Seeing medio');
    expect(seccionStats.textContent).toContain('3.3/5');
    expect(seccionStats.textContent).toContain('Distribución por categoría');

    // Al activar un filtro aparecen los botones Total / Filtrados
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Messier' }));
    });

    const btnFiltrados = screen.getByRole('button', { name: /Filtrados \(1\)/i });
    expect(btnFiltrados.className).toContain('min-h-11');

    act(() => {
      fireEvent.click(btnFiltrados);
    });
    expect(seccionStats.textContent).toContain('Vista filtrada');
    expect(seccionStats.textContent).toContain('1 · 100.0%');
    await waitFor(() => {
      expect(seccionStats.textContent).toContain('5.0/5');
    });
  });

  it('importa registros desde un archivo CSV validado y muestra resumen inline con importados y duplicados', async () => {
    renderizarCuaderno('oscuro');

    const registroNuevo: RegistroObservacion = {
      id: 'reg-saturno',
      astroId: 'Saturn',
      nombreAstro: 'Saturno',
      categoriaAstro: 'planeta',
      fechaIso: '2026-10-25T21:15:00.000Z',
      claveDiaCivil: '2026-10-25',
      timezone: 'Europe/Madrid',
      observatorioNombre: 'Sierra de Gredos',
      latitud: 40.35,
      longitud: -5.22,
      bortle: 3,
      seeing: 4,
      equipoUsado: 'Newton 200/1000',
      notas: 'División de Cassini visible',
    };

    // Incluye 1 registro nuevo + 1 registro duplicado de REGISTROS_SEED
    const csvContenido = generarCsvCuaderno([registroNuevo, REGISTROS_SEED[0]]);
    const archivoCsv = new File([csvContenido], 'cuaderno-import.csv', {
      type: 'text/csv;charset=utf-8',
    });

    const inputArchivo = screen.getByLabelText(
      /Seleccionar archivo CSV para importar al cuaderno/i
    ) as HTMLInputElement;

    await act(async () => {
      fireEvent.change(inputArchivo, { target: { files: [archivoCsv] } });
    });

    expect(screen.getByText(/Importados 1 registro · 1 duplicado omitido/i)).toBeTruthy();
    expect(screen.getByText(/4 de 4 registros/i)).toBeTruthy();
    expect(screen.getByText('División de Cassini visible')).toBeTruthy();

    // Importación de archivo CSV con cabecera incompatible muestra alerta inline (cero dialogs nativos)
    const archivoInvalido = new File(['ColumnaA,ColumnaB\n1,2'], 'invalido.csv', {
      type: 'text/csv',
    });

    await act(async () => {
      fireEvent.change(inputArchivo, { target: { files: [archivoInvalido] } });
    });

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/Cabecera CSV incompatible/i)).toBeTruthy();
  });
});

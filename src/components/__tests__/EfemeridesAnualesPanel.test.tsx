// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

import { ObservatoryProvider, useObservatorio } from '../../context/ObservatoryContext';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';
import { limpiarCacheEfemeridesAnuales } from '../../utils/astronomia/efemeridesAnuales';
import { EfemeridesAnualesPanel } from '../EfemeridesAnualesPanel';
import { SeccionHerramientas } from '../secciones/SeccionHerramientas';

function SondaObservatorio() {
  const { seccionActiva, fechaSeleccionada, astroSeleccionadoId, timeLapseActivo } =
    useObservatorio();
  return (
    <div data-testid="sonda-observatorio">
      <span data-testid="sonda-seccion">{seccionActiva}</span>
      <span data-testid="sonda-fecha">{fechaSeleccionada.toISOString()}</span>
      <span data-testid="sonda-astro">{astroSeleccionadoId ?? 'ninguno'}</span>
      <span data-testid="sonda-timelapse">{String(timeLapseActivo)}</span>
    </div>
  );
}

describe('EfemeridesAnualesPanel e integración en SeccionHerramientas', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: vi.fn(),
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

  it('filtra por categoría y mes mostrando avisos accesibles role="status" al exportar .ics con o sin eventos', () => {
    const createObjectURL = vi.fn(() => 'blob:test-ics');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(window.URL, 'createObjectURL', {
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(window.URL, 'revokeObjectURL', {
      writable: true,
      value: revokeObjectURL,
    });
    const clickAnchor = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    window.localStorage.setItem(CLAVE_TEMA_STORAGE, 'oscuro');

    render(
      <ObservatoryProvider fechaInicial={new Date('2026-01-01T12:00:00Z')}>
        <EfemeridesAnualesPanel />
      </ObservatoryProvider>
    );

    expect(
      screen.getByRole('heading', {
        name: /Efemérides Anuales, Eclipses y Calendario \.ics/i,
      })
    ).toBeTruthy();

    // Filtrar por Eclipses (acota el DOM a los eclipses del año)
    const barraCategorias = screen.getByRole('tablist', {
      name: /Filtrar efemérides por categoría/i,
    });
    fireEvent.click(within(barraCategorias).getByRole('tab', { name: /^Eclipses$/i }));

    // Exportar vista filtrada (.ics) con eclipses disponibles
    fireEvent.click(screen.getByRole('button', { name: /Exportar vista \(\.ics\)/i }));
    const avisoExito = screen.getByRole('status');
    expect(avisoExito.textContent).toMatch(/Calendario \.ics exportado con \d+ efeméride/i);
    expect(clickAnchor).toHaveBeenCalledTimes(1);

    // Seleccionar un mes sin eclipses (2026-04) para verificar aviso inline sin descarga rota
    const selectorMes = screen.getByRole('combobox', { name: /Filtrar por mes/i });
    fireEvent.change(selectorMes, { target: { value: '2026-04' } });

    fireEvent.click(screen.getByRole('button', { name: /Exportar vista \(\.ics\)/i }));
    const avisos = screen.getAllByRole('status');
    expect(
      avisos.some((nodo) =>
        nodo.textContent?.includes(
          'No hay efemérides que coincidan con los filtros actuales'
        )
      )
    ).toBe(true);
    expect(clickAnchor).toHaveBeenCalledTimes(1);
  }, 20_000);

  it('filtra por visibilidad local y despliega/cierra el SimuladorEclipses inline', async () => {
    limpiarCacheEfemeridesAnuales();
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-01-01T12:00:00Z')}>
        <EfemeridesAnualesPanel />
      </ObservatoryProvider>
    );

    const barraCategorias = screen.getByRole('tablist', {
      name: /Filtrar efemérides por categoría/i,
    });
    fireEvent.click(within(barraCategorias).getByRole('tab', { name: /^Eclipses$/i }));

    const botonSoloVisibles = screen.getByRole('button', { name: /Solo visibles aquí/i });
    expect(botonSoloVisibles.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(botonSoloVisibles);
    expect(botonSoloVisibles.getAttribute('aria-pressed')).toBe('true');

    const botonesSimular = screen.getAllByRole('button', { name: /Simular eclipse/i });
    expect(botonesSimular.length).toBeGreaterThan(0);
    fireEvent.click(botonesSimular[0]);

    expect(
      await screen.findByRole(
        'slider',
        { name: /Línea de tiempo del eclipse/i },
        { timeout: 10_000 }
      )
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Cerrar simulador/i }));
    expect(
      screen.queryByRole('slider', { name: /Línea de tiempo del eclipse/i })
    ).toBeNull();
  }, 20_000);

  it('sincroniza la fecha exacta, pausa Time-Lapse y navega a "cielo" al pulsar "Ver en Bóveda"', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-01-01T12:00:00Z')}>
        <SondaObservatorio />
        <EfemeridesAnualesPanel />
      </ObservatoryProvider>
    );

    // Filtramos por Planetas para localizar la Oposición de Júpiter
    const barraCategorias = screen.getByRole('tablist', {
      name: /Filtrar efemérides por categoría/i,
    });
    fireEvent.click(within(barraCategorias).getByRole('tab', { name: /^Planetas$/i }));

    const tarjetaJupiter = screen
      .getAllByRole('article')
      .find((art) => art.textContent?.includes('Oposición de Júpiter'));
    expect(tarjetaJupiter).toBeDefined();
    if (!tarjetaJupiter) return;

    act(() => {
      fireEvent.click(within(tarjetaJupiter).getByRole('button', { name: /Ver en Bóveda/i }));
    });

    expect(screen.getByTestId('sonda-seccion').textContent).toBe('cielo');
    expect(screen.getByTestId('sonda-astro').textContent).toBe('Jupiter');
    expect(screen.getByTestId('sonda-timelapse').textContent).toBe('false');
    expect(screen.getByTestId('sonda-fecha').textContent?.startsWith('2026-01-10')).toBe(
      true
    );
  }, 15_000);

  it('integra la pestaña "Efemérides" en SeccionHerramientas manteniendo SelectorSubpanel contenido para 360–390 px', async () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-01-01T12:00:00Z')}>
        <SeccionHerramientas
          totalRegistrosCuaderno={3}
          sesionMeteorosActiva={false}
          totalMeteorosSesion={0}
        />
      </ObservatoryProvider>
    );

    const tablistHerramientas = screen.getByRole('tablist', {
      name: /Herramientas de equipo y campo/i,
    });
    // Verifica contención responsiva horizontal (max-w-full overflow-x-auto y etiquetas completas sin recortar)
    expect(tablistHerramientas.className).toContain('max-w-full');
    expect(tablistHerramientas.className).toContain('overflow-x-auto');

    const tabEfemerides = within(tablistHerramientas).getByRole('tab', {
      name: /^Efemérides$/i,
    });
    expect(tabEfemerides.textContent).toBe('Efemérides');

    fireEvent.click(tabEfemerides);
    expect(tabEfemerides.getAttribute('aria-selected')).toBe('true');

    expect(
      await screen.findByRole(
        'heading',
        { name: /Efemérides Anuales, Eclipses y Calendario \.ics/i },
        { timeout: 10_000 }
      )
    ).toBeTruthy();
  }, 15_000);
});

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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
  ImpactStyle: {
    Heavy: 'HEAVY',
    Medium: 'MEDIUM',
    Light: 'LIGHT',
  },
  Haptics: {
    impact: vi.fn(async () => undefined),
  },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { App } from '../../App';
import { ObservatoryProvider } from '../../context/ObservatoryContext';

function obtenerBarraEscritorio(): HTMLElement {
  const navPrincipal = screen.getByRole('navigation', { name: 'Navegación principal' });
  return within(navPrincipal).getByRole('tablist', { name: 'Secciones de ConSidera Astro' });
}

describe('Navegación por secciones, atajos 1–4 y acciones cruzadas', () => {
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

    Object.defineProperty(window, 'scrollTo', {
      writable: true,
      value: vi.fn(),
    });

    // JSDOM no implementa Canvas 2D; evitamos avisos al montar SkyMap y StarfieldBackground
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => null),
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
    vi.unstubAllGlobals();
  });

  it('permite cambiar entre las 4 secciones desde el Navbar y desmonta las vistas inactivas', async () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <App />
      </ObservatoryProvider>
    );

    const barraTabs = obtenerBarraEscritorio();
    const tabCielo = within(barraTabs).getByRole('tab', { name: /Cielo en Vivo/i });
    const tabExplorar = within(barraTabs).getByRole('tab', { name: /Explorar/i });
    const tabHerramientas = within(barraTabs).getByRole('tab', { name: /Herramientas/i });
    const tabGuia = within(barraTabs).getByRole('tab', { name: /Guía/i });

    // Estado inicial: Cielo en Vivo
    expect(tabCielo.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: /Bóveda Celeste/i })).toBeTruthy();

    // Ir a Explorar
    fireEvent.click(tabExplorar);
    expect(tabExplorar.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('heading', { name: /Bóveda Celeste/i })).toBeNull();
    expect(screen.getByRole('heading', { name: /Destacados de hoy/i })).toBeTruthy();

    // Ir a Herramientas
    fireEvent.click(tabHerramientas);
    expect(tabHerramientas.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('heading', { name: /Destacados de hoy/i })).toBeNull();
    expect(
      screen.getByRole('tablist', { name: /Herramientas de equipo y campo/i })
    ).toBeTruthy();

    // Ir a Guía
    fireEvent.click(tabGuia);
    expect(tabGuia.getAttribute('aria-selected')).toBe('true');
    expect(
      screen.queryByRole('tablist', { name: /Herramientas de equipo y campo/i })
    ).toBeNull();
    expect(
      await screen.findByRole('button', { name: /Volver/i }, { timeout: 10_000 })
    ).toBeTruthy();

    // Volver a Cielo en Vivo
    fireEvent.click(tabCielo);
    expect(tabCielo.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: /Bóveda Celeste/i })).toBeTruthy();
  }, 15_000);

  it('cambia de sección con atajos de teclado 1–4 e ignora pulsaciones dentro de un <input>', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <App />
      </ObservatoryProvider>
    );

    const barraTabs = obtenerBarraEscritorio();
    const tabCielo = within(barraTabs).getByRole('tab', { name: /Cielo en Vivo/i });
    const tabExplorar = within(barraTabs).getByRole('tab', { name: /Explorar/i });
    const tabHerramientas = within(barraTabs).getByRole('tab', { name: /Herramientas/i });
    const tabGuia = within(barraTabs).getByRole('tab', { name: /Guía/i });

    // Pulsación dentro del buscador (<input>) NO debe cambiar de sección
    const inputBuscador = screen.getByRole('combobox', {
      name: /Buscar astro en el catálogo/i,
    });
    inputBuscador.focus();
    fireEvent.keyDown(inputBuscador, { key: '2' });
    fireEvent.keyDown(inputBuscador, { key: '3' });
    fireEvent.keyDown(inputBuscador, { key: '4' });
    expect(tabCielo.getAttribute('aria-selected')).toBe('true');
    expect(tabExplorar.getAttribute('aria-selected')).toBe('false');

    // Pulsaciones fuera de campos de texto sí navegan entre secciones 1–4
    fireEvent.keyDown(document.body, { key: '2' });
    expect(tabExplorar.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(document.body, { key: '3' });
    expect(tabHerramientas.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(document.body, { key: '4' });
    expect(tabGuia.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(document.body, { key: '1' });
    expect(tabCielo.getAttribute('aria-selected')).toBe('true');
  });

  it('cambia automáticamente a la sección "cielo" al pulsar "Ver en mapa" desde un evento', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <App />
      </ObservatoryProvider>
    );

    const barraTabs = obtenerBarraEscritorio();
    const tabCielo = within(barraTabs).getByRole('tab', { name: /Cielo en Vivo/i });
    const tabExplorar = within(barraTabs).getByRole('tab', { name: /Explorar/i });

    // Navegamos a Explorar, donde EventsPanel muestra los próximos eventos celestes
    fireEvent.click(tabExplorar);
    expect(tabExplorar.getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByRole('heading', { name: /Bóveda Celeste/i })).toBeNull();

    // Pulsamos el primer botón "Ver en mapa" de un evento
    const botonesVerEnMapa = screen.getAllByRole('button', { name: /en el mapa celeste/i });
    const botonEvento = botonesVerEnMapa.find((boton) =>
      boton.textContent?.includes('Ver en mapa')
    );
    expect(botonEvento).toBeDefined();
    if (botonEvento) {
      fireEvent.click(botonEvento);
    }

    // Debe haber saltado automáticamente a la sección 'cielo' con el mapa montado
    expect(tabCielo.getAttribute('aria-selected')).toBe('true');
    expect(tabExplorar.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('heading', { name: /Bóveda Celeste/i })).toBeTruthy();
  });

  it('alterna los subpaneles internos de Cielo en Vivo y Herramientas montando solo el activo', async () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <App />
      </ObservatoryProvider>
    );

    // Subpaneles de Cielo en Vivo
    const tabsCielo = screen.getByRole('tablist', { name: /Subpaneles de Cielo en Vivo/i });
    fireEvent.click(within(tabsCielo).getByRole('tab', { name: /Sistema Solar/i }));
    expect(screen.getByRole('heading', { name: /Sistema Solar y Luna/i })).toBeTruthy();

    fireEvent.click(within(tabsCielo).getByRole('tab', { name: /Eventos/i }));
    expect(screen.getByRole('heading', { name: /Próximos Eventos Celestes/i })).toBeTruthy();

    // Subpaneles de Herramientas
    fireEvent.keyDown(document.body, { key: '3' });
    const tabsHerramientas = screen.getByRole('tablist', {
      name: /Herramientas de equipo y campo/i,
    });

    fireEvent.click(within(tabsHerramientas).getByRole('tab', { name: /Meteoros/i }));
    expect(
      await screen.findByRole(
        'heading',
        { name: /Contador de Meteoros en Vivo/i },
        { timeout: 10_000 }
      )
    ).toBeTruthy();

    fireEvent.click(within(tabsHerramientas).getByRole('tab', { name: /Cuaderno/i }));
    expect(
      await screen.findByRole(
        'heading',
        { name: /Cuaderno de Campo Astronómico/i },
        { timeout: 10_000 }
      )
    ).toBeTruthy();
  }, 25_000);

  it('simplifica el Navbar sin "Consola Orbital", alterna tema en ciclo nocturno seguro (oscuro → rojo → claro) y expone botones independientes en móvil', () => {
    const scrollToSpy = vi.mocked(window.scrollTo);
    scrollToSpy.mockClear();

    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <App />
      </ObservatoryProvider>
    );

    const navPrincipal = screen.getByRole('navigation', { name: 'Navegación principal' });
    expect(within(navPrincipal).queryByText(/Consola Orbital/i)).toBeNull();
    expect(within(navPrincipal).queryByText(/Sky\s?Project/i)).toBeNull();
    expect(within(navPrincipal).getByText('ConSidera Astro')).toBeTruthy();

    // Pulsar la marca ConSidera Astro estando ya en "cielo" hace scroll suave al inicio
    const botonMarca = within(navPrincipal).getByRole('button', { name: /ConSidera Astro/i });
    expect(botonMarca.className).toContain('min-h-11');
    fireEvent.click(botonMarca);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    // Botón cíclico seguro de tema: oscuro → rojo → claro → oscuro (evita destello claro)
    const botonTema = within(navPrincipal).getByRole('button', { name: /Tema visual:/i });
    expect(botonTema.getAttribute('aria-label')).toContain('Tema visual: Oscuro');
    expect(botonTema.getAttribute('aria-label')).toContain('Siguiente: Filtro Rojo');
    expect(botonTema.getAttribute('title')).toContain('Siguiente: Filtro Rojo');

    fireEvent.click(botonTema);
    expect(botonTema.getAttribute('aria-label')).toContain('Tema visual: Filtro Rojo');
    expect(botonTema.getAttribute('aria-label')).toContain('Siguiente: Claro');

    fireEvent.click(botonTema);
    expect(botonTema.getAttribute('aria-label')).toContain('Tema visual: Claro');
    expect(botonTema.getAttribute('aria-label')).toContain('Siguiente: Oscuro');

    fireEvent.click(botonTema);
    expect(botonTema.getAttribute('aria-label')).toContain('Tema visual: Oscuro');

    // En móvil, los 3 temas se ofrecen como botones independientes con área táctil min-h-11
    const botonMenuMovil = within(navPrincipal).getByRole('button', {
      name: /Abrir menú de ajustes y tema/i,
    });
    fireEvent.click(botonMenuMovil);

    const grupoTemaMovil = within(navPrincipal).getByRole('group', { name: 'Tema visual' });
    const botonesMovil = within(grupoTemaMovil).getAllByRole('button');
    expect(botonesMovil).toHaveLength(3);
    for (const boton of botonesMovil) {
      expect(boton.className).toContain('min-h-11');
    }
  });
});

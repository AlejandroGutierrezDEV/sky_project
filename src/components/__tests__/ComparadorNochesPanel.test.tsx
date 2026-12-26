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
import type { ObjetivoPlanificado, Ubicacion, UbicacionFavorita } from '../../types/astronomy';
import { ComparadorNochesPanel } from '../planificador/ComparadorNochesPanel';
import { PlanificadorSesionModal } from '../PlanificadorSesionModal';

const UBICACION_MADRID: Ubicacion = {
  nombre: 'Madrid',
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  bortle: 6,
  timezone: 'Europe/Madrid',
};

const FAVORITOS_DOS: readonly UbicacionFavorita[] = [
  {
    id: 'fav-madrid',
    nombre: 'Madrid',
    latitud: 40.4168,
    longitud: -3.7038,
    altitud: 650,
    bortle: 7,
    timezone: 'Europe/Madrid',
  },
  {
    id: 'fav-atacama',
    nombre: 'Atacama',
    latitud: -24.6272,
    longitud: -70.4042,
    altitud: 2635,
    bortle: 2,
    timezone: 'America/Santiago',
  },
];

const OBJETIVOS_MOCK: readonly ObjetivoPlanificado[] = [
  {
    id: 'messier-M42',
    codigo: 'M42',
    nombre: 'Nebulosa de Orión',
    categoria: 'messier',
    magnitud: 4.0,
    constelacion: 'Orión',
    raHoras: 5.5881,
    decGrados: -5.3911,
    observado: false,
    horaCulminacion: new Date('2026-12-09T23:45:00Z'),
    altitudMaximaGrados: 44.2,
    estadoVisibilidad: 'optimo_noche',
    etiquetaHoraria: '00:45 (Alt. máx 44°)',
  },
];

describe('ComparadorNochesPanel e integración en PlanificadorSesionModal', () => {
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

  it('alterna entre "Dos noches" y "Dos observatorios" y muestra aviso role="status" con < 2 favoritos', () => {
    render(
      <ComparadorNochesPanel
        tema="oscuro"
        objetivos={OBJETIVOS_MOCK}
        ubicacionActual={UBICACION_MADRID}
        claveDiaCivilActual="2026-12-09"
        favoritos={[FAVORITOS_DOS[0]]}
      />
    );

    const tablist = screen.getByRole('tablist', {
      name: /Modo de comparación del planificador/i,
    });
    const tabNoches = within(tablist).getByRole('tab', { name: /Dos noches/i });
    const tabObservatorios = within(tablist).getByRole('tab', {
      name: /Dos observatorios/i,
    });

    expect(tabNoches.getAttribute('aria-selected')).toBe('true');

    // En modo dos noches hay un veredicto accesible con role="status"
    const veredictoInicial = screen.getByRole('status');
    expect(veredictoInicial.textContent?.length).toBeGreaterThan(10);

    // Al cambiar a dos observatorios con solo 1 favorito, muestra estado informativo claro
    fireEvent.click(tabObservatorios);
    expect(tabObservatorios.getAttribute('aria-selected')).toBe('true');

    const avisoFavoritos = screen.getByRole('status');
    expect(avisoFavoritos.textContent).toMatch(
      /Necesitas al menos dos observatorios guardados en favoritos/i
    );

    // Permite volver a Dos noches desde el botón de ayuda
    fireEvent.click(screen.getByRole('button', { name: /Comparar dos noches/i }));
    expect(tabNoches.getAttribute('aria-selected')).toBe('true');
  });

  it('permite comparar dos observatorios favoritos, aplicar el escenario recomendado y exportar Markdown', () => {
    const onAplicarEscenario = vi.fn();
    const createObjectURL = vi.fn(() => 'blob:test-comparativa');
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

    render(
      <ComparadorNochesPanel
        tema="rojo"
        objetivos={OBJETIVOS_MOCK}
        ubicacionActual={UBICACION_MADRID}
        claveDiaCivilActual="2026-12-09"
        favoritos={FAVORITOS_DOS}
        onAplicarEscenario={onAplicarEscenario}
      />
    );

    const tablist = screen.getByRole('tablist', {
      name: /Modo de comparación del planificador/i,
    });
    fireEvent.click(within(tablist).getByRole('tab', { name: /Dos observatorios/i }));

    expect(screen.getByLabelText(/Observatorio A/i)).toBeTruthy();
    expect(screen.getByLabelText(/Observatorio B/i)).toBeTruthy();

    // Veredicto accesible
    const avisos = screen.getAllByRole('status');
    expect(avisos.some((nodo) => /Atacama|Madrid|Empate/i.test(nodo.textContent ?? ''))).toBe(
      true
    );

    const botonAplicar = screen.queryByRole('button', {
      name: /Aplicar escenario recomendado al plan/i,
    });
    if (botonAplicar) {
      fireEvent.click(botonAplicar);
      expect(onAplicarEscenario).toHaveBeenCalledTimes(1);
    }

    fireEvent.click(screen.getByRole('button', { name: /Exportar comparativa \(\.md\)/i }));
    expect(clickAnchor).toHaveBeenCalledTimes(1);
    expect(
      screen
        .getAllByRole('status')
        .some((nodo) => /Comparativa exportada en formato Markdown/i.test(nodo.textContent ?? ''))
    ).toBe(true);
  });

  it('integra la pestaña "Comparar noches / lugares" dentro de PlanificadorSesionModal', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-09T20:00:00Z')}>
        <PlanificadorSesionModal embebido />
      </ObservatoryProvider>
    );

    const tablistVistas = screen.getByRole('tablist', {
      name: /Vistas del planificador de sesión nocturna/i,
    });
    const tabComparador = within(tablistVistas).getByRole('tab', {
      name: /Comparar noches \/ lugares/i,
    });

    fireEvent.click(tabComparador);
    expect(tabComparador.getAttribute('aria-selected')).toBe('true');
    expect(
      screen.getByRole('heading', { name: /Comparador de escenarios/i })
    ).toBeTruthy();
    expect(
      screen.getByText(/Añade objetivos al plan para comparar ventanas óptimas/i)
    ).toBeTruthy();
  });
});

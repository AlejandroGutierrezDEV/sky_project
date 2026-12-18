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

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CLAVE_CUADERNO_OBSERVACION } from '../../hooks/useCuadernoObservacion';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';
import type { RegistroObservacion, TemaVisual } from '../../types/astronomy';
import { CuadernoObservacionModal } from '../CuadernoObservacionModal';
import { MaratonMessierPanel } from '../MaratonMessierPanel';

function crearRegistroMessier(id: string, astroId: string, nombreAstro: string): RegistroObservacion {
  return {
    id,
    astroId,
    nombreAstro,
    categoriaAstro: 'messier',
    fechaIso: '2026-03-21T22:15:00.000Z',
    claveDiaCivil: '2026-03-21',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.4168,
    longitud: -3.7038,
    bortle: 5,
    seeing: 4,
    notas: 'Registro de prueba',
  };
}

function renderizarConTema(tema: TemaVisual, nodo: React.ReactNode) {
  window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-03-21T22:00:00Z')}>
      {nodo}
    </ObservatoryProvider>
  );
}

describe('MaratonMessierPanel e integración con CuadernoObservacionModal', () => {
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

  it('filtra entre Todos, Pendientes y Observados manteniendo atributos ARIA y progreso real', () => {
    window.localStorage.setItem(
      CLAVE_CUADERNO_OBSERVACION,
      JSON.stringify([
        crearRegistroMessier('reg-1', 'm 31', 'M31 · Galaxia de Andrómeda'),
        crearRegistroMessier('reg-2', 'M42', 'M42 · Nebulosa de Orión'),
      ])
    );

    renderizarConTema('oscuro', <MaratonMessierPanel />);

    const barraProgreso = screen.getByRole('progressbar', {
      name: /Progreso global del Maratón Messier/i,
    });
    expect(barraProgreso.getAttribute('aria-valuenow')).toBe('2');
    expect(barraProgreso.getAttribute('aria-valuemax')).toBe('110');

    const tablist = screen.getByRole('tablist', {
      name: /Filtrar objetos Messier por estado/i,
    });
    const tabTodos = within(tablist).getByRole('tab', { name: /Todos/i });
    const tabPendientes = within(tablist).getByRole('tab', { name: /Pendientes/i });
    const tabObservados = within(tablist).getByRole('tab', { name: /Observados/i });

    expect(tabTodos.getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByRole('listitem')).toHaveLength(110);

    act(() => {
      fireEvent.click(tabObservados);
    });
    expect(tabObservados.getAttribute('aria-selected')).toBe('true');
    expect(tabTodos.getAttribute('aria-selected')).toBe('false');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(/M31 · Galaxia de Andrómeda/i)).toBeTruthy();
    expect(screen.getByText(/M42 · Nebulosa de Orión/i)).toBeTruthy();

    act(() => {
      fireEvent.click(tabPendientes);
    });
    expect(tabPendientes.getAttribute('aria-selected')).toBe('true');
    expect(screen.getAllByRole('listitem')).toHaveLength(108);
  });

  it('muestra el estado de Maratón completado (110/110) sin errores cuando todos están observados', () => {
    const registrosCompletos = CATALOGO_MESSIER.map((obj, idx) =>
      crearRegistroMessier(`reg-${idx}`, obj.id, `${obj.id} · ${obj.nombreComun ?? obj.nombreNGC}`)
    );
    window.localStorage.setItem(CLAVE_CUADERNO_OBSERVACION, JSON.stringify(registrosCompletos));

    renderizarConTema('rojo', <MaratonMessierPanel />);

    expect(screen.getByText(/¡Maratón Messier completado! \(110 \/ 110\)/i)).toBeTruthy();
    const barraProgreso = screen.getByRole('progressbar', {
      name: /Progreso global del Maratón Messier/i,
    });
    expect(barraProgreso.getAttribute('aria-valuenow')).toBe('110');
  });

  it('se integra en CuadernoObservacionModal y permite pre-rellenar el formulario desde el Maratón', () => {
    renderizarConTema('oscuro', <CuadernoObservacionModal embebido />);

    const tabMaraton = screen.getByRole('tab', { name: /Maratón Messier/i });
    act(() => {
      fireEvent.click(tabMaraton);
    });

    expect(tabMaraton.getAttribute('aria-selected')).toBe('true');

    const buscador = screen.getByLabelText(/Buscar objeto Messier por código o nombre/i);
    act(() => {
      fireEvent.change(buscador, { target: { value: 'M42' } });
    });

    const botonAnotarM42 = screen.getAllByRole('button', {
      name: /Anotar M42 · Nebulosa de Orión en el cuaderno de campo/i,
    })[0];
    expect(botonAnotarM42).toBeTruthy();

    act(() => {
      fireEvent.click(botonAnotarM42);
    });

    // Vuelve a la pestaña de Bitácora con M42 seleccionado en el formulario
    const tabBitacora = screen.getByRole('tab', { name: /Bitácora/i });
    expect(tabBitacora.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/M42 · Nebulosa de Orión/i)).toBeTruthy();
  });
});

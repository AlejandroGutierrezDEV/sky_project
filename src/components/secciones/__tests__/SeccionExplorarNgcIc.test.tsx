// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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

import { ObservatoryProvider, useObservatorio } from '../../../context/ObservatoryContext';
import { CATALOGO_NGC_IC_CURADO } from '../../../data/ngcIcCurado';
import { CLAVE_CUADERNO_OBSERVACION } from '../../../hooks/useCuadernoObservacion';
import type { RegistroObservacion } from '../../../types/astronomy';
import { CuadernoObservacionModal } from '../../CuadernoObservacionModal';
import { SeccionExplorar } from '../SeccionExplorar';

function BancoPruebasExplorarYCuaderno() {
  const { cuadernoAbierto, contextoInicialCuaderno } = useObservatorio();
  return (
    <>
      <SeccionExplorar />
      {cuadernoAbierto && (
        <CuadernoObservacionModal
          contextoInicial={contextoInicialCuaderno ?? undefined}
        />
      )}
    </>
  );
}

const REGISTRO_NGC_7000: RegistroObservacion = {
  id: 'reg-ngc7000',
  astroId: 'NGC 7000',
  nombreAstro: 'NGC 7000 · Nebulosa Norteamérica',
  categoriaAstro: 'estrella',
  fechaIso: '2026-10-20T22:00:00.000Z',
  claveDiaCivil: '2026-10-21',
  timezone: 'Europe/Madrid',
  observatorioNombre: 'Sierra de Gredos',
  latitud: 40.35,
  longitud: -5.22,
  bortle: 3,
  seeing: 4,
  notas: 'Estructura del golfo muy clara con filtro UHC',
};

describe('SeccionExplorar ↔ CuadernoObservacionModal — progreso NGC/IC y filtros cruzados', () => {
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

  it('muestra estado vacío con botón Limpiar filtros cuando se filtra por Observados con el cuaderno vacío', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-10-25T21:00:00Z')}>
        <BancoPruebasExplorarYCuaderno />
      </ObservatoryProvider>
    );

    const totalNgcIc = CATALOGO_NGC_IC_CURADO.length;

    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: /Catálogos/i }));
    });
    act(() => {
      fireEvent.click(
        screen.getByRole('button', { name: new RegExp(`NGC/IC \\(${totalNgcIc}/${totalNgcIc}\\)`, 'i') })
      );
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Observados' }));
    });

    expect(
      screen.getByText(/No hay objetos NGC\/IC que coincidan con los filtros seleccionados/i)
    ).toBeTruthy();

    const btnLimpiar = screen.getByRole('button', { name: /Limpiar filtros/i });
    expect(btnLimpiar.className).toContain('min-h-11');
    act(() => {
      fireEvent.click(btnLimpiar);
    });

    expect(screen.getByText(new RegExp(`Mostrando 40 de ${totalNgcIc}`, 'i'))).toBeTruthy();
  }, 15000);

  it('cruza Anotar y Ver en Cuaderno con CuadernoObservacionModal y refleja Progreso NGC/IC (/78)', () => {
    window.localStorage.setItem(
      CLAVE_CUADERNO_OBSERVACION,
      JSON.stringify([REGISTRO_NGC_7000])
    );

    render(
      <ObservatoryProvider fechaInicial={new Date('2026-10-25T21:00:00Z')}>
        <BancoPruebasExplorarYCuaderno />
      </ObservatoryProvider>
    );

    const totalNgcIc = CATALOGO_NGC_IC_CURADO.length;

    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: /Catálogos/i }));
    });
    act(() => {
      fireEvent.click(
        screen.getByRole('button', { name: new RegExp(`NGC/IC \\(${totalNgcIc}/${totalNgcIc}\\)`, 'i') })
      );
    });
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Observados' }));
    });

    expect(screen.getByText('NGC 7000 · Nebulosa Norteamérica')).toBeTruthy();

    // Abrir "Ver en Cuaderno" pre-filtra el historial por "NGC 7000" y muestra el progreso
    const btnVerCuaderno = screen.getByRole('button', {
      name: /Ver registros de NGC 7000/i,
    });
    act(() => {
      fireEvent.click(btnVerCuaderno);
    });

    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText(`Progreso NGC/IC (/${totalNgcIc})`)).toBeTruthy();
    const inputBusquedaHistorial = screen.getByLabelText(
      /Buscar en el historial del cuaderno/i
    ) as HTMLInputElement;
    expect(inputBusquedaHistorial.value).toBe('NGC 7000');

    // Cerrar y probar "Anotar" pre-rellena el astro en el formulario
    act(() => {
      fireEvent.click(
        screen.getByRole('button', { name: /Cerrar cuaderno de campo astronómico/i })
      );
    });
    expect(screen.queryByRole('dialog')).toBeNull();

    const btnAnotar = screen.getByRole('button', {
      name: /Anotar observación de NGC 7000/i,
    });
    act(() => {
      fireEvent.click(btnAnotar);
    });

    expect(screen.getByRole('dialog')).toBeTruthy();
    const inputBusquedaNuevo = screen.getByLabelText(
      /Buscar en el historial del cuaderno/i
    ) as HTMLInputElement;
    expect(inputBusquedaNuevo.value).toBe('');
  }, 15000);
});

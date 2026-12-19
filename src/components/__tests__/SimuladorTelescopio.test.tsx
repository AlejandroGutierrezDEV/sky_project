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

import { ObservatoryProvider, useObservatorio } from '../../context/ObservatoryContext';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';
import type { TemaVisual } from '../../types/astronomy';
import { SimuladorTelescopio } from '../SimuladorTelescopio';

/** Componente espía para verificar el contexto enviado al abrir el Cuaderno de Campo. */
function EspiaContextoCuaderno() {
  const { contextoInicialCuaderno } = useObservatorio();
  if (!contextoInicialCuaderno) return <div data-testid="espia-cuaderno">vacio</div>;
  return (
    <div data-testid="espia-cuaderno">
      <span data-testid="espia-astro">{contextoInicialCuaderno.astroId}</span>
      <span data-testid="espia-equipo">{contextoInicialCuaderno.equipoOptico ?? ''}</span>
    </div>
  );
}

function renderizarSimulador(tema: TemaVisual = 'oscuro') {
  window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-03-21T22:00:00Z')}>
      <SimuladorTelescopio tema={tema} />
      <EspiaContextoCuaderno />
    </ObservatoryProvider>
  );
}

describe('SimuladorTelescopio — Comparador lado a lado de oculares', () => {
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
      vi.fn(async () => ({
        ok: false,
        status: 503,
        json: async () => ({}),
      }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it(
    'activa el modo Comparar oculares y muestra aumento y campo real distintos entre Ocular A y Ocular B',
    () => {
    renderizarSimulador('oscuro');

    const botonComparar = screen.getByRole('button', { name: /Comparar oculares/i });
    expect(botonComparar.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(botonComparar);
    expect(botonComparar.getAttribute('aria-pressed')).toBe('true');

    // Con Newton 130/650 por defecto: Ocular A = 25 mm (26×, 2.00° / 120.0') y Ocular B = 10 mm (65×, 0.80° / 48.0')
    const tabla = screen.getByRole('table', {
      name: /Comparativa óptica entre Ocular A y Ocular B/i,
    });
    const filaAumento = within(tabla).getByText('Aumento').closest('tr');
    const filaCampo = within(tabla).getByText('Campo real').closest('tr');

    expect(filaAumento).not.toBeNull();
    expect(filaCampo).not.toBeNull();
    expect(filaAumento?.textContent).toContain('26×');
    expect(filaAumento?.textContent).toContain('65×');
    expect(filaCampo?.textContent).toContain('2.00°');
    expect(filaCampo?.textContent).toContain('0.80°');

    // Cambiar Ocular B a 6 mm (108×) actualiza únicamente el lado B
    const botonOcularB6 = screen.getByRole('button', { name: 'Ocular B 6 mm' });
    fireEvent.click(botonOcularB6);
    expect(filaAumento?.textContent).toContain('26×');
    expect(filaAumento?.textContent).toContain('108×');
  },
    15000
  );

  it(
    'conserva el flujo Anotar en Cuaderno enviando el equipo óptico correcto en vista simple y en comparador (Ocular A o B)',
    () => {
    renderizarSimulador('oscuro');

    // 1. Vista simple: por defecto Newton 130/650 · Ocular 25 mm (26×)
    fireEvent.click(screen.getByRole('button', { name: /Anotar .* en el Cuaderno de Campo/i }));
    expect(screen.getByTestId('espia-equipo').textContent).toContain('Ocular 25 mm');
    expect(screen.getByTestId('espia-equipo').textContent).toContain('26×');

    // 2. Activar modo comparador y seleccionar Ocular B para el Cuaderno (10 mm · 65×)
    fireEvent.click(screen.getByRole('button', { name: /Comparar oculares/i }));
    const grupoCuaderno = screen.getByRole('group', {
      name: /Seleccionar ocular para anotar en el Cuaderno de Campo/i,
    });
    fireEvent.click(within(grupoCuaderno).getByRole('button', { name: 'Ocular B' }));

    fireEvent.click(screen.getByRole('button', { name: /Anotar .* con el Ocular B/i }));
    expect(screen.getByTestId('espia-equipo').textContent).toContain('Ocular 10 mm');
    expect(screen.getByTestId('espia-equipo').textContent).toContain('65×');
  },
    15000
  );

  it(
    'muestra alerta inline cuando un ocular genera aumento excesivo o pupila de salida extrema y respeta el tema rojo',
    () => {
    renderizarSimulador('rojo');

    fireEvent.click(screen.getByRole('button', { name: /Comparar oculares/i }));
    // Cambiar Ocular B a 6 mm y activar Barlow 3× -> 325× > 260× (máx útil) y pupila 0.40 mm < 0.5 mm
    fireEvent.click(screen.getByRole('button', { name: 'Ocular B 6 mm' }));
    fireEvent.click(screen.getByRole('button', { name: '3×' }));

    const panelB = document.querySelector('[data-visor-comparador="B"]');
    expect(panelB).not.toBeNull();
    expect(panelB?.textContent).toContain('Supera el aumento máximo útil');
    expect(panelB?.textContent).toContain('Pupila de salida muy pequeña');
    // Blindaje rojo puro en la tarjeta del comparador
    expect(panelB?.className).toContain('bg-[#000000]');
  },
    15000
  );
});

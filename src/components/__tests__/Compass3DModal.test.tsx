// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import type { CuerpoCeleste, ObjetivoBrujula } from '../../types/astronomy';
import { Compass3DModal } from '../Compass3DModal';

const CUERPO_MARTE_BAJO_HORIZONTE: CuerpoCeleste = {
  id: 'mars',
  nombre: 'Marte',
  tipo: 'planeta',
  altitud: -18.4,
  acimut: 215,
  magnitud: 0.9,
  color: '#f97316',
  distanciaUA: 1.4,
  elongacion: 45,
};

describe('Compass3DModal: feedback bajo horizonte y coordinación de modal superior', () => {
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
    document.body.style.overflow = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.unstubAllGlobals();
  });

  it('muestra acimut, dirección cardinal y altitud negativa cuando objetivoSeleccionado está bajo el horizonte', () => {
    const objetivoM31: ObjetivoBrujula = {
      id: 'M31',
      nombre: 'M31',
      acimut: 42,
      altitud: -14.2,
      color: '#38bdf8',
      bajoHorizonte: true,
    };

    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <Compass3DModal
          objetivoSeleccionado={objetivoM31}
          cuerpos={[CUERPO_MARTE_BAJO_HORIZONTE]}
          onCerrar={vi.fn()}
        />
      </ObservatoryProvider>
    );

    expect(container.querySelector('[data-modal-superior="true"]')).toBeTruthy();

    const aviso = screen.getByText(/Objetivo:\s*M31/i);
    expect(aviso.textContent).toContain('Az 042° (NE)');
    expect(aviso.textContent).toContain('Bajo el horizonte · -14°');
  });

  it('no duplica el mensaje de bajo horizonte si el mismo planeta ya está enfocado en el filtro', () => {
    const objetivoMarte: ObjetivoBrujula = {
      id: 'mars',
      nombre: 'Marte',
      acimut: 215,
      altitud: -18.4,
      color: '#f97316',
      bajoHorizonte: true,
    };

    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <Compass3DModal
          objetivoSeleccionado={objetivoMarte}
          cuerpos={[CUERPO_MARTE_BAJO_HORIZONTE]}
          onCerrar={vi.fn()}
        />
      </ObservatoryProvider>
    );

    // Seleccionar Marte en CompassFilter
    const botonMarte = screen.getByRole('radio', { name: /Marte/i });
    fireEvent.click(botonMarte);

    const zonaAviso = container.querySelector('[aria-live="polite"]');
    expect(zonaAviso).toBeTruthy();
    const textoAviso = zonaAviso?.textContent ?? '';
    expect(textoAviso).toContain('Marte');
    expect(textoAviso).toContain('Bajo el horizonte · -18°');
    expect(textoAviso).not.toContain('Objetivo:');
    expect(textoAviso.match(/Bajo el horizonte/gi)).toHaveLength(1);
  });
});

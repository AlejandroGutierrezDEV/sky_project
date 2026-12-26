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
import { EstudioAstrofotografia } from '../EstudioAstrofotografia';

function SondaAstrofoto() {
  const { seccionActiva, astroSeleccionadoId, encuadreBoveda } = useObservatorio();
  return (
    <div data-testid="sonda-astrofoto">
      <span data-testid="sonda-seccion">{seccionActiva}</span>
      <span data-testid="sonda-astro">{astroSeleccionadoId ?? 'ninguno'}</span>
      <span data-testid="sonda-encuadre-activo">{String(Boolean(encuadreBoveda?.activa))}</span>
      <span data-testid="sonda-encuadre-paneles">
        {encuadreBoveda ? `${encuadreBoveda.panelesX}x${encuadreBoveda.panelesY}` : 'ninguno'}
      </span>
    </div>
  );
}

describe('EstudioAstrofotografia — UI interactiva, comparativa A/B, exportación y Bóveda', () => {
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
  });

  function renderEstudio() {
    return render(
      <ObservatoryProvider fechaInicial={new Date('2026-10-15T22:00:00Z')}>
        <EstudioAstrofotografia />
        <SondaAstrofoto />
      </ObservatoryProvider>
    );
  }

  it('permite cambiar sensor, mosaico 2×2, rotación de cámara y activar modo comparativa A vs. B', () => {
    renderEstudio();

    const selectorSensor = screen.getByLabelText('Cámara / Sensor') as HTMLSelectElement;
    fireEvent.change(selectorSensor, { target: { value: 'astro-imx533-color' } });
    expect(selectorSensor.value).toBe('astro-imx533-color');

    // Mosaico 2×2
    const grupoX = screen.getByRole('group', { name: 'Paneles horizontales del mosaico' });
    const botonX2 = within(grupoX).getByRole('button', { name: '2' });
    fireEvent.click(botonX2);
    expect(botonX2.getAttribute('aria-pressed')).toBe('true');

    const grupoY = screen.getByRole('group', { name: 'Paneles verticales del mosaico' });
    const botonY2 = within(grupoY).getByRole('button', { name: '2' });
    fireEvent.click(botonY2);
    expect(botonY2.getAttribute('aria-pressed')).toBe('true');

    expect(screen.getByText(/2×2 \(4 paneles\)/i)).toBeTruthy();

    // Slider de rotación accesible
    const sliderRotacion = screen.getByLabelText('Rotación de cámara en grados') as HTMLInputElement;
    fireEvent.change(sliderRotacion, { target: { value: '135' } });
    expect(sliderRotacion.value).toBe('135');
    expect(sliderRotacion.getAttribute('aria-valuetext')).toBe('135 grados');

    // Modo comparativa lado a lado A vs. B
    const tabComparar = screen.getByRole('tab', { name: /Comparar A vs\. B/i });
    fireEvent.click(tabComparar);
    expect(tabComparar.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Comparativa óptica A vs. B')).toBeTruthy();
  }, 15000);

  it('proyecta la retícula de encuadre sobre la Bóveda Celeste y navega a la sección cielo', () => {
    renderEstudio();

    const grupoX = screen.getByRole('group', { name: 'Paneles horizontales del mosaico' });
    fireEvent.click(within(grupoX).getByRole('button', { name: '2' }));

    const botonProyectar = screen.getByRole('button', {
      name: /Proyectar encuadre en Bóveda/i,
    });
    fireEvent.click(botonProyectar);

    expect(screen.getByTestId('sonda-seccion').textContent).toBe('cielo');
    expect(screen.getByTestId('sonda-encuadre-activo').textContent).toBe('true');
    expect(screen.getByTestId('sonda-encuadre-paneles').textContent).toBe('2x1');
    expect(screen.getByTestId('sonda-astro').textContent).toBe('M31');
  });

  it('exporta .md y .json mostrando confirmación inline role="status" y degrada con fallback SVG al fallar la foto', () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:skyproject-test');
    const revokeObjectUrlSpy = vi
      .spyOn(URL, 'revokeObjectURL')
      .mockImplementation(() => undefined);
    const clickAnchorSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const { container } = renderEstudio();

    // Exportar Markdown
    fireEvent.click(screen.getByRole('button', { name: /Exportar \.md/i }));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickAnchorSpy).toHaveBeenCalledTimes(1);
    const avisosMd = screen.getAllByRole('status');
    expect(avisosMd.some((n) => n.textContent?.includes('Plan de captura (.md) exportado'))).toBe(
      true
    );

    // Exportar JSON
    fireEvent.click(screen.getByRole('button', { name: /Exportar \.json/i }));
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(2);
    const avisosJson = screen.getAllByRole('status');
    expect(
      avisosJson.some((n) => n.textContent?.includes('Configuración y plan (.json) exportados'))
    ).toBe(true);
    expect(revokeObjectUrlSpy).not.toThrow();

    // Degradación ante fallo de carga de fotografía real -> muestra fallback SVG angular
    expect(container.querySelector('[data-escala-angular-visor="true"]')).toBeTruthy();
    expect(container.querySelector('.hud-esquinas')).toBeTruthy();
    const imgFoto = container.querySelector('img');
    expect(imgFoto).toBeTruthy();
    if (imgFoto) {
      fireEvent.error(imgFoto);
    }
    expect(container.querySelector('[data-fallback-astrofoto="true"]')).toBeTruthy();
  });
});

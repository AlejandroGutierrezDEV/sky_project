// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EfemerideAnual } from '../../types/astronomy';
import { calcularEfemeridesAnuales } from '../../utils/astronomia/efemeridesAnuales';
import { SimuladorEclipses } from '../SimuladorEclipses';

function configurarMatchMedia(reducirMovimiento: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn((query: string) => ({
      matches: reducirMovimiento && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('SimuladorEclipses — geometría SVG, teclado, seguridad solar y movimiento reducido', () => {
  let eclipseSolar: EfemerideAnual;
  let eclipseLunar: EfemerideAnual;

  beforeEach(() => {
    configurarMatchMedia(true);
    const catalogo = calcularEfemeridesAnuales({
      claveDiaCivilInicio: '2026-01-01',
      latitud: 39.68,
      longitud: -0.27,
      elevacionMetros: 45,
      zonaHorariaIana: 'Europe/Madrid',
      mesesVentana: 12,
    });
    const solar = catalogo.find((e) => e.categoria === 'eclipse_solar' && e.eclipse);
    const lunar = catalogo.find((e) => e.categoria === 'eclipse_lunar' && e.eclipse);
    if (!solar || !lunar) {
      throw new Error('Se esperaban eclipses solares y lunares en 2026');
    }
    eclipseSolar = solar;
    eclipseLunar = lunar;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('muestra la advertencia obligatoria ISO 12312-2 en eclipses solares y la omite en eclipses lunares', () => {
    const { container, rerender } = render(
      <SimuladorEclipses
        evento={eclipseSolar}
        tema="oscuro"
        latitud={39.68}
        longitud={-0.27}
        zonaHorariaIana="Europe/Madrid"
      />
    );

    const avisoSolar = screen.getByRole('note', {
      name: /Advertencia de seguridad ocular solar ISO 12312-2/i,
    });
    expect(avisoSolar.textContent).toContain('ISO 12312-2');
    expect(container.querySelector('.hud-esquinas')).toBeTruthy();
    expect(container.querySelector('[data-reticula-calibrada="eclipse"]')).toBeTruthy();

    rerender(
      <SimuladorEclipses
        evento={eclipseLunar}
        tema="rojo"
        latitud={39.68}
        longitud={-0.27}
        zonaHorariaIana="Europe/Madrid"
      />
    );

    expect(
      screen.queryByRole('note', {
        name: /Advertencia de seguridad ocular solar ISO 12312-2/i,
      })
    ).toBeNull();
    expect(screen.getByText(/UMBRA TERRESTRE/i)).toBeTruthy();
    expect(container.querySelector('.hud-rojo')).toBeTruthy();
  });

  it('permite scrubbing por teclado (Home, ArrowRight, End), salto a contactos y permanece detenido bajo prefers-reduced-motion', () => {
    const onViajar = vi.fn();
    const onExportar = vi.fn();
    const onCerrar = vi.fn();

    render(
      <SimuladorEclipses
        evento={eclipseSolar}
        eclipsesDisponibles={[eclipseSolar, eclipseLunar]}
        tema="oscuro"
        latitud={39.68}
        longitud={-0.27}
        zonaHorariaIana="Europe/Madrid"
        onViajarABoveda={onViajar}
        onExportarIcs={onExportar}
        onCerrar={onCerrar}
      />
    );

    // Permanece detenido por defecto (botón Reproducir con aria-pressed="false")
    const botonReproducir = screen.getByRole('button', { name: /Reproducir/i });
    expect(botonReproducir.getAttribute('aria-pressed')).toBe('false');

    const slider = screen.getByRole('slider', { name: /Línea de tiempo del eclipse/i });
    const valorMaxInicial = Number(slider.getAttribute('aria-valuenow'));
    expect(valorMaxInicial).toBeGreaterThan(350);
    expect(valorMaxInicial).toBeLessThan(650);

    // Tecla Home -> lleva a 0 (fuera del eclipse)
    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider.getAttribute('aria-valuenow')).toBe('0');
    expect(slider.getAttribute('aria-valuetext')).toContain('Previo al primer contacto');

    // Tecla ArrowRight -> avanza +20 unidades (0.02 * 1000)
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(Number(slider.getAttribute('aria-valuenow'))).toBe(20);

    // Tecla End -> lleva a 1000 (eclipse finalizado)
    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider.getAttribute('aria-valuenow')).toBe('1000');
    expect(slider.getAttribute('aria-valuetext')).toContain('Eclipse finalizado');

    // Salto directo al contacto C1 y luego a MAX
    const grupoContactos = screen.getByRole('group', {
      name: /Contactos principales del eclipse/i,
    });
    const botonesContacto = grupoContactos.querySelectorAll('button');
    expect(botonesContacto.length).toBeGreaterThanOrEqual(3);

    const botonC1 = Array.from(botonesContacto).find((b) =>
      b.textContent?.includes('C1')
    );
    expect(botonC1).toBeDefined();
    if (botonC1) {
      fireEvent.click(botonC1);
    }
    const valorC1 = Number(slider.getAttribute('aria-valuenow'));
    expect(valorC1).toBeGreaterThan(0);
    expect(valorC1).toBeLessThan(valorMaxInicial);

    // Viajar a la Bóveda y Exportar .ics
    fireEvent.click(
      screen.getByRole('button', { name: /Viajar a este instante en la Bóveda/i })
    );
    expect(onViajar).toHaveBeenCalledTimes(1);
    const [fechaEnviada] = onViajar.mock.calls[0] as [Date, string | null];
    expect(fechaEnviada instanceof Date && !Number.isNaN(fechaEnviada.getTime())).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Exportar \.ics/i }));
    expect(onExportar).toHaveBeenCalledWith(eclipseSolar);

    // Cierre accesible por Escape
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCerrar).toHaveBeenCalledTimes(1);
  });
});

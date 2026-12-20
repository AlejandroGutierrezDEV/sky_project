// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Ubicacion } from '../../types/astronomy';
import { calcularCurvaAltitudNocturna } from '../../utils/astronomia/curvaAltitud';
import { GraficaCurvaAltitud } from '../GraficaCurvaAltitud';

const MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Madrid',
  bortle: 6,
  timezone: 'Europe/Madrid',
};

const COLORES_PROHIBIDOS_TEMA_ROJO = [
  '#fff',
  '#ffffff',
  '#f8fafc',
  '#e2e8f0',
  '#38bdf8',
  '#0284c7',
  '#34d399',
  '#059669',
  '#fbbf24',
  '#d97706',
  '#f472b6',
  '#020617',
  'text-white',
  'bg-white',
  'text-cyan',
  'text-sky',
  'text-emerald',
  'text-amber',
  'text-blue',
  'bg-cyan',
  'bg-sky',
  'bg-emerald',
  'bg-amber',
  'bg-slate',
];

describe('GraficaCurvaAltitud — accesibilidad, interacción y blindaje Filtro Rojo', () => {
  afterEach(() => {
    cleanup();
  });

  it('renderiza la curva accesible con resumen de ventana óptima y permite navegar por teclado', () => {
    const datos = calcularCurvaAltitudNocturna({
      astroId: 'M42',
      nombreAstro: 'M42 · Nebulosa de Orión',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-09',
    });

    render(
      <GraficaCurvaAltitud
        datos={datos}
        tema="oscuro"
        instanteActualMs={datos.puntos[20].instanteMs}
      />
    );

    const svg = screen.getByRole('img', { name: /Curva nocturna de M42/i });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(screen.getByText(/Ventana óptima:/i)).toBeTruthy();
    expect(screen.getByText('Sin interferencia lunar')).toBeTruthy();

    // Inspección por teclado: Home selecciona el primer punto (18:00) y ArrowRight avanza a 18:15
    fireEvent.keyDown(svg, { key: 'Home' });
    expect(screen.getAllByText('18:00').length).toBeGreaterThanOrEqual(1);
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(screen.getByText('18:15')).toBeTruthy();
  });

  it('muestra un mensaje claro cuando el astro nunca supera el horizonte', () => {
    const datosInvisible = calcularCurvaAltitudNocturna({
      astroId: 'test-sur',
      nombreAstro: 'Cruz del Sur',
      raHoras: 12.4,
      decGrados: -63,
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-18',
    });

    render(<GraficaCurvaAltitud datos={datosInvisible} tema="claro" />);

    expect(
      screen.getByText(/No supera el horizonte desde esta ubicación esta noche/i)
    ).toBeTruthy();
  });

  it('mantiene blindaje estricto de espectro rojo sobre #000000 en tema="rojo"', () => {
    const datos = calcularCurvaAltitudNocturna({
      astroId: 'M42',
      nombreAstro: 'M42 · Nebulosa de Orión',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-18',
    });

    const { container } = render(
      <GraficaCurvaAltitud
        datos={datos}
        tema="rojo"
        instanteActualMs={datos.puntos[15].instanteMs}
      />
    );

    const svg = screen.getByRole('img', { name: /Curva nocturna de M42/i });
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg.style.backgroundColor).toBe('rgb(0, 0, 0)');

    const htmlNormalizado = container.innerHTML.toLowerCase();
    for (const colorProhibido of COLORES_PROHIBIDOS_TEMA_ROJO) {
      expect(htmlNormalizado).not.toContain(colorProhibido);
    }
  });

  it('aplica tokens editoriales unificados, foco interior y área táctil min-h-11 en los 3 temas', () => {
    const datos = calcularCurvaAltitudNocturna({
      astroId: 'M42',
      nombreAstro: 'M42 · Nebulosa de Orión',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-09',
    });

    for (const tema of ['oscuro', 'claro', 'rojo'] as const) {
      const { container, unmount } = render(
        <GraficaCurvaAltitud datos={datos} tema={tema} />
      );

      const tarjeta = container.querySelector('section');
      expect(tarjeta?.className).toContain('superficie-editorial');

      const svg = screen.getByRole('img', { name: /Curva nocturna de M42/i });
      expect(svg.getAttribute('class') ?? '').toContain('foco-editorial-interno');
      expect(svg.getAttribute('class') ?? '').toContain('min-h-11');
      expect(svg.parentElement?.className ?? '').toContain('marco-foco-editorial');

      unmount();
    }
  });
});

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ubicacion } from '../../types/astronomy';
import { calcularCurvaAltitudNocturna } from '../../utils/astronomia/curvaAltitud';
import { GraficaCurvaAltitud } from '../GraficaCurvaAltitud';

function configurarMovimientoReducido(activo: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((consulta: string) => ({
      matches: activo && consulta.includes('prefers-reduced-motion'),
      media: consulta,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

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
    configurarMovimientoReducido(false);
    vi.restoreAllMocks();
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

  it('coreografía curvas SVG en secuencia, respeta prefers-reduced-motion y no reinicia al avanzar instanteActualMs', () => {
    configurarMovimientoReducido(false);
    const datos = calcularCurvaAltitudNocturna({
      astroId: 'M42',
      nombreAstro: 'M42 · Nebulosa de Orión',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-09',
    });

    const { container, rerender, unmount } = render(
      <GraficaCurvaAltitud
        datos={datos}
        tema="oscuro"
        instanteActualMs={datos.puntos[12].instanteMs}
      />
    );

    const grupoCoreografiaInicial = container.querySelector('[data-coreografia-curva="M42-2026-12-09"]');
    const curvaAstro = container.querySelector('[data-trazo="curva-astro"]') as SVGPathElement | null;
    const curvaLuna = container.querySelector('[data-trazo="curva-luna"]') as SVGPathElement | null;
    const ventanaOptima = container.querySelector('[data-trazo="ventana-optima"]') as SVGLineElement | null;

    expect(grupoCoreografiaInicial).toBeTruthy();
    expect(curvaAstro?.getAttribute('pathLength')).toBe('1');
    expect(curvaAstro?.getAttribute('stroke-dasharray')).toBe('1');
    expect(curvaAstro?.getAttribute('stroke-dashoffset')).toBe('0');
    expect(curvaAstro?.getAttribute('class')).toContain('trazo-svg-animado-activo');

    const retrasoAstro = Number.parseInt(
      curvaAstro?.style.getPropertyValue('--retraso-trazo') ?? '0',
      10
    );
    const retrasoLuna = Number.parseInt(
      curvaLuna?.style.getPropertyValue('--retraso-trazo') ?? '0',
      10
    );
    const retrasoVentana = Number.parseInt(
      ventanaOptima?.style.getPropertyValue('--retraso-trazo') ?? '0',
      10
    );
    expect(retrasoLuna).toBeGreaterThan(retrasoAstro);
    expect(retrasoVentana).toBeGreaterThan(retrasoLuna);

    // Al avanzar el reloj en Time-Lapse se mueve el marcador vertical sin remontar las curvas
    const marcadorInicial = container.querySelector('[data-marcador-hora-actual="true"]');
    const xInicial = marcadorInicial?.getAttribute('x1');

    rerender(
      <GraficaCurvaAltitud
        datos={datos}
        tema="oscuro"
        instanteActualMs={datos.puntos[30].instanteMs}
      />
    );

    expect(container.querySelector('[data-coreografia-curva="M42-2026-12-09"]')).toBe(
      grupoCoreografiaInicial
    );
    const xDespues = container
      .querySelector('[data-marcador-hora-actual="true"]')
      ?.getAttribute('x1');
    expect(xDespues).not.toBe(xInicial);

    unmount();

    // Con prefers-reduced-motion: reduce las curvas quedan en estado final sin clases de dibujo
    configurarMovimientoReducido(true);
    const { container: contenedorReducido } = render(
      <GraficaCurvaAltitud
        datos={datos}
        tema="oscuro"
        instanteActualMs={datos.puntos[20].instanteMs}
      />
    );

    const astroReducido = contenedorReducido.querySelector('[data-trazo="curva-astro"]');
    const lunaReducida = contenedorReducido.querySelector('[data-trazo="curva-luna"]');
    expect(astroReducido?.getAttribute('stroke-dashoffset')).toBe('0');
    expect(astroReducido?.getAttribute('data-movimiento-reducido')).toBe('true');
    expect(astroReducido?.getAttribute('class')).not.toContain('trazo-svg-animado-activo');
    expect(lunaReducida?.getAttribute('stroke-dashoffset')).toBe('0');

    // Navegación por teclado preservada (Home -> ArrowRight -> End -> Escape)
    const svg = screen.getByRole('img', { name: /Curva nocturna de M42/i });
    fireEvent.keyDown(svg, { key: 'Home' });
    fireEvent.keyDown(svg, { key: 'End' });
    expect(contenedorReducido.querySelector('[data-indicador-inspeccion="true"]')).toBeTruthy();
    fireEvent.keyDown(svg, { key: 'Escape' });
    expect(contenedorReducido.querySelector('[data-indicador-inspeccion="true"]')).toBeNull();
  });
});

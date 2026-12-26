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
import { CelestialDetailSheet } from '../CelestialDetailSheet';
import { PanelSistemaSolar } from '../PanelSistemaSolar';
import { SeccionCielo } from '../secciones/SeccionCielo';
import { TodayHighlightsWidget } from '../widgets/TodayHighlightsWidget';

describe('Indicador radial nocturno en SeccionCielo y acabado instrumental HUD', () => {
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

  it('renderiza el anillo radial SVG de Índice de observación nocturna (0–100) en SeccionCielo', () => {
    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SeccionCielo />
      </ObservatoryProvider>
    );

    const medidor = screen.getByRole('meter', {
      name: /Índice de observación nocturna:/i,
    });
    const valorActual = Number(medidor.getAttribute('aria-valuenow'));
    expect(Number.isInteger(valorActual)).toBe(true);
    expect(valorActual).toBeGreaterThanOrEqual(0);
    expect(valorActual).toBeLessThanOrEqual(100);
    expect(medidor.textContent).toMatch(/Índice de noche ·/i);

    const anilloSvg = container.querySelector('svg[data-anillo-indice-nocturno="svg"]');
    expect(anilloSvg).toBeTruthy();
    expect(anilloSvg?.getAttribute('width')).toBe('48');
    expect(anilloSvg?.getAttribute('height')).toBe('48');

    const factorLimitante = container.querySelector('[data-factor-limitante="true"]');
    expect(factorLimitante).toBeTruthy();
    expect(factorLimitante?.className).toContain('dato-tabular');
    expect((factorLimitante?.textContent ?? '').trim().length).toBeGreaterThan(5);

    // Acceso rápido en 1 toque a Filtro Rojo visible cuando tema !== 'rojo'
    const botonFiltroRojo = screen.getByRole('button', { name: /Activar Filtro Rojo/i });
    expect(botonFiltroRojo.className).toContain('min-h-11');
    fireEvent.click(botonFiltroRojo);

    // Tras activar Filtro Rojo el botón se oculta y el anillo se sella en rojo
    expect(screen.queryByRole('button', { name: /Activar Filtro Rojo/i })).toBeNull();
    const arcoRojo = container.querySelector('circle[data-arco-indice-nocturno="activo"]');
    expect(['#ef4444', '#dc2626']).toContain(arcoRojo?.getAttribute('stroke'));
  }, 15_000);

  it('sella el anillo radial y factor limitante de SeccionCielo exclusivamente en canal rojo cuando tema="rojo"', () => {
    window.localStorage.setItem('skyproject_tema', 'rojo');
    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SeccionCielo />
      </ObservatoryProvider>
    );

    const arco = container.querySelector('circle[data-arco-indice-nocturno="activo"]');
    expect(arco).toBeTruthy();
    expect(['#ef4444', '#dc2626']).toContain(arco?.getAttribute('stroke'));

    const factorLimitante = container.querySelector('[data-factor-limitante="true"]');
    expect(factorLimitante?.className).toContain('text-[#ef4444]');
    expect(screen.queryByRole('button', { name: /Activar Filtro Rojo/i })).toBeNull();

    // Un único bloque hero con haz perimetral (conHazBorde) y escala tipográfica de telemetría
    const bloquesHaz = container.querySelectorAll('.haz-borde-activo');
    expect(bloquesHaz).toHaveLength(1);
    expect(bloquesHaz[0].getAttribute('aria-label')).toBe('Resumen accionable de la noche');
    expect(bloquesHaz[0].className).toContain('superficie-hud');
    expect(container.querySelectorAll('.dato-telemetria-xl').length).toBeGreaterThanOrEqual(4);
  });

  it('CelestialDetailSheet preserva data-modal-superior="true", métricas tabulares y sellado en tema rojo', () => {
    const { container } = render(
      <CelestialDetailSheet
        isOpen
        status="ready"
        sheet={{
          id: 'Jupiter',
          name: 'Júpiter',
          subtitle: 'Gigante gaseoso',
          category: 'planet',
          description: 'Planeta mayor del Sistema Solar.',
          visual: {
            kind: 'planet_render',
            primaryColor: '#fb923c',
            secondaryColor: '#fde68a',
            altText: 'Representación de Júpiter',
          },
          metrics: [
            { label: 'Diámetro', value: '139 820', unit: 'km' },
            { label: 'Periodo', value: '11.86', unit: 'años' },
          ],
          observationTips: ['Observa las cuatro lunas galileanas con prismáticos.'],
        }}
        ephemeris={{
          altitudeDeg: 42.3,
          azimuthDeg: 185.7,
          isAboveHorizon: true,
          magnitude: -2.4,
        }}
        errorMessage={null}
        tema="rojo"
        onMinimize={vi.fn()}
        onCloseAll={vi.fn()}
      />
    );

    const contenedorModal = container.querySelector('[data-modal-superior="true"]');
    expect(contenedorModal).toBeTruthy();
    expect(contenedorModal?.getAttribute('class')).toContain('bg-[#000000]/95');
    expect(screen.getByText('139 820').closest('dd')?.getAttribute('class')).toContain(
      'dato-tabular'
    );
  });

  it('PanelSistemaSolar muestra barras de elevación 0°–90° selladas en rojo cuando tema="rojo"', () => {
    window.localStorage.setItem('skyproject_tema', 'rojo');
    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <PanelSistemaSolar claseTarjeta="" claseHoverTarjeta="" />
      </ObservatoryProvider>
    );

    const barrasElevacion = screen.getAllByRole('progressbar', {
      name: /Elevación de .* sobre el horizonte/i,
    });
    expect(barrasElevacion.length).toBeGreaterThan(0);

    const bloqueElevacion = container.querySelector('[data-elevacion-planeta]');
    expect(bloqueElevacion).toBeTruthy();
    const relleno = bloqueElevacion?.querySelector(
      '.barra-telemetria-relleno'
    ) as HTMLElement | null;
    expect(relleno?.style.backgroundImage).toMatch(/#ef4444|rgb\(239,\s*68,\s*68\)/);

    // Verifica arco SVG 0°–90°, RejillaEscalonada activa y micro-reacción de escritorio
    expect(container.querySelector('[data-rejilla-escalonada="lineal"]')).toBeTruthy();
    expect(container.querySelector('svg[data-arco-elevacion]')).toBeTruthy();
    expect(container.querySelector('.tarjeta-interactiva-escritorio')).toBeTruthy();
  });

  it('TodayHighlightsWidget aplica RejillaEscalonada, micro-reacción escritorio y sellado rojo en tema="rojo"', () => {
    const { container } = render(
      <TodayHighlightsWidget
        items={[
          {
            id: 'h-1',
            category: 'lunar',
            title: 'Luna Nueva ideal hoy',
            subtitle: 'Cielo oscuro toda la noche',
            priority: 1,
            badgeText: 'Ilum. 2%',
            timestamp: new Date('2026-12-01T22:00:00Z'),
          },
          {
            id: 'h-2',
            category: 'planetary',
            title: 'Júpiter brillante',
            subtitle: 'Mag -2.6 · Altitud 54°',
            priority: 2,
            badgeText: 'Mag -2.6',
          },
        ]}
        isLoading={false}
        error={null}
        lastUpdated={new Date('2026-12-01T21:00:00Z')}
        timezone="Europe/Madrid"
        locationName="Madrid"
        tema="rojo"
        claseTarjeta=""
        onRetry={vi.fn()}
      />
    );

    const lista = container.querySelector('ul[data-rejilla-escalonada="lineal"]');
    expect(lista).toBeTruthy();
    expect(lista?.getAttribute('data-cinetica-activa')).toBe('true');

    const tarjetas = lista?.querySelectorAll('li.tarjeta-interactiva-escritorio') ?? [];
    expect(tarjetas.length).toBe(2);
    for (const tarjeta of tarjetas) {
      expect(tarjeta.className).toContain('entrada-cinetica-activa');
    }
    expect(container.innerHTML).not.toMatch(/text-white|bg-white|cyan-|sky-|emerald-|amber-|blue-/);
  });
});

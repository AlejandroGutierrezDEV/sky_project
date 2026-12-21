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

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import type { TemaVisual } from '../../types/astronomy';
import { CuadernoObservacionModal } from '../CuadernoObservacionModal';
import { SesionGuiadaPanel } from '../SesionGuiadaPanel';
import { SimuladorTelescopio } from '../SimuladorTelescopio';
import { CLAVE_CUADERNO_OBSERVACION } from '../../hooks/useCuadernoObservacion';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';

function renderizarConTema(tema: TemaVisual, nodo: React.ReactNode) {
  window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-12-18T22:30:00Z')}>
      {nodo}
    </ObservatoryProvider>
  );
}

describe('Pre-rellenado óptico en CuadernoObservacionModal y SimuladorTelescopio', () => {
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
    vi.unstubAllGlobals();
  });

  it('pre-rellena astro, equipo óptico y notas desde contextoInicial y permite editar antes de guardar', () => {
    renderizarConTema(
      'oscuro',
      <CuadernoObservacionModal
        embebido
        contextoInicial={{
          astroId: 'M42',
          nombreAstro: 'M42 · Gran Nebulosa de Orión',
          equipoOptico: 'Newton 200/1000 · Ocular 10 mm (100×)',
          notasIniciales: 'Trapecio resuelto con claridad',
        }}
      />
    );

    expect(screen.getByText('M42 · Gran Nebulosa de Orión')).toBeTruthy();

    const inputEquipo = screen.getByLabelText(/Equipo usado/i) as HTMLInputElement;
    expect(inputEquipo.value).toBe('Newton 200/1000 · Ocular 10 mm (100×)');

    const textareaNotas = screen.getByLabelText(/Notas de campo/i) as HTMLTextAreaElement;
    expect(textareaNotas.value).toBe('Trapecio resuelto con claridad');

    act(() => {
      fireEvent.change(textareaNotas, {
        target: { value: 'Trapecio resuelto y filtro UHC excelente' },
      });
      fireEvent.click(screen.getByRole('button', { name: /Guardar observación/i }));
    });

    const guardadoRaw = window.localStorage.getItem(CLAVE_CUADERNO_OBSERVACION);
    expect(guardadoRaw).toContain('M42');
    expect(guardadoRaw).toContain('Newton 200/1000 · Ocular 10 mm (100×)');
    expect(guardadoRaw).toContain('Trapecio resuelto y filtro UHC excelente');
  });

  it('expone el botón Anotar en Cuaderno en SimuladorTelescopio con área táctil accesible', () => {
    renderizarConTema('oscuro', <SimuladorTelescopio />);

    const botonAnotar = screen.getByRole('button', { name: /Anotar .* en el Cuaderno de Campo/i });
    expect(botonAnotar).toBeTruthy();
    expect(botonAnotar.className).toContain('min-h-11');
  }, 15_000);
});

describe('SesionGuiadaPanel en los 3 temas y flujo de 4 fases', () => {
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
    vi.unstubAllGlobals();
  });

  it.each<TemaVisual>(['oscuro', 'claro', 'rojo'])(
    'renderiza de forma accesible en tema %s y navega entre las 4 fases',
    (tema) => {
      const { container } = renderizarConTema(tema, <SesionGuiadaPanel />);

      expect(screen.getByRole('heading', { name: /Sesión Nocturna Guiada/i })).toBeTruthy();
      expect(screen.getByRole('tablist', { name: /Fases de la sesión nocturna guiada/i })).toBeTruthy();

      if (tema !== 'rojo') {
        expect(screen.getByRole('button', { name: /Activar Filtro Rojo/i })).toBeTruthy();
      } else {
        // Blindaje estricto de espectro rojo: sin clases blancas, azules, cianes, verdes o amarillas
        const html = container.innerHTML;
        expect(html).not.toMatch(/\b(text-white|bg-cyan-|bg-sky-|bg-emerald-|bg-amber-|bg-rose-|text-cyan-|text-sky-|text-emerald-|text-amber-)\b/);
      }

      // Navegar a Fase 2 (Adaptación ocular)
      act(() => {
        fireEvent.click(screen.getByRole('tab', { name: /Adaptación/i }));
      });
      expect(screen.getByRole('progressbar', { name: /Progreso de adaptación ocular/i })).toBeTruthy();
      expect(screen.getByRole('button', { name: /Ya estoy adaptado/i })).toBeTruthy();

      // Navegar a Fase 3 (Ruta de observación)
      act(() => {
        fireEvent.click(screen.getByRole('button', { name: /Ya estoy adaptado/i }));
      });
      const botonesBoveda = screen.getAllByRole('button', { name: /Localizar en Bóveda/i });
      expect(botonesBoveda.length).toBeGreaterThanOrEqual(5);
      expect(screen.getAllByRole('button', { name: /Apuntar Brújula 3D/i }).length).toBe(
        botonesBoveda.length
      );

      // Marcar primer objetivo observado (crea registro sin duplicar)
      const botonesMarcar = screen.getAllByRole('button', { name: /Marcar observado/i });
      act(() => {
        fireEvent.click(botonesMarcar[0]);
      });
      expect(window.localStorage.getItem(CLAVE_CUADERNO_OBSERVACION)).toBeTruthy();

      // Navegar a Fase 4 (Cierre y reinicio con confirmación en línea sin window.confirm)
      act(() => {
        fireEvent.click(screen.getByRole('tab', { name: /Cierre/i }));
      });
      expect(screen.getByRole('button', { name: /Abrir Cuaderno de Campo/i })).toBeTruthy();

      act(() => {
        fireEvent.click(screen.getByRole('button', { name: /Reiniciar sesión/i }));
      });
      expect(screen.getByRole('button', { name: /Confirmar reinicio/i })).toBeTruthy();
      act(() => {
        fireEvent.click(screen.getByRole('button', { name: /Confirmar reinicio/i }));
      });
      expect(screen.getByText(/1\. Preparación de campo/i)).toBeTruthy();
    }
  );

  it('dibuja progresivamente el anillo SVG de 4 fases y aplica entrada-cinetica-activa al cambiar de fase sin bloqueos en jsdom', () => {
    const { container } = renderizarConTema('rojo', <SesionGuiadaPanel />);

    const anillo = container.querySelector('svg[data-anillo-fases-sesion="svg"]');
    expect(anillo).toBeTruthy();

    // Fase 1: solo el segmento 1 está dibujado y en espectro rojo puro
    expect(container.querySelector('[data-trazo="fase-sesion-1"]')?.getAttribute('stroke')).toBe(
      '#ef4444'
    );
    expect(
      container.querySelector('[data-trazo="fase-sesion-1"]')?.getAttribute('stroke-dashoffset')
    ).toBe('0');
    expect(container.querySelector('[data-trazo="fase-sesion-2"]')).toBeNull();

    const contenedorFase1 = container.querySelector('[data-fase-sesion-activa="preparacion"]');
    expect(contenedorFase1?.className).toContain('entrada-cinetica-activa');

    // Cambiar a Fase 2 dibuja el segundo arco y activa la transición de fase
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: /Adaptación/i }));
    });
    expect(container.querySelector('[data-trazo="fase-sesion-2"]')).toBeTruthy();
    expect(
      container.querySelector('[data-fase-sesion-activa="adaptacion_ocular"]')?.className
    ).toContain('entrada-cinetica-activa');

    // Cambiar a Fase 4 dibuja los 4 arcos completos
    act(() => {
      fireEvent.click(screen.getByRole('tab', { name: /Cierre/i }));
    });
    expect(container.querySelector('[data-trazo="fase-sesion-4"]')).toBeTruthy();
    expect(
      container.querySelector('[data-fase-sesion-activa="cierre_cuaderno"]')?.className
    ).toContain('entrada-cinetica-activa');
  });
});

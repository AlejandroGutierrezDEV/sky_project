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
import { CATALOGO_NGC_IC_CURADO } from '../../data/ngcIcCurado';
import { CLAVE_CONFIGURACION_TELESCOPIO } from '../../data/presetsTelescopio';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';
import type { TemaVisual } from '../../types/astronomy';
import { normalizarIdNgcIc } from '../../utils/astronomia/progresoNgcIc';
import { SimuladorTelescopio } from '../SimuladorTelescopio';

/** Componente espía para verificar el contexto enviado al abrir el Cuaderno de Campo. */
function EspiaContextoCuadernoPro() {
  const { contextoInicialCuaderno } = useObservatorio();
  if (!contextoInicialCuaderno) return <div data-testid="espia-cuaderno-pro">vacio</div>;
  return (
    <div data-testid="espia-cuaderno-pro">
      <span data-testid="espia-astro-id">{contextoInicialCuaderno.astroId}</span>
      <span data-testid="espia-astro-nombre">{contextoInicialCuaderno.nombreAstro}</span>
      <span data-testid="espia-astro-equipo">{contextoInicialCuaderno.equipoOptico ?? ''}</span>
    </div>
  );
}

function renderizarSimuladorPro(tema: TemaVisual = 'oscuro') {
  window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-12-30T22:30:00Z')}>
      <SimuladorTelescopio tema={tema} />
      <EspiaContextoCuadernoPro />
    </ObservatoryProvider>
  );
}

describe('SimuladorTelescopio Pro — Catálogo NGC/IC, Observabilidad Real y Velo de Cielo', () => {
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

  it('muestra conteos reales por origen (NGC/IC curado >= 76), filtra sin tildes y recupera con Mostrar todos', () => {
    renderizarSimuladorPro('oscuro');

    const totalNgcIc = CATALOGO_NGC_IC_CURADO.length;
    expect(totalNgcIc).toBeGreaterThanOrEqual(76);

    const grupoOrigen = screen.getByRole('group', {
      name: /Filtrar objetivos por catálogo de origen/i,
    });
    const chipNgcIc = within(grupoOrigen).getByRole('button', { name: /NGC\/IC/i });
    expect(chipNgcIc.textContent).toContain(`(${totalNgcIc})`);
    expect(chipNgcIc.className).toContain('min-h-11');

    fireEvent.click(chipNgcIc);
    expect(chipNgcIc.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(`${totalNgcIc} visibles`)).toBeTruthy();

    // Búsqueda tolerante a tildes y guiones
    const buscador = screen.getByRole('searchbox', {
      name: /Buscar objetivo en el simulador de telescopio/i,
    });
    fireEvent.change(buscador, { target: { value: 'ngc-7000' } });
    expect(screen.getByText(/NGC 7000/i)).toBeTruthy();

    // Estado vacío y recuperación con botón Mostrar todos
    fireEvent.change(buscador, { target: { value: 'objeto-inexistente-zzz' } });
    const botonMostrarTodos = screen.getByRole('button', { name: /Mostrar todos/i });
    expect(botonMostrarTodos.className).toContain('min-h-11');

    fireEvent.click(botonMostrarTodos);
    expect(chipNgcIc.getAttribute('aria-pressed')).toBe('false');
    expect(within(grupoOrigen).getByRole('button', { name: /^Todos/i }).getAttribute('aria-pressed')).toBe('true');
  }, 30000);

  it('hace fallback defensivo a Luna ante un objetivoId corrupto en skyproject_telescopio_v1', () => {
    window.localStorage.setItem(
      CLAVE_CONFIGURACION_TELESCOPIO,
      JSON.stringify({
        aperturaMm: 130,
        focalTuboMm: 650,
        focalOcularMm: 25,
        fovAparenteGrados: 52,
        barlow: 1,
        objetivoId: 'OBJETO_CORRUPTO_9999',
      })
    );

    renderizarSimuladorPro('oscuro');

    const botonLuna = screen.getByRole('button', { name: /^Luna\s/i });
    expect(botonLuna.getAttribute('aria-pressed')).toBe('true');
  }, 30000);

  it('muestra aviso obligatorio ISO 12312-2 con el Sol y cero velo nocturno de cielo', () => {
    renderizarSimuladorPro('oscuro');

    const botonSol = screen.getByRole('button', { name: /^Sol\s/i });
    fireEvent.click(botonSol);

    const alertas = screen.getAllByRole('alert');
    expect(
      alertas.some((alerta) => /ISO 12312-2/i.test(alerta.textContent ?? ''))
    ).toBe(true);

    // Con el Sol jamás se aplica velo nocturno Bortle/Luna
    expect(document.querySelector('[data-velo-cielo-ocular="activo"]')).toBeNull();
  }, 30000);

  it('evalúa observabilidad real para un objetivo NGC/IC y muestra nota contextual para Sistema Solar', () => {
    renderizarSimuladorPro('oscuro');

    // Por defecto arranca en Luna (Sistema Solar)
    const bloqueObs = document.querySelector('[data-observabilidad-simulador="true"]');
    expect(bloqueObs).not.toBeNull();
    expect(bloqueObs?.textContent).toContain('Sistema Solar');
    expect(bloqueObs?.textContent).toContain('Esta noche');

    // Seleccionar NGC 7000
    const grupoOrigen = screen.getByRole('group', {
      name: /Filtrar objetivos por catálogo de origen/i,
    });
    fireEvent.click(within(grupoOrigen).getByRole('button', { name: /NGC\/IC/i }));
    const buscador = screen.getByRole('searchbox', {
      name: /Buscar objetivo en el simulador de telescopio/i,
    });
    fireEvent.change(buscador, { target: { value: 'NGC 7000' } });
    fireEvent.click(screen.getByRole('button', { name: /NGC 7000/i }));

    expect(bloqueObs?.textContent).toContain('Alt. máx.');
    expect(bloqueObs?.textContent).toContain('Esta noche');
    expect(bloqueObs?.textContent).toContain('tubo simulado');
  }, 30000);

  it('permite alternar Simular cielo real, muestra Estimación orientativa, avisos de pupila extrema y preserva min-h-11', () => {
    renderizarSimuladorPro('oscuro');

    const toggleCieloReal = screen.getByRole('button', { name: /Simular cielo real/i });
    expect(toggleCieloReal.getAttribute('aria-pressed')).toBe('true');
    expect(toggleCieloReal.className).toContain('min-h-11');
    expect(screen.getByText(/Estimación orientativa/i)).toBeTruthy();

    // Desactivar y reactivar
    fireEvent.click(toggleCieloReal);
    expect(toggleCieloReal.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('[data-velo-cielo-ocular="activo"]')).toBeNull();

    fireEvent.click(toggleCieloReal);
    expect(toggleCieloReal.getAttribute('aria-pressed')).toBe('true');

    // Activar modo comparador y forzar pupila extrema en Ocular B (6 mm + Barlow 3× -> 0.40 mm < 0.5 mm)
    fireEvent.click(screen.getByRole('button', { name: /Comparar oculares/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Ocular B 6 mm' }));
    fireEvent.click(screen.getByRole('button', { name: '3×' }));

    const tabla = screen.getByRole('table', {
      name: /Comparativa óptica entre Ocular A y Ocular B/i,
    });
    expect(within(tabla).getByText('Visibilidad estimada')).toBeTruthy();

    const bloqueAvisos = document.querySelector('[data-avisos-visibilidad-comparador="true"]');
    expect(bloqueAvisos).not.toBeNull();
    expect(bloqueAvisos?.textContent).toContain('Pupila < 0,5 mm');
  }, 30000);

  it('envía un astroId NGC/IC compatible con normalizarIdNgcIc al pulsar Anotar en Cuaderno', () => {
    renderizarSimuladorPro('oscuro');

    const grupoOrigen = screen.getByRole('group', {
      name: /Filtrar objetivos por catálogo de origen/i,
    });
    fireEvent.click(within(grupoOrigen).getByRole('button', { name: /NGC\/IC/i }));

    const buscador = screen.getByRole('searchbox', {
      name: /Buscar objetivo en el simulador de telescopio/i,
    });
    fireEvent.change(buscador, { target: { value: 'NGC 2237' } });
    fireEvent.click(screen.getByRole('button', { name: /NGC 2237/i }));

    fireEvent.click(
      screen.getByRole('button', { name: /Anotar .*NGC 2237.* en el Cuaderno de Campo/i })
    );

    const astroIdEnviado = screen.getByTestId('espia-astro-id').textContent ?? '';
    expect(normalizarIdNgcIc(astroIdEnviado)).toBe('NGC 2237');
    expect(screen.getByTestId('espia-astro-nombre').textContent).toContain('NGC 2237');
  }, 30000);
});

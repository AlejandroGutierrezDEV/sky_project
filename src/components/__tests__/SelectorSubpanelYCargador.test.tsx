// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CalendarClock, CloudSun, Compass, Orbit, Telescope } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  calcularEstadoDesbordeHorizontal,
  resolverClaseMascaraDesborde,
} from '../../utils/navegacion';
import {
  SelectorSubpanel,
  type OpcionSubpanel,
} from '../secciones/SelectorSubpanel';
import { CargadorDiferido } from '../ui/CargadorDiferido';

type SubpanelPrueba = 'meteo' | 'sistema' | 'eventos' | 'telescopio' | 'brujula';

const OPCIONES_PRUEBA: readonly OpcionSubpanel<SubpanelPrueba>[] = [
  { id: 'meteo', etiqueta: 'Meteo 48h', Icono: CloudSun },
  { id: 'sistema', etiqueta: 'Sistema Solar', Icono: Orbit },
  { id: 'eventos', etiqueta: 'Eventos', Icono: CalendarClock, insignia: 3 },
  { id: 'telescopio', etiqueta: 'Simulador Óptico', Icono: Telescope },
  { id: 'brujula', etiqueta: 'Brújula 3D', Icono: Compass },
];

describe('SelectorSubpanel — detección de desborde horizontal, accesibilidad y jsdom', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('calcula de forma pura las máscaras laterales únicamente donde queda contenido oculto', () => {
    expect(calcularEstadoDesbordeHorizontal(0, 320, 360)).toEqual({
      puedeDesplazarIzquierda: false,
      puedeDesplazarDerecha: false,
    });
    expect(
      resolverClaseMascaraDesborde(calcularEstadoDesbordeHorizontal(0, 320, 360))
    ).toBe('');

    const soloDerecha = calcularEstadoDesbordeHorizontal(0, 540, 360);
    expect(soloDerecha).toEqual({
      puedeDesplazarIzquierda: false,
      puedeDesplazarDerecha: true,
    });
    expect(resolverClaseMascaraDesborde(soloDerecha)).toBe('mascara-scroll-der');

    const ambos = calcularEstadoDesbordeHorizontal(80, 540, 360);
    expect(ambos).toEqual({
      puedeDesplazarIzquierda: true,
      puedeDesplazarDerecha: true,
    });
    expect(resolverClaseMascaraDesborde(ambos)).toBe('mascara-scroll-ambos');

    const soloIzquierda = calcularEstadoDesbordeHorizontal(180, 540, 360);
    expect(soloIzquierda).toEqual({
      puedeDesplazarIzquierda: true,
      puedeDesplazarDerecha: false,
    });
    expect(resolverClaseMascaraDesborde(soloIzquierda)).toBe('mascara-scroll-izq');
  });

  it('funciona sin errores en jsdom cuando ResizeObserver no existe, preserva whitespace-nowrap, min-h-11, foco y roving tabindex', () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const onCambiar = vi.fn();

    render(
      <SelectorSubpanel
        etiquetaAria="Subpaneles de prueba"
        opciones={OPCIONES_PRUEBA}
        activo="meteo"
        onCambiar={onCambiar}
        idPanelDestino="panel-prueba"
      />
    );

    const tablist = screen.getByRole('tablist', { name: 'Subpaneles de prueba' });
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(OPCIONES_PRUEBA.length);

    for (const tab of tabs) {
      expect(tab.className).toContain('whitespace-nowrap');
      expect(tab.className).toContain('min-h-11');
      expect(tab.className).toContain('foco-editorial');
    }

    // Roving tabindex: solo el activo tiene tabIndex=0
    expect(tabs[0].getAttribute('tabindex')).toBe('0');
    expect(tabs[1].getAttribute('tabindex')).toBe('-1');

    // Navegación con flecha derecha cambia al siguiente subpanel
    tabs[0].focus();
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(onCambiar).toHaveBeenCalledWith('sistema');

    // Simulación de viewport estrecho (360 px) con desborde horizontal y scroll progresivo
    Object.defineProperty(tablist, 'clientWidth', { configurable: true, value: 360 });
    Object.defineProperty(tablist, 'scrollWidth', { configurable: true, value: 580 });
    Object.defineProperty(tablist, 'scrollLeft', {
      configurable: true,
      writable: true,
      value: 0,
    });

    fireEvent.scroll(tablist);
    expect(tablist.className).toContain('mascara-scroll-der');
    expect(tablist.getAttribute('data-desborde-izq')).toBe('false');
    expect(tablist.getAttribute('data-desborde-der')).toBe('true');

    tablist.scrollLeft = 90;
    fireEvent.scroll(tablist);
    expect(tablist.className).toContain('mascara-scroll-ambos');
    expect(tablist.getAttribute('data-desborde-izq')).toBe('true');
    expect(tablist.getAttribute('data-desborde-der')).toBe('true');

    tablist.scrollLeft = 220;
    fireEvent.scroll(tablist);
    expect(tablist.className).toContain('mascara-scroll-izq');
    expect(tablist.getAttribute('data-desborde-izq')).toBe('true');
    expect(tablist.getAttribute('data-desborde-der')).toBe('false');
  });
});

describe('CargadorDiferido — indicador orbital SVG accesible y movimiento reducido', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function simularMovimientoReducido(reducido: boolean) {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion') ? reducido : false,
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

  it('renderiza role="status" con indicador orbital SVG monocromo y animación activa por defecto', () => {
    simularMovimientoReducido(false);
    const { container } = render(<CargadorDiferido etiqueta="Cargando efemérides…" />);

    const estado = screen.getByRole('status');
    expect(estado.getAttribute('aria-live')).toBe('polite');
    expect(estado.textContent).toContain('Cargando efemérides…');
    expect(estado.className).toContain('superficie-hud');

    const svg = container.querySelector('svg[data-indicador-orbital="svg"]');
    expect(svg).toBeTruthy();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('data-movimiento-reducido')).toBe('false');

    const satelite = container.querySelector('[data-satelite-orbital="true"]');
    expect(satelite?.getAttribute('class')).toContain('cargador-orbital-giro');
  });

  it('degrada a trazo estático inmediato cuando prefers-reduced-motion: reduce está activo', () => {
    simularMovimientoReducido(true);
    const { container } = render(<CargadorDiferido modal />);

    const estado = screen.getByRole('status');
    expect(estado.textContent).toContain('Calibrando instrumento…');

    const svg = container.querySelector('svg[data-indicador-orbital="svg"]');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('data-movimiento-reducido')).toBe('true');

    const satelite = container.querySelector('[data-satelite-orbital="true"]');
    expect(satelite?.getAttribute('class') ?? '').not.toContain('cargador-orbital-giro');

    const trazo = container.querySelector('[data-trazo="orbita-cargador"]');
    expect(trazo?.getAttribute('stroke-dashoffset')).toBe('0');
  });
});

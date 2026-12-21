// @vitest-environment jsdom

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialTelemetriaHero } from '../DialTelemetriaHero';
import { RejillaEscalonada } from '../RejillaEscalonada';
import { TrazadoSvgAnimado } from '../TrazadoSvgAnimado';

function configurarMatchMedia(movimientoReducido: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((consulta: string) => ({
      matches: movimientoReducido && consulta.includes('prefers-reduced-motion'),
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

describe('Primitivos Cinéticos Nativo SSOT', () => {
  const intersectionObserverOriginal = globalThis.IntersectionObserver;

  beforeEach(() => {
    configurarMatchMedia(false);
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: undefined,
    });
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(globalThis, 'IntersectionObserver', {
      writable: true,
      configurable: true,
      value: intersectionObserverOriginal,
    });
    vi.restoreAllMocks();
  });

  describe('TrazadoSvgAnimado', () => {
    it('renderiza path, circle y line con pathLength=1, strokeDasharray=1 y aria-hidden="true" por defecto', () => {
      const { container } = render(
        <svg>
          <TrazadoSvgAnimado forma="path" d="M 0 0 L 10 10" retrasoMs={80} duracionMs={600} />
          <TrazadoSvgAnimado forma="circle" cx={20} cy={20} r={10} activo={false} />
          <TrazadoSvgAnimado forma="line" x1={0} y1={0} x2={40} y2={0} />
        </svg>
      );

      const trazoPath = container.querySelector('path');
      const trazoCircle = container.querySelector('circle');
      const trazoLine = container.querySelector('line');

      expect(trazoPath?.getAttribute('aria-hidden')).toBe('true');
      expect(trazoPath?.getAttribute('pathLength')).toBe('1');
      expect(trazoPath?.getAttribute('stroke-dasharray')).toBe('1');
      expect(trazoPath?.getAttribute('stroke-dashoffset')).toBe('0');
      expect(trazoPath?.style.getPropertyValue('--retraso-trazo')).toBe('80ms');
      expect(trazoPath?.style.getPropertyValue('--duracion-trazo')).toBe('600ms');
      expect(trazoPath?.getAttribute('class')).toContain('trazo-svg-animado-activo');

      expect(trazoCircle?.getAttribute('stroke-dashoffset')).toBe('1');
      expect(trazoCircle?.getAttribute('class')).not.toContain('trazo-svg-animado-activo');

      expect(trazoLine?.getAttribute('aria-hidden')).toBe('true');
      expect(trazoLine?.getAttribute('stroke-dashoffset')).toBe('0');
    });

    it('renderiza strokeDashoffset=0 directamente y sin animación en prefers-reduced-motion: reduce', () => {
      configurarMatchMedia(true);

      const { container } = render(
        <svg>
          <TrazadoSvgAnimado forma="circle" cx={24} cy={24} r={18} activo={false} />
        </svg>
      );

      const circulo = container.querySelector('circle');
      expect(circulo?.getAttribute('stroke-dashoffset')).toBe('0');
      expect(circulo?.getAttribute('data-movimiento-reducido')).toBe('true');
      expect(circulo?.getAttribute('class')).not.toContain('trazo-svg-animado-activo');
    });
  });

  describe('RejillaEscalonada', () => {
    it('aplica --retraso-cinetico acotado y activa visibilidad inmediata en jsdom sin IntersectionObserver', () => {
      const { container } = render(
        <RejillaEscalonada pasoMs={40} maximoMs={120} moduloIndice={12}>
          <div data-testid="item-0">Uno</div>
          <div data-testid="item-1">Dos</div>
          <div data-testid="item-2">Tres</div>
          <div data-testid="item-3">Cuatro</div>
          <div data-testid="item-4">Cinco</div>
        </RejillaEscalonada>
      );

      const raiz = container.firstElementChild as HTMLElement;
      expect(raiz.getAttribute('data-cinetica-activa')).toBe('true');

      const items = Array.from(raiz.children) as HTMLElement[];
      expect(items).toHaveLength(5);
      expect(items[0].style.getPropertyValue('--retraso-cinetico')).toBe('0ms');
      expect(items[1].style.getPropertyValue('--retraso-cinetico')).toBe('40ms');
      expect(items[2].style.getPropertyValue('--retraso-cinetico')).toBe('80ms');
      expect(items[3].style.getPropertyValue('--retraso-cinetico')).toBe('120ms');
      expect(items[4].style.getPropertyValue('--retraso-cinetico')).toBe('120ms');

      for (const item of items) {
        expect(item.className).toContain('entrada-cinetica');
        expect(item.className).toContain('entrada-cinetica-activa');
      }
    });

    it('soporta modo radial, etiqueta ul con hijos li directos y anula retrasos con movimiento reducido', () => {
      configurarMatchMedia(true);

      const { container } = render(
        <RejillaEscalonada como="ul" modo="radial" totalColumnas={2} pasoMs={45} maximoMs={280}>
          <li>M31</li>
          <li>M42</li>
          <li>M45</li>
          <li>M51</li>
        </RejillaEscalonada>
      );

      const lista = container.querySelector('ul');
      expect(lista).toBeTruthy();
      expect(lista?.getAttribute('data-rejilla-escalonada')).toBe('radial');

      const elementosLi = Array.from(lista?.children ?? []) as HTMLElement[];
      expect(elementosLi).toHaveLength(4);
      for (const li of elementosLi) {
        expect(li.tagName).toBe('LI');
        expect(li.style.getPropertyValue('--retraso-cinetico')).toBe('0ms');
        expect(li.getAttribute('data-movimiento-reducido')).toBe('true');
        expect(li.className).toContain('entrada-cinetica-activa');
      }
    });

    it('dispara la activación al entrar en viewport y desconecta IntersectionObserver', () => {
      let callbackObservador: IntersectionObserverCallback | null = null;
      const desconectar = vi.fn();
      const observar = vi.fn();

      class ObservadorSimulado implements IntersectionObserver {
        readonly root = null;
        readonly rootMargin = '0px';
        readonly scrollMargin = '0px';
        readonly thresholds = [0.1];

        constructor(cb: IntersectionObserverCallback) {
          callbackObservador = cb;
        }

        observe = observar;
        unobserve = vi.fn();
        disconnect = desconectar;
        takeRecords = () => [];
      }

      Object.defineProperty(globalThis, 'IntersectionObserver', {
        writable: true,
        configurable: true,
        value: ObservadorSimulado,
      });

      const { container, unmount } = render(
        <RejillaEscalonada pasoMs={40} maximoMs={200}>
          <div>Tarjeta</div>
        </RejillaEscalonada>
      );

      const raiz = container.firstElementChild as HTMLElement;
      expect(observar).toHaveBeenCalledTimes(1);
      expect(raiz.getAttribute('data-cinetica-activa')).toBe('false');

      act(() => {
        callbackObservador?.(
          [{ isIntersecting: true, intersectionRatio: 0.5 } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      });

      expect(raiz.getAttribute('data-cinetica-activa')).toBe('true');
      expect(desconectar).toHaveBeenCalled();

      unmount();
    });
  });

  describe('DialTelemetriaHero', () => {
    it('es estrictamente aria-hidden="true", pointer-events-none y sin texto accesible intrusivo', () => {
      const { container } = render(
        <div className="relative">
          <DialTelemetriaHero tema="oscuro" />
        </div>
      );

      const dial = container.querySelector('[data-dial-telemetria="hero"]') as HTMLElement;
      expect(dial).toBeTruthy();
      expect(dial.getAttribute('aria-hidden')).toBe('true');
      expect(dial.className).toContain('pointer-events-none');
      expect(dial.className).toContain('dial-telemetria-fondo');
      expect(dial.textContent?.trim()).toBe('');
      expect(dial.querySelectorAll('circle').length).toBeGreaterThanOrEqual(3);
    });

    it('sella su paleta en tema="rojo" a negro puro (#000000) y tonos rojos (#450a0a, #991b1b, #dc2626)', () => {
      const { container } = render(
        <div className="relative">
          <DialTelemetriaHero tema="rojo" />
        </div>
      );

      const dial = container.querySelector('[data-dial-telemetria="hero"]') as HTMLElement;
      expect(dial.getAttribute('data-tema-dial')).toBe('rojo');
      expect(dial.style.backgroundColor).toBe('rgb(0, 0, 0)');

      const trazos = Array.from(dial.querySelectorAll('[stroke]')).map((el) =>
        el.getAttribute('stroke')
      );
      expect(trazos.length).toBeGreaterThan(0);
      for (const color of trazos) {
        expect(['#450a0a', '#991b1b', '#dc2626']).toContain(color);
      }
    });

    it('actualiza --dial-x y --dial-y con paralaje de ratón en el contenedor padre y los reinicia al salir', () => {
      const { container } = render(
        <div className="relative">
          <DialTelemetriaHero tema="oscuro" />
        </div>
      );

      const padre = container.firstElementChild as HTMLElement;
      const capa = container.querySelector('.dial-telemetria-capa') as HTMLElement;

      vi.spyOn(padre, 'getBoundingClientRect').mockReturnValue({
        left: 0,
        top: 0,
        width: 200,
        height: 100,
        right: 200,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      });

      fireEvent.pointerMove(padre, { pointerType: 'mouse', clientX: 200, clientY: 100 });
      expect(capa.style.getPropertyValue('--dial-x')).toBe('8.0px');
      expect(capa.style.getPropertyValue('--dial-y')).toBe('5.0px');

      fireEvent.pointerLeave(padre);
      expect(capa.style.getPropertyValue('--dial-x')).toBe('0px');
      expect(capa.style.getPropertyValue('--dial-y')).toBe('0px');
    });
  });
});

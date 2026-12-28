// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  VAR_CSS_ALTO_VIEWPORT_VISIBLE,
  VAR_CSS_OFFSET_TECLADO_MOVIL,
  useViewportMovil,
} from '../useViewportMovil';

interface VisualViewportSimulado {
  width: number;
  height: number;
  offsetTop: number;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  disparar: (tipo: 'resize' | 'scroll') => void;
}

function crearVisualViewportSimulado(
  width: number,
  height: number,
  offsetTop = 0
): VisualViewportSimulado {
  const escuchadores: Record<string, Set<EventListener>> = {
    resize: new Set(),
    scroll: new Set(),
  };

  return {
    width,
    height,
    offsetTop,
    addEventListener: vi.fn((tipo: string, cb: EventListener) => {
      escuchadores[tipo]?.add(cb);
    }),
    removeEventListener: vi.fn((tipo: string, cb: EventListener) => {
      escuchadores[tipo]?.delete(cb);
    }),
    disparar: (tipo: 'resize' | 'scroll') => {
      const evento = new Event(tipo);
      for (const cb of escuchadores[tipo] ?? []) {
        cb(evento);
      }
    },
  };
}

describe('useViewportMovil — viewport dinámico, teclado virtual y limpieza CSS', () => {
  const innerWidthOriginal = window.innerWidth;
  const innerHeightOriginal = window.innerHeight;
  const visualViewportOriginal = window.visualViewport;
  const rafOriginal = window.requestAnimationFrame;
  const cancelRafOriginal = window.cancelAnimationFrame;

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 390,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 844,
    });
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      cb(performance.now());
      return 1;
    }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    cleanup();
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: innerWidthOriginal,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: innerHeightOriginal,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: visualViewportOriginal,
    });
    window.requestAnimationFrame = rafOriginal;
    window.cancelAnimationFrame = cancelRafOriginal;
    document.documentElement.style.removeProperty(VAR_CSS_ALTO_VIEWPORT_VISIBLE);
    document.documentElement.style.removeProperty(VAR_CSS_OFFSET_TECLADO_MOVIL);
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('usa window.innerHeight como respaldo limpio cuando window.visualViewport no existe', () => {
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    const { result, unmount } = renderHook(() => useViewportMovil());

    expect(result.current).toEqual({
      altoVisiblePx: 844,
      tecladoVirtualAbierto: false,
      offsetSuperiorPx: 0,
      enOrientacionHorizontal: false,
    });
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_ALTO_VIEWPORT_VISIBLE)
    ).toBe('844px');
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_OFFSET_TECLADO_MOVIL)
    ).toBe('0px');

    unmount();

    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_ALTO_VIEWPORT_VISIBLE)
    ).toBe('');
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_OFFSET_TECLADO_MOVIL)
    ).toBe('');
  });

  it('detecta teclado virtual abierto solo cuando la reducción supera 140 px y hay un campo editable enfocado', () => {
    const vv = crearVisualViewportSimulado(390, 844, 0);
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: vv,
    });

    const input = document.createElement('input');
    input.type = 'text';
    document.body.appendChild(input);

    const { result, unmount } = renderHook(() => useViewportMovil());

    expect(result.current.tecladoVirtualAbierto).toBe(false);

    // Reducción grande SIN foco editable (p. ej. cambio de barra del navegador) -> no es teclado
    act(() => {
      vv.height = 520;
      vv.disparar('resize');
    });
    expect(result.current.tecladoVirtualAbierto).toBe(false);
    expect(result.current.altoVisiblePx).toBe(520);

    // Con foco en input pero reducción pequeña (80 px < 140 px) -> no es teclado
    act(() => {
      input.focus();
      vv.height = 764;
      vv.disparar('resize');
    });
    expect(result.current.tecladoVirtualAbierto).toBe(false);

    // Con foco en input y reducción >= 140 px -> teclado virtual abierto (sin falso positivo horizontal)
    act(() => {
      vv.height = 480;
      vv.offsetTop = 12;
      vv.disparar('resize');
    });
    expect(result.current.tecladoVirtualAbierto).toBe(true);
    expect(result.current.altoVisiblePx).toBe(480);
    expect(result.current.offsetSuperiorPx).toBe(12);
    expect(result.current.enOrientacionHorizontal).toBe(false);
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_ALTO_VIEWPORT_VISIBLE)
    ).toBe('480px');
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_OFFSET_TECLADO_MOVIL)
    ).toBe('364px');

    // Al perder foco en el campo editable -> teclado cerrado
    act(() => {
      input.blur();
      document.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    expect(result.current.tecladoVirtualAbierto).toBe(false);
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_OFFSET_TECLADO_MOVIL)
    ).toBe('0px');

    unmount();
  });

  it('limpia listeners de visualViewport, cancela rAF pendiente y restaura variables CSS al desmontar', () => {
    const vv = crearVisualViewportSimulado(844, 390, 0);
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 844,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      writable: true,
      value: 390,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      writable: true,
      value: vv,
    });

    // Deja el rAF pendiente para verificar cancelAnimationFrame al desmontar
    let idRaf = 10;
    window.requestAnimationFrame = vi.fn(() => {
      idRaf += 1;
      return idRaf;
    });
    const cancelSpy = vi.fn();
    window.cancelAnimationFrame = cancelSpy;

    document.documentElement.style.setProperty(VAR_CSS_ALTO_VIEWPORT_VISIBLE, '100dvh');

    const { result, unmount } = renderHook(() => useViewportMovil());
    expect(result.current.enOrientacionHorizontal).toBe(true);

    act(() => {
      vv.disparar('scroll');
    });

    expect(vv.addEventListener).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(vv.addEventListener).toHaveBeenCalledWith('scroll', expect.any(Function));

    unmount();

    expect(cancelSpy).toHaveBeenCalledWith(11);
    expect(vv.removeEventListener).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(vv.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_ALTO_VIEWPORT_VISIBLE)
    ).toBe('100dvh');
    expect(
      document.documentElement.style.getPropertyValue(VAR_CSS_OFFSET_TECLADO_MOVIL)
    ).toBe('');
  });
});

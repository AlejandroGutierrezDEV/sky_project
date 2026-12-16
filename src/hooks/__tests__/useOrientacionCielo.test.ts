// @vitest-environment jsdom

import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocksPantalla = vi.hoisted(() => ({
  activarPantallaActiva: vi.fn<() => Promise<boolean>>(async () => true),
  desactivarPantallaActiva: vi.fn<() => Promise<void>>(async () => undefined),
}));

vi.mock('../usePantallaActiva', () => ({
  usePantallaActiva: () => ({
    pantallaActiva: false,
    soportada: true,
    errorPantallaActiva: null,
    activarPantallaActiva: mocksPantalla.activarPantallaActiva,
    desactivarPantallaActiva: mocksPantalla.desactivarPantallaActiva,
    alternarPantallaActiva: vi.fn(async () => undefined),
  }),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  Haptics: { impact: vi.fn(async () => undefined) },
}));

import {
  FACTOR_SUAVIZADO_ORIENTACION_AR,
  MENSAJE_SENSORES_NO_DISPONIBLES,
  TIEMPO_ESPERA_LECTURA_AR_MS,
  acotarAltitudCamaraAR,
  diferenciaAngularEnvolvente,
  suavizarAnguloCircular,
  useOrientacionCielo,
} from '../useOrientacionCielo';

describe('useOrientacionCielo — orientación AR 1:1 y degradación segura sin sensores', () => {
  const originalDeviceOrientationEvent = globalThis.DeviceOrientationEvent;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    if (originalDeviceOrientationEvent === undefined) {
      Reflect.deleteProperty(globalThis, 'DeviceOrientationEvent');
    } else {
      Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
        configurable: true,
        writable: true,
        value: originalDeviceOrientationEvent,
      });
    }
  });

  it('suavizarAnguloCircular evita saltos al cruzar 0°/360° con envolvente [-180°, 180°]', () => {
    expect(diferenciaAngularEnvolvente(355, 5)).toBe(10);
    expect(diferenciaAngularEnvolvente(5, 355)).toBe(-10);

    // Desde 355° hacia 5° con factor 0.2 -> avanza +2° hasta 357° (sin dar la vuelta por 180°)
    expect(suavizarAnguloCircular(355, 5, FACTOR_SUAVIZADO_ORIENTACION_AR)).toBeCloseTo(357, 4);
    // Desde 2° hacia 352° con factor 0.2 -> retrocede -2° hasta 0°
    expect(suavizarAnguloCircular(2, 352, FACTOR_SUAVIZADO_ORIENTACION_AR)).toBeCloseTo(0, 4);
    expect(acotarAltitudCamaraAR(-20)).toBe(12);
    expect(acotarAltitudCamaraAR(95)).toBe(85);
    expect(acotarAltitudCamaraAR(45)).toBe(45);
  });

  it('degrada limpiamente sin errores cuando DeviceOrientationEvent no existe en el dispositivo', async () => {
    Reflect.deleteProperty(globalThis, 'DeviceOrientationEvent');
    const alActualizar = vi.fn();

    const { result } = renderHook(() =>
      useOrientacionCielo({
        latitud: 40.4168,
        longitud: -3.7038,
        alActualizarOrientacion: alActualizar,
      })
    );

    let iniciado = true;
    await act(async () => {
      iniciado = await result.current.activar();
    });

    expect(iniciado).toBe(false);
    expect(result.current.activo).toBe(false);
    expect(result.current.estado).toBe('no_disponible');
    expect(result.current.estadoCalibracion).toBe('no_disponible');
    expect(result.current.precisionGrados).toBeNull();
    expect(result.current.mensajeAviso).toBe(MENSAJE_SENSORES_NO_DISPONIBLES);
    expect(alActualizar).not.toHaveBeenCalled();
    expect(mocksPantalla.activarPantallaActiva).not.toHaveBeenCalled();
  });

  it('degrada limpiamente si iOS rechaza DeviceOrientationEvent.requestPermission()', async () => {
    class MockDeviceOrientationEvent extends Event {
      static requestPermission = vi.fn(async () => 'denied' as const);
    }

    Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
      configurable: true,
      writable: true,
      value: MockDeviceOrientationEvent,
    });

    const { result } = renderHook(() =>
      useOrientacionCielo({
        latitud: 40.4168,
        longitud: -3.7038,
        alActualizarOrientacion: vi.fn(),
      })
    );

    let iniciado = true;
    await act(async () => {
      iniciado = await result.current.activar();
    });

    expect(MockDeviceOrientationEvent.requestPermission).toHaveBeenCalledTimes(1);
    expect(iniciado).toBe(false);
    expect(result.current.activo).toBe(false);
    expect(result.current.estado).toBe('no_disponible');
    expect(result.current.estadoCalibracion).toBe('no_disponible');
    expect(result.current.precisionGrados).toBeNull();
    expect(result.current.mensajeAviso).toBe(MENSAJE_SENSORES_NO_DISPONIBLES);
  });

  it('desactiva el modo suavemente tras 1200 ms sin lecturas válidas (entorno PC escritorio)', async () => {
    class MockDeviceOrientationEvent extends Event {}
    Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
      configurable: true,
      writable: true,
      value: MockDeviceOrientationEvent,
    });

    const { result } = renderHook(() =>
      useOrientacionCielo({
        latitud: 40.4168,
        longitud: -3.7038,
        alActualizarOrientacion: vi.fn(),
      })
    );

    await act(async () => {
      const ok = await result.current.activar();
      expect(ok).toBe(true);
    });

    expect(result.current.activo).toBe(true);
    expect(mocksPantalla.activarPantallaActiva).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(TIEMPO_ESPERA_LECTURA_AR_MS + 20);
    });

    expect(result.current.activo).toBe(false);
    expect(result.current.estado).toBe('no_disponible');
    expect(result.current.mensajeAviso).toBe(MENSAJE_SENSORES_NO_DISPONIBLES);
    expect(mocksPantalla.desactivarPantallaActiva).toHaveBeenCalled();
  });

  it('procesa lecturas válidas con suavizado circular y detiene seguimiento al llamar a desactivar()', async () => {
    class MockDeviceOrientationEvent extends Event {
      readonly alpha: number | null;
      readonly beta: number | null;
      readonly gamma: number | null;
      readonly absolute: boolean;

      constructor(
        tipo: string,
        init: { alpha: number | null; beta: number | null; gamma: number | null; absolute?: boolean }
      ) {
        super(tipo);
        this.alpha = init.alpha;
        this.beta = init.beta;
        this.gamma = init.gamma;
        this.absolute = Boolean(init.absolute);
      }
    }

    Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
      configurable: true,
      writable: true,
      value: MockDeviceOrientationEvent,
    });

    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(performance.now());
        return 1;
      });
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const alActualizar = vi.fn();
    const { result } = renderHook(() =>
      useOrientacionCielo({
        latitud: 40.4168,
        longitud: -3.7038,
        fechaReferencia: new Date('2026-06-15T12:00:00Z'),
        alActualizarOrientacion: alActualizar,
      })
    );

    await act(async () => {
      await result.current.activar();
    });

    act(() => {
      window.dispatchEvent(
        new MockDeviceOrientationEvent('deviceorientation', {
          alpha: 0,
          beta: 135,
          gamma: 0,
          absolute: true,
        })
      );
    });

    expect(result.current.activo).toBe(true);
    expect(result.current.estado).toBe('activo');
    expect(result.current.estadoCalibracion).toBe('calibrado');
    expect(result.current.precisionGrados).toBeNull();
    expect(alActualizar).toHaveBeenCalledTimes(1);
    const [azInicial, altInicial] = alActualizar.mock.calls[0] as [number, number];
    expect(Number.isFinite(azInicial)).toBe(true);
    expect(altInicial).toBeCloseTo(45, 1);

    // Al desactivar, futuras lecturas ya no actualizan la cámara
    act(() => {
      result.current.desactivar(true);
    });
    expect(result.current.activo).toBe(false);
    expect(result.current.estado).toBe('inactivo');
    expect(result.current.estadoCalibracion).toBe('inactivo');
    expect(result.current.precisionGrados).toBeNull();

    act(() => {
      window.dispatchEvent(
        new MockDeviceOrientationEvent('deviceorientation', {
          alpha: 90,
          beta: 120,
          gamma: 0,
          absolute: true,
        })
      );
    });
    expect(alActualizar).toHaveBeenCalledTimes(1);

    rafSpy.mockRestore();
    cancelRafSpy.mockRestore();
  });

  it('reporta calibrado, precision_media (webkitCompassAccuracy > 20) y sin_brujula_relativo según los eventos del sensor', async () => {
    class MockOrientacionExtendida extends Event {
      readonly alpha: number | null;
      readonly beta: number | null;
      readonly gamma: number | null;
      readonly absolute: boolean;
      readonly webkitCompassHeading?: number;
      readonly webkitCompassAccuracy?: number;

      constructor(
        tipo: string,
        init: {
          alpha?: number | null;
          beta?: number | null;
          gamma?: number | null;
          absolute?: boolean;
          webkitCompassHeading?: number;
          webkitCompassAccuracy?: number;
        }
      ) {
        super(tipo);
        this.alpha = init.alpha ?? null;
        this.beta = init.beta ?? null;
        this.gamma = init.gamma ?? null;
        this.absolute = Boolean(init.absolute);
        this.webkitCompassHeading = init.webkitCompassHeading;
        this.webkitCompassAccuracy = init.webkitCompassAccuracy;
      }
    }

    Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
      configurable: true,
      writable: true,
      value: MockOrientacionExtendida,
    });

    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(performance.now());
        return 1;
      });
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const { result } = renderHook(() =>
      useOrientacionCielo({
        latitud: 40.4168,
        longitud: -3.7038,
        alActualizarOrientacion: vi.fn(),
      })
    );

    expect(result.current.estadoCalibracion).toBe('inactivo');
    expect(result.current.precisionGrados).toBeNull();

    await act(async () => {
      await result.current.activar();
    });

    // Evento relativo sin brújula magnética (absolute === false y sin webkitCompassHeading)
    act(() => {
      window.dispatchEvent(
        new MockOrientacionExtendida('deviceorientation', {
          alpha: 45,
          beta: 120,
          gamma: 0,
          absolute: false,
        })
      );
    });
    expect(result.current.estadoCalibracion).toBe('sin_brujula_relativo');
    expect(result.current.precisionGrados).toBeNull();

    // Lectura iOS con precisión media (> 20°)
    act(() => {
      window.dispatchEvent(
        new MockOrientacionExtendida('deviceorientation', {
          webkitCompassHeading: 180,
          webkitCompassAccuracy: 35,
          beta: 120,
          gamma: 0,
        })
      );
    });
    expect(result.current.estadoCalibracion).toBe('precision_media');
    expect(result.current.precisionGrados).toBe(35);

    // Lectura iOS calibrada (<= 20°)
    act(() => {
      window.dispatchEvent(
        new MockOrientacionExtendida('deviceorientation', {
          webkitCompassHeading: 182,
          webkitCompassAccuracy: 12,
          beta: 120,
          gamma: 0,
        })
      );
    });
    expect(result.current.estadoCalibracion).toBe('calibrado');
    expect(result.current.precisionGrados).toBe(12);

    rafSpy.mockRestore();
    cancelRafSpy.mockRestore();
  });
});

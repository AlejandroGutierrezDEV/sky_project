// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZOOM_MAXIMO_BOVEDA, ZOOM_MINIMO_BOVEDA } from '../../../utils/skyProjection';
import {
  CAMARA_BOVEDA_INICIAL,
  ESTADO_ZOOM_INICIAL,
  PASO_ZOOM_BOVEDA,
  acotarEstadoZoomBoveda,
  calcularDeltaRotacion2D,
  calcularTiltParaAltitud,
  diferenciaAngularCorta,
  esTapSinArrastre,
  useGestosBoveda,
  type OpcionesGestosBoveda,
} from '../useGestosBoveda';

function crearCanvasMock(ancho = 640, alto = 480) {
  const canvas = document.createElement('canvas');
  const capturas = new Set<number>();

  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: ancho,
    height: alto,
    right: ancho,
    bottom: alto,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });

  const setPointerCapture = vi.fn((id: number) => {
    capturas.add(id);
  });
  const releasePointerCapture = vi.fn((id: number) => {
    capturas.delete(id);
  });
  const hasPointerCapture = vi.fn((id: number) => capturas.has(id));

  Object.defineProperty(canvas, 'setPointerCapture', {
    configurable: true,
    value: setPointerCapture,
  });
  Object.defineProperty(canvas, 'releasePointerCapture', {
    configurable: true,
    value: releasePointerCapture,
  });
  Object.defineProperty(canvas, 'hasPointerCapture', {
    configurable: true,
    value: hasPointerCapture,
  });

  return {
    canvas,
    capturas,
    setPointerCapture,
    releasePointerCapture,
    hasPointerCapture,
  };
}

function crearEventoPuntero(
  canvas: HTMLCanvasElement,
  datos: {
    pointerId: number;
    clientX: number;
    clientY: number;
    pointerType?: string;
  }
): ReactPointerEvent<HTMLCanvasElement> {
  return {
    pointerId: datos.pointerId,
    clientX: datos.clientX,
    clientY: datos.clientY,
    pointerType: datos.pointerType ?? 'mouse',
    currentTarget: canvas,
  } as unknown as ReactPointerEvent<HTMLCanvasElement>;
}

function crearEventoRueda(
  canvas: HTMLCanvasElement,
  datos: { deltaY: number; clientX?: number; clientY?: number }
): ReactWheelEvent<HTMLCanvasElement> {
  return {
    deltaY: datos.deltaY,
    clientX: datos.clientX ?? 320,
    clientY: datos.clientY ?? 240,
    currentTarget: canvas,
  } as unknown as ReactWheelEvent<HTMLCanvasElement>;
}

describe('Helpers puros de useGestosBoveda', () => {
  it('acota el zoom estrictamente a [1.0, 5.0], el pan a ±(lado * (zoom - 1)) / 2 y reinicia en <= 1.001', () => {
    expect(
      acotarEstadoZoomBoveda({ nivelZoom: 0.5, desplazamientoX: 120, desplazamientoY: -90 }, 640, 480)
    ).toEqual(ESTADO_ZOOM_INICIAL);

    expect(
      acotarEstadoZoomBoveda(
        { nivelZoom: 1.0005, desplazamientoX: 40, desplazamientoY: 40 },
        640,
        480
      )
    ).toEqual(ESTADO_ZOOM_INICIAL);

    expect(
      acotarEstadoZoomBoveda({ nivelZoom: 8.4, desplazamientoX: 9999, desplazamientoY: -9999 }, 640, 480)
    ).toEqual({
      nivelZoom: ZOOM_MAXIMO_BOVEDA,
      desplazamientoX: 1280,
      desplazamientoY: -960,
    });

    expect(
      acotarEstadoZoomBoveda({ nivelZoom: 2.0, desplazamientoX: 250, desplazamientoY: -180 }, 640, 480)
    ).toEqual({
      nivelZoom: 2.0,
      desplazamientoX: 250,
      desplazamientoY: -180,
    });
  });

  it('distingue correctamente entre toque limpio (< 6 px) y arrastre o multipuntero', () => {
    expect(esTapSinArrastre(100, 100, 103, 104, false, false)).toBe(true);
    expect(esTapSinArrastre(100, 100, 106, 100, false, false)).toBe(false);
    expect(esTapSinArrastre(100, 100, 101, 101, true, false)).toBe(false);
    expect(esTapSinArrastre(100, 100, 100, 100, false, true)).toBe(false);
  });

  it('calcula diferencia angular más corta, tilt acotado y delta de rotación circular 2D', () => {
    expect(diferenciaAngularCorta(350, 10)).toBe(20);
    expect(diferenciaAngularCorta(10, 350)).toBe(-20);
    expect(calcularTiltParaAltitud(-20)).toBe(12);
    expect(calcularTiltParaAltitud(90)).toBe(80.8);

    const delta = calcularDeltaRotacion2D(420, 240, 320, 340, {
      left: 0,
      top: 0,
      width: 640,
      height: 480,
    });
    expect(delta).toBeCloseTo(90, 5);
  });
});

describe('useGestosBoveda', () => {
  beforeEach(() => {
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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('acota el zoom entre 1.0× y 5.0× con botones y rueda, y reiniciarVista restaura cámara y zoom', () => {
    const { canvas } = crearCanvasMock();
    const canvasRef = { current: canvas };
    const onTapEnLienzo = vi.fn();

    const { result } = renderHook(() =>
      useGestosBoveda({
        canvasRef,
        modoProyeccion: '3d',
        orientacionARActiva: false,
        estaExpandido: true,
        onTapEnLienzo,
      })
    );

    expect(result.current.estadoZoom).toEqual(ESTADO_ZOOM_INICIAL);
    expect(result.current.azimutCamaraDeg).toBe(CAMARA_BOVEDA_INICIAL.rotAz);
    expect(result.current.altitudCamaraDeg).toBe(CAMARA_BOVEDA_INICIAL.tilt);

    // No baja de 1.0×
    act(() => {
      result.current.aplicarZoomDesdeBoton(-PASO_ZOOM_BOVEDA);
    });
    expect(result.current.estadoZoom.nivelZoom).toBe(ZOOM_MINIMO_BOVEDA);

    // Rueda hacia arriba incrementa y botones permiten acercar hasta el techo 5.0×
    act(() => {
      result.current.manejadoresPuntero.onWheel(crearEventoRueda(canvas, { deltaY: -120 }));
    });
    expect(result.current.estadoZoom.nivelZoom).toBe(1.25);

    act(() => {
      result.current.aplicarZoomDesdeBoton(10);
    });
    expect(result.current.estadoZoom.nivelZoom).toBe(ZOOM_MAXIMO_BOVEDA);

    // Orientar cámara y reiniciar vista vuelve a 1.0× y cámara inicial (0°, 32°)
    act(() => {
      result.current.orientarACardinal(180);
    });
    expect(result.current.azimutCamaraDeg).toBe(180);

    act(() => {
      result.current.reiniciarVista();
    });
    expect(result.current.estadoZoom).toEqual(ESTADO_ZOOM_INICIAL);
    expect(result.current.azimutCamaraDeg).toBe(CAMARA_BOVEDA_INICIAL.rotAz);
    expect(result.current.altitudCamaraDeg).toBe(CAMARA_BOVEDA_INICIAL.tilt);
  });

  it('dispara onTapEnLienzo en toque limpio y no lo dispara tras arrastre ni pinch-to-zoom', () => {
    const { canvas, releasePointerCapture } = crearCanvasMock(320, 240);
    const canvasRef = { current: canvas };
    const onTapEnLienzo = vi.fn();
    const desactivarOrientacionAR = vi.fn();
    const callbacksRaf: FrameRequestCallback[] = [];

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      callbacksRaf.push(cb);
      return callbacksRaf.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);

    const opcionesIniciales: OpcionesGestosBoveda = {
      canvasRef,
      modoProyeccion: '3d',
      orientacionARActiva: true,
      estaExpandido: true,
      anchoLogico: 640,
      altoLogico: 480,
      onTapEnLienzo,
      desactivarOrientacionAR,
    };

    const { result } = renderHook((props: OpcionesGestosBoveda) => useGestosBoveda(props), {
      initialProps: opcionesIniciales,
    });

    // 1. Tap táctil limpio (< 6 px): escala CSS 320x240 -> lógico 640x480
    act(() => {
      result.current.manejadoresPuntero.onPointerDown(
        crearEventoPuntero(canvas, { pointerId: 1, clientX: 100, clientY: 50, pointerType: 'touch' })
      );
      result.current.manejadoresPuntero.onPointerUp(
        crearEventoPuntero(canvas, { pointerId: 1, clientX: 102, clientY: 51, pointerType: 'touch' })
      );
    });

    expect(onTapEnLienzo).toHaveBeenCalledTimes(1);
    expect(onTapEnLienzo).toHaveBeenCalledWith(204, 102, true);
    expect(releasePointerCapture).toHaveBeenCalledWith(1);

    // 2. Arrastre (>= 6 px): desactiva AR, actualiza cámara y NO dispara tap
    act(() => {
      result.current.manejadoresPuntero.onPointerDown(
        crearEventoPuntero(canvas, { pointerId: 2, clientX: 150, clientY: 120 })
      );
      result.current.manejadoresPuntero.onPointerMove(
        crearEventoPuntero(canvas, { pointerId: 2, clientX: 190, clientY: 140 })
      );
    });
    expect(result.current.estaArrastrando).toBe(true);
    expect(desactivarOrientacionAR).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.manejadoresPuntero.onPointerUp(
        crearEventoPuntero(canvas, { pointerId: 2, clientX: 190, clientY: 140 })
      );
    });
    expect(result.current.estaArrastrando).toBe(false);
    expect(onTapEnLienzo).toHaveBeenCalledTimes(1);
    expect(result.current.azimutCamaraDeg).not.toBe(0);

    // 3. Pellizco multitáctil (2 dedos): escala zoom y NO dispara tap al soltar
    act(() => {
      result.current.manejadoresPuntero.onPointerDown(
        crearEventoPuntero(canvas, { pointerId: 10, clientX: 100, clientY: 120, pointerType: 'touch' })
      );
      result.current.manejadoresPuntero.onPointerDown(
        crearEventoPuntero(canvas, { pointerId: 11, clientX: 160, clientY: 120, pointerType: 'touch' })
      );
      result.current.manejadoresPuntero.onPointerMove(
        crearEventoPuntero(canvas, { pointerId: 11, clientX: 220, clientY: 120, pointerType: 'touch' })
      );
      result.current.manejadoresPuntero.onPointerUp(
        crearEventoPuntero(canvas, { pointerId: 11, clientX: 220, clientY: 120, pointerType: 'touch' })
      );
      result.current.manejadoresPuntero.onPointerUp(
        crearEventoPuntero(canvas, { pointerId: 10, clientX: 100, clientY: 120, pointerType: 'touch' })
      );
    });

    expect(result.current.estadoZoom.nivelZoom).toBeGreaterThan(1.5);
    expect(result.current.estaArrastrando).toBe(false);
    expect(onTapEnLienzo).toHaveBeenCalledTimes(1);
  });

  it('libera pointerCapture y limpia el estado de arrastre ante pointercancel y desmontaje', () => {
    const { canvas, capturas, releasePointerCapture } = crearCanvasMock();
    const canvasRef = { current: canvas };

    const { result, unmount } = renderHook(() =>
      useGestosBoveda({
        canvasRef,
        modoProyeccion: '2d',
        orientacionARActiva: false,
        estaExpandido: false,
        onTapEnLienzo: vi.fn(),
      })
    );

    act(() => {
      result.current.manejadoresPuntero.onPointerDown(
        crearEventoPuntero(canvas, { pointerId: 7, clientX: 100, clientY: 100 })
      );
      result.current.manejadoresPuntero.onPointerMove(
        crearEventoPuntero(canvas, { pointerId: 7, clientX: 140, clientY: 110 })
      );
    });
    expect(result.current.estaArrastrando).toBe(true);
    expect(capturas.has(7)).toBe(true);

    act(() => {
      result.current.manejadoresPuntero.onPointerCancel(
        crearEventoPuntero(canvas, { pointerId: 7, clientX: 140, clientY: 110 })
      );
    });
    expect(result.current.estaArrastrando).toBe(false);
    expect(capturas.has(7)).toBe(false);
    expect(releasePointerCapture).toHaveBeenCalledWith(7);

    // Captura activa al desmontar debe liberarse automáticamente
    act(() => {
      result.current.manejadoresPuntero.onPointerDown(
        crearEventoPuntero(canvas, { pointerId: 9, clientX: 120, clientY: 120 })
      );
    });
    expect(capturas.has(9)).toBe(true);

    unmount();
    expect(capturas.has(9)).toBe(false);
    expect(releasePointerCapture).toHaveBeenCalledWith(9);
  });

  it('vuela suavemente con volarHaciaObjetivoBoveda (zoom >= 2.2x, encuadre despejado y camino angular corto) y cancela al instante ante arrastre, rueda, AR o desmontaje', () => {
    // Desactivamos prefers-reduced-motion para probar la interpolación rAF real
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

    const { canvas } = crearCanvasMock(640, 480);
    const canvasRef = { current: canvas };
    const callbacksRaf = new Map<number, FrameRequestCallback>();
    let siguienteRafId = 1;

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = siguienteRafId++;
      callbacksRaf.set(id, cb);
      return id;
    });
    const cancelRafSpy = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation((id: number) => {
        callbacksRaf.delete(id);
      });

    const { result, rerender, unmount } = renderHook(
      (props: OpcionesGestosBoveda) => useGestosBoveda(props),
      {
        initialProps: {
          canvasRef,
          modoProyeccion: '2d',
          orientacionARActiva: false,
          estaExpandido: true,
          anchoLogico: 640,
          altoLogico: 480,
          onTapEnLienzo: vi.fn(),
        },
      }
    );

    const alCompletar = vi.fn();

    // 1. Vuelo desde 0° hacia azimut 20° y altitud 90° (cenit)
    act(() => {
      result.current.volarHaciaObjetivoBoveda({
        acimutDeg: 20,
        altitudDeg: 90,
        zoomObjetivo: 2.2,
        duracionMs: 500,
        alCompletar,
      });
    });

    expect(callbacksRaf.size).toBe(1);
    const primerId = Array.from(callbacksRaf.keys())[0];
    const primerCb = callbacksRaf.get(primerId)!;

    // t = 0 ms
    act(() => {
      callbacksRaf.delete(primerId);
      primerCb(1000);
    });
    expect(result.current.estadoZoom.nivelZoom).toBeCloseTo(1.0, 2);
    expect(alCompletar).not.toHaveBeenCalled();

    // t = 250 ms (mitad -> ease-out cúbico 0.875)
    const segundoId = Array.from(callbacksRaf.keys())[0];
    const segundoCb = callbacksRaf.get(segundoId)!;
    act(() => {
      callbacksRaf.delete(segundoId);
      segundoCb(1250);
    });
    expect(result.current.estadoZoom.nivelZoom).toBeGreaterThan(1.9);
    expect(result.current.estadoZoom.desplazamientoY).toBeLessThan(0);
    expect(result.current.azimutCamaraDeg).toBeCloseTo(17.5, 1);

    // t = 500 ms (fin exacto)
    const tercerId = Array.from(callbacksRaf.keys())[0];
    const tercerCb = callbacksRaf.get(tercerId)!;
    act(() => {
      callbacksRaf.delete(tercerId);
      tercerCb(1500);
    });
    expect(result.current.estadoZoom.nivelZoom).toBeCloseTo(2.2, 2);
    expect(result.current.azimutCamaraDeg).toBeCloseTo(20, 4);
    expect(alCompletar).toHaveBeenCalledTimes(1);

    // 2. Si el usuario ya hizo más zoom (p. ej. 3.2×), el vuelo NO lo reduce
    act(() => {
      result.current.aplicarZoomDesdeBoton(1.0);
    });
    expect(result.current.estadoZoom.nivelZoom).toBeGreaterThanOrEqual(3.0);
    const zoomAntesDeVuelo = result.current.estadoZoom.nivelZoom;

    act(() => {
      result.current.volarHaciaObjetivoBoveda({
        acimutDeg: 350,
        altitudDeg: 45,
        zoomObjetivo: 2.2,
        duracionMs: 500,
      });
    });

    // 3. Interrupción inmediata con rueda de ratón: cancela rAF sin luchar contra el usuario
    expect(callbacksRaf.size).toBe(1);
    const idEnVueloRueda = Array.from(callbacksRaf.keys())[0];
    act(() => {
      result.current.manejadoresPuntero.onWheel(crearEventoRueda(canvas, { deltaY: -120 }));
    });
    expect(cancelRafSpy).toHaveBeenCalledWith(idEnVueloRueda);
    expect(callbacksRaf.size).toBe(0);
    expect(result.current.estadoZoom.nivelZoom).toBeGreaterThanOrEqual(zoomAntesDeVuelo);

    // 4. Interrupción inmediata al activar Apuntar al cielo AR
    act(() => {
      result.current.volarHaciaObjetivoBoveda({
        acimutDeg: 180,
        altitudDeg: 60,
        duracionMs: 500,
      });
    });
    expect(callbacksRaf.size).toBe(1);
    const idEnVueloAR = Array.from(callbacksRaf.keys())[0];
    rerender({
      canvasRef,
      modoProyeccion: '3d',
      orientacionARActiva: true,
      estaExpandido: true,
      anchoLogico: 640,
      altoLogico: 480,
      onTapEnLienzo: vi.fn(),
    });
    expect(cancelRafSpy).toHaveBeenCalledWith(idEnVueloAR);
    expect(callbacksRaf.size).toBe(0);

    // 5. Interrupción inmediata al desmontar durante un vuelo activo
    rerender({
      canvasRef,
      modoProyeccion: '2d',
      orientacionARActiva: false,
      estaExpandido: true,
      anchoLogico: 640,
      altoLogico: 480,
      onTapEnLienzo: vi.fn(),
    });
    act(() => {
      result.current.volarHaciaObjetivoBoveda({
        acimutDeg: 90,
        altitudDeg: 30,
        duracionMs: 500,
      });
    });
    expect(callbacksRaf.size).toBe(1);
    const idEnVueloUnmount = Array.from(callbacksRaf.keys())[0];
    unmount();
    expect(cancelRafSpy).toHaveBeenCalledWith(idEnVueloUnmount);
  });

  it('aplica volarHaciaObjetivoBoveda en un único paso inmediato cuando prefers-reduced-motion está activo', () => {
    const { canvas } = crearCanvasMock(640, 480);
    const canvasRef = { current: canvas };
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame');
    const alCompletar = vi.fn();

    const { result } = renderHook(() =>
      useGestosBoveda({
        canvasRef,
        modoProyeccion: '2d',
        orientacionARActiva: false,
        estaExpandido: true,
        anchoLogico: 640,
        altoLogico: 480,
        onTapEnLienzo: vi.fn(),
      })
    );

    act(() => {
      result.current.volarHaciaObjetivoBoveda({
        acimutDeg: 145,
        altitudDeg: 90,
        zoomObjetivo: 2.2,
        alCompletar,
      });
    });

    expect(rafSpy).not.toHaveBeenCalled();
    expect(result.current.estadoZoom.nivelZoom).toBeCloseTo(2.2, 2);
    expect(result.current.estadoZoom.desplazamientoY).toBeLessThan(0);
    expect(result.current.azimutCamaraDeg).toBe(145);
    expect(alCompletar).toHaveBeenCalledTimes(1);
  });
});

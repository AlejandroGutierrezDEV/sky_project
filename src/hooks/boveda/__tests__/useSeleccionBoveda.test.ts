// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ConstelacionInteractivaMapa,
  ParametrosProyeccionBoveda,
} from '../../../types/astronomy';
import {
  RETARDO_ESTABILIZACION_HOVER_MS,
  type ConstelacionInteractiva,
  type ObjetoHover,
} from '../../../utils/skyCanvasRenderer';
import { useSeleccionBoveda } from '../useSeleccionBoveda';

function crearContextoProyeccion(nivelZoom = 1): {
  zoom: { nivelZoom: number; desplazamientoX: number; desplazamientoY: number };
  parametrosProyeccion: ParametrosProyeccionBoveda;
} {
  return {
    zoom: { nivelZoom, desplazamientoX: 0, desplazamientoY: 0 },
    parametrosProyeccion: {
      modo: '2d',
      tamanoLogico: 480,
      anchoLogico: 640,
      altoLogico: 480,
      centroX: 320,
      centroY: 240,
      radioHorizonte: 210,
      azimutCamaraDeg: 0,
      altitudCamaraDeg: 32,
      nivelZoom,
      desplazamientoX: 0,
      desplazamientoY: 0,
    },
  };
}

describe('useSeleccionBoveda', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('respeta los radios táctiles adaptativos (22 px en móvil/táctil con zoom < 1.5 vs 14 px en escritorio)', () => {
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const jupiter: ObjetoHover = {
      id: 'Jupiter',
      categoria: 'cuerpo',
      nombreCorto: 'Júpiter',
      nombre: 'Júpiter',
      subtitulo: 'Planeta',
      altitud: 60,
      acimut: 180,
      magnitud: -2.4,
      x: 320,
      y: 240,
    };

    const puntosRef = { current: [jupiter] };
    const constRef = { current: [] as ConstelacionInteractiva[] };
    const constMapaRef = { current: [] as ConstelacionInteractivaMapa[] };

    const { result } = renderHook(() =>
      useSeleccionBoveda({
        canvasRef: { current: canvas },
        obtenerContextoProyeccion: () => crearContextoProyeccion(1.0),
        puntosInteractivosRef: puntosRef,
        constelacionesInteractivasRef: constRef,
        constelacionesMapaInteractivasRef: constMapaRef,
        onSolicitarRecomposicionHover: vi.fn(),
      })
    );

    // A 19 px de distancia: fuera en escritorio (14 px), dentro en interacción táctil (22 px)
    expect(result.current.buscarAstroEnCoordenadasLogicas(339, 240, false)).toBeNull();
    expect(result.current.buscarAstroEnCoordenadasLogicas(339, 240, true)?.id).toBe('Jupiter');
  });

  it('estabiliza el hover con histéresis de 70 ms y limpia temporizadores en limpiarHover/unmount', () => {
    vi.useFakeTimers();

    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const sirio: ObjetoHover = {
      id: 'Alf CMa',
      categoria: 'estrella',
      nombreCorto: 'Sirio',
      nombre: 'Sirio',
      subtitulo: 'Estrella · Can Mayor',
      altitud: 35,
      acimut: 190,
      magnitud: -1.46,
      x: 200,
      y: 200,
    };

    const onRecomponer = vi.fn();

    const { result, unmount } = renderHook(() =>
      useSeleccionBoveda({
        canvasRef: { current: canvas },
        obtenerContextoProyeccion: () => crearContextoProyeccion(1.0),
        puntosInteractivosRef: { current: [sirio] },
        constelacionesInteractivasRef: { current: [] },
        constelacionesMapaInteractivasRef: { current: [] },
        onSolicitarRecomposicionHover: onRecomponer,
      })
    );

    act(() => {
      result.current.inspeccionarPuntero(204, 200);
    });

    // Aún no se publicó en React state antes de los 70 ms, pero hoverCanvasRef ya lo refleja
    expect(result.current.hoverCanvasRef.current?.id).toBe('Alf CMa');
    expect(result.current.hoverInfo).toBeNull();

    act(() => {
      vi.advanceTimersByTime(RETARDO_ESTABILIZACION_HOVER_MS);
    });
    expect(result.current.hoverInfo?.id).toBe('Alf CMa');

    // Retención de histéresis: mover a 18 px (< 24 px) conserva el objetivo sin saltar
    act(() => {
      result.current.inspeccionarPuntero(218, 200);
      vi.advanceTimersByTime(RETARDO_ESTABILIZACION_HOVER_MS);
    });
    expect(result.current.hoverInfo?.id).toBe('Alf CMa');

    // Limpiar hover resetea el estado y la referencia
    act(() => {
      result.current.limpiarHover();
    });
    expect(result.current.hoverCanvasRef.current).toBeNull();
    expect(result.current.hoverInfo).toBeNull();

    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

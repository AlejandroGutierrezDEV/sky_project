// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLAVE_DENSIDAD_BOVEDA_STORAGE,
  DENSIDAD_BOVEDA_POR_DEFECTO,
} from '../../../utils/astronomia/lodBoveda';
import {
  TIEMPO_AUTO_OCULTAR_HUD_MS,
  calcularResumenBadgeCapasDock,
  useOverlaysBoveda,
  type OpcionesOverlaysBoveda,
} from '../useOverlaysBoveda';

function crearOpcionesBase(
  parciales: Partial<OpcionesOverlaysBoveda> = {}
): OpcionesOverlaysBoveda {
  return {
    estaExpandido: true,
    tieneSateliteActivo: false,
    tieneAstroSeleccionado: false,
    tieneConstelacionSeleccionada: false,
    tourActivo: false,
    ...parciales,
  };
}

describe('useOverlaysBoveda', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('respeta la prioridad estricta de exclusividad mutua: satelite > astro > constelacion > tour > ninguno', () => {
    const { result, rerender } = renderHook(
      (props: OpcionesOverlaysBoveda) => useOverlaysBoveda(props),
      {
        initialProps: crearOpcionesBase({
          tieneSateliteActivo: true,
          tieneAstroSeleccionado: true,
          tieneConstelacionSeleccionada: true,
          tourActivo: true,
        }),
      }
    );

    expect(result.current.overlayInferiorActivo).toBe('satelite');

    rerender(
      crearOpcionesBase({
        tieneSateliteActivo: false,
        tieneAstroSeleccionado: true,
        tieneConstelacionSeleccionada: true,
        tourActivo: true,
      })
    );
    expect(result.current.overlayInferiorActivo).toBe('astro');

    rerender(
      crearOpcionesBase({
        tieneSateliteActivo: false,
        tieneAstroSeleccionado: false,
        tieneConstelacionSeleccionada: true,
        tourActivo: true,
      })
    );
    expect(result.current.overlayInferiorActivo).toBe('constelacion');

    rerender(
      crearOpcionesBase({
        tieneSateliteActivo: false,
        tieneAstroSeleccionado: false,
        tieneConstelacionSeleccionada: false,
        tourActivo: true,
      })
    );
    expect(result.current.overlayInferiorActivo).toBe('tour');

    rerender(crearOpcionesBase());
    expect(result.current.overlayInferiorActivo).toBe('ninguno');

    rerender(
      crearOpcionesBase({
        tieneSateliteActivo: true,
        fichaAbierta: true,
      })
    );
    expect(result.current.overlayInferiorActivo).toBe('ninguno');
  });

  it('auto-oculta el HUD tras 3500 ms en modo expandido y lo recupera con registrarInteraccionHud y mostrarHudPersistente', () => {
    vi.useFakeTimers();

    const { result } = renderHook(() => useOverlaysBoveda(crearOpcionesBase()));

    expect(result.current.hudVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(TIEMPO_AUTO_OCULTAR_HUD_MS - 100);
    });
    expect(result.current.hudVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current.hudVisible).toBe(false);

    // Recuperación mediante botón persistente "Controles HUD"
    act(() => {
      result.current.mostrarHudPersistente();
    });
    expect(result.current.hudVisible).toBe(true);

    // La interacción posterior reinicia la cuenta regresiva antes de llegar a 3500 ms
    act(() => {
      vi.advanceTimersByTime(2500);
      result.current.registrarInteraccionHud();
    });
    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(result.current.hudVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.hudVisible).toBe(false);
  });

  it('pausa el auto-ocultado mientras panelCapasAbierto es true y lo reanuda limpiamente al cerrarlo', () => {
    vi.useFakeTimers();
    const alAbrirCapas = vi.fn();

    const { result } = renderHook(() =>
      useOverlaysBoveda(crearOpcionesBase({ onAbrirPanelCapas: alAbrirCapas }))
    );

    act(() => {
      result.current.alternarPanelCapas();
    });
    expect(result.current.panelCapasAbierto).toBe(true);
    expect(alAbrirCapas).toHaveBeenCalledTimes(1);

    // Aunque pasen más de 3.5 s, el HUD sigue visible mientras el panel de capas está abierto
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(result.current.hudVisible).toBe(true);

    // Al cerrar el panel de capas, se reanuda el temporizador completo de 3500 ms
    act(() => {
      result.current.setPanelCapasAbierto(false);
    });
    expect(result.current.panelCapasAbierto).toBe(false);
    expect(result.current.hudVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(3400);
    });
    expect(result.current.hudVisible).toBe(true);

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(result.current.hudVisible).toBe(false);
  });

  it('mantiene el HUD visible en vista compacta o cuando hay un overlay activo', () => {
    vi.useFakeTimers();

    const { result, rerender } = renderHook(
      (props: OpcionesOverlaysBoveda) => useOverlaysBoveda(props),
      {
        initialProps: crearOpcionesBase({ estaExpandido: false }),
      }
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.hudVisible).toBe(true);

    rerender(crearOpcionesBase({ estaExpandido: true, tourActivo: true }));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(result.current.hudVisible).toBe(true);
  });

  it('limpia el temporizador de auto-ocultado con clearTimeout al desmontar', () => {
    vi.useFakeTimers();
    const espiaClearTimeout = vi.spyOn(window, 'clearTimeout');

    const { unmount } = renderHook(() => useOverlaysBoveda(crearOpcionesBase()));

    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(espiaClearTimeout).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('persiste densidadBoveda bajo skyproject_densidad_boveda_v1 y sanea valores corruptos a "limpia"', () => {
    window.localStorage.clear();

    // Sin clave previa arranca en "limpia"
    const { result, unmount } = renderHook(() => useOverlaysBoveda(crearOpcionesBase()));
    expect(result.current.densidadBoveda).toBe(DENSIDAD_BOVEDA_POR_DEFECTO);

    // Cambiar a "completa" actualiza estado y localStorage
    act(() => {
      result.current.setDensidadBoveda('completa');
    });
    expect(result.current.densidadBoveda).toBe('completa');
    expect(window.localStorage.getItem(CLAVE_DENSIDAD_BOVEDA_STORAGE)).toBe('completa');
    unmount();

    // Al remontar lee el valor persistido
    const remonte1 = renderHook(() => useOverlaysBoveda(crearOpcionesBase()));
    expect(remonte1.result.current.densidadBoveda).toBe('completa');
    remonte1.unmount();

    // Ante dato corrupto en localStorage sanea defensivamente a "limpia"
    window.localStorage.setItem(CLAVE_DENSIDAD_BOVEDA_STORAGE, 'valor_corrupto_xyz');
    const remonteCorrupto = renderHook(() => useOverlaysBoveda(crearOpcionesBase()));
    expect(remonteCorrupto.result.current.densidadBoveda).toBe('limpia');
    expect(window.localStorage.getItem(CLAVE_DENSIDAD_BOVEDA_STORAGE)).toBe('limpia');
    remonteCorrupto.unmount();
    window.localStorage.clear();
  });

  it('gestiona guiasCelestes y modoReticulaVisual en sesión sin crear nuevas claves en localStorage y actualiza el resumen de badge', () => {
    window.localStorage.clear();
    const { result } = renderHook(() => useOverlaysBoveda(crearOpcionesBase()));

    expect(result.current.guiasCelestes).toEqual({
      mostrarMeridianoLocal: false,
      mostrarEcuadorCeleste: false,
      mostrarEcliptica: false,
    });
    expect(result.current.modoReticulaVisual).toBe('ninguna');

    act(() => {
      result.current.alternarGuiaCeleste('mostrarMeridianoLocal');
      result.current.alternarGuiaCeleste('mostrarEcliptica');
      result.current.setModoReticulaVisual('telrad');
    });

    expect(result.current.guiasCelestes).toEqual({
      mostrarMeridianoLocal: true,
      mostrarEcuadorCeleste: false,
      mostrarEcliptica: true,
    });
    expect(result.current.modoReticulaVisual).toBe('telrad');
    expect(Object.keys(window.localStorage)).toEqual([]);

    const resumen = calcularResumenBadgeCapasDock({
      tourActivo: false,
      satelitesActivos: false,
      timeLapseActivo: false,
      reglaAngularActiva: false,
      encuadreAstrofotoActivo: false,
      guiasCelestes: result.current.guiasCelestes,
      modoReticulaVisual: result.current.modoReticulaVisual,
    });
    expect(resumen.totalActivas).toBe(3);
    expect(resumen.nombresActivos).toEqual([
      'Meridiano local',
      'Eclíptica',
      'Telrad',
    ]);

    act(() => {
      result.current.restablecerCapasPlanetario();
    });
    expect(result.current.guiasCelestes).toEqual({
      mostrarMeridianoLocal: false,
      mostrarEcuadorCeleste: false,
      mostrarEcliptica: false,
    });
    expect(result.current.modoReticulaVisual).toBe('ninguna');
  });
});

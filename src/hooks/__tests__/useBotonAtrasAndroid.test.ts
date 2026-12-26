import { describe, expect, it, vi } from 'vitest';
import {
  PRIORIDAD_ATRAS_BOVEDA,
  PRIORIDAD_ATRAS_MODAL_SUPERIOR,
  crearGestorBotonAtras,
  resolverPrioridadCierreCapa,
  type AdaptadorHistorialAtras,
} from '../useBotonAtrasAndroid';

function crearAdaptadorHistorialSimulado() {
  const pila: unknown[] = [null];
  const oyentes = new Set<() => void>();
  let totalPush = 0;
  let totalBack = 0;

  const dispararPopstate = () => {
    if (pila.length > 1) {
      pila.pop();
    }
    for (const oyente of oyentes) {
      oyente();
    }
  };

  const adaptador: AdaptadorHistorialAtras = {
    leerEstadoActual: () => pila[pila.length - 1] ?? null,
    empujarSentinela: () => {
      totalPush += 1;
      pila.push({ skyprojectCapaAtras: true });
    },
    retrocederSentinela: () => {
      totalBack += 1;
      dispararPopstate();
    },
    suscribirPopstate: (oyente) => {
      oyentes.add(oyente);
      return () => {
        oyentes.delete(oyente);
      };
    },
  };

  return {
    adaptador,
    dispararPopstate,
    obtenerTotalPush: () => totalPush,
    obtenerTotalBack: () => totalBack,
    obtenerProfundidadPila: () => pila.length,
  };
}

describe('resolverPrioridadCierreCapa', () => {
  it('devuelve null cuando no hay ninguna capa abierta', () => {
    expect(resolverPrioridadCierreCapa({})).toBeNull();
    expect(
      resolverPrioridadCierreCapa({
        overlayInferiorActivo: 'ninguno',
        bovedaExpandida: false,
      })
    ).toBeNull();
  });

  it('prioriza modales superiores (z-[60]) sobre ficha, hoja de capas, overlay inferior y bóveda inmersiva', () => {
    expect(
      resolverPrioridadCierreCapa({
        modalUbicacionAbierto: true,
        planificadorAbierto: true,
        cuadernoAbierto: true,
        contadorMeteorosAbierto: true,
        brujulaAbierta: true,
        fichaDetalleAbierta: true,
        hojaCapasAbierta: true,
        selectorSatelitesAbierto: true,
        overlayInferiorActivo: 'satelite',
        bovedaExpandida: true,
      })
    ).toBe('modal_ubicacion');

    expect(
      resolverPrioridadCierreCapa({
        planificadorAbierto: true,
        cuadernoAbierto: true,
        fichaDetalleAbierta: true,
        hojaCapasAbierta: true,
        bovedaExpandida: true,
      })
    ).toBe('modal_planificador');

    expect(
      resolverPrioridadCierreCapa({
        cuadernoAbierto: true,
        brujulaAbierta: true,
        bovedaExpandida: true,
      })
    ).toBe('modal_cuaderno');

    expect(
      resolverPrioridadCierreCapa({
        contadorMeteorosAbierto: true,
        brujulaAbierta: true,
        bovedaExpandida: true,
      })
    ).toBe('modal_meteoros');

    expect(
      resolverPrioridadCierreCapa({
        brujulaAbierta: true,
        fichaDetalleAbierta: true,
        bovedaExpandida: true,
      })
    ).toBe('modal_brujula');

    expect(
      resolverPrioridadCierreCapa({
        fichaDetalleAbierta: true,
        hojaCapasAbierta: true,
        overlayInferiorActivo: 'astro',
        bovedaExpandida: true,
      })
    ).toBe('ficha_detalle');
  });

  it('ordena correctamente hoja de capas -> selector satélites -> overlay inferior -> bóveda inmersiva', () => {
    expect(
      resolverPrioridadCierreCapa({
        hojaCapasAbierta: true,
        selectorSatelitesAbierto: true,
        overlayInferiorActivo: 'astro',
        bovedaExpandida: true,
      })
    ).toBe('hoja_capas');

    expect(
      resolverPrioridadCierreCapa({
        selectorSatelitesAbierto: true,
        reglaAngularActiva: true,
        overlayInferiorActivo: 'constelacion',
        bovedaExpandida: true,
      })
    ).toBe('selector_satelites');

    expect(
      resolverPrioridadCierreCapa({
        reglaAngularActiva: true,
        overlayInferiorActivo: 'astro',
        bovedaExpandida: true,
      })
    ).toBe('regla_angular');

    expect(
      resolverPrioridadCierreCapa({
        overlayInferiorActivo: 'tour',
        bovedaExpandida: true,
      })
    ).toBe('overlay_inferior');

    expect(
      resolverPrioridadCierreCapa({
        overlayInferiorActivo: 'ninguno',
        bovedaExpandida: true,
      })
    ).toBe('boveda_inmersiva');
  });
});

describe('crearGestorBotonAtras', () => {
  it('cierra primero el modal superior antes que la bóveda inmersiva y re-arma la sentinela para la siguiente capa', () => {
    const sim = crearAdaptadorHistorialSimulado();
    const gestor = crearGestorBotonAtras(sim.adaptador);

    const idModal = Symbol('modal');
    const idBoveda = Symbol('boveda');
    let modalAbierto = true;
    let bovedaAbierta = true;

    const cerrarModal = vi.fn(() => {
      if (!modalAbierto) return false;
      modalAbierto = false;
      return true;
    });
    const cerrarBoveda = vi.fn(() => {
      if (!bovedaAbierta) return false;
      bovedaAbierta = false;
      return true;
    });

    gestor.registrar(idBoveda, PRIORIDAD_ATRAS_BOVEDA, true, {
      cerrarCapaSuperior: cerrarBoveda,
    });
    gestor.registrar(idModal, PRIORIDAD_ATRAS_MODAL_SUPERIOR, true, {
      cerrarCapaSuperior: cerrarModal,
    });

    expect(sim.obtenerTotalPush()).toBe(1);
    expect(gestor.tieneSentinelaActiva()).toBe(true);

    // Primer botón Atrás: cierra únicamente el modal superior
    sim.dispararPopstate();
    expect(cerrarModal).toHaveBeenCalledTimes(1);
    expect(cerrarBoveda).not.toHaveBeenCalled();

    // Tras el commit de React, el modal pasa a inactivo mientras la bóveda sigue abierta -> se re-arma sentinela
    gestor.actualizar(idModal, PRIORIDAD_ATRAS_MODAL_SUPERIOR, false, {
      cerrarCapaSuperior: cerrarModal,
    });
    expect(sim.obtenerTotalPush()).toBe(2);
    expect(gestor.tieneSentinelaActiva()).toBe(true);

    // Segundo botón Atrás: cierra la bóveda inmersiva
    sim.dispararPopstate();
    expect(cerrarBoveda).toHaveBeenCalledTimes(1);

    // Tras el commit de React, no quedan capas activas -> no vuelve a empujar sentinela
    gestor.actualizar(idBoveda, PRIORIDAD_ATRAS_BOVEDA, false, {
      cerrarCapaSuperior: cerrarBoveda,
    });
    expect(sim.obtenerTotalPush()).toBe(2);
    expect(gestor.tieneSentinelaActiva()).toBe(false);
    expect(sim.obtenerProfundidadPila()).toBe(1);

    gestor.destruirParaTests();
  });

  it('limpia la entrada sentinela sin disparar cierres duplicados cuando el usuario cierra por UI o Escape', () => {
    const sim = crearAdaptadorHistorialSimulado();
    const gestor = crearGestorBotonAtras(sim.adaptador);

    const idBoveda = Symbol('boveda');
    const cerrarBoveda = vi.fn(() => true);

    gestor.registrar(idBoveda, PRIORIDAD_ATRAS_BOVEDA, true, {
      cerrarCapaSuperior: cerrarBoveda,
    });
    expect(sim.obtenerTotalPush()).toBe(1);
    expect(sim.obtenerProfundidadPila()).toBe(2);

    // El usuario cierra la bóveda con el botón "Salir" o tecla Escape
    gestor.actualizar(idBoveda, PRIORIDAD_ATRAS_BOVEDA, false, {
      cerrarCapaSuperior: cerrarBoveda,
    });

    expect(sim.obtenerTotalBack()).toBe(1);
    expect(cerrarBoveda).not.toHaveBeenCalled();
    expect(gestor.tieneSentinelaActiva()).toBe(false);
    expect(sim.obtenerProfundidadPila()).toBe(1);

    gestor.destruirParaTests();
  });
});

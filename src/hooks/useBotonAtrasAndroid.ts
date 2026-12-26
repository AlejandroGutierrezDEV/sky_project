import { useEffect, useRef } from 'react';
import type { OverlayInferiorBoveda } from '../types/astronomy';

export interface ManejadorAtrasCapas {
  /** Devuelve true si cerró una capa/modal/overlay y consumió el evento; false si debe continuar el flujo del sistema. */
  cerrarCapaSuperior: () => boolean;
}

/** Prioridad para modales superiores (`z-[60]` y ficha de detalle). */
export const PRIORIDAD_ATRAS_MODAL_SUPERIOR = 100;
/** Prioridad para capas internas de la Bóveda Celeste (hoja de capas, overlays e inmersiva). */
export const PRIORIDAD_ATRAS_BOVEDA = 50;

export type CapaCierrePrioritaria =
  | 'modal_ubicacion'
  | 'modal_planificador'
  | 'modal_cuaderno'
  | 'modal_meteoros'
  | 'modal_brujula'
  | 'ficha_detalle'
  | 'hoja_capas'
  | 'selector_satelites'
  | 'regla_angular'
  | 'overlay_inferior'
  | 'boveda_inmersiva';

export interface EstadoCapasAtras {
  modalUbicacionAbierto?: boolean;
  planificadorAbierto?: boolean;
  cuadernoAbierto?: boolean;
  contadorMeteorosAbierto?: boolean;
  brujulaAbierta?: boolean;
  fichaDetalleAbierta?: boolean;
  hojaCapasAbierta?: boolean;
  selectorSatelitesAbierto?: boolean;
  reglaAngularActiva?: boolean;
  overlayInferiorActivo?: OverlayInferiorBoveda;
  bovedaExpandida?: boolean;
}

/**
 * Resuelve la capa de mayor prioridad que debe cerrarse al pulsar el botón físico Atrás
 * en Android o la tecla Escape en escritorio:
 * modales superiores (z-[60]) -> ficha de detalle -> hoja de capas -> selector satélites -> regla angular -> overlay inferior -> bóveda inmersiva.
 */
export function resolverPrioridadCierreCapa(
  estado: Readonly<EstadoCapasAtras>
): CapaCierrePrioritaria | null {
  if (estado.modalUbicacionAbierto) return 'modal_ubicacion';
  if (estado.planificadorAbierto) return 'modal_planificador';
  if (estado.cuadernoAbierto) return 'modal_cuaderno';
  if (estado.contadorMeteorosAbierto) return 'modal_meteoros';
  if (estado.brujulaAbierta) return 'modal_brujula';
  if (estado.fichaDetalleAbierta) return 'ficha_detalle';
  if (estado.hojaCapasAbierta) return 'hoja_capas';
  if (estado.selectorSatelitesAbierto) return 'selector_satelites';
  if (estado.reglaAngularActiva) return 'regla_angular';
  if (estado.overlayInferiorActivo && estado.overlayInferiorActivo !== 'ninguno') {
    return 'overlay_inferior';
  }
  if (estado.bovedaExpandida) return 'boveda_inmersiva';
  return null;
}

const CLAVE_ESTADO_SENTINELA = 'skyprojectCapaAtras';

function esEstadoSentinela(estado: unknown): boolean {
  return (
    typeof estado === 'object' &&
    estado !== null &&
    CLAVE_ESTADO_SENTINELA in estado &&
    (estado as Record<string, unknown>)[CLAVE_ESTADO_SENTINELA] === true
  );
}

export interface AdaptadorHistorialAtras {
  leerEstadoActual: () => unknown;
  empujarSentinela: () => void;
  retrocederSentinela: () => void;
  suscribirPopstate: (oyente: () => void) => () => void;
}

export function crearAdaptadorHistorialPorDefecto(): AdaptadorHistorialAtras {
  return {
    leerEstadoActual: () => {
      if (typeof window === 'undefined' || !window.history) return null;
      return window.history.state;
    },
    empujarSentinela: () => {
      if (typeof window === 'undefined' || !window.history) return;
      try {
        window.history.pushState({ [CLAVE_ESTADO_SENTINELA]: true }, '');
      } catch {
        // Ignorar en entornos con historial restringido
      }
    },
    retrocederSentinela: () => {
      if (typeof window === 'undefined' || !window.history) return;
      try {
        window.history.back();
      } catch {
        // Ignorar en entornos con historial restringido
      }
    },
    suscribirPopstate: (oyente: () => void) => {
      if (typeof window === 'undefined') return () => undefined;
      window.addEventListener('popstate', oyente);
      return () => {
        window.removeEventListener('popstate', oyente);
      };
    },
  };
}

interface RegistroManejador {
  id: symbol;
  prioridad: number;
  activo: boolean;
  ordenRegistro: number;
  manejador: ManejadorAtrasCapas;
}

export interface GestorBotonAtras {
  registrar: (
    id: symbol,
    prioridad: number,
    activo: boolean,
    manejador: ManejadorAtrasCapas
  ) => void;
  actualizar: (
    id: symbol,
    prioridad: number,
    activo: boolean,
    manejador: ManejadorAtrasCapas
  ) => void;
  eliminar: (id: symbol) => void;
  tieneSentinelaActiva: () => boolean;
  destruirParaTests: () => void;
}

/**
 * Gestor compartido de prioridad para el botón físico Atrás en Android WebView
 * (y navegación Atrás del navegador) usando `history.pushState` / `popstate`
 * sin requerir dependencias nativas adicionales.
 */
export function crearGestorBotonAtras(
  adaptador: AdaptadorHistorialAtras
): GestorBotonAtras {
  const registros = new Map<symbol, RegistroManejador>();
  let secuencia = 0;
  let sentinelaActiva = false;
  let ignorarSiguientePopstate = false;
  let cancelarSuscripcion: (() => void) | null = null;

  const hayCapasActivas = (): boolean => {
    for (const registro of registros.values()) {
      if (registro.activo) return true;
    }
    return false;
  };

  const asegurarSuscripcion = () => {
    if (cancelarSuscripcion) return;
    cancelarSuscripcion = adaptador.suscribirPopstate(() => {
      if (ignorarSiguientePopstate) {
        ignorarSiguientePopstate = false;
        return;
      }

      if (!sentinelaActiva) return;
      sentinelaActiva = false;

      const ordenados = Array.from(registros.values())
        .filter((item) => item.activo)
        .sort((a, b) => {
          if (b.prioridad !== a.prioridad) return b.prioridad - a.prioridad;
          return b.ordenRegistro - a.ordenRegistro;
        });

      for (const item of ordenados) {
        if (item.manejador.cerrarCapaSuperior()) {
          return;
        }
      }
    });
  };

  const liberarSuscripcionSiVacio = () => {
    if (registros.size === 0 && cancelarSuscripcion) {
      cancelarSuscripcion();
      cancelarSuscripcion = null;
    }
  };

  const sincronizarSentinela = () => {
    const necesitaSentinela = hayCapasActivas();

    if (necesitaSentinela && !sentinelaActiva) {
      if (!esEstadoSentinela(adaptador.leerEstadoActual())) {
        adaptador.empujarSentinela();
      }
      sentinelaActiva = true;
      return;
    }

    if (!necesitaSentinela && sentinelaActiva) {
      sentinelaActiva = false;
      if (esEstadoSentinela(adaptador.leerEstadoActual())) {
        ignorarSiguientePopstate = true;
        adaptador.retrocederSentinela();
      }
    }
  };

  return {
    registrar: (id, prioridad, activo, manejador) => {
      asegurarSuscripcion();
      registros.set(id, {
        id,
        prioridad,
        activo,
        ordenRegistro: ++secuencia,
        manejador,
      });
      sincronizarSentinela();
    },
    actualizar: (id, prioridad, activo, manejador) => {
      const existente = registros.get(id);
      if (!existente) {
        asegurarSuscripcion();
        registros.set(id, {
          id,
          prioridad,
          activo,
          ordenRegistro: ++secuencia,
          manejador,
        });
      } else {
        existente.prioridad = prioridad;
        existente.activo = activo;
        existente.manejador = manejador;
      }
      sincronizarSentinela();
    },
    eliminar: (id) => {
      registros.delete(id);
      sincronizarSentinela();
      liberarSuscripcionSiVacio();
    },
    tieneSentinelaActiva: () => sentinelaActiva,
    destruirParaTests: () => {
      registros.clear();
      sentinelaActiva = false;
      ignorarSiguientePopstate = false;
      if (cancelarSuscripcion) {
        cancelarSuscripcion();
        cancelarSuscripcion = null;
      }
    },
  };
}

const gestorGlobalBotonAtras = crearGestorBotonAtras(
  crearAdaptadorHistorialPorDefecto()
);

export interface OpcionesUseBotonAtrasAndroid extends ManejadorAtrasCapas {
  /** Capa superior activa actualmente (o null si no hay ninguna abierta). Cambiar de capa re-arma la sentinela tras cerrar una capa anidada. */
  capaActiva: CapaCierrePrioritaria | null;
  /** Prioridad numérica descendente (los valores mayores cierran antes). */
  prioridad: number;
}

/**
 * Conecta el botón físico Atrás de Android (vía `popstate` en WebView/navegador)
 * a una jerarquía determinista de cierre de capas sin dependencias nativas extra.
 */
export function useBotonAtrasAndroid({
  capaActiva,
  prioridad,
  cerrarCapaSuperior,
}: OpcionesUseBotonAtrasAndroid): void {
  const idRef = useRef<symbol | null>(null);
  const cerrarRef = useRef(cerrarCapaSuperior);

  useEffect(() => {
    cerrarRef.current = cerrarCapaSuperior;
  }, [cerrarCapaSuperior]);

  useEffect(() => {
    if (idRef.current === null) {
      idRef.current = Symbol('manejador-atras');
    }
    gestorGlobalBotonAtras.actualizar(
      idRef.current,
      prioridad,
      capaActiva !== null,
      {
        cerrarCapaSuperior: () => cerrarRef.current(),
      }
    );
  }, [capaActiva, prioridad]);

  useEffect(() => {
    return () => {
      if (idRef.current !== null) {
        gestorGlobalBotonAtras.eliminar(idRef.current);
      }
    };
  }, []);
}

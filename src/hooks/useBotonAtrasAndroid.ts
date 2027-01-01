import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EstadoDoblePulsacionSalida,
  OverlayInferiorBoveda,
  SeccionActiva,
} from '../types/astronomy';
import {
  ESTADO_DOBLE_PULSACION_SALIDA_INICIAL,
  MENSAJE_DOBLE_PULSACION_SALIDA,
  VENTANA_CONFIRMACION_SALIDA_MS,
  detectarCapacidadesEntornoMovil,
  evaluarDoblePulsacionSalida,
  resolverAccionBotonAtras,
} from '../utils/entornoNativo';

export interface ManejadorAtrasCapas {
  /** Devuelve true si cerró una capa/modal/overlay y consumió el evento; false si debe continuar el flujo del sistema. */
  cerrarCapaSuperior: () => boolean;
}

/** Prioridad para modales superiores (`z-[60]` y ficha de detalle). */
export const PRIORIDAD_ATRAS_MODAL_SUPERIOR = 100;
/** Prioridad para capas internas de la Bóveda Celeste (hoja de capas, overlays e inmersiva). */
export const PRIORIDAD_ATRAS_BOVEDA = 50;
/** Prioridad para subpaneles, vistas secundarias y confirmación de doble pulsación en raíz. */
export const PRIORIDAD_ATRAS_NAVEGACION = 20;

export type CapaCierrePrioritaria =
  | 'modal_paleta'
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
  modalPaletaAbierto?: boolean;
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
  if (estado.modalPaletaAbierto) return 'modal_paleta';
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
      try {
        if (typeof window === 'undefined' || !window.history) return null;
        return window.history.state;
      } catch {
        return null;
      }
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
      try {
        window.addEventListener('popstate', oyente);
        return () => {
          try {
            window.removeEventListener('popstate', oyente);
          } catch {
            // Ignorar errores al liberar oyente
          }
        };
      } catch {
        return () => undefined;
      }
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

export function esEntornoConfirmacionSalidaPorDefecto(): boolean {
  const capacidades = detectarCapacidadesEntornoMovil();
  if (capacidades.esNativo || capacidades.esWebViewAndroid) {
    return true;
  }
  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches
    ) {
      return true;
    }
  } catch {
    // Entornos sin matchMedia
  }
  return false;
}

export interface OpcionesNavegacionAtrasRaiz {
  seccionActiva: SeccionActiva;
  enSubpanelSecundario: boolean;
  cerrarSubpanel: () => void;
  volverACielo: () => void;
  /** Activa el aviso de doble pulsación en raíz (por defecto en Android/Capacitor o PWA standalone). */
  confirmarSalidaEnRaiz?: boolean;
  ventanaConfirmacionMs?: number;
  obtenerAhoraMs?: () => number;
}

export interface OpcionesUseBotonAtrasAndroid extends ManejadorAtrasCapas {
  /** Capa superior activa actualmente (o null si no hay ninguna abierta). Cambiar de capa re-arma la sentinela tras cerrar una capa anidada. */
  capaActiva: CapaCierrePrioritaria | null;
  /** Prioridad numérica descendente (los valores mayores cierran antes). */
  prioridad: number;
  /** Opcional: conecta la jerarquía de subpanel -> vista secundaria -> doble pulsación en raíz. */
  navegacionRaiz?: OpcionesNavegacionAtrasRaiz;
  /** Gestor inyectable para pruebas deterministas. */
  gestor?: GestorBotonAtras;
}

export interface ResultadoUseBotonAtrasAndroid {
  mostrarAvisoSalida: boolean;
  mensajeAvisoSalida: string;
  ocultarAvisoSalida: () => void;
}

/**
 * Conecta el botón físico Atrás de Android (vía `popstate` en WebView/navegador)
 * a una jerarquía determinista de cierre de capas sin dependencias nativas extra,
 * incorporando opcionalmente navegación de subpaneles/secciones y confirmación
 * por doble pulsación (`<= 2000 ms`) en la raíz.
 */
export function useBotonAtrasAndroid({
  capaActiva,
  prioridad,
  cerrarCapaSuperior,
  navegacionRaiz,
  gestor = gestorGlobalBotonAtras,
}: OpcionesUseBotonAtrasAndroid): ResultadoUseBotonAtrasAndroid {
  const idRef = useRef<symbol | null>(null);
  const idRaizRef = useRef<symbol | null>(null);
  const cerrarRef = useRef(cerrarCapaSuperior);
  const navegacionRaizRef = useRef(navegacionRaiz);
  const gestorRef = useRef(gestor);
  const temporizadorSalidaRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ventanaConfirmacionMs =
    navegacionRaiz?.ventanaConfirmacionMs ?? VENTANA_CONFIRMACION_SALIDA_MS;

  const estadoSalidaRef = useRef<EstadoDoblePulsacionSalida>({
    ...ESTADO_DOBLE_PULSACION_SALIDA_INICIAL,
    ventanaConfirmacionMs,
  });

  const [mostrarAvisoSalida, setMostrarAvisoSalida] = useState(false);

  const limpiarTemporizadorSalida = useCallback(() => {
    if (temporizadorSalidaRef.current !== null) {
      globalThis.clearTimeout(temporizadorSalidaRef.current);
      temporizadorSalidaRef.current = null;
    }
  }, []);

  const ocultarAvisoSalida = useCallback(() => {
    limpiarTemporizadorSalida();
    estadoSalidaRef.current = {
      ultimoIntentoMs: null,
      mostrarAvisoSalida: false,
      ventanaConfirmacionMs,
    };
    setMostrarAvisoSalida(false);
  }, [limpiarTemporizadorSalida, ventanaConfirmacionMs]);

  useEffect(() => {
    cerrarRef.current = cerrarCapaSuperior;
  }, [cerrarCapaSuperior]);

  useEffect(() => {
    navegacionRaizRef.current = navegacionRaiz;
  }, [navegacionRaiz]);

  useEffect(() => {
    gestorRef.current = gestor;
  }, [gestor]);

  useEffect(() => {
    if (idRef.current === null) {
      idRef.current = Symbol('manejador-atras');
    }
    gestor.actualizar(idRef.current, prioridad, capaActiva !== null, {
      cerrarCapaSuperior: () => cerrarRef.current(),
    });
  }, [capaActiva, prioridad, gestor]);

  const tieneNavegacionRaiz = navegacionRaiz !== undefined;
  const seccionActivaRaiz = navegacionRaiz?.seccionActiva ?? 'cielo';
  const enSubpanelSecundarioRaiz = navegacionRaiz?.enSubpanelSecundario ?? false;
  const confirmarSalidaEnRaiz =
    navegacionRaiz?.confirmarSalidaEnRaiz ??
    (tieneNavegacionRaiz ? esEntornoConfirmacionSalidaPorDefecto() : false);

  const accionRaiz = tieneNavegacionRaiz
    ? resolverAccionBotonAtras({
        hayModalAbierto: false,
        hayHojaDockAbierta: false,
        bovedaExpandida: false,
        enSubpanelSecundario: enSubpanelSecundarioRaiz,
        seccionActiva: seccionActivaRaiz,
      })
    : null;

  const avisoSalidaVisible =
    mostrarAvisoSalida && capaActiva === null && accionRaiz === 'salir_app';

  const manejadorRaizActivo =
    tieneNavegacionRaiz &&
    (accionRaiz === 'subpanel' ||
      accionRaiz === 'vista_secundaria' ||
      (accionRaiz === 'salir_app' && confirmarSalidaEnRaiz && !avisoSalidaVisible));

  // Si se abre una capa superior o se abandona la raíz, limpia el temporizador y el estado interno
  useEffect(() => {
    if (capaActiva !== null || accionRaiz !== 'salir_app') {
      limpiarTemporizadorSalida();
      estadoSalidaRef.current = {
        ultimoIntentoMs: null,
        mostrarAvisoSalida: false,
        ventanaConfirmacionMs,
      };
      if (mostrarAvisoSalida) {
        temporizadorSalidaRef.current = globalThis.setTimeout(() => {
          temporizadorSalidaRef.current = null;
          setMostrarAvisoSalida(false);
        }, 0);
      }
    }
  }, [
    capaActiva,
    accionRaiz,
    mostrarAvisoSalida,
    limpiarTemporizadorSalida,
    ventanaConfirmacionMs,
  ]);

  useEffect(() => {
    if (!tieneNavegacionRaiz) {
      if (idRaizRef.current !== null) {
        gestor.eliminar(idRaizRef.current);
      }
      return;
    }

    if (idRaizRef.current === null) {
      idRaizRef.current = Symbol('manejador-atras-raiz');
    }

    gestor.actualizar(
      idRaizRef.current,
      PRIORIDAD_ATRAS_NAVEGACION,
      manejadorRaizActivo,
      {
        cerrarCapaSuperior: () => {
          const config = navegacionRaizRef.current;
          if (!config) return false;

          const nivel = resolverAccionBotonAtras({
            hayModalAbierto: false,
            hayHojaDockAbierta: false,
            bovedaExpandida: false,
            enSubpanelSecundario: config.enSubpanelSecundario,
            seccionActiva: config.seccionActiva,
          });

          if (nivel === 'subpanel') {
            ocultarAvisoSalida();
            config.cerrarSubpanel();
            return true;
          }

          if (nivel === 'vista_secundaria') {
            ocultarAvisoSalida();
            config.volverACielo();
            return true;
          }

          const ahoraMs =
            typeof config.obtenerAhoraMs === 'function'
              ? config.obtenerAhoraMs()
              : Date.now();
          const evaluacion = evaluarDoblePulsacionSalida(
            estadoSalidaRef.current,
            ahoraMs
          );
          estadoSalidaRef.current = evaluacion.siguienteEstado;

          if (evaluacion.accion === 'avisar') {
            setMostrarAvisoSalida(true);
            limpiarTemporizadorSalida();
            temporizadorSalidaRef.current = globalThis.setTimeout(() => {
              temporizadorSalidaRef.current = null;
              estadoSalidaRef.current = {
                ultimoIntentoMs: null,
                mostrarAvisoSalida: false,
                ventanaConfirmacionMs: evaluacion.siguienteEstado.ventanaConfirmacionMs,
              };
              setMostrarAvisoSalida(false);
            }, evaluacion.siguienteEstado.ventanaConfirmacionMs);
            return true;
          }

          limpiarTemporizadorSalida();
          setMostrarAvisoSalida(false);
          return false;
        },
      }
    );
  }, [
    tieneNavegacionRaiz,
    seccionActivaRaiz,
    enSubpanelSecundarioRaiz,
    manejadorRaizActivo,
    avisoSalidaVisible,
    gestor,
    limpiarTemporizadorSalida,
    ocultarAvisoSalida,
  ]);

  useEffect(() => {
    return () => {
      limpiarTemporizadorSalida();
      if (idRef.current !== null) {
        gestorRef.current.eliminar(idRef.current);
      }
      if (idRaizRef.current !== null) {
        gestorRef.current.eliminar(idRaizRef.current);
      }
    };
  }, [limpiarTemporizadorSalida]);

  return {
    mostrarAvisoSalida: avisoSalidaVisible,
    mensajeAvisoSalida: MENSAJE_DOBLE_PULSACION_SALIDA,
    ocultarAvisoSalida,
  };
}

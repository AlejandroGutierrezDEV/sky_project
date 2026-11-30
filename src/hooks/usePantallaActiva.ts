import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { KeepAwake } from '@capacitor-community/keep-awake';
import type { EstadoPantallaActiva } from '../types/astronomy';

export interface WakeLockSentinelMinimo {
  readonly released: boolean;
  release(): Promise<void>;
  addEventListener?: (tipo: 'release', oyente: () => void) => void;
  removeEventListener?: (tipo: 'release', oyente: () => void) => void;
}

export interface NavegadorConWakeLock {
  wakeLock?: {
    request(tipo: 'screen'): Promise<WakeLockSentinelMinimo>;
  };
}

export interface AdaptadorPantallaActiva {
  esNativo: () => boolean;
  soportadoWeb: () => boolean;
  soportadoNativo: () => Promise<boolean>;
  activarNativo: () => Promise<void>;
  liberarNativo: () => Promise<void>;
  solicitarWakeLockWeb: () => Promise<WakeLockSentinelMinimo | null>;
  obtenerVisibilidad: () => DocumentVisibilityState;
  suscribirVisibilidad: (oyente: () => void) => () => void;
}

const MENSAJE_NO_SOPORTADO =
  'Tu dispositivo o navegador no permite mantener la pantalla encendida automáticamente.';
const MENSAJE_ERROR_ACTIVACION =
  'No se pudo mantener la pantalla activa. Comprueba el ahorro de batería o los permisos.';

function obtenerNavegadorWakeLock(): NavegadorConWakeLock | null {
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as NavegadorConWakeLock;
}

export function crearAdaptadorPantallaActivaPorDefecto(): AdaptadorPantallaActiva {
  return {
    esNativo: () => Capacitor.isNativePlatform(),
    soportadoWeb: () => {
      const nav = obtenerNavegadorWakeLock();
      return typeof nav?.wakeLock?.request === 'function';
    },
    soportadoNativo: async () => {
      try {
        const res = await KeepAwake.isSupported();
        return Boolean(res?.isSupported);
      } catch {
        return true;
      }
    },
    activarNativo: async () => {
      await KeepAwake.keepAwake();
    },
    liberarNativo: async () => {
      await KeepAwake.allowSleep();
    },
    solicitarWakeLockWeb: async () => {
      const nav = obtenerNavegadorWakeLock();
      if (typeof nav?.wakeLock?.request !== 'function') {
        return null;
      }
      return nav.wakeLock.request('screen');
    },
    obtenerVisibilidad: () => {
      if (typeof document === 'undefined') return 'visible';
      return document.visibilityState;
    },
    suscribirVisibilidad: (oyente: () => void) => {
      if (typeof document === 'undefined') return () => undefined;
      document.addEventListener('visibilitychange', oyente);
      return () => {
        document.removeEventListener('visibilitychange', oyente);
      };
    },
  };
}

export interface GestorPantallaActiva {
  detectarSoporteInicial: () => boolean;
  verificarSoporte: () => Promise<boolean>;
  retener: (token: symbol) => Promise<{ activa: boolean; error: string | null }>;
  liberar: (token: symbol) => Promise<void>;
  tieneRetencion: (token: symbol) => boolean;
  obtenerTotalRetenciones: () => number;
  estaFisicamenteActiva: () => boolean;
  suscribirCambioEstado: (oyente: (activa: boolean) => void) => () => void;
  destruirParaTests: () => void;
}

/**
 * Crea un gestor compartido con conteo de retenciones para coordinar múltiples consumidores
 * (p. ej. el interruptor manual del Navbar y la apertura automática de Compass3DModal).
 */
export function crearGestorPantallaActiva(
  adaptador: AdaptadorPantallaActiva
): GestorPantallaActiva {
  const tokensActivos = new Set<symbol>();
  const oyentesEstado = new Set<(activa: boolean) => void>();
  let bloqueoFisicoActivo = false;
  let sentinelWeb: WakeLockSentinelMinimo | null = null;
  let oyenteReleaseSentinel: (() => void) | null = null;
  let cancelarVisibilidad: (() => void) | null = null;
  let numeroOperacion = 0;

  const notificarEstado = (activa: boolean) => {
    for (const oyente of oyentesEstado) {
      oyente(activa);
    }
  };

  const desvincularSentinelWeb = () => {
    if (sentinelWeb && oyenteReleaseSentinel && typeof sentinelWeb.removeEventListener === 'function') {
      sentinelWeb.removeEventListener('release', oyenteReleaseSentinel);
    }
    sentinelWeb = null;
    oyenteReleaseSentinel = null;
  };

  const liberarBloqueoFisico = async (): Promise<void> => {
    const operacion = ++numeroOperacion;
    const sentinelPrevio = sentinelWeb;
    desvincularSentinelWeb();

    try {
      if (adaptador.esNativo()) {
        await adaptador.liberarNativo();
      } else if (sentinelPrevio && !sentinelPrevio.released) {
        await sentinelPrevio.release();
      }
    } catch {
      // Ignorar errores al liberar si el SO o el navegador ya soltaron el bloqueo
    } finally {
      if (operacion === numeroOperacion) {
        bloqueoFisicoActivo = false;
        notificarEstado(false);
      }
    }
  };

  const adquirirBloqueoFisico = async (): Promise<{ activa: boolean; error: string | null }> => {
    if (tokensActivos.size === 0) {
      return { activa: false, error: null };
    }

    if (adaptador.obtenerVisibilidad() === 'hidden') {
      bloqueoFisicoActivo = false;
      notificarEstado(false);
      return { activa: false, error: null };
    }

    if (bloqueoFisicoActivo) {
      return { activa: true, error: null };
    }

    const operacion = ++numeroOperacion;

    try {
      if (adaptador.esNativo()) {
        await adaptador.activarNativo();
        if (operacion !== numeroOperacion || tokensActivos.size === 0) {
          if (tokensActivos.size === 0) {
            await adaptador.liberarNativo().catch(() => undefined);
          }
          return { activa: bloqueoFisicoActivo, error: null };
        }
        bloqueoFisicoActivo = true;
        notificarEstado(true);
        return { activa: true, error: null };
      }

      if (!adaptador.soportadoWeb()) {
        bloqueoFisicoActivo = false;
        notificarEstado(false);
        return { activa: false, error: MENSAJE_NO_SOPORTADO };
      }

      const sentinel = await adaptador.solicitarWakeLockWeb();
      if (!sentinel) {
        bloqueoFisicoActivo = false;
        notificarEstado(false);
        return { activa: false, error: MENSAJE_NO_SOPORTADO };
      }

      if (operacion !== numeroOperacion || tokensActivos.size === 0) {
        await sentinel.release().catch(() => undefined);
        return { activa: bloqueoFisicoActivo, error: null };
      }

      desvincularSentinelWeb();
      sentinelWeb = sentinel;
      oyenteReleaseSentinel = () => {
        if (sentinelWeb === sentinel) {
          desvincularSentinelWeb();
          bloqueoFisicoActivo = false;
          notificarEstado(false);
        }
      };
      if (typeof sentinel.addEventListener === 'function') {
        sentinel.addEventListener('release', oyenteReleaseSentinel);
      }

      bloqueoFisicoActivo = true;
      notificarEstado(true);
      return { activa: true, error: null };
    } catch {
      bloqueoFisicoActivo = false;
      notificarEstado(false);
      return { activa: false, error: MENSAJE_ERROR_ACTIVACION };
    }
  };

  const manejarCambioVisibilidad = () => {
    if (tokensActivos.size === 0) return;
    if (adaptador.obtenerVisibilidad() === 'hidden') {
      void liberarBloqueoFisico();
    } else if (adaptador.obtenerVisibilidad() === 'visible') {
      void adquirirBloqueoFisico();
    }
  };

  const asegurarSuscripcionVisibilidad = () => {
    if (!cancelarVisibilidad) {
      cancelarVisibilidad = adaptador.suscribirVisibilidad(manejarCambioVisibilidad);
    }
  };

  const liberarSuscripcionVisibilidadSiVacio = () => {
    if (tokensActivos.size === 0 && cancelarVisibilidad) {
      cancelarVisibilidad();
      cancelarVisibilidad = null;
    }
  };

  return {
    detectarSoporteInicial: () => adaptador.esNativo() || adaptador.soportadoWeb(),
    verificarSoporte: async () => {
      if (adaptador.esNativo()) {
        return adaptador.soportadoNativo();
      }
      return adaptador.soportadoWeb();
    },
    retener: async (token: symbol) => {
      tokensActivos.add(token);
      asegurarSuscripcionVisibilidad();
      return adquirirBloqueoFisico();
    },
    liberar: async (token: symbol) => {
      if (!tokensActivos.has(token)) return;
      tokensActivos.delete(token);
      if (tokensActivos.size === 0) {
        liberarSuscripcionVisibilidadSiVacio();
        await liberarBloqueoFisico();
      }
    },
    tieneRetencion: (token: symbol) => tokensActivos.has(token),
    obtenerTotalRetenciones: () => tokensActivos.size,
    estaFisicamenteActiva: () => bloqueoFisicoActivo,
    suscribirCambioEstado: (oyente: (activa: boolean) => void) => {
      oyentesEstado.add(oyente);
      return () => {
        oyentesEstado.delete(oyente);
      };
    },
    destruirParaTests: () => {
      tokensActivos.clear();
      oyentesEstado.clear();
      desvincularSentinelWeb();
      bloqueoFisicoActivo = false;
      if (cancelarVisibilidad) {
        cancelarVisibilidad();
        cancelarVisibilidad = null;
      }
    },
  };
}

const gestorGlobalPantallaActiva = crearGestorPantallaActiva(
  crearAdaptadorPantallaActivaPorDefecto()
);

export interface OpcionesUsePantallaActiva {
  /** Si es true, adquiere el bloqueo automáticamente al montar y lo libera al desmontar. */
  activarAlMontar?: boolean;
}

export interface ResultadoUsePantallaActiva {
  pantallaActiva: boolean;
  soportada: boolean;
  errorPantallaActiva: string | null;
  activarPantallaActiva: () => Promise<boolean>;
  desactivarPantallaActiva: () => Promise<void>;
  alternarPantallaActiva: () => Promise<void>;
}

/**
 * Mantiene la pantalla encendida usando `@capacitor-community/keep-awake` en plataformas
 * nativas y Screen Wake Lock API (`navigator.wakeLock`) en navegadores web compatibles.
 */
export function usePantallaActiva(
  opciones?: OpcionesUsePantallaActiva
): ResultadoUsePantallaActiva {
  const activarAlMontar = opciones?.activarAlMontar === true;
  const [token] = useState<symbol>(() => Symbol('pantalla-activa'));
  const montadoRef = useRef<boolean>(true);
  const solicitadaPorInstanciaRef = useRef<boolean>(false);

  const [estado, setEstado] = useState<EstadoPantallaActiva>(() => ({
    activa: false,
    soportada: gestorGlobalPantallaActiva.detectarSoporteInicial(),
    error: null,
  }));

  useEffect(() => {
    montadoRef.current = true;

    void gestorGlobalPantallaActiva.verificarSoporte().then((soportada) => {
      if (!montadoRef.current) return;
      setEstado((prev) => (prev.soportada === soportada ? prev : { ...prev, soportada }));
    });

    const cancelarEstado = gestorGlobalPantallaActiva.suscribirCambioEstado((fisicamenteActiva) => {
      if (!montadoRef.current) return;
      const activaParaInstancia = solicitadaPorInstanciaRef.current && fisicamenteActiva;
      setEstado((prev) =>
        prev.activa === activaParaInstancia ? prev : { ...prev, activa: activaParaInstancia }
      );
    });

    if (activarAlMontar) {
      solicitadaPorInstanciaRef.current = true;
      void gestorGlobalPantallaActiva.retener(token).then(({ activa, error }) => {
        if (!montadoRef.current) return;
        setEstado((prev) => ({
          ...prev,
          activa: solicitadaPorInstanciaRef.current && activa,
          error,
        }));
      });
    }

    return () => {
      montadoRef.current = false;
      solicitadaPorInstanciaRef.current = false;
      cancelarEstado();
      void gestorGlobalPantallaActiva.liberar(token);
    };
  }, [activarAlMontar, token]);

  const activarPantallaActiva = useCallback(async (): Promise<boolean> => {
    solicitadaPorInstanciaRef.current = true;
    const { activa, error } = await gestorGlobalPantallaActiva.retener(token);
    if (!activa && error) {
      solicitadaPorInstanciaRef.current = false;
      await gestorGlobalPantallaActiva.liberar(token);
    }
    if (montadoRef.current) {
      setEstado((prev) => ({
        ...prev,
        activa: solicitadaPorInstanciaRef.current && activa,
        error,
      }));
    }
    return activa;
  }, [token]);

  const desactivarPantallaActiva = useCallback(async (): Promise<void> => {
    solicitadaPorInstanciaRef.current = false;
    await gestorGlobalPantallaActiva.liberar(token);
    if (montadoRef.current) {
      setEstado((prev) => ({ ...prev, activa: false, error: null }));
    }
  }, [token]);

  const alternarPantallaActiva = useCallback(async (): Promise<void> => {
    if (solicitadaPorInstanciaRef.current) {
      await desactivarPantallaActiva();
    } else {
      await activarPantallaActiva();
    }
  }, [activarPantallaActiva, desactivarPantallaActiva]);

  return {
    pantallaActiva: estado.activa,
    soportada: estado.soportada,
    errorPantallaActiva: estado.error,
    activarPantallaActiva,
    desactivarPantallaActiva,
    alternarPantallaActiva,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { KeepAwake } from '@capacitor-community/keep-awake';
import type { EstadoPantallaActiva } from '../types/astronomy';
import { esPlataformaNativaSegura } from '../utils/entornoNativo';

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
  suscribirPageHide?: (oyente: () => void) => () => void;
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
    esNativo: () => esPlataformaNativaSegura(),
    soportadoWeb: () => {
      try {
        const nav = obtenerNavegadorWakeLock();
        return typeof nav?.wakeLock?.request === 'function';
      } catch {
        return false;
      }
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
      try {
        if (typeof document === 'undefined') return 'visible';
        if (document.hidden === true) return 'hidden';
        return document.visibilityState;
      } catch {
        return 'visible';
      }
    },
    suscribirVisibilidad: (oyente: () => void) => {
      try {
        if (typeof document === 'undefined') return () => undefined;
        document.addEventListener('visibilitychange', oyente);
        return () => {
          try {
            document.removeEventListener('visibilitychange', oyente);
          } catch {
            // Ignorar errores al limpiar oyentes
          }
        };
      } catch {
        return () => undefined;
      }
    },
    suscribirPageHide: (oyente: () => void) => {
      try {
        if (typeof window === 'undefined') return () => undefined;
        window.addEventListener('pagehide', oyente);
        return () => {
          try {
            window.removeEventListener('pagehide', oyente);
          } catch {
            // Ignorar errores al limpiar oyentes
          }
        };
      } catch {
        return () => undefined;
      }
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
  let adquisicionEnCurso: Promise<{ activa: boolean; error: string | null }> | null = null;
  let sentinelWeb: WakeLockSentinelMinimo | null = null;
  let oyenteReleaseSentinel: (() => void) | null = null;
  let cancelarVisibilidad: (() => void) | null = null;
  let cancelarPageHide: (() => void) | null = null;
  let numeroOperacion = 0;

  const notificarEstado = (activa: boolean) => {
    for (const oyente of oyentesEstado) {
      oyente(activa);
    }
  };

  const desvincularSentinelWeb = () => {
    if (sentinelWeb && oyenteReleaseSentinel && typeof sentinelWeb.removeEventListener === 'function') {
      try {
        sentinelWeb.removeEventListener('release', oyenteReleaseSentinel);
      } catch {
        // Ignorar errores al desvincular sentinel
      }
    }
    sentinelWeb = null;
    oyenteReleaseSentinel = null;
  };

  const liberarBloqueoFisico = async (): Promise<void> => {
    const operacion = ++numeroOperacion;
    const habiaBloqueoOEnCurso =
      bloqueoFisicoActivo || adquisicionEnCurso !== null || sentinelWeb !== null;
    adquisicionEnCurso = null;

    if (!habiaBloqueoOEnCurso) {
      return;
    }

    const sentinelPrevio = sentinelWeb;
    desvincularSentinelWeb();
    bloqueoFisicoActivo = false;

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

    if (adquisicionEnCurso) {
      return adquisicionEnCurso;
    }

    const operacion = ++numeroOperacion;

    const promesaAdquisicion = (async (): Promise<{ activa: boolean; error: string | null }> => {
      try {
        if (adaptador.esNativo()) {
          await adaptador.activarNativo();
          if (
            operacion !== numeroOperacion ||
            tokensActivos.size === 0 ||
            adaptador.obtenerVisibilidad() === 'hidden'
          ) {
            if (tokensActivos.size === 0 || adaptador.obtenerVisibilidad() === 'hidden') {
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

        if (
          operacion !== numeroOperacion ||
          tokensActivos.size === 0 ||
          adaptador.obtenerVisibilidad() === 'hidden'
        ) {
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
      } finally {
        if (operacion === numeroOperacion) {
          adquisicionEnCurso = null;
        }
      }
    })();

    adquisicionEnCurso = promesaAdquisicion;
    return promesaAdquisicion;
  };

  const manejarCambioVisibilidad = () => {
    if (tokensActivos.size === 0) return;
    if (adaptador.obtenerVisibilidad() === 'hidden') {
      void liberarBloqueoFisico();
    } else if (adaptador.obtenerVisibilidad() === 'visible') {
      void adquirirBloqueoFisico();
    }
  };

  const manejarPageHide = () => {
    if (tokensActivos.size === 0) return;
    void liberarBloqueoFisico();
  };

  const asegurarSuscripcionesCicloVida = () => {
    if (!cancelarVisibilidad) {
      cancelarVisibilidad = adaptador.suscribirVisibilidad(manejarCambioVisibilidad);
    }
    if (!cancelarPageHide && typeof adaptador.suscribirPageHide === 'function') {
      cancelarPageHide = adaptador.suscribirPageHide(manejarPageHide);
    }
  };

  const liberarSuscripcionesSiVacio = () => {
    if (tokensActivos.size === 0) {
      if (cancelarVisibilidad) {
        cancelarVisibilidad();
        cancelarVisibilidad = null;
      }
      if (cancelarPageHide) {
        cancelarPageHide();
        cancelarPageHide = null;
      }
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
      asegurarSuscripcionesCicloVida();
      return adquirirBloqueoFisico();
    },
    liberar: async (token: symbol) => {
      if (!tokensActivos.has(token)) return;
      tokensActivos.delete(token);
      if (tokensActivos.size === 0) {
        liberarSuscripcionesSiVacio();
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
      adquisicionEnCurso = null;
      desvincularSentinelWeb();
      bloqueoFisicoActivo = false;
      if (cancelarVisibilidad) {
        cancelarVisibilidad();
        cancelarVisibilidad = null;
      }
      if (cancelarPageHide) {
        cancelarPageHide();
        cancelarPageHide = null;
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

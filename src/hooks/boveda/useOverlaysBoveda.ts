import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DensidadBoveda,
  EstadoCapasActivasDock,
  OverlayInferiorBoveda,
  ResumenBadgeCapasDock,
} from '../../types/astronomy';
import {
  CLAVE_DENSIDAD_BOVEDA_STORAGE,
  DENSIDAD_BOVEDA_POR_DEFECTO,
  normalizarDensidadBoveda,
} from '../../utils/astronomia/lodBoveda';
import { resolverOverlayInferiorBoveda } from '../../utils/skyProjection';

/** Retraso por defecto (ms) para auto-ocultar el HUD en Bóveda Inmersiva tras inactividad. */
export const TIEMPO_AUTO_OCULTAR_HUD_MS = 3500;

function leerDensidadBovedaPersistida(): DensidadBoveda {
  if (typeof window === 'undefined') {
    return DENSIDAD_BOVEDA_POR_DEFECTO;
  }
  try {
    const crudo = window.localStorage.getItem(CLAVE_DENSIDAD_BOVEDA_STORAGE);
    if (crudo === null) return DENSIDAD_BOVEDA_POR_DEFECTO;
    const normalizada = normalizarDensidadBoveda(crudo);
    if (normalizada !== crudo) {
      window.localStorage.setItem(CLAVE_DENSIDAD_BOVEDA_STORAGE, normalizada);
    }
    return normalizada;
  } catch {
    return DENSIDAD_BOVEDA_POR_DEFECTO;
  }
}

function guardarDensidadBovedaPersistida(densidad: DensidadBoveda): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CLAVE_DENSIDAD_BOVEDA_STORAGE, densidad);
  } catch {
    // Ignora errores de cuota o modo privado sin interrumpir la interacción
  }
}

/**
 * Calcula de forma pura el conteo y listado de capas/herramientas activas
 * del dock para mostrar el badge numérico y el `aria-label` descriptivo.
 */
export function calcularResumenBadgeCapasDock(
  estado: Readonly<EstadoCapasActivasDock>
): ResumenBadgeCapasDock {
  const nombresActivos: string[] = [];

  if (estado.tourActivo) nombresActivos.push('Tour nocturno');
  if (estado.satelitesActivos) nombresActivos.push('Satélites');
  if (estado.timeLapseActivo) nombresActivos.push('Time-Lapse');
  if (estado.reglaAngularActiva) nombresActivos.push('Regla angular');
  if (estado.encuadreAstrofotoActivo) nombresActivos.push('Encuadre astrofoto');

  const totalActivas = nombresActivos.length;
  const ariaLabelBotonCapas =
    totalActivas === 0
      ? 'Capas / Herramientas de la bóveda'
      : totalActivas === 1
        ? `Capas y herramientas (1 activa: ${nombresActivos[0]})`
        : `Capas y herramientas (${totalActivas} activas: ${nombresActivos.join(', ')})`;

  return {
    totalActivas,
    nombresActivos,
    ariaLabelBotonCapas,
  };
}

export interface OpcionesOverlaysBoveda {
  estaExpandido: boolean;
  tieneSateliteActivo: boolean;
  tieneAstroSeleccionado: boolean;
  tieneConstelacionSeleccionada: boolean;
  tourActivo: boolean;
  retrasoAutoOcultadoMs?: number; // por defecto 3500
  /** Indica si la ficha técnica modal completa está abierta (suprime tarjetas inferiores). */
  fichaAbierta?: boolean;
  /** Condiciones externas adicionales que pausan el auto-ocultado (p. ej. Time-Lapse, foco o modales superiores). */
  bloquearAutoOcultado?: boolean;
  /** Callback opcional ejecutado al abrir la hoja de capas/herramientas (p. ej. para cerrar selectores hermanos). */
  onAbrirPanelCapas?: () => void;
}

export interface ResultadoOverlaysBoveda {
  overlayInferiorActivo: OverlayInferiorBoveda;
  hudVisible: boolean;
  panelCapasAbierto: boolean;
  setPanelCapasAbierto: (abierto: boolean) => void;
  alternarPanelCapas: () => void;
  registrarInteraccionHud: () => void;
  mostrarHudPersistente: () => void;
  densidadBoveda: DensidadBoveda;
  setDensidadBoveda: (densidad: DensidadBoveda) => void;
}

/**
 * Gestiona la exclusividad mutua de tarjetas inferiores de la Bóveda Celeste
 * (`satelite > astro > constelacion > tour > ninguno`), la hoja de Capas/Herramientas
 * y el auto-ocultado del HUD inmersivo tras inactividad (pausado mientras el panel de capas está abierto).
 */
export function useOverlaysBoveda({
  estaExpandido,
  tieneSateliteActivo,
  tieneAstroSeleccionado,
  tieneConstelacionSeleccionada,
  tourActivo,
  retrasoAutoOcultadoMs = TIEMPO_AUTO_OCULTAR_HUD_MS,
  fichaAbierta = false,
  bloquearAutoOcultado = false,
  onAbrirPanelCapas,
}: OpcionesOverlaysBoveda): ResultadoOverlaysBoveda {
  const [panelCapasAbierto, setPanelCapasAbiertoEstado] = useState(false);
  const [hudOcultoPorInactividad, setHudOcultoPorInactividad] = useState(false);
  const [densidadBoveda, setDensidadBovedaEstado] = useState<DensidadBoveda>(
    leerDensidadBovedaPersistida
  );

  const setDensidadBoveda = useCallback((siguiente: DensidadBoveda) => {
    const densidadSegura = normalizarDensidadBoveda(siguiente);
    setDensidadBovedaEstado(densidadSegura);
    guardarDensidadBovedaPersistida(densidadSegura);
  }, []);

  const retrasoEfectivoMs =
    Number.isFinite(retrasoAutoOcultadoMs) && retrasoAutoOcultadoMs > 0
      ? retrasoAutoOcultadoMs
      : TIEMPO_AUTO_OCULTAR_HUD_MS;

  const overlayInferiorActivo: OverlayInferiorBoveda = resolverOverlayInferiorBoveda({
    hayPaseSatelite: tieneSateliteActivo,
    hayAstroPuntual: tieneAstroSeleccionado,
    hayConstelacionSeleccionada: tieneConstelacionSeleccionada,
    tourActivo,
    fichaAbierta,
  });

  const autoOcultarBloqueado =
    !estaExpandido ||
    panelCapasAbierto ||
    tieneSateliteActivo ||
    tieneAstroSeleccionado ||
    tieneConstelacionSeleccionada ||
    tourActivo ||
    fichaAbierta ||
    bloquearAutoOcultado;

  // Si pasa a estado bloqueado, reiniciamos el flag de inactividad para que al desbloquear vuelva a contar el retraso completo.
  const [bloqueoPrevio, setBloqueoPrevio] = useState(autoOcultarBloqueado);
  if (bloqueoPrevio !== autoOcultarBloqueado) {
    setBloqueoPrevio(autoOcultarBloqueado);
    if (autoOcultarBloqueado && hudOcultoPorInactividad) {
      setHudOcultoPorInactividad(false);
    }
  }

  const timerAutoOcultarRef = useRef<number>(0);
  const autoOcultarBloqueadoRef = useRef<boolean>(autoOcultarBloqueado);
  const retrasoEfectivoRef = useRef<number>(retrasoEfectivoMs);
  const onAbrirPanelCapasRef = useRef(onAbrirPanelCapas);

  useEffect(() => {
    autoOcultarBloqueadoRef.current = autoOcultarBloqueado;
  }, [autoOcultarBloqueado]);

  useEffect(() => {
    retrasoEfectivoRef.current = retrasoEfectivoMs;
  }, [retrasoEfectivoMs]);

  useEffect(() => {
    onAbrirPanelCapasRef.current = onAbrirPanelCapas;
  }, [onAbrirPanelCapas]);

  const limpiarTemporizadorAutoOcultar = useCallback(() => {
    if (timerAutoOcultarRef.current !== 0 && typeof window !== 'undefined') {
      window.clearTimeout(timerAutoOcultarRef.current);
      timerAutoOcultarRef.current = 0;
    }
  }, []);

  const programarAutoOcultado = useCallback(() => {
    limpiarTemporizadorAutoOcultar();
    if (autoOcultarBloqueadoRef.current || typeof window === 'undefined') {
      return;
    }

    timerAutoOcultarRef.current = window.setTimeout(() => {
      timerAutoOcultarRef.current = 0;
      if (!autoOcultarBloqueadoRef.current) {
        setHudOcultoPorInactividad(true);
      }
    }, retrasoEfectivoRef.current);
  }, [limpiarTemporizadorAutoOcultar]);

  useEffect(() => {
    if (autoOcultarBloqueado) {
      limpiarTemporizadorAutoOcultar();
      return;
    }

    programarAutoOcultado();
    return () => {
      limpiarTemporizadorAutoOcultar();
    };
  }, [
    autoOcultarBloqueado,
    retrasoEfectivoMs,
    limpiarTemporizadorAutoOcultar,
    programarAutoOcultado,
  ]);

  useEffect(() => {
    return () => {
      limpiarTemporizadorAutoOcultar();
    };
  }, [limpiarTemporizadorAutoOcultar]);

  const setPanelCapasAbierto = useCallback(
    (abierto: boolean) => {
      if (abierto) {
        limpiarTemporizadorAutoOcultar();
        setHudOcultoPorInactividad(false);
        onAbrirPanelCapasRef.current?.();
      }
      setPanelCapasAbiertoEstado(abierto);
    },
    [limpiarTemporizadorAutoOcultar]
  );

  const alternarPanelCapas = useCallback(() => {
    setPanelCapasAbiertoEstado((prev) => {
      const siguiente = !prev;
      if (siguiente) {
        limpiarTemporizadorAutoOcultar();
        setHudOcultoPorInactividad(false);
        onAbrirPanelCapasRef.current?.();
      }
      return siguiente;
    });
  }, [limpiarTemporizadorAutoOcultar]);

  const registrarInteraccionHud = useCallback(() => {
    setHudOcultoPorInactividad(false);
    programarAutoOcultado();
  }, [programarAutoOcultado]);

  const mostrarHudPersistente = useCallback(() => {
    setHudOcultoPorInactividad(false);
    programarAutoOcultado();
  }, [programarAutoOcultado]);

  const hudVisible = !estaExpandido || autoOcultarBloqueado || !hudOcultoPorInactividad;

  return {
    overlayInferiorActivo,
    hudVisible,
    panelCapasAbierto,
    setPanelCapasAbierto,
    alternarPanelCapas,
    registrarInteraccionHud,
    mostrarHudPersistente,
    densidadBoveda,
    setDensidadBoveda,
  };
}

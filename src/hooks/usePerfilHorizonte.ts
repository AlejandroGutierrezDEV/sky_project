import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  IdPresetHorizonte,
  PerfilHorizonteLocal,
  ResumenPerfilHorizonte,
} from '../types/astronomy';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  actualizarSectorHorizonte as actualizarSectorHorizontePuro,
  construirPerfilDesdePreset,
  normalizarPerfilHorizonte,
  resumirPerfilHorizonte,
  rotarPerfilHorizonte as rotarPerfilHorizontePuro,
} from '../utils/astronomia/perfilHorizonte';

/** Clave SSOT de persistencia del perfil de horizonte local en `localStorage`. */
export const CLAVE_PERFIL_HORIZONTE = 'skyproject_horizonte_v1';
const MAX_CARACTERES_STORAGE_HORIZONTE = 4096;

type EscuchaSincronizacionHorizonte = (perfil: PerfilHorizonteLocal) => void;
const escuchasSincronizacionHorizonte = new Set<EscuchaSincronizacionHorizonte>();

function notificarCambioHorizonte(perfil: PerfilHorizonteLocal): void {
  for (const escucha of escuchasSincronizacionHorizonte) {
    escucha(perfil);
  }
}

function eliminarHorizonteCorruptoSilencioso(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CLAVE_PERFIL_HORIZONTE);
    }
  } catch {
    // Almacenamiento restringido o modo privado
  }
}

/**
 * Lee y valida defensivamente el perfil de horizonte guardado en `localStorage`.
 * Purga automáticamente cualquier entrada corrupta o sobredimensionada.
 */
export function leerPerfilHorizonteGuardado(): PerfilHorizonteLocal {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
    }
    const bruto = window.localStorage.getItem(CLAVE_PERFIL_HORIZONTE);
    if (bruto === null) {
      return normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
    }
    if (bruto.length > MAX_CARACTERES_STORAGE_HORIZONTE) {
      eliminarHorizonteCorruptoSilencioso();
      return normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
    }
    const analizado: unknown = JSON.parse(bruto);
    if (
      typeof analizado !== 'object' ||
      analizado === null ||
      Array.isArray(analizado) ||
      !Array.isArray((analizado as Record<string, unknown>).puntos)
    ) {
      eliminarHorizonteCorruptoSilencioso();
      return normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
    }
    const normalizado = normalizarPerfilHorizonte(analizado);
    if (normalizado.puntos.length === 0) {
      eliminarHorizonteCorruptoSilencioso();
    }
    return normalizado;
  } catch {
    eliminarHorizonteCorruptoSilencioso();
    return normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
  }
}

/**
 * Persiste un perfil de horizonte validado en `localStorage` bajo `skyproject_horizonte_v1`.
 */
export function guardarPerfilHorizonteEnStorage(perfil: PerfilHorizonteLocal): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const normalizado = normalizarPerfilHorizonte(perfil);
    window.localStorage.setItem(CLAVE_PERFIL_HORIZONTE, JSON.stringify(normalizado));
  } catch {
    // Silencioso ante cuota llena o almacenamiento bloqueado
  }
}

/**
 * Elimina el perfil de horizonte de `localStorage`.
 */
export function limpiarPerfilHorizonteEnStorage(): void {
  eliminarHorizonteCorruptoSilencioso();
}

/**
 * Recarga el perfil desde `localStorage` y notifica de inmediato a todas las
 * instancias activas de `usePerfilHorizonte` (usado al restaurar copias de seguridad).
 */
export function sincronizarPerfilHorizonteDesdeStorage(): PerfilHorizonteLocal {
  const actual = leerPerfilHorizonteGuardado();
  notificarCambioHorizonte(actual);
  return actual;
}

export interface ResultadoUsePerfilHorizonte {
  perfilHorizonte: PerfilHorizonteLocal;
  resumenPerfilHorizonte: ResumenPerfilHorizonte;
  establecerPerfilHorizonte: (perfil: PerfilHorizonteLocal) => void;
  aplicarPresetHorizonte: (idPreset: Exclude<IdPresetHorizonte, 'personalizado'>) => void;
  actualizarSectorHorizonte: (acimutGrados: number, altitudGrados: number) => void;
  rotarPerfilHorizonte: (desplazamientoGrados: number) => void;
  restablecerPerfilHorizonte: () => void;
}

/**
 * Hook SSOT para gestionar y persistir el perfil de horizonte local del observatorio.
 * Sincroniza cambios entre instancias en memoria y purga entradas corruptas automáticamente.
 */
export function usePerfilHorizonte(): ResultadoUsePerfilHorizonte {
  const [perfilHorizonte, setPerfilHorizonte] = useState<PerfilHorizonteLocal>(
    leerPerfilHorizonteGuardado
  );
  const omitirGuardadoRef = useRef(true);

  useEffect(() => {
    const escuchar: EscuchaSincronizacionHorizonte = (siguiente) => {
      omitirGuardadoRef.current = true;
      setPerfilHorizonte(siguiente);
    };
    escuchasSincronizacionHorizonte.add(escuchar);
    return () => {
      escuchasSincronizacionHorizonte.delete(escuchar);
    };
  }, []);

  useEffect(() => {
    if (omitirGuardadoRef.current) {
      omitirGuardadoRef.current = false;
      return;
    }
    guardarPerfilHorizonteEnStorage(perfilHorizonte);
  }, [perfilHorizonte]);

  const resumenPerfilHorizonte = useMemo<ResumenPerfilHorizonte>(
    () => resumirPerfilHorizonte(perfilHorizonte),
    [perfilHorizonte]
  );

  const establecerPerfilHorizonte = useCallback((perfil: PerfilHorizonteLocal) => {
    const normalizado = normalizarPerfilHorizonte(perfil);
    setPerfilHorizonte(normalizado);
    guardarPerfilHorizonteEnStorage(normalizado);
    notificarCambioHorizonte(normalizado);
  }, []);

  const aplicarPresetHorizonte = useCallback(
    (idPreset: Exclude<IdPresetHorizonte, 'personalizado'>) => {
      const siguiente = construirPerfilDesdePreset(idPreset);
      setPerfilHorizonte(siguiente);
      guardarPerfilHorizonteEnStorage(siguiente);
      notificarCambioHorizonte(siguiente);
    },
    []
  );

  const actualizarSectorHorizonte = useCallback(
    (acimutGrados: number, altitudGrados: number) => {
      setPerfilHorizonte((prev) => {
        const siguiente = actualizarSectorHorizontePuro(prev, acimutGrados, altitudGrados);
        guardarPerfilHorizonteEnStorage(siguiente);
        return siguiente;
      });
    },
    []
  );

  const rotarPerfilHorizonte = useCallback((desplazamientoGrados: number) => {
    setPerfilHorizonte((prev) => {
      const siguiente = rotarPerfilHorizontePuro(prev, desplazamientoGrados);
      guardarPerfilHorizonteEnStorage(siguiente);
      return siguiente;
    });
  }, []);

  const restablecerPerfilHorizonte = useCallback(() => {
    const despejado = normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
    limpiarPerfilHorizonteEnStorage();
    omitirGuardadoRef.current = true;
    setPerfilHorizonte(despejado);
    notificarCambioHorizonte(despejado);
  }, []);

  return {
    perfilHorizonte,
    resumenPerfilHorizonte,
    establecerPerfilHorizonte,
    aplicarPresetHorizonte,
    actualizarSectorHorizonte,
    rotarPerfilHorizonte,
    restablecerPerfilHorizonte,
  };
}

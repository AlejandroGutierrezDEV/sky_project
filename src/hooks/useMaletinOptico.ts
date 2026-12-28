import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BarlowMaletin,
  CamaraMaletin,
  MaletinOpticoUsuario,
  OcularMaletin,
  ResultadoValidacionElementoMaletin,
  ResumenTrenOpticoActivo,
  TelescopioMaletin,
  TipoElementoMaletinOptico,
} from '../types/astronomy';
import {
  MALETIN_OPTICO_VACIO,
  actualizarBarlow as actualizarBarlowPuro,
  actualizarCamara as actualizarCamaraPuro,
  actualizarOcular as actualizarOcularPuro,
  actualizarTelescopio as actualizarTelescopioPuro,
  agregarBarlow as agregarBarlowPuro,
  agregarCamara as agregarCamaraPuro,
  agregarOcular as agregarOcularPuro,
  agregarTelescopio as agregarTelescopioPuro,
  construirResumenTrenOpticoActivo,
  eliminarBarlow as eliminarBarlowPuro,
  eliminarCamara as eliminarCamaraPuro,
  eliminarOcular as eliminarOcularPuro,
  eliminarTelescopio as eliminarTelescopioPuro,
  intercambiarOcularesActivos as intercambiarOcularesActivosPuro,
  normalizarMaletinOptico,
  seleccionarEquipoActivo as seleccionarEquipoActivoPuro,
} from '../utils/astronomia/maletinOptico';

/** Clave SSOT de persistencia del maletín óptico en `localStorage`. */
export const CLAVE_MALETIN_OPTICO = 'skyproject_maletin_optico_v1';
const MAX_CARACTERES_STORAGE_MALETIN = 65_536;

type EscuchaSincronizacionMaletin = (maletin: MaletinOpticoUsuario) => void;
const escuchasSincronizacionMaletin = new Set<EscuchaSincronizacionMaletin>();

function notificarCambioMaletin(maletin: MaletinOpticoUsuario): void {
  for (const escucha of escuchasSincronizacionMaletin) {
    escucha(maletin);
  }
}

function eliminarMaletinCorruptoSilencioso(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CLAVE_MALETIN_OPTICO);
    }
  } catch {
    // Almacenamiento restringido o modo privado
  }
}

/**
 * Lee y valida defensivamente el maletín óptico guardado en `localStorage`.
 * Purga automáticamente cualquier entrada corrupta o sobredimensionada.
 */
export function leerMaletinOpticoGuardado(): MaletinOpticoUsuario {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...MALETIN_OPTICO_VACIO };
    }
    const bruto = window.localStorage.getItem(CLAVE_MALETIN_OPTICO);
    if (bruto === null) {
      return { ...MALETIN_OPTICO_VACIO };
    }
    if (bruto.length > MAX_CARACTERES_STORAGE_MALETIN) {
      eliminarMaletinCorruptoSilencioso();
      return { ...MALETIN_OPTICO_VACIO };
    }
    const analizado: unknown = JSON.parse(bruto);
    if (typeof analizado !== 'object' || analizado === null || Array.isArray(analizado)) {
      eliminarMaletinCorruptoSilencioso();
      return { ...MALETIN_OPTICO_VACIO };
    }
    return normalizarMaletinOptico(analizado);
  } catch {
    eliminarMaletinCorruptoSilencioso();
    return { ...MALETIN_OPTICO_VACIO };
  }
}

export interface ResultadoPersistenciaMaletin {
  ok: boolean;
  error: string | null;
}

/**
 * Persiste el maletín validado en `localStorage` bajo `skyproject_maletin_optico_v1`,
 * capturando `QuotaExceededError` o restricciones de modo privado.
 */
export function guardarMaletinOpticoEnStorage(
  maletin: MaletinOpticoUsuario
): ResultadoPersistenciaMaletin {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ok: true, error: null };
    }
    const normalizado = normalizarMaletinOptico(maletin);
    window.localStorage.setItem(CLAVE_MALETIN_OPTICO, JSON.stringify(normalizado));
    return { ok: true, error: null };
  } catch (error: unknown) {
    const esCuota =
      error instanceof DOMException &&
      (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED');
    return {
      ok: false,
      error: esCuota
        ? 'No se pudo guardar el maletín óptico porque el almacenamiento local está lleno.'
        : 'No se pudo guardar el maletín óptico en el almacenamiento local del navegador.',
    };
  }
}

/**
 * Elimina el maletín óptico de `localStorage`.
 */
export function limpiarMaletinOpticoEnStorage(): void {
  eliminarMaletinCorruptoSilencioso();
}

/**
 * Recarga el maletín desde `localStorage` y notifica de inmediato a todas las
 * instancias activas de `useMaletinOptico` (usado al restaurar copias de seguridad).
 */
export function sincronizarMaletinOpticoDesdeStorage(): MaletinOpticoUsuario {
  const actual = leerMaletinOpticoGuardado();
  notificarCambioMaletin(actual);
  return actual;
}

export interface ResultadoUseMaletinOptico {
  maletinOptico: MaletinOpticoUsuario;
  resumenTrenOpticoActivo: ResumenTrenOpticoActivo;
  errorAlmacenamientoMaletin: string | null;
  limpiarErrorAlmacenamientoMaletin: () => void;
  agregarTelescopioMaletin: (
    entrada: Omit<TelescopioMaletin, 'id'> & { id?: string }
  ) => ResultadoValidacionElementoMaletin;
  actualizarTelescopioMaletin: (
    telescopio: TelescopioMaletin
  ) => ResultadoValidacionElementoMaletin;
  eliminarTelescopioMaletin: (id: string) => void;
  agregarOcularMaletin: (
    entrada: Omit<OcularMaletin, 'id'> & { id?: string }
  ) => ResultadoValidacionElementoMaletin;
  actualizarOcularMaletin: (ocular: OcularMaletin) => ResultadoValidacionElementoMaletin;
  eliminarOcularMaletin: (id: string) => void;
  agregarBarlowMaletin: (
    entrada: Omit<BarlowMaletin, 'id'> & { id?: string }
  ) => ResultadoValidacionElementoMaletin;
  actualizarBarlowMaletin: (barlow: BarlowMaletin) => ResultadoValidacionElementoMaletin;
  eliminarBarlowMaletin: (id: string) => void;
  agregarCamaraMaletin: (
    entrada: Omit<CamaraMaletin, 'id'> & { id?: string }
  ) => ResultadoValidacionElementoMaletin;
  actualizarCamaraMaletin: (camara: CamaraMaletin) => ResultadoValidacionElementoMaletin;
  eliminarCamaraMaletin: (id: string) => void;
  seleccionarEquipoActivoMaletin: (
    tipo: TipoElementoMaletinOptico | 'ocularA' | 'ocularB',
    id: string | null
  ) => void;
  intercambiarOcularesActivosMaletin: () => void;
  restablecerMaletinOptico: () => void;
}

/**
 * Hook SSOT para gestionar y persistir el maletín óptico propio del observador.
 */
export function useMaletinOptico(): ResultadoUseMaletinOptico {
  const [maletinOptico, setMaletinOptico] = useState<MaletinOpticoUsuario>(
    leerMaletinOpticoGuardado
  );
  const [errorAlmacenamientoMaletin, setErrorAlmacenamientoMaletin] = useState<string | null>(
    null
  );
  const maletinRef = useRef<MaletinOpticoUsuario>(maletinOptico);

  useEffect(() => {
    maletinRef.current = maletinOptico;
  }, [maletinOptico]);

  useEffect(() => {
    const escuchar: EscuchaSincronizacionMaletin = (siguiente) => {
      maletinRef.current = siguiente;
      setMaletinOptico(siguiente);
      setErrorAlmacenamientoMaletin(null);
    };
    escuchasSincronizacionMaletin.add(escuchar);
    return () => {
      escuchasSincronizacionMaletin.delete(escuchar);
    };
  }, []);

  const confirmarYPersistir = useCallback((siguiente: MaletinOpticoUsuario) => {
    maletinRef.current = siguiente;
    setMaletinOptico(siguiente);
    const res = guardarMaletinOpticoEnStorage(siguiente);
    setErrorAlmacenamientoMaletin(res.ok ? null : res.error);
    notificarCambioMaletin(siguiente);
  }, []);

  const resumenTrenOpticoActivo = useMemo<ResumenTrenOpticoActivo>(
    () => construirResumenTrenOpticoActivo(maletinOptico),
    [maletinOptico]
  );

  const limpiarErrorAlmacenamientoMaletin = useCallback(() => {
    setErrorAlmacenamientoMaletin(null);
  }, []);

  const agregarTelescopioMaletin = useCallback(
    (entrada: Omit<TelescopioMaletin, 'id'> & { id?: string }) => {
      const resultado = agregarTelescopioPuro(maletinRef.current, entrada);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const actualizarTelescopioMaletin = useCallback(
    (telescopio: TelescopioMaletin) => {
      const resultado = actualizarTelescopioPuro(maletinRef.current, telescopio);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const eliminarTelescopioMaletin = useCallback(
    (id: string) => {
      const siguiente = eliminarTelescopioPuro(maletinRef.current, id);
      if (siguiente !== maletinRef.current) {
        confirmarYPersistir(siguiente);
      }
    },
    [confirmarYPersistir]
  );

  const agregarOcularMaletin = useCallback(
    (entrada: Omit<OcularMaletin, 'id'> & { id?: string }) => {
      const resultado = agregarOcularPuro(maletinRef.current, entrada);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const actualizarOcularMaletin = useCallback(
    (ocular: OcularMaletin) => {
      const resultado = actualizarOcularPuro(maletinRef.current, ocular);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const eliminarOcularMaletin = useCallback(
    (id: string) => {
      const siguiente = eliminarOcularPuro(maletinRef.current, id);
      if (siguiente !== maletinRef.current) {
        confirmarYPersistir(siguiente);
      }
    },
    [confirmarYPersistir]
  );

  const agregarBarlowMaletin = useCallback(
    (entrada: Omit<BarlowMaletin, 'id'> & { id?: string }) => {
      const resultado = agregarBarlowPuro(maletinRef.current, entrada);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const actualizarBarlowMaletin = useCallback(
    (barlow: BarlowMaletin) => {
      const resultado = actualizarBarlowPuro(maletinRef.current, barlow);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const eliminarBarlowMaletin = useCallback(
    (id: string) => {
      const siguiente = eliminarBarlowPuro(maletinRef.current, id);
      if (siguiente !== maletinRef.current) {
        confirmarYPersistir(siguiente);
      }
    },
    [confirmarYPersistir]
  );

  const agregarCamaraMaletin = useCallback(
    (entrada: Omit<CamaraMaletin, 'id'> & { id?: string }) => {
      const resultado = agregarCamaraPuro(maletinRef.current, entrada);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const actualizarCamaraMaletin = useCallback(
    (camara: CamaraMaletin) => {
      const resultado = actualizarCamaraPuro(maletinRef.current, camara);
      if (resultado.validacion.valido) {
        confirmarYPersistir(resultado.maletin);
      }
      return resultado.validacion;
    },
    [confirmarYPersistir]
  );

  const eliminarCamaraMaletin = useCallback(
    (id: string) => {
      const siguiente = eliminarCamaraPuro(maletinRef.current, id);
      if (siguiente !== maletinRef.current) {
        confirmarYPersistir(siguiente);
      }
    },
    [confirmarYPersistir]
  );

  const seleccionarEquipoActivoMaletin = useCallback(
    (tipo: TipoElementoMaletinOptico | 'ocularA' | 'ocularB', id: string | null) => {
      const siguiente = seleccionarEquipoActivoPuro(maletinRef.current, tipo, id);
      if (siguiente !== maletinRef.current) {
        confirmarYPersistir(siguiente);
      }
    },
    [confirmarYPersistir]
  );

  const intercambiarOcularesActivosMaletin = useCallback(() => {
    const siguiente = intercambiarOcularesActivosPuro(maletinRef.current);
    if (siguiente !== maletinRef.current) {
      confirmarYPersistir(siguiente);
    }
  }, [confirmarYPersistir]);

  const restablecerMaletinOptico = useCallback(() => {
    const vacio = { ...MALETIN_OPTICO_VACIO };
    limpiarMaletinOpticoEnStorage();
    maletinRef.current = vacio;
    setMaletinOptico(vacio);
    setErrorAlmacenamientoMaletin(null);
    notificarCambioMaletin(vacio);
  }, []);

  return {
    maletinOptico,
    resumenTrenOpticoActivo,
    errorAlmacenamientoMaletin,
    limpiarErrorAlmacenamientoMaletin,
    agregarTelescopioMaletin,
    actualizarTelescopioMaletin,
    eliminarTelescopioMaletin,
    agregarOcularMaletin,
    actualizarOcularMaletin,
    eliminarOcularMaletin,
    agregarBarlowMaletin,
    actualizarBarlowMaletin,
    eliminarBarlowMaletin,
    agregarCamaraMaletin,
    actualizarCamaraMaletin,
    eliminarCamaraMaletin,
    seleccionarEquipoActivoMaletin,
    intercambiarOcularesActivosMaletin,
    restablecerMaletinOptico,
  };
}

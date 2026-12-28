import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EscalaBortle,
  PerfilHorizonteLocal,
  Ubicacion,
  UbicacionFavorita,
} from '../types/astronomy';
import { esEscalaBortleValida, normalizarEscalaBortle } from '../utils/astronomia/calidadCielo';
import {
  generarFirmaPerfilHorizonte,
  normalizarPerfilHorizonte,
} from '../utils/astronomia/perfilHorizonte';
import { normalizarZonaHoraria } from '../utils/lunarCalculations';
import { esUbicacionValida } from './useLocation';

export const CLAVE_FAVORITOS = 'skyproject_favoritos_v1';
export const MAX_FAVORITOS = 8;
export const MAX_ID_FAVORITO = 80;
export const UMBRAL_COORD_DUPLICADA = 0.01;

type EscuchaSincronizacionFavoritos = (favoritos: UbicacionFavorita[]) => void;
const escuchasSincronizacionFavoritos = new Set<EscuchaSincronizacionFavoritos>();

function notificarCambioFavoritos(favoritos: UbicacionFavorita[]): void {
  for (const escucha of escuchasSincronizacionFavoritos) {
    escucha(favoritos);
  }
}

/**
 * Recarga los observatorios favoritos desde `localStorage` y notifica
 * inmediatamente a todas las instancias activas de `useFavoritosUbicacion`.
 */
export function sincronizarFavoritosDesdeStorage(): UbicacionFavorita[] {
  const actuales = leerFavoritosGuardados();
  notificarCambioFavoritos(actuales);
  return actuales;
}

function normalizarClaveNombre(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function generarIdFavorito(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `fav-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Type guard estricto para validar una entrada `UbicacionFavorita` completa.
 */
export function esUbicacionFavoritaValida(valor: unknown): valor is UbicacionFavorita {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return false;
  const obj = valor as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    obj.id.trim().length === 0 ||
    obj.id.length > MAX_ID_FAVORITO
  ) {
    return false;
  }
  if (!esUbicacionValida(valor)) return false;
  return esEscalaBortleValida(obj.bortle);
}

/**
 * Normaliza un registro leído desde `localStorage` a `UbicacionFavorita`,
 * conservando retrocompatibilidad cuando registros antiguos carecen de `bortle` o `timezone`.
 */
export function normalizarUbicacionFavorita(valor: unknown): UbicacionFavorita | null {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return null;
  const obj = valor as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    obj.id.trim().length === 0 ||
    obj.id.length > MAX_ID_FAVORITO
  ) {
    return null;
  }
  if (!esUbicacionValida(valor)) return null;

  const base: UbicacionFavorita = {
    id: obj.id.trim(),
    nombre: valor.nombre,
    latitud: valor.latitud,
    longitud: valor.longitud,
    altitud: valor.altitud,
    bortle: normalizarEscalaBortle(valor.bortle),
    timezone: normalizarZonaHoraria(valor.timezone, valor.latitud, valor.longitud),
  };

  if (obj.perfilHorizonte !== undefined && obj.perfilHorizonte !== null) {
    base.perfilHorizonte = normalizarPerfilHorizonte(obj.perfilHorizonte);
  }

  return base;
}

/**
 * Parsea de forma defensiva la lista de observatorios favoritos desde `localStorage`,
 * descartando entradas corruptas o duplicadas y acotando a `MAX_FAVORITOS`.
 */
export function parsearFavoritosGuardados(raw: string | null): UbicacionFavorita[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const resultados: UbicacionFavorita[] = [];
    const idsVistos = new Set<string>();

    for (const item of parsed) {
      const normalizado = normalizarUbicacionFavorita(item);
      if (normalizado && !idsVistos.has(normalizado.id)) {
        idsVistos.add(normalizado.id);
        resultados.push(normalizado);
        if (resultados.length >= MAX_FAVORITOS) break;
      }
    }
    return resultados;
  } catch {
    return [];
  }
}

export function leerFavoritosGuardados(): UbicacionFavorita[] {
  try {
    return parsearFavoritosGuardados(localStorage.getItem(CLAVE_FAVORITOS));
  } catch {
    return [];
  }
}

export function guardarFavoritosEnStorage(favoritos: readonly UbicacionFavorita[]): void {
  try {
    localStorage.setItem(
      CLAVE_FAVORITOS,
      JSON.stringify(favoritos.slice(0, MAX_FAVORITOS))
    );
  } catch {
    // Silencioso ante cuota excedida o modo privado restringido
  }
}

export function limpiarFavoritosEnStorage(): void {
  try {
    localStorage.removeItem(CLAVE_FAVORITOS);
  } catch {
    // Silencioso ante almacenamiento restringido
  }
}

export function esUbicacionDuplicada(a: Ubicacion, b: Ubicacion): boolean {
  const mismoNombre =
    normalizarClaveNombre(a.nombre) !== '' &&
    normalizarClaveNombre(a.nombre) === normalizarClaveNombre(b.nombre);
  const coordenadasCercanas =
    Math.abs(a.latitud - b.latitud) < UMBRAL_COORD_DUPLICADA &&
    Math.abs(a.longitud - b.longitud) < UMBRAL_COORD_DUPLICADA;
  return mismoNombre || coordenadasCercanas;
}

export interface ResultadoOperacionFavorito {
  ok: boolean;
  favoritos: UbicacionFavorita[];
  aviso: string | null;
}

/**
 * Transición pura para insertar o actualizar un observatorio favorito validando rangos,
 * escala Bortle (1–9), duplicados y límite máximo.
 */
export function intentarAgregarFavorito(
  actuales: readonly UbicacionFavorita[],
  candidataCruda: Ubicacion | null,
  perfilHorizonte?: PerfilHorizonteLocal
): ResultadoOperacionFavorito {
  if (!candidataCruda || !esUbicacionValida(candidataCruda)) {
    return {
      ok: false,
      favoritos: [...actuales],
      aviso: 'Corrige las coordenadas o la altitud antes de guardar en favoritos.',
    };
  }

  const nombreLimpio = candidataCruda.nombre.trim() || 'Observatorio sin nombre';
  const bortle: EscalaBortle = normalizarEscalaBortle(candidataCruda.bortle);
  const timezone = normalizarZonaHoraria(
    candidataCruda.timezone,
    candidataCruda.latitud,
    candidataCruda.longitud
  );
  const perfilNormalizado =
    perfilHorizonte !== undefined ? normalizarPerfilHorizonte(perfilHorizonte) : undefined;

  const candidata: Ubicacion & { bortle: EscalaBortle; timezone: string } = {
    nombre: nombreLimpio,
    latitud: candidataCruda.latitud,
    longitud: candidataCruda.longitud,
    altitud: candidataCruda.altitud,
    bortle,
    timezone,
  };

  const duplicado = actuales.find((fav) => esUbicacionDuplicada(fav, candidata));
  if (duplicado) {
    const firmaPrev = generarFirmaPerfilHorizonte(duplicado.perfilHorizonte);
    const firmaNueva =
      perfilNormalizado !== undefined
        ? generarFirmaPerfilHorizonte(perfilNormalizado)
        : firmaPrev;

    if (
      duplicado.bortle !== bortle ||
      duplicado.timezone !== timezone ||
      firmaPrev !== firmaNueva
    ) {
      return {
        ok: true,
        favoritos: actuales.map((fav) => {
          if (fav.id !== duplicado.id) return fav;
          const actualizado: UbicacionFavorita = { ...fav, bortle, timezone };
          if (perfilNormalizado !== undefined) {
            actualizado.perfilHorizonte = perfilNormalizado;
          }
          return actualizado;
        }),
        aviso: null,
      };
    }
    return {
      ok: false,
      favoritos: [...actuales],
      aviso: 'Ya existe un favorito con ese nombre o en coordenadas muy cercanas.',
    };
  }

  if (actuales.length >= MAX_FAVORITOS) {
    return {
      ok: false,
      favoritos: [...actuales],
      aviso: `Has alcanzado el límite máximo de ${MAX_FAVORITOS} observatorios favoritos.`,
    };
  }

  const nuevoFavorito: UbicacionFavorita = {
    ...candidata,
    id: generarIdFavorito(),
    ...(perfilNormalizado !== undefined ? { perfilHorizonte: perfilNormalizado } : {}),
  };

  return {
    ok: true,
    favoritos: [...actuales, nuevoFavorito],
    aviso: null,
  };
}

export interface OpcionesFavoritosUbicacion {
  onSeleccionarUbicacion?: (ubicacion: Ubicacion) => void;
  onSeleccionarPerfilHorizonte?: (perfil: PerfilHorizonteLocal) => void;
}

export interface ResultadoFavoritosUbicacion {
  favoritos: UbicacionFavorita[];
  avisoFavorito: string | null;
  limpiarAvisoFavorito: () => void;
  guardarFavorito: (
    candidata: Ubicacion | null,
    perfilHorizonte?: PerfilHorizonteLocal
  ) => boolean;
  eliminarFavorito: (id: string) => void;
  seleccionarFavorito: (favoritoOId: UbicacionFavorita | string) => Ubicacion | null;
  restablecerFavoritos: () => void;
}

export function useFavoritosUbicacion(
  opciones?: OpcionesFavoritosUbicacion
): ResultadoFavoritosUbicacion {
  const [favoritos, setFavoritos] = useState<UbicacionFavorita[]>(leerFavoritosGuardados);
  const [avisoFavorito, setAvisoFavorito] = useState<string | null>(null);
  const omitirGuardadoRef = useRef(true);
  const onSeleccionarRef = useRef(opciones?.onSeleccionarUbicacion);
  const onSeleccionarHorizonteRef = useRef(opciones?.onSeleccionarPerfilHorizonte);

  useEffect(() => {
    onSeleccionarRef.current = opciones?.onSeleccionarUbicacion;
  }, [opciones?.onSeleccionarUbicacion]);

  useEffect(() => {
    onSeleccionarHorizonteRef.current = opciones?.onSeleccionarPerfilHorizonte;
  }, [opciones?.onSeleccionarPerfilHorizonte]);

  useEffect(() => {
    const sincronizar: EscuchaSincronizacionFavoritos = (siguientes) => {
      omitirGuardadoRef.current = true;
      setFavoritos(siguientes);
    };
    escuchasSincronizacionFavoritos.add(sincronizar);
    return () => {
      escuchasSincronizacionFavoritos.delete(sincronizar);
    };
  }, []);

  useEffect(() => {
    if (omitirGuardadoRef.current) {
      omitirGuardadoRef.current = false;
      return;
    }
    guardarFavoritosEnStorage(favoritos);
  }, [favoritos]);

  const limpiarAvisoFavorito = useCallback(() => {
    setAvisoFavorito(null);
  }, []);

  const guardarFavorito = useCallback(
    (candidata: Ubicacion | null, perfilHorizonte?: PerfilHorizonteLocal): boolean => {
      const resultado = intentarAgregarFavorito(favoritos, candidata, perfilHorizonte);
      setAvisoFavorito(resultado.aviso);
      if (resultado.ok) {
        setFavoritos(resultado.favoritos);
      }
      return resultado.ok;
    },
    [favoritos]
  );

  const eliminarFavorito = useCallback((id: string) => {
    setAvisoFavorito(null);
    setFavoritos((prev) => prev.filter((fav) => fav.id !== id));
  }, []);

  const seleccionarFavorito = useCallback(
    (favoritoOId: UbicacionFavorita | string): Ubicacion | null => {
      setAvisoFavorito(null);
      const objetivo =
        typeof favoritoOId === 'string'
          ? favoritos.find((fav) => fav.id === favoritoOId) ?? null
          : normalizarUbicacionFavorita(favoritoOId);

      if (!objetivo) return null;

      const bortle = normalizarEscalaBortle(objetivo.bortle);
      const timezone = normalizarZonaHoraria(
        objetivo.timezone,
        objetivo.latitud,
        objetivo.longitud
      );
      const ubicacionSeleccionada: Ubicacion = {
        nombre: objetivo.nombre,
        latitud: objetivo.latitud,
        longitud: objetivo.longitud,
        altitud: objetivo.altitud,
        bortle,
        timezone,
      };
      onSeleccionarRef.current?.(ubicacionSeleccionada);
      if (objetivo.perfilHorizonte) {
        onSeleccionarHorizonteRef.current?.(objetivo.perfilHorizonte);
      }
      return ubicacionSeleccionada;
    },
    [favoritos]
  );

  const restablecerFavoritos = useCallback(() => {
    setAvisoFavorito(null);
    limpiarFavoritosEnStorage();
    setFavoritos((prev) => {
      if (prev.length > 0) {
        omitirGuardadoRef.current = true;
      }
      return [];
    });
  }, []);

  return {
    favoritos,
    avisoFavorito,
    limpiarAvisoFavorito,
    guardarFavorito,
    eliminarFavorito,
    seleccionarFavorito,
    restablecerFavoritos,
  };
}

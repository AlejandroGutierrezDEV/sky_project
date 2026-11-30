import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation, type PermissionStatus } from '@capacitor/geolocation';
import type {
  EscalaBortle,
  GeoCoordinates,
  PlataformaEjecucion,
  Ubicacion,
} from '../types/astronomy';
import {
  BORTLE_POR_DEFECTO,
  esEscalaBortleValida,
  normalizarEscalaBortle,
} from '../utils/astronomia/calidadCielo';
import {
  ZONA_HORARIA_POR_DEFECTO,
  esZonaHorariaIANAValida,
  inferirZonaHorariaPorCoordenadas,
  normalizarZonaHoraria,
} from '../utils/lunarCalculations';

export const CLAVE_UBICACION = 'skyproject_ubicacion';
export const MAX_NOMBRE_UBICACION = 80;

export const MENSAJE_PERMISO_UBICACION_DENEGADO =
  'Permiso de ubicación denegado. Se mantiene la ubicación guardada de respaldo.';
export const MENSAJE_GPS_NO_DISPONIBLE =
  'Señal GPS no disponible. Se mantiene la ubicación de respaldo.';
export const MENSAJE_GPS_TIMEOUT =
  'Tiempo de espera agotado al obtener el GPS. Se mantiene la ubicación de respaldo.';
export const MENSAJE_GPS_ERROR_GENERICO =
  'No se pudo obtener el GPS. Se mantiene la ubicación de respaldo.';
export const MENSAJE_GPS_FUERA_DE_RANGO =
  'Coordenadas GPS fuera de rango. Se restauró la ubicación de respaldo.';
export const MENSAJE_NAVEGADOR_SIN_GPS =
  'Tu navegador no soporta geolocalización. Se mantiene la ubicación guardada.';

const OPCIONES_GPS = { enableHighAccuracy: false, timeout: 10000 } as const;

export const UBICACION_POR_DEFECTO: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 657,
  nombre: 'Madrid (Observatorio)',
  bortle: BORTLE_POR_DEFECTO,
  timezone: ZONA_HORARIA_POR_DEFECTO,
};

/**
 * Devuelve la plataforma de ejecución normalizada según Capacitor.
 */
export function obtenerPlataformaEjecucion(): PlataformaEjecucion {
  const plataforma = Capacitor.getPlatform();
  if (plataforma === 'android' || plataforma === 'ios') {
    return plataforma;
  }
  return 'web';
}

function tienePermisoUbicacionConcedido(estado: PermissionStatus): boolean {
  return estado.location === 'granted' || estado.coarseLocation === 'granted';
}

function requiereSolicitudPermisoUbicacion(estado: PermissionStatus): boolean {
  if (tienePermisoUbicacionConcedido(estado)) return false;
  return (
    estado.location === 'prompt' ||
    estado.location === 'prompt-with-rationale' ||
    estado.coarseLocation === 'prompt' ||
    estado.coarseLocation === 'prompt-with-rationale'
  );
}

interface CoordenadasCrudasGPS {
  latitude: number;
  longitude: number;
  altitude?: number | null;
}

/**
 * Normaliza y valida unas coordenadas GPS crudas en el dominio `Ubicacion`.
 * Devuelve `null` si latitud o longitud no son finitas o quedan fuera de rango.
 */
export function construirUbicacionDesdeCoordenadas(
  coordenadas: CoordenadasCrudasGPS,
  altitudRespaldo: number,
  bortleRespaldo: EscalaBortle
): Ubicacion | null {
  if (!Number.isFinite(coordenadas.latitude) || !Number.isFinite(coordenadas.longitude)) {
    return null;
  }

  const lat = Number(coordenadas.latitude.toFixed(4));
  const lon = Number(coordenadas.longitude.toFixed(4));

  if (
    !Number.isFinite(lat) ||
    lat < -90 ||
    lat > 90 ||
    !Number.isFinite(lon) ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }

  const alt =
    typeof coordenadas.altitude === 'number' && Number.isFinite(coordenadas.altitude)
      ? Math.min(9000, Math.max(-500, Math.round(coordenadas.altitude)))
      : altitudRespaldo;

  return normalizarUbicacion({
    latitud: lat,
    longitud: lon,
    altitud: alt,
    nombre: 'Ubicación GPS Actual',
    bortle: bortleRespaldo,
    timezone: obtenerZonaHorariaDispositivo(lat, lon),
  });
}

/**
 * Traduce errores de geolocalización web (GeolocationPositionError) y nativa (Capacitor)
 * a mensajes claros en español.
 */
export function traducirErrorGeolocalizacion(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const registro = error as Record<string, unknown>;
    if (registro.code === 1) {
      return MENSAJE_PERMISO_UBICACION_DENEGADO;
    }
    if (registro.code === 2) {
      return MENSAJE_GPS_NO_DISPONIBLE;
    }
    if (registro.code === 3) {
      return MENSAJE_GPS_TIMEOUT;
    }
  }

  const texto =
    error instanceof Error
      ? error.message
      : typeof error === 'object' &&
          error !== null &&
          typeof (error as Record<string, unknown>).message === 'string'
        ? String((error as Record<string, unknown>).message)
        : typeof error === 'string'
          ? error
          : '';
  const normalizado = texto.toLowerCase();

  if (
    normalizado.includes('denied') ||
    normalizado.includes('denegad') ||
    normalizado.includes('permission') ||
    normalizado.includes('permiso')
  ) {
    return MENSAJE_PERMISO_UBICACION_DENEGADO;
  }
  if (
    normalizado.includes('timeout') ||
    normalizado.includes('timed out') ||
    normalizado.includes('tiempo de espera')
  ) {
    return MENSAJE_GPS_TIMEOUT;
  }
  if (
    normalizado.includes('unavailable') ||
    normalizado.includes('disabled') ||
    normalizado.includes('not enabled') ||
    normalizado.includes('no disponible')
  ) {
    return MENSAJE_GPS_NO_DISPONIBLE;
  }
  return MENSAJE_GPS_ERROR_GENERICO;
}

export type ResultadoGeolocalizacion =
  | { ok: true; ubicacion: Ubicacion }
  | { ok: false; error: string; restaurarFallbackDirecto?: boolean };

/**
 * Obtiene la ubicación GPS desde `@capacitor/geolocation` en plataforma nativa
 * o desde `navigator.geolocation` en navegador web.
 */
export async function obtenerUbicacionGPSDispositivo(opciones: {
  altitudRespaldo: number;
  bortleRespaldo: EscalaBortle;
  estaVigente?: () => boolean;
}): Promise<ResultadoGeolocalizacion> {
  const estaVigente = opciones.estaVigente ?? (() => true);

  if (Capacitor.isNativePlatform()) {
    try {
      let estadoPermisos = await Geolocation.checkPermissions();
      if (!estaVigente()) {
        return { ok: false, error: MENSAJE_GPS_ERROR_GENERICO };
      }

      if (requiereSolicitudPermisoUbicacion(estadoPermisos)) {
        estadoPermisos = await Geolocation.requestPermissions();
        if (!estaVigente()) {
          return { ok: false, error: MENSAJE_GPS_ERROR_GENERICO };
        }
      }

      if (!tienePermisoUbicacionConcedido(estadoPermisos)) {
        return { ok: false, error: MENSAJE_PERMISO_UBICACION_DENEGADO };
      }

      const pos = await Geolocation.getCurrentPosition(OPCIONES_GPS);
      const nuevaUbicacion = construirUbicacionDesdeCoordenadas(
        pos.coords,
        opciones.altitudRespaldo,
        opciones.bortleRespaldo
      );
      if (!nuevaUbicacion) {
        return {
          ok: false,
          error: MENSAJE_GPS_FUERA_DE_RANGO,
          restaurarFallbackDirecto: true,
        };
      }
      return { ok: true, ubicacion: nuevaUbicacion };
    } catch (error: unknown) {
      return { ok: false, error: traducirErrorGeolocalizacion(error) };
    }
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { ok: false, error: MENSAJE_NAVEGADOR_SIN_GPS };
  }

  return new Promise<ResultadoGeolocalizacion>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nuevaUbicacion = construirUbicacionDesdeCoordenadas(
          pos.coords,
          opciones.altitudRespaldo,
          opciones.bortleRespaldo
        );
        if (!nuevaUbicacion) {
          resolve({
            ok: false,
            error: MENSAJE_GPS_FUERA_DE_RANGO,
            restaurarFallbackDirecto: true,
          });
          return;
        }
        resolve({ ok: true, ubicacion: nuevaUbicacion });
      },
      (err) => {
        resolve({ ok: false, error: traducirErrorGeolocalizacion(err) });
      },
      OPCIONES_GPS
    );
  });
}

/**
 * Type guard estricto que valida estructura y rangos de una ubicación
 * antes de hidratar estado o pasar datos a `astronomy-engine`.
 */
export function esUbicacionValida(valor: unknown): valor is Ubicacion {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return false;
  const obj = valor as Record<string, unknown>;
  const bortleValido = obj.bortle === undefined || esEscalaBortleValida(obj.bortle);
  const timezoneValida = obj.timezone === undefined || esZonaHorariaIANAValida(obj.timezone);

  return (
    typeof obj.nombre === 'string' &&
    obj.nombre.length <= MAX_NOMBRE_UBICACION &&
    typeof obj.latitud === 'number' &&
    Number.isFinite(obj.latitud) &&
    obj.latitud >= -90 &&
    obj.latitud <= 90 &&
    typeof obj.longitud === 'number' &&
    Number.isFinite(obj.longitud) &&
    obj.longitud >= -180 &&
    obj.longitud <= 180 &&
    typeof obj.altitud === 'number' &&
    Number.isFinite(obj.altitud) &&
    obj.altitud >= -500 &&
    obj.altitud <= 9000 &&
    bortleValido &&
    timezoneValida
  );
}

/**
 * Normaliza una ubicación válida garantizando `bortle` y `timezone` IANA consistentes.
 */
export function normalizarUbicacion(entrada: Ubicacion): Ubicacion {
  const latitud = Math.max(-90, Math.min(90, entrada.latitud));
  const longitud = Math.max(-180, Math.min(180, entrada.longitud));
  const altitud = Math.max(-500, Math.min(9000, entrada.altitud));
  const nombre = entrada.nombre.slice(0, MAX_NOMBRE_UBICACION);
  const bortle = normalizarEscalaBortle(entrada.bortle);
  const timezone = normalizarZonaHoraria(entrada.timezone, latitud, longitud);

  return {
    latitud,
    longitud,
    altitud,
    nombre,
    bortle,
    timezone,
  };
}

/**
 * Lee y valida de forma defensiva la última ubicación guardada en `localStorage`.
 * Si falta o está corrupta/fuera de rango, aplica fallback seguro a Madrid.
 */
export function leerUbicacionGuardada(): Ubicacion {
  try {
    const raw = localStorage.getItem(CLAVE_UBICACION);
    if (!raw) return { ...UBICACION_POR_DEFECTO };
    const parsed: unknown = JSON.parse(raw);
    if (!esUbicacionValida(parsed)) {
      return { ...UBICACION_POR_DEFECTO };
    }
    return normalizarUbicacion(parsed);
  } catch {
    return { ...UBICACION_POR_DEFECTO };
  }
}

export function guardarUbicacionEnStorage(ubicacion: Ubicacion): void {
  try {
    localStorage.setItem(CLAVE_UBICACION, JSON.stringify(normalizarUbicacion(ubicacion)));
  } catch {
    // Silencioso ante cuota excedida o almacenamiento restringido
  }
}

/**
 * Convierte una `Ubicacion` de dominio a contrato estricto `GeoCoordinates`.
 */
export function aGeoCoordinates(ubicacion: Ubicacion): GeoCoordinates {
  const timezone = normalizarZonaHoraria(
    ubicacion.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );
  return {
    latitude: ubicacion.latitud,
    longitude: ubicacion.longitud,
    timezone,
    name: ubicacion.nombre || undefined,
  };
}

/**
 * Resuelve la zona horaria IANA del navegador para coordenadas obtenidas por GPS local.
 */
export function obtenerZonaHorariaDispositivo(latitude: number, longitude: number): string {
  try {
    const tzDispositivo = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (esZonaHorariaIANAValida(tzDispositivo)) {
      return tzDispositivo;
    }
  } catch {
    // Fallback por coordenadas si Intl no expone la zona del dispositivo
  }
  return inferirZonaHorariaPorCoordenadas(latitude, longitude);
}

/**
 * Aplica el fallback silencioso ante fallo de geolocalización (permiso denegado o timeout):
 * prioriza la última ubicación válida en `localStorage` y, en su defecto, Madrid.
 */
export function resolverFallbackGeolocalizacion(): Ubicacion {
  return leerUbicacionGuardada();
}

export interface UseLocationResult {
  ubicacion: Ubicacion;
  coordinates: GeoCoordinates;
  cargandoGPS: boolean;
  errorGPS: string | null;
  actualizarUbicacion: (nuevaUbicacion: Ubicacion) => void;
  detectarGPS: (opciones?: { silencioso?: boolean; onResuelta?: (u: Ubicacion) => void }) => void;
  limpiarErrorGPS: () => void;
  restablecerUbicacion: () => Ubicacion;
}

export function useLocation(): UseLocationResult {
  const [ubicacion, setUbicacionState] = useState<Ubicacion>(leerUbicacionGuardada);
  const [cargandoGPS, setCargandoGPS] = useState(false);
  const [errorGPS, setErrorGPS] = useState<string | null>(null);

  const gpsRequestIdRef = useRef<number>(0);
  const altitudActualRef = useRef<number>(ubicacion.altitud);
  const bortleActualRef = useRef<EscalaBortle>(normalizarEscalaBortle(ubicacion.bortle));
  const omitirGuardadoRef = useRef<boolean>(true);

  useEffect(() => {
    altitudActualRef.current = ubicacion.altitud;
    bortleActualRef.current = normalizarEscalaBortle(ubicacion.bortle);
    if (omitirGuardadoRef.current) {
      omitirGuardadoRef.current = false;
      return;
    }
    guardarUbicacionEnStorage(ubicacion);
  }, [ubicacion]);

  const actualizarUbicacion = useCallback((nuevaUbicacion: Ubicacion) => {
    if (!esUbicacionValida(nuevaUbicacion)) return;
    gpsRequestIdRef.current += 1;
    setCargandoGPS(false);
    setErrorGPS(null);
    setUbicacionState(normalizarUbicacion(nuevaUbicacion));
  }, []);

  const limpiarErrorGPS = useCallback(() => {
    setErrorGPS(null);
  }, []);

  const restablecerUbicacion = useCallback((): Ubicacion => {
    gpsRequestIdRef.current += 1;
    setCargandoGPS(false);
    setErrorGPS(null);
    const defecto = { ...UBICACION_POR_DEFECTO };
    omitirGuardadoRef.current = true;
    setUbicacionState(defecto);
    return defecto;
  }, []);

  useEffect(() => {
    return () => {
      gpsRequestIdRef.current += 1;
    };
  }, []);

  const detectarGPS = useCallback(
    (opciones?: { silencioso?: boolean; onResuelta?: (u: Ubicacion) => void }) => {
      const silencioso = opciones?.silencioso === true;
      setErrorGPS(null);

      if (
        !Capacitor.isNativePlatform() &&
        (typeof navigator === 'undefined' || !navigator.geolocation)
      ) {
        const fallback = resolverFallbackGeolocalizacion();
        setUbicacionState((prev) => (esUbicacionValida(prev) ? prev : fallback));
        if (!silencioso) {
          setErrorGPS(MENSAJE_NAVEGADOR_SIN_GPS);
        }
        return;
      }

      const requestId = ++gpsRequestIdRef.current;
      setCargandoGPS(true);

      void obtenerUbicacionGPSDispositivo({
        altitudRespaldo: altitudActualRef.current,
        bortleRespaldo: bortleActualRef.current,
        estaVigente: () => requestId === gpsRequestIdRef.current,
      }).then((resultado) => {
        if (requestId !== gpsRequestIdRef.current) return;

        if (resultado.ok) {
          setUbicacionState(resultado.ubicacion);
          setCargandoGPS(false);
          opciones?.onResuelta?.(resultado.ubicacion);
          return;
        }

        const fallback = resolverFallbackGeolocalizacion();
        setUbicacionState((prev) =>
          resultado.restaurarFallbackDirecto || !esUbicacionValida(prev) ? fallback : prev
        );
        setCargandoGPS(false);

        if (!silencioso) {
          setErrorGPS(resultado.error);
        }
      });
    },
    []
  );

  const coordinates = useMemo<GeoCoordinates>(() => aGeoCoordinates(ubicacion), [ubicacion]);

  return {
    ubicacion,
    coordinates,
    cargandoGPS,
    errorGPS,
    actualizarUbicacion,
    detectarGPS,
    limpiarErrorGPS,
    restablecerUbicacion,
  };
}

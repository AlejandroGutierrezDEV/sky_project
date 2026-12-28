import { Capacitor } from '@capacitor/core';
import type {
  CapacidadesEntornoMovil,
  ContextoBotonAtras,
  EstadoDoblePulsacionSalida,
  EstadoPermisoUbicacion,
  NivelCierreBotonAtras,
  PlataformaEjecucion,
} from '../types/astronomy';
import { detectarMovimientoReducido } from './movimientoCinetico';

export type {
  CapacidadesEntornoMovil,
  ContextoBotonAtras,
  EstadoDoblePulsacionSalida,
  EstadoPermisoUbicacion,
  NivelCierreBotonAtras,
  PlataformaEjecucion,
};

export const VENTANA_CONFIRMACION_SALIDA_MS = 2000;
export const BREAKPOINT_MOVIL_ENTORNO_PX = 768;
export const MENSAJE_DOBLE_PULSACION_SALIDA = 'Pulsa Atrás otra vez para salir';

export const MENSAJE_PERMISO_UBICACION_DENEGADO =
  'Permiso de ubicación denegado. Se mantiene la ubicación guardada de respaldo.';
export const MENSAJE_GPS_NO_DISPONIBLE =
  'Señal GPS no disponible. Se mantiene la ubicación de respaldo.';
export const MENSAJE_GPS_TIMEOUT =
  'Tiempo de espera agotado al obtener el GPS. Se mantiene la ubicación de respaldo.';
export const MENSAJE_GPS_ERROR_GENERICO =
  'No se pudo obtener el GPS. Se mantiene la ubicación de respaldo.';

export const ESTADO_DOBLE_PULSACION_SALIDA_INICIAL: Readonly<EstadoDoblePulsacionSalida> = {
  ultimoIntentoMs: null,
  mostrarAvisoSalida: false,
  ventanaConfirmacionMs: VENTANA_CONFIRMACION_SALIDA_MS,
};

export interface AdaptadorCapacitorMinimo {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

export interface DependenciasEntornoMovil {
  capacitor?: AdaptadorCapacitorMinimo | null;
  ventana?: {
    matchMedia?: (consulta: string) => { matches: boolean };
  } | null;
  navegador?: {
    userAgent?: string;
    geolocation?: unknown;
    vibrate?: unknown;
  } | null;
}

/**
 * Consulta `Capacitor.isNativePlatform()` de forma defensiva sin lanzar excepciones
 * en navegador web, SSR o entornos de test (`jsdom`).
 */
export function esPlataformaNativaSegura(
  capacitor: AdaptadorCapacitorMinimo | null = Capacitor
): boolean {
  try {
    return typeof capacitor?.isNativePlatform === 'function'
      ? Boolean(capacitor.isNativePlatform())
      : false;
  } catch {
    return false;
  }
}

/**
 * Detecta de forma defensiva si la interacción o el viewport actual corresponden
 * a un dispositivo móvil o táctil (`touch`/`pen`, ancho < 768 px o `pointer: coarse`).
 * Única fuente de verdad compartida entre `rendimientoMovil.ts` y `useSeleccionBoveda.ts`.
 */
export function detectarEntornoMovilOTactil(pointerType?: string): boolean {
  if (pointerType === 'touch' || pointerType === 'pen') return true;
  if (typeof window === 'undefined') return false;
  if (window.innerWidth > 0 && window.innerWidth < BREAKPOINT_MOVIL_ENTORNO_PX) {
    return true;
  }
  try {
    if (typeof window.matchMedia === 'function') {
      return Boolean(window.matchMedia('(pointer: coarse)').matches);
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Consulta `Capacitor.getPlatform()` de forma defensiva y normaliza el resultado
 * a `PlataformaEjecucion`.
 */
export function obtenerPlataformaSegura(
  capacitor: AdaptadorCapacitorMinimo | null = Capacitor
): PlataformaEjecucion {
  try {
    const plataforma =
      typeof capacitor?.getPlatform === 'function' ? capacitor.getPlatform() : null;
    if (plataforma === 'android' || plataforma === 'ios' || plataforma === 'web') {
      return plataforma;
    }
    return 'desconocida';
  } catch {
    return 'desconocida';
  }
}

function detectarWebViewAndroidPorAgente(userAgent: string): boolean {
  const normalizado = userAgent.toLowerCase();
  if (!normalizado.includes('android')) return false;
  return normalizado.includes('; wv)') || normalizado.includes('version/');
}

function detectarMovimientoReducidoSeguro(
  ventana: DependenciasEntornoMovil['ventana']
): boolean {
  if (ventana === undefined) {
    return detectarMovimientoReducido();
  }
  try {
    if (!ventana || typeof ventana.matchMedia !== 'function') return false;
    return Boolean(ventana.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

function leerUserAgentSeguro(navegador: DependenciasEntornoMovil['navegador']): string {
  try {
    return typeof navegador?.userAgent === 'string' ? navegador.userAgent : '';
  } catch {
    return '';
  }
}

function detectarGeolocalizacionWebSegura(
  navegador: DependenciasEntornoMovil['navegador']
): boolean {
  try {
    return Boolean(navegador && 'geolocation' in navegador && navegador.geolocation != null);
  } catch {
    return false;
  }
}

function detectarVibracionWebSegura(
  navegador: DependenciasEntornoMovil['navegador']
): boolean {
  try {
    return typeof navegador?.vibrate === 'function';
  } catch {
    return false;
  }
}

/**
 * Detecta de forma segura las capacidades del entorno móvil/web actual (plataforma,
 * WebView Android, geolocalización web, vibración y preferencia de movimiento reducido).
 */
export function detectarCapacidadesEntornoMovil(
  dependencias: DependenciasEntornoMovil = {}
): CapacidadesEntornoMovil {
  const capacitor =
    dependencias.capacitor === undefined ? Capacitor : dependencias.capacitor;
  const navegador =
    dependencias.navegador === undefined
      ? typeof navigator !== 'undefined'
        ? navigator
        : null
      : dependencias.navegador;

  const plataforma = obtenerPlataformaSegura(capacitor);
  const esNativo = esPlataformaNativaSegura(capacitor);
  const userAgent = leerUserAgentSeguro(navegador);
  const tieneGeolocalizacionWeb = detectarGeolocalizacionWebSegura(navegador);
  const tieneVibracionWeb = detectarVibracionWebSegura(navegador);

  const esWebViewAndroid =
    (plataforma === 'android' && esNativo) || detectarWebViewAndroidPorAgente(userAgent);

  return {
    plataforma,
    esNativo,
    esWebViewAndroid,
    tieneGeolocalizacionWeb,
    tieneVibracionWeb,
    movimientoReducido: detectarMovimientoReducidoSeguro(dependencias.ventana),
  };
}

/**
 * Resuelve de forma pura y determinista el siguiente nivel a cerrar al pulsar
 * el botón físico Atrás en Android:
 * `modal` -> `hoja_dock` -> `boveda_expandida` -> `subpanel` -> `vista_secundaria` -> `salir_app`.
 */
export function resolverAccionBotonAtras(
  contexto: Readonly<ContextoBotonAtras>
): NivelCierreBotonAtras {
  if (contexto.hayModalAbierto) return 'modal';
  if (contexto.hayHojaDockAbierta) return 'hoja_dock';
  if (contexto.bovedaExpandida) return 'boveda_expandida';
  if (contexto.enSubpanelSecundario) return 'subpanel';
  if (contexto.seccionActiva !== 'cielo') return 'vista_secundaria';
  return 'salir_app';
}

export interface ResultadoEvaluacionDoblePulsacion {
  accion: 'avisar' | 'salir';
  siguienteEstado: EstadoDoblePulsacionSalida;
}

/**
 * Evalúa la ventana de confirmación de doble pulsación (`<= 2000 ms`) en la pantalla raíz
 * sin efectos secundarios ni temporizadores internos.
 */
export function evaluarDoblePulsacionSalida(
  estadoAnterior: Readonly<EstadoDoblePulsacionSalida>,
  ahoraMs: number
): ResultadoEvaluacionDoblePulsacion {
  const ventana =
    Number.isFinite(estadoAnterior.ventanaConfirmacionMs) &&
    estadoAnterior.ventanaConfirmacionMs > 0
      ? estadoAnterior.ventanaConfirmacionMs
      : VENTANA_CONFIRMACION_SALIDA_MS;

  if (estadoAnterior.ultimoIntentoMs !== null && Number.isFinite(ahoraMs)) {
    const transcurridoMs = ahoraMs - estadoAnterior.ultimoIntentoMs;
    if (transcurridoMs >= 0 && transcurridoMs <= ventana) {
      return {
        accion: 'salir',
        siguienteEstado: {
          ultimoIntentoMs: null,
          mostrarAvisoSalida: false,
          ventanaConfirmacionMs: ventana,
        },
      };
    }
  }

  return {
    accion: 'avisar',
    siguienteEstado: {
      ultimoIntentoMs: Number.isFinite(ahoraMs) ? ahoraMs : 0,
      mostrarAvisoSalida: true,
      ventanaConfirmacionMs: ventana,
    },
  };
}

export interface ClasificacionErrorGeolocalizacion {
  estado: EstadoPermisoUbicacion;
  mensajeUsuario: string;
}

/**
 * Clasifica errores de geolocalización web (`GeolocationPositionError`) y nativa
 * (`@capacitor/geolocation`) en un estado manejable y un mensaje claro en español.
 */
export function clasificarErrorGeolocalizacion(
  error: unknown
): ClasificacionErrorGeolocalizacion {
  if (typeof error === 'object' && error !== null) {
    const registro = error as Record<string, unknown>;
    if (registro.code === 1) {
      return {
        estado: 'denegado',
        mensajeUsuario: MENSAJE_PERMISO_UBICACION_DENEGADO,
      };
    }
    if (registro.code === 2) {
      return {
        estado: 'no_disponible',
        mensajeUsuario: MENSAJE_GPS_NO_DISPONIBLE,
      };
    }
    if (registro.code === 3) {
      return {
        estado: 'no_disponible',
        mensajeUsuario: MENSAJE_GPS_TIMEOUT,
      };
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
    return {
      estado: 'denegado',
      mensajeUsuario: MENSAJE_PERMISO_UBICACION_DENEGADO,
    };
  }

  if (
    normalizado.includes('timeout') ||
    normalizado.includes('timed out') ||
    normalizado.includes('tiempo de espera')
  ) {
    return {
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_TIMEOUT,
    };
  }

  if (
    normalizado.includes('unavailable') ||
    normalizado.includes('disabled') ||
    normalizado.includes('not enabled') ||
    normalizado.includes('no disponible') ||
    normalizado.includes('location services')
  ) {
    return {
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_NO_DISPONIBLE,
    };
  }

  return {
    estado: 'no_disponible',
    mensajeUsuario: MENSAJE_GPS_ERROR_GENERICO,
  };
}

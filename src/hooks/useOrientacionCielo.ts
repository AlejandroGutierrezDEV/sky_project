import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  aplicarDeclinacionMagnetica,
  calcularOrientacionDesdeSensores,
} from '../components/Compass3DModal';
import type {
  ConstructorOrientacionConPermiso,
  EstadoCalibracionSensorAR,
  EventoOrientacionDispositivo,
} from '../types/astronomy';
import { calcularDeclinacionMagnetica } from '../utils/astronomia/declinacionMagnetica';
import { normalizeDegrees } from '../utils/skyProjection';
import { usePantallaActiva } from './usePantallaActiva';

/** Factor del filtro paso-bajo circular para eliminar vibraciones de sensores AR. */
export const FACTOR_SUAVIZADO_ORIENTACION_AR = 0.2;
/** Tiempo máximo de espera sin lecturas válidas antes de degradar en escritorio (ms). */
export const TIEMPO_ESPERA_LECTURA_AR_MS = 1200;
/** Mensaje accesible cuando el dispositivo no aporta lecturas de giroscopio/orientación. */
export const MENSAJE_SENSORES_NO_DISPONIBLES =
  'Sensores de orientación no disponibles en este dispositivo';

const ALTITUD_CAMARA_MIN_DEG = 12;
const ALTITUD_CAMARA_MAX_DEG = 85;
/** Umbral en grados por encima del cual la brújula magnética requiere calibración en 8. */
export const UMBRAL_PRECISION_BRUJULA_AR_DEG = 20;

export type EstadoOrientacionCielo =
  | 'inactivo'
  | 'solicitando'
  | 'buscando'
  | 'activo'
  | 'no_disponible';

export interface OpcionesUseOrientacionCielo {
  latitud: number;
  longitud: number;
  fechaReferencia?: Date;
  alActualizarOrientacion: (azimutCamaraDeg: number, altitudCamaraDeg: number) => void;
  factorSuavizado?: number;
  tiempoEsperaLecturaMs?: number;
}

export interface ResultadoUseOrientacionCielo {
  activo: boolean;
  estado: EstadoOrientacionCielo;
  estadoCalibracion: EstadoCalibracionSensorAR;
  precisionGrados: number | null;
  mensajeAviso: string | null;
  activar: () => Promise<boolean>;
  desactivar: (limpiarAviso?: boolean) => void;
  limpiarAviso: () => void;
}

/**
 * Evalúa la calidad y calibración del magnetómetro a partir de un evento de orientación
 * (`webkitCompassAccuracy` en iOS o `absolute` / `deviceorientationabsolute` en Android/Web).
 */
export function evaluarCalibracionEventoOrientacion(
  tipoEvento: string,
  datos: Pick<
    EventoOrientacionDispositivo,
    'webkitCompassHeading' | 'webkitCompassAccuracy' | 'absolute'
  >
): { estadoCalibracion: EstadoCalibracionSensorAR; precisionGrados: number | null } {
  const tieneRumboWebkit =
    typeof datos.webkitCompassHeading === 'number' && Number.isFinite(datos.webkitCompassHeading);

  if (tieneRumboWebkit) {
    if (
      typeof datos.webkitCompassAccuracy === 'number' &&
      Number.isFinite(datos.webkitCompassAccuracy)
    ) {
      if (datos.webkitCompassAccuracy < 0) {
        return { estadoCalibracion: 'precision_media', precisionGrados: null };
      }
      const precisionRedondeada = Math.round(datos.webkitCompassAccuracy);
      return {
        estadoCalibracion:
          datos.webkitCompassAccuracy <= UMBRAL_PRECISION_BRUJULA_AR_DEG
            ? 'calibrado'
            : 'precision_media',
        precisionGrados: precisionRedondeada,
      };
    }
    return { estadoCalibracion: 'calibrado', precisionGrados: null };
  }

  const esAbsoluta = tipoEvento === 'deviceorientationabsolute' || Boolean(datos.absolute);
  if (esAbsoluta) {
    return { estadoCalibracion: 'calibrado', precisionGrados: null };
  }
  return { estadoCalibracion: 'sin_brujula_relativo', precisionGrados: null };
}

/**
 * Calcula la diferencia angular más corta entre `origenDeg` y `destinoDeg`
 * dentro de la envolvente circular `[-180°, 180°]` para evitar saltos al cruzar `0°/360°`.
 */
export function diferenciaAngularEnvolvente(origenDeg: number, destinoDeg: number): number {
  const diferencia = ((((destinoDeg - origenDeg) % 360) + 540) % 360) - 180;
  return Object.is(diferencia, -0) ? 0 : diferencia;
}

/**
 * Filtro paso-bajo circular en `[0°, 360°)` con envolvente `[-180°, 180°]`.
 */
export function suavizarAnguloCircular(
  actualDeg: number,
  objetivoDeg: number,
  factor = FACTOR_SUAVIZADO_ORIENTACION_AR
): number {
  if (!Number.isFinite(actualDeg)) return normalizeDegrees(objetivoDeg);
  if (!Number.isFinite(objetivoDeg)) return normalizeDegrees(actualDeg);
  const factorAcotado = Number.isFinite(factor) ? Math.max(0.01, Math.min(1, factor)) : 0.2;
  const delta = diferenciaAngularEnvolvente(actualDeg, objetivoDeg);
  return normalizeDegrees(actualDeg + delta * factorAcotado);
}

/**
 * Acota la altitud física de apuntado del dispositivo `[-90°, 90°]` al rango útil
 * de inclinación de la bóveda 3D (`[12°, 85°]`).
 */
export function acotarAltitudCamaraAR(altitudApuntadoDeg: number): number {
  if (!Number.isFinite(altitudApuntadoDeg)) return 32;
  return Math.max(ALTITUD_CAMARA_MIN_DEG, Math.min(ALTITUD_CAMARA_MAX_DEG, altitudApuntadoDeg));
}

function obtenerAnguloPantalla(): number {
  if (typeof window === 'undefined') return 0;
  const angulo = window.screen?.orientation?.angle;
  return typeof angulo === 'number' && Number.isFinite(angulo) ? normalizeDegrees(angulo) : 0;
}

function prefiereMovimientoReducido(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Hook de orientación AR 1:1 ("Apuntar al cielo") para la bóveda celeste 3D.
 *
 * - Reutiliza el modelo WMM2025 (`calcularDeclinacionMagnetica`) para alinear al norte verdadero.
 * - Reutiliza la proyección matricial 3D W3C sin gimbal lock (`calcularOrientacionDesdeSensores`).
 * - Mantiene la pantalla encendida mediante `usePantallaActiva` mientras el seguimiento esté activo.
 * - Solicita permisos en Safari iOS y degrada suavemente en escritorio si no llegan lecturas en 1200 ms.
 */
export function useOrientacionCielo({
  latitud,
  longitud,
  fechaReferencia,
  alActualizarOrientacion,
  factorSuavizado = FACTOR_SUAVIZADO_ORIENTACION_AR,
  tiempoEsperaLecturaMs = TIEMPO_ESPERA_LECTURA_AR_MS,
}: OpcionesUseOrientacionCielo): ResultadoUseOrientacionCielo {
  const [activo, setActivo] = useState(false);
  const [estado, setEstado] = useState<EstadoOrientacionCielo>('inactivo');
  const [estadoCalibracion, setEstadoCalibracion] = useState<EstadoCalibracionSensorAR>('inactivo');
  const [precisionGrados, setPrecisionGrados] = useState<number | null>(null);
  const [mensajeAviso, setMensajeAviso] = useState<string | null>(null);

  const { activarPantallaActiva, desactivarPantallaActiva } = usePantallaActiva();

  const claveDiaDeclinacion =
    fechaReferencia instanceof Date && !Number.isNaN(fechaReferencia.getTime())
      ? fechaReferencia.toISOString().slice(0, 10)
      : null;

  const declinacionMagnetica = useMemo(() => {
    const fechaBase =
      claveDiaDeclinacion !== null ? new Date(`${claveDiaDeclinacion}T12:00:00Z`) : new Date();
    return calcularDeclinacionMagnetica(latitud, longitud, fechaBase);
  }, [latitud, longitud, claveDiaDeclinacion]);

  const declinacionRef = useRef<number>(declinacionMagnetica);
  useEffect(() => {
    declinacionRef.current = declinacionMagnetica;
  }, [declinacionMagnetica]);

  const alActualizarRef = useRef(alActualizarOrientacion);
  useEffect(() => {
    alActualizarRef.current = alActualizarOrientacion;
  }, [alActualizarOrientacion]);

  const suavizadoRef = useRef<{ azimutDeg: number; altitudCamaraDeg: number } | null>(null);
  const lecturaRecibidaRef = useRef<boolean>(false);
  const lecturaAbsolutaRef = useRef<boolean>(false);
  const estadoCalibracionRef = useRef<EstadoCalibracionSensorAR>('inactivo');
  const precisionGradosRef = useRef<number | null>(null);
  const rafActualizacionRef = useRef<number>(0);
  const montadoRef = useRef<boolean>(true);

  const actualizarCalibracion = useCallback(
    (siguienteEstado: EstadoCalibracionSensorAR, siguientePrecision: number | null) => {
      if (estadoCalibracionRef.current !== siguienteEstado) {
        estadoCalibracionRef.current = siguienteEstado;
        setEstadoCalibracion(siguienteEstado);
      }
      if (precisionGradosRef.current !== siguientePrecision) {
        precisionGradosRef.current = siguientePrecision;
        setPrecisionGrados(siguientePrecision);
      }
    },
    []
  );

  const cancelarRafPendiente = useCallback(() => {
    if (rafActualizacionRef.current !== 0 && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafActualizacionRef.current);
      rafActualizacionRef.current = 0;
    }
  }, []);

  const desactivar = useCallback(
    (limpiarAvisoFlag = false) => {
      cancelarRafPendiente();
      suavizadoRef.current = null;
      lecturaRecibidaRef.current = false;
      lecturaAbsolutaRef.current = false;
      setActivo(false);
      setEstado('inactivo');
      actualizarCalibracion('inactivo', null);
      if (limpiarAvisoFlag) {
        setMensajeAviso(null);
      }
      void desactivarPantallaActiva();
    },
    [cancelarRafPendiente, desactivarPantallaActiva, actualizarCalibracion]
  );

  const limpiarAviso = useCallback(() => {
    setMensajeAviso(null);
  }, []);

  const activar = useCallback(async (): Promise<boolean> => {
    setMensajeAviso(null);

    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setActivo(false);
      setEstado('no_disponible');
      actualizarCalibracion('no_disponible', null);
      setMensajeAviso(MENSAJE_SENSORES_NO_DISPONIBLES);
      return false;
    }

    if (window.isSecureContext === false) {
      setActivo(false);
      setEstado('no_disponible');
      actualizarCalibracion('no_disponible', null);
      setMensajeAviso(MENSAJE_SENSORES_NO_DISPONIBLES);
      return false;
    }

    const constructorOrientacion =
      DeviceOrientationEvent as unknown as ConstructorOrientacionConPermiso;
    if (typeof constructorOrientacion.requestPermission === 'function') {
      setEstado('solicitando');
      try {
        const respuesta = await constructorOrientacion.requestPermission();
        if (!montadoRef.current) return false;
        if (respuesta !== 'granted') {
          setActivo(false);
          setEstado('no_disponible');
          actualizarCalibracion('no_disponible', null);
          setMensajeAviso(MENSAJE_SENSORES_NO_DISPONIBLES);
          return false;
        }
      } catch {
        if (!montadoRef.current) return false;
        setActivo(false);
        setEstado('no_disponible');
        actualizarCalibracion('no_disponible', null);
        setMensajeAviso(MENSAJE_SENSORES_NO_DISPONIBLES);
        return false;
      }
    }

    if (!montadoRef.current) return false;
    suavizadoRef.current = null;
    lecturaRecibidaRef.current = false;
    lecturaAbsolutaRef.current = false;
    actualizarCalibracion('inactivo', null);
    setEstado('buscando');
    setActivo(true);
    void activarPantallaActiva();
    return true;
  }, [activarPantallaActiva, actualizarCalibracion]);

  useEffect(() => {
    if (!activo || typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      return;
    }

    const factorEfectivo = prefiereMovimientoReducido()
      ? Math.max(0.45, factorSuavizado)
      : factorSuavizado;

    const emitirActualizacion = () => {
      if (rafActualizacionRef.current !== 0) return;
      rafActualizacionRef.current = window.requestAnimationFrame(() => {
        rafActualizacionRef.current = 0;
        const estadoSuavizado = suavizadoRef.current;
        if (!estadoSuavizado) return;
        alActualizarRef.current(estadoSuavizado.azimutDeg, estadoSuavizado.altitudCamaraDeg);
      });
    };

    const temporizadorSinLecturas = window.setTimeout(() => {
      if (!lecturaRecibidaRef.current) {
        cancelarRafPendiente();
        suavizadoRef.current = null;
        setActivo(false);
        setEstado('no_disponible');
        actualizarCalibracion('no_disponible', null);
        setMensajeAviso(MENSAJE_SENSORES_NO_DISPONIBLES);
        void desactivarPantallaActiva();
      }
    }, tiempoEsperaLecturaMs);

    const manejarOrientacion = (evento: Event) => {
      const datos = evento as EventoOrientacionDispositivo;
      const anguloPantalla = obtenerAnguloPantalla();

      const alpha =
        typeof datos.alpha === 'number' && Number.isFinite(datos.alpha) ? datos.alpha : null;
      const beta =
        typeof datos.beta === 'number' && Number.isFinite(datos.beta) ? datos.beta : null;
      const gamma =
        typeof datos.gamma === 'number' && Number.isFinite(datos.gamma) ? datos.gamma : null;

      let rumboVerdadero: number | null = null;
      let altitudApuntado = 32;
      let esAbsoluta = false;

      if (
        typeof datos.webkitCompassHeading === 'number' &&
        Number.isFinite(datos.webkitCompassHeading)
      ) {
        const rumboMagnetico = normalizeDegrees(datos.webkitCompassHeading + anguloPantalla);
        rumboVerdadero = aplicarDeclinacionMagnetica(rumboMagnetico, declinacionRef.current);
        esAbsoluta = true;
        if (beta !== null || gamma !== null) {
          altitudApuntado = calcularOrientacionDesdeSensores(
            alpha ?? 0,
            beta ?? 0,
            gamma ?? 0,
            anguloPantalla
          ).altitudApuntado;
        }
      } else if (alpha !== null) {
        esAbsoluta = evento.type === 'deviceorientationabsolute' || Boolean(datos.absolute);
        if (!esAbsoluta && lecturaAbsolutaRef.current) return;
        const orientacion = calcularOrientacionDesdeSensores(
          alpha,
          beta ?? 0,
          gamma ?? 0,
          anguloPantalla
        );
        rumboVerdadero = esAbsoluta
          ? aplicarDeclinacionMagnetica(orientacion.rumbo, declinacionRef.current)
          : orientacion.rumbo;
        altitudApuntado = beta !== null || gamma !== null ? orientacion.altitudApuntado : 32;
      }

      if (rumboVerdadero === null || !Number.isFinite(rumboVerdadero)) return;
      if (esAbsoluta) {
        lecturaAbsolutaRef.current = true;
      }

      const calibracion = evaluarCalibracionEventoOrientacion(evento.type, datos);
      actualizarCalibracion(calibracion.estadoCalibracion, calibracion.precisionGrados);

      if (!lecturaRecibidaRef.current) {
        lecturaRecibidaRef.current = true;
        window.clearTimeout(temporizadorSinLecturas);
        setEstado('activo');
      }

      const altitudObjetivo = acotarAltitudCamaraAR(altitudApuntado);
      const previo = suavizadoRef.current;
      const siguienteAz = previo
        ? suavizarAnguloCircular(previo.azimutDeg, rumboVerdadero, factorEfectivo)
        : normalizeDegrees(rumboVerdadero);
      const siguienteAlt = previo
        ? previo.altitudCamaraDeg + (altitudObjetivo - previo.altitudCamaraDeg) * factorEfectivo
        : altitudObjetivo;

      suavizadoRef.current = {
        azimutDeg: siguienteAz,
        altitudCamaraDeg: siguienteAlt,
      };
      emitirActualizacion();
    };

    const admiteAbsoluto = 'ondeviceorientationabsolute' in window;
    if (admiteAbsoluto) {
      window.addEventListener('deviceorientationabsolute', manejarOrientacion);
    }
    window.addEventListener('deviceorientation', manejarOrientacion);

    return () => {
      window.clearTimeout(temporizadorSinLecturas);
      cancelarRafPendiente();
      if (admiteAbsoluto) {
        window.removeEventListener('deviceorientationabsolute', manejarOrientacion);
      }
      window.removeEventListener('deviceorientation', manejarOrientacion);
    };
  }, [
    activo,
    factorSuavizado,
    tiempoEsperaLecturaMs,
    cancelarRafPendiente,
    desactivarPantallaActiva,
    actualizarCalibracion,
  ]);

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      cancelarRafPendiente();
      void desactivarPantallaActiva();
    };
  }, [cancelarRafPendiente, desactivarPantallaActiva]);

  return {
    activo,
    estado,
    estadoCalibracion,
    precisionGrados,
    mensajeAviso,
    activar,
    desactivar,
    limpiarAviso,
  };
}

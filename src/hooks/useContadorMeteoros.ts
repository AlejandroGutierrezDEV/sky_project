import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { esPlataformaNativaSegura } from '../utils/entornoNativo';
import { useObservatorio } from '../context/ObservatoryContext';
import { LLUVIAS_ESTRELLAS } from '../data/meteorShowers';
import type {
  AvistamientoMeteoro,
  CategoriaMeteoro,
  NuevoRegistroObservacion,
  ValoracionSeeing,
} from '../types/astronomy';
import {
  obtenerLluviaPorId,
  seleccionarLluviaMasCercana,
} from '../utils/astronomia/tasaMeteoros';
import {
  formatearHoraEnZona,
  normalizarZonaHoraria,
} from '../utils/lunarCalculations';
import { MAX_LONGITUD_NOTAS_CUADERNO } from './useCuadernoObservacion';

export const CLAVE_SESION_METEOROS = 'skyproject_sesion_meteoros_v1';
export const MAX_AVISTAMIENTOS_SESION = 2000;
export const DURACION_ADAPTACION_OCULAR_MS = 20 * 60 * 1000;

const MAX_LONGITUD_ID = 120;
const CATEGORIAS_METEORO_VALIDAS: ReadonlySet<CategoriaMeteoro> = new Set([
  'esporadico',
  'lluvia_activa',
  'bolido',
]);

export interface EstadoSesionMeteoros {
  activo: boolean;
  inicioIso: string | null;
  avistamientos: AvistamientoMeteoro[];
  lluviaSeleccionadaId: string;
  inicioAdaptacionMs: number | null;
  acumuladoAdaptacionMs: number;
}

export interface ConteoPorCategoriaMeteoro {
  lluvia_activa: number;
  esporadico: number;
  bolido: number;
}

export interface OpcionesResumenCuadernoMeteoros {
  seeing?: ValoracionSeeing;
  tasaEstimadaHora?: number;
  ahora?: Date;
}

export interface ResultadoHookContadorMeteoros {
  activo: boolean;
  inicioIso: string | null;
  avistamientos: AvistamientoMeteoro[];
  lluviaSeleccionadaId: string;
  inicioAdaptacionMs: number | null;
  acumuladoAdaptacionMs: number;
  totalAvistamientos: number;
  conteoPorCategoria: ConteoPorCategoriaMeteoro;
  iniciarSesion: () => void;
  seleccionarLluvia: (lluviaId: string) => void;
  registrarAvistamiento: (categoria: CategoriaMeteoro) => AvistamientoMeteoro;
  deshacerUltimo: () => AvistamientoMeteoro | null;
  reiniciarSesion: () => void;
  alternarAdaptacionOcular: () => void;
  reiniciarAdaptacionOcular: () => void;
  construirResumenCuaderno: (
    opciones?: OpcionesResumenCuadernoMeteoros
  ) => NuevoRegistroObservacion;
}

type EscuchaSincronizacion = (estado: EstadoSesionMeteoros) => void;
const escuchasSincronizacion = new Set<EscuchaSincronizacion>();

function notificarCambioSesion(estado: EstadoSesionMeteoros): void {
  for (const escucha of escuchasSincronizacion) {
    escucha(estado);
  }
}

export function esCategoriaMeteoroValida(valor: unknown): valor is CategoriaMeteoro {
  return (
    typeof valor === 'string' &&
    CATEGORIAS_METEORO_VALIDAS.has(valor as CategoriaMeteoro)
  );
}

export function esAvistamientoMeteoroValido(valor: unknown): valor is AvistamientoMeteoro {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    return false;
  }
  const obj = valor as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    obj.id.trim().length === 0 ||
    obj.id.length > MAX_LONGITUD_ID
  ) {
    return false;
  }
  if (typeof obj.instanteIso !== 'string' || Number.isNaN(Date.parse(obj.instanteIso))) {
    return false;
  }
  if (!esCategoriaMeteoroValida(obj.categoria)) {
    return false;
  }
  if (
    obj.lluviaId !== undefined &&
    (typeof obj.lluviaId !== 'string' || obj.lluviaId.length > MAX_LONGITUD_ID)
  ) {
    return false;
  }
  return true;
}

export function esIdLluviaValido(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    LLUVIAS_ESTRELLAS.some((lluvia) => lluvia.id === id)
  );
}

export function crearEstadoInicialMeteoros(lluviaIdPorDefecto: string): EstadoSesionMeteoros {
  const lluviaId = esIdLluviaValido(lluviaIdPorDefecto)
    ? lluviaIdPorDefecto
    : LLUVIAS_ESTRELLAS[0].id;
  return {
    activo: false,
    inicioIso: null,
    avistamientos: [],
    lluviaSeleccionadaId: lluviaId,
    inicioAdaptacionMs: null,
    acumuladoAdaptacionMs: 0,
  };
}

/**
 * Parsea y valida la sesión de meteoros guardada en `localStorage`,
 * descartando entradas corruptas y aplicando límites de seguridad.
 */
export function parsearSesionMeteoros(
  raw: string | null,
  lluviaIdPorDefecto: string
): EstadoSesionMeteoros {
  const estadoBase = crearEstadoInicialMeteoros(lluviaIdPorDefecto);
  if (!raw) return estadoBase;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return estadoBase;
    }

    const obj = parsed as Record<string, unknown>;
    const activo = typeof obj.activo === 'boolean' ? obj.activo : false;
    const inicioIso =
      typeof obj.inicioIso === 'string' && !Number.isNaN(Date.parse(obj.inicioIso))
        ? new Date(obj.inicioIso).toISOString()
        : null;
    const lluviaSeleccionadaId = esIdLluviaValido(obj.lluviaSeleccionadaId)
      ? obj.lluviaSeleccionadaId
      : estadoBase.lluviaSeleccionadaId;

    let acumuladoAdaptacionMs =
      typeof obj.acumuladoAdaptacionMs === 'number' &&
      Number.isFinite(obj.acumuladoAdaptacionMs)
        ? Math.min(
            DURACION_ADAPTACION_OCULAR_MS,
            Math.max(0, Math.round(obj.acumuladoAdaptacionMs))
          )
        : 0;

    let inicioAdaptacionMs =
      typeof obj.inicioAdaptacionMs === 'number' &&
      Number.isFinite(obj.inicioAdaptacionMs) &&
      obj.inicioAdaptacionMs > 0
        ? obj.inicioAdaptacionMs
        : null;

    if (acumuladoAdaptacionMs >= DURACION_ADAPTACION_OCULAR_MS) {
      acumuladoAdaptacionMs = DURACION_ADAPTACION_OCULAR_MS;
      inicioAdaptacionMs = null;
    } else if (inicioAdaptacionMs !== null) {
      const transcurrido = Math.max(0, Date.now() - inicioAdaptacionMs);
      if (acumuladoAdaptacionMs + transcurrido >= DURACION_ADAPTACION_OCULAR_MS) {
        acumuladoAdaptacionMs = DURACION_ADAPTACION_OCULAR_MS;
        inicioAdaptacionMs = null;
      }
    }

    const avistamientos: AvistamientoMeteoro[] = [];
    if (Array.isArray(obj.avistamientos)) {
      const idsVistos = new Set<string>();
      for (const item of obj.avistamientos) {
        if (!esAvistamientoMeteoroValido(item)) continue;
        if (idsVistos.has(item.id)) continue;
        idsVistos.add(item.id);
        avistamientos.push({
          id: item.id.trim().slice(0, MAX_LONGITUD_ID),
          instanteIso: new Date(item.instanteIso).toISOString(),
          categoria: item.categoria,
          ...(item.lluviaId && esIdLluviaValido(item.lluviaId)
            ? { lluviaId: item.lluviaId }
            : {}),
        });
        if (avistamientos.length >= MAX_AVISTAMIENTOS_SESION) break;
      }
    }

    return {
      activo: activo || avistamientos.length > 0,
      inicioIso,
      avistamientos,
      lluviaSeleccionadaId,
      inicioAdaptacionMs,
      acumuladoAdaptacionMs,
    };
  } catch {
    return estadoBase;
  }
}

export function leerSesionMeteorosGuardada(lluviaIdPorDefecto: string): EstadoSesionMeteoros {
  try {
    return parsearSesionMeteoros(
      localStorage.getItem(CLAVE_SESION_METEOROS),
      lluviaIdPorDefecto
    );
  } catch {
    return crearEstadoInicialMeteoros(lluviaIdPorDefecto);
  }
}

export function guardarSesionMeteorosEnStorage(estado: EstadoSesionMeteoros): void {
  try {
    const acumuladoSeguro = Number.isFinite(estado.acumuladoAdaptacionMs)
      ? Math.min(
          DURACION_ADAPTACION_OCULAR_MS,
          Math.max(0, Math.round(estado.acumuladoAdaptacionMs))
        )
      : 0;
    const inicioSeguro =
      acumuladoSeguro < DURACION_ADAPTACION_OCULAR_MS &&
      typeof estado.inicioAdaptacionMs === 'number' &&
      Number.isFinite(estado.inicioAdaptacionMs) &&
      estado.inicioAdaptacionMs > 0
        ? estado.inicioAdaptacionMs
        : null;

    const saneado: EstadoSesionMeteoros = {
      activo: estado.activo,
      inicioIso: estado.inicioIso,
      avistamientos: estado.avistamientos.slice(-MAX_AVISTAMIENTOS_SESION),
      lluviaSeleccionadaId: estado.lluviaSeleccionadaId,
      inicioAdaptacionMs: inicioSeguro,
      acumuladoAdaptacionMs: acumuladoSeguro,
    };
    localStorage.setItem(CLAVE_SESION_METEOROS, JSON.stringify(saneado));
  } catch {
    // Ignora fallos de cuota o modo privado
  }
}

export function generarIdAvistamiento(): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    try {
      return globalThis.crypto.randomUUID();
    } catch {
      // Continúa con el respaldo seguro
    }
  }
  const marcaTiempo = Date.now().toString(36);
  const aleatorio = Math.random().toString(36).slice(2, 10);
  return `met-${marcaTiempo}-${aleatorio}`;
}

/**
 * Emite una respuesta háptica nativa diferenciada por tipo de meteoro:
 * - `ImpactStyle.Heavy` para bólidos.
 * - `ImpactStyle.Light` para meteoros de lluvia o esporádicos.
 * En navegador web realiza un no-op seguro sin lanzar excepciones.
 */
export async function dispararHapticaMeteoro(
  categoria: CategoriaMeteoro
): Promise<boolean> {
  if (!esPlataformaNativaSegura()) {
    return false;
  }

  try {
    await Haptics.impact({
      style: categoria === 'bolido' ? ImpactStyle.Heavy : ImpactStyle.Light,
    });
    return true;
  } catch {
    return false;
  }
}

export function calcularConteoPorCategoria(
  avistamientos: readonly AvistamientoMeteoro[]
): ConteoPorCategoriaMeteoro {
  const conteo: ConteoPorCategoriaMeteoro = {
    lluvia_activa: 0,
    esporadico: 0,
    bolido: 0,
  };
  for (const avistamiento of avistamientos) {
    conteo[avistamiento.categoria] += 1;
  }
  return conteo;
}

/**
 * Construye el registro estructurado para volcar la sesión de conteo al Cuaderno de Campo,
 * formateando las marcas horarias explícitamente en la zona horaria IANA del observatorio.
 */
export function construirResumenSesionMeteorosParaCuaderno(
  estado: EstadoSesionMeteoros,
  timezone: string,
  opciones: OpcionesResumenCuadernoMeteoros = {}
): NuevoRegistroObservacion {
  const tzSegura = normalizarZonaHoraria(timezone);
  const lluvia = obtenerLluviaPorId(estado.lluviaSeleccionadaId) ?? LLUVIAS_ESTRELLAS[0];
  const conteo = calcularConteoPorCategoria(estado.avistamientos);
  const total = estado.avistamientos.length;
  const ahora =
    opciones.ahora instanceof Date && !Number.isNaN(opciones.ahora.getTime())
      ? opciones.ahora
      : new Date();

  const fechaInicio =
    estado.inicioIso && !Number.isNaN(Date.parse(estado.inicioIso))
      ? new Date(estado.inicioIso)
      : estado.avistamientos.length > 0
        ? new Date(estado.avistamientos[0].instanteIso)
        : ahora;

  const fechaFin =
    estado.avistamientos.length > 0
      ? new Date(estado.avistamientos[estado.avistamientos.length - 1].instanteIso)
      : ahora;

  const finReal = fechaFin.getTime() >= fechaInicio.getTime() ? fechaFin : ahora;
  const duracionMinutos = Math.max(
    1,
    Math.round((finReal.getTime() - fechaInicio.getTime()) / 60_000)
  );
  const horaInicioTxt = formatearHoraEnZona(fechaInicio, tzSegura);
  const horaFinTxt = formatearHoraEnZona(finReal, tzSegura);

  const partesResumen: string[] = [
    `Sesión de conteo de meteoros (${lluvia.nombre}, radiante en ${lluvia.radiante}).`,
    `Franja (${tzSegura}): ${horaInicioTxt}–${horaFinTxt} (${duracionMinutos} min).`,
    `Total: ${total} (${conteo.lluvia_activa} de lluvia, ${conteo.esporadico} esporádicos, ${conteo.bolido} bólidos).`,
  ];

  if (
    typeof opciones.tasaEstimadaHora === 'number' &&
    Number.isFinite(opciones.tasaEstimadaHora)
  ) {
    partesResumen.push(
      `Tasa observable estimada: ~${opciones.tasaEstimadaHora} met/h (THZ teórico ${lluvia.thz}).`
    );
  }

  const seeingSeguro: ValoracionSeeing =
    opciones.seeing === 1 ||
    opciones.seeing === 2 ||
    opciones.seeing === 3 ||
    opciones.seeing === 4 ||
    opciones.seeing === 5
      ? opciones.seeing
      : 3;

  return {
    astroId: `lluvia-${lluvia.id}`,
    nombreAstro: `Meteoros · ${lluvia.nombre}`,
    categoriaAstro: 'constelacion',
    seeing: seeingSeguro,
    equipoUsado: 'Ojo desnudo · Contador de meteoros',
    notas: partesResumen.join(' ').slice(0, MAX_LONGITUD_NOTAS_CUADERNO),
  };
}

/**
 * Hook de dominio para gestionar una sesión de conteo de meteoros en vivo,
 * persistida de forma segura en `localStorage` y sincronizada entre componentes.
 */
export function useContadorMeteoros(): ResultadoHookContadorMeteoros {
  const { fechaMediodiaCivil, ubicacion } = useObservatorio();
  const timezone = normalizarZonaHoraria(
    ubicacion.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );

  const lluviaMasCercanaId = useMemo(
    () => seleccionarLluviaMasCercana(fechaMediodiaCivil, timezone).lluvia.id,
    [fechaMediodiaCivil, timezone]
  );

  const [estado, setEstado] = useState<EstadoSesionMeteoros>(() =>
    leerSesionMeteorosGuardada(lluviaMasCercanaId)
  );
  const estadoRef = useRef<EstadoSesionMeteoros>(estado);

  useEffect(() => {
    estadoRef.current = estado;
  }, [estado]);

  useEffect(() => {
    const sincronizar: EscuchaSincronizacion = (siguiente) => {
      estadoRef.current = siguiente;
      setEstado(siguiente);
    };
    escuchasSincronizacion.add(sincronizar);
    return () => {
      escuchasSincronizacion.delete(sincronizar);
    };
  }, []);

  const aplicarCambio = useCallback((siguiente: EstadoSesionMeteoros) => {
    estadoRef.current = siguiente;
    guardarSesionMeteorosEnStorage(siguiente);
    notificarCambioSesion(siguiente);
  }, []);

  const iniciarSesion = useCallback(() => {
    const actual = estadoRef.current;
    aplicarCambio({
      ...actual,
      activo: true,
      inicioIso: actual.inicioIso ?? new Date().toISOString(),
    });
  }, [aplicarCambio]);

  const seleccionarLluvia = useCallback(
    (lluviaId: string) => {
      if (!esIdLluviaValido(lluviaId)) return;
      const actual = estadoRef.current;
      if (actual.lluviaSeleccionadaId === lluviaId) return;
      aplicarCambio({
        ...actual,
        lluviaSeleccionadaId: lluviaId,
      });
    },
    [aplicarCambio]
  );

  const registrarAvistamiento = useCallback(
    (categoria: CategoriaMeteoro): AvistamientoMeteoro => {
      const actual = estadoRef.current;
      const ahoraIso = new Date().toISOString();
      const nuevo: AvistamientoMeteoro = {
        id: generarIdAvistamiento(),
        instanteIso: ahoraIso,
        categoria,
        ...(categoria === 'lluvia_activa'
          ? { lluviaId: actual.lluviaSeleccionadaId }
          : {}),
      };

      const siguientesAvistamientos = [...actual.avistamientos, nuevo].slice(
        -MAX_AVISTAMIENTOS_SESION
      );

      aplicarCambio({
        ...actual,
        activo: true,
        inicioIso: actual.inicioIso ?? ahoraIso,
        avistamientos: siguientesAvistamientos,
      });

      void dispararHapticaMeteoro(categoria);
      return nuevo;
    },
    [aplicarCambio]
  );

  const deshacerUltimo = useCallback((): AvistamientoMeteoro | null => {
    const actual = estadoRef.current;
    if (actual.avistamientos.length === 0) return null;
    const eliminado = actual.avistamientos[actual.avistamientos.length - 1];
    const restantes = actual.avistamientos.slice(0, -1);
    aplicarCambio({
      ...actual,
      avistamientos: restantes,
    });
    return eliminado;
  }, [aplicarCambio]);

  const reiniciarSesion = useCallback(() => {
    const actual = estadoRef.current;
    aplicarCambio({
      activo: false,
      inicioIso: null,
      avistamientos: [],
      lluviaSeleccionadaId: actual.lluviaSeleccionadaId,
      inicioAdaptacionMs: actual.inicioAdaptacionMs,
      acumuladoAdaptacionMs: actual.acumuladoAdaptacionMs,
    });
  }, [aplicarCambio]);

  const alternarAdaptacionOcular = useCallback(() => {
    const actual = estadoRef.current;
    const instante = Date.now();
    if (actual.inicioAdaptacionMs !== null) {
      const delta = Math.max(0, instante - actual.inicioAdaptacionMs);
      aplicarCambio({
        ...actual,
        acumuladoAdaptacionMs: Math.min(
          DURACION_ADAPTACION_OCULAR_MS,
          actual.acumuladoAdaptacionMs + delta
        ),
        inicioAdaptacionMs: null,
      });
      return;
    }

    const baseAcumulada =
      actual.acumuladoAdaptacionMs >= DURACION_ADAPTACION_OCULAR_MS
        ? 0
        : actual.acumuladoAdaptacionMs;
    aplicarCambio({
      ...actual,
      acumuladoAdaptacionMs: baseAcumulada,
      inicioAdaptacionMs: instante,
    });
  }, [aplicarCambio]);

  const reiniciarAdaptacionOcular = useCallback(() => {
    const actual = estadoRef.current;
    aplicarCambio({
      ...actual,
      inicioAdaptacionMs: null,
      acumuladoAdaptacionMs: 0,
    });
  }, [aplicarCambio]);

  // Detiene automáticamente la adaptación ocular al alcanzar los 20:00 (1_200_000 ms)
  useEffect(() => {
    if (estado.inicioAdaptacionMs === null || typeof window === 'undefined') return;
    const transcurrido = Math.max(0, Date.now() - estado.inicioAdaptacionMs);
    const restanteMs = Math.max(
      0,
      DURACION_ADAPTACION_OCULAR_MS - estado.acumuladoAdaptacionMs - transcurrido
    );
    const temporizador = window.setTimeout(() => {
      const actual = estadoRef.current;
      if (actual.inicioAdaptacionMs === null) return;
      aplicarCambio({
        ...actual,
        acumuladoAdaptacionMs: DURACION_ADAPTACION_OCULAR_MS,
        inicioAdaptacionMs: null,
      });
    }, restanteMs);

    return () => {
      window.clearTimeout(temporizador);
    };
  }, [estado.inicioAdaptacionMs, estado.acumuladoAdaptacionMs, aplicarCambio]);

  const construirResumenCuaderno = useCallback(
    (opciones?: OpcionesResumenCuadernoMeteoros): NuevoRegistroObservacion =>
      construirResumenSesionMeteorosParaCuaderno(
        estadoRef.current,
        timezone,
        opciones
      ),
    [timezone]
  );

  const conteoPorCategoria = useMemo(
    () => calcularConteoPorCategoria(estado.avistamientos),
    [estado.avistamientos]
  );

  return {
    activo: estado.activo,
    inicioIso: estado.inicioIso,
    avistamientos: estado.avistamientos,
    lluviaSeleccionadaId: estado.lluviaSeleccionadaId,
    inicioAdaptacionMs: estado.inicioAdaptacionMs,
    acumuladoAdaptacionMs: estado.acumuladoAdaptacionMs,
    totalAvistamientos: estado.avistamientos.length,
    conteoPorCategoria,
    iniciarSesion,
    seleccionarLluvia,
    registrarAvistamiento,
    deshacerUltimo,
    reiniciarSesion,
    alternarAdaptacionOcular,
    reiniciarAdaptacionOcular,
    construirResumenCuaderno,
  };
}

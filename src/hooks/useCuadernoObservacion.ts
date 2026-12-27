import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useObservatorio } from '../context/ObservatoryContext';
import type {
  NuevoRegistroObservacion,
  RegistroObservacion,
  ResultadoImportacionCsv,
  Ubicacion,
  ValoracionSeeing,
} from '../types/astronomy';
import { normalizarEscalaBortle } from '../utils/astronomia/calidadCielo';
import { importarRegistrosDesdeCsv } from '../utils/importarCuadernoCsv';
import {
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
} from '../utils/lunarCalculations';

export const CLAVE_CUADERNO_OBSERVACION = 'skyproject_cuaderno_v1';
export const MAX_REGISTROS_CUADERNO = 250;
export const MAX_LONGITUD_NOTAS_CUADERNO = 600;
export const MAX_LONGITUD_EQUIPO_CUADERNO = 120;

const MAX_LONGITUD_ID = 120;
const MAX_LONGITUD_NOMBRE = 160;
const MAX_LONGITUD_TIMEZONE = 80;
const PATRON_CLAVE_DIA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;

const CATEGORIAS_REGISTRO_VALIDAS: ReadonlySet<RegistroObservacion['categoriaAstro']> = new Set([
  'planeta',
  'estrella',
  'messier',
  'constelacion',
  'luna',
]);

type EscuchaSincronizacion = (registros: RegistroObservacion[]) => void;
const escuchasSincronizacion = new Set<EscuchaSincronizacion>();

function notificarCambioRegistros(registros: RegistroObservacion[]): void {
  for (const escucha of escuchasSincronizacion) {
    escucha(registros);
  }
}

/**
 * Recarga los registros del cuaderno desde `localStorage` y notifica
 * inmediatamente a todas las instancias activas de `useCuadernoObservacion`.
 */
export function sincronizarRegistrosCuadernoDesdeStorage(): RegistroObservacion[] {
  const actuales = leerRegistrosCuadernoGuardados();
  notificarCambioRegistros(actuales);
  return actuales;
}

export function esValoracionSeeingValida(valor: unknown): valor is ValoracionSeeing {
  return valor === 1 || valor === 2 || valor === 3 || valor === 4 || valor === 5;
}

export function esCategoriaRegistroObservacionValida(
  valor: unknown
): valor is RegistroObservacion['categoriaAstro'] {
  return (
    typeof valor === 'string' &&
    CATEGORIAS_REGISTRO_VALIDAS.has(valor as RegistroObservacion['categoriaAstro'])
  );
}

/**
 * Type guard estricto para validar registros del cuaderno leídos desde localStorage.
 */
export function esRegistroObservacionValido(valor: unknown): valor is RegistroObservacion {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    return false;
  }

  const obj = valor as Record<string, unknown>;

  if (typeof obj.id !== 'string' || obj.id.trim().length === 0 || obj.id.length > MAX_LONGITUD_ID) {
    return false;
  }
  if (
    typeof obj.astroId !== 'string' ||
    obj.astroId.trim().length === 0 ||
    obj.astroId.length > MAX_LONGITUD_ID
  ) {
    return false;
  }
  if (
    typeof obj.nombreAstro !== 'string' ||
    obj.nombreAstro.trim().length === 0 ||
    obj.nombreAstro.length > MAX_LONGITUD_NOMBRE
  ) {
    return false;
  }
  if (!esCategoriaRegistroObservacionValida(obj.categoriaAstro)) {
    return false;
  }
  if (typeof obj.fechaIso !== 'string' || Number.isNaN(Date.parse(obj.fechaIso))) {
    return false;
  }
  if (
    typeof obj.claveDiaCivil !== 'string' ||
    !PATRON_CLAVE_DIA_CIVIL.test(obj.claveDiaCivil)
  ) {
    return false;
  }
  if (
    typeof obj.timezone !== 'string' ||
    obj.timezone.trim().length === 0 ||
    obj.timezone.length > MAX_LONGITUD_TIMEZONE
  ) {
    return false;
  }
  if (
    typeof obj.observatorioNombre !== 'string' ||
    obj.observatorioNombre.length > MAX_LONGITUD_NOMBRE
  ) {
    return false;
  }
  if (
    typeof obj.latitud !== 'number' ||
    !Number.isFinite(obj.latitud) ||
    obj.latitud < -90 ||
    obj.latitud > 90
  ) {
    return false;
  }
  if (
    typeof obj.longitud !== 'number' ||
    !Number.isFinite(obj.longitud) ||
    obj.longitud < -180 ||
    obj.longitud > 180
  ) {
    return false;
  }
  if (
    typeof obj.bortle !== 'number' ||
    !Number.isFinite(obj.bortle) ||
    obj.bortle < 1 ||
    obj.bortle > 9
  ) {
    return false;
  }
  if (!esValoracionSeeingValida(obj.seeing)) {
    return false;
  }
  if (obj.equipoUsado !== undefined && typeof obj.equipoUsado !== 'string') {
    return false;
  }
  if (typeof obj.notas !== 'string') {
    return false;
  }

  return true;
}

export function normalizarTextoNotas(texto: string): string {
  return texto.trim().slice(0, MAX_LONGITUD_NOTAS_CUADERNO);
}

export function normalizarTextoEquipo(texto?: string): string | undefined {
  if (typeof texto !== 'string') return undefined;
  const limpio = texto.trim().slice(0, MAX_LONGITUD_EQUIPO_CUADERNO);
  return limpio.length > 0 ? limpio : undefined;
}

export function normalizarRegistroObservacion(registro: RegistroObservacion): RegistroObservacion {
  const latitud = Math.max(-90, Math.min(90, Number(registro.latitud.toFixed(5))));
  const longitud = Math.max(-180, Math.min(180, Number(registro.longitud.toFixed(5))));
  const timezone = normalizarZonaHoraria(registro.timezone, latitud, longitud);
  const fecha = new Date(registro.fechaIso);
  const fechaIso = Number.isNaN(fecha.getTime())
    ? new Date().toISOString()
    : fecha.toISOString();
  const claveDiaCivil = PATRON_CLAVE_DIA_CIVIL.test(registro.claveDiaCivil)
    ? registro.claveDiaCivil
    : obtenerClaveDiaCivil(new Date(fechaIso), timezone);
  const equipoUsado = normalizarTextoEquipo(registro.equipoUsado);

  return {
    id: registro.id.trim().slice(0, MAX_LONGITUD_ID),
    astroId: registro.astroId.trim().slice(0, MAX_LONGITUD_ID),
    nombreAstro: registro.nombreAstro.trim().slice(0, MAX_LONGITUD_NOMBRE),
    categoriaAstro: registro.categoriaAstro,
    fechaIso,
    claveDiaCivil,
    timezone,
    observatorioNombre:
      registro.observatorioNombre.trim().slice(0, MAX_LONGITUD_NOMBRE) ||
      'Observatorio sin nombre',
    latitud,
    longitud,
    bortle: normalizarEscalaBortle(registro.bortle),
    seeing: registro.seeing,
    ...(equipoUsado !== undefined ? { equipoUsado } : {}),
    notas: normalizarTextoNotas(registro.notas),
  };
}

/**
 * Genera un identificador único sin dependencias externas usando `crypto.randomUUID()`
 * con respaldo determinista/aleatorio seguro.
 */
export function generarIdRegistroObservacion(): string {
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
  return `obs-${marcaTiempo}-${aleatorio}`;
}

/**
 * Parsea el JSON persistido descartando registros corruptos o duplicados
 * y respetando el límite máximo de registros permitidos.
 */
export function parsearRegistrosCuaderno(raw: string | null): RegistroObservacion[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const vistos = new Set<string>();
    const validos: RegistroObservacion[] = [];

    for (const item of parsed) {
      if (!esRegistroObservacionValido(item)) continue;
      const normalizado = normalizarRegistroObservacion(item);
      if (vistos.has(normalizado.id)) continue;
      vistos.add(normalizado.id);
      validos.push(normalizado);
      if (validos.length >= MAX_REGISTROS_CUADERNO) break;
    }

    return validos;
  } catch {
    return [];
  }
}

export function leerRegistrosCuadernoGuardados(): RegistroObservacion[] {
  try {
    return parsearRegistrosCuaderno(localStorage.getItem(CLAVE_CUADERNO_OBSERVACION));
  } catch {
    return [];
  }
}

export function guardarRegistrosCuadernoEnStorage(
  registros: readonly RegistroObservacion[]
): void {
  try {
    const acotados = registros.slice(0, MAX_REGISTROS_CUADERNO);
    localStorage.setItem(CLAVE_CUADERNO_OBSERVACION, JSON.stringify(acotados));
  } catch {
    // Ignora fallos de cuota o modo privado
  }
}

export interface ContextoCreacionRegistro {
  ubicacion: Ubicacion;
  fechaSeleccionada: Date;
  claveDiaCivil: string;
}

export function construirRegistroObservacion(
  datos: NuevoRegistroObservacion,
  contexto: ContextoCreacionRegistro
): RegistroObservacion {
  const fechaValida =
    contexto.fechaSeleccionada instanceof Date &&
    !Number.isNaN(contexto.fechaSeleccionada.getTime())
      ? contexto.fechaSeleccionada
      : new Date();
  const timezone = normalizarZonaHoraria(
    contexto.ubicacion.timezone,
    contexto.ubicacion.latitud,
    contexto.ubicacion.longitud
  );
  const claveDiaCivil = PATRON_CLAVE_DIA_CIVIL.test(contexto.claveDiaCivil)
    ? contexto.claveDiaCivil
    : obtenerClaveDiaCivil(fechaValida, timezone);
  const seeingSeguro: ValoracionSeeing = esValoracionSeeingValida(datos.seeing)
    ? datos.seeing
    : 3;
  const equipoUsado = normalizarTextoEquipo(datos.equipoUsado);

  return normalizarRegistroObservacion({
    id: generarIdRegistroObservacion(),
    astroId: datos.astroId,
    nombreAstro: datos.nombreAstro,
    categoriaAstro: datos.categoriaAstro,
    fechaIso: fechaValida.toISOString(),
    claveDiaCivil,
    timezone,
    observatorioNombre: contexto.ubicacion.nombre || 'Observatorio sin nombre',
    latitud: contexto.ubicacion.latitud,
    longitud: contexto.ubicacion.longitud,
    bortle: normalizarEscalaBortle(contexto.ubicacion.bortle),
    seeing: seeingSeguro,
    ...(equipoUsado !== undefined ? { equipoUsado } : {}),
    notas: datos.notas,
  });
}

export function calcularTotalObservadosUnicos(
  registros: readonly RegistroObservacion[]
): number {
  const idsUnicos = new Set<string>();
  for (const registro of registros) {
    idsUnicos.add(registro.astroId.trim().toLowerCase());
  }
  return idsUnicos.size;
}

export interface ResultadoHookCuadernoObservacion {
  registros: RegistroObservacion[];
  registrarObservacion: (datos: NuevoRegistroObservacion) => RegistroObservacion | null;
  importarDesdeCsv: (contenidoCsv: string) => ResultadoImportacionCsv<RegistroObservacion>;
  eliminarRegistro: (id: string) => void;
  limpiarCuaderno: () => void;
  totalObservadosUnicos: number;
  estaObservado: (astroId: string) => boolean;
}

/**
 * Gestiona el Cuaderno de Campo Astronómico persistido en `localStorage`,
 * conectado directamente a `useObservatorio()` para capturar ubicación,
 * instante y día civil IANA al registrar una observación.
 */
export function useCuadernoObservacion(): ResultadoHookCuadernoObservacion {
  const { ubicacion, fechaSeleccionada, claveDiaCivil } = useObservatorio();
  const [registros, setRegistros] = useState<RegistroObservacion[]>(() =>
    leerRegistrosCuadernoGuardados()
  );
  const registrosRef = useRef<RegistroObservacion[]>(registros);

  useEffect(() => {
    registrosRef.current = registros;
  }, [registros]);

  useEffect(() => {
    const sincronizar: EscuchaSincronizacion = (siguientes) => {
      registrosRef.current = siguientes;
      setRegistros(siguientes);
    };
    escuchasSincronizacion.add(sincronizar);
    return () => {
      escuchasSincronizacion.delete(sincronizar);
    };
  }, []);

  const registrarObservacion = useCallback(
    (datos: NuevoRegistroObservacion): RegistroObservacion | null => {
      if (datos.astroId.trim().length === 0 || datos.nombreAstro.trim().length === 0) {
        return null;
      }

      const nuevo = construirRegistroObservacion(datos, {
        ubicacion,
        fechaSeleccionada,
        claveDiaCivil,
      });

      const siguientes = [nuevo, ...registrosRef.current].slice(0, MAX_REGISTROS_CUADERNO);
      registrosRef.current = siguientes;
      guardarRegistrosCuadernoEnStorage(siguientes);
      notificarCambioRegistros(siguientes);
      return nuevo;
    },
    [ubicacion, fechaSeleccionada, claveDiaCivil]
  );

  const importarDesdeCsv = useCallback(
    (contenidoCsv: string): ResultadoImportacionCsv<RegistroObservacion> => {
      const actuales = registrosRef.current;
      const resultado = importarRegistrosDesdeCsv(contenidoCsv, actuales, {
        limiteMaximo: MAX_REGISTROS_CUADERNO,
        zonaHorariaPorDefecto: normalizarZonaHoraria(
          ubicacion.timezone,
          ubicacion.latitud,
          ubicacion.longitud
        ),
        observatorioPorDefecto: {
          nombre: ubicacion.nombre,
          latitud: ubicacion.latitud,
          longitud: ubicacion.longitud,
          bortle: normalizarEscalaBortle(ubicacion.bortle),
        },
        generarId: generarIdRegistroObservacion,
      });

      if (resultado.validos.length > 0) {
        const normalizados = resultado.validos
          .map((registro) => normalizarRegistroObservacion(registro))
          .filter((registro) => esRegistroObservacionValido(registro));

        if (normalizados.length > 0) {
          const siguientes = [...normalizados, ...actuales]
            .sort((a, b) => Date.parse(b.fechaIso) - Date.parse(a.fechaIso))
            .slice(0, MAX_REGISTROS_CUADERNO);
          registrosRef.current = siguientes;
          guardarRegistrosCuadernoEnStorage(siguientes);
          notificarCambioRegistros(siguientes);
        }
      }

      return resultado;
    },
    [ubicacion]
  );

  const eliminarRegistro = useCallback((id: string) => {
    const siguientes = registrosRef.current.filter((registro) => registro.id !== id);
    registrosRef.current = siguientes;
    guardarRegistrosCuadernoEnStorage(siguientes);
    notificarCambioRegistros(siguientes);
  }, []);

  const limpiarCuaderno = useCallback(() => {
    registrosRef.current = [];
    guardarRegistrosCuadernoEnStorage([]);
    notificarCambioRegistros([]);
  }, []);

  const idsObservados = useMemo(() => {
    const conjunto = new Set<string>();
    for (const registro of registros) {
      conjunto.add(registro.astroId.trim().toLowerCase());
    }
    return conjunto;
  }, [registros]);

  const totalObservadosUnicos = idsObservados.size;

  const estaObservado = useCallback(
    (astroId: string): boolean => {
      const clave = astroId.trim().toLowerCase();
      if (clave.length === 0) return false;
      return idsObservados.has(clave);
    },
    [idsObservados]
  );

  return {
    registros,
    registrarObservacion,
    importarDesdeCsv,
    eliminarRegistro,
    limpiarCuaderno,
    totalObservadosUnicos,
    estaObservado,
  };
}

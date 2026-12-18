import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useObservatorio } from '../context/ObservatoryContext';
import {
  calcularCielo,
  calcularEstrellas,
  calcularMessier,
} from '../core/skyCalculator';
import { CATALOGO_ESTRELLAS } from '../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../data/messier110';
import type {
  EscalaBortle,
  EstadoSesionGuiadaPersistido,
  FaseSesionGuiada,
  ObjetivoSesionGuiada,
  Ubicacion,
} from '../types/astronomy';
import {
  NELM_BASE_POR_BORTLE,
  normalizarEscalaBortle,
} from '../utils/astronomia/calidadCielo';
import {
  calcularCulminacionAstro,
  calcularVentanaNocturna,
  formatearHoraCorta,
} from '../utils/astronomia/culminacion';
import {
  parsearDiametroMessierArcmin,
  sugerirConsejoOpticoObjetivo,
} from '../utils/astronomia/opticaTelescopio';
import { normalizarZonaHoraria } from '../utils/lunarCalculations';

export const CLAVE_SESION_GUIADA = 'skyproject_sesion_guiada_v1';
export const ALTITUD_MINIMA_SESION_DEG = 15;
export const MIN_OBJETIVOS_SESION_GUIADA = 5;
export const MAX_OBJETIVOS_SESION_GUIADA = 8;
export const MAX_LONGITUD_NOTAS_SESION = 800;

const MAX_LONGITUD_ID_OBJETIVO = 80;
const MAX_CLAVES_CHECKLIST = 16;
const PATRON_CLAVE_DIA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;

const FASES_VALIDAS: ReadonlySet<FaseSesionGuiada> = new Set([
  'preparacion',
  'adaptacion_ocular',
  'observacion_objetivos',
  'cierre_cuaderno',
]);

/** Objetivos Messier icónicos priorizados en rutas guiadas cuando están bien elevados. */
const MESSIER_DESTACADOS: ReadonlySet<string> = new Set([
  'M31',
  'M42',
  'M45',
  'M13',
  'M44',
  'M7',
  'M8',
  'M27',
  'M57',
  'M81',
  'M82',
  'M51',
  'M22',
  'M6',
  'M11',
  'M35',
  'M37',
  'M41',
  'M4',
  'M3',
  'M5',
  'M15',
  'M33',
]);

const MAPA_MESSIER_CATALOGO = new Map(CATALOGO_MESSIER.map((m) => [m.id, m]));
const MAPA_ESTRELLAS_CATALOGO = new Map(CATALOGO_ESTRELLAS.map((e) => [e.id, e]));

type EscuchaSincronizacion = (estado: EstadoSesionGuiadaPersistido) => void;
const escuchasSincronizacion = new Set<EscuchaSincronizacion>();

function notificarCambioSesionGuiada(estado: EstadoSesionGuiadaPersistido): void {
  for (const escucha of escuchasSincronizacion) {
    escucha(estado);
  }
}

export function esFaseSesionGuiada(valor: unknown): valor is FaseSesionGuiada {
  return typeof valor === 'string' && FASES_VALIDAS.has(valor as FaseSesionGuiada);
}

export function crearEstadoSesionGuiadaInicial(
  claveDiaCivil: string
): EstadoSesionGuiadaPersistido {
  const claveSegura = PATRON_CLAVE_DIA_CIVIL.test(claveDiaCivil) ? claveDiaCivil : '';
  return {
    claveDiaCivil: claveSegura,
    faseActiva: 'preparacion',
    checklistPreparacion: {},
    idsObjetivosObservados: [],
    notasRapidasSesion: '',
  };
}

/**
 * Parsea y valida de forma defensiva el estado persistido de la sesión guiada.
 * Si el `claveDiaCivil` guardado no coincide con el día civil actual del observatorio,
 * reinicia limpiamente los objetivos observados, notas y fase para la nueva noche.
 */
export function parsearEstadoSesionGuiada(
  raw: string | null,
  claveDiaCivilActual: string
): EstadoSesionGuiadaPersistido {
  const base = crearEstadoSesionGuiadaInicial(claveDiaCivilActual);
  if (!raw) return base;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return base;
    }

    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.claveDiaCivil !== 'string' ||
      !PATRON_CLAVE_DIA_CIVIL.test(obj.claveDiaCivil) ||
      obj.claveDiaCivil !== claveDiaCivilActual
    ) {
      return base;
    }

    const faseActiva: FaseSesionGuiada = esFaseSesionGuiada(obj.faseActiva)
      ? obj.faseActiva
      : 'preparacion';

    const checklistPreparacion: Record<string, boolean> = {};
    if (
      typeof obj.checklistPreparacion === 'object' &&
      obj.checklistPreparacion !== null &&
      !Array.isArray(obj.checklistPreparacion)
    ) {
      let conteoClaves = 0;
      for (const [clave, valor] of Object.entries(
        obj.checklistPreparacion as Record<string, unknown>
      )) {
        if (conteoClaves >= MAX_CLAVES_CHECKLIST) break;
        const claveLimpia = clave.trim().slice(0, 60);
        if (claveLimpia.length > 0 && typeof valor === 'boolean') {
          checklistPreparacion[claveLimpia] = valor;
          conteoClaves += 1;
        }
      }
    }

    const idsObjetivosObservados: string[] = [];
    if (Array.isArray(obj.idsObjetivosObservados)) {
      const vistos = new Set<string>();
      for (const item of obj.idsObjetivosObservados) {
        if (typeof item !== 'string') continue;
        const idLimpio = item.trim().slice(0, MAX_LONGITUD_ID_OBJETIVO);
        if (idLimpio.length === 0 || vistos.has(idLimpio)) continue;
        vistos.add(idLimpio);
        idsObjetivosObservados.push(idLimpio);
        if (idsObjetivosObservados.length >= 64) break;
      }
    }

    const notasRapidasSesion =
      typeof obj.notasRapidasSesion === 'string'
        ? obj.notasRapidasSesion.slice(0, MAX_LONGITUD_NOTAS_SESION)
        : '';

    return {
      claveDiaCivil: claveDiaCivilActual,
      faseActiva,
      checklistPreparacion,
      idsObjetivosObservados,
      notasRapidasSesion,
    };
  } catch {
    return base;
  }
}

export function leerEstadoSesionGuiadaGuardado(
  claveDiaCivilActual: string
): EstadoSesionGuiadaPersistido {
  try {
    return parsearEstadoSesionGuiada(
      localStorage.getItem(CLAVE_SESION_GUIADA),
      claveDiaCivilActual
    );
  } catch {
    return crearEstadoSesionGuiadaInicial(claveDiaCivilActual);
  }
}

export function guardarEstadoSesionGuiadaEnStorage(
  estado: EstadoSesionGuiadaPersistido
): void {
  try {
    const saneado: EstadoSesionGuiadaPersistido = {
      claveDiaCivil: estado.claveDiaCivil,
      faseActiva: esFaseSesionGuiada(estado.faseActiva) ? estado.faseActiva : 'preparacion',
      checklistPreparacion: { ...estado.checklistPreparacion },
      idsObjetivosObservados: Array.from(new Set(estado.idsObjetivosObservados)).slice(0, 64),
      notasRapidasSesion: estado.notasRapidasSesion.slice(0, MAX_LONGITUD_NOTAS_SESION),
    };
    localStorage.setItem(CLAVE_SESION_GUIADA, JSON.stringify(saneado));
  } catch {
    // Ignora errores de cuota o modo privado
  }
}

interface CandidatoSesionInterno extends Omit<ObjetivoSesionGuiada, 'observado'> {
  culminacionMs: number;
  puntuacion: number;
}

export interface ParametrosCalculoObjetivosSesion {
  fechaReferencia: Date;
  ubicacion: Ubicacion;
  escalaBortle: EscalaBortle;
}

/**
 * Calcula entre 5 y 8 objetivos óptimos visibles durante la noche civil activa
 * (`altitud >= 15°`), adaptados a la escala Bortle (priorizando astros brillantes
 * en cielos urbanos Bortle >= 6) y ordenados cronológicamente por culminación meridiana
 * en la zona horaria IANA del observatorio.
 */
export function calcularObjetivosSesionGuiada({
  fechaReferencia,
  ubicacion,
  escalaBortle,
}: ParametrosCalculoObjetivosSesion): Omit<ObjetivoSesionGuiada, 'observado'>[] {
  const bortle = normalizarEscalaBortle(escalaBortle);
  const timezone = normalizarZonaHoraria(
    ubicacion.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );
  const nelm = NELM_BASE_POR_BORTLE[bortle];
  const cieloUrbano = bortle >= 6;

  const ventana = calcularVentanaNocturna(
    ubicacion.latitud,
    ubicacion.longitud,
    fechaReferencia
  );
  const centroNoche = new Date((ventana.inicio.getTime() + ventana.fin.getTime()) / 2);

  const cuerposNoche = calcularCielo(centroNoche, ubicacion);
  const messierNoche = calcularMessier(centroNoche, ubicacion);
  const estrellasNoche = calcularEstrellas(centroNoche, ubicacion);

  const candidatosSistemaSolar: CandidatoSesionInterno[] = [];
  const candidatosMessier: CandidatoSesionInterno[] = [];
  const candidatosEstrellas: CandidatoSesionInterno[] = [];

  for (const cuerpo of cuerposNoche) {
    if (cuerpo.altitud < ALTITUD_MINIMA_SESION_DEG) continue;
    if (typeof cuerpo.raHoras !== 'number' || typeof cuerpo.decGrados !== 'number') continue;
    if (cieloUrbano && cuerpo.tipo === 'planeta' && cuerpo.magnitud > 5.8) continue;

    const culminacion = calcularCulminacionAstro(
      cuerpo.raHoras,
      cuerpo.decGrados,
      ubicacion.latitud,
      ubicacion.longitud,
      fechaReferencia,
      timezone
    );
    const horaCulminacionTexto = culminacion.horaCulminacion
      ? formatearHoraCorta(culminacion.horaCulminacion, timezone)
      : '—';

    const categoria: ObjetivoSesionGuiada['categoria'] =
      cuerpo.tipo === 'luna' ? 'luna' : 'planeta';
    const puntuacionBrillo = Math.max(0, 10 - cuerpo.magnitud);
    const bonusUrbano = cieloUrbano ? 4 : 1.5;
    const bonusAltitud = Math.min(cuerpo.altitud, 75) / 15;

    candidatosSistemaSolar.push({
      id: cuerpo.id,
      nombre: cuerpo.nombre,
      categoria,
      magnitud: cuerpo.magnitud,
      altitudActualDeg: cuerpo.altitud,
      azimutActualDeg: cuerpo.acimut,
      horaCulminacionTexto,
      consejoOptico: sugerirConsejoOpticoObjetivo({
        categoria,
        id: cuerpo.id,
        magnitud: cuerpo.magnitud,
        escalaBortle: bortle,
      }),
      culminacionMs: culminacion.horaCulminacion?.getTime() ?? Number.MAX_SAFE_INTEGER,
      puntuacion: puntuacionBrillo + bonusUrbano + bonusAltitud,
    });
  }

  const limiteMagMessier = cieloUrbano ? Math.min(6.5, nelm + 1.5) : Math.min(9.5, nelm + 3.2);

  for (const obj of messierNoche) {
    if (obj.altitud < ALTITUD_MINIMA_SESION_DEG) continue;
    if (obj.magnitud > limiteMagMessier) continue;

    const datosBase = MAPA_MESSIER_CATALOGO.get(obj.id);
    if (!datosBase) continue;

    const culminacion = calcularCulminacionAstro(
      obj.raHoras,
      obj.decGrados,
      ubicacion.latitud,
      ubicacion.longitud,
      fechaReferencia,
      timezone
    );
    const horaCulminacionTexto = culminacion.horaCulminacion
      ? formatearHoraCorta(culminacion.horaCulminacion, timezone)
      : '—';

    const nombre = obj.nombreComun
      ? `${obj.id} · ${obj.nombreComun}`
      : `${obj.id} · ${obj.nombreNGC}`;
    const diametroArcmin = parsearDiametroMessierArcmin(obj.tamanoArcmin);
    const esDestacado = MESSIER_DESTACADOS.has(obj.id);
    const bonusOptimo = culminacion.estadoVisibilidad === 'optimo_noche' ? 2.5 : 0;
    const bonusDestacado = esDestacado ? 3 : 0;
    const puntuacionBrillo = Math.max(0, 10 - obj.magnitud);
    const bonusAltitud = Math.min(obj.altitud, 75) / 18;

    candidatosMessier.push({
      id: obj.id,
      nombre,
      categoria: 'messier',
      magnitud: obj.magnitud,
      altitudActualDeg: obj.altitud,
      azimutActualDeg: obj.acimut,
      horaCulminacionTexto,
      consejoOptico: sugerirConsejoOpticoObjetivo({
        categoria: 'messier',
        id: obj.id,
        magnitud: obj.magnitud,
        diametroArcmin,
        escalaBortle: bortle,
      }),
      culminacionMs: culminacion.horaCulminacion?.getTime() ?? Number.MAX_SAFE_INTEGER,
      puntuacion: puntuacionBrillo + bonusDestacado + bonusOptimo + bonusAltitud,
    });
  }

  for (const estrella of estrellasNoche) {
    if (estrella.altitud < ALTITUD_MINIMA_SESION_DEG) continue;
    if (!estrella.nombre) continue;
    if (estrella.magnitud > (cieloUrbano ? 1.8 : 2.2)) continue;
    if (!MAPA_ESTRELLAS_CATALOGO.has(estrella.id)) continue;

    const culminacion = calcularCulminacionAstro(
      estrella.raHoras,
      estrella.decGrados,
      ubicacion.latitud,
      ubicacion.longitud,
      fechaReferencia,
      timezone
    );
    const horaCulminacionTexto = culminacion.horaCulminacion
      ? formatearHoraCorta(culminacion.horaCulminacion, timezone)
      : '—';

    const puntuacionBrillo = Math.max(0, 6 - estrella.magnitud);
    const bonusUrbano = cieloUrbano ? 2.5 : 0.5;
    const bonusAltitud = Math.min(estrella.altitud, 75) / 20;

    candidatosEstrellas.push({
      id: estrella.id,
      nombre: estrella.nombre,
      categoria: 'estrella',
      magnitud: estrella.magnitud,
      altitudActualDeg: estrella.altitud,
      azimutActualDeg: estrella.acimut,
      horaCulminacionTexto,
      consejoOptico: sugerirConsejoOpticoObjetivo({
        categoria: 'estrella',
        id: estrella.id,
        magnitud: estrella.magnitud,
        escalaBortle: bortle,
      }),
      culminacionMs: culminacion.horaCulminacion?.getTime() ?? Number.MAX_SAFE_INTEGER,
      puntuacion: puntuacionBrillo + bonusUrbano + bonusAltitud,
    });
  }

  const ordenarPorPuntuacion = (a: CandidatoSesionInterno, b: CandidatoSesionInterno) =>
    b.puntuacion - a.puntuacion || a.magnitud - b.magnitud || b.altitudActualDeg - a.altitudActualDeg;

  candidatosSistemaSolar.sort(ordenarPorPuntuacion);
  candidatosMessier.sort(ordenarPorPuntuacion);
  candidatosEstrellas.sort(ordenarPorPuntuacion);

  const seleccionados: CandidatoSesionInterno[] = [];
  const idsUsados = new Set<string>();

  const agregarDesde = (lista: readonly CandidatoSesionInterno[], limite: number) => {
    let agregados = 0;
    for (const candidato of lista) {
      if (seleccionados.length >= MAX_OBJETIVOS_SESION_GUIADA || agregados >= limite) break;
      if (idsUsados.has(candidato.id)) continue;
      idsUsados.add(candidato.id);
      seleccionados.push(candidato);
      agregados += 1;
    }
  };

  if (cieloUrbano) {
    // En cielos Bortle >= 6 priorizamos Luna, planetas brillantes, estrellas guía y los Messier más luminosos
    agregarDesde(candidatosSistemaSolar, 3);
    agregarDesde(candidatosEstrellas, 3);
    agregarDesde(candidatosMessier, 2);
  } else {
    // En cielos oscuros/rurales priorizamos Messier destacados junto a Sistema Solar y estrellas guía
    agregarDesde(candidatosSistemaSolar, 2);
    agregarDesde(candidatosMessier, 4);
    agregarDesde(candidatosEstrellas, 2);
  }

  // Rellena hasta un máximo de 8 objetivos si alguna cuota quedó corta
  if (seleccionados.length < MAX_OBJETIVOS_SESION_GUIADA) {
    const restantes = [
      ...candidatosSistemaSolar,
      ...candidatosMessier,
      ...candidatosEstrellas,
    ].sort(ordenarPorPuntuacion);
    agregarDesde(restantes, MAX_OBJETIVOS_SESION_GUIADA - seleccionados.length);
  }

  // Garantiza el orden cronológico por culminación meridiana
  seleccionados.sort((a, b) => {
    if (a.culminacionMs !== b.culminacionMs) {
      return a.culminacionMs - b.culminacionMs;
    }
    if (a.magnitud !== b.magnitud) {
      return a.magnitud - b.magnitud;
    }
    return a.nombre.localeCompare(b.nombre, 'es');
  });

  return seleccionados.slice(0, MAX_OBJETIVOS_SESION_GUIADA).map((item) => ({
    id: item.id,
    nombre: item.nombre,
    categoria: item.categoria,
    magnitud: item.magnitud,
    altitudActualDeg: item.altitudActualDeg,
    azimutActualDeg: item.azimutActualDeg,
    horaCulminacionTexto: item.horaCulminacionTexto,
    consejoOptico: item.consejoOptico,
  }));
}

export interface ResultadoHookSesionGuiada {
  claveDiaCivil: string;
  faseActiva: FaseSesionGuiada;
  setFaseActiva: (fase: FaseSesionGuiada) => void;
  checklistPreparacion: Record<string, boolean>;
  alternarPasoPreparacion: (pasoId: string, valorForzado?: boolean) => void;
  objetivos: ObjetivoSesionGuiada[];
  idsObjetivosObservados: string[];
  marcarObjetivoObservado: (objetivoId: string) => void;
  alternarObjetivoObservado: (objetivoId: string) => void;
  notasRapidasSesion: string;
  setNotasRapidasSesion: (notas: string) => void;
  totalObservados: number;
  progresoPorcentaje: number;
  reiniciarSesionGuiada: () => void;
}

/**
 * Hook dedicado para la Sesión Nocturna Guiada en 4 fases.
 * - Persiste en `localStorage` bajo `skyproject_sesion_guiada_v1` y reinicia automáticamente
 *   al cambiar `claveDiaCivil` (zona IANA del observatorio).
 * - Memoiza los 5–8 objetivos recomendados únicamente por `claveDiaCivil`, ubicación y Bortle
 *   (aislado del reloj por segundo del Time-Lapse).
 */
export function useSesionGuiada(): ResultadoHookSesionGuiada {
  const { coordenadasEstables, bortleActual, claveDiaCivil, fechaMediodiaCivil } =
    useObservatorio();

  const [estado, setEstado] = useState<EstadoSesionGuiadaPersistido>(() =>
    leerEstadoSesionGuiadaGuardado(claveDiaCivil)
  );
  const estadoRef = useRef<EstadoSesionGuiadaPersistido>(estado);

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

  // Reinicia limpiamente la sesión guiada cuando cambia el día civil en la zona IANA
  useEffect(() => {
    if (estadoRef.current.claveDiaCivil === claveDiaCivil) return;
    const siguiente = leerEstadoSesionGuiadaGuardado(claveDiaCivil);
    estadoRef.current = siguiente;
    guardarEstadoSesionGuiadaEnStorage(siguiente);
    notificarCambioSesionGuiada(siguiente);
  }, [claveDiaCivil]);

  const aplicarCambio = useCallback((siguiente: EstadoSesionGuiadaPersistido) => {
    estadoRef.current = siguiente;
    guardarEstadoSesionGuiadaEnStorage(siguiente);
    notificarCambioSesionGuiada(siguiente);
  }, []);

  const setFaseActiva = useCallback(
    (fase: FaseSesionGuiada) => {
      if (!esFaseSesionGuiada(fase)) return;
      const actual = estadoRef.current;
      if (actual.faseActiva === fase) return;
      aplicarCambio({
        ...actual,
        claveDiaCivil,
        faseActiva: fase,
      });
    },
    [aplicarCambio, claveDiaCivil]
  );

  const alternarPasoPreparacion = useCallback(
    (pasoId: string, valorForzado?: boolean) => {
      const claveLimpia = pasoId.trim().slice(0, 60);
      if (!claveLimpia) return;
      const actual = estadoRef.current;
      const valorActual = Boolean(actual.checklistPreparacion[claveLimpia]);
      const siguienteValor = typeof valorForzado === 'boolean' ? valorForzado : !valorActual;
      if (valorActual === siguienteValor) return;
      aplicarCambio({
        ...actual,
        claveDiaCivil,
        checklistPreparacion: {
          ...actual.checklistPreparacion,
          [claveLimpia]: siguienteValor,
        },
      });
    },
    [aplicarCambio, claveDiaCivil]
  );

  const marcarObjetivoObservado = useCallback(
    (objetivoId: string) => {
      const idLimpio = objetivoId.trim().slice(0, MAX_LONGITUD_ID_OBJETIVO);
      if (!idLimpio) return;
      const actual = estadoRef.current;
      if (actual.idsObjetivosObservados.includes(idLimpio)) return;
      aplicarCambio({
        ...actual,
        claveDiaCivil,
        idsObjetivosObservados: [...actual.idsObjetivosObservados, idLimpio],
      });
    },
    [aplicarCambio, claveDiaCivil]
  );

  const alternarObjetivoObservado = useCallback(
    (objetivoId: string) => {
      const idLimpio = objetivoId.trim().slice(0, MAX_LONGITUD_ID_OBJETIVO);
      if (!idLimpio) return;
      const actual = estadoRef.current;
      const yaObservado = actual.idsObjetivosObservados.includes(idLimpio);
      const siguientesIds = yaObservado
        ? actual.idsObjetivosObservados.filter((id) => id !== idLimpio)
        : [...actual.idsObjetivosObservados, idLimpio];
      aplicarCambio({
        ...actual,
        claveDiaCivil,
        idsObjetivosObservados: siguientesIds,
      });
    },
    [aplicarCambio, claveDiaCivil]
  );

  const setNotasRapidasSesion = useCallback(
    (notas: string) => {
      const acotadas = notas.slice(0, MAX_LONGITUD_NOTAS_SESION);
      const actual = estadoRef.current;
      if (actual.notasRapidasSesion === acotadas) return;
      aplicarCambio({
        ...actual,
        claveDiaCivil,
        notasRapidasSesion: acotadas,
      });
    },
    [aplicarCambio, claveDiaCivil]
  );

  const reiniciarSesionGuiada = useCallback(() => {
    aplicarCambio(crearEstadoSesionGuiadaInicial(claveDiaCivil));
  }, [aplicarCambio, claveDiaCivil]);

  // Memoizado por fechaMediodiaCivil (anclada a claveDiaCivil en zona IANA), ubicación y Bortle (nunca por Time-Lapse)
  const objetivosBase = useMemo(
    () =>
      calcularObjetivosSesionGuiada({
        fechaReferencia: fechaMediodiaCivil,
        ubicacion: coordenadasEstables,
        escalaBortle: bortleActual,
      }),
    [fechaMediodiaCivil, coordenadasEstables, bortleActual]
  );

  const conjuntoObservados = useMemo(
    () => new Set(estado.idsObjetivosObservados),
    [estado.idsObjetivosObservados]
  );

  const objetivos = useMemo<ObjetivoSesionGuiada[]>(
    () =>
      objetivosBase.map((obj) => ({
        ...obj,
        observado: conjuntoObservados.has(obj.id),
      })),
    [objetivosBase, conjuntoObservados]
  );

  const totalObservados = useMemo(
    () => objetivos.filter((obj) => obj.observado).length,
    [objetivos]
  );

  const progresoPorcentaje =
    objetivos.length > 0 ? Math.round((totalObservados / objetivos.length) * 100) : 0;

  return {
    claveDiaCivil,
    faseActiva: estado.faseActiva,
    setFaseActiva,
    checklistPreparacion: estado.checklistPreparacion,
    alternarPasoPreparacion,
    objetivos,
    idsObjetivosObservados: estado.idsObjetivosObservados,
    marcarObjetivoObservado,
    alternarObjetivoObservado,
    notasRapidasSesion: estado.notasRapidasSesion,
    setNotasRapidasSesion,
    totalObservados,
    progresoPorcentaje,
    reiniciarSesionGuiada,
  };
}

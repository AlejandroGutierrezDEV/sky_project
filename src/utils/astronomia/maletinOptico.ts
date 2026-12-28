import { OCULARES_COMUNES, PRESETS_TELESCOPIOS } from '../../data/presetsTelescopio';
import {
  CATALOGO_SENSORES_ASTROFOTO,
  obtenerSensorAstrofotoPorId,
} from '../../data/sensoresAstrofoto';
import type {
  BarlowMaletin,
  CamaraMaletin,
  ComparativaOcularResumen,
  ConfiguracionTelescopio,
  MaletinOpticoUsuario,
  MetricasOpticas,
  OcularMaletin,
  ResultadoValidacionElementoMaletin,
  ResumenTrenOpticoActivo,
  SensorAstrofotoPreset,
  TelescopioMaletin,
  TipoElementoMaletinOptico,
} from '../../types/astronomy';
import {
  calcularComparativaOcular,
  calcularMetricasOpticas,
  evaluarAlertasOpticasOcular,
  type AlertaOpticaOcular,
} from './opticaTelescopio';

export const MAX_TELESCOPIOS_MALETIN = 12;
export const MAX_OCULARES_MALETIN = 24;
export const MAX_BARLOWS_MALETIN = 8;
export const MAX_CAMARAS_MALETIN = 12;
export const MAX_LONGITUD_NOMBRE_EQUIPO = 60;
export const MAX_LONGITUD_NOTAS_EQUIPO = 180;

export const RANGOS_MALETIN_OPTICO = {
  telescopio: {
    aperturaMm: { min: 20, max: 1000 },
    focalMm: { min: 100, max: 10000 },
  },
  ocular: {
    focalMm: { min: 1, max: 100 },
    campoAparenteGrados: { min: 20, max: 120 },
  },
  barlow: {
    factor: { min: 1.1, max: 5 },
  },
  camara: {
    anchoSensorMm: { min: 1, max: 80 },
    altoSensorMm: { min: 1, max: 80 },
    tamanoPixelUm: { min: 0.5, max: 25 },
  },
} as const;

export const MALETIN_OPTICO_VACIO: MaletinOpticoUsuario = {
  version: 1,
  telescopios: [],
  oculares: [],
  barlows: [],
  camaras: [],
  telescopioActivoId: null,
  ocularAId: null,
  ocularBId: null,
  barlowActivoId: null,
  camaraActivaId: null,
  actualizadoIso: '',
};

let contadorFallbackId = 0;

/**
 * Genera un identificador único seguro para piezas del maletín óptico.
 * Usa `crypto.randomUUID()` cuando está disponible con respaldo determinista seguro.
 */
export function generarIdElementoMaletin(prefijo: TipoElementoMaletinOptico | string): string {
  const prefijoLimpio =
    prefijo
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '') || 'equipo';
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${prefijoLimpio}-${globalThis.crypto.randomUUID()}`;
  }
  contadorFallbackId += 1;
  return `${prefijoLimpio}-${Date.now().toString(36)}-${contadorFallbackId.toString(36)}`;
}

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esNumeroEnRango(valor: unknown, min: number, max: number): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= min && valor <= max;
}

function limpiarTextoOpcional(valor: unknown, maxLongitud: number): string | undefined {
  if (typeof valor !== 'string') return undefined;
  const limpio = valor.trim();
  if (limpio.length === 0) return undefined;
  return limpio.slice(0, maxLongitud);
}

function validarNombreYNotas(
  nombre: unknown,
  notas: unknown,
  errores: string[]
): { nombreLimpio: string; notasLimpias?: string } {
  const nombreLimpio = typeof nombre === 'string' ? nombre.trim() : '';
  if (nombreLimpio.length === 0) {
    errores.push('El nombre del equipo es obligatorio.');
  } else if (nombreLimpio.length > MAX_LONGITUD_NOMBRE_EQUIPO) {
    errores.push(
      `El nombre no puede superar ${MAX_LONGITUD_NOMBRE_EQUIPO} caracteres.`
    );
  }

  let notasLimpias: string | undefined;
  if (notas !== undefined) {
    if (typeof notas !== 'string') {
      errores.push('Las notas deben ser texto válido.');
    } else {
      const trimmed = notas.trim();
      if (trimmed.length > MAX_LONGITUD_NOTAS_EQUIPO) {
        errores.push(
          `Las notas no pueden superar ${MAX_LONGITUD_NOTAS_EQUIPO} caracteres.`
        );
      } else if (trimmed.length > 0) {
        notasLimpias = trimmed;
      }
    }
  }

  return { nombreLimpio, notasLimpias };
}

export function validarTelescopioMaletin(
  entrada: Partial<TelescopioMaletin> | null | undefined
): ResultadoValidacionElementoMaletin {
  const errores: string[] = [];
  if (!entrada || typeof entrada !== 'object') {
    return { valido: false, errores: ['Los datos del telescopio no son válidos.'] };
  }

  validarNombreYNotas(entrada.nombre, entrada.notas, errores);

  if (
    !esNumeroEnRango(
      entrada.aperturaMm,
      RANGOS_MALETIN_OPTICO.telescopio.aperturaMm.min,
      RANGOS_MALETIN_OPTICO.telescopio.aperturaMm.max
    )
  ) {
    errores.push(
      `La apertura debe estar entre ${RANGOS_MALETIN_OPTICO.telescopio.aperturaMm.min} y ${RANGOS_MALETIN_OPTICO.telescopio.aperturaMm.max} mm.`
    );
  }

  if (
    !esNumeroEnRango(
      entrada.focalMm,
      RANGOS_MALETIN_OPTICO.telescopio.focalMm.min,
      RANGOS_MALETIN_OPTICO.telescopio.focalMm.max
    )
  ) {
    errores.push(
      `La distancia focal debe estar entre ${RANGOS_MALETIN_OPTICO.telescopio.focalMm.min} y ${RANGOS_MALETIN_OPTICO.telescopio.focalMm.max} mm.`
    );
  }

  return { valido: errores.length === 0, errores };
}

export function validarOcularMaletin(
  entrada: Partial<OcularMaletin> | null | undefined
): ResultadoValidacionElementoMaletin {
  const errores: string[] = [];
  if (!entrada || typeof entrada !== 'object') {
    return { valido: false, errores: ['Los datos del ocular no son válidos.'] };
  }

  validarNombreYNotas(entrada.nombre, entrada.notas, errores);

  if (
    !esNumeroEnRango(
      entrada.focalMm,
      RANGOS_MALETIN_OPTICO.ocular.focalMm.min,
      RANGOS_MALETIN_OPTICO.ocular.focalMm.max
    )
  ) {
    errores.push(
      `La focal del ocular debe estar entre ${RANGOS_MALETIN_OPTICO.ocular.focalMm.min} y ${RANGOS_MALETIN_OPTICO.ocular.focalMm.max} mm.`
    );
  }

  if (
    !esNumeroEnRango(
      entrada.campoAparenteGrados,
      RANGOS_MALETIN_OPTICO.ocular.campoAparenteGrados.min,
      RANGOS_MALETIN_OPTICO.ocular.campoAparenteGrados.max
    )
  ) {
    errores.push(
      `El campo aparente debe estar entre ${RANGOS_MALETIN_OPTICO.ocular.campoAparenteGrados.min}° y ${RANGOS_MALETIN_OPTICO.ocular.campoAparenteGrados.max}°.`
    );
  }

  if (
    entrada.barriletePulgadas !== undefined &&
    entrada.barriletePulgadas !== 1.25 &&
    entrada.barriletePulgadas !== 2
  ) {
    errores.push('El barrilete debe ser 1,25" o 2".');
  }

  return { valido: errores.length === 0, errores };
}

export function validarBarlowMaletin(
  entrada: Partial<BarlowMaletin> | null | undefined
): ResultadoValidacionElementoMaletin {
  const errores: string[] = [];
  if (!entrada || typeof entrada !== 'object') {
    return { valido: false, errores: ['Los datos de la lente Barlow no son válidos.'] };
  }

  validarNombreYNotas(entrada.nombre, entrada.notas, errores);

  if (
    !esNumeroEnRango(
      entrada.factor,
      RANGOS_MALETIN_OPTICO.barlow.factor.min,
      RANGOS_MALETIN_OPTICO.barlow.factor.max
    )
  ) {
    errores.push(
      `El factor Barlow debe estar entre ${RANGOS_MALETIN_OPTICO.barlow.factor.min}× y ${RANGOS_MALETIN_OPTICO.barlow.factor.max}×.`
    );
  }

  return { valido: errores.length === 0, errores };
}

export function validarCamaraMaletin(
  entrada: Partial<CamaraMaletin> | null | undefined
): ResultadoValidacionElementoMaletin {
  const errores: string[] = [];
  if (!entrada || typeof entrada !== 'object') {
    return { valido: false, errores: ['Los datos de la cámara no son válidos.'] };
  }

  validarNombreYNotas(entrada.nombre, entrada.notas, errores);

  if (
    !esNumeroEnRango(
      entrada.anchoSensorMm,
      RANGOS_MALETIN_OPTICO.camara.anchoSensorMm.min,
      RANGOS_MALETIN_OPTICO.camara.anchoSensorMm.max
    )
  ) {
    errores.push(
      `El ancho del sensor debe estar entre ${RANGOS_MALETIN_OPTICO.camara.anchoSensorMm.min} y ${RANGOS_MALETIN_OPTICO.camara.anchoSensorMm.max} mm.`
    );
  }

  if (
    !esNumeroEnRango(
      entrada.altoSensorMm,
      RANGOS_MALETIN_OPTICO.camara.altoSensorMm.min,
      RANGOS_MALETIN_OPTICO.camara.altoSensorMm.max
    )
  ) {
    errores.push(
      `El alto del sensor debe estar entre ${RANGOS_MALETIN_OPTICO.camara.altoSensorMm.min} y ${RANGOS_MALETIN_OPTICO.camara.altoSensorMm.max} mm.`
    );
  }

  if (
    !esNumeroEnRango(
      entrada.tamanoPixelUm,
      RANGOS_MALETIN_OPTICO.camara.tamanoPixelUm.min,
      RANGOS_MALETIN_OPTICO.camara.tamanoPixelUm.max
    )
  ) {
    errores.push(
      `El tamaño de píxel debe estar entre ${RANGOS_MALETIN_OPTICO.camara.tamanoPixelUm.min} y ${RANGOS_MALETIN_OPTICO.camara.tamanoPixelUm.max} µm.`
    );
  }

  return { valido: errores.length === 0, errores };
}

function normalizarTelescopioElemento(entrada: unknown): TelescopioMaletin | null {
  if (!esObjetoPlano(entrada)) return null;
  const id = typeof entrada.id === 'string' ? entrada.id.trim() : '';
  if (!id) return null;

  const candidato: Partial<TelescopioMaletin> = {
    id,
    nombre: typeof entrada.nombre === 'string' ? entrada.nombre.trim() : '',
    aperturaMm: typeof entrada.aperturaMm === 'number' ? entrada.aperturaMm : Number.NaN,
    focalMm: typeof entrada.focalMm === 'number' ? entrada.focalMm : Number.NaN,
    idPresetOrigen: limpiarTextoOpcional(entrada.idPresetOrigen, 64),
    notas: limpiarTextoOpcional(entrada.notas, MAX_LONGITUD_NOTAS_EQUIPO),
  };

  if (!validarTelescopioMaletin(candidato).valido) return null;

  return {
    id,
    nombre: candidato.nombre as string,
    aperturaMm: Number((candidato.aperturaMm as number).toFixed(2)),
    focalMm: Number((candidato.focalMm as number).toFixed(2)),
    ...(candidato.idPresetOrigen ? { idPresetOrigen: candidato.idPresetOrigen } : {}),
    ...(candidato.notas ? { notas: candidato.notas } : {}),
  };
}

function normalizarOcularElemento(entrada: unknown): OcularMaletin | null {
  if (!esObjetoPlano(entrada)) return null;
  const id = typeof entrada.id === 'string' ? entrada.id.trim() : '';
  if (!id) return null;

  const barrilete =
    entrada.barriletePulgadas === 1.25 || entrada.barriletePulgadas === 2
      ? entrada.barriletePulgadas
      : undefined;

  const candidato: Partial<OcularMaletin> = {
    id,
    nombre: typeof entrada.nombre === 'string' ? entrada.nombre.trim() : '',
    focalMm: typeof entrada.focalMm === 'number' ? entrada.focalMm : Number.NaN,
    campoAparenteGrados:
      typeof entrada.campoAparenteGrados === 'number'
        ? entrada.campoAparenteGrados
        : Number.NaN,
    barriletePulgadas: barrilete,
    idPresetOrigen: limpiarTextoOpcional(entrada.idPresetOrigen, 64),
    notas: limpiarTextoOpcional(entrada.notas, MAX_LONGITUD_NOTAS_EQUIPO),
  };

  if (!validarOcularMaletin(candidato).valido) return null;

  return {
    id,
    nombre: candidato.nombre as string,
    focalMm: Number((candidato.focalMm as number).toFixed(2)),
    campoAparenteGrados: Number((candidato.campoAparenteGrados as number).toFixed(1)),
    ...(barrilete ? { barriletePulgadas: barrilete } : {}),
    ...(candidato.idPresetOrigen ? { idPresetOrigen: candidato.idPresetOrigen } : {}),
    ...(candidato.notas ? { notas: candidato.notas } : {}),
  };
}

function normalizarBarlowElemento(entrada: unknown): BarlowMaletin | null {
  if (!esObjetoPlano(entrada)) return null;
  const id = typeof entrada.id === 'string' ? entrada.id.trim() : '';
  if (!id) return null;

  const candidato: Partial<BarlowMaletin> = {
    id,
    nombre: typeof entrada.nombre === 'string' ? entrada.nombre.trim() : '',
    factor: typeof entrada.factor === 'number' ? entrada.factor : Number.NaN,
    notas: limpiarTextoOpcional(entrada.notas, MAX_LONGITUD_NOTAS_EQUIPO),
  };

  if (!validarBarlowMaletin(candidato).valido) return null;

  return {
    id,
    nombre: candidato.nombre as string,
    factor: Number((candidato.factor as number).toFixed(2)),
    ...(candidato.notas ? { notas: candidato.notas } : {}),
  };
}

function normalizarCamaraElemento(entrada: unknown): CamaraMaletin | null {
  if (!esObjetoPlano(entrada)) return null;
  const id = typeof entrada.id === 'string' ? entrada.id.trim() : '';
  if (!id) return null;

  const candidato: Partial<CamaraMaletin> = {
    id,
    nombre: typeof entrada.nombre === 'string' ? entrada.nombre.trim() : '',
    anchoSensorMm:
      typeof entrada.anchoSensorMm === 'number' ? entrada.anchoSensorMm : Number.NaN,
    altoSensorMm:
      typeof entrada.altoSensorMm === 'number' ? entrada.altoSensorMm : Number.NaN,
    tamanoPixelUm:
      typeof entrada.tamanoPixelUm === 'number' ? entrada.tamanoPixelUm : Number.NaN,
    idSensorOrigen: limpiarTextoOpcional(entrada.idSensorOrigen, 64),
    notas: limpiarTextoOpcional(entrada.notas, MAX_LONGITUD_NOTAS_EQUIPO),
  };

  if (!validarCamaraMaletin(candidato).valido) return null;

  return {
    id,
    nombre: candidato.nombre as string,
    anchoSensorMm: Number((candidato.anchoSensorMm as number).toFixed(2)),
    altoSensorMm: Number((candidato.altoSensorMm as number).toFixed(2)),
    tamanoPixelUm: Number((candidato.tamanoPixelUm as number).toFixed(2)),
    ...(candidato.idSensorOrigen ? { idSensorOrigen: candidato.idSensorOrigen } : {}),
    ...(candidato.notas ? { notas: candidato.notas } : {}),
  };
}

function deduplicarYAcotar<T extends { id: string }>(
  elementos: unknown,
  normalizar: (item: unknown) => T | null,
  maximo: number
): T[] {
  if (!Array.isArray(elementos)) return [];
  const resultado: T[] = [];
  const idsVistos = new Set<string>();

  for (const item of elementos) {
    if (resultado.length >= maximo) break;
    const normalizado = normalizar(item);
    if (!normalizado || idsVistos.has(normalizado.id)) continue;
    idsVistos.add(normalizado.id);
    resultado.push(normalizado);
  }

  return resultado;
}

function resolverPunteroActivo<T extends { id: string }>(
  idCandidato: unknown,
  lista: readonly T[],
  seleccionarPrimeroSiFalta: boolean
): string | null {
  if (typeof idCandidato === 'string' && idCandidato.trim().length > 0) {
    const limpio = idCandidato.trim();
    if (lista.some((item) => item.id === limpio)) {
      return limpio;
    }
  }
  if (seleccionarPrimeroSiFalta && lista.length > 0) {
    return lista[0].id;
  }
  return null;
}

/**
 * Normaliza y sanea cualquier entrada desconocida a un `MaletinOpticoUsuario`
 * válido, deduplicado por `id`, acotado a los topes máximos y con punteros íntegros.
 */
export function normalizarMaletinOptico(entrada: unknown): MaletinOpticoUsuario {
  if (!esObjetoPlano(entrada)) {
    return { ...MALETIN_OPTICO_VACIO };
  }

  const telescopios = deduplicarYAcotar(
    entrada.telescopios,
    normalizarTelescopioElemento,
    MAX_TELESCOPIOS_MALETIN
  );
  const oculares = deduplicarYAcotar(
    entrada.oculares,
    normalizarOcularElemento,
    MAX_OCULARES_MALETIN
  );
  const barlows = deduplicarYAcotar(
    entrada.barlows,
    normalizarBarlowElemento,
    MAX_BARLOWS_MALETIN
  );
  const camaras = deduplicarYAcotar(
    entrada.camaras,
    normalizarCamaraElemento,
    MAX_CAMARAS_MALETIN
  );

  const telescopioActivoId = resolverPunteroActivo(
    entrada.telescopioActivoId,
    telescopios,
    telescopios.length > 0
  );
  const ocularAId = resolverPunteroActivo(
    entrada.ocularAId,
    oculares,
    oculares.length > 0
  );
  const ocularBId = resolverPunteroActivo(entrada.ocularBId, oculares, false);
  const barlowActivoId = resolverPunteroActivo(entrada.barlowActivoId, barlows, false);
  const camaraActivaId = resolverPunteroActivo(
    entrada.camaraActivaId,
    camaras,
    camaras.length > 0
  );

  const actualizadoIso =
    typeof entrada.actualizadoIso === 'string' &&
    !Number.isNaN(Date.parse(entrada.actualizadoIso))
      ? entrada.actualizadoIso
      : '';

  return {
    version: 1,
    telescopios,
    oculares,
    barlows,
    camaras,
    telescopioActivoId,
    ocularAId,
    ocularBId,
    barlowActivoId,
    camaraActivaId,
    actualizadoIso,
  };
}

export function esMaletinVacio(maletin: MaletinOpticoUsuario): boolean {
  return (
    maletin.telescopios.length === 0 &&
    maletin.oculares.length === 0 &&
    maletin.barlows.length === 0 &&
    maletin.camaras.length === 0
  );
}

export interface ResultadoOperacionMaletin {
  maletin: MaletinOpticoUsuario;
  validacion: ResultadoValidacionElementoMaletin;
}

export function agregarTelescopio(
  maletin: MaletinOpticoUsuario,
  entrada: Omit<TelescopioMaletin, 'id'> & { id?: string },
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  if (maletin.telescopios.length >= MAX_TELESCOPIOS_MALETIN) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: [`Has alcanzado el máximo de ${MAX_TELESCOPIOS_MALETIN} telescopios en el maletín.`],
      },
    };
  }

  const validacion = validarTelescopioMaletin(entrada);
  if (!validacion.valido) {
    return { maletin, validacion };
  }

  const id = entrada.id?.trim() || generarIdElementoMaletin('telescopio');
  if (maletin.telescopios.some((item) => item.id === id)) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: ['Ya existe un telescopio con el mismo identificador en el maletín.'],
      },
    };
  }

  const nuevo: TelescopioMaletin = {
    id,
    nombre: entrada.nombre.trim(),
    aperturaMm: Number(entrada.aperturaMm.toFixed(2)),
    focalMm: Number(entrada.focalMm.toFixed(2)),
    ...(entrada.idPresetOrigen?.trim()
      ? { idPresetOrigen: entrada.idPresetOrigen.trim() }
      : {}),
    ...(entrada.notas?.trim() ? { notas: entrada.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      telescopios: [...maletin.telescopios, nuevo],
      telescopioActivoId: maletin.telescopioActivoId ?? nuevo.id,
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function actualizarTelescopio(
  maletin: MaletinOpticoUsuario,
  telescopio: TelescopioMaletin,
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  const validacion = validarTelescopioMaletin(telescopio);
  if (!validacion.valido) {
    return { maletin, validacion };
  }
  if (!maletin.telescopios.some((item) => item.id === telescopio.id)) {
    return {
      maletin,
      validacion: { valido: false, errores: ['No se encontró el telescopio a actualizar.'] },
    };
  }

  const actualizado: TelescopioMaletin = {
    id: telescopio.id,
    nombre: telescopio.nombre.trim(),
    aperturaMm: Number(telescopio.aperturaMm.toFixed(2)),
    focalMm: Number(telescopio.focalMm.toFixed(2)),
    ...(telescopio.idPresetOrigen?.trim()
      ? { idPresetOrigen: telescopio.idPresetOrigen.trim() }
      : {}),
    ...(telescopio.notas?.trim() ? { notas: telescopio.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      telescopios: maletin.telescopios.map((item) =>
        item.id === actualizado.id ? actualizado : item
      ),
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function eliminarTelescopio(
  maletin: MaletinOpticoUsuario,
  id: string,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  const restantes = maletin.telescopios.filter((item) => item.id !== id);
  if (restantes.length === maletin.telescopios.length) return maletin;

  const telescopioActivoId =
    maletin.telescopioActivoId === id
      ? (restantes[0]?.id ?? null)
      : maletin.telescopioActivoId;

  return {
    ...maletin,
    telescopios: restantes,
    telescopioActivoId,
    actualizadoIso: instanteIso,
  };
}

export function agregarOcular(
  maletin: MaletinOpticoUsuario,
  entrada: Omit<OcularMaletin, 'id'> & { id?: string },
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  if (maletin.oculares.length >= MAX_OCULARES_MALETIN) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: [`Has alcanzado el máximo de ${MAX_OCULARES_MALETIN} oculares en el maletín.`],
      },
    };
  }

  const validacion = validarOcularMaletin(entrada);
  if (!validacion.valido) {
    return { maletin, validacion };
  }

  const id = entrada.id?.trim() || generarIdElementoMaletin('ocular');
  if (maletin.oculares.some((item) => item.id === id)) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: ['Ya existe un ocular con el mismo identificador en el maletín.'],
      },
    };
  }

  const nuevo: OcularMaletin = {
    id,
    nombre: entrada.nombre.trim(),
    focalMm: Number(entrada.focalMm.toFixed(2)),
    campoAparenteGrados: Number(entrada.campoAparenteGrados.toFixed(1)),
    ...(entrada.barriletePulgadas ? { barriletePulgadas: entrada.barriletePulgadas } : {}),
    ...(entrada.idPresetOrigen?.trim()
      ? { idPresetOrigen: entrada.idPresetOrigen.trim() }
      : {}),
    ...(entrada.notas?.trim() ? { notas: entrada.notas.trim() } : {}),
  };

  const ocularAId = maletin.ocularAId ?? nuevo.id;
  const ocularBId =
    maletin.ocularBId ?? (maletin.ocularAId !== null && maletin.ocularAId !== nuevo.id ? nuevo.id : null);

  return {
    maletin: {
      ...maletin,
      oculares: [...maletin.oculares, nuevo],
      ocularAId,
      ocularBId,
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function actualizarOcular(
  maletin: MaletinOpticoUsuario,
  ocular: OcularMaletin,
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  const validacion = validarOcularMaletin(ocular);
  if (!validacion.valido) {
    return { maletin, validacion };
  }
  if (!maletin.oculares.some((item) => item.id === ocular.id)) {
    return {
      maletin,
      validacion: { valido: false, errores: ['No se encontró el ocular a actualizar.'] },
    };
  }

  const actualizado: OcularMaletin = {
    id: ocular.id,
    nombre: ocular.nombre.trim(),
    focalMm: Number(ocular.focalMm.toFixed(2)),
    campoAparenteGrados: Number(ocular.campoAparenteGrados.toFixed(1)),
    ...(ocular.barriletePulgadas ? { barriletePulgadas: ocular.barriletePulgadas } : {}),
    ...(ocular.idPresetOrigen?.trim()
      ? { idPresetOrigen: ocular.idPresetOrigen.trim() }
      : {}),
    ...(ocular.notas?.trim() ? { notas: ocular.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      oculares: maletin.oculares.map((item) =>
        item.id === actualizado.id ? actualizado : item
      ),
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function eliminarOcular(
  maletin: MaletinOpticoUsuario,
  id: string,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  const restantes = maletin.oculares.filter((item) => item.id !== id);
  if (restantes.length === maletin.oculares.length) return maletin;

  const ocularAId =
    maletin.ocularAId === id ? (restantes[0]?.id ?? null) : maletin.ocularAId;
  const ocularBId =
    maletin.ocularBId === id ? (restantes[0]?.id ?? null) : maletin.ocularBId;

  return {
    ...maletin,
    oculares: restantes,
    ocularAId,
    ocularBId,
    actualizadoIso: instanteIso,
  };
}

export function agregarBarlow(
  maletin: MaletinOpticoUsuario,
  entrada: Omit<BarlowMaletin, 'id'> & { id?: string },
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  if (maletin.barlows.length >= MAX_BARLOWS_MALETIN) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: [`Has alcanzado el máximo de ${MAX_BARLOWS_MALETIN} lentes Barlow en el maletín.`],
      },
    };
  }

  const validacion = validarBarlowMaletin(entrada);
  if (!validacion.valido) {
    return { maletin, validacion };
  }

  const id = entrada.id?.trim() || generarIdElementoMaletin('barlow');
  if (maletin.barlows.some((item) => item.id === id)) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: ['Ya existe una lente Barlow con el mismo identificador en el maletín.'],
      },
    };
  }

  const nueva: BarlowMaletin = {
    id,
    nombre: entrada.nombre.trim(),
    factor: Number(entrada.factor.toFixed(2)),
    ...(entrada.notas?.trim() ? { notas: entrada.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      barlows: [...maletin.barlows, nueva],
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function actualizarBarlow(
  maletin: MaletinOpticoUsuario,
  barlow: BarlowMaletin,
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  const validacion = validarBarlowMaletin(barlow);
  if (!validacion.valido) {
    return { maletin, validacion };
  }
  if (!maletin.barlows.some((item) => item.id === barlow.id)) {
    return {
      maletin,
      validacion: { valido: false, errores: ['No se encontró la lente Barlow a actualizar.'] },
    };
  }

  const actualizada: BarlowMaletin = {
    id: barlow.id,
    nombre: barlow.nombre.trim(),
    factor: Number(barlow.factor.toFixed(2)),
    ...(barlow.notas?.trim() ? { notas: barlow.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      barlows: maletin.barlows.map((item) =>
        item.id === actualizada.id ? actualizada : item
      ),
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function eliminarBarlow(
  maletin: MaletinOpticoUsuario,
  id: string,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  const restantes = maletin.barlows.filter((item) => item.id !== id);
  if (restantes.length === maletin.barlows.length) return maletin;

  // Si se elimina la lente Barlow activa, vuelve siempre a null para evitar multiplicaciones fantasma
  const barlowActivoId = maletin.barlowActivoId === id ? null : maletin.barlowActivoId;

  return {
    ...maletin,
    barlows: restantes,
    barlowActivoId,
    actualizadoIso: instanteIso,
  };
}

export function agregarCamara(
  maletin: MaletinOpticoUsuario,
  entrada: Omit<CamaraMaletin, 'id'> & { id?: string },
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  if (maletin.camaras.length >= MAX_CAMARAS_MALETIN) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: [`Has alcanzado el máximo de ${MAX_CAMARAS_MALETIN} cámaras en el maletín.`],
      },
    };
  }

  const validacion = validarCamaraMaletin(entrada);
  if (!validacion.valido) {
    return { maletin, validacion };
  }

  const id = entrada.id?.trim() || generarIdElementoMaletin('camara');
  if (maletin.camaras.some((item) => item.id === id)) {
    return {
      maletin,
      validacion: {
        valido: false,
        errores: ['Ya existe una cámara con el mismo identificador en el maletín.'],
      },
    };
  }

  const nueva: CamaraMaletin = {
    id,
    nombre: entrada.nombre.trim(),
    anchoSensorMm: Number(entrada.anchoSensorMm.toFixed(2)),
    altoSensorMm: Number(entrada.altoSensorMm.toFixed(2)),
    tamanoPixelUm: Number(entrada.tamanoPixelUm.toFixed(2)),
    ...(entrada.idSensorOrigen?.trim()
      ? { idSensorOrigen: entrada.idSensorOrigen.trim() }
      : {}),
    ...(entrada.notas?.trim() ? { notas: entrada.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      camaras: [...maletin.camaras, nueva],
      camaraActivaId: maletin.camaraActivaId ?? nueva.id,
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function actualizarCamara(
  maletin: MaletinOpticoUsuario,
  camara: CamaraMaletin,
  instanteIso = new Date().toISOString()
): ResultadoOperacionMaletin {
  const validacion = validarCamaraMaletin(camara);
  if (!validacion.valido) {
    return { maletin, validacion };
  }
  if (!maletin.camaras.some((item) => item.id === camara.id)) {
    return {
      maletin,
      validacion: { valido: false, errores: ['No se encontró la cámara a actualizar.'] },
    };
  }

  const actualizada: CamaraMaletin = {
    id: camara.id,
    nombre: camara.nombre.trim(),
    anchoSensorMm: Number(camara.anchoSensorMm.toFixed(2)),
    altoSensorMm: Number(camara.altoSensorMm.toFixed(2)),
    tamanoPixelUm: Number(camara.tamanoPixelUm.toFixed(2)),
    ...(camara.idSensorOrigen?.trim()
      ? { idSensorOrigen: camara.idSensorOrigen.trim() }
      : {}),
    ...(camara.notas?.trim() ? { notas: camara.notas.trim() } : {}),
  };

  return {
    maletin: {
      ...maletin,
      camaras: maletin.camaras.map((item) =>
        item.id === actualizada.id ? actualizada : item
      ),
      actualizadoIso: instanteIso,
    },
    validacion: { valido: true, errores: [] },
  };
}

export function eliminarCamara(
  maletin: MaletinOpticoUsuario,
  id: string,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  const restantes = maletin.camaras.filter((item) => item.id !== id);
  if (restantes.length === maletin.camaras.length) return maletin;

  const camaraActivaId =
    maletin.camaraActivaId === id ? (restantes[0]?.id ?? null) : maletin.camaraActivaId;

  return {
    ...maletin,
    camaras: restantes,
    camaraActivaId,
    actualizadoIso: instanteIso,
  };
}

export function seleccionarEquipoActivo(
  maletin: MaletinOpticoUsuario,
  tipo: TipoElementoMaletinOptico | 'ocularA' | 'ocularB',
  id: string | null,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  const idLimpio = id === null ? null : id.trim() || null;

  switch (tipo) {
    case 'telescopio': {
      if (idLimpio !== null && !maletin.telescopios.some((t) => t.id === idLimpio)) {
        return maletin;
      }
      return { ...maletin, telescopioActivoId: idLimpio, actualizadoIso: instanteIso };
    }
    case 'ocular':
    case 'ocularA': {
      if (idLimpio !== null && !maletin.oculares.some((o) => o.id === idLimpio)) {
        return maletin;
      }
      return { ...maletin, ocularAId: idLimpio, actualizadoIso: instanteIso };
    }
    case 'ocularB': {
      if (idLimpio !== null && !maletin.oculares.some((o) => o.id === idLimpio)) {
        return maletin;
      }
      return { ...maletin, ocularBId: idLimpio, actualizadoIso: instanteIso };
    }
    case 'barlow': {
      if (idLimpio !== null && !maletin.barlows.some((b) => b.id === idLimpio)) {
        return maletin;
      }
      return { ...maletin, barlowActivoId: idLimpio, actualizadoIso: instanteIso };
    }
    case 'camara': {
      if (idLimpio !== null && !maletin.camaras.some((c) => c.id === idLimpio)) {
        return maletin;
      }
      return { ...maletin, camaraActivaId: idLimpio, actualizadoIso: instanteIso };
    }
  }
}

export function intercambiarOcularesActivos(
  maletin: MaletinOpticoUsuario,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  if (maletin.ocularAId === maletin.ocularBId) return maletin;
  return {
    ...maletin,
    ocularAId: maletin.ocularBId,
    ocularBId: maletin.ocularAId,
    actualizadoIso: instanteIso,
  };
}

function fusionarColeccionPorId<T extends { id: string }>(
  actuales: readonly T[],
  entrantes: readonly T[],
  maximo: number
): T[] {
  const resultado: T[] = [];
  const ids = new Set<string>();

  for (const item of actuales) {
    if (resultado.length >= maximo) break;
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    resultado.push(item);
  }

  for (const item of entrantes) {
    if (resultado.length >= maximo) break;
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    resultado.push(item);
  }

  return resultado;
}

/**
 * Fusiona deterministamente dos maletines deduplicando por `id` sin rebasar los topes
 * máximos (`12/24/8/12`) y preservando siempre la integridad de los punteros activos.
 */
export function fusionarMaletinesOpticos(
  actual: MaletinOpticoUsuario,
  entrante: unknown,
  instanteIso = new Date().toISOString()
): MaletinOpticoUsuario {
  const base = normalizarMaletinOptico(actual);
  const nuevo = normalizarMaletinOptico(entrante);

  const telescopios = fusionarColeccionPorId(
    base.telescopios,
    nuevo.telescopios,
    MAX_TELESCOPIOS_MALETIN
  );
  const oculares = fusionarColeccionPorId(
    base.oculares,
    nuevo.oculares,
    MAX_OCULARES_MALETIN
  );
  const barlows = fusionarColeccionPorId(
    base.barlows,
    nuevo.barlows,
    MAX_BARLOWS_MALETIN
  );
  const camaras = fusionarColeccionPorId(
    base.camaras,
    nuevo.camaras,
    MAX_CAMARAS_MALETIN
  );

  return normalizarMaletinOptico({
    version: 1,
    telescopios,
    oculares,
    barlows,
    camaras,
    telescopioActivoId: base.telescopioActivoId ?? nuevo.telescopioActivoId,
    ocularAId: base.ocularAId ?? nuevo.ocularAId,
    ocularBId: base.ocularBId ?? nuevo.ocularBId,
    barlowActivoId: base.barlowActivoId ?? nuevo.barlowActivoId,
    camaraActivaId: base.camaraActivaId ?? nuevo.camaraActivaId,
    actualizadoIso: instanteIso,
  });
}

function formatearDecimalEs(valor: number, decimales = 1): string {
  const fijo = Number(valor.toFixed(decimales));
  return String(fijo).replace('.', ',');
}

/**
 * Construye el resumen del tren óptico activo y las etiquetas concisas
 * listas para el Cuaderno de Campo y el Planificador de Sesión.
 */
export function construirResumenTrenOpticoActivo(
  maletin: MaletinOpticoUsuario
): ResumenTrenOpticoActivo {
  const telescopio =
    maletin.telescopios.find((t) => t.id === maletin.telescopioActivoId) ?? null;
  const ocularA = maletin.oculares.find((o) => o.id === maletin.ocularAId) ?? null;
  const ocularB = maletin.oculares.find((o) => o.id === maletin.ocularBId) ?? null;
  const barlow = maletin.barlows.find((b) => b.id === maletin.barlowActivoId) ?? null;
  const camara = maletin.camaras.find((c) => c.id === maletin.camaraActivaId) ?? null;

  const focalEfectivaMm = telescopio
    ? Number((telescopio.focalMm * (barlow?.factor ?? 1)).toFixed(1))
    : null;
  const relacionFocalEfectiva =
    telescopio && focalEfectivaMm !== null && telescopio.aperturaMm > 0
      ? Number((focalEfectivaMm / telescopio.aperturaMm).toFixed(2))
      : null;

  const partesVisual: string[] = [];
  if (telescopio) {
    partesVisual.push(telescopio.nombre);
  }
  if (barlow) {
    partesVisual.push(`Barlow ${formatearDecimalEs(barlow.factor, 2)}×`);
  }
  if (ocularA) {
    partesVisual.push(
      `Ocular ${formatearDecimalEs(ocularA.focalMm, 1)} mm ${Math.round(
        ocularA.campoAparenteGrados
      )}°`
    );
  }
  const etiquetaVisualCuaderno =
    partesVisual.length > 0 ? partesVisual.join(' · ') : null;

  let etiquetaAstrofotoCuaderno: string | null = null;
  if (camara) {
    const detalleCamara = `${camara.nombre} (${formatearDecimalEs(
      camara.anchoSensorMm,
      1
    )}×${formatearDecimalEs(camara.altoSensorMm, 1)} mm, ${formatearDecimalEs(
      camara.tamanoPixelUm,
      2
    )} µm)`;
    const partesFoto: string[] = [];
    if (telescopio) partesFoto.push(telescopio.nombre);
    if (barlow) partesFoto.push(`Barlow ${formatearDecimalEs(barlow.factor, 2)}×`);
    partesFoto.push(detalleCamara);
    etiquetaAstrofotoCuaderno = partesFoto.join(' · ');
  }

  return {
    telescopio,
    ocularA,
    ocularB,
    barlow,
    camara,
    focalEfectivaMm,
    relacionFocalEfectiva,
    etiquetaVisualCuaderno,
    etiquetaAstrofotoCuaderno,
  };
}

export interface EvaluacionOcularMaletin {
  focalEfectivaMm: number;
  configuracionEquivalente: ConfiguracionTelescopio;
  metricas: MetricasOpticas;
  alertas: AlertaOpticaOcular[];
  comparativa: ComparativaOcularResumen | null;
}

/**
 * Evalúa un ocular del maletín con un telescopio y Barlow opcional delegando
 * estrictamente en las fórmulas SSOT de `opticaTelescopio.ts`.
 */
export function evaluarOcularDesdeMaletin(
  telescopio: TelescopioMaletin,
  ocular: OcularMaletin,
  barlow: BarlowMaletin | null = null,
  diametroAstroArcmin?: number
): EvaluacionOcularMaletin {
  const focalEfectivaMm = Number(
    (telescopio.focalMm * (barlow?.factor ?? 1)).toFixed(2)
  );
  const configuracionEquivalente: ConfiguracionTelescopio = {
    aperturaMm: telescopio.aperturaMm,
    focalTuboMm: focalEfectivaMm,
    focalOcularMm: ocular.focalMm,
    fovAparenteGrados: ocular.campoAparenteGrados,
    barlow: 1,
  };
  const metricas = calcularMetricasOpticas(configuracionEquivalente);
  const alertas = evaluarAlertasOpticasOcular(metricas);
  const comparativa =
    typeof diametroAstroArcmin === 'number' && Number.isFinite(diametroAstroArcmin)
      ? calcularComparativaOcular(
          configuracionEquivalente,
          diametroAstroArcmin,
          `${ocular.nombre} (${ocular.focalMm} mm · ${ocular.campoAparenteGrados}°)`
        )
      : null;

  return {
    focalEfectivaMm,
    configuracionEquivalente,
    metricas,
    alertas,
    comparativa,
  };
}

/**
 * Crea un `TelescopioMaletin` a partir de un preset real de `PRESETS_TELESCOPIOS`.
 */
export function crearTelescopioDesdePreset(
  idPreset: string
): Omit<TelescopioMaletin, 'id'> | null {
  const preset = PRESETS_TELESCOPIOS.find((p) => p.id === idPreset);
  if (!preset) return null;
  return {
    nombre: preset.nombre.slice(0, MAX_LONGITUD_NOMBRE_EQUIPO),
    aperturaMm: preset.configuracion.aperturaMm,
    focalMm: preset.configuracion.focalTuboMm,
    idPresetOrigen: preset.id,
    notas: preset.resumen.slice(0, MAX_LONGITUD_NOTAS_EQUIPO),
  };
}

/**
 * Crea un `OcularMaletin` a partir de un ocular común real de `OCULARES_COMUNES`.
 */
export function crearOcularDesdePreset(
  focalOcularMm: number
): Omit<OcularMaletin, 'id'> | null {
  const ocular = OCULARES_COMUNES.find((o) => o.focalOcularMm === focalOcularMm);
  if (!ocular) return null;
  return {
    nombre: `Ocular ${ocular.etiqueta} (${ocular.fovAparenteGrados}°)`.slice(
      0,
      MAX_LONGITUD_NOMBRE_EQUIPO
    ),
    focalMm: ocular.focalOcularMm,
    campoAparenteGrados: ocular.fovAparenteGrados,
    barriletePulgadas: 1.25,
    idPresetOrigen: `ocular-${ocular.focalOcularMm}mm`,
    notas: ocular.descripcion.slice(0, MAX_LONGITUD_NOTAS_EQUIPO),
  };
}

/**
 * Crea una `CamaraMaletin` a partir de un sensor real de `CATALOGO_SENSORES_ASTROFOTO`.
 */
export function crearCamaraDesdeSensor(
  idSensor: string
): Omit<CamaraMaletin, 'id'> | null {
  const sensor = CATALOGO_SENSORES_ASTROFOTO.find((s) => s.id === idSensor);
  if (!sensor) return null;
  return {
    nombre: sensor.nombre.slice(0, MAX_LONGITUD_NOMBRE_EQUIPO),
    anchoSensorMm: sensor.anchoMm,
    altoSensorMm: sensor.altoMm,
    tamanoPixelUm: sensor.tamanoPixelUm,
    idSensorOrigen: sensor.id,
    notas: sensor.descripcionCorta.slice(0, MAX_LONGITUD_NOTAS_EQUIPO),
  };
}

/**
 * Construye un `SensorAstrofotoPreset` compatible con `EstudioAstrofotografia`
 * a partir de una `CamaraMaletin` del usuario, reutilizando los metadatos del
 * sensor origen si existe.
 */
export function construirSensorPresetDesdeCamaraMaletin(
  camara: CamaraMaletin
): SensorAstrofotoPreset {
  const origen = camara.idSensorOrigen
    ? obtenerSensorAstrofotoPorId(camara.idSensorOrigen)
    : null;
  const resolucionX = Math.max(
    64,
    Math.round((camara.anchoSensorMm * 1000) / camara.tamanoPixelUm)
  );
  const resolucionY = Math.max(
    64,
    Math.round((camara.altoSensorMm * 1000) / camara.tamanoPixelUm)
  );
  const diagonalMm = Math.hypot(camara.anchoSensorMm, camara.altoSensorMm);
  const factorRecorte =
    diagonalMm > 0 ? Number((43.27 / diagonalMm).toFixed(2)) : 1;

  return {
    id: origen?.id ?? `maletin-${camara.id}`,
    nombre: camara.nombre,
    categoria: origen?.categoria ?? 'astro_cmos',
    anchoMm: camara.anchoSensorMm,
    altoMm: camara.altoSensorMm,
    resolucionX,
    resolucionY,
    tamanoPixelUm: camara.tamanoPixelUm,
    factorRecorte,
    esMonocromo: origen?.esMonocromo ?? false,
    bitsProfundidad: origen?.bitsProfundidad ?? 14,
    descripcionCorta:
      camara.notas ?? origen?.descripcionCorta ?? 'Cámara configurada en tu maletín óptico.',
  };
}

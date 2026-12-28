import {
  MAX_REGISTROS_CUADERNO,
  esRegistroObservacionValido,
  guardarRegistrosCuadernoEnStorage,
  leerRegistrosCuadernoGuardados,
  normalizarRegistroObservacion,
  sincronizarRegistrosCuadernoDesdeStorage,
} from '../hooks/useCuadernoObservacion';
import {
  MAX_FAVORITOS,
  guardarFavoritosEnStorage,
  leerFavoritosGuardados,
  normalizarUbicacionFavorita,
  sincronizarFavoritosDesdeStorage,
} from '../hooks/useFavoritosUbicacion';
import {
  guardarMaletinOpticoEnStorage,
  leerMaletinOpticoGuardado,
  sincronizarMaletinOpticoDesdeStorage,
} from '../hooks/useMaletinOptico';
import {
  guardarPerfilHorizonteEnStorage,
  leerPerfilHorizonteGuardado,
  sincronizarPerfilHorizonteDesdeStorage,
} from '../hooks/usePerfilHorizonte';
import type {
  ConfiguracionTelescopio,
  CopiaSeguridadObservatorio,
  PerfilHorizonteLocal,
  RegistroObservacion,
  ResultadoRestauracionBackup,
  UbicacionFavorita,
} from '../types/astronomy';
import { fusionarMaletinesOpticos } from './astronomia/maletinOptico';
import {
  esConfiguracionTelescopioValida,
  guardarConfiguracionTelescopio,
  leerConfiguracionTelescopioGuardada,
  normalizarConfiguracionTelescopio,
  sincronizarConfiguracionTelescopioDesdeStorage,
} from './astronomia/opticaTelescopio';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  normalizarPerfilHorizonte,
} from './astronomia/perfilHorizonte';
import { descargarArchivoTextoLocal } from './descargaArchivo';
import { normalizarZonaHoraria, obtenerClaveDiaCivil } from './lunarCalculations';

export type { CopiaSeguridadObservatorio, ResultadoRestauracionBackup };

export const VERSION_BACKUP_OBSERVATORIO = 1 as const;
export const APLICACION_BACKUP_OBSERVATORIO = 'SkyProject' as const;
export const MAX_BYTES_BACKUP_OBSERVATORIO = 2 * 1024 * 1024; // 2 MB

const PATRON_CLAVE_DIA_CIVIL = /^\d{4}-\d{2}-\d{2}$/;

function calcularTamanoBytesUtf8(texto: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(texto).length;
  }
  return texto.length * 2;
}

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function construirResultadoError(mensaje: string): ResultadoRestauracionBackup {
  return {
    ok: false,
    mensaje,
    favoritosImportados: 0,
    registrosImportados: 0,
    telescopioRestaurado: false,
  };
}

/**
 * Resuelve el nombre de archivo `skyproject-backup-YYYY-MM-DD.json` usando
 * la clave de día civil IANA del observatorio.
 */
export function obtenerNombreArchivoBackup(
  claveDiaCivil: string,
  timezone?: string,
  fechaReferencia: Date = new Date()
): string {
  const claveLimpia = claveDiaCivil.trim();
  const sufijoFecha = PATRON_CLAVE_DIA_CIVIL.test(claveLimpia)
    ? claveLimpia
    : obtenerClaveDiaCivil(
        Number.isNaN(fechaReferencia.getTime()) ? new Date() : fechaReferencia,
        normalizarZonaHoraria(timezone)
      );
  return `skyproject-backup-${sufijoFecha}.json`;
}

/**
 * Construye el objeto versionado de copia de seguridad leyendo directamente
 * desde las fuentes únicas de verdad (SSOT) en `localStorage`.
 */
export function construirCopiaSeguridadObservatorio(
  fechaReferencia: Date = new Date()
): CopiaSeguridadObservatorio {
  const fechaValida =
    fechaReferencia instanceof Date && !Number.isNaN(fechaReferencia.getTime())
      ? fechaReferencia
      : new Date();

  return {
    version: VERSION_BACKUP_OBSERVATORIO,
    aplicacion: APLICACION_BACKUP_OBSERVATORIO,
    exportadoEnIso: fechaValida.toISOString(),
    favoritos: leerFavoritosGuardados(),
    registrosCuaderno: leerRegistrosCuadernoGuardados(),
    configuracionTelescopio: leerConfiguracionTelescopioGuardada(),
    perfilHorizonte: leerPerfilHorizonteGuardado(),
    maletinOptico: leerMaletinOpticoGuardado(),
  };
}

/**
 * Serializa la copia de seguridad en JSON con indentación limpia y dispara
 * la descarga del archivo `skyproject-backup-YYYY-MM-DD.json`, liberando la
 * URL temporal de forma segura para navegador y WebView.
 */
export function exportarCopiaSeguridadJson(claveDiaCivil: string, timezone?: string): void {
  const copia = construirCopiaSeguridadObservatorio();
  const contenido = JSON.stringify(copia, null, 2);
  const nombreArchivo = obtenerNombreArchivoBackup(claveDiaCivil, timezone);
  descargarArchivoTextoLocal(contenido, nombreArchivo, 'application/json;charset=utf-8');
}

/**
 * Valida, normaliza y fusiona una copia de seguridad JSON en `localStorage`,
 * evitando duplicados por `id`, respetando los límites máximos vigentes y
 * sincronizando al instante los hooks en memoria.
 */
export function restaurarCopiaSeguridadJson(contenidoCrudo: string): ResultadoRestauracionBackup {
  if (typeof contenidoCrudo !== 'string' || contenidoCrudo.trim().length === 0) {
    return construirResultadoError('El archivo seleccionado está vacío.');
  }

  if (calcularTamanoBytesUtf8(contenidoCrudo) > MAX_BYTES_BACKUP_OBSERVATORIO) {
    return construirResultadoError('El archivo supera el tamaño máximo permitido (2 MB).');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contenidoCrudo);
  } catch {
    return construirResultadoError(
      'El archivo no contiene un JSON válido. No se han modificado tus datos.'
    );
  }

  if (!esObjetoPlano(parsed)) {
    return construirResultadoError(
      'Estructura de copia de seguridad no válida. No se han modificado tus datos.'
    );
  }

  if (
    parsed.aplicacion !== APLICACION_BACKUP_OBSERVATORIO ||
    parsed.version !== VERSION_BACKUP_OBSERVATORIO
  ) {
    return construirResultadoError(
      'Copia de seguridad incompatible: se requiere un archivo de SkyProject versión 1.'
    );
  }

  if (
    typeof parsed.exportadoEnIso !== 'string' ||
    Number.isNaN(Date.parse(parsed.exportadoEnIso))
  ) {
    return construirResultadoError(
      'La fecha de exportación de la copia de seguridad no es válida.'
    );
  }

  if (!Array.isArray(parsed.favoritos) || !Array.isArray(parsed.registrosCuaderno)) {
    return construirResultadoError(
      'La copia de seguridad no tiene el formato esperado de favoritos o cuaderno.'
    );
  }

  if (!esObjetoPlano(parsed.configuracionTelescopio)) {
    return construirResultadoError(
      'La copia de seguridad no contiene una sección válida de configuración óptica.'
    );
  }

  // Validación elemento a elemento reutilizando los normalizadores y type guards SSOT
  const favoritosValidos: UbicacionFavorita[] = [];
  const idsFavoritosArchivo = new Set<string>();
  let favoritosDescartados = 0;

  for (const item of parsed.favoritos) {
    const normalizado = normalizarUbicacionFavorita(item);
    if (!normalizado) {
      favoritosDescartados += 1;
      continue;
    }
    if (!idsFavoritosArchivo.has(normalizado.id)) {
      idsFavoritosArchivo.add(normalizado.id);
      favoritosValidos.push(normalizado);
    }
  }

  const registrosValidos: RegistroObservacion[] = [];
  const idsRegistrosArchivo = new Set<string>();
  let registrosDescartados = 0;

  for (const item of parsed.registrosCuaderno) {
    if (!esRegistroObservacionValido(item)) {
      registrosDescartados += 1;
      continue;
    }
    const normalizado = normalizarRegistroObservacion(item);
    if (!idsRegistrosArchivo.has(normalizado.id)) {
      idsRegistrosArchivo.add(normalizado.id);
      registrosValidos.push(normalizado);
    }
  }

  const telescopioValido = esConfiguracionTelescopioValida(parsed.configuracionTelescopio);
  const configuracionOpticaSegura: ConfiguracionTelescopio | null = telescopioValido
    ? normalizarConfiguracionTelescopio(parsed.configuracionTelescopio)
    : null;

  const totalDescartados = favoritosDescartados + registrosDescartados;
  const hayEntradasValidasEnColecciones =
    favoritosValidos.length > 0 || registrosValidos.length > 0;

  // Si hubo entradas corruptas o fuera de rango y no sobrevivió ningún registro válido en colecciones,
  // o si tampoco hay configuración óptica válida, rechazamos sin sobrescribir localStorage.
  if (
    (totalDescartados > 0 && !hayEntradasValidasEnColecciones) ||
    (!telescopioValido && !hayEntradasValidasEnColecciones)
  ) {
    return construirResultadoError(
      'La copia de seguridad contiene datos fuera de rango o corruptos. No se han modificado tus datos.'
    );
  }

  // Fusión de favoritos sin duplicar `id` y respetando MAX_FAVORITOS (8)
  const favoritosActuales = leerFavoritosGuardados();
  const idsFavoritosActuales = new Set(favoritosActuales.map((fav) => fav.id));
  const favoritosFusionados: UbicacionFavorita[] = [...favoritosActuales];
  let favoritosImportados = 0;

  for (const fav of favoritosValidos) {
    if (idsFavoritosActuales.has(fav.id)) continue;
    if (favoritosFusionados.length >= MAX_FAVORITOS) break;
    idsFavoritosActuales.add(fav.id);
    favoritosFusionados.push(fav);
    favoritosImportados += 1;
  }

  // Fusión de registros del cuaderno sin duplicar `id` y respetando MAX_REGISTROS_CUADERNO (250)
  const registrosActuales = leerRegistrosCuadernoGuardados();
  const idsRegistrosActuales = new Set(registrosActuales.map((reg) => reg.id));
  const registrosNuevos: RegistroObservacion[] = [];

  for (const reg of registrosValidos) {
    if (idsRegistrosActuales.has(reg.id)) continue;
    if (registrosActuales.length + registrosNuevos.length >= MAX_REGISTROS_CUADERNO) break;
    idsRegistrosActuales.add(reg.id);
    registrosNuevos.push(reg);
  }

  const registrosImportados = registrosNuevos.length;
  const registrosFusionados = [...registrosNuevos, ...registrosActuales]
    .sort((a, b) => Date.parse(b.fechaIso) - Date.parse(a.fechaIso))
    .slice(0, MAX_REGISTROS_CUADERNO);

  // Persistencia y sincronización inmediata en memoria
  if (favoritosImportados > 0) {
    guardarFavoritosEnStorage(favoritosFusionados);
    sincronizarFavoritosDesdeStorage();
  }

  if (registrosImportados > 0) {
    guardarRegistrosCuadernoEnStorage(registrosFusionados);
    sincronizarRegistrosCuadernoDesdeStorage();
  }

  let telescopioRestaurado = false;
  if (configuracionOpticaSegura !== null) {
    guardarConfiguracionTelescopio(configuracionOpticaSegura);
    sincronizarConfiguracionTelescopioDesdeStorage();
    telescopioRestaurado = true;
  }

  // Perfil de horizonte local: retrocompatible con respaldos v1 sin el campo (restaura despejado)
  const perfilHorizonteRestaurado: PerfilHorizonteLocal =
    parsed.perfilHorizonte !== undefined
      ? normalizarPerfilHorizonte(parsed.perfilHorizonte)
      : normalizarPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
  guardarPerfilHorizonteEnStorage(perfilHorizonteRestaurado);
  sincronizarPerfilHorizonteDesdeStorage();

  // Maletín óptico propio: opcional y retrocompatible; fusiona por id sin borrar el actual si falta en el backup
  if (parsed.maletinOptico !== undefined) {
    const maletinActual = leerMaletinOpticoGuardado();
    const maletinFusionado = fusionarMaletinesOpticos(maletinActual, parsed.maletinOptico);
    guardarMaletinOpticoEnStorage(maletinFusionado);
    sincronizarMaletinOpticoDesdeStorage();
  }

  const partesResumen: string[] = [
    `${favoritosImportados} ${favoritosImportados === 1 ? 'favorito' : 'favoritos'}`,
    `${registrosImportados} ${registrosImportados === 1 ? 'registro' : 'registros'} del cuaderno`,
  ];
  if (telescopioRestaurado) {
    partesResumen.push('configuración óptica restaurada');
  }

  const avisoDescartados =
    totalDescartados > 0
      ? ` Se descartaron ${totalDescartados} ${
          totalDescartados === 1 ? 'entrada corrupta' : 'entradas corruptas'
        }.`
      : '';

  return {
    ok: true,
    mensaje: `Copia restaurada: ${partesResumen.join(', ')}.${avisoDescartados}`,
    favoritosImportados,
    registrosImportados,
    telescopioRestaurado,
  };
}

import * as Astronomy from 'astronomy-engine';
import { IDENTIDAD_MARCA } from '../../data/marca';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { obtenerObjetoNgcIcPorId } from '../../data/ngcIcCurado';
import {
  DIAMETROS_SISTEMA_SOLAR_ARCMIN,
  extraerEjeMayorArcmin,
} from '../../data/presetsTelescopio';
import type {
  BarlowMaletin,
  ClaveDiaCivil,
  DatosLunares,
  DocumentoHojaCampo,
  EscalaBortle,
  EstadoVisibilidadHojaCampo,
  FilaObjetivoHojaCampo,
  MaletinOpticoUsuario,
  ObjetivoPlanificado,
  OcularMaletin,
  OpcionesHojaCampo,
  PerfilHorizonteLocal,
  PuntoCurvaAltitud,
  PuntoMiniCurvaHojaCampo,
  RecomendacionOcularHojaCampo,
  ResumenEntornoHojaCampo,
  ResumenVentanaPlanObjetivo,
  TelescopioMaletin,
  Ubicacion,
} from '../../types/astronomy';
import {
  descargarArchivoTextoLocal,
  sanitizarSegmentoNombreArchivo,
} from '../descargaArchivo';
import {
  ETIQUETA_CATEGORIA_OBJETIVO,
  escaparCeldaMarkdown,
  formatearEtiquetaRiesgoLunar,
  ordenarObjetivosPorVentanaOptima,
} from '../exportarSesion';
import {
  formatearHoraEnZona,
  normalizarZonaHoraria,
  obtenerFechaReferenciaDiaCivil,
} from '../lunarCalculations';
import { calcularCalidadCielo, normalizarEscalaBortle } from './calidadCielo';
import {
  calcularCurvaAltitudNocturna,
  construirResumenVentanaPlan,
  formatearHoraCurvaIANA,
} from './curvaAltitud';
import {
  MALETIN_OPTICO_VACIO,
  construirResumenTrenOpticoActivo,
  evaluarOcularDesdeMaletin,
} from './maletinOptico';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  evaluarOcultacionHorizonte,
  generarFirmaPerfilHorizonte,
  resumirPerfilHorizonte,
} from './perfilHorizonte';
import {
  calcularRutaStarHopping,
  formatearCadenaStarHopping,
} from './starHopping';

/** Opciones predeterminadas de la hoja de campo nocturna imprimible. */
export const OPCIONES_HOJA_CAMPO_POR_DEFECTO: OpcionesHojaCampo = {
  incluirMiniCurvas: true,
  incluirStarHopping: true,
  incluirResumenEquipo: true,
  filasManuscritasExtra: 4,
  modoImpresion: 'tinta_ahorro',
};

/** Límite estricto de entradas en la caché LRU del generador de hoja de campo. */
export const MAX_ENTRADAS_CACHE_HOJA_CAMPO = 8;

const MAX_PUNTOS_MINI_CURVA = 28;
const UMBRAL_BAJA_ALTITUD_GRADOS = 20;
const FACTOR_ENCUADRE_MIN = 1.25;
const FACTOR_ENCUADRE_MAX = 4.0;
const FACTOR_ENCUADRE_IDEAL = 2.2;
const PUPILA_SALIDA_MINIMA_COMODA_MM = 0.5;

const MAPA_MESSIER_POR_ID = new Map(
  CATALOGO_MESSIER.map((objeto) => [objeto.id.toUpperCase(), objeto])
);

const MAPA_PLANETAS_DIAMETRO: Readonly<Record<string, number>> = {
  sun: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Sun,
  sol: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Sun,
  moon: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Moon,
  luna: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Moon,
  mercury: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Mercury,
  mercurio: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Mercury,
  venus: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Venus,
  mars: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Mars,
  marte: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Mars,
  jupiter: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Jupiter,
  júpiter: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Jupiter,
  saturn: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Saturn,
  saturno: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Saturn,
  uranus: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Uranus,
  urano: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Uranus,
  neptune: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Neptune,
  neptuno: DIAMETROS_SISTEMA_SOLAR_ARCMIN.Neptune,
};

export const ETIQUETA_VISIBILIDAD_HOJA_CAMPO: Readonly<
  Record<EstadoVisibilidadHojaCampo, string>
> = {
  optima: 'Óptima',
  parcial_horizonte: 'Parcial (horizonte)',
  baja_altitud: 'Baja altitud',
  oculta_horizonte: 'Oculta por horizonte',
};

const cacheDocumentosHojaCampo = new Map<string, DocumentoHojaCampo>();

export interface ParametrosConstruirHojaCampo {
  readonly objetivos: ReadonlyArray<ObjetivoPlanificado>;
  readonly ubicacion: Ubicacion;
  readonly claveDiaCivil: ClaveDiaCivil;
  readonly bortle?: EscalaBortle;
  readonly datosLunares?: DatosLunares | null;
  readonly perfilHorizonte?: PerfilHorizonteLocal | null;
  readonly maletinOptico?: MaletinOpticoUsuario | null;
  readonly opciones?: Partial<OpcionesHojaCampo>;
}

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function formatearNumeroEs(valor: number, decimales = 1): string {
  const redondeado = Number(valor.toFixed(decimales));
  return String(redondeado).replace('.', ',');
}

function normalizarOpcionesHojaCampo(
  parcial?: Partial<OpcionesHojaCampo>
): OpcionesHojaCampo {
  const filasCrudas = parcial?.filasManuscritasExtra;
  const filasManuscritasExtra: 0 | 4 | 8 =
    filasCrudas === 0 || filasCrudas === 4 || filasCrudas === 8
      ? filasCrudas
      : OPCIONES_HOJA_CAMPO_POR_DEFECTO.filasManuscritasExtra;

  const modoImpresion =
    parcial?.modoImpresion === 'fiel_tema' || parcial?.modoImpresion === 'tinta_ahorro'
      ? parcial.modoImpresion
      : OPCIONES_HOJA_CAMPO_POR_DEFECTO.modoImpresion;

  return {
    incluirMiniCurvas:
      typeof parcial?.incluirMiniCurvas === 'boolean'
        ? parcial.incluirMiniCurvas
        : OPCIONES_HOJA_CAMPO_POR_DEFECTO.incluirMiniCurvas,
    incluirStarHopping:
      typeof parcial?.incluirStarHopping === 'boolean'
        ? parcial.incluirStarHopping
        : OPCIONES_HOJA_CAMPO_POR_DEFECTO.incluirStarHopping,
    incluirResumenEquipo:
      typeof parcial?.incluirResumenEquipo === 'boolean'
        ? parcial.incluirResumenEquipo
        : OPCIONES_HOJA_CAMPO_POR_DEFECTO.incluirResumenEquipo,
    filasManuscritasExtra,
    modoImpresion,
  };
}

function construirFirmaMaletinOptico(maletin: MaletinOpticoUsuario): string {
  const telescopio =
    maletin.telescopios.find((t) => t.id === maletin.telescopioActivoId) ?? null;
  if (!telescopio) return 'sin-telescopio';

  const barlow =
    maletin.barlowActivoId !== null
      ? (maletin.barlows.find((b) => b.id === maletin.barlowActivoId) ?? null)
      : null;

  const firmaOculares = maletin.oculares
    .map(
      (o) =>
        `${o.id}:${o.focalMm.toFixed(1)}:${o.campoAparenteGrados.toFixed(1)}:${o.nombre}`
    )
    .join(',');

  return [
    telescopio.id,
    telescopio.nombre,
    telescopio.aperturaMm.toFixed(1),
    telescopio.focalMm.toFixed(1),
    barlow ? `${barlow.id}:${barlow.factor.toFixed(2)}` : 'sin-barlow',
    maletin.ocularAId ?? 'sin-a',
    maletin.ocularBId ?? 'sin-b',
    firmaOculares,
  ].join('|');
}

function resolverEjeMayorObjetivoArcmin(objetivo: ObjetivoPlanificado): number | null {
  const idLimpio = objetivo.id.trim();
  const idMayus = idLimpio.toUpperCase();
  const idMinus = idLimpio.toLowerCase().replace(/^planeta-/, '');

  const diametroPlaneta = MAPA_PLANETAS_DIAMETRO[idMinus];
  if (typeof diametroPlaneta === 'number' && Number.isFinite(diametroPlaneta) && diametroPlaneta > 0) {
    return diametroPlaneta;
  }

  const messier = MAPA_MESSIER_POR_ID.get(idMayus);
  if (messier) {
    const eje = extraerEjeMayorArcmin(messier.tamanoArcmin, 0);
    return eje > 0 ? eje : null;
  }

  const ngcIc = obtenerObjetoNgcIcPorId(idLimpio) ?? obtenerObjetoNgcIcPorId(objetivo.codigo);
  if (ngcIc) {
    const eje = extraerEjeMayorArcmin(ngcIc.tamanoArcmin, 0);
    return eje > 0 ? eje : null;
  }

  return null;
}

function construirRecomendacionDesdeEvaluacion(
  telescopio: TelescopioMaletin,
  ocular: OcularMaletin,
  barlow: BarlowMaletin | null,
  ejeMayorArcmin: number | null,
  motivo: string
): RecomendacionOcularHojaCampo {
  const evaluacion = evaluarOcularDesdeMaletin(
    telescopio,
    ocular,
    barlow,
    ejeMayorArcmin ?? undefined
  );
  const aumentos = Number(evaluacion.metricas.aumentos.toFixed(1));
  const pupilaSalidaMm = Number(evaluacion.metricas.pupilaSalidaMm.toFixed(2));
  const campoRealGrados = Number(evaluacion.metricas.campoRealGrados.toFixed(2));
  const factorBarlow = barlow ? barlow.factor : null;

  const textoFocal = `${formatearNumeroEs(ocular.focalMm, 1)} mm`;
  const textoBarlow = factorBarlow !== null ? ` + ${formatearNumeroEs(factorBarlow, 2)}×` : '';
  const etiquetaCorta = `${textoFocal}${textoBarlow} · ${Math.round(aumentos)}× · ${formatearNumeroEs(
    campoRealGrados,
    2
  )}°`;

  return {
    idOcular: ocular.id,
    nombreOcular: ocular.nombre,
    focalOcularMm: ocular.focalMm,
    factorBarlow,
    aumentos,
    pupilaSalidaMm,
    campoRealGrados,
    etiquetaCorta,
    motivo,
  };
}

/**
 * Selecciona el ocular recomendado del maletín activo para un objetivo dado,
 * delegando estrictamente los cálculos ópticos en `maletinOptico.ts` / `opticaTelescopio.ts`.
 */
export function seleccionarOcularRecomendadoHojaCampo(
  maletinOptico: MaletinOpticoUsuario | null | undefined,
  ejeMayorArcmin: number | null
): RecomendacionOcularHojaCampo | null {
  if (!maletinOptico || maletinOptico.oculares.length === 0) {
    return null;
  }

  const telescopio =
    maletinOptico.telescopios.find((t) => t.id === maletinOptico.telescopioActivoId) ?? null;
  if (!telescopio) {
    return null;
  }

  // Solo aplica Barlow si existe explícitamente y coincide con `barlowActivoId`
  const barlow =
    maletinOptico.barlowActivoId !== null
      ? (maletinOptico.barlows.find((b) => b.id === maletinOptico.barlowActivoId) ?? null)
      : null;

  const tieneTamanoConocido =
    typeof ejeMayorArcmin === 'number' && Number.isFinite(ejeMayorArcmin) && ejeMayorArcmin > 0;

  if (!tieneTamanoConocido) {
    const ocularBase =
      maletinOptico.oculares.find((o) => o.id === maletinOptico.ocularAId) ??
      maletinOptico.oculares[0];
    if (!ocularBase) return null;
    return construirRecomendacionDesdeEvaluacion(
      telescopio,
      ocularBase,
      barlow,
      null,
      'Ocular principal del maletín'
    );
  }

  const tamanoGrados = ejeMayorArcmin / 60;
  const campoMinIdeal = tamanoGrados * FACTOR_ENCUADRE_MIN;
  const campoMaxIdeal = tamanoGrados * FACTOR_ENCUADRE_MAX;
  const campoObjetivo = tamanoGrados * FACTOR_ENCUADRE_IDEAL;

  interface CandidatoOcular {
    readonly ocular: OcularMaletin;
    readonly indice: number;
    readonly esOcularA: boolean;
    readonly campoRealGrados: number;
    readonly pupilaSalidaMm: number;
    readonly pupilaComoda: boolean;
    readonly enRangoIdeal: boolean;
    readonly cubreObjeto: boolean;
  }

  const candidatos: CandidatoOcular[] = maletinOptico.oculares.map((ocular, indice) => {
    const evaluacion = evaluarOcularDesdeMaletin(telescopio, ocular, barlow, ejeMayorArcmin);
    const campoRealGrados = evaluacion.metricas.campoRealGrados;
    const pupilaSalidaMm = evaluacion.metricas.pupilaSalidaMm;
    return {
      ocular,
      indice,
      esOcularA: ocular.id === maletinOptico.ocularAId,
      campoRealGrados,
      pupilaSalidaMm,
      pupilaComoda: pupilaSalidaMm >= PUPILA_SALIDA_MINIMA_COMODA_MM,
      enRangoIdeal: campoRealGrados >= campoMinIdeal && campoRealGrados <= campoMaxIdeal,
      cubreObjeto: campoRealGrados >= tamanoGrados,
    };
  });

  const enRango = candidatos.filter((c) => c.enRangoIdeal);
  if (enRango.length > 0) {
    const conPupilaComoda = enRango.filter((c) => c.pupilaComoda);
    const grupo = conPupilaComoda.length > 0 ? conPupilaComoda : enRango;
    grupo.sort((a, b) => {
      const distA = Math.abs(a.campoRealGrados - campoObjetivo);
      const distB = Math.abs(b.campoRealGrados - campoObjetivo);
      if (Math.abs(distA - distB) > 1e-4) return distA - distB;
      if (a.esOcularA !== b.esOcularA) return a.esOcularA ? -1 : 1;
      if (Math.abs(a.pupilaSalidaMm - b.pupilaSalidaMm) > 1e-4) {
        return b.pupilaSalidaMm - a.pupilaSalidaMm;
      }
      return a.indice - b.indice;
    });
    return construirRecomendacionDesdeEvaluacion(
      telescopio,
      grupo[0].ocular,
      barlow,
      ejeMayorArcmin,
      'Encuadre óptimo para el tamaño angular'
    );
  }

  const cubrenObjeto = candidatos.filter((c) => c.cubreObjeto);
  if (cubrenObjeto.length > 0) {
    const conPupilaComoda = cubrenObjeto.filter((c) => c.pupilaComoda);
    const grupo = conPupilaComoda.length > 0 ? conPupilaComoda : cubrenObjeto;
    grupo.sort((a, b) => {
      if (Math.abs(a.campoRealGrados - b.campoRealGrados) > 1e-4) {
        return a.campoRealGrados - b.campoRealGrados;
      }
      if (a.esOcularA !== b.esOcularA) return a.esOcularA ? -1 : 1;
      return a.indice - b.indice;
    });
    return construirRecomendacionDesdeEvaluacion(
      telescopio,
      grupo[0].ocular,
      barlow,
      ejeMayorArcmin,
      'Mejor encuadre disponible sin recortar'
    );
  }

  // Todos los oculares recortan el objeto: prioriza el de mayor campo real
  const conPupilaComoda = candidatos.filter((c) => c.pupilaComoda);
  const grupo = conPupilaComoda.length > 0 ? conPupilaComoda : candidatos;
  grupo.sort((a, b) => {
    if (Math.abs(a.campoRealGrados - b.campoRealGrados) > 1e-4) {
      return b.campoRealGrados - a.campoRealGrados;
    }
    if (a.esOcularA !== b.esOcularA) return a.esOcularA ? -1 : 1;
    return a.indice - b.indice;
  });
  return construirRecomendacionDesdeEvaluacion(
    telescopio,
    grupo[0].ocular,
    barlow,
    ejeMayorArcmin,
    'Máximo campo disponible en el maletín'
  );
}

function muestrearMiniCurva(
  puntos: ReadonlyArray<PuntoCurvaAltitud>
): ReadonlyArray<PuntoMiniCurvaHojaCampo> {
  if (puntos.length === 0) return [];
  if (puntos.length === 1) {
    return [
      {
        progreso: 0,
        altitudAstroGrados: Number(acotar(puntos[0].altitudAstroDeg, -90, 90).toFixed(1)),
        altitudHorizonteGrados: Number(
          acotar(puntos[0].altitudHorizonteGrados ?? 0, 0, 75).toFixed(1)
        ),
      },
    ];
  }

  const totalObjetivo = Math.min(puntos.length, MAX_PUNTOS_MINI_CURVA);
  const resultado: PuntoMiniCurvaHojaCampo[] = [];
  const ultimoIndice = puntos.length - 1;

  for (let i = 0; i < totalObjetivo; i += 1) {
    const progreso = totalObjetivo > 1 ? i / (totalObjetivo - 1) : 0;
    const indice = Math.round(progreso * ultimoIndice);
    const punto = puntos[indice];
    resultado.push({
      progreso: Number(progreso.toFixed(3)),
      altitudAstroGrados: Number(acotar(punto.altitudAstroDeg, -90, 90).toFixed(1)),
      altitudHorizonteGrados: Number(
        acotar(punto.altitudHorizonteGrados ?? 0, 0, 75).toFixed(1)
      ),
    });
  }

  return resultado;
}

function evaluarEstadoVisibilidadObjetivo(
  puntos: ReadonlyArray<PuntoCurvaAltitud>,
  altitudMaximaGrados: number,
  perfilHorizonte: PerfilHorizonteLocal
): EstadoVisibilidadHojaCampo {
  if (puntos.length === 0) {
    if (altitudMaximaGrados <= 0) return 'oculta_horizonte';
    return altitudMaximaGrados < UMBRAL_BAJA_ALTITUD_GRADOS ? 'baja_altitud' : 'optima';
  }

  const puntosAstronomicos = puntos.filter((p) => p.esNocheAstronomica);
  const puntosNauticos =
    puntosAstronomicos.length > 0
      ? puntosAstronomicos
      : puntos.filter((p) => p.altitudSolDeg <= -12);
  const muestraNocturna =
    puntosNauticos.length > 0
      ? puntosNauticos
      : puntos.filter((p) => p.altitudSolDeg <= -6);
  const evaluables = muestraNocturna.length > 0 ? muestraNocturna : puntos;

  let hayVisibleSobreHorizonte = false;
  let hayBloqueadoPorObstaculoLocal = false;
  let maxAltitudVisible = -90;

  for (const punto of evaluables) {
    const evaluacion = evaluarOcultacionHorizonte(
      punto.acimutAstroDeg ?? 0,
      punto.altitudAstroDeg,
      perfilHorizonte
    );
    if (punto.altitudAstroDeg > 0 && evaluacion.oculto) {
      hayBloqueadoPorObstaculoLocal = true;
    }
    if (punto.altitudAstroDeg > 0 && !evaluacion.oculto) {
      hayVisibleSobreHorizonte = true;
      if (punto.altitudAstroDeg > maxAltitudVisible) {
        maxAltitudVisible = punto.altitudAstroDeg;
      }
    }
  }

  if (!hayVisibleSobreHorizonte) {
    return 'oculta_horizonte';
  }
  if (hayBloqueadoPorObstaculoLocal) {
    return 'parcial_horizonte';
  }
  if (maxAltitudVisible < UMBRAL_BAJA_ALTITUD_GRADOS) {
    return 'baja_altitud';
  }
  return 'optima';
}

function construirDatosLunaresDeterministas(
  ubicacion: Ubicacion,
  claveDiaCivil: ClaveDiaCivil,
  zonaHorariaIana: string
): DatosLunares {
  const fechaRef = obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHorariaIana, 23);
  try {
    const observador = new Astronomy.Observer(
      ubicacion.latitud,
      ubicacion.longitud,
      ubicacion.altitud
    );
    const eqLuna = Astronomy.Equator(Astronomy.Body.Moon, fechaRef, observador, true, true);
    const horLuna = Astronomy.Horizon(fechaRef, observador, eqLuna.ra, eqLuna.dec, 'normal');
    const ilum = Astronomy.Illumination(Astronomy.Body.Moon, fechaRef);
    return {
      faseNombre: 'Luna',
      iluminacion: acotar(ilum.phase_fraction, 0, 1),
      altitudGrados: acotar(horLuna.altitude, -90, 90),
    };
  } catch {
    return {
      faseNombre: 'Luna',
      iluminacion: 0,
      altitudGrados: -90,
    };
  }
}

function construirTextoResumenHorizonte(
  esDespejado: boolean,
  altitudMinimaGrados: number,
  altitudMaximaGrados: number,
  porcentajeCieloObstruido: number
): string {
  if (esDespejado) {
    return 'Horizonte despejado (0°)';
  }
  return `Obstáculos ${Math.round(altitudMinimaGrados)}°–${Math.round(
    altitudMaximaGrados
  )}° · ${formatearNumeroEs(porcentajeCieloObstruido, 1)}% obstruido`;
}

function guardarEnCacheHojaCampo(clave: string, documento: DocumentoHojaCampo): void {
  if (cacheDocumentosHojaCampo.has(clave)) {
    cacheDocumentosHojaCampo.delete(clave);
  } else if (cacheDocumentosHojaCampo.size >= MAX_ENTRADAS_CACHE_HOJA_CAMPO) {
    const masAntigua = cacheDocumentosHojaCampo.keys().next().value;
    if (typeof masAntigua === 'string') {
      cacheDocumentosHojaCampo.delete(masAntigua);
    }
  }
  cacheDocumentosHojaCampo.set(clave, documento);
}

/** Limpia por completo la caché LRU del generador de hoja de campo. */
export function limpiarCacheHojaCampo(): void {
  cacheDocumentosHojaCampo.clear();
}

/**
 * Construye el documento estructurado y determinista de la Hoja de Campo Nocturna
 * reutilizando exclusivamente los módulos SSOT de curvas, horizonte local, calidad del cielo,
 * maletín óptico y *star-hopping*, con caché LRU acotada de 8 entradas.
 */
export function construirDocumentoHojaCampo(
  parametros: ParametrosConstruirHojaCampo
): DocumentoHojaCampo {
  const opciones = normalizarOpcionesHojaCampo(parametros.opciones);
  const zonaHorariaIana = normalizarZonaHoraria(
    parametros.ubicacion.timezone,
    parametros.ubicacion.latitud,
    parametros.ubicacion.longitud
  );
  const claveDiaCivil = parametros.claveDiaCivil.trim();
  const escalaBortle = normalizarEscalaBortle(
    parametros.bortle ?? parametros.ubicacion.bortle
  );
  const perfilHorizonteEfectivo =
    parametros.perfilHorizonte ?? PERFIL_HORIZONTE_DESPEJADO;
  const maletinEfectivo = parametros.maletinOptico ?? MALETIN_OPTICO_VACIO;

  const firmaHorizonte = generarFirmaPerfilHorizonte(perfilHorizonteEfectivo);
  const firmaMaletin = construirFirmaMaletinOptico(maletinEfectivo);

  const datosLunaresEfectivos =
    parametros.datosLunares ??
    construirDatosLunaresDeterministas(parametros.ubicacion, claveDiaCivil, zonaHorariaIana);

  const iluminacionLunarPorcentaje = Math.round(
    acotar(datosLunaresEfectivos.iluminacion, 0, 1) * 100
  );

  const firmaObjetivos = parametros.objetivos
    .map((o) => `${o.id}:${o.observado ? 1 : 0}:${o.notas ?? ''}`)
    .join(';');

  const claveCache = [
    claveDiaCivil,
    parametros.ubicacion.nombre.trim(),
    parametros.ubicacion.latitud.toFixed(3),
    parametros.ubicacion.longitud.toFixed(3),
    zonaHorariaIana,
    escalaBortle,
    iluminacionLunarPorcentaje,
    Math.round(datosLunaresEfectivos.altitudGrados),
    firmaHorizonte,
    firmaMaletin,
    firmaObjetivos,
    opciones.incluirMiniCurvas ? 'mc1' : 'mc0',
    opciones.incluirStarHopping ? 'sh1' : 'sh0',
    opciones.incluirResumenEquipo ? 'eq1' : 'eq0',
    opciones.filasManuscritasExtra,
  ].join('||');

  const existente = cacheDocumentosHojaCampo.get(claveCache);
  if (existente) {
    cacheDocumentosHojaCampo.delete(claveCache);
    cacheDocumentosHojaCampo.set(claveCache, existente);
    return existente;
  }

  const resumenHorizonte = resumirPerfilHorizonte(perfilHorizonteEfectivo);
  const resumenTren = construirResumenTrenOpticoActivo(maletinEfectivo);
  const resumenEquipoActivo = resumenTren.telescopio
    ? (resumenTren.etiquetaVisualCuaderno ?? resumenTren.telescopio.nombre)
    : null;

  const calidadCielo = calcularCalidadCielo(0, escalaBortle, datosLunaresEfectivos);

  const curvasPorId = new Map<
    string,
    ReturnType<typeof calcularCurvaAltitudNocturna>
  >();
  const resumenesPorId = new Map<string, ResumenVentanaPlanObjetivo>();

  for (const obj of parametros.objetivos) {
    const tituloPrincipal =
      obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
        ? obj.nombre
        : `${obj.codigo} · ${obj.nombre}`;
    const curva = calcularCurvaAltitudNocturna({
      astroId: obj.id,
      nombreAstro: tituloPrincipal,
      categoria: obj.categoria,
      raHoras: obj.raHoras,
      decGrados: obj.decGrados,
      ubicacion: parametros.ubicacion,
      claveDiaCivil,
      perfilHorizonte: perfilHorizonteEfectivo,
    });
    curvasPorId.set(obj.id, curva);
    resumenesPorId.set(
      obj.id,
      construirResumenVentanaPlan({
        id: obj.id,
        nombre: tituloPrincipal,
        tipoEtiqueta: ETIQUETA_CATEGORIA_OBJETIVO[obj.categoria],
        curva,
        timezone: zonaHorariaIana,
        horaCulminacionRespaldo: obj.horaCulminacion
          ? formatearHoraEnZona(obj.horaCulminacion, zonaHorariaIana)
          : '—',
        altitudMaximaRespaldoDeg: obj.altitudMaximaGrados,
      })
    );
  }

  const objetivosOrdenados = ordenarObjetivosPorVentanaOptima(
    parametros.objetivos,
    resumenesPorId
  );

  // Obtiene crepúsculos astronómicos desde la primera curva calculada o curva de referencia lunar
  const curvaReferenciaCrepusculo =
    objetivosOrdenados.length > 0
      ? curvasPorId.get(objetivosOrdenados[0].id) ?? null
      : calcularCurvaAltitudNocturna({
          astroId: 'Moon',
          nombreAstro: 'Luna',
          categoria: 'luna',
          ubicacion: parametros.ubicacion,
          claveDiaCivil,
          perfilHorizonte: perfilHorizonteEfectivo,
        });

  const inicioCrepusculoMs =
    curvaReferenciaCrepusculo?.crepusculos.astronomicoInicioMs ?? null;
  const finCrepusculoMs =
    curvaReferenciaCrepusculo?.crepusculos.astronomicoFinMs ?? null;

  let totalObjetivosOcultosHorizonte = 0;

  const filasObjetivos: FilaObjetivoHojaCampo[] = objetivosOrdenados.map(
    (obj, indice) => {
      const curva = curvasPorId.get(obj.id);
      const resumen = resumenesPorId.get(obj.id);
      const puntos = curva?.puntos ?? [];

      let puntoMax: PuntoCurvaAltitud | null = null;
      for (const punto of puntos) {
        if (!puntoMax || punto.altitudAstroDeg > puntoMax.altitudAstroDeg) {
          puntoMax = punto;
        }
      }

      const altitudMaximaGrados = Number(
        (
          puntoMax?.altitudAstroDeg ??
          resumen?.altitudMaximaGrados ??
          obj.altitudMaximaGrados
        ).toFixed(1)
      );

      const evaluacionCulminacion = evaluarOcultacionHorizonte(
        puntoMax?.acimutAstroDeg ?? 0,
        altitudMaximaGrados,
        perfilHorizonteEfectivo
      );

      const estadoVisibilidad = evaluarEstadoVisibilidadObjetivo(
        puntos,
        altitudMaximaGrados,
        perfilHorizonteEfectivo
      );

      if (estadoVisibilidad === 'oculta_horizonte') {
        totalObjetivosOcultosHorizonte += 1;
      }

      const ejeMayorArcmin = resolverEjeMayorObjetivoArcmin(obj);
      const recomendacionOcular = seleccionarOcularRecomendadoHojaCampo(
        maletinEfectivo,
        ejeMayorArcmin
      );

      let resumenStarHopping: string | null = null;
      if (opciones.incluirStarHopping) {
        const ruta = calcularRutaStarHopping(obj.id);
        if (ruta) {
          resumenStarHopping = formatearCadenaStarHopping(ruta);
        }
      }

      const tituloPrincipal =
        obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
          ? obj.nombre
          : `${obj.codigo} · ${obj.nombre}`;

      const horaCulminacion =
        resumen && resumen.horaCulminacion !== '—' ? resumen.horaCulminacion : null;

      const notasLimpias =
        typeof obj.notas === 'string' && obj.notas.trim().length > 0
          ? obj.notas.trim()
          : null;

      const constelacionLimpia =
        typeof obj.constelacion === 'string' && obj.constelacion.trim().length > 0
          ? obj.constelacion.trim()
          : null;

      return {
        orden: indice + 1,
        id: obj.id,
        nombre: tituloPrincipal,
        categoriaEtiqueta: ETIQUETA_CATEGORIA_OBJETIVO[obj.categoria],
        constelacion: constelacionLimpia,
        magnitud: Number.isFinite(obj.magnitud) ? Number(obj.magnitud.toFixed(1)) : null,
        ejeMayorArcmin:
          ejeMayorArcmin !== null ? Number(ejeMayorArcmin.toFixed(2)) : null,
        ventanaInicioHora: resumen?.horaInicioOptima ?? null,
        ventanaFinHora: resumen?.horaFinOptima ?? null,
        ventanaInicioMs: resumen?.ventanaInicioMs ?? null,
        ventanaFinMs: resumen?.ventanaFinMs ?? null,
        horaCulminacion,
        altitudMaximaGrados,
        altitudHorizonteEnCulminacionGrados: Number(
          evaluacionCulminacion.altitudHorizonteGrados.toFixed(1)
        ),
        estadoVisibilidad,
        riesgoLunarEtiqueta: formatearEtiquetaRiesgoLunar(
          resumen?.riesgoLunar ?? 'bajo'
        ),
        recomendacionOcular,
        resumenStarHopping,
        miniCurva: opciones.incluirMiniCurvas ? muestrearMiniCurva(puntos) : [],
        notas: notasLimpias,
      };
    }
  );

  const filasManuscritasEfectivas: 0 | 4 | 8 =
    filasObjetivos.length === 0 && opciones.filasManuscritasExtra === 0
      ? 8
      : opciones.filasManuscritasExtra;

  const entorno: ResumenEntornoHojaCampo = {
    nombreObservatorio:
      parametros.ubicacion.nombre.trim() || 'Observatorio sin nombre',
    latitud: Number(parametros.ubicacion.latitud.toFixed(4)),
    longitud: Number(parametros.ubicacion.longitud.toFixed(4)),
    zonaHorariaIana,
    claveDiaCivil,
    escalaBortle,
    nelmEstimada: calidadCielo.magnitudLimiteVisible,
    iluminacionLunarPorcentaje,
    crepusculoAstronomicoInicio:
      inicioCrepusculoMs !== null
        ? formatearHoraCurvaIANA(inicioCrepusculoMs, zonaHorariaIana)
        : null,
    crepusculoAstronomicoFin:
      finCrepusculoMs !== null
        ? formatearHoraCurvaIANA(finCrepusculoMs, zonaHorariaIana)
        : null,
    horizonteEsDespejado: resumenHorizonte.esDespejado,
    horizonteResumenTexto: construirTextoResumenHorizonte(
      resumenHorizonte.esDespejado,
      resumenHorizonte.altitudMinimaGrados,
      resumenHorizonte.altitudMaximaGrados,
      resumenHorizonte.porcentajeCieloObstruido
    ),
    firmaPerfilHorizonte: firmaHorizonte,
    resumenEquipoActivo,
  };

  const documento: DocumentoHojaCampo = {
    marcaVisible: IDENTIDAD_MARCA.nombreVisible,
    entorno,
    objetivos: filasObjetivos,
    totalObjetivosOcultosHorizonte,
    filasManuscritasExtra: filasManuscritasEfectivas,
    generadoClaveDiaCivil: claveDiaCivil,
  };

  guardarEnCacheHojaCampo(claveCache, documento);
  return documento;
}

/**
 * Formatea un `DocumentoHojaCampo` en Markdown estructurado con celdas escapadas
 * mediante `escaparCeldaMarkdown` de `exportarSesion.ts`.
 */
export function formatearHojaCampoMarkdown(
  documento: DocumentoHojaCampo,
  opcionesParciales?: Partial<OpcionesHojaCampo>
): string {
  const opciones = normalizarOpcionesHojaCampo(opcionesParciales);
  const { entorno, objetivos } = documento;

  const crepusculoTexto =
    entorno.crepusculoAstronomicoInicio && entorno.crepusculoAstronomicoFin
      ? `${entorno.crepusculoAstronomicoInicio}–${entorno.crepusculoAstronomicoFin} (${entorno.zonaHorariaIana})`
      : 'Sin noche astronómica completa';

  const lineas: string[] = [
    `# Hoja de Campo Nocturna — ${escaparCeldaMarkdown(documento.marcaVisible)}`,
    '',
    `- **Observatorio:** ${escaparCeldaMarkdown(entorno.nombreObservatorio)} (${entorno.latitud.toFixed(4)}°, ${entorno.longitud.toFixed(4)}°)`,
    `- **Fecha civil:** ${escaparCeldaMarkdown(entorno.claveDiaCivil)} · **Zona IANA:** ${escaparCeldaMarkdown(entorno.zonaHorariaIana)}`,
    `- **Cielo:** Bortle ${entorno.escalaBortle} · NELM ${formatearNumeroEs(entorno.nelmEstimada, 1)} mag · Luna ${entorno.iluminacionLunarPorcentaje}%`,
    `- **Noche astronómica:** ${escaparCeldaMarkdown(crepusculoTexto)}`,
    `- **Horizonte local:** ${escaparCeldaMarkdown(entorno.horizonteResumenTexto)}`,
  ];

  if (opciones.incluirResumenEquipo) {
    lineas.push(
      `- **Equipo activo:** ${
        entorno.resumenEquipoActivo
          ? escaparCeldaMarkdown(entorno.resumenEquipoActivo)
          : 'Sin maletín óptico activo'
      }`
    );
  }

  if (documento.totalObjetivosOcultosHorizonte > 0) {
    lineas.push(
      `- **Aviso de horizonte:** ${documento.totalObjetivosOcultosHorizonte} objetivo(s) quedan ocultos tras el perfil de horizonte local.`
    );
  }

  lineas.push('');

  if (objetivos.length === 0) {
    lineas.push(
      '_Plan sin objetivos cargados: plantilla de registro manuscrito en blanco._',
      ''
    );
  } else {
    const columnas = [
      '#',
      'Obs.',
      'Objeto',
      'Const.',
      'Mag',
      `Ventana (${entorno.zonaHorariaIana})`,
      'Alt. máx. / Horiz.',
      'Visibilidad',
      'Riesgo lunar',
      ...(opciones.incluirResumenEquipo ? ['Ocular recomendado'] : []),
      ...(opciones.incluirStarHopping ? ['Star-hopping'] : []),
      'Notas',
    ];
    const separadores = columnas.map((col) =>
      col === '#' || col === 'Mag' ? '---:' : '---'
    );

    lineas.push(
      `## Objetivos de la noche (${objetivos.length})`,
      '',
      `| ${columnas.join(' | ')} |`,
      `| ${separadores.join(' | ')} |`
    );

    for (const fila of objetivos) {
      const ventanaTexto =
        fila.ventanaInicioHora && fila.ventanaFinHora
          ? `${fila.ventanaInicioHora}–${fila.ventanaFinHora}`
          : fila.horaCulminacion
            ? `Culm. ${fila.horaCulminacion}`
            : 'Sin ventana';
      const altTexto = `${Math.round(fila.altitudMaximaGrados)}° / ${Math.round(
        fila.altitudHorizonteEnCulminacionGrados
      )}°`;
      const ocularTexto = fila.recomendacionOcular
        ? fila.recomendacionOcular.etiquetaCorta
        : '—';

      const celdas: string[] = [
        String(fila.orden),
        '- [ ]',
        escaparCeldaMarkdown(`${fila.nombre} (${fila.categoriaEtiqueta})`),
        escaparCeldaMarkdown(fila.constelacion ?? '—'),
        fila.magnitud !== null ? fila.magnitud.toFixed(1) : '—',
        escaparCeldaMarkdown(ventanaTexto),
        escaparCeldaMarkdown(altTexto),
        escaparCeldaMarkdown(ETIQUETA_VISIBILIDAD_HOJA_CAMPO[fila.estadoVisibilidad]),
        escaparCeldaMarkdown(fila.riesgoLunarEtiqueta),
      ];

      if (opciones.incluirResumenEquipo) {
        celdas.push(escaparCeldaMarkdown(ocularTexto));
      }
      if (opciones.incluirStarHopping) {
        celdas.push(escaparCeldaMarkdown(fila.resumenStarHopping ?? '—'));
      }
      celdas.push(escaparCeldaMarkdown(fila.notas ?? ''));

      lineas.push(`| ${celdas.join(' | ')} |`);
    }

    lineas.push('');
  }

  const filasExtra =
    objetivos.length === 0 && opciones.filasManuscritasExtra === 0
      ? 8
      : documento.filasManuscritasExtra;

  if (filasExtra > 0) {
    lineas.push(
      '## Registro manuscrito en campo',
      '',
      '| Hora | Objeto | Ocular / Filtro | Seeing (1–5) | Notas de campo |',
      '| --- | --- | --- | --- | --- |'
    );
    for (let i = 0; i < filasExtra; i += 1) {
      lineas.push('|  |  |  |  |  |');
    }
    lineas.push('');
  }

  return lineas.join('\n');
}

/**
 * Construye el nombre seguro del archivo Markdown a partir de `claveDiaCivil` IANA.
 */
export function construirNombreArchivoHojaCampo(claveDiaCivil: string): string {
  const segmentoDia = sanitizarSegmentoNombreArchivo(claveDiaCivil, 'sesion');
  return `considera-astro-hoja-campo-${segmentoDia}.md`;
}

/**
 * Descarga la hoja de campo en formato Markdown delegando estrictamente en `descargaArchivo.ts`.
 */
export function descargarHojaCampoMarkdown(
  documento: DocumentoHojaCampo,
  opcionesParciales?: Partial<OpcionesHojaCampo>
): boolean {
  const contenido = formatearHojaCampoMarkdown(documento, opcionesParciales);
  const nombreArchivo = construirNombreArchivoHojaCampo(
    documento.entorno.claveDiaCivil
  );
  return descargarArchivoTextoLocal(
    contenido,
    nombreArchivo,
    'text/markdown;charset=utf-8'
  );
}

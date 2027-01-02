import * as Astronomy from 'astronomy-engine';
import { esEntradaAstronomicaValida } from '../../core/skyCalculator';
import { IDENTIDAD_MARCA } from '../../data/marca';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../../data/ngcIcCurado';
import type {
  ObjetivoSecuenciaOptimizada,
  ObjetoMessier,
  ObjetoNgcIcCurado,
  ParametrosOptimizadorSesion,
  PerfilSesionAuto,
  PuntoCurvaAltitud,
  ResultadoOptimizacionSesion,
  TipoObjetoMessier,
  TipoObjetoNgcIc,
  Ubicacion,
} from '../../types/astronomy';
import {
  descargarArchivoTextoLocal,
  sanitizarSegmentoNombreArchivo,
} from '../descargaArchivo';
import { escaparCeldaMarkdown } from '../exportarSesion';
import {
  normalizarZonaHoraria,
  obtenerComponentesDiaCivil,
  obtenerFechaReferenciaDiaCivil,
} from '../lunarCalculations';
import {
  calcularCalidadCielo,
  NELM_BASE_POR_BORTLE,
  normalizarEscalaBortle,
} from './calidadCielo';
import {
  calcularCurvaAltitudNocturna,
  formatearHoraCurvaIANA,
} from './curvaAltitud';
import {
  generarFirmaPerfilHorizonte,
  interpolarAltitudHorizonte,
} from './perfilHorizonte';
import { calcularSeparacionAngularGrados } from './starHopping';

const PASO_MUESTREO_MS = 15 * 60_000;
const DURACION_MIN_SESION = 60;
const DURACION_MAX_SESION = 360;
const ALTITUD_MIN_DEFAULT_DEG = 25;
const MAX_OBJETIVOS_MIN = 3;
const MAX_OBJETIVOS_MAX = 12;
const DURACION_MIN_FRANJA_MIN = 10;
const MAX_ENTRADAS_CACHE_OPTIMIZADOR = 16;

const cacheOptimizadorSesion = new Map<string, ResultadoOptimizacionSesion>();

function clonarResultadoOptimizacion(
  resultado: ResultadoOptimizacionSesion
): ResultadoOptimizacionSesion {
  return {
    ...resultado,
    objetivos: resultado.objetivos.map((obj) => ({ ...obj })),
  };
}

function guardarEnCacheOptimizador(
  clave: string,
  resultado: ResultadoOptimizacionSesion
): void {
  if (cacheOptimizadorSesion.has(clave)) {
    cacheOptimizadorSesion.delete(clave);
  } else if (cacheOptimizadorSesion.size >= MAX_ENTRADAS_CACHE_OPTIMIZADOR) {
    const masAntigua = cacheOptimizadorSesion.keys().next().value;
    if (masAntigua !== undefined) {
      cacheOptimizadorSesion.delete(masAntigua);
    }
  }
  cacheOptimizadorSesion.set(clave, clonarResultadoOptimizacion(resultado));
}

/**
 * Limpia la caché LRU del optimizador de sesiones nocturnas (utilidad determinista para pruebas).
 */
export function limpiarCacheOptimizadorSesion(): void {
  cacheOptimizadorSesion.clear();
}

export const ETIQUETAS_PERFIL_SESION: Readonly<Record<PerfilSesionAuto, string>> = {
  visual_principiante: 'Visual principiante',
  cielo_profundo: 'Cielo profundo',
  astrofoto_banda_estrecha: 'Astrofoto banda estrecha',
};

type CategoriaInternaCandidato =
  | 'galaxia'
  | 'nebulosa_emision'
  | 'nebulosa_planetaria'
  | 'nebulosa_reflexion'
  | 'remanente_supernova'
  | 'cumulo_abierto'
  | 'cumulo_globular'
  | 'nebulosa_oscura'
  | 'asterismo';

interface CandidatoUnificado {
  id: string;
  nombre: string;
  catalogo: 'messier' | 'ngc_ic';
  categoriaInterna: CategoriaInternaCandidato;
  magnitud: number;
  raHoras: number;
  decGrados: number;
  constelacion: string;
  esBajoBrilloSuperficial: boolean;
  esEmisionBandaEstrecha: boolean;
  esAptoPrincipiante: boolean;
  esPreferidoAstrofoto: boolean;
}

interface MuestraNocturnaSesion {
  instanteMs: number;
  fecha: Date;
  raLunaHoras: number;
  decLunaDeg: number;
  altitudLunaDeg: number;
  iluminacionLuna: number;
}

interface CandidatoEvaluado {
  candidato: CandidatoUnificado;
  eqPrecesado: { ra: number; dec: number };
  primeroVisibleMs: number;
  ultimoVisibleMs: number;
  culminacionMs: number;
  altitudMediaDeg: number;
  altitudMaxDeg: number;
  separacionLunarMediaDeg: number;
  lunaArribaEnVentana: boolean;
  iluminacionLunarMedia: number;
  puntuacion: number;
  penalizadoBortle: boolean;
  penalizadoLuna: boolean;
  sePoneTemprano: boolean;
}

interface FranjaAsignada {
  evaluado: CandidatoEvaluado;
  inicioMs: number;
  finMs: number;
  minutosAsignados: number;
}

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function mapearTipoMessierACategoria(
  obj: ObjetoMessier
): CategoriaInternaCandidato {
  const tipo: TipoObjetoMessier = obj.tipo;
  if (tipo === 'Galaxia') return 'galaxia';
  if (tipo === 'CumuloAbierto') return 'cumulo_abierto';
  if (tipo === 'CumuloGlobular') return 'cumulo_globular';
  if (tipo === 'RemanenteSupernova') return 'remanente_supernova';
  if (tipo === 'Asterismo') return 'asterismo';
  // Diferenciar planetarias Messier conocidas (M27, M57, M76, M97) y reflexión (M78)
  if (obj.id === 'M27' || obj.id === 'M57' || obj.id === 'M76' || obj.id === 'M97') {
    return 'nebulosa_planetaria';
  }
  if (obj.id === 'M78') {
    return 'nebulosa_reflexion';
  }
  return 'nebulosa_emision';
}

function esTipoNebulosaDifusa(cat: CategoriaInternaCandidato): boolean {
  return (
    cat === 'nebulosa_emision' ||
    cat === 'nebulosa_reflexion' ||
    cat === 'remanente_supernova' ||
    cat === 'nebulosa_oscura'
  );
}

function esTipoEmisionBandaEstrecha(cat: CategoriaInternaCandidato): boolean {
  return (
    cat === 'nebulosa_emision' ||
    cat === 'remanente_supernova' ||
    cat === 'nebulosa_planetaria'
  );
}

function construirCandidatosUnificados(incluirNgcIc: boolean): CandidatoUnificado[] {
  const lista: CandidatoUnificado[] = [];

  for (const m of CATALOGO_MESSIER) {
    const cat = mapearTipoMessierACategoria(m);
    const nombre = m.nombreComun ? `${m.id} · ${m.nombreComun}` : `${m.id} · ${m.nombreNGC}`;
    lista.push({
      id: m.id,
      nombre,
      catalogo: 'messier',
      categoriaInterna: cat,
      magnitud: m.magnitud,
      raHoras: m.raHoras,
      decGrados: m.decGrados,
      constelacion: m.constelacionIAU,
      esBajoBrilloSuperficial: m.magnitud > 9 || esTipoNebulosaDifusa(cat),
      esEmisionBandaEstrecha: esTipoEmisionBandaEstrecha(cat),
      esAptoPrincipiante:
        m.instrumentoMinimo === 'Ojo desnudo' ||
        m.instrumentoMinimo === 'Prismaticos' ||
        m.magnitud <= 7.8,
      esPreferidoAstrofoto:
        esTipoEmisionBandaEstrecha(cat) || cat === 'nebulosa_reflexion',
    });
  }

  if (incluirNgcIc) {
    for (const obj of CATALOGO_NGC_IC_CURADO) {
      const cat: TipoObjetoNgcIc = obj.tipo;
      lista.push(mapearObjetoNgcACandidato(obj, cat));
    }
  }

  return lista;
}

function mapearObjetoNgcACandidato(
  obj: ObjetoNgcIcCurado,
  cat: TipoObjetoNgcIc
): CandidatoUnificado {
  return {
    id: obj.id,
    nombre: `${obj.designacion} · ${obj.nombreComun}`,
    catalogo: 'ngc_ic',
    categoriaInterna: cat,
    magnitud: obj.magnitud,
    raHoras: obj.raHoras,
    decGrados: obj.decGrados,
    constelacion: obj.constelacion,
    esBajoBrilloSuperficial: obj.magnitud > 9 || esTipoNebulosaDifusa(cat),
    esEmisionBandaEstrecha: esTipoEmisionBandaEstrecha(cat),
    esAptoPrincipiante:
      obj.equipoSugerido === 'prismaticos' ||
      (obj.equipoSugerido === 'telescopio_pequeno' && obj.magnitud <= 8.2),
    esPreferidoAstrofoto:
      obj.equipoSugerido === 'astrofoto' || esTipoEmisionBandaEstrecha(cat),
  };
}

function precesarJ2000AFecha(
  raJ2000Horas: number,
  decJ2000Grados: number,
  fecha: Date
): { ra: number; dec: number } {
  const rotacion = Astronomy.Rotation_EQJ_EQD(fecha);
  const esferaJ2000 = new Astronomy.Spherical(decJ2000Grados, raJ2000Horas * 15, 1);
  const vectorJ2000 = Astronomy.VectorFromSphere(esferaJ2000, fecha);
  const vectorFecha = Astronomy.RotateVector(rotacion, vectorJ2000);
  const ecuatorialFecha = Astronomy.EquatorFromVector(vectorFecha);
  return { ra: ecuatorialFecha.ra, dec: ecuatorialFecha.dec };
}

function extraerBloqueNocheAstronomica(
  puntos: ReadonlyArray<PuntoCurvaAltitud>
): PuntoCurvaAltitud[] {
  const bloques: PuntoCurvaAltitud[][] = [];
  let actual: PuntoCurvaAltitud[] = [];

  for (const p of puntos) {
    if (p.esNocheAstronomica) {
      actual.push(p);
    } else if (actual.length > 0) {
      bloques.push(actual);
      actual = [];
    }
  }
  if (actual.length > 0) {
    bloques.push(actual);
  }

  if (bloques.length === 0) return [];

  let mejor = bloques[0];
  for (let i = 1; i < bloques.length; i += 1) {
    if (bloques[i].length > mejor.length) {
      mejor = bloques[i];
    }
  }
  return mejor;
}

function construirMuestrasSesion(
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer
): MuestraNocturnaSesion[] {
  const muestras: MuestraNocturnaSesion[] = [];
  for (let t = inicioMs; t <= finMs; t += PASO_MUESTREO_MS) {
    muestras.push(calcularMuestraEnInstante(t, observador));
  }
  if (muestras.length === 0 || muestras[muestras.length - 1].instanteMs < finMs) {
    muestras.push(calcularMuestraEnInstante(finMs, observador));
  }
  return muestras;
}

function calcularMuestraEnInstante(
  instanteMs: number,
  observador: Astronomy.Observer
): MuestraNocturnaSesion {
  const fecha = new Date(instanteMs);
  const eqLuna = Astronomy.Equator(Astronomy.Body.Moon, fecha, observador, true, true);
  const horLuna = Astronomy.Horizon(fecha, observador, eqLuna.ra, eqLuna.dec, 'normal');
  const iluminacionLuna = acotar(
    Astronomy.Illumination(Astronomy.Body.Moon, fecha).phase_fraction,
    0,
    1
  );

  return {
    instanteMs,
    fecha,
    raLunaHoras: eqLuna.ra,
    decLunaDeg: eqLuna.dec,
    altitudLunaDeg: horLuna.altitude,
    iluminacionLuna,
  };
}

function calcularPuntuacionCandidato(params: {
  candidato: CandidatoUnificado;
  altitudMediaDeg: number;
  altitudMinimaDeg: number;
  separacionLunarMediaDeg: number;
  lunaArribaEnVentana: boolean;
  iluminacionLunarMedia: number;
  bortle: number;
  nelmEfectiva: number;
  perfil: PerfilSesionAuto;
}): { puntuacion: number; penalizadoBortle: boolean; penalizadoLuna: boolean } {
  const {
    candidato,
    altitudMediaDeg,
    altitudMinimaDeg,
    separacionLunarMediaDeg,
    lunaArribaEnVentana,
    iluminacionLunarMedia,
    bortle,
    nelmEfectiva,
    perfil,
  } = params;

  // 1. Componente de altitud (0..32)
  const rangoAlt = Math.max(10, 75 - altitudMinimaDeg);
  const factorAlt = acotar((altitudMediaDeg - altitudMinimaDeg) / rangoAlt, 0, 1);
  const puntosAltitud = 10 + factorAlt * 22;

  // 2. Componente por perfil (0..38)
  let puntosPerfil: number;
  if (perfil === 'visual_principiante') {
    if (candidato.magnitud <= 5.5) puntosPerfil = 34;
    else if (candidato.magnitud <= 7.2) puntosPerfil = 29;
    else if (candidato.magnitud <= 8.5) puntosPerfil = 20;
    else if (candidato.magnitud <= 9.3) puntosPerfil = 10;
    else puntosPerfil = -4;

    if (candidato.esAptoPrincipiante) puntosPerfil += 5;
    if (
      candidato.categoriaInterna === 'cumulo_abierto' ||
      candidato.categoriaInterna === 'cumulo_globular'
    ) {
      puntosPerfil += 4;
    }
    if (
      candidato.categoriaInterna === 'nebulosa_oscura' ||
      (candidato.catalogo === 'ngc_ic' && !candidato.esAptoPrincipiante)
    ) {
      puntosPerfil -= 8;
    }
  } else if (perfil === 'cielo_profundo') {
    if (
      candidato.categoriaInterna === 'galaxia' ||
      candidato.categoriaInterna === 'nebulosa_emision' ||
      candidato.categoriaInterna === 'nebulosa_planetaria' ||
      candidato.categoriaInterna === 'remanente_supernova'
    ) {
      puntosPerfil = 29;
    } else if (candidato.categoriaInterna === 'cumulo_globular') {
      puntosPerfil = 25;
    } else if (candidato.categoriaInterna === 'nebulosa_reflexion') {
      puntosPerfil = 23;
    } else if (candidato.categoriaInterna === 'cumulo_abierto') {
      puntosPerfil = 18;
    } else {
      puntosPerfil = 12;
    }

    // Margen de visibilidad respecto a magnitud límite
    const margenBrillo = nelmEfectiva + 4.2 - candidato.magnitud;
    puntosPerfil += acotar(margenBrillo * 1.8, -8, 9);
  } else {
    // astrofoto_banda_estrecha
    if (
      candidato.categoriaInterna === 'nebulosa_emision' ||
      candidato.categoriaInterna === 'remanente_supernova'
    ) {
      puntosPerfil = 38;
    } else if (candidato.categoriaInterna === 'nebulosa_planetaria') {
      puntosPerfil = 30;
    } else if (candidato.categoriaInterna === 'nebulosa_oscura') {
      puntosPerfil = 16;
    } else if (candidato.categoriaInterna === 'nebulosa_reflexion') {
      puntosPerfil = 12;
    } else {
      puntosPerfil = 2;
    }

    if (candidato.esPreferidoAstrofoto) {
      puntosPerfil += 4;
    }
  }

  // 3. Contraste Bortle y penalización de objetos de bajo brillo superficial en cielos urbanos
  const bortleNormalizado = normalizarEscalaBortle(bortle);
  let puntosBortle: number;
  let penalizadoBortle = false;

  if (bortleNormalizado >= 7 && candidato.esBajoBrilloSuperficial) {
    penalizadoBortle = true;
    if (perfil === 'astrofoto_banda_estrecha' && candidato.esEmisionBandaEstrecha) {
      puntosBortle = 2; // Banda estrecha atenúa contaminación lumínica pero se registra impacto
    } else {
      puntosBortle = -20;
    }
  } else if (bortleNormalizado >= 7) {
    // Objetos compactos y brillantes resisten bien Bortle alto
    puntosBortle = candidato.magnitud <= 7.5 ? 16 : 8;
  } else if (bortleNormalizado <= 4 && candidato.esBajoBrilloSuperficial) {
    puntosBortle = 18;
  } else {
    const nelmBase = NELM_BASE_POR_BORTLE[bortleNormalizado];
    puntosBortle = acotar((nelmBase - 4.0) * 3.8 + 4, 4, 16);
  }

  // 4. Separación angular lunar y penalización cuando < 30°
  let puntosLuna: number;
  let penalizadoLuna = false;

  if (separacionLunarMediaDeg < 30) {
    penalizadoLuna = true;
    const intensidadLuna = lunaArribaEnVentana
      ? 0.65 + iluminacionLunarMedia * 0.75
      : 0.45 + iluminacionLunarMedia * 0.35;
    let penalizacion = Math.round(20 * intensidadLuna);
    if (candidato.esBajoBrilloSuperficial) {
      penalizacion +=
        perfil === 'astrofoto_banda_estrecha' && candidato.esEmisionBandaEstrecha ? 6 : 12;
    }
    puntosLuna = -penalizacion;
  } else if (separacionLunarMediaDeg >= 90) {
    puntosLuna = 14;
  } else if (separacionLunarMediaDeg >= 60) {
    puntosLuna = 11;
  } else {
    puntosLuna = 6;
  }

  const total = Math.round(
    acotar(puntosAltitud + puntosPerfil + puntosBortle + puntosLuna, 0, 100)
  );
  return { puntuacion: total, penalizadoBortle, penalizadoLuna };
}

function compararOrdenAtaque(a: CandidatoEvaluado, b: CandidatoEvaluado): number {
  if (a.ultimoVisibleMs !== b.ultimoVisibleMs) {
    return a.ultimoVisibleMs - b.ultimoVisibleMs;
  }
  if (a.culminacionMs !== b.culminacionMs) {
    return a.culminacionMs - b.culminacionMs;
  }
  return b.puntuacion - a.puntuacion;
}

/**
 * Asigna franjas secuenciales estrictamente no solapadas dentro de `[inicioSesionMs, finSesionMs]`
 * respetando la ventana visible `[primeroVisibleMs, ultimoVisibleMs]` de cada candidato.
 * Devuelve `null` si el conjunto no es programable sin solapamiento ni recorte bajo `minFranjaMin`.
 */
function asignarFranjasSecuenciales(
  seleccion: ReadonlyArray<CandidatoEvaluado>,
  inicioSesionMs: number,
  finSesionMs: number,
  minFranjaMin: number
): FranjaAsignada[] | null {
  if (seleccion.length === 0) return [];

  const ordenados = [...seleccion].sort(compararOrdenAtaque);
  const duracionTotalMin = Math.floor((finSesionMs - inicioSesionMs) / 60_000);
  if (duracionTotalMin < ordenados.length * minFranjaMin) {
    return null;
  }

  const baseMin = Math.floor(duracionTotalMin / ordenados.length);
  let restoMin = duracionTotalMin - baseMin * ordenados.length;

  const resultado: FranjaAsignada[] = [];
  let cursorMs = inicioSesionMs;

  for (let i = 0; i < ordenados.length; i += 1) {
    const item = ordenados[i];
    const restantesDespues = ordenados.length - 1 - i;
    const inicioEfectivoMs = Math.max(cursorMs, item.primeroVisibleMs);
    const limiteParaSiguientesMs = finSesionMs - restantesDespues * minFranjaMin * 60_000;
    const limiteVisibleMs = Math.min(finSesionMs, item.ultimoVisibleMs, limiteParaSiguientesMs);

    const disponiblesMin = Math.floor((limiteVisibleMs - inicioEfectivoMs) / 60_000);
    if (disponiblesMin < minFranjaMin) {
      return null;
    }

    const extra = restoMin > 0 ? 1 : 0;
    const minutosObjetivo = baseMin + extra;
    const minutosAsignados = Math.max(
      minFranjaMin,
      Math.min(disponiblesMin, minutosObjetivo)
    );
    if (extra > 0 && minutosAsignados >= baseMin + 1) {
      restoMin -= 1;
    }

    const finFranjaMs = inicioEfectivoMs + minutosAsignados * 60_000;
    resultado.push({
      evaluado: item,
      inicioMs: inicioEfectivoMs,
      finMs: finFranjaMs,
      minutosAsignados,
    });
    cursorMs = finFranjaMs;
  }

  return resultado;
}

function evaluarMetricasEnFranja(
  evaluado: CandidatoEvaluado,
  inicioMs: number,
  finMs: number,
  observador: Astronomy.Observer
): { altitudMediaDeg: number; separacionLunarDeg: number } {
  const numPasos = Math.max(2, Math.min(6, Math.round((finMs - inicioMs) / (15 * 60_000)) + 1));
  let sumaAlt = 0;
  let sumaSep = 0;

  for (let i = 0; i < numPasos; i += 1) {
    const t = inicioMs + ((finMs - inicioMs) * i) / (numPasos - 1);
    const fecha = new Date(t);
    const hor = Astronomy.Horizon(
      fecha,
      observador,
      evaluado.eqPrecesado.ra,
      evaluado.eqPrecesado.dec,
      'normal'
    );
    const eqLuna = Astronomy.Equator(Astronomy.Body.Moon, fecha, observador, true, true);
    const sep = calcularSeparacionAngularGrados(
      evaluado.eqPrecesado.ra,
      evaluado.eqPrecesado.dec,
      eqLuna.ra,
      eqLuna.dec
    );
    sumaAlt += hor.altitude;
    sumaSep += Number.isFinite(sep) ? sep : 180;
  }

  return {
    altitudMediaDeg: Number((sumaAlt / numPasos).toFixed(1)),
    separacionLunarDeg: Number((sumaSep / numPasos).toFixed(1)),
  };
}

function construirRazonSeleccion(params: {
  evaluado: CandidatoEvaluado;
  altitudMediaDeg: number;
  separacionLunarDeg: number;
  perfil: PerfilSesionAuto;
  bortle: number;
}): string {
  const { evaluado, altitudMediaDeg, separacionLunarDeg, perfil, bortle } = params;
  const partes: string[] = [];

  if (perfil === 'visual_principiante') {
    partes.push(
      `Brillante (mag ${evaluado.candidato.magnitud.toFixed(1)}) para observación visual`
    );
  } else if (perfil === 'astrofoto_banda_estrecha') {
    partes.push(
      evaluado.candidato.esEmisionBandaEstrecha
        ? 'Emisión intensa idónea para banda estrecha'
        : 'Objetivo complementario de cielo profundo'
    );
  } else {
    partes.push(`Buen contraste para cielo profundo (alt. media ${Math.round(altitudMediaDeg)}°)`);
  }

  if (evaluado.sePoneTemprano) {
    partes.push('priorizado antes de su puesta');
  }

  if (evaluado.penalizadoLuna || separacionLunarDeg < 30) {
    partes.push(`penalizado por cercanía lunar (${Math.round(separacionLunarDeg)}°)`);
  } else if (separacionLunarDeg >= 60) {
    partes.push(`buena separación lunar (${Math.round(separacionLunarDeg)}°)`);
  }

  if (evaluado.penalizadoBortle) {
    partes.push(`contraste reducido en Bortle ${bortle}`);
  } else if (bortle >= 7) {
    partes.push(`resiste cielo urbano Bortle ${bortle}`);
  }

  return partes.join(' · ') + '.';
}

/**
 * Optimiza automáticamente una secuencia de observación nocturna sin solapamientos
 * a partir de los catálogos SSOT (`messier110.ts` y `ngcIcCurado.ts`), reutilizando
 * `curvaAltitud.ts`, `calidadCielo.ts`, `starHopping.ts` y `astronomy-engine`.
 *
 * Depende exclusivamente de `(claveDiaCivil, ubicación, zonaHorariaIana, parámetros)`
 * y nunca del reloj por segundo del Time-Lapse.
 */
export function optimizarSecuenciaNocturna(
  parametros: ParametrosOptimizadorSesion
): ResultadoOptimizacionSesion {
  const zonaHorariaIana = normalizarZonaHoraria(
    parametros.zonaHorariaIana,
    parametros.latitud,
    parametros.longitud
  );

  const fechaMediodia = obtenerFechaReferenciaDiaCivil(
    parametros.claveDiaCivil,
    zonaHorariaIana,
    12
  );
  const { claveDiaCivil: claveNormalizada } = obtenerComponentesDiaCivil(
    fechaMediodia,
    zonaHorariaIana
  );

  const ubicacion: Ubicacion = {
    nombre: 'Observatorio',
    latitud: parametros.latitud,
    longitud: parametros.longitud,
    altitud: 0,
    bortle: normalizarEscalaBortle(parametros.bortle),
    timezone: zonaHorariaIana,
  };

  if (!esEntradaAstronomicaValida(fechaMediodia, ubicacion)) {
    return {
      claveDiaCivil: claveNormalizada,
      zonaHorariaIana,
      inicioVentanaLocal: '—',
      finVentanaLocal: '—',
      objetivos: [],
      aviso: 'Las coordenadas geográficas no son válidas para calcular la secuencia nocturna.',
    };
  }

  const duracionSolicitadaMin = acotar(
    Number.isFinite(parametros.duracionMinutos) ? Math.round(parametros.duracionMinutos) : 180,
    DURACION_MIN_SESION,
    DURACION_MAX_SESION
  );
  const altitudMinimaDeg = Number.isFinite(parametros.altitudMinimaDeg)
    ? acotar(parametros.altitudMinimaDeg, 5, 75)
    : ALTITUD_MIN_DEFAULT_DEG;
  const maxObjetivos = acotar(
    Number.isFinite(parametros.maxObjetivos) ? Math.round(parametros.maxObjetivos) : 6,
    MAX_OBJETIVOS_MIN,
    MAX_OBJETIVOS_MAX
  );
  const bortle = normalizarEscalaBortle(parametros.bortle);
  const firmaPerfilHorizonte = generarFirmaPerfilHorizonte(parametros.perfilHorizonte);
  const tieneHorizonteElevado = firmaPerfilHorizonte !== 'despejado';

  const claveCache = [
    claveNormalizada,
    zonaHorariaIana,
    ubicacion.latitud.toFixed(4),
    ubicacion.longitud.toFixed(4),
    String(bortle),
    String(duracionSolicitadaMin),
    altitudMinimaDeg.toFixed(1),
    parametros.perfil,
    String(maxObjetivos),
    parametros.incluirNgcIc ? '1' : '0',
    firmaPerfilHorizonte,
  ].join('|');

  const cacheado = cacheOptimizadorSesion.get(claveCache);
  if (cacheado) {
    cacheOptimizadorSesion.delete(claveCache);
    cacheOptimizadorSesion.set(claveCache, cacheado);
    return clonarResultadoOptimizacion(cacheado);
  }

  // 1. Obtener ventana nocturna y crepúsculos desde curvaAltitud.ts (SSOT + caché LRU)
  const curvaReferencia = calcularCurvaAltitudNocturna({
    astroId: 'Moon',
    nombreAstro: 'Luna',
    categoria: 'luna',
    ubicacion,
    claveDiaCivil: claveNormalizada,
    perfilHorizonte: parametros.perfilHorizonte,
  });

  const bloqueOscuro = extraerBloqueNocheAstronomica(curvaReferencia.puntos);
  if (bloqueOscuro.length < 2) {
    return {
      claveDiaCivil: claveNormalizada,
      zonaHorariaIana,
      inicioVentanaLocal: '—',
      finVentanaLocal: '—',
      objetivos: [],
      aviso:
        'No existe noche astronómica útil para esta ubicación y fecha (sol de medianoche o crepúsculo continuo). Prueba otra fecha o latitud.',
    };
  }

  const ventanaOscuraInicioMs = bloqueOscuro[0].instanteMs;
  const ventanaOscuraFinMs = bloqueOscuro[bloqueOscuro.length - 1].instanteMs;
  const duracionOscuraMin = Math.max(
    0,
    Math.floor((ventanaOscuraFinMs - ventanaOscuraInicioMs) / 60_000)
  );

  if (duracionOscuraMin < DURACION_MIN_FRANJA_MIN) {
    return {
      claveDiaCivil: claveNormalizada,
      zonaHorariaIana,
      inicioVentanaLocal: formatearHoraCurvaIANA(ventanaOscuraInicioMs, zonaHorariaIana),
      finVentanaLocal: formatearHoraCurvaIANA(ventanaOscuraFinMs, zonaHorariaIana),
      objetivos: [],
      aviso:
        'La ventana de noche astronómica es demasiado breve para planificar una secuencia útil.',
    };
  }

  const duracionEfectivaMin = Math.min(duracionSolicitadaMin, duracionOscuraMin);
  const inicioSesionMs = ventanaOscuraInicioMs;
  const finSesionMs = inicioSesionMs + duracionEfectivaMin * 60_000;
  const inicioVentanaLocal = formatearHoraCurvaIANA(inicioSesionMs, zonaHorariaIana);
  const finVentanaLocal = formatearHoraCurvaIANA(finSesionMs, zonaHorariaIana);

  // 2. Muestrear estado lunar en la ventana y calcular calidad del cielo (calidadCielo.ts)
  const observador = new Astronomy.Observer(parametros.latitud, parametros.longitud, 0);
  const muestras = construirMuestrasSesion(inicioSesionMs, finSesionMs, observador);
  const muestraMedia = muestras[Math.floor(muestras.length / 2)];
  const calidad = calcularCalidadCielo(0, bortle, {
    iluminacion: muestraMedia.iluminacionLuna,
    altitudGrados: muestraMedia.altitudLunaDeg,
    faseNombre: 'Luna',
  });

  // 3. Evaluar candidatos del catálogo unificado (Messier + opcionalmente NGC/IC)
  const candidatos = construirCandidatosUnificados(parametros.incluirNgcIc);
  const evaluados: CandidatoEvaluado[] = [];

  for (const candidato of candidatos) {
    const altMaxTeorica = 90 - Math.abs(parametros.latitud - candidato.decGrados);
    if (altMaxTeorica < altitudMinimaDeg - 1) continue;

    const eqPrecesado = precesarJ2000AFecha(
      candidato.raHoras,
      candidato.decGrados,
      fechaMediodia
    );

    // Localizar el bloque contiguo más largo sobre altitudMinimaDeg dentro de la sesión
    let mejorInicioIdx = -1;
    let mejorFinIdx = -1;
    let actualInicioIdx = -1;

    const altitudesMuestra: number[] = [];
    for (let i = 0; i < muestras.length; i += 1) {
      const m = muestras[i];
      const hor = Astronomy.Horizon(
        m.fecha,
        observador,
        eqPrecesado.ra,
        eqPrecesado.dec,
        'normal'
      );
      altitudesMuestra.push(hor.altitude);
      const altHorizonteLocal = tieneHorizonteElevado
        ? interpolarAltitudHorizonte(hor.azimuth, parametros.perfilHorizonte)
        : 0;
      const umbralEfectivoDeg = Math.max(altitudMinimaDeg, altHorizonteLocal);

      if (hor.altitude >= umbralEfectivoDeg) {
        if (actualInicioIdx === -1) actualInicioIdx = i;
        if (
          mejorInicioIdx === -1 ||
          i - actualInicioIdx > mejorFinIdx - mejorInicioIdx
        ) {
          mejorInicioIdx = actualInicioIdx;
          mejorFinIdx = i;
        }
      } else {
        actualInicioIdx = -1;
      }
    }

    if (mejorInicioIdx === -1 || mejorFinIdx === -1) continue;

    let sumaAlt = 0;
    let maxAlt = -90;
    let culminacionMs = muestras[mejorInicioIdx].instanteMs;
    let sumaSepLunar = 0;
    let sumaIlumLuna = 0;
    let lunaArribaEnVentana = false;
    const totalVisibles = mejorFinIdx - mejorInicioIdx + 1;

    for (let i = mejorInicioIdx; i <= mejorFinIdx; i += 1) {
      const alt = altitudesMuestra[i];
      const m = muestras[i];
      sumaAlt += alt;
      if (alt > maxAlt) {
        maxAlt = alt;
        culminacionMs = m.instanteMs;
      }
      const sep = calcularSeparacionAngularGrados(
        eqPrecesado.ra,
        eqPrecesado.dec,
        m.raLunaHoras,
        m.decLunaDeg
      );
      sumaSepLunar += Number.isFinite(sep) ? sep : 180;
      sumaIlumLuna += m.iluminacionLuna;
      if (m.altitudLunaDeg > 0) {
        lunaArribaEnVentana = true;
      }
    }

    const primeroVisibleMs = muestras[mejorInicioIdx].instanteMs;
    const ultimoVisibleMs =
      mejorFinIdx === mejorInicioIdx
        ? Math.min(finSesionMs, primeroVisibleMs + PASO_MUESTREO_MS)
        : muestras[mejorFinIdx].instanteMs;

    if (ultimoVisibleMs - primeroVisibleMs < DURACION_MIN_FRANJA_MIN * 60_000) {
      continue;
    }

    const altitudMediaDeg = sumaAlt / totalVisibles;
    const separacionLunarMediaDeg = sumaSepLunar / totalVisibles;
    const iluminacionLunarMedia = sumaIlumLuna / totalVisibles;

    const { puntuacion, penalizadoBortle, penalizadoLuna } = calcularPuntuacionCandidato({
      candidato,
      altitudMediaDeg,
      altitudMinimaDeg,
      separacionLunarMediaDeg,
      lunaArribaEnVentana,
      iluminacionLunarMedia,
      bortle,
      nelmEfectiva: calidad.magnitudLimiteVisible,
      perfil: parametros.perfil,
    });

    evaluados.push({
      candidato,
      eqPrecesado,
      primeroVisibleMs,
      ultimoVisibleMs,
      culminacionMs,
      altitudMediaDeg,
      altitudMaxDeg: maxAlt,
      separacionLunarMediaDeg,
      lunaArribaEnVentana,
      iluminacionLunarMedia,
      puntuacion,
      penalizadoBortle,
      penalizadoLuna,
      sePoneTemprano: ultimoVisibleMs < finSesionMs - PASO_MUESTREO_MS,
    });
  }

  if (evaluados.length === 0) {
    return {
      claveDiaCivil: claveNormalizada,
      zonaHorariaIana,
      inicioVentanaLocal,
      finVentanaLocal,
      objetivos: [],
      aviso: `Ningún objeto supera la altitud mínima de ${Math.round(altitudMinimaDeg)}° durante la ventana nocturna (${inicioVentanaLocal}–${finVentanaLocal}). Reduce la altitud mínima o amplía la duración.`,
    };
  }

  // 4. Selección greedy respetando factibilidad temporal sin solapamiento
  evaluados.sort((a, b) => {
    if (b.puntuacion !== a.puntuacion) return b.puntuacion - a.puntuacion;
    return b.altitudMediaDeg - a.altitudMediaDeg;
  });

  const minFranjaMin = Math.max(
    DURACION_MIN_FRANJA_MIN,
    Math.min(15, Math.floor(duracionEfectivaMin / maxObjetivos))
  );

  const elegidos: CandidatoEvaluado[] = [];
  let franjasDefinitivas: FranjaAsignada[] = [];

  for (const candidatoEval of evaluados) {
    if (elegidos.length >= maxObjetivos) break;
    const tentativa = [...elegidos, candidatoEval];
    const planTentativo = asignarFranjasSecuenciales(
      tentativa,
      inicioSesionMs,
      finSesionMs,
      minFranjaMin
    );
    if (planTentativo !== null) {
      elegidos.push(candidatoEval);
      franjasDefinitivas = planTentativo;
    }
  }

  if (franjasDefinitivas.length === 0) {
    return {
      claveDiaCivil: claveNormalizada,
      zonaHorariaIana,
      inicioVentanaLocal,
      finVentanaLocal,
      objetivos: [],
      aviso: `No fue posible encajar objetivos por encima de ${Math.round(altitudMinimaDeg)}° en la ventana nocturna disponible.`,
    };
  }

  // 5. Construir secuencia final con métricas exactas por franja y respaldo en curvaAltitud.ts
  const objetivos: ObjetivoSecuenciaOptimizada[] = franjasDefinitivas.map(
    (franja, indice) => {
      const { evaluado, inicioMs, finMs, minutosAsignados } = franja;
      // Calentar/reutilizar la caché SSOT de curvaAltitud.ts para el objetivo seleccionado
      calcularCurvaAltitudNocturna({
        astroId: evaluado.candidato.id,
        nombreAstro: evaluado.candidato.nombre,
        categoria: evaluado.candidato.catalogo === 'messier' ? 'messier' : 'ngc_ic',
        raHoras: evaluado.candidato.raHoras,
        decGrados: evaluado.candidato.decGrados,
        ubicacion,
        claveDiaCivil: claveNormalizada,
        perfilHorizonte: parametros.perfilHorizonte,
      });

      const metricas = evaluarMetricasEnFranja(evaluado, inicioMs, finMs, observador);
      const razonSeleccion = construirRazonSeleccion({
        evaluado,
        altitudMediaDeg: metricas.altitudMediaDeg,
        separacionLunarDeg: metricas.separacionLunarDeg,
        perfil: parametros.perfil,
        bortle,
      });

      return {
        orden: indice + 1,
        id: evaluado.candidato.id,
        nombre: evaluado.candidato.nombre,
        catalogo: evaluado.candidato.catalogo,
        horaInicioLocal: formatearHoraCurvaIANA(inicioMs, zonaHorariaIana),
        horaFinLocal: formatearHoraCurvaIANA(finMs, zonaHorariaIana),
        inicioMs,
        finMs,
        minutosAsignados,
        altitudMediaDeg: metricas.altitudMediaDeg,
        separacionLunarDeg: metricas.separacionLunarDeg,
        puntuacion: evaluado.puntuacion,
        razonSeleccion,
      };
    }
  );

  let aviso: string | null = null;
  if (duracionOscuraMin < duracionSolicitadaMin) {
    aviso = `La noche astronómica dura ${duracionOscuraMin} min; la secuencia se ajustó automáticamente a la ventana oscura disponible.`;
  }

  const resultadoFinal: ResultadoOptimizacionSesion = {
    claveDiaCivil: claveNormalizada,
    zonaHorariaIana,
    inicioVentanaLocal,
    finVentanaLocal,
    objetivos,
    aviso,
  };

  guardarEnCacheOptimizador(claveCache, resultadoFinal);
  return clonarResultadoOptimizacion(resultadoFinal);
}

export interface MetadatosMarkdownOptimizador {
  ubicacionNombre?: string;
  perfil?: PerfilSesionAuto;
  bortle?: number;
}

/**
 * Formatea una secuencia optimizada de observación nocturna en Markdown (.md),
 * reutilizando `escaparCeldaMarkdown` desde `src/utils/exportarSesion.ts`.
 */
export function formatearSecuenciaOptimizadaMarkdown(
  resultado: ResultadoOptimizacionSesion,
  metadatos?: MetadatosMarkdownOptimizador
): string {
  const lineas: string[] = [
    `# Secuencia Óptima de Observación — ${IDENTIDAD_MARCA.nombreVisible}`,
    '',
    `- **Fecha civil:** ${resultado.claveDiaCivil}`,
    `- **Zona horaria IANA:** ${resultado.zonaHorariaIana}`,
    `- **Ventana de sesión:** ${resultado.inicioVentanaLocal}–${resultado.finVentanaLocal}`,
  ];

  if (metadatos?.ubicacionNombre && metadatos.ubicacionNombre.trim().length > 0) {
    lineas.push(`- **Observatorio:** ${metadatos.ubicacionNombre.trim()}`);
  }
  if (metadatos?.perfil) {
    lineas.push(`- **Perfil:** ${ETIQUETAS_PERFIL_SESION[metadatos.perfil]}`);
  }
  if (typeof metadatos?.bortle === 'number' && Number.isFinite(metadatos.bortle)) {
    lineas.push(`- **Escala Bortle:** Bortle ${normalizarEscalaBortle(metadatos.bortle)}`);
  }

  lineas.push(`- **Objetivos programados:** ${resultado.objetivos.length}`, '');

  if (resultado.aviso) {
    lineas.push(`> **Aviso:** ${resultado.aviso}`, '');
  }

  if (resultado.objetivos.length === 0) {
    lineas.push('_No se generaron objetivos para esta configuración nocturna._', '');
    return lineas.join('\n');
  }

  lineas.push(
    `## Plan horario (${resultado.zonaHorariaIana})`,
    '',
    '| # | Objeto | Catálogo | Horario local | Duración | Alt. media | Sep. lunar | Puntuación | Motivo de selección |',
    '| ---: | --- | --- | --- | ---: | ---: | ---: | ---: | --- |'
  );

  for (const obj of resultado.objetivos) {
    const catalogoEtiqueta = obj.catalogo === 'messier' ? 'Messier' : 'NGC/IC';
    lineas.push(
      `| ${obj.orden} | ${escaparCeldaMarkdown(obj.nombre)} | ${catalogoEtiqueta} | ${obj.horaInicioLocal}–${obj.horaFinLocal} | ${obj.minutosAsignados} min | ${obj.altitudMediaDeg.toFixed(1)}° | ${obj.separacionLunarDeg.toFixed(1)}° | ${obj.puntuacion}/100 | ${escaparCeldaMarkdown(obj.razonSeleccion)} |`
    );
  }

  lineas.push('');
  return lineas.join('\n');
}

/**
 * Descarga localmente la secuencia optimizada en formato Markdown (.md)
 * reutilizando la utilidad SSOT `descargarArchivoTextoLocal`.
 */
export function descargarSecuenciaOptimizadaMarkdown(
  resultado: ResultadoOptimizacionSesion,
  metadatos?: MetadatosMarkdownOptimizador
): boolean {
  const contenido = formatearSecuenciaOptimizadaMarkdown(resultado, metadatos);
  const segFecha = sanitizarSegmentoNombreArchivo(resultado.claveDiaCivil, 'sesion');
  return descargarArchivoTextoLocal(
    contenido,
    `secuencia-optima-${segFecha}.md`,
    'text/markdown;charset=utf-8'
  );
}

import * as Astronomy from 'astronomy-engine';
import { esEntradaAstronomicaValida } from '../../core/skyCalculator';
import { extraerEjeMayorArcmin } from '../../data/presetsTelescopio';
import type {
  CatalogoObservabilidad,
  ContextoObservabilidadReal,
  EscalaBortle,
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
  FiltroObservabilidadCatalogo,
  ModoEquipoObservabilidad,
  NivelRiesgoLunarPlan,
  OpcionesSeleccionLoteExplorar,
  PerfilHorizonteLocal,
  PuntoCurvaAltitud,
  ResultadoEnvioPuentePlan,
  ResumenObservabilidadCatalogo,
  ResumenTrenOpticoActivo,
  Ubicacion,
} from '../../types/astronomy';
import { formatearEtiquetaRiesgoLunar } from '../exportarSesion';
import {
  normalizarZonaHoraria,
  obtenerFechaReferenciaDiaCivil,
} from '../lunarCalculations';
import {
  calcularCalidadCielo,
  NELM_BASE_POR_BORTLE,
  normalizarEscalaBortle,
} from './calidadCielo';
import { calcularCurvaAltitudNocturna } from './curvaAltitud';
import {
  calcularMagnitudLimiteObservacion,
  calcularPenalizacionExtensionObjetoMag,
} from './opticaTelescopio';
import {
  esHorizonteDespejado,
  evaluarOcultacionHorizonte,
  generarFirmaPerfilHorizonte,
  PERFIL_HORIZONTE_DESPEJADO,
} from './perfilHorizonte';

export const MAX_ENTRADAS_CACHE_OBSERVABILIDAD = 12;
export const MAX_OBJETIVOS_LOTE_EXPLORAR = 8;

const PRIORIDAD_ESTADO_LOTE: Readonly<Record<EstadoObservabilidadReal, number>> = {
  facil: 0,
  moderada: 1,
  parcial_horizonte: 2,
  reto_cielo_equipo: 3,
  oculta_horizonte: 4,
  no_alcanza_horizonte: 5,
  sin_datos: 6,
};

const PUPILA_REFERENCIA_MM = 7;
const UMBRAL_ALTITUD_FACIL_DEG = 20;
const UMBRAL_MARGEN_FACIL_MAG = 2.0;
const UMBRAL_MARGEN_MODERADA_MAG = 0.5;
const UMBRAL_NOCHE_ASTRONOMICA_DEG = -18;
const UMBRAL_CREPUSCULO_NAUTICO_DEG = -12;
const UMBRAL_CREPUSCULO_CIVIL_DEG = -6;

export const ETIQUETA_ESTADO_OBSERVABILIDAD: Readonly<
  Record<EstadoObservabilidadReal, string>
> = {
  facil: 'Fácil',
  moderada: 'Moderada',
  reto_cielo_equipo: 'Reto',
  parcial_horizonte: 'Parcial horiz.',
  oculta_horizonte: 'Bloq. horiz.',
  no_alcanza_horizonte: 'Bajo horiz.',
  sin_datos: 'Sin datos',
};

export const ETIQUETA_FILTRO_OBSERVABILIDAD: Readonly<
  Record<FiltroObservabilidadCatalogo, string>
> = {
  todos: 'Todos',
  observables_noche: 'Observables hoy',
  facil_o_moderada: 'Fácil/Moderada',
  reto_apertura: 'Reto apertura',
  bloqueados_horizonte: 'Bloq. horizonte',
};

export interface ObjetoCatalogoObservabilidadInput {
  readonly id: string;
  readonly raHoras?: number | null;
  readonly decGrados?: number | null;
  readonly magnitud?: number | null;
  readonly tamanoArcmin?: string | null;
  readonly tipo?: string;
}

export interface ParametrosEvaluacionObservabilidad {
  readonly catalogo: CatalogoObservabilidad;
  readonly objetos: ReadonlyArray<ObjetoCatalogoObservabilidadInput>;
  readonly contexto: ContextoObservabilidadReal;
  readonly perfilHorizonte?: PerfilHorizonteLocal | null;
}

export interface ParametrosConstruirContextoObservabilidad {
  readonly claveDiaCivil: string;
  readonly ubicacion: Ubicacion;
  readonly escalaBortle: number;
  readonly iluminacionLunarPorcentaje: number;
  readonly resumenTrenOpticoActivo?: ResumenTrenOpticoActivo | null;
  readonly perfilHorizonte?: PerfilHorizonteLocal | null;
}

const cacheObservabilidad = new Map<string, ResumenObservabilidadCatalogo>();

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function redondearPaso(valor: number, paso: number): number {
  if (!Number.isFinite(valor) || paso <= 0) return 0;
  return Math.round(valor / paso) * paso;
}

/**
 * Construye un `ContextoObservabilidadReal` saneado a partir del estado SSOT del
 * observatorio (ubicación IANA, Bortle, iluminación lunar, maletín óptico y perfil de horizonte).
 */
export function construirContextoObservabilidadReal(
  params: ParametrosConstruirContextoObservabilidad
): ContextoObservabilidadReal {
  const zonaHorariaIana = normalizarZonaHoraria(
    params.ubicacion.timezone,
    params.ubicacion.latitud,
    params.ubicacion.longitud
  );
  const escalaBortle: EscalaBortle = normalizarEscalaBortle(params.escalaBortle);
  const nelmEstimada = NELM_BASE_POR_BORTLE[escalaBortle];
  const iluminacionLunarPorcentaje = Number.isFinite(params.iluminacionLunarPorcentaje)
    ? acotar(Math.round(params.iluminacionLunarPorcentaje), 0, 100)
    : 0;

  const telescopio = params.resumenTrenOpticoActivo?.telescopio ?? null;
  const aperturaValida =
    telescopio !== null &&
    Number.isFinite(telescopio.aperturaMm) &&
    telescopio.aperturaMm > PUPILA_REFERENCIA_MM
      ? Math.round(telescopio.aperturaMm)
      : null;

  const firmaPerfilHorizonte = generarFirmaPerfilHorizonte(params.perfilHorizonte);
  const horizonteEsDespejado = esHorizonteDespejado(params.perfilHorizonte);

  return {
    claveDiaCivil: params.claveDiaCivil.trim(),
    zonaHorariaIana,
    latitud: Number.isFinite(params.ubicacion.latitud) ? params.ubicacion.latitud : 0,
    longitud: Number.isFinite(params.ubicacion.longitud) ? params.ubicacion.longitud : 0,
    escalaBortle,
    nelmEstimada,
    iluminacionLunarPorcentaje,
    aperturaMm: aperturaValida,
    nombreEquipoActivo: aperturaValida !== null && telescopio ? telescopio.nombre : null,
    firmaPerfilHorizonte,
    horizonteEsDespejado,
  };
}

/**
 * Construye la clave determinista de caché LRU para un catálogo y contexto dados.
 * Nunca depende del reloj por segundo del Time-Lapse.
 */
export function construirClaveCacheObservabilidad(
  catalogo: CatalogoObservabilidad,
  contexto: ContextoObservabilidadReal
): string {
  const lat = Number.isFinite(contexto.latitud) ? contexto.latitud.toFixed(2) : '0.00';
  const lon = Number.isFinite(contexto.longitud) ? contexto.longitud.toFixed(2) : '0.00';
  const bortle = normalizarEscalaBortle(contexto.escalaBortle);
  const lunaRedondeada = acotar(redondearPaso(contexto.iluminacionLunarPorcentaje, 5), 0, 100);
  const aperturaClave =
    contexto.aperturaMm !== null &&
    Number.isFinite(contexto.aperturaMm) &&
    contexto.aperturaMm > PUPILA_REFERENCIA_MM
      ? String(Math.round(contexto.aperturaMm))
      : 'vista';
  const firmaHorizonte = contexto.firmaPerfilHorizonte.trim() || 'despejado';

  return [
    catalogo,
    contexto.claveDiaCivil.trim(),
    contexto.zonaHorariaIana.trim(),
    lat,
    lon,
    bortle,
    lunaRedondeada,
    aperturaClave,
    firmaHorizonte,
  ].join('|');
}

function guardarEnCacheObservabilidad(
  clave: string,
  resumen: ResumenObservabilidadCatalogo
): void {
  if (cacheObservabilidad.has(clave)) {
    cacheObservabilidad.delete(clave);
  } else if (cacheObservabilidad.size >= MAX_ENTRADAS_CACHE_OBSERVABILIDAD) {
    const primeraClave = cacheObservabilidad.keys().next().value;
    if (typeof primeraClave === 'string') {
      cacheObservabilidad.delete(primeraClave);
    }
  }
  cacheObservabilidad.set(clave, resumen);
}

/**
 * Limpia la caché LRU en memoria de observabilidad real (utilidad determinista para pruebas).
 */
export function limpiarCacheObservabilidadReal(): void {
  cacheObservabilidad.clear();
}

function seleccionarPuntosNocturnos(
  puntos: ReadonlyArray<PuntoCurvaAltitud>
): ReadonlyArray<PuntoCurvaAltitud> {
  if (puntos.length === 0) return [];
  const umbrales: readonly number[] = [
    UMBRAL_NOCHE_ASTRONOMICA_DEG,
    UMBRAL_CREPUSCULO_NAUTICO_DEG,
    UMBRAL_CREPUSCULO_CIVIL_DEG,
    0,
  ];

  for (const umbral of umbrales) {
    const filtrados = puntos.filter((p) => p.altitudSolDeg <= umbral);
    if (filtrados.length > 0) {
      return filtrados;
    }
  }

  return puntos;
}

function calcularNivelRiesgoLunar(
  altitudesLunaEnTramo: ReadonlyArray<number>,
  iluminacionFraccion: number
): { nivel: NivelRiesgoLunarPlan; altitudLunaMediaPositiva: number } {
  if (altitudesLunaEnTramo.length === 0 || iluminacionFraccion <= 0.02) {
    return { nivel: 'bajo', altitudLunaMediaPositiva: -10 };
  }

  let sumaPositivas = 0;
  let conteoPositivas = 0;
  for (const alt of altitudesLunaEnTramo) {
    if (alt > 0) {
      sumaPositivas += alt;
      conteoPositivas += 1;
    }
  }

  if (conteoPositivas === 0) {
    return { nivel: 'bajo', altitudLunaMediaPositiva: -10 };
  }

  const altitudMedia = sumaPositivas / conteoPositivas;
  const proporcionConLuna = conteoPositivas / altitudesLunaEnTramo.length;
  const impacto =
    iluminacionFraccion *
    Math.sin((altitudMedia * Math.PI) / 180) *
    proporcionConLuna;

  if (impacto >= 0.32) {
    return { nivel: 'alto', altitudLunaMediaPositiva: altitudMedia };
  }
  if (impacto >= 0.12) {
    return { nivel: 'moderado', altitudLunaMediaPositiva: altitudMedia };
  }
  return { nivel: 'bajo', altitudLunaMediaPositiva: altitudMedia };
}

function construirEvaluacionSinDatos(
  id: string,
  catalogo: CatalogoObservabilidad,
  magnitudLimiteBase: number
): EvaluacionObservabilidadObjeto {
  return {
    id,
    catalogo,
    estado: 'sin_datos',
    etiquetaCorta: ETIQUETA_ESTADO_OBSERVABILIDAD.sin_datos,
    motivoPrincipal: 'Coordenadas o magnitud no disponibles para evaluar',
    observableEstaNoche: false,
    altitudMaximaGrados: 0,
    altitudHorizonteEnCulminacionGrados: 0,
    horaCulminacion: null,
    ventanaInicioHora: null,
    ventanaFinHora: null,
    magnitudAparente: null,
    magnitudLimiteEstimada: magnitudLimiteBase,
    margenMagnitud: null,
    penalizacionExtensionMag: 0,
    riesgoLunarEtiqueta: formatearEtiquetaRiesgoLunar('bajo'),
  };
}

/**
 * Evalúa la observabilidad real nocturna de un catálogo DSO (`messier` o `ngc_ic`)
 * cruzando efemérides nocturnas (vía `curvaAltitud.ts`), perfil de horizonte local
 * (`perfilHorizonte.ts`), calidad de cielo y brillo lunar (`calidadCielo.ts`) y
 * límite óptico del equipo activo (`opticaTelescopio.ts`).
 */
export function evaluarObservabilidadCatalogo(
  params: ParametrosEvaluacionObservabilidad
): ResumenObservabilidadCatalogo {
  const { catalogo, objetos, contexto } = params;
  const perfilEfectivo = params.perfilHorizonte ?? PERFIL_HORIZONTE_DESPEJADO;
  const firmaRealHorizonte = generarFirmaPerfilHorizonte(perfilEfectivo);
  const horizonteDespejadoReal = esHorizonteDespejado(perfilEfectivo);

  const escalaBortle = normalizarEscalaBortle(contexto.escalaBortle);
  const zonaHorariaIana = normalizarZonaHoraria(
    contexto.zonaHorariaIana,
    contexto.latitud,
    contexto.longitud
  );
  const nelmBase =
    typeof contexto.nelmEstimada === 'number' && Number.isFinite(contexto.nelmEstimada)
      ? contexto.nelmEstimada
      : NELM_BASE_POR_BORTLE[escalaBortle];
  const iluminacionPct = Number.isFinite(contexto.iluminacionLunarPorcentaje)
    ? acotar(contexto.iluminacionLunarPorcentaje, 0, 100)
    : 0;
  const iluminacionFraccion = iluminacionPct / 100;

  const aperturaSegura =
    contexto.aperturaMm !== null &&
    typeof contexto.aperturaMm === 'number' &&
    Number.isFinite(contexto.aperturaMm) &&
    contexto.aperturaMm > PUPILA_REFERENCIA_MM
      ? Math.round(contexto.aperturaMm)
      : null;

  const modoEquipo: ModoEquipoObservabilidad =
    aperturaSegura !== null ? 'telescopio_maletin' : 'simple_vista';

  const contextoNormalizado: ContextoObservabilidadReal = {
    claveDiaCivil: contexto.claveDiaCivil.trim(),
    zonaHorariaIana,
    latitud: Number.isFinite(contexto.latitud) ? contexto.latitud : 0,
    longitud: Number.isFinite(contexto.longitud) ? contexto.longitud : 0,
    escalaBortle,
    nelmEstimada: nelmBase,
    iluminacionLunarPorcentaje: Math.round(iluminacionPct),
    aperturaMm: aperturaSegura,
    nombreEquipoActivo: aperturaSegura !== null ? contexto.nombreEquipoActivo : null,
    firmaPerfilHorizonte: firmaRealHorizonte,
    horizonteEsDespejado: horizonteDespejadoReal,
  };

  const claveCanon = construirClaveCacheObservabilidad(catalogo, contextoNormalizado);
  const primeroId = objetos.length > 0 ? objetos[0].id : '';
  const ultimoId = objetos.length > 0 ? objetos[objetos.length - 1].id : '';
  const claveInterna = `${claveCanon}|n=${objetos.length}|${primeroId}:${ultimoId}`;

  const enCache = cacheObservabilidad.get(claveInterna);
  if (enCache) {
    cacheObservabilidad.delete(claveInterna);
    cacheObservabilidad.set(claveInterna, enCache);
    return enCache;
  }

  const magnitudLimiteBase = calcularMagnitudLimiteObservacion(aperturaSegura, nelmBase);

  const ubicacion: Ubicacion = {
    latitud: contextoNormalizado.latitud,
    longitud: contextoNormalizado.longitud,
    altitud: 0,
    nombre: 'Observatorio',
    bortle: escalaBortle,
    timezone: zonaHorariaIana,
  };

  const fechaMediodia = obtenerFechaReferenciaDiaCivil(
    contextoNormalizado.claveDiaCivil,
    zonaHorariaIana,
    12
  );

  const entradaValida = esEntradaAstronomicaValida(fechaMediodia, ubicacion);

  // Reutiliza una sola curva de `curvaAltitud.ts` para obtener el muestreo nocturno IANA y crepúsculos
  const curvaReferencia = entradaValida
    ? calcularCurvaAltitudNocturna({
        astroId: 'Moon',
        nombreAstro: 'Luna',
        categoria: 'luna',
        ubicacion,
        claveDiaCivil: contextoNormalizado.claveDiaCivil,
        perfilHorizonte: perfilEfectivo,
      })
    : null;

  const puntosNocturnos = curvaReferencia
    ? seleccionarPuntosNocturnos(curvaReferencia.puntos)
    : [];
  const fechasMuestra = puntosNocturnos.map((p) => new Date(p.instanteMs));
  const observador = entradaValida
    ? new Astronomy.Observer(ubicacion.latitud, ubicacion.longitud, ubicacion.altitud)
    : null;
  const rotacionPrecesion = entradaValida
    ? Astronomy.Rotation_EQJ_EQD(fechaMediodia)
    : null;

  const evaluacionesPorId: Record<string, EvaluacionObservabilidadObjeto> = {};
  let totalObservablesNoche = 0;
  let totalFacilOModerada = 0;
  let totalRetoApertura = 0;
  let totalParcialHorizonte = 0;
  let totalBloqueadosHorizonte = 0;
  let totalNoAlcanzaHorizonte = 0;

  for (const obj of objetos) {
    const idObjeto = obj.id;
    const raValida =
      typeof obj.raHoras === 'number' && Number.isFinite(obj.raHoras);
    const decValida =
      typeof obj.decGrados === 'number' &&
      Number.isFinite(obj.decGrados) &&
      obj.decGrados >= -90 &&
      obj.decGrados <= 90;
    const magValida =
      typeof obj.magnitud === 'number' && Number.isFinite(obj.magnitud);

    if (
      !raValida ||
      !decValida ||
      !magValida ||
      !observador ||
      !rotacionPrecesion ||
      puntosNocturnos.length === 0
    ) {
      evaluacionesPorId[idObjeto] = construirEvaluacionSinDatos(
        idObjeto,
        catalogo,
        magnitudLimiteBase
      );
      continue;
    }

    const raNorm = (((obj.raHoras as number) % 24) + 24) % 24;
    const decNorm = obj.decGrados as number;
    const magnitudAparente = Number((obj.magnitud as number).toFixed(1));

    const esferaJ2000 = new Astronomy.Spherical(decNorm, raNorm * 15, 1);
    const vectorJ2000 = Astronomy.VectorFromSphere(esferaJ2000, fechaMediodia);
    const vectorFecha = Astronomy.RotateVector(rotacionPrecesion, vectorJ2000);
    const eqFecha = Astronomy.EquatorFromVector(vectorFecha);

    let maxAltitudGeom = -90;
    let horaCulminacion: string | null = null;
    let altHorizonteCulminacion = 0;
    let puntosSobreCero = 0;
    let puntosVisiblesLocal = 0;
    let ventanaInicioHora: string | null = null;
    let ventanaFinHora: string | null = null;
    const altitudesLunaEnVisibles: number[] = [];
    const altitudesLunaEnSobreCero: number[] = [];

    for (let i = 0; i < puntosNocturnos.length; i += 1) {
      const punto = puntosNocturnos[i];
      const fechaPaso = fechasMuestra[i];
      const hor = Astronomy.Horizon(fechaPaso, observador, eqFecha.ra, eqFecha.dec, 'normal');
      const alt = hor.altitude;
      const ocultacion = evaluarOcultacionHorizonte(hor.azimuth, alt, perfilEfectivo);

      if (alt > maxAltitudGeom) {
        maxAltitudGeom = alt;
        horaCulminacion = punto.horaLocalTexto;
        altHorizonteCulminacion = ocultacion.altitudHorizonteGrados;
      }

      if (alt > 0) {
        puntosSobreCero += 1;
        altitudesLunaEnSobreCero.push(punto.altitudLunaDeg);
        if (!ocultacion.oculto) {
          puntosVisiblesLocal += 1;
          altitudesLunaEnVisibles.push(punto.altitudLunaDeg);
          if (ventanaInicioHora === null) {
            ventanaInicioHora = punto.horaLocalTexto;
          }
          ventanaFinHora = punto.horaLocalTexto;
        }
      }
    }

    const altitudesLunaRef =
      altitudesLunaEnVisibles.length > 0
        ? altitudesLunaEnVisibles
        : altitudesLunaEnSobreCero;
    const { nivel: nivelRiesgoLunar, altitudLunaMediaPositiva } = calcularNivelRiesgoLunar(
      altitudesLunaRef,
      iluminacionFraccion
    );
    const riesgoLunarEtiqueta = formatearEtiquetaRiesgoLunar(nivelRiesgoLunar);

    const calidadConLuna = calcularCalidadCielo(0, escalaBortle, {
      iluminacion: iluminacionFraccion,
      altitudGrados: altitudLunaMediaPositiva,
      faseNombre: 'Luna',
    });

    const nelmEfectivaConLuna = Math.min(nelmBase, calidadConLuna.magnitudLimiteVisible);
    const magnitudLimiteEstimada = calcularMagnitudLimiteObservacion(
      aperturaSegura,
      nelmEfectivaConLuna
    );

    const ejeMayorArcmin =
      typeof obj.tamanoArcmin === 'string' && obj.tamanoArcmin.trim().length > 0
        ? extraerEjeMayorArcmin(obj.tamanoArcmin, 0)
        : 0;
    const penalizacionExtensionMag = calcularPenalizacionExtensionObjetoMag(
      ejeMayorArcmin > 0 ? ejeMayorArcmin : null,
      obj.tipo
    );

    const margenMagnitud = Number(
      (magnitudLimiteEstimada - (magnitudAparente + penalizacionExtensionMag)).toFixed(2)
    );

    const altitudMaximaRedondeada = Number(maxAltitudGeom.toFixed(1));
    const altHorizonteCulmRedondeada = Number(altHorizonteCulminacion.toFixed(1));

    let estado: EstadoObservabilidadReal;
    let motivoPrincipal: string;
    let observableEstaNoche: boolean;

    if (maxAltitudGeom <= 0) {
      estado = 'no_alcanza_horizonte';
      motivoPrincipal = `No supera el horizonte astronómico esta noche (máx. ${Math.round(altitudMaximaRedondeada)}°)`;
      observableEstaNoche = false;
      totalNoAlcanzaHorizonte += 1;
    } else if (puntosVisiblesLocal === 0) {
      estado = 'oculta_horizonte';
      motivoPrincipal = `Tapado por tu horizonte local (culmina a ${Math.round(altitudMaximaRedondeada)}° bajo obstáculo de ${Math.round(altHorizonteCulmRedondeada)}°)`;
      observableEstaNoche = false;
      totalBloqueadosHorizonte += 1;
    } else if (
      !horizonteDespejadoReal &&
      puntosSobreCero > puntosVisiblesLocal
    ) {
      estado = 'parcial_horizonte';
      observableEstaNoche = margenMagnitud >= 0;
      motivoPrincipal = observableEstaNoche
        ? `Visible parcialmente sobre tu horizonte (${ventanaInicioHora ?? '--:--'}–${ventanaFinHora ?? '--:--'})`
        : `Ventana parcial sobre tu horizonte y muy justo para el equipo (margen ${margenMagnitud.toFixed(1)} mag)`;
      totalParcialHorizonte += 1;
      totalBloqueadosHorizonte += 1;
    } else if (margenMagnitud < UMBRAL_MARGEN_MODERADA_MAG) {
      estado = 'reto_cielo_equipo';
      motivoPrincipal =
        aperturaSegura !== null
          ? `Al límite orientativo de ${aperturaSegura} mm en Bortle ${escalaBortle} (margen ${margenMagnitud.toFixed(1)} mag)`
          : `Al límite a simple vista en Bortle ${escalaBortle} (requiere óptica)`;
      observableEstaNoche = false;
      totalRetoApertura += 1;
    } else if (
      margenMagnitud >= UMBRAL_MARGEN_FACIL_MAG &&
      maxAltitudGeom >= UMBRAL_ALTITUD_FACIL_DEG &&
      nivelRiesgoLunar !== 'alto'
    ) {
      estado = 'facil';
      motivoPrincipal = `Buena altura (${Math.round(altitudMaximaRedondeada)}°) y holgura orientativa (+${margenMagnitud.toFixed(1)} mag)`;
      observableEstaNoche = true;
      totalFacilOModerada += 1;
    } else {
      estado = 'moderada';
      if (nivelRiesgoLunar === 'alto') {
        motivoPrincipal = `Alcanzable, pero con interferencia lunar alta (${Math.round(iluminacionPct)} %)`;
      } else if (maxAltitudGeom < UMBRAL_ALTITUD_FACIL_DEG) {
        motivoPrincipal = `Alcanzable, aunque culmina bajo (${Math.round(altitudMaximaRedondeada)}°)`;
      } else {
        motivoPrincipal = `Contraste moderado con el equipo y cielo actual (+${margenMagnitud.toFixed(1)} mag)`;
      }
      observableEstaNoche = true;
      totalFacilOModerada += 1;
    }

    if (observableEstaNoche) {
      totalObservablesNoche += 1;
    }

    evaluacionesPorId[idObjeto] = {
      id: idObjeto,
      catalogo,
      estado,
      etiquetaCorta: ETIQUETA_ESTADO_OBSERVABILIDAD[estado],
      motivoPrincipal,
      observableEstaNoche,
      altitudMaximaGrados: altitudMaximaRedondeada,
      altitudHorizonteEnCulminacionGrados: altHorizonteCulmRedondeada,
      horaCulminacion,
      ventanaInicioHora,
      ventanaFinHora,
      magnitudAparente,
      magnitudLimiteEstimada,
      margenMagnitud,
      penalizacionExtensionMag,
      riesgoLunarEtiqueta,
    };
  }

  const resumen: ResumenObservabilidadCatalogo = {
    catalogo,
    contexto: contextoNormalizado,
    modoEquipo,
    magnitudLimiteBase,
    totalCatalogo: objetos.length,
    totalObservablesNoche,
    totalFacilOModerada,
    totalRetoApertura,
    totalParcialHorizonte,
    totalBloqueadosHorizonte,
    totalNoAlcanzaHorizonte,
    evaluacionesPorId,
  };

  guardarEnCacheObservabilidad(claveInterna, resumen);
  return resumen;
}

/**
 * Determina si una evaluación individual satisface el filtro de observabilidad seleccionado.
 */
export function cumpleFiltroObservabilidad(
  evaluacion: EvaluacionObservabilidadObjeto | undefined,
  filtro: FiltroObservabilidadCatalogo
): boolean {
  if (filtro === 'todos') return true;
  if (!evaluacion) return false;

  switch (filtro) {
    case 'observables_noche':
      return evaluacion.observableEstaNoche;
    case 'facil_o_moderada':
      return evaluacion.estado === 'facil' || evaluacion.estado === 'moderada';
    case 'bloqueados_horizonte':
      return (
        evaluacion.estado === 'oculta_horizonte' ||
        evaluacion.estado === 'parcial_horizonte'
      );
    case 'reto_apertura':
      return evaluacion.estado === 'reto_cielo_equipo';
  }
}

/**
 * Selecciona de forma determinista el mejor lote de objetivos de catálogo para enviar
 * al Planificador o a la Hoja de Campo:
 * - Prioriza estado `'facil'` → `'moderada'` → `'parcial_horizonte'`.
 * - Desempata por mayor `altitudMaximaGrados` y luego por identificador en orden natural.
 * - Cuando `soloObservablesHoy` es `true` (por defecto), excluye objetos no observables.
 */
export function seleccionarLoteObservabilidad(
  idsFiltrados: ReadonlyArray<string>,
  evaluacionesPorId: Readonly<Record<string, EvaluacionObservabilidadObjeto>>,
  opciones?: OpcionesSeleccionLoteExplorar
): string[] {
  const maximoCrudo = opciones?.maximoObjetivos ?? MAX_OBJETIVOS_LOTE_EXPLORAR;
  if (!Number.isFinite(maximoCrudo) || maximoCrudo <= 0) {
    return [];
  }
  const maximo = Math.floor(maximoCrudo);
  const soloObservablesHoy = opciones?.soloObservablesHoy ?? true;

  const vistos = new Set<string>();
  const candidatos: Array<{ id: string; evaluacion: EvaluacionObservabilidadObjeto }> = [];

  for (const idCrudo of idsFiltrados) {
    const id = idCrudo.trim();
    if (id.length === 0 || vistos.has(id)) continue;
    vistos.add(id);

    const evaluacion = evaluacionesPorId[id];
    if (!evaluacion) continue;
    if (soloObservablesHoy && evaluacion.observableEstaNoche !== true) continue;

    candidatos.push({ id, evaluacion });
  }

  candidatos.sort((a, b) => {
    const prioA = PRIORIDAD_ESTADO_LOTE[a.evaluacion.estado] ?? 99;
    const prioB = PRIORIDAD_ESTADO_LOTE[b.evaluacion.estado] ?? 99;
    if (prioA !== prioB) return prioA - prioB;

    const altDiff = b.evaluacion.altitudMaximaGrados - a.evaluacion.altitudMaximaGrados;
    if (Math.abs(altDiff) > 1e-6) return altDiff;

    return a.id.localeCompare(b.id, 'es', { numeric: true, sensitivity: 'base' });
  });

  return candidatos.slice(0, maximo).map((item) => item.id);
}

/**
 * Formatea un mensaje conciso en español para avisos inline accesibles (`role="status"`).
 */
export function formatearMensajePuentePlan(
  resultado: Pick<
    ResultadoEnvioPuentePlan,
    'anadidos' | 'omitidosDuplicados' | 'omitidosPorTope' | 'totalCandidatos'
  >
): string {
  const { anadidos, omitidosDuplicados, omitidosPorTope, totalCandidatos } = resultado;

  if (totalCandidatos <= 0) {
    return 'No hay objetivos observables para añadir al plan.';
  }

  if (anadidos > 0) {
    const base =
      anadidos === 1
        ? '1 objetivo añadido al plan'
        : `${anadidos} objetivos añadidos al plan`;
    const detalles: string[] = [];

    if (omitidosDuplicados > 0) {
      detalles.push(
        omitidosDuplicados === 1
          ? '1 ya estaba en el plan'
          : `${omitidosDuplicados} ya estaban en el plan`
      );
    }
    if (omitidosPorTope > 0) {
      detalles.push(
        omitidosPorTope === 1
          ? '1 omitido por límite del plan'
          : `${omitidosPorTope} omitidos por límite del plan`
      );
    }

    return detalles.length > 0 ? `${base} (${detalles.join(' · ')}).` : `${base}.`;
  }

  if (omitidosDuplicados > 0 && omitidosPorTope === 0) {
    return omitidosDuplicados === 1
      ? 'El objetivo ya estaba en el plan.'
      : `Los ${omitidosDuplicados} objetivos ya estaban en el plan.`;
  }

  if (omitidosPorTope > 0 && omitidosDuplicados === 0) {
    return 'El planificador ha alcanzado su límite máximo de objetivos.';
  }

  if (omitidosDuplicados > 0 && omitidosPorTope > 0) {
    return `Sin nuevos objetivos añadidos (${omitidosDuplicados} ya en el plan · ${omitidosPorTope} por límite).`;
  }

  return 'No se añadieron objetivos al plan.';
}

import * as Astronomy from 'astronomy-engine';
import { IDENTIDAD_MARCA } from '../../data/marca';
import type {
  CategoriaAstroObjetivo,
  EscenarioComparacionInput,
  ModoComparacionPlan,
  NivelRiesgoLunarPlan,
  ResultadoComparacionNoches,
  ResumenEscenarioPlan,
  ResumenObjetivoComparado,
  ResumenVentanaPlanObjetivo,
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
} from '../exportarSesion';
import {
  calcularEfemeridesSolaresDia,
  normalizarZonaHoraria,
  obtenerFechaReferenciaDiaCivil,
} from '../lunarCalculations';
import {
  calcularIndiceObservacionNocturna,
  normalizarEscalaBortle,
} from './calidadCielo';
import {
  calcularCurvaAltitudNocturna,
  construirResumenVentanaPlan,
} from './curvaAltitud';
import { generarFirmaPerfilHorizonte } from './perfilHorizonte';

export type {
  EscenarioComparacionInput,
  ModoComparacionPlan,
  ResultadoComparacionNoches,
  ResumenEscenarioPlan,
  ResumenObjetivoComparado,
};

export interface ObjetivoComparacionPlanInput {
  id: string;
  codigo?: string;
  nombre: string;
  categoria: CategoriaAstroObjetivo;
  raHoras?: number;
  decGrados?: number;
}

export interface OpcionesComparacionNoches {
  /** Instante de referencia para evaluar la ventana meteorológica local de 48h (por defecto `new Date()`) */
  fechaReferenciaActual?: Date;
  /** Indica si existe pronóstico meteorológico en vivo para el escenario A dentro de 48h */
  tieneMeteoLocalA?: boolean;
  /** Indica si existe pronóstico meteorológico en vivo para el escenario B dentro de 48h */
  tieneMeteoLocalB?: boolean;
}

const VENTANA_METEO_HORAS = 48;
const UMBRAL_EMPATE_PUNTOS = 3;
const UMBRAL_EMPATE_OBJETIVO = 4;
const UMBRAL_COORD_IDENTICA = 1e-4;
const ALTITUD_REFERENCIA_OPTIMA_DEG = 70;

const PESO_COBERTURA_VENTANA = 0.35;
const PESO_OSCURIDAD_LUNAR_PLAN = 0.25;
const PESO_ALTITUD_MEDIA = 0.2;
const PESO_INDICE_CIELO = 0.2;

const PUNTOS_RIESGO_LUNAR: Readonly<Record<NivelRiesgoLunarPlan, number>> = {
  bajo: 100,
  moderado: 55,
  alto: 15,
};

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function normalizarClaveDiaInput(claveDiaCivil: string, zonaHoraria: string): string {
  const limpia = claveDiaCivil.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpia)) {
    return limpia;
  }
  const fechaRef = obtenerFechaReferenciaDiaCivil(limpia, zonaHoraria, 12);
  const y = String(fechaRef.getUTCFullYear()).padStart(4, '0');
  const m = String(fechaRef.getUTCMonth() + 1).padStart(2, '0');
  const d = String(fechaRef.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Desplaza una clave de día civil `YYYY-MM-DD` un número entero de días usando calendario UTC puro.
 */
export function desplazarClaveDiaCivil(claveDiaCivil: string, dias: number): string {
  const coincidencia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(claveDiaCivil.trim());
  const delta = Number.isFinite(dias) ? Math.trunc(dias) : 0;
  if (!coincidencia) {
    const base = new Date();
    const desplazada = new Date(
      Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + delta)
    );
    return desplazada.toISOString().slice(0, 10);
  }
  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);
  const desplazada = new Date(Date.UTC(anio, mes - 1, dia + delta));
  return desplazada.toISOString().slice(0, 10);
}

/**
 * Obtiene la sigla corta de zona horaria IANA (ej. `CET`, `CEST`, `EST`, `EDT`, `GMT-3`)
 * para la noche indicada, permitiendo distinguir husos horarios y cruces DST.
 */
export function obtenerSiglaZonaHorariaIANA(
  claveDiaCivil: string,
  zonaHorariaIana: string
): string {
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana);
  const fechaNoche = obtenerFechaReferenciaDiaCivil(claveDiaCivil, tzSegura, 23);
  try {
    const partes = new Intl.DateTimeFormat('es-ES', {
      timeZone: tzSegura,
      timeZoneName: 'short',
    }).formatToParts(fechaNoche);
    const zona = partes.find((p) => p.type === 'timeZoneName')?.value?.trim();
    return zona && zona.length > 0 ? zona : tzSegura;
  } catch {
    return tzSegura;
  }
}

function construirTituloObjetivo(objetivo: ObjetivoComparacionPlanInput): string {
  if (
    objetivo.codigo &&
    objetivo.codigo.trim().length > 0 &&
    objetivo.nombre.trim().toLowerCase() !== objetivo.codigo.trim().toLowerCase()
  ) {
    return `${objetivo.codigo.trim()} · ${objetivo.nombre.trim()}`;
  }
  return objetivo.nombre.trim() || objetivo.id;
}

function resolverAstroIdParaCurva(objetivo: ObjetivoComparacionPlanInput): string {
  const tieneCoords =
    typeof objetivo.raHoras === 'number' &&
    Number.isFinite(objetivo.raHoras) &&
    typeof objetivo.decGrados === 'number' &&
    Number.isFinite(objetivo.decGrados);
  if (tieneCoords || objetivo.categoria === 'planeta') {
    return objetivo.id;
  }
  return objetivo.id.replace(/^(?:messier|estrella)-/i, '');
}

function calcularIluminacionLunarNocturnaPct(
  claveDiaCivil: string,
  zonaHoraria: string
): number {
  const fechaNoche = obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHoraria, 23);
  try {
    const brillo = Astronomy.Illumination(Astronomy.Body.Moon, fechaNoche);
    const fraccion = acotar(brillo.phase_fraction, 0, 1);
    return Math.round(fraccion * 100);
  } catch {
    return 0;
  }
}

function evaluarNotaMeteorologia(
  claveDiaCivil: string,
  zonaHoraria: string,
  fechaReferenciaActual: Date,
  tieneMeteoLocal?: boolean
): string | null {
  const fechaNoche = obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHoraria, 22);
  const ahoraMs = Number.isNaN(fechaReferenciaActual.getTime())
    ? Date.now()
    : fechaReferenciaActual.getTime();
  const diferenciaHoras = Math.abs(fechaNoche.getTime() - ahoraMs) / 3_600_000;

  if (diferenciaHoras > VENTANA_METEO_HORAS) {
    return 'Fuera de la ventana meteorológica local de 48 h: comparativa basada en condiciones astronómicas offline.';
  }
  if (tieneMeteoLocal === false) {
    return 'Sin pronóstico meteorológico local disponible: comparativa basada en condiciones astronómicas offline.';
  }
  return null;
}

function detectarEscenariosIdenticos(
  a: EscenarioComparacionInput,
  zonaA: string,
  claveA: string,
  b: EscenarioComparacionInput,
  zonaB: string,
  claveB: string
): boolean {
  const bortleA = normalizarEscalaBortle(a.escalaBortle);
  const bortleB = normalizarEscalaBortle(b.escalaBortle);
  return (
    claveA === claveB &&
    zonaA === zonaB &&
    bortleA === bortleB &&
    generarFirmaPerfilHorizonte(a.perfilHorizonte) ===
      generarFirmaPerfilHorizonte(b.perfilHorizonte) &&
    Math.abs(a.latitud - b.latitud) < UMBRAL_COORD_IDENTICA &&
    Math.abs(a.longitud - b.longitud) < UMBRAL_COORD_IDENTICA
  );
}

interface EvaluacionEscenarioInterna {
  resumen: ResumenEscenarioPlan;
  resumenesPorId: Map<string, ResumenVentanaPlanObjetivo>;
  siglaZona: string;
  escalaBortle: number;
  factorLimitanteTexto: string;
}

function evaluarEscenario(
  escenario: EscenarioComparacionInput,
  objetivos: readonly ObjetivoComparacionPlanInput[],
  fechaReferenciaActual: Date,
  tieneMeteoLocal?: boolean
): EvaluacionEscenarioInterna {
  const zonaNormalizada = normalizarZonaHoraria(
    escenario.zonaHorariaIana,
    escenario.latitud,
    escenario.longitud
  );
  const claveNormalizada = normalizarClaveDiaInput(escenario.claveDiaCivil, zonaNormalizada);
  const escalaBortle = normalizarEscalaBortle(escenario.escalaBortle);
  const altitudSegura =
    typeof escenario.altitudMetros === 'number' && Number.isFinite(escenario.altitudMetros)
      ? acotar(escenario.altitudMetros, -500, 9000)
      : 0;

  const ubicacion: Ubicacion = {
    nombre: escenario.etiqueta.trim() || `Escenario ${escenario.id}`,
    latitud: escenario.latitud,
    longitud: escenario.longitud,
    altitud: altitudSegura,
    bortle: escalaBortle,
    timezone: zonaNormalizada,
  };

  const iluminacionLunarPct = calcularIluminacionLunarNocturnaPct(
    claveNormalizada,
    zonaNormalizada
  );
  const siglaZona = obtenerSiglaZonaHorariaIANA(claveNormalizada, zonaNormalizada);
  const resumenesPorId = new Map<string, ResumenVentanaPlanObjetivo>();

  let tieneVentanaAstronomica = false;
  let sumaAltitudesMaximas = 0;
  let objetivosConVentanaOptima = 0;
  let sumaPuntosRiesgoLunar = 0;

  for (const obj of objetivos) {
    const titulo = construirTituloObjetivo(obj);
    const curva = calcularCurvaAltitudNocturna({
      astroId: resolverAstroIdParaCurva(obj),
      nombreAstro: titulo,
      categoria: obj.categoria,
      raHoras: obj.raHoras,
      decGrados: obj.decGrados,
      ubicacion,
      claveDiaCivil: claveNormalizada,
      perfilHorizonte: escenario.perfilHorizonte,
    });

    if (!tieneVentanaAstronomica && curva.puntos.some((p) => p.esNocheAstronomica)) {
      tieneVentanaAstronomica = true;
    }

    const resumenVentana = construirResumenVentanaPlan({
      id: obj.id,
      nombre: titulo,
      tipoEtiqueta: ETIQUETA_CATEGORIA_OBJETIVO[obj.categoria],
      curva,
      timezone: zonaNormalizada,
    });

    resumenesPorId.set(obj.id, resumenVentana);

    const altSegura = Number.isFinite(resumenVentana.altitudMaximaGrados)
      ? resumenVentana.altitudMaximaGrados
      : 0;
    sumaAltitudesMaximas += altSegura;
    sumaPuntosRiesgoLunar += PUNTOS_RIESGO_LUNAR[resumenVentana.riesgoLunar];

    if (resumenVentana.horaInicioOptima !== null && resumenVentana.horaFinOptima !== null) {
      objetivosConVentanaOptima += 1;
    }
  }

  if (objetivos.length === 0) {
    const fechaMediodia = obtenerFechaReferenciaDiaCivil(claveNormalizada, zonaNormalizada, 12);
    const efemeridesSol = calcularEfemeridesSolaresDia(
      fechaMediodia,
      {
        latitude: ubicacion.latitud,
        longitude: ubicacion.longitud,
        timezone: zonaNormalizada,
        name: ubicacion.nombre,
      },
      altitudSegura
    );
    tieneVentanaAstronomica =
      efemeridesSol !== null &&
      (efemeridesSol.esNochePolar ||
        efemeridesSol.crepusculoAstronomicoInicio !== null ||
        efemeridesSol.crepusculoAstronomicoFin !== null);
  }

  const totalObjetivos = objetivos.length;
  const altitudMediaMaximaGrados =
    totalObjetivos > 0
      ? Number((sumaAltitudesMaximas / totalObjetivos).toFixed(1))
      : 0;

  // Reutiliza SSOT calidadCielo.ts sin inventar nubes ni seeing (nubosidadPorcentaje: null)
  const indiceCielo = calcularIndiceObservacionNocturna({
    escalaBortle,
    nubosidadPorcentaje: null,
    iluminacionLunarPorcentaje: iluminacionLunarPct,
    tieneVentanaAstronomica,
  });

  let puntuacionBruta: number;
  if (totalObjetivos > 0) {
    const puntosCobertura = (objetivosConVentanaOptima / totalObjetivos) * 100;
    const mediaRiesgoLunar = sumaPuntosRiesgoLunar / totalObjetivos;
    const puntosOscuridadLunar =
      (100 - iluminacionLunarPct) * 0.5 + mediaRiesgoLunar * 0.5;
    const puntosAltitud = acotar(
      (Math.max(0, altitudMediaMaximaGrados) / ALTITUD_REFERENCIA_OPTIMA_DEG) * 100,
      0,
      100
    );

    puntuacionBruta =
      puntosCobertura * PESO_COBERTURA_VENTANA +
      puntosOscuridadLunar * PESO_OSCURIDAD_LUNAR_PLAN +
      puntosAltitud * PESO_ALTITUD_MEDIA +
      indiceCielo.puntuacion * PESO_INDICE_CIELO;
  } else {
    puntuacionBruta =
      indiceCielo.puntuacion * 0.6 + (100 - iluminacionLunarPct) * 0.4;
  }

  const puntuacionPlan = Math.round(acotar(puntuacionBruta, 0, 100));
  const notaMeteorologia = evaluarNotaMeteorologia(
    claveNormalizada,
    zonaNormalizada,
    fechaReferenciaActual,
    tieneMeteoLocal
  );

  return {
    resumen: {
      id: escenario.id,
      etiqueta: ubicacion.nombre,
      claveDiaCivil: claveNormalizada,
      zonaHorariaIana: zonaNormalizada,
      iluminacionLunarPct,
      objetivosConVentanaOptima,
      totalObjetivos,
      altitudMediaMaximaGrados,
      puntuacionPlan,
      notaMeteorologia,
    },
    resumenesPorId,
    siglaZona,
    escalaBortle,
    factorLimitanteTexto: indiceCielo.factorLimitanteTexto,
  };
}

function formatearVentanaObjetivo(
  resumen: ResumenVentanaPlanObjetivo | undefined,
  siglaZona: string,
  incluirSiglaZona: boolean
): string | null {
  if (!resumen || !resumen.horaInicioOptima || !resumen.horaFinOptima) {
    return null;
  }
  const rango = `${resumen.horaInicioOptima}–${resumen.horaFinOptima}`;
  return incluirSiglaZona ? `${rango} ${siglaZona}` : rango;
}

function resolverGanadorObjetivo(
  resA: ResumenVentanaPlanObjetivo,
  resB: ResumenVentanaPlanObjetivo,
  escenariosIdenticos: boolean
): 'A' | 'B' | 'empate' {
  if (escenariosIdenticos) return 'empate';

  const tieneVentanaA = resA.horaInicioOptima !== null && resA.horaFinOptima !== null;
  const tieneVentanaB = resB.horaInicioOptima !== null && resB.horaFinOptima !== null;

  if (tieneVentanaA && !tieneVentanaB) return 'A';
  if (!tieneVentanaA && tieneVentanaB) return 'B';

  if (!tieneVentanaA && !tieneVentanaB) {
    const diffAlt = resB.altitudMaximaGrados - resA.altitudMaximaGrados;
    if (Math.abs(diffAlt) < 3 || Math.max(resA.altitudMaximaGrados, resB.altitudMaximaGrados) <= 0) {
      return 'empate';
    }
    return diffAlt > 0 ? 'B' : 'A';
  }

  const puntajeA =
    Math.max(0, resA.altitudMaximaGrados) * 0.5 +
    (resA.anchoBarraPct ?? 0) * 0.35 +
    PUNTOS_RIESGO_LUNAR[resA.riesgoLunar] * 0.4;
  const puntajeB =
    Math.max(0, resB.altitudMaximaGrados) * 0.5 +
    (resB.anchoBarraPct ?? 0) * 0.35 +
    PUNTOS_RIESGO_LUNAR[resB.riesgoLunar] * 0.4;

  if (Math.abs(puntajeB - puntajeA) < UMBRAL_EMPATE_OBJETIVO) {
    return 'empate';
  }
  return puntajeB > puntajeA ? 'B' : 'A';
}

function construirMotivoRecomendacion(
  recomendado: 'A' | 'B' | 'empate',
  escenariosIdenticos: boolean,
  evalA: EvaluacionEscenarioInterna,
  evalB: EvaluacionEscenarioInterna
): string {
  if (escenariosIdenticos) {
    return 'Ambos escenarios son idénticos.';
  }

  const a = evalA.resumen;
  const b = evalB.resumen;

  if (recomendado === 'empate') {
    return `Empate técnico entre ${a.etiqueta} (${a.puntuacionPlan}/100) y ${b.etiqueta} (${b.puntuacionPlan}/100): condiciones astronómicas muy similares.`;
  }

  const ganador = recomendado === 'A' ? evalA : evalB;
  const perdedor = recomendado === 'A' ? evalB : evalA;
  const razones: string[] = [];

  if (ganador.resumen.objetivosConVentanaOptima > perdedor.resumen.objetivosConVentanaOptima) {
    razones.push(
      `más objetivos con ventana óptima (${ganador.resumen.objetivosConVentanaOptima} frente a ${perdedor.resumen.objetivosConVentanaOptima})`
    );
  }
  if (ganador.resumen.iluminacionLunarPct + 8 <= perdedor.resumen.iluminacionLunarPct) {
    razones.push(
      `menor brillo lunar (${ganador.resumen.iluminacionLunarPct}% frente a ${perdedor.resumen.iluminacionLunarPct}%)`
    );
  }
  if (
    ganador.resumen.totalObjetivos > 0 &&
    ganador.resumen.altitudMediaMaximaGrados >= perdedor.resumen.altitudMediaMaximaGrados + 4
  ) {
    razones.push(
      `mayor altitud máxima media (${ganador.resumen.altitudMediaMaximaGrados.toFixed(1)}° frente a ${perdedor.resumen.altitudMediaMaximaGrados.toFixed(1)}°)`
    );
  }
  if (ganador.escalaBortle < perdedor.escalaBortle) {
    razones.push(
      `cielo más oscuro (Bortle ${ganador.escalaBortle} frente a Bortle ${perdedor.escalaBortle})`
    );
  }

  const detalle =
    razones.length > 0
      ? razones.join(', ')
      : `mejor equilibrio astronómico global (${ganador.factorLimitanteTexto.toLowerCase()})`;

  return `Se recomienda Escenario ${recomendado} (${ganador.resumen.etiqueta}, ${ganador.resumen.puntuacionPlan}/100): ${detalle}.`;
}

/**
 * Compara dos escenarios de observación (dos noches distintas o dos observatorios distintos)
 * reutilizando de forma estricta `curvaAltitud.ts` (con su caché LRU por `claveDiaCivil`),
 * `calidadCielo.ts` y `astronomy-engine`.
 *
 * Depende exclusivamente de `(claveDiaCivil, latitud, longitud, zonaHorariaIana, objetivos)`
 * y nunca del reloj por segundo del Time-Lapse.
 */
export function compararEscenariosPlan(
  modo: ModoComparacionPlan,
  escenarioA: EscenarioComparacionInput,
  escenarioB: EscenarioComparacionInput,
  objetivos: readonly ObjetivoComparacionPlanInput[],
  opciones?: OpcionesComparacionNoches
): ResultadoComparacionNoches {
  const fechaRefActual =
    opciones?.fechaReferenciaActual instanceof Date &&
    !Number.isNaN(opciones.fechaReferenciaActual.getTime())
      ? opciones.fechaReferenciaActual
      : new Date();

  const zonaA = normalizarZonaHoraria(
    escenarioA.zonaHorariaIana,
    escenarioA.latitud,
    escenarioA.longitud
  );
  const zonaB = normalizarZonaHoraria(
    escenarioB.zonaHorariaIana,
    escenarioB.latitud,
    escenarioB.longitud
  );
  const claveA = normalizarClaveDiaInput(escenarioA.claveDiaCivil, zonaA);
  const claveB = normalizarClaveDiaInput(escenarioB.claveDiaCivil, zonaB);

  const escenariosIdenticos = detectarEscenariosIdenticos(
    escenarioA,
    zonaA,
    claveA,
    escenarioB,
    zonaB,
    claveB
  );

  const evalA = evaluarEscenario(
    escenarioA,
    objetivos,
    fechaRefActual,
    opciones?.tieneMeteoLocalA
  );
  const evalB = evaluarEscenario(
    escenarioB,
    objetivos,
    fechaRefActual,
    opciones?.tieneMeteoLocalB
  );

  const incluirSiglaZona =
    evalA.resumen.zonaHorariaIana !== evalB.resumen.zonaHorariaIana ||
    evalA.siglaZona !== evalB.siglaZona;

  const objetivosComparados: ResumenObjetivoComparado[] = objetivos.map((obj) => {
    const resA = evalA.resumenesPorId.get(obj.id);
    const resB = evalB.resumenesPorId.get(obj.id);
    const nombre = construirTituloObjetivo(obj);

    const altA = resA && Number.isFinite(resA.altitudMaximaGrados) ? resA.altitudMaximaGrados : 0;
    const altB = resB && Number.isFinite(resB.altitudMaximaGrados) ? resB.altitudMaximaGrados : 0;
    const deltaAltitudGrados = escenariosIdenticos
      ? 0
      : Number((altB - altA).toFixed(1));

    const ganador =
      resA && resB
        ? resolverGanadorObjetivo(resA, resB, escenariosIdenticos)
        : 'empate';

    return {
      id: obj.id,
      nombre,
      altitudMaximaA: altA,
      altitudMaximaB: altB,
      deltaAltitudGrados,
      ventanaOptimaA: formatearVentanaObjetivo(resA, evalA.siglaZona, incluirSiglaZona),
      ventanaOptimaB: formatearVentanaObjetivo(resB, evalB.siglaZona, incluirSiglaZona),
      riesgoLunarA: resA?.riesgoLunar ?? 'bajo',
      riesgoLunarB: resB?.riesgoLunar ?? 'bajo',
      inicioBarraPctA: resA?.inicioBarraPct ?? null,
      anchoBarraPctA: resA?.anchoBarraPct ?? null,
      inicioBarraPctB: resB?.inicioBarraPct ?? null,
      anchoBarraPctB: resB?.anchoBarraPct ?? null,
      ganador,
    };
  });

  const diferenciaPuntos = evalB.resumen.puntuacionPlan - evalA.resumen.puntuacionPlan;
  let recomendado: 'A' | 'B' | 'empate';
  if (escenariosIdenticos || Math.abs(diferenciaPuntos) < UMBRAL_EMPATE_PUNTOS) {
    recomendado = 'empate';
  } else {
    recomendado = diferenciaPuntos > 0 ? 'B' : 'A';
  }

  const motivoRecomendacion = construirMotivoRecomendacion(
    recomendado,
    escenariosIdenticos,
    evalA,
    evalB
  );

  return {
    modo,
    escenarioA: evalA.resumen,
    escenarioB: evalB.resumen,
    objetivos: objetivosComparados,
    recomendado,
    motivoRecomendacion,
  };
}

export function formatearDeltaAltitud(delta: number): string {
  if (!Number.isFinite(delta) || Math.abs(delta) < 0.05) return '0°';
  const redondeado = Number(delta.toFixed(1));
  return redondeado > 0 ? `+${redondeado}°` : `${redondeado}°`;
}

/**
 * Formatea el resultado completo de la comparativa en Markdown limpio para exportar
 * de forma independiente o anexar a la hoja de observación nocturna.
 */
export function formatearComparativaMarkdown(
  resultado: ResultadoComparacionNoches
): string {
  const { modo, escenarioA: a, escenarioB: b, objetivos, recomendado, motivoRecomendacion } =
    resultado;
  const etiquetaModo = modo === 'dos_noches' ? 'Dos noches' : 'Dos observatorios';
  const siglaA = obtenerSiglaZonaHorariaIANA(a.claveDiaCivil, a.zonaHorariaIana);
  const siglaB = obtenerSiglaZonaHorariaIANA(b.claveDiaCivil, b.zonaHorariaIana);
  const textoRecomendado =
    recomendado === 'empate'
      ? 'Empate'
      : `Escenario ${recomendado} (${recomendado === 'A' ? a.etiqueta : b.etiqueta})`;

  const lineas: string[] = [
    `# Comparativa de Planificación Nocturna — ${IDENTIDAD_MARCA.nombreVisible}`,
    '',
    `- **Modo:** ${etiquetaModo}`,
    `- **Recomendación:** ${textoRecomendado}`,
    `- **Veredicto:** ${motivoRecomendacion}`,
    '',
    '## Resumen de escenarios',
    '',
    '| Métrica | Escenario A | Escenario B |',
    '| --- | --- | --- |',
    `| Etiqueta | ${escaparCeldaMarkdown(a.etiqueta)} | ${escaparCeldaMarkdown(b.etiqueta)} |`,
    `| Fecha civil | ${a.claveDiaCivil} (${siglaA}) | ${b.claveDiaCivil} (${siglaB}) |`,
    `| Zona horaria IANA | ${escaparCeldaMarkdown(a.zonaHorariaIana)} | ${escaparCeldaMarkdown(b.zonaHorariaIana)} |`,
    `| Puntuación del plan | ${a.puntuacionPlan} / 100 | ${b.puntuacionPlan} / 100 |`,
    `| Iluminación lunar | ${a.iluminacionLunarPct}% | ${b.iluminacionLunarPct}% |`,
    `| Objetivos con ventana óptima | ${a.objetivosConVentanaOptima} / ${a.totalObjetivos} | ${b.objetivosConVentanaOptima} / ${b.totalObjetivos} |`,
    `| Altitud media máxima | ${a.altitudMediaMaximaGrados.toFixed(1)}° | ${b.altitudMediaMaximaGrados.toFixed(1)}° |`,
    '',
  ];

  if (a.notaMeteorologia || b.notaMeteorologia) {
    lineas.push('### Notas meteorológicas', '');
    if (a.notaMeteorologia) {
      lineas.push(`- **Escenario A:** ${a.notaMeteorologia}`);
    }
    if (b.notaMeteorologia) {
      lineas.push(`- **Escenario B:** ${b.notaMeteorologia}`);
    }
    lineas.push('');
  }

  if (objetivos.length === 0) {
    lineas.push('_No hay objetivos añadidos al plan para comparar._', '');
    return lineas.join('\n');
  }

  lineas.push(
    '## Comparativa por objetivo',
    '',
    '| Objetivo | Ventana óptima A | Ventana óptima B | Alt. máx. A | Alt. máx. B | Δ Altitud (B−A) | Riesgo lunar (A / B) | Ventaja |',
    '| --- | --- | --- | ---: | ---: | ---: | --- | --- |'
  );

  for (const obj of objetivos) {
    const ventanaA = obj.ventanaOptimaA ?? 'Sin ventana óptima';
    const ventanaB = obj.ventanaOptimaB ?? 'Sin ventana óptima';
    const ventaja = obj.ganador === 'empate' ? 'Empate' : `Escenario ${obj.ganador}`;
    lineas.push(
      `| ${escaparCeldaMarkdown(obj.nombre)} | ${escaparCeldaMarkdown(ventanaA)} | ${escaparCeldaMarkdown(ventanaB)} | ${obj.altitudMaximaA.toFixed(1)}° | ${obj.altitudMaximaB.toFixed(1)}° | ${formatearDeltaAltitud(obj.deltaAltitudGrados)} | ${formatearEtiquetaRiesgoLunar(obj.riesgoLunarA)} / ${formatearEtiquetaRiesgoLunar(obj.riesgoLunarB)} | ${ventaja} |`
    );
  }

  lineas.push('');
  return lineas.join('\n');
}

/**
 * Descarga la comparativa como archivo Markdown (`.md`) mediante el helper SSOT `descargarArchivoTextoLocal`.
 */
export function descargarComparativaMarkdown(
  resultado: ResultadoComparacionNoches
): boolean {
  const contenido = formatearComparativaMarkdown(resultado);
  const sufijoModo = resultado.modo === 'dos_noches' ? 'noches' : 'observatorios';
  const segA = sanitizarSegmentoNombreArchivo(resultado.escenarioA.claveDiaCivil, 'escenario-a');
  const segB = sanitizarSegmentoNombreArchivo(
    resultado.modo === 'dos_noches'
      ? resultado.escenarioB.claveDiaCivil
      : resultado.escenarioB.etiqueta,
    'escenario-b'
  );
  return descargarArchivoTextoLocal(
    contenido,
    `comparativa-${sufijoModo}-${segA}-vs-${segB}.md`,
    'text/markdown;charset=utf-8'
  );
}

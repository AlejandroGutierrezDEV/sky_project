import { CONSTELACIONES_IAU } from '../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../data/ngcIcCurado';
import type {
  CatalogoObservabilidad,
  CeldaMapaCalorCuaderno,
  EstadoCoberturaConstelacion,
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
  NivelActividadDiaMapaCalor,
  ObjetoMessier,
  ObjetoNgcIcCurado,
  ParametrosAnaliticaCuaderno,
  ParametrosSugerenciasPendientesHoy,
  PuntoEvolucionSeeing,
  RegistroObservacion,
  ResumenAnaliticaCuaderno,
  ResumenAtlasConstelaciones,
  ResumenConstelacionUnificado,
  ResumenRachasCuaderno,
  ResumenUsoEquipoCuaderno,
  SugerenciaPendienteHoy,
} from '../types/astronomy';
import { desplazarClaveDiaCivil } from './astronomia/comparadorNoches';
import {
  extraerIdsMessierObservados,
  formatearEtiquetaTipoMessier,
  normalizarIdMessier,
} from './astronomia/maratonMessier';
import {
  extraerIdsNgcIcObservados,
  formatearEtiquetaTipoNgcIc,
  normalizarIdNgcIc,
} from './astronomia/progresoNgcIc';
import { calcularDiasCivilesEntre } from './astronomia/proximosHitos';
import {
  normalizarTextoBusqueda,
  obtenerClaveDiaRegistroEnZona,
} from './filtrosCuaderno';
import {
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
} from './lunarCalculations';

export const DIAS_MAPA_CALOR_VENTANA = 365;
export const MAX_PUNTOS_EVOLUCION_SEEING = 24;
export const MAX_EQUIPOS_VISIBLES = 8;
export const MAX_SUGERENCIAS_PENDIENTES_HOY = 6;

const LIMITE_MIN_SUGERENCIAS = 1;
const LIMITE_MAX_SUGERENCIAS = 12;
const ETIQUETA_EQUIPO_SIN_ESPECIFICAR = 'Sin especificar';
const CLAVE_EQUIPO_SIN_ESPECIFICAR = 'sin especificar';
const ETIQUETA_OTROS_EQUIPOS = 'Otros equipos';
const CLAVE_OTROS_EQUIPOS = 'otros equipos';

const PATRON_CLAVE_DIA_CIVIL = /^(\d{4})-(\d{2})-(\d{2})$/;
const PATRON_ID_CATALOGO_NATURAL = /^(M|NGC|IC)\s*0*(\d+)$/i;

const FORMATEADOR_FECHA_CORTA_UTC = new Intl.DateTimeFormat('es-ES', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});

const PRIORIDAD_PREFIJO_CATALOGO: Readonly<Record<string, number>> = {
  M: 0,
  NGC: 1,
  IC: 2,
};

const PUNTOS_BASE_ESTADO_OBSERVABILIDAD: Readonly<Record<EstadoObservabilidadReal, number>> = {
  facil: 300,
  moderada: 200,
  parcial_horizonte: 100,
  reto_cielo_equipo: 40,
  oculta_horizonte: 0,
  no_alcanza_horizonte: 0,
  sin_datos: 0,
};

const ETIQUETA_ESTADO_SUGERENCIA: Readonly<Record<EstadoObservabilidadReal, string>> = {
  facil: 'Fácil esta noche',
  moderada: 'Moderada',
  parcial_horizonte: 'Parcial sobre horizonte',
  reto_cielo_equipo: 'Reto',
  oculta_horizonte: 'Bloqueado por horizonte',
  no_alcanza_horizonte: 'Bajo horizonte',
  sin_datos: 'Sin datos',
};

interface PartesClaveDiaCivil {
  readonly clave: string;
  readonly anio: number;
  readonly mes: number;
  readonly dia: number;
}

interface AcumuladorDiaCuaderno {
  totalRegistros: number;
  sumaSeeing: number;
  cuentaSeeingValido: number;
  astrosUnicos: Set<string>;
}

interface AcumuladorEquipoCuaderno {
  readonly claveNormalizada: string;
  readonly esSinEspecificar: boolean;
  registros: number;
  noches: Set<string>;
  sumaSeeing: number;
  cuentaSeeingValido: number;
  etiquetasConteo: Map<string, number>;
}

interface AcumuladorConstelacionAtlas {
  readonly codigoIau: string;
  readonly nombre: string;
  messierTotal: number;
  messierObservados: number;
  ngcIcTotal: number;
  ngcIcObservados: number;
  idsPendientes: string[];
}

const INDICE_CONSTELACION_IAU: ReadonlyMap<string, string> = (() => {
  const mapa = new Map<string, string>();
  for (const constelacion of CONSTELACIONES_IAU) {
    const codigo = constelacion.codigo.trim().toUpperCase();
    mapa.set(normalizarTextoBusqueda(codigo), codigo);
    mapa.set(normalizarTextoBusqueda(constelacion.nombreEs), codigo);
    mapa.set(normalizarTextoBusqueda(constelacion.nombreLatin), codigo);
  }
  // Alias históricos IAU para Serpens (Caput / Cauda)
  mapa.set('ser1', 'SER');
  mapa.set('ser2', 'SER');
  mapa.set('serpens caput', 'SER');
  mapa.set('serpens cauda', 'SER');
  return mapa;
})();

const MAPA_MESSIER_POR_ID: ReadonlyMap<string, ObjetoMessier> = new Map(
  CATALOGO_MESSIER.map((objeto) => [
    normalizarIdMessier(objeto.id) ?? objeto.id.trim().toUpperCase(),
    objeto,
  ])
);

const MAPA_NGC_IC_POR_ID_CANONICO: ReadonlyMap<string, ObjetoNgcIcCurado> = new Map(
  CATALOGO_NGC_IC_CURADO.map((objeto) => [obtenerIdCanonicoNgcIc(objeto), objeto])
);

function obtenerIdCanonicoNgcIc(objeto: ObjetoNgcIcCurado): string {
  return (
    normalizarIdNgcIc(objeto.designacion) ??
    normalizarIdNgcIc(objeto.id) ??
    objeto.designacion.trim().toUpperCase()
  );
}

function parsearClaveDiaCivilValida(clave: string): PartesClaveDiaCivil | null {
  if (typeof clave !== 'string') return null;
  const limpia = clave.trim();
  const coincidencia = PATRON_CLAVE_DIA_CIVIL.exec(limpia);
  if (!coincidencia) return null;

  const anio = Number(coincidencia[1]);
  const mes = Number(coincidencia[2]);
  const dia = Number(coincidencia[3]);

  if (
    !Number.isInteger(anio) ||
    !Number.isInteger(mes) ||
    !Number.isInteger(dia) ||
    anio < 1900 ||
    anio > 2200 ||
    mes < 1 ||
    mes > 12 ||
    dia < 1 ||
    dia > 31
  ) {
    return null;
  }

  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    Number.isNaN(fechaUtc.getTime()) ||
    fechaUtc.getUTCFullYear() !== anio ||
    fechaUtc.getUTCMonth() !== mes - 1 ||
    fechaUtc.getUTCDate() !== dia
  ) {
    return null;
  }

  return { clave: limpia, anio, mes, dia };
}

function calcularDiaSemanaIndiceUtc(partes: PartesClaveDiaCivil): number {
  const diaUtc = new Date(Date.UTC(partes.anio, partes.mes - 1, partes.dia)).getUTCDay();
  return (diaUtc + 6) % 7;
}

function formatearEtiquetaFechaCortaDesdePartes(partes: PartesClaveDiaCivil): string {
  return FORMATEADOR_FECHA_CORTA_UTC.format(
    new Date(Date.UTC(partes.anio, partes.mes - 1, partes.dia))
  );
}

function extraerSeeingValido(valor: unknown): number | null {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) return null;
  if (valor < 1 || valor > 5) return null;
  return valor;
}

function redondearDosDecimales(valor: number): number {
  return Number(valor.toFixed(2));
}

function calcularPorcentajeEntero(observados: number, total: number): number {
  if (!Number.isFinite(observados) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((observados / total) * 100)));
}

function calcularPorcentajeDecimal1(parte: number, total: number): number {
  if (!Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Number(((parte / total) * 100).toFixed(1))));
}

function clasificarNivelActividadMapaCalor(totalRegistros: number): NivelActividadDiaMapaCalor {
  if (totalRegistros <= 0) return 0;
  if (totalRegistros === 1) return 1;
  if (totalRegistros <= 3) return 2;
  if (totalRegistros <= 5) return 3;
  return 4;
}

function resolverClaveDiaRegistroSeguro(
  registro: RegistroObservacion,
  zonaHorariaIana: string
): PartesClaveDiaCivil | null {
  if (!registro || typeof registro !== 'object') return null;

  // Si hay timestamp ISO explícito pero corrupto, descartar el registro de la analítica temporal
  if (typeof registro.fechaIso === 'string' && registro.fechaIso.trim().length > 0) {
    const instante = new Date(registro.fechaIso);
    if (Number.isNaN(instante.getTime())) {
      return null;
    }
  }

  const clave = obtenerClaveDiaRegistroEnZona(registro, zonaHorariaIana);
  if (!clave) return null;
  return parsearClaveDiaCivilValida(clave);
}

function extraerClaveAstroRegistro(registro: RegistroObservacion): string {
  const fuente =
    typeof registro.astroId === 'string' && registro.astroId.trim().length > 0
      ? registro.astroId
      : typeof registro.nombreAstro === 'string'
        ? registro.nombreAstro
        : '';
  return normalizarTextoBusqueda(fuente);
}

function resolverCodigoConstelacionIau(entrada: string): string | null {
  if (typeof entrada !== 'string') return null;
  const normalizada = normalizarTextoBusqueda(entrada).replace(/\s+/g, ' ');
  if (normalizada.length === 0) return null;
  return INDICE_CONSTELACION_IAU.get(normalizada) ?? null;
}

function compararIdCatalogoNatural(a: string, b: string): number {
  const matchA = PATRON_ID_CATALOGO_NATURAL.exec(a.trim());
  const matchB = PATRON_ID_CATALOGO_NATURAL.exec(b.trim());

  if (matchA && matchB) {
    const prefijoA = PRIORIDAD_PREFIJO_CATALOGO[matchA[1].toUpperCase()] ?? 99;
    const prefijoB = PRIORIDAD_PREFIJO_CATALOGO[matchB[1].toUpperCase()] ?? 99;
    if (prefijoA !== prefijoB) return prefijoA - prefijoB;

    const numeroA = Number.parseInt(matchA[2], 10);
    const numeroB = Number.parseInt(matchB[2], 10);
    if (numeroA !== numeroB) return numeroA - numeroB;
  }

  return a.localeCompare(b, 'es');
}

function elegirEtiquetaMasFrecuente(etiquetasConteo: ReadonlyMap<string, number>): string {
  let mejorEtiqueta = ETIQUETA_EQUIPO_SIN_ESPECIFICAR;
  let mejorConteo = -1;

  for (const [etiqueta, conteo] of etiquetasConteo.entries()) {
    if (
      conteo > mejorConteo ||
      (conteo === mejorConteo && etiqueta.localeCompare(mejorEtiqueta, 'es') < 0)
    ) {
      mejorEtiqueta = etiqueta;
      mejorConteo = conteo;
    }
  }

  return mejorEtiqueta;
}

function construirUsoEquipos(
  acumuladoresEquipos: ReadonlyMap<string, AcumuladorEquipoCuaderno>,
  totalRegistrosValidos: number
): ResumenUsoEquipoCuaderno[] {
  if (totalRegistrosValidos <= 0 || acumuladoresEquipos.size === 0) {
    return [];
  }

  const ordenados = Array.from(acumuladoresEquipos.values())
    .map((acum) => ({
      acum,
      etiqueta: acum.esSinEspecificar
        ? ETIQUETA_EQUIPO_SIN_ESPECIFICAR
        : elegirEtiquetaMasFrecuente(acum.etiquetasConteo),
    }))
    .sort((a, b) => {
      if (b.acum.registros !== a.acum.registros) {
        return b.acum.registros - a.acum.registros;
      }
      return a.etiqueta.localeCompare(b.etiqueta, 'es');
    });

  const convertirAResumen = (entrada: {
    acum: AcumuladorEquipoCuaderno;
    etiqueta: string;
  }): ResumenUsoEquipoCuaderno => ({
    equipoEtiqueta: entrada.etiqueta,
    claveNormalizada: entrada.acum.claveNormalizada,
    registros: entrada.acum.registros,
    nochesDistintas: entrada.acum.noches.size,
    seeingMedio:
      entrada.acum.cuentaSeeingValido > 0
        ? redondearDosDecimales(entrada.acum.sumaSeeing / entrada.acum.cuentaSeeingValido)
        : null,
    porcentajeRegistros: calcularPorcentajeDecimal1(
      entrada.acum.registros,
      totalRegistrosValidos
    ),
    esSinEspecificar: entrada.acum.esSinEspecificar,
  });

  if (ordenados.length <= MAX_EQUIPOS_VISIBLES) {
    return ordenados.map(convertirAResumen);
  }

  const visibles = ordenados.slice(0, MAX_EQUIPOS_VISIBLES - 1).map(convertirAResumen);
  const colaAgrupada = ordenados.slice(MAX_EQUIPOS_VISIBLES - 1);

  let registrosOtros = 0;
  let sumaSeeingOtros = 0;
  let cuentaSeeingOtros = 0;
  const nochesOtros = new Set<string>();

  for (const item of colaAgrupada) {
    registrosOtros += item.acum.registros;
    sumaSeeingOtros += item.acum.sumaSeeing;
    cuentaSeeingOtros += item.acum.cuentaSeeingValido;
    for (const noche of item.acum.noches) {
      nochesOtros.add(noche);
    }
  }

  visibles.push({
    equipoEtiqueta: ETIQUETA_OTROS_EQUIPOS,
    claveNormalizada: CLAVE_OTROS_EQUIPOS,
    registros: registrosOtros,
    nochesDistintas: nochesOtros.size,
    seeingMedio:
      cuentaSeeingOtros > 0
        ? redondearDosDecimales(sumaSeeingOtros / cuentaSeeingOtros)
        : null,
    porcentajeRegistros: calcularPorcentajeDecimal1(registrosOtros, totalRegistrosValidos),
    esSinEspecificar: false,
  });

  return visibles;
}

function construirRachasCuaderno(
  clavesNochesHistoricas: readonly string[],
  claveDiaCivilReferencia: string,
  fechaInicioPeriodo: string,
  fechaFinPeriodo: string,
  totalNochesActivasPeriodo: number
): ResumenRachasCuaderno {
  if (clavesNochesHistoricas.length === 0) {
    return {
      rachaActualNoches: 0,
      mejorRachaNoches: 0,
      totalNochesActivasPeriodo,
      fechaInicioPeriodo,
      fechaFinPeriodo,
      ultimaNocheClave: null,
    };
  }

  let mejorRachaNoches = 1;
  let rachaActualRecorrido = 1;

  for (let i = 1; i < clavesNochesHistoricas.length; i += 1) {
    const diferencia = calcularDiasCivilesEntre(
      clavesNochesHistoricas[i - 1],
      clavesNochesHistoricas[i]
    );
    if (diferencia === 1) {
      rachaActualRecorrido += 1;
      if (rachaActualRecorrido > mejorRachaNoches) {
        mejorRachaNoches = rachaActualRecorrido;
      }
    } else if (diferencia > 1) {
      rachaActualRecorrido = 1;
    }
  }

  const ultimaNocheClave = clavesNochesHistoricas[clavesNochesHistoricas.length - 1];
  const diasDesdeUltima = calcularDiasCivilesEntre(
    ultimaNocheClave,
    claveDiaCivilReferencia
  );

  let rachaActualNoches = 0;
  if (diasDesdeUltima === 0 || diasDesdeUltima === 1) {
    rachaActualNoches = 1;
    for (let i = clavesNochesHistoricas.length - 1; i > 0; i -= 1) {
      const diferencia = calcularDiasCivilesEntre(
        clavesNochesHistoricas[i - 1],
        clavesNochesHistoricas[i]
      );
      if (diferencia === 1) {
        rachaActualNoches += 1;
      } else {
        break;
      }
    }
  }

  return {
    rachaActualNoches,
    mejorRachaNoches,
    totalNochesActivasPeriodo,
    fechaInicioPeriodo,
    fechaFinPeriodo,
    ultimaNocheClave,
  };
}

/**
 * Construye el Atlas unificado de las 88 constelaciones IAU cruzando los catálogos
 * SSOT de Messier y NGC/IC curado con las observaciones del Cuaderno.
 */
export function construirAtlasConstelacionesUnificado(
  registros: readonly RegistroObservacion[]
): ResumenAtlasConstelaciones {
  const registrosSeguros = registros.filter(
    (registro): registro is RegistroObservacion =>
      Boolean(registro) && typeof registro === 'object'
  );

  const idsMessierObservados = extraerIdsMessierObservados(registrosSeguros);
  const idsNgcIcObservados = extraerIdsNgcIcObservados(
    registrosSeguros,
    CATALOGO_NGC_IC_CURADO
  );

  const mapaAtlas = new Map<string, AcumuladorConstelacionAtlas>();
  for (const constelacion of CONSTELACIONES_IAU) {
    const codigoIau = constelacion.codigo.trim().toUpperCase();
    mapaAtlas.set(codigoIau, {
      codigoIau,
      nombre: constelacion.nombreEs,
      messierTotal: 0,
      messierObservados: 0,
      ngcIcTotal: 0,
      ngcIcObservados: 0,
      idsPendientes: [],
    });
  }

  let totalMessier = 0;
  let messierObservados = 0;

  for (const objeto of CATALOGO_MESSIER) {
    const codigoIau = resolverCodigoConstelacionIau(objeto.constelacionIAU);
    if (!codigoIau) continue;
    const acum = mapaAtlas.get(codigoIau);
    if (!acum) continue;

    const idCanonico = normalizarIdMessier(objeto.id) ?? objeto.id.trim().toUpperCase();
    acum.messierTotal += 1;
    totalMessier += 1;

    if (idsMessierObservados.has(idCanonico)) {
      acum.messierObservados += 1;
      messierObservados += 1;
    } else {
      acum.idsPendientes.push(idCanonico);
    }
  }

  let totalNgcIc = 0;
  let ngcIcObservados = 0;

  for (const objeto of CATALOGO_NGC_IC_CURADO) {
    const codigoIau = resolverCodigoConstelacionIau(objeto.constelacion);
    if (!codigoIau) continue;
    const acum = mapaAtlas.get(codigoIau);
    if (!acum) continue;

    const idCanonico = obtenerIdCanonicoNgcIc(objeto);
    acum.ngcIcTotal += 1;
    totalNgcIc += 1;

    if (idsNgcIcObservados.has(idCanonico)) {
      acum.ngcIcObservados += 1;
      ngcIcObservados += 1;
    } else {
      acum.idsPendientes.push(idCanonico);
    }
  }

  let conCatalogoCurado = 0;
  let completadas = 0;
  let enProgreso = 0;
  let pendientes = 0;

  const constelaciones: ResumenConstelacionUnificado[] = Array.from(mapaAtlas.values()).map(
    (acum) => {
      const totalCurado = acum.messierTotal + acum.ngcIcTotal;
      const totalObservados = acum.messierObservados + acum.ngcIcObservados;
      const porcentaje = calcularPorcentajeEntero(totalObservados, totalCurado);

      let estado: EstadoCoberturaConstelacion;
      if (totalCurado === 0) {
        estado = 'sin_catalogo_curado';
      } else {
        conCatalogoCurado += 1;
        if (totalObservados === 0) {
          estado = 'pendiente';
          pendientes += 1;
        } else if (totalObservados >= totalCurado) {
          estado = 'completa';
          completadas += 1;
        } else {
          estado = 'en_progreso';
          enProgreso += 1;
        }
      }

      const idsPendientesOrdenados = [...acum.idsPendientes].sort(compararIdCatalogoNatural);

      return {
        codigoIau: acum.codigoIau,
        nombre: acum.nombre,
        messierTotal: acum.messierTotal,
        messierObservados: acum.messierObservados,
        ngcIcTotal: acum.ngcIcTotal,
        ngcIcObservados: acum.ngcIcObservados,
        totalCurado,
        totalObservados,
        porcentaje,
        estado,
        idsPendientes: idsPendientesOrdenados,
      };
    }
  );

  const obtenerGrupoOrden = (c: ResumenConstelacionUnificado): number => {
    if (c.totalCurado > 0 && c.porcentaje > 0) return 0;
    if (c.totalCurado > 0) return 1;
    return 2;
  };

  constelaciones.sort((a, b) => {
    const grupoA = obtenerGrupoOrden(a);
    const grupoB = obtenerGrupoOrden(b);
    if (grupoA !== grupoB) return grupoA - grupoB;

    if (grupoA === 0) {
      if (b.porcentaje !== a.porcentaje) return b.porcentaje - a.porcentaje;
      if (b.totalObservados !== a.totalObservados) {
        return b.totalObservados - a.totalObservados;
      }
    }

    return a.nombre.localeCompare(b.nombre, 'es');
  });

  return {
    totalConstelacionesIau: CONSTELACIONES_IAU.length,
    conCatalogoCurado,
    completadas,
    enProgreso,
    pendientes,
    totalMessier,
    messierObservados,
    totalNgcIc,
    ngcIcObservados,
    constelaciones,
  };
}

function resolverEvaluacionNgcIc(
  evaluacionesNgcIc: Readonly<Record<string, EvaluacionObservabilidadObjeto>>,
  objeto: ObjetoNgcIcCurado,
  idCanonico: string
): EvaluacionObservabilidadObjeto | undefined {
  return (
    evaluacionesNgcIc[objeto.id] ??
    evaluacionesNgcIc[idCanonico] ??
    evaluacionesNgcIc[objeto.designacion]
  );
}

function calcularPuntuacionSugerencia(
  evaluacion: EvaluacionObservabilidadObjeto,
  pendientesEnConstelacion: number
): number {
  const puntosBase = PUNTOS_BASE_ESTADO_OBSERVABILIDAD[evaluacion.estado] ?? 0;
  const altitudAcotada = Number.isFinite(evaluacion.altitudMaximaGrados)
    ? Math.max(0, Math.min(90, evaluacion.altitudMaximaGrados))
    : 0;
  const puntosAltitud = altitudAcotada * 0.3;

  const margenAcotado =
    typeof evaluacion.margenMagnitud === 'number' && Number.isFinite(evaluacion.margenMagnitud)
      ? Math.max(-2, Math.min(8, evaluacion.margenMagnitud))
      : 0;
  const puntosMargen = margenAcotado * 2.0;

  let bonusCierreConstelacion = 0;
  if (pendientesEnConstelacion === 1) {
    bonusCierreConstelacion = 25;
  } else if (pendientesEnConstelacion === 2) {
    bonusCierreConstelacion = 14;
  }

  return redondearDosDecimales(
    puntosBase + puntosAltitud + puntosMargen + bonusCierreConstelacion
  );
}

function construirMotivoSugerencia(
  evaluacion: EvaluacionObservabilidadObjeto,
  catalogo: CatalogoObservabilidad,
  pendientesEnConstelacion: number
): string {
  const etiquetaEstado =
    ETIQUETA_ESTADO_SUGERENCIA[evaluacion.estado] ?? evaluacion.etiquetaCorta;

  if (pendientesEnConstelacion === 1) {
    return `${etiquetaEstado} · Cierra constelación (falta 1)`;
  }
  if (pendientesEnConstelacion === 2) {
    return `${etiquetaEstado} · Casi completa (faltan 2)`;
  }

  const altitudRedondeada = Number.isFinite(evaluacion.altitudMaximaGrados)
    ? Math.round(evaluacion.altitudMaximaGrados)
    : 0;
  const etiquetaCatalogo = catalogo === 'messier' ? 'Messier' : 'NGC/IC';
  return `${etiquetaEstado} · Alt. máx. ${altitudRedondeada}° · Pendiente en ${etiquetaCatalogo}`;
}

/**
 * Genera el ranking accionable "¿Qué me falta observar hoy?" combinando el Atlas
 * unificado de pendientes con las evaluaciones ya calculadas por `observabilidadReal.ts`.
 */
export function calcularSugerenciasPendientesHoy(
  params: ParametrosSugerenciasPendientesHoy
): SugerenciaPendienteHoy[] {
  const limiteCrudo =
    typeof params.limite === 'number' && Number.isFinite(params.limite)
      ? Math.trunc(params.limite)
      : MAX_SUGERENCIAS_PENDIENTES_HOY;
  const limiteAcotado = Math.max(
    LIMITE_MIN_SUGERENCIAS,
    Math.min(LIMITE_MAX_SUGERENCIAS, limiteCrudo)
  );

  const sugerencias: SugerenciaPendienteHoy[] = [];
  const idsProcesados = new Set<string>();

  for (const constelacion of params.atlas.constelaciones) {
    const pendientesEnConstelacion = constelacion.idsPendientes.length;
    if (pendientesEnConstelacion === 0) continue;

    for (const idPendiente of constelacion.idsPendientes) {
      const idMessier = normalizarIdMessier(idPendiente);
      if (idMessier !== null) {
        const objetoMessier = MAPA_MESSIER_POR_ID.get(idMessier);
        if (!objetoMessier || idsProcesados.has(objetoMessier.id)) continue;

        const evaluacion = params.evaluacionesMessier[objetoMessier.id];
        if (!evaluacion || !evaluacion.observableEstaNoche) continue;

        idsProcesados.add(objetoMessier.id);
        const nombre = objetoMessier.nombreComun
          ? `${objetoMessier.id} · ${objetoMessier.nombreComun}`
          : objetoMessier.id;

        sugerencias.push({
          id: objetoMessier.id,
          nombre,
          catalogo: 'messier',
          codigoConstelacion: constelacion.codigoIau,
          nombreConstelacion: constelacion.nombre,
          tipo: formatearEtiquetaTipoMessier(objetoMessier.tipo),
          magnitud: Number.isFinite(objetoMessier.magnitud) ? objetoMessier.magnitud : null,
          evaluacion,
          prioridadPuntuacion: calcularPuntuacionSugerencia(
            evaluacion,
            pendientesEnConstelacion
          ),
          motivoSugerencia: construirMotivoSugerencia(
            evaluacion,
            'messier',
            pendientesEnConstelacion
          ),
        });
        continue;
      }

      const idNgcIc = normalizarIdNgcIc(idPendiente);
      if (idNgcIc !== null) {
        const objetoNgcIc = MAPA_NGC_IC_POR_ID_CANONICO.get(idNgcIc);
        if (!objetoNgcIc || idsProcesados.has(idNgcIc)) continue;

        const evaluacion = resolverEvaluacionNgcIc(
          params.evaluacionesNgcIc,
          objetoNgcIc,
          idNgcIc
        );
        if (!evaluacion || !evaluacion.observableEstaNoche) continue;

        idsProcesados.add(idNgcIc);
        sugerencias.push({
          id: idNgcIc,
          nombre: `${objetoNgcIc.designacion} · ${objetoNgcIc.nombreComun}`,
          catalogo: 'ngc_ic',
          codigoConstelacion: constelacion.codigoIau,
          nombreConstelacion: constelacion.nombre,
          tipo: formatearEtiquetaTipoNgcIc(objetoNgcIc.tipo),
          magnitud: Number.isFinite(objetoNgcIc.magnitud) ? objetoNgcIc.magnitud : null,
          evaluacion,
          prioridadPuntuacion: calcularPuntuacionSugerencia(
            evaluacion,
            pendientesEnConstelacion
          ),
          motivoSugerencia: construirMotivoSugerencia(
            evaluacion,
            'ngc_ic',
            pendientesEnConstelacion
          ),
        });
      }
    }
  }

  sugerencias.sort((a, b) => {
    if (b.prioridadPuntuacion !== a.prioridadPuntuacion) {
      return b.prioridadPuntuacion - a.prioridadPuntuacion;
    }
    if (b.evaluacion.altitudMaximaGrados !== a.evaluacion.altitudMaximaGrados) {
      return b.evaluacion.altitudMaximaGrados - a.evaluacion.altitudMaximaGrados;
    }
    const margenA = a.evaluacion.margenMagnitud ?? -99;
    const margenB = b.evaluacion.margenMagnitud ?? -99;
    if (margenB !== margenA) return margenB - margenA;
    return compararIdCatalogoNatural(a.id, b.id);
  });

  return sugerencias.slice(0, limiteAcotado);
}

/**
 * Orquestador puro de la analítica histórica del Cuaderno de Campo:
 * mapa de calor anual (365 días alineados Lun→Dom), rachas históricas, evolución
 * de seeing (máx. 24 noches), reparto por equipo óptico y Atlas de 88 constelaciones.
 */
export function calcularAnaliticaCuaderno(
  params: ParametrosAnaliticaCuaderno
): ResumenAnaliticaCuaderno {
  const zonaHorariaSegura = normalizarZonaHoraria(params.zonaHorariaIana);
  const partesRefValida = parsearClaveDiaCivilValida(params.claveDiaCivilReferencia);
  const claveRef = partesRefValida
    ? partesRefValida.clave
    : obtenerClaveDiaCivil(new Date(), zonaHorariaSegura);

  const fechaFinPeriodo = claveRef;
  const fechaInicioPeriodo = desplazarClaveDiaCivil(
    fechaFinPeriodo,
    -(DIAS_MAPA_CALOR_VENTANA - 1)
  );

  const partesInicioPeriodo = parsearClaveDiaCivilValida(fechaInicioPeriodo);
  const partesFinPeriodo = parsearClaveDiaCivilValida(fechaFinPeriodo);
  const diaSemanaInicio = partesInicioPeriodo
    ? calcularDiaSemanaIndiceUtc(partesInicioPeriodo)
    : 0;
  const diaSemanaFin = partesFinPeriodo ? calcularDiaSemanaIndiceUtc(partesFinPeriodo) : 6;

  const inicioRejilla = desplazarClaveDiaCivil(fechaInicioPeriodo, -diaSemanaInicio);
  const finRejilla = desplazarClaveDiaCivil(fechaFinPeriodo, 6 - diaSemanaFin);
  const totalDiasRejilla = Math.max(
    7,
    calcularDiasCivilesEntre(inicioRejilla, finRejilla) + 1
  );
  const totalSemanasMapa = Math.ceil(totalDiasRejilla / 7);

  const mapaDiasHistoricos = new Map<string, AcumuladorDiaCuaderno>();
  const acumuladoresEquipos = new Map<string, AcumuladorEquipoCuaderno>();
  let totalRegistrosValidos = 0;

  for (const registro of params.registros) {
    const partesDia = resolverClaveDiaRegistroSeguro(registro, zonaHorariaSegura);
    if (!partesDia) continue;

    totalRegistrosValidos += 1;
    const claveDia = partesDia.clave;
    const seeingValido = extraerSeeingValido(registro.seeing);
    const claveAstro = extraerClaveAstroRegistro(registro);

    // Las fechas futuras se ignoran en rachas, mapa de calor y evolución histórica de seeing
    if (claveDia <= claveRef) {
      let acumDia = mapaDiasHistoricos.get(claveDia);
      if (!acumDia) {
        acumDia = {
          totalRegistros: 0,
          sumaSeeing: 0,
          cuentaSeeingValido: 0,
          astrosUnicos: new Set<string>(),
        };
        mapaDiasHistoricos.set(claveDia, acumDia);
      }
      acumDia.totalRegistros += 1;
      if (seeingValido !== null) {
        acumDia.sumaSeeing += seeingValido;
        acumDia.cuentaSeeingValido += 1;
      }
      if (claveAstro.length > 0) {
        acumDia.astrosUnicos.add(claveAstro);
      }
    }

    const etiquetaLimpia =
      typeof registro.equipoUsado === 'string'
        ? registro.equipoUsado.trim().replace(/\s+/g, ' ')
        : '';
    const claveEquipoNorm =
      etiquetaLimpia.length > 0 ? normalizarTextoBusqueda(etiquetaLimpia) : '';
    const esSinEspecificar =
      claveEquipoNorm.length === 0 || claveEquipoNorm === CLAVE_EQUIPO_SIN_ESPECIFICAR;
    const claveFinalEquipo = esSinEspecificar
      ? CLAVE_EQUIPO_SIN_ESPECIFICAR
      : claveEquipoNorm;

    let acumEquipo = acumuladoresEquipos.get(claveFinalEquipo);
    if (!acumEquipo) {
      acumEquipo = {
        claveNormalizada: claveFinalEquipo,
        esSinEspecificar,
        registros: 0,
        noches: new Set<string>(),
        sumaSeeing: 0,
        cuentaSeeingValido: 0,
        etiquetasConteo: new Map<string, number>(),
      };
      acumuladoresEquipos.set(claveFinalEquipo, acumEquipo);
    }

    acumEquipo.registros += 1;
    acumEquipo.noches.add(claveDia);
    if (seeingValido !== null) {
      acumEquipo.sumaSeeing += seeingValido;
      acumEquipo.cuentaSeeingValido += 1;
    }
    if (!esSinEspecificar) {
      acumEquipo.etiquetasConteo.set(
        etiquetaLimpia,
        (acumEquipo.etiquetasConteo.get(etiquetaLimpia) ?? 0) + 1
      );
    }
  }

  const mapaCalor: CeldaMapaCalorCuaderno[] = [];
  let totalNochesActivasPeriodo = 0;

  for (let indice = 0; indice < totalDiasRejilla; indice += 1) {
    const claveDia = desplazarClaveDiaCivil(inicioRejilla, indice);
    const partesCelda = parsearClaveDiaCivilValida(claveDia);
    const semanaIndice = Math.floor(indice / 7);
    const diaSemanaIndice = partesCelda
      ? calcularDiaSemanaIndiceUtc(partesCelda)
      : indice % 7;
    const etiquetaFechaCorta = partesCelda
      ? formatearEtiquetaFechaCortaDesdePartes(partesCelda)
      : claveDia;
    const enRango = claveDia >= fechaInicioPeriodo && claveDia <= fechaFinPeriodo;
    const esHoy = claveDia === fechaFinPeriodo;

    if (!enRango) {
      mapaCalor.push({
        claveDiaCivil: claveDia,
        etiquetaFechaCorta,
        semanaIndice,
        diaSemanaIndice,
        totalRegistros: 0,
        seeingMedio: null,
        nivel: 0,
        enRango: false,
        esHoy: false,
      });
      continue;
    }

    const acumDia = mapaDiasHistoricos.get(claveDia);
    const totalRegistrosDia = acumDia ? acumDia.totalRegistros : 0;
    const seeingMedioDia =
      acumDia && acumDia.cuentaSeeingValido > 0
        ? redondearDosDecimales(acumDia.sumaSeeing / acumDia.cuentaSeeingValido)
        : null;

    if (totalRegistrosDia > 0) {
      totalNochesActivasPeriodo += 1;
    }

    mapaCalor.push({
      claveDiaCivil: claveDia,
      etiquetaFechaCorta,
      semanaIndice,
      diaSemanaIndice,
      totalRegistros: totalRegistrosDia,
      seeingMedio: seeingMedioDia,
      nivel: clasificarNivelActividadMapaCalor(totalRegistrosDia),
      enRango: true,
      esHoy,
    });
  }

  const clavesNochesHistoricas = Array.from(mapaDiasHistoricos.keys()).sort();

  const rachas = construirRachasCuaderno(
    clavesNochesHistoricas,
    claveRef,
    fechaInicioPeriodo,
    fechaFinPeriodo,
    totalNochesActivasPeriodo
  );

  const puntosSeeingCompletos: PuntoEvolucionSeeing[] = [];
  for (const claveDia of clavesNochesHistoricas) {
    const acumDia = mapaDiasHistoricos.get(claveDia);
    if (!acumDia || acumDia.cuentaSeeingValido === 0) continue;

    const partes = parsearClaveDiaCivilValida(claveDia);
    puntosSeeingCompletos.push({
      claveDiaCivil: claveDia,
      etiquetaCorta: partes ? formatearEtiquetaFechaCortaDesdePartes(partes) : claveDia,
      seeingMedio: redondearDosDecimales(acumDia.sumaSeeing / acumDia.cuentaSeeingValido),
      registros: acumDia.totalRegistros,
      astrosUnicos: acumDia.astrosUnicos.size,
    });
  }

  const evolucionSeeing =
    puntosSeeingCompletos.length > MAX_PUNTOS_EVOLUCION_SEEING
      ? puntosSeeingCompletos.slice(-MAX_PUNTOS_EVOLUCION_SEEING)
      : puntosSeeingCompletos;

  const usoEquipos = construirUsoEquipos(acumuladoresEquipos, totalRegistrosValidos);
  const atlasConstelaciones = construirAtlasConstelacionesUnificado(params.registros);

  return {
    claveDiaCivilReferencia: claveRef,
    zonaHorariaIana: zonaHorariaSegura,
    totalRegistrosValidos,
    mapaCalor,
    totalSemanasMapa,
    rachas,
    evolucionSeeing,
    usoEquipos,
    atlasConstelaciones,
  };
}

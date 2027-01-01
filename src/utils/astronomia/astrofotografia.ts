import * as Astronomy from 'astronomy-engine';
import { CATALOGO_ESTRELLAS } from '../../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../../data/messier110';
import {
  DIAMETROS_SISTEMA_SOLAR_ARCMIN,
  extraerEjeMayorArcmin,
} from '../../data/presetsTelescopio';
import {
  CONFIGURACION_OPTICA_A_DEFECTO,
  obtenerOpcionOpticaPorId,
  obtenerSensorAstrofotoPorId,
} from '../../data/sensoresAstrofoto';
import type {
  ConfiguracionOpticaAstrofoto,
  DatosCurvaAltitudNocturna,
  EscalaBortle,
  EstadoViabilidadHorizonteAstrofoto,
  EvaluacionMuestreoSeeing,
  FactorToleranciaNPF,
  ModoSeguimientoAstrofoto,
  PanelMosaicoRect,
  ParametrosMosaicoAstrofoto,
  PerfilHorizonteLocal,
  PlanIntegracionAstrofoto,
  PuntoCurvaAltitud,
  ResultadoCalculoAstrofoto,
  ResumenObstruccionAstrofoto,
  SensorAstrofotoPreset,
  Ubicacion,
} from '../../types/astronomy';
import { DESCRIPCIONES_BORTLE, normalizarEscalaBortle } from './calidadCielo';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  esHorizonteDespejado,
  generarFirmaPerfilHorizonte,
  interpolarAltitudHorizonte,
} from './perfilHorizonte';
import { descargarArchivoTextoLocal } from '../descargaArchivo';
import { escaparCeldaMarkdown } from '../exportarSesion';

export const CLAVE_STORAGE_ASTROFOTO = 'skyproject_astrofoto_v1';

export const RANGOS_ASTROFOTO = {
  distanciaFocalMm: { min: 10, max: 10_000 },
  aperturaMm: { min: 1, max: 1000 },
  factorFocal: { min: 0.33, max: 5.0 },
  solapamientoPct: { min: 0, max: 50 },
  tamanoPixelUm: { min: 0.5, max: 50 },
  seeingArcsec: { min: 0.8, max: 6.0 },
  numeroF: { min: 0.7, max: 64 },
  exposicionMaximaSeg: 600,
} as const;

export const PARAMETROS_MOSAICO_POR_DEFECTO: ParametrosMosaicoAstrofoto = {
  panelesX: 1,
  panelesY: 1,
  solapamientoPct: 20,
  rotacionGrados: 0,
};

const RAD_A_DEG = 180 / Math.PI;
const DEG_A_RAD = Math.PI / 180;
const CONSTANTE_ESCALA_PLACA = 206.264806;
const CONSTANTE_DAWES = 116;
const UMBRAL_POLO_CELESTE_DEG = 89.5;
const COS_UMBRAL_POLO = Math.cos(UMBRAL_POLO_CELESTE_DEG * DEG_A_RAD);

const MAPA_CUERPOS_ASTROFOTO: Readonly<Record<string, Astronomy.Body>> = {
  sun: Astronomy.Body.Sun,
  moon: Astronomy.Body.Moon,
  mercury: Astronomy.Body.Mercury,
  venus: Astronomy.Body.Venus,
  mars: Astronomy.Body.Mars,
  jupiter: Astronomy.Body.Jupiter,
  saturn: Astronomy.Body.Saturn,
  uranus: Astronomy.Body.Uranus,
  neptune: Astronomy.Body.Neptune,
};

function acotar(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor));
}

function numeroFinitoAcotado(
  valor: unknown,
  min: number,
  max: number,
  respaldo: number
): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return respaldo;
  }
  return acotar(valor, min, max);
}

function normalizarCero(valor: number): number {
  return Object.is(valor, -0) || Math.abs(valor) < 1e-12 ? 0 : valor;
}

export function normalizarRotacionGrados(rotacion: number): number {
  if (!Number.isFinite(rotacion)) return 0;
  const normalizado = ((rotacion % 360) + 360) % 360;
  return normalizarCero(normalizado >= 360 ? 0 : normalizado);
}

export function normalizarConteoPaneles(valor: unknown): 1 | 2 | 3 {
  if (valor === 2) return 2;
  if (valor === 3) return 3;
  return 1;
}

export function normalizarFactorToleranciaNPF(valor: unknown): FactorToleranciaNPF {
  return valor === 2 ? 2 : 1;
}

export function normalizarModoSeguimiento(valor: unknown): ModoSeguimientoAstrofoto {
  return valor === 'tripode_sin_seguimiento'
    ? 'tripode_sin_seguimiento'
    : 'montura_ecuatorial';
}

export function normalizarAltitudMinimaAstrofoto(valor: unknown): 20 | 30 {
  return valor === 30 ? 30 : 20;
}

export function normalizarConfiguracionOpticaAstrofoto(
  entrada: Partial<ConfiguracionOpticaAstrofoto> | null | undefined,
  respaldo: ConfiguracionOpticaAstrofoto = CONFIGURACION_OPTICA_A_DEFECTO
): ConfiguracionOpticaAstrofoto {
  const sensor = obtenerSensorAstrofotoPorId(
    typeof entrada?.sensorId === 'string' ? entrada.sensorId : respaldo.sensorId
  );
  const tuboId =
    typeof entrada?.tuboId === 'string' && entrada.tuboId.trim().length > 0
      ? entrada.tuboId.trim()
      : respaldo.tuboId;

  const distanciaFocalMm = numeroFinitoAcotado(
    entrada?.distanciaFocalMm,
    RANGOS_ASTROFOTO.distanciaFocalMm.min,
    RANGOS_ASTROFOTO.distanciaFocalMm.max,
    respaldo.distanciaFocalMm
  );
  const aperturaMm = numeroFinitoAcotado(
    entrada?.aperturaMm,
    RANGOS_ASTROFOTO.aperturaMm.min,
    RANGOS_ASTROFOTO.aperturaMm.max,
    respaldo.aperturaMm
  );
  const factorFocal = numeroFinitoAcotado(
    entrada?.factorFocal,
    RANGOS_ASTROFOTO.factorFocal.min,
    RANGOS_ASTROFOTO.factorFocal.max,
    respaldo.factorFocal
  );

  const numeroFManual =
    typeof entrada?.numeroFManual === 'number' && Number.isFinite(entrada.numeroFManual)
      ? acotar(entrada.numeroFManual, RANGOS_ASTROFOTO.numeroF.min, RANGOS_ASTROFOTO.numeroF.max)
      : undefined;

  return {
    id: typeof entrada?.id === 'string' && entrada.id.trim() ? entrada.id.trim() : respaldo.id,
    etiqueta:
      typeof entrada?.etiqueta === 'string' && entrada.etiqueta.trim()
        ? entrada.etiqueta.trim()
        : respaldo.etiqueta,
    sensorId: sensor.id,
    tuboId,
    distanciaFocalMm,
    aperturaMm,
    factorFocal,
    numeroFManual,
  };
}

export function normalizarParametrosMosaico(
  entrada: Partial<ParametrosMosaicoAstrofoto> | null | undefined
): ParametrosMosaicoAstrofoto {
  return {
    panelesX: normalizarConteoPaneles(entrada?.panelesX),
    panelesY: normalizarConteoPaneles(entrada?.panelesY),
    solapamientoPct: numeroFinitoAcotado(
      entrada?.solapamientoPct,
      RANGOS_ASTROFOTO.solapamientoPct.min,
      RANGOS_ASTROFOTO.solapamientoPct.max,
      PARAMETROS_MOSAICO_POR_DEFECTO.solapamientoPct
    ),
    rotacionGrados: normalizarRotacionGrados(
      typeof entrada?.rotacionGrados === 'number'
        ? entrada.rotacionGrados
        : PARAMETROS_MOSAICO_POR_DEFECTO.rotacionGrados
    ),
  };
}

/**
 * Calcula la geometría de los paneles del mosaico centrados exactamente en `(0, 0)`.
 */
export function construirPanelesMosaico(
  fovPanelAnchoDeg: number,
  fovPanelAltoDeg: number,
  mosaico: ParametrosMosaicoAstrofoto
): {
  paneles: PanelMosaicoRect[];
  fovTotalAnchoDeg: number;
  fovTotalAltoDeg: number;
} {
  const anchoSeguro = Number.isFinite(fovPanelAnchoDeg) && fovPanelAnchoDeg > 0 ? fovPanelAnchoDeg : 0.1;
  const altoSeguro = Number.isFinite(fovPanelAltoDeg) && fovPanelAltoDeg > 0 ? fovPanelAltoDeg : 0.1;
  const mos = normalizarParametrosMosaico(mosaico);

  const solapamientoFraccion = mos.solapamientoPct / 100;
  const pasoXDeg = anchoSeguro * (1 - solapamientoFraccion);
  const pasoYDeg = altoSeguro * (1 - solapamientoFraccion);

  const fovTotalAnchoDeg = anchoSeguro + (mos.panelesX - 1) * pasoXDeg;
  const fovTotalAltoDeg = altoSeguro + (mos.panelesY - 1) * pasoYDeg;

  const centroColumna = (mos.panelesX - 1) / 2;
  const centroFila = (mos.panelesY - 1) / 2;

  const paneles: PanelMosaicoRect[] = [];
  for (let fila = 0; fila < mos.panelesY; fila += 1) {
    for (let columna = 0; columna < mos.panelesX; columna += 1) {
      paneles.push({
        idPanel: `F${fila + 1}C${columna + 1}`,
        fila,
        columna,
        desplazamientoXDeg: normalizarCero((columna - centroColumna) * pasoXDeg),
        desplazamientoYDeg: normalizarCero((fila - centroFila) * pasoYDeg),
        anchoDeg: anchoSeguro,
        altoDeg: altoSeguro,
      });
    }
  }

  return { paneles, fovTotalAnchoDeg, fovTotalAltoDeg };
}

/**
 * Calcula las métricas ópticas exactas de astrofotografía (FOV por `arctan`, escala de placa,
 * límite de Dawes, muestreo frente al seeing, Regla NPF vs. Regla del 500 y geometría de mosaico).
 */
export function calcularAstrofotografia(
  config: ConfiguracionOpticaAstrofoto,
  mosaico: ParametrosMosaicoAstrofoto,
  declinacionDeg = 0,
  seeingArcsec = 2.5,
  factorToleranciaNpf: FactorToleranciaNPF = 1,
  sensorOverride?: SensorAstrofotoPreset
): ResultadoCalculoAstrofoto {
  const configSegura = normalizarConfiguracionOpticaAstrofoto(config);
  const sensor = sensorOverride ?? obtenerSensorAstrofotoPorId(configSegura.sensorId);
  const mosSeguro = normalizarParametrosMosaico(mosaico);

  const anchoMm = numeroFinitoAcotado(sensor.anchoMm, 1, 120, 23.5);
  const altoMm = numeroFinitoAcotado(sensor.altoMm, 1, 120, 15.6);
  const tamanoPixelUm = numeroFinitoAcotado(
    sensor.tamanoPixelUm,
    RANGOS_ASTROFOTO.tamanoPixelUm.min,
    RANGOS_ASTROFOTO.tamanoPixelUm.max,
    3.76
  );
  const factorRecorte = numeroFinitoAcotado(sensor.factorRecorte, 0.1, 20, 1.5);

  const distanciaFocalEfectivaMm = configSegura.distanciaFocalMm * configSegura.factorFocal;
  const relacionFocalBase =
    configSegura.numeroFManual !== undefined
      ? configSegura.numeroFManual * configSegura.factorFocal
      : distanciaFocalEfectivaMm / configSegura.aperturaMm;
  const relacionFocal = acotar(
    Number.isFinite(relacionFocalBase) ? relacionFocalBase : 5,
    RANGOS_ASTROFOTO.numeroF.min,
    RANGOS_ASTROFOTO.numeroF.max
  );

  // Fórmula exacta por arcotangente (sin aproximación lineal rota en gran angular)
  const fovPanelAnchoDeg =
    2 * Math.atan(anchoMm / (2 * distanciaFocalEfectivaMm)) * RAD_A_DEG;
  const fovPanelAltoDeg =
    2 * Math.atan(altoMm / (2 * distanciaFocalEfectivaMm)) * RAD_A_DEG;

  const { paneles, fovTotalAnchoDeg, fovTotalAltoDeg } = construirPanelesMosaico(
    fovPanelAnchoDeg,
    fovPanelAltoDeg,
    mosSeguro
  );

  const escalaPlacaArcsecPx =
    (CONSTANTE_ESCALA_PLACA * tamanoPixelUm) / distanciaFocalEfectivaMm;
  const resolucionDawesArcsec = CONSTANTE_DAWES / configSegura.aperturaMm;

  const seeingSeguro = numeroFinitoAcotado(
    seeingArcsec,
    RANGOS_ASTROFOTO.seeingArcsec.min,
    RANGOS_ASTROFOTO.seeingArcsec.max,
    2.5
  );

  let evaluacionMuestreo: EvaluacionMuestreoSeeing = 'optimo';
  if (escalaPlacaArcsecPx < seeingSeguro / 3) {
    evaluacionMuestreo = 'sobremuestreado';
  } else if (escalaPlacaArcsecPx > seeingSeguro / 1.5) {
    evaluacionMuestreo = 'submuestreado';
  }

  const declinacionSegura = numeroFinitoAcotado(declinacionDeg, -90, 90, 0);
  const absDec = Math.abs(declinacionSegura);
  const cercaPoloCeleste = absDec >= UMBRAL_POLO_CELESTE_DEG;
  const cosDecSeguro = Math.max(Math.cos(absDec * DEG_A_RAD), COS_UMBRAL_POLO);
  const kSeguro = normalizarFactorToleranciaNPF(factorToleranciaNpf);

  const npfBruto =
    (kSeguro *
      (16.856 * relacionFocal +
        0.0997 * distanciaFocalEfectivaMm +
        13.713 * tamanoPixelUm)) /
    (distanciaFocalEfectivaMm * cosDecSeguro);
  const exposicionNpfSeg = acotar(
    Number.isFinite(npfBruto) ? npfBruto : RANGOS_ASTROFOTO.exposicionMaximaSeg,
    0.1,
    RANGOS_ASTROFOTO.exposicionMaximaSeg
  );

  const regla500Bruta = 500 / (distanciaFocalEfectivaMm * factorRecorte);
  const exposicionRegla500Seg = acotar(
    Number.isFinite(regla500Bruta) ? regla500Bruta : RANGOS_ASTROFOTO.exposicionMaximaSeg,
    0.1,
    RANGOS_ASTROFOTO.exposicionMaximaSeg
  );

  return {
    distanciaFocalEfectivaMm,
    relacionFocal,
    fovPanelAnchoDeg,
    fovPanelAltoDeg,
    fovPanelAnchoArcmin: fovPanelAnchoDeg * 60,
    fovPanelAltoArcmin: fovPanelAltoDeg * 60,
    fovTotalAnchoDeg,
    fovTotalAltoDeg,
    escalaPlacaArcsecPx,
    resolucionDawesArcsec,
    evaluacionMuestreo,
    exposicionNpfSeg,
    exposicionRegla500Seg,
    cercaPoloCeleste,
    paneles,
  };
}

export interface VentanaUtilCurvaAstrofoto {
  duracionMinutos: number;
  inicioLocalTexto: string | null;
  finLocalTexto: string | null;
  altitudMaximaDeg: number;
}

/**
 * Extrae la mayor ventana nocturna contigua sobre `altitudMinimaDeg` (20° o 30°)
 * y sobre el horizonte local efectivo a partir de una curva precalculada con `curvaAltitud.ts`
 * (en zona horaria IANA).
 * Prioriza noche astronómica (Sol <= -18°) y, si no existe, crepúsculo náutico (<= -12°).
 */
export function extraerVentanaUtilDeCurva(
  curva: DatosCurvaAltitudNocturna | null,
  altitudMinimaDeg: 20 | 30,
  perfilHorizonte?: PerfilHorizonteLocal | null
): VentanaUtilCurvaAstrofoto {
  if (!curva || curva.puntos.length === 0 || curva.nuncaCulminaSobreHorizonte) {
    return {
      duracionMinutos: 0,
      inicioLocalTexto: null,
      finLocalTexto: null,
      altitudMaximaDeg: 0,
    };
  }

  const umbralAlt = normalizarAltitudMinimaAstrofoto(altitudMinimaDeg);
  const umbralesOscuridad: readonly number[] = [-18, -12];
  const perfilExplicito = perfilHorizonte !== undefined && perfilHorizonte !== null;
  const perfilExplicitoDespejado = perfilExplicito && esHorizonteDespejado(perfilHorizonte);

  const obtenerHorizontePunto = (punto: PuntoCurvaAltitud): number => {
    if (perfilExplicito) {
      if (perfilExplicitoDespejado) return 0;
      if (typeof punto.acimutAstroDeg === 'number' && Number.isFinite(punto.acimutAstroDeg)) {
        return interpolarAltitudHorizonte(punto.acimutAstroDeg, perfilHorizonte);
      }
    }
    return typeof punto.altitudHorizonteGrados === 'number' &&
      Number.isFinite(punto.altitudHorizonteGrados)
      ? Math.max(0, punto.altitudHorizonteGrados)
      : 0;
  };

  let mejorBloque: PuntoCurvaAltitud[] = [];

  for (const umbralSol of umbralesOscuridad) {
    let bloqueActual: PuntoCurvaAltitud[] = [];
    const bloques: PuntoCurvaAltitud[][] = [];

    for (const punto of curva.puntos) {
      const umbralEfectivo = Math.max(umbralAlt, obtenerHorizontePunto(punto));
      if (punto.altitudSolDeg <= umbralSol && punto.altitudAstroDeg >= umbralEfectivo) {
        bloqueActual.push(punto);
      } else if (bloqueActual.length > 0) {
        bloques.push(bloqueActual);
        bloqueActual = [];
      }
    }
    if (bloqueActual.length > 0) {
      bloques.push(bloqueActual);
    }

    if (bloques.length > 0) {
      bloques.sort((a, b) => b.length - a.length);
      mejorBloque = bloques[0];
      break;
    }
  }

  if (mejorBloque.length === 0) {
    const maxAlt = Math.max(...curva.puntos.map((p) => p.altitudAstroDeg));
    return {
      duracionMinutos: 0,
      inicioLocalTexto: null,
      finLocalTexto: null,
      altitudMaximaDeg: Number.isFinite(maxAlt) ? Number(maxAlt.toFixed(1)) : 0,
    };
  }

  const primero = mejorBloque[0];
  const ultimo = mejorBloque[mejorBloque.length - 1];
  const duracionMinutos =
    mejorBloque.length > 1
      ? Math.max(15, Math.round((ultimo.instanteMs - primero.instanteMs) / 60_000))
      : 15;
  const altitudMaximaDeg = Math.max(...mejorBloque.map((p) => p.altitudAstroDeg));

  return {
    duracionMinutos,
    inicioLocalTexto: primero.horaLocalTexto,
    finLocalTexto: ultimo.horaLocalTexto,
    altitudMaximaDeg: Number(altitudMaximaDeg.toFixed(1)),
  };
}

const UMBRAL_MINUTOS_PANEL_INSUFICIENTE = 15;

export function formatearEtiquetaEstadoHorizonteAstrofoto(
  estado: EstadoViabilidadHorizonteAstrofoto
): string {
  switch (estado) {
    case 'despejado':
      return 'Despejado';
    case 'parcial_horizonte':
      return 'Parcial por horizonte';
    case 'bloqueado_horizonte':
      return 'Bloqueado por horizonte';
    case 'sin_ventana':
      return 'Sin ventana útil';
  }
}

/**
 * Evalúa el impacto real del perfil de horizonte local sobre la ventana útil de astrofotografía
 * y la viabilidad por panel del mosaico (`1×1`–`3×3`), sin duplicar cálculos de crepúsculos.
 */
export function evaluarObstruccionHorizonteAstrofoto(
  curvaDespejada: DatosCurvaAltitudNocturna | null,
  curvaConHorizonte: DatosCurvaAltitudNocturna | null,
  perfilHorizonte: PerfilHorizonteLocal | null | undefined,
  panelesTotal: number,
  altitudMinimaDeg: 20 | 30 = 20
): ResumenObstruccionAstrofoto {
  const firmaPerfilHorizonte = generarFirmaPerfilHorizonte(perfilHorizonte);
  const esDespejado = firmaPerfilHorizonte === 'despejado';
  const panelesSeguro =
    typeof panelesTotal === 'number' && Number.isFinite(panelesTotal) && panelesTotal >= 1
      ? Math.floor(panelesTotal)
      : 1;

  const ventanaDespejada = extraerVentanaUtilDeCurva(
    curvaDespejada,
    altitudMinimaDeg,
    PERFIL_HORIZONTE_DESPEJADO
  );
  const curvaActiva = curvaConHorizonte ?? curvaDespejada;
  const ventanaEfectiva = esDespejado
    ? ventanaDespejada
    : extraerVentanaUtilDeCurva(curvaActiva, altitudMinimaDeg, perfilHorizonte);

  const minutosDespejados = Math.max(0, Math.round(ventanaDespejada.duracionMinutos));
  const minutosUtilesEfectivos = Math.max(0, Math.round(ventanaEfectiva.duracionMinutos));
  const minutosPerdidosPorHorizonte = esDespejado
    ? 0
    : Math.max(0, minutosDespejados - minutosUtilesEfectivos);
  const minutosPorPanelEfectivos =
    minutosUtilesEfectivos > 0 ? Math.floor(minutosUtilesEfectivos / panelesSeguro) : 0;

  let altitudHorizonteCulminacionGrados = 0;
  if (!esDespejado && curvaActiva && curvaActiva.puntos.length > 0) {
    let puntoPico = curvaActiva.puntos[0];
    for (let i = 1; i < curvaActiva.puntos.length; i += 1) {
      if (curvaActiva.puntos[i].altitudAstroDeg > puntoPico.altitudAstroDeg) {
        puntoPico = curvaActiva.puntos[i];
      }
    }
    if (
      typeof puntoPico.acimutAstroDeg === 'number' &&
      Number.isFinite(puntoPico.acimutAstroDeg)
    ) {
      altitudHorizonteCulminacionGrados = Number(
        interpolarAltitudHorizonte(puntoPico.acimutAstroDeg, perfilHorizonte).toFixed(1)
      );
    } else if (
      typeof puntoPico.altitudHorizonteGrados === 'number' &&
      Number.isFinite(puntoPico.altitudHorizonteGrados)
    ) {
      altitudHorizonteCulminacionGrados = Number(
        Math.max(0, puntoPico.altitudHorizonteGrados).toFixed(1)
      );
    }
  }

  let estado: EstadoViabilidadHorizonteAstrofoto;
  if (minutosDespejados <= 0) {
    estado = 'sin_ventana';
  } else if (esDespejado) {
    estado = 'despejado';
  } else if (minutosUtilesEfectivos <= 0) {
    estado = 'bloqueado_horizonte';
  } else if (minutosPerdidosPorHorizonte > 0) {
    estado = 'parcial_horizonte';
  } else {
    estado = 'despejado';
  }

  let avisoCobertura: string | null = null;
  if (estado === 'bloqueado_horizonte') {
    avisoCobertura = `El horizonte local (${Math.round(altitudHorizonteCulminacionGrados)}° en culminación) bloquea por completo la ventana útil esta noche (0 min/panel).`;
  } else if (estado === 'sin_ventana') {
    avisoCobertura = 'Sin ventana útil esta noche (0 min/panel).';
  } else if (minutosPorPanelEfectivos < UMBRAL_MINUTOS_PANEL_INSUFICIENTE) {
    if (estado === 'parcial_horizonte') {
      avisoCobertura =
        panelesSeguro > 1
          ? `El horizonte local recorta ${minutosPerdidosPorHorizonte} min: quedan ${minutosPorPanelEfectivos} min/panel (< 15 min) para ${panelesSeguro} paneles; reduce paneles o divide en varias noches.`
          : `El horizonte local recorta ${minutosPerdidosPorHorizonte} min: ventana restante muy breve (${minutosPorPanelEfectivos} min < 15 min).`;
    } else {
      avisoCobertura =
        panelesSeguro > 1
          ? `Ventana ajustada para ${panelesSeguro} paneles (${minutosPorPanelEfectivos} min/panel, < 15 min); reduce paneles o divide la captura en varias noches.`
          : `Ventana útil muy breve (${minutosPorPanelEfectivos} min < 15 min) para integración profunda.`;
    }
  } else if (estado === 'parcial_horizonte') {
    avisoCobertura = `El horizonte local recorta ${minutosPerdidosPorHorizonte} min de captura (${minutosUtilesEfectivos} min útiles · ${minutosPorPanelEfectivos} min/panel).`;
  }

  return {
    estado,
    firmaPerfilHorizonte,
    altitudHorizonteCulminacionGrados,
    minutosPerdidosPorHorizonte,
    minutosUtilesEfectivos,
    minutosPorPanelEfectivos,
    avisoCobertura,
  };
}

export interface OpcionesPlanIntegracionAstrofoto {
  modoSeguimiento: ModoSeguimientoAstrofoto;
  altitudMinimaDeg: 20 | 30;
  ventanaUtilMinutos: number;
  ventanaInicioLocalTexto: string | null;
  ventanaFinLocalTexto: string | null;
  bortle: EscalaBortle;
  iluminacionLunarPct: number;
  sensor: SensorAstrofotoPreset;
  /** Sobrescribe la subexposición en montura ecuatorial (segundos) */
  subexposicionEcuatorialSeg?: number;
  /** Perfil de horizonte local opcional para contexto de obstrucción */
  perfilHorizonte?: PerfilHorizonteLocal;
  /** Resumen precalculado de obstrucción por horizonte local y cobertura por panel */
  resumenHorizonte?: ResumenObstruccionAstrofoto;
}

function sugerirSubexposicionEcuatorial(
  bortle: EscalaBortle,
  iluminacionLunarPct: number,
  esMonocromo: boolean
): number {
  if (bortle >= 8) return esMonocromo ? 60 : 30;
  if (bortle >= 6 || iluminacionLunarPct >= 65) return esMonocromo ? 120 : 60;
  if (bortle >= 4 || iluminacionLunarPct >= 35) return esMonocromo ? 180 : 120;
  return esMonocromo ? 240 : 180;
}

function construirNotaCieloIntegracion(
  bortle: EscalaBortle,
  iluminacionLunarPct: number,
  ventanaUtilMinutos: number,
  altitudMinimaDeg: 20 | 30,
  esMonocromo: boolean,
  resumenHorizonte?: ResumenObstruccionAstrofoto
): string {
  const descBortle = DESCRIPCIONES_BORTLE[bortle];
  if (ventanaUtilMinutos <= 0) {
    if (resumenHorizonte?.estado === 'bloqueado_horizonte') {
      return `${descBortle}. El objetivo queda oculto tras el horizonte local (${Math.round(
        resumenHorizonte.altitudHorizonteCulminacionGrados
      )}° en culminación) durante toda su ventana útil esta noche.`;
    }
    return `${descBortle}. El objetivo no supera los ${altitudMinimaDeg}° en oscuridad esta noche; prueba bajar el umbral a 20° o elegir otra fecha.`;
  }

  const partes: string[] = [descBortle];
  if (iluminacionLunarPct >= 65) {
    partes.push(
      esMonocromo
        ? `Luna intensa (${Math.round(iluminacionLunarPct)}%): prioriza filtros de banda estrecha (Hα/SII) y evita OIII/banda ancha cerca de la Luna.`
        : `Luna intensa (${Math.round(iluminacionLunarPct)}%): usa filtro dual-band o subexposiciones cortas para contener el fondo.`
    );
  } else if (bortle >= 6) {
    partes.push(
      'Cielo suburbano/urbano: prioriza mayor número de subexposiciones moderadas y calibración estricta con Flats.'
    );
  } else {
    partes.push(
      'Cielo favorable para integración profunda; aplica dithering cada 3–5 tomas para suprimir ruido de patrón fijo.'
    );
  }
  return partes.join(' · ');
}

/**
 * Calcula el plan práctico de integración nocturna (Lights, Darks, Flats, Bias,
 * tiempo total de integración y almacenamiento estimado) a partir de la ventana útil IANA.
 */
export function calcularPlanIntegracion(
  resultado: ResultadoCalculoAstrofoto,
  opciones: OpcionesPlanIntegracionAstrofoto
): PlanIntegracionAstrofoto {
  const modoSeguimiento = normalizarModoSeguimiento(opciones.modoSeguimiento);
  const altitudMinimaDeg = normalizarAltitudMinimaAstrofoto(opciones.altitudMinimaDeg);
  const bortle = normalizarEscalaBortle(opciones.bortle);
  const iluminacionLunarPct = numeroFinitoAcotado(opciones.iluminacionLunarPct, 0, 100, 0);
  const resumenHorizonte = opciones.resumenHorizonte;
  const ventanaBaseMinutos =
    typeof opciones.ventanaUtilMinutos === 'number' &&
    Number.isFinite(opciones.ventanaUtilMinutos) &&
    opciones.ventanaUtilMinutos > 0
      ? Math.round(opciones.ventanaUtilMinutos)
      : 0;
  const ventanaUtilMinutos =
    resumenHorizonte !== undefined
      ? Math.max(0, Math.round(resumenHorizonte.minutosUtilesEfectivos))
      : ventanaBaseMinutos;

  const subexposicionSeg =
    modoSeguimiento === 'tripode_sin_seguimiento'
      ? Number(
          acotar(
            Number.isFinite(resultado.exposicionNpfSeg) ? resultado.exposicionNpfSeg : 1,
            0.5,
            60
          ).toFixed(1)
        )
      : typeof opciones.subexposicionEcuatorialSeg === 'number' &&
          Number.isFinite(opciones.subexposicionEcuatorialSeg) &&
          opciones.subexposicionEcuatorialSeg > 0
        ? Math.round(acotar(opciones.subexposicionEcuatorialSeg, 5, 1800))
        : sugerirSubexposicionEcuatorial(
            bortle,
            iluminacionLunarPct,
            opciones.sensor.esMonocromo
          );

  const notaCielo = construirNotaCieloIntegracion(
    bortle,
    iluminacionLunarPct,
    ventanaUtilMinutos,
    altitudMinimaDeg,
    opciones.sensor.esMonocromo,
    resumenHorizonte
  );

  if (ventanaUtilMinutos <= 0) {
    return {
      modoSeguimiento,
      altitudMinimaDeg,
      ventanaUtilMinutos: 0,
      ventanaInicioLocalTexto: null,
      ventanaFinLocalTexto: null,
      subexposicionSeg,
      tomasLightPorPanel: 0,
      tomasLightTotales: 0,
      tomasDark: 0,
      tomasFlat: 0,
      tomasBias: 0,
      integracionTotalMinutos: 0,
      espacioEstimadoMb: 0,
      notaCielo,
      ...(resumenHorizonte !== undefined ? { resumenHorizonte } : {}),
    };
  }

  const totalPaneles = Math.max(1, resultado.paneles.length);
  const tiempoMuertoPorTomaSeg = modoSeguimiento === 'tripode_sin_seguimiento' ? 2 : 12;
  const cicloTomaSeg = Math.max(1, subexposicionSeg + tiempoMuertoPorTomaSeg);
  const segundosPorPanel = (ventanaUtilMinutos * 60) / totalPaneles;

  const tomasLightPorPanel = Math.max(0, Math.floor(segundosPorPanel / cicloTomaSeg));
  const tomasLightTotales = tomasLightPorPanel * totalPaneles;

  const tomasDark = tomasLightTotales > 0 ? Math.min(30, Math.max(15, Math.round(tomasLightPorPanel * 0.2))) : 0;
  const tomasFlat = tomasLightTotales > 0 ? 25 : 0;
  const tomasBias = tomasLightTotales > 0 ? 30 : 0;

  const integracionTotalMinutos = Number(((tomasLightTotales * subexposicionSeg) / 60).toFixed(1));

  // Estimación orientativa en contenedor RAW/FITS de 16 bits sin compresión (2 bytes/px) o 12 bits empaquetados (1,5 bytes/px)
  const resolucionX = Math.max(100, Math.round(opciones.sensor.resolucionX || 4000));
  const resolucionY = Math.max(100, Math.round(opciones.sensor.resolucionY || 3000));
  const bytesPorPixel = opciones.sensor.bitsProfundidad <= 12 ? 1.5 : 2;
  const totalTomas = tomasLightTotales + tomasDark + tomasFlat + tomasBias;
  const espacioEstimadoMb = Math.round(
    (totalTomas * resolucionX * resolucionY * bytesPorPixel) / (1024 * 1024)
  );

  return {
    modoSeguimiento,
    altitudMinimaDeg,
    ventanaUtilMinutos,
    ventanaInicioLocalTexto: opciones.ventanaInicioLocalTexto,
    ventanaFinLocalTexto: opciones.ventanaFinLocalTexto,
    subexposicionSeg,
    tomasLightPorPanel,
    tomasLightTotales,
    tomasDark,
    tomasFlat,
    tomasBias,
    integracionTotalMinutos,
    espacioEstimadoMb,
    notaCielo,
    ...(resumenHorizonte !== undefined ? { resumenHorizonte } : {}),
  };
}

/**
 * Construye una etiqueta compacta y legible del tren óptico fotográfico para la retícula
 * en Bóveda y el Cuaderno de Campo (`ContextoRegistroCuaderno`).
 */
export function construirEtiquetaEquipoAstrofoto(
  config: ConfiguracionOpticaAstrofoto,
  sensor: SensorAstrofotoPreset,
  nombreTubo?: string
): string {
  const segura = normalizarConfiguracionOpticaAstrofoto(config);
  const focalEf = Math.round(segura.distanciaFocalMm * segura.factorFocal);
  const opcionTubo = obtenerOpcionOpticaPorId(segura.tuboId);
  const etiquetaTubo =
    nombreTubo?.trim() || opcionTubo?.nombre || `${Math.round(segura.distanciaFocalMm)} mm`;
  const factorTexto =
    Math.abs(segura.factorFocal - 1) > 0.01 ? ` (${segura.factorFocal.toFixed(2).replace('.', ',')}×)` : '';
  const nombreSensorCorto = sensor.nombre.split('(')[0]?.trim() || sensor.nombre;
  return `${etiquetaTubo}${factorTexto} · ${focalEf} mm · ${nombreSensorCorto}`.slice(0, 120);
}

/**
 * Obtiene la declinación actual (en grados, `[-90, 90]`) de un objetivo del catálogo SSOT
 * usando `astronomy-engine` para cuerpos del Sistema Solar y los catálogos J2000 para Messier/estrellas.
 */
export function obtenerDeclinacionObjetivoAstrofoto(
  astroId: string,
  fechaReferencia: Date,
  ubicacion: Pick<Ubicacion, 'latitud' | 'longitud' | 'altitud'>
): number {
  const limpio = astroId.trim();
  if (!limpio) return 0;

  const cuerpo = MAPA_CUERPOS_ASTROFOTO[limpio.toLowerCase()];
  if (cuerpo !== undefined) {
    try {
      const fechaValida =
        fechaReferencia instanceof Date && !Number.isNaN(fechaReferencia.getTime())
          ? fechaReferencia
          : new Date();
      const observador = new Astronomy.Observer(
        acotar(Number.isFinite(ubicacion.latitud) ? ubicacion.latitud : 0, -90, 90),
        acotar(Number.isFinite(ubicacion.longitud) ? ubicacion.longitud : 0, -180, 180),
        Number.isFinite(ubicacion.altitud) ? ubicacion.altitud : 0
      );
      const eq = Astronomy.Equator(cuerpo, fechaValida, observador, true, true);
      if (Number.isFinite(eq.dec)) {
        return acotar(eq.dec, -90, 90);
      }
    } catch {
      return 0;
    }
  }

  const messier = CATALOGO_MESSIER.find((m) => m.id.toUpperCase() === limpio.toUpperCase());
  if (messier && Number.isFinite(messier.decGrados)) {
    return acotar(messier.decGrados, -90, 90);
  }

  const estrella = CATALOGO_ESTRELLAS.find(
    (e) =>
      e.id.toUpperCase() === limpio.toUpperCase() ||
      (e.nombre && e.nombre.toLowerCase() === limpio.toLowerCase())
  );
  if (estrella && Number.isFinite(estrella.decGrados)) {
    return acotar(estrella.decGrados, -90, 90);
  }

  return 0;
}

export interface TamanoAngularObjetivo {
  ejeMayorArcmin: number;
  ejeMenorArcmin: number;
}

/**
 * Extrae las dimensiones angulares (eje mayor y eje menor en arcmin) del objetivo desde los catálogos SSOT.
 */
export function obtenerTamanoAngularObjetivoArcmin(astroId: string): TamanoAngularObjetivo {
  const limpio = astroId.trim();
  if (limpio in DIAMETROS_SISTEMA_SOLAR_ARCMIN) {
    const d = DIAMETROS_SISTEMA_SOLAR_ARCMIN[limpio];
    return { ejeMayorArcmin: d, ejeMenorArcmin: d };
  }

  const messier = CATALOGO_MESSIER.find((m) => m.id.toUpperCase() === limpio.toUpperCase());
  if (messier) {
    const coincidencias = messier.tamanoArcmin.match(/\d+(?:[.,]\d+)?/g) ?? [];
    const valores = coincidencias
      .map((p) => Number(p.replace(',', '.')))
      .filter((v) => Number.isFinite(v) && v > 0);
    if (valores.length >= 2) {
      return {
        ejeMayorArcmin: Math.max(valores[0], valores[1]),
        ejeMenorArcmin: Math.min(valores[0], valores[1]),
      };
    }
    const mayor = extraerEjeMayorArcmin(messier.tamanoArcmin, 10);
    return { ejeMayorArcmin: mayor, ejeMenorArcmin: mayor };
  }

  return { ejeMayorArcmin: 10, ejeMenorArcmin: 10 };
}

export interface EstadoPersistidoAstrofoto {
  configA: ConfiguracionOpticaAstrofoto;
  mosaico: ParametrosMosaicoAstrofoto;
  seeingArcsec: number;
  factorToleranciaNpf: FactorToleranciaNPF;
  modoSeguimiento: ModoSeguimientoAstrofoto;
  altitudMinimaDeg: 20 | 30;
}

export function leerEstadoAstrofotoGuardado(): EstadoPersistidoAstrofoto | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CLAVE_STORAGE_ASTROFOTO);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    return {
      configA: normalizarConfiguracionOpticaAstrofoto(
        typeof obj.configA === 'object' && obj.configA !== null
          ? (obj.configA as Partial<ConfiguracionOpticaAstrofoto>)
          : undefined
      ),
      mosaico: normalizarParametrosMosaico(
        typeof obj.mosaico === 'object' && obj.mosaico !== null
          ? (obj.mosaico as Partial<ParametrosMosaicoAstrofoto>)
          : undefined
      ),
      seeingArcsec: numeroFinitoAcotado(
        obj.seeingArcsec,
        RANGOS_ASTROFOTO.seeingArcsec.min,
        RANGOS_ASTROFOTO.seeingArcsec.max,
        2.5
      ),
      factorToleranciaNpf: normalizarFactorToleranciaNPF(obj.factorToleranciaNpf),
      modoSeguimiento: normalizarModoSeguimiento(obj.modoSeguimiento),
      altitudMinimaDeg: normalizarAltitudMinimaAstrofoto(obj.altitudMinimaDeg),
    };
  } catch {
    return null;
  }
}

export function guardarEstadoAstrofoto(estado: EstadoPersistidoAstrofoto): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CLAVE_STORAGE_ASTROFOTO, JSON.stringify(estado));
  } catch {
    // Ignora errores de cuota o modo privado
  }
}

export function formatearEspacioDisco(espacioMb: number): string {
  if (!Number.isFinite(espacioMb) || espacioMb <= 0) return '0 MB';
  if (espacioMb >= 1024) {
    return `${(espacioMb / 1024).toFixed(2).replace('.', ',')} GB`;
  }
  return `${Math.round(espacioMb)} MB`;
}

export function formatearEtiquetaMuestreo(evaluacion: EvaluacionMuestreoSeeing): string {
  switch (evaluacion) {
    case 'submuestreado':
      return 'Submuestreado (prioriza campo)';
    case 'sobremuestreado':
      return 'Sobremuestreado (limitado por seeing)';
    case 'optimo':
      return 'Muestreo óptimo';
  }
}

export interface ParametrosResumenMarkdownAstrofoto {
  nombreObjetivo: string;
  astroId: string;
  ubicacionNombre: string;
  claveDiaCivil: string;
  timezone: string;
  bortle: EscalaBortle;
  declinacionDeg: number;
  seeingArcsec: number;
  factorToleranciaNpf: FactorToleranciaNPF;
  etiquetaEquipo: string;
  sensor: SensorAstrofotoPreset;
  mosaico: ParametrosMosaicoAstrofoto;
  resultado: ResultadoCalculoAstrofoto;
  plan: PlanIntegracionAstrofoto;
  perfilHorizonte?: PerfilHorizonteLocal;
  resumenHorizonte?: ResumenObstruccionAstrofoto;
}

/**
 * Genera el plan de captura de astrofotografía en formato Markdown (`.md`) en español.
 */
export function generarResumenMarkdownAstrofoto(
  params: ParametrosResumenMarkdownAstrofoto
): string {
  const {
    nombreObjetivo,
    astroId,
    ubicacionNombre,
    claveDiaCivil,
    timezone,
    bortle,
    declinacionDeg,
    seeingArcsec,
    factorToleranciaNpf,
    etiquetaEquipo,
    sensor,
    mosaico,
    resultado,
    plan,
    perfilHorizonte,
  } = params;

  const resumenHorizonte = params.resumenHorizonte ?? plan.resumenHorizonte;
  const tieneHorizonteNoDespejado =
    perfilHorizonte !== undefined && !esHorizonteDespejado(perfilHorizonte);

  const ventanaTexto =
    plan.ventanaUtilMinutos > 0 && plan.ventanaInicioLocalTexto && plan.ventanaFinLocalTexto
      ? `${plan.ventanaInicioLocalTexto}–${plan.ventanaFinLocalTexto} (${plan.ventanaUtilMinutos} min sobre ${plan.altitudMinimaDeg}°)`
      : `Sin ventana útil sobre ${plan.altitudMinimaDeg}° esta noche`;

  const modoTexto =
    plan.modoSeguimiento === 'tripode_sin_seguimiento'
      ? 'Trípode sin seguimiento (límite NPF)'
      : 'Montura ecuatorial motorizada';

  const lineas: string[] = [
    `# Plan de Captura Astrofotográfica — ${escaparCeldaMarkdown(nombreObjetivo)}`,
    '',
    `- **Objetivo:** ${escaparCeldaMarkdown(nombreObjetivo)} (\`${escaparCeldaMarkdown(astroId)}\`) · Dec ${declinacionDeg >= 0 ? '+' : ''}${declinacionDeg.toFixed(1)}°`,
    `- **Fecha civil:** ${escaparCeldaMarkdown(claveDiaCivil)} (${escaparCeldaMarkdown(timezone)})`,
    `- **Observatorio:** ${escaparCeldaMarkdown(ubicacionNombre || 'Observatorio local')} · Bortle ${bortle}`,
    `- **Tren óptico:** ${escaparCeldaMarkdown(etiquetaEquipo)}`,
    `- **Sensor:** ${escaparCeldaMarkdown(sensor.nombre)} (${sensor.anchoMm}×${sensor.altoMm} mm · ${sensor.tamanoPixelUm} µm · ${sensor.bitsProfundidad} bits)`,
    `- **Mosaico:** ${mosaico.panelesX}×${mosaico.panelesY} paneles · Solapamiento ${mosaico.solapamientoPct}% · Rotación ${Math.round(mosaico.rotacionGrados)}°`,
    '',
    '## Telemetría Óptica y Regla NPF',
    '',
    '| Parámetro | Valor |',
    '| --- | ---: |',
    `| Focal efectiva / Relación f | ${resultado.distanciaFocalEfectivaMm.toFixed(0)} mm · f/${resultado.relacionFocal.toFixed(1)} |`,
    `| FOV por panel | ${resultado.fovPanelAnchoDeg.toFixed(2)}° × ${resultado.fovPanelAltoDeg.toFixed(2)}° (${resultado.fovPanelAnchoArcmin.toFixed(1)}' × ${resultado.fovPanelAltoArcmin.toFixed(1)}') |`,
    `| FOV total del mosaico | ${resultado.fovTotalAnchoDeg.toFixed(2)}° × ${resultado.fovTotalAltoDeg.toFixed(2)}° |`,
    `| Escala de placa | ${resultado.escalaPlacaArcsecPx.toFixed(2)}"/px |`,
    `| Límite de Dawes | ${resultado.resolucionDawesArcsec.toFixed(2)}" |`,
    `| Evaluación frente a seeing (${seeingArcsec.toFixed(1)}") | ${escaparCeldaMarkdown(formatearEtiquetaMuestreo(resultado.evaluacionMuestreo))} |`,
    `| Regla NPF (k = ${factorToleranciaNpf}) | ${resultado.exposicionNpfSeg.toFixed(1)} s${resultado.cercaPoloCeleste ? ' (acotado cerca del polo)' : ''} |`,
    `| Regla del 500 (referencia) | ${resultado.exposicionRegla500Seg.toFixed(1)} s |`,
    '',
    '## Plan de Integración Nocturna (Estimaciones orientativas)',
    '',
    `- **Seguimiento:** ${modoTexto}`,
    `- **Ventana útil (${escaparCeldaMarkdown(timezone)}):** ${escaparCeldaMarkdown(ventanaTexto)}`,
  ];

  if (resumenHorizonte) {
    const etiquetaEstado = formatearEtiquetaEstadoHorizonteAstrofoto(resumenHorizonte.estado);
    const detallePerdida =
      resumenHorizonte.minutosPerdidosPorHorizonte > 0
        ? ` · −${resumenHorizonte.minutosPerdidosPorHorizonte} min por obstrucción (horizonte ${Math.round(resumenHorizonte.altitudHorizonteCulminacionGrados)}° en culminación)`
        : '';
    lineas.push(
      `- **Horizonte local y cobertura:** ${escaparCeldaMarkdown(etiquetaEstado)} · ${resumenHorizonte.minutosUtilesEfectivos} min útiles · ${resumenHorizonte.minutosPorPanelEfectivos} min/panel${escaparCeldaMarkdown(detallePerdida)}`
    );
    if (resumenHorizonte.avisoCobertura) {
      lineas.push(`- **Aviso de cobertura:** ${escaparCeldaMarkdown(resumenHorizonte.avisoCobertura)}`);
    }
  } else if (tieneHorizonteNoDespejado) {
    lineas.push(
      `- **Horizonte local:** Perfil activo (${escaparCeldaMarkdown(generarFirmaPerfilHorizonte(perfilHorizonte))})`
    );
  }

  lineas.push(
    `- **Subexposición por toma:** ${plan.subexposicionSeg} s`,
    `- **Tomas Light:** ${plan.tomasLightPorPanel} por panel (${plan.tomasLightTotales} totales)`,
    `- **Calibración recomendada:** ${plan.tomasDark} Darks · ${plan.tomasFlat} Flats · ${plan.tomasBias} Bias`,
    `- **Integración total estimada:** ${plan.integracionTotalMinutos.toFixed(1)} min`,
    `- **Almacenamiento orientativo (RAW/FITS):** ${formatearEspacioDisco(plan.espacioEstimadoMb)}`,
    `- **Nota de cielo:** ${escaparCeldaMarkdown(plan.notaCielo)}`,
    ''
  );

  return lineas.join('\n');
}

/**
 * Descarga un archivo local de texto (`.md` o `.json`) difiriendo la revocación del Blob
 * para compatibilidad con WebView/Capacitor Android.
 */
export function descargarArchivoAstrofoto(
  contenido: string,
  nombreArchivo: string,
  tipoMime: 'text/markdown;charset=utf-8' | 'application/json;charset=utf-8'
): boolean {
  return descargarArchivoTextoLocal(contenido, nombreArchivo, tipoMime);
}

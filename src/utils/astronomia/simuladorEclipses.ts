import * as Astronomy from 'astronomy-engine';
import type {
  DetalleEclipseEfemeride,
  EstadoSimulacionEclipse,
  FaseContactoEclipse,
  FaseInstantaneaEclipse,
} from '../../types/astronomy';
import { normalizarZonaHoraria } from '../lunarCalculations';
import {
  calcularFraccionAreaSolapadaDiscos,
  formatearFechaHoraIana,
} from './efemeridesAnuales';

const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 3_600_000;
/** Fracción de margen temporal antes del primer contacto y después del último para observar ingreso y salida. */
const FRACCION_MARGEN_EXTERIOR = 0.06;

interface NodoTrayectoriaEclipse {
  instanteMs: number;
  dxNorm: number;
}

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function esEclipseLunar(tipo: DetalleEclipseEfemeride['tipo']): boolean {
  return (
    tipo === 'lunar_total' ||
    tipo === 'lunar_parcial' ||
    tipo === 'lunar_penumbral'
  );
}

function obtenerLimitesTemporalesSimulacion(detalle: DetalleEclipseEfemeride): {
  inicioEclipseMs: number;
  maximoEclipseMs: number;
  finEclipseMs: number;
  inicioVentanaMs: number;
  finVentanaMs: number;
} {
  const maxParsed = Date.parse(detalle.instanteMaximoIsoUtc);
  const maximoEclipseMs = Number.isFinite(maxParsed) ? maxParsed : Date.UTC(2026, 7, 12, 18, 30, 0);

  const iniParsed = Date.parse(detalle.instanteInicioIsoUtc);
  const finParsed = Date.parse(detalle.instanteFinIsoUtc);

  const semiDuracionRespaldoMs =
    Number.isFinite(detalle.duracionTotalMin) && detalle.duracionTotalMin > 0
      ? (detalle.duracionTotalMin * MS_POR_MINUTO) / 2
      : 90 * MS_POR_MINUTO;

  const inicioEclipseMs =
    Number.isFinite(iniParsed) && iniParsed < maximoEclipseMs
      ? iniParsed
      : maximoEclipseMs - semiDuracionRespaldoMs;

  const finEclipseMs =
    Number.isFinite(finParsed) && finParsed > maximoEclipseMs
      ? finParsed
      : maximoEclipseMs + semiDuracionRespaldoMs;

  const duracionBaseMs = Math.max(MS_POR_MINUTO, finEclipseMs - inicioEclipseMs);
  const margenMs = Math.max(4 * MS_POR_MINUTO, Math.round(duracionBaseMs * FRACCION_MARGEN_EXTERIOR));

  return {
    inicioEclipseMs,
    maximoEclipseMs,
    finEclipseMs,
    inicioVentanaMs: inicioEclipseMs - margenMs,
    finVentanaMs: finEclipseMs + margenMs,
  };
}

function distanciaCentroEnContacto(
  codigo: FaseContactoEclipse,
  radioOcultadorNorm: number,
  radioPenumbraNorm: number,
  separacionMinimaNorm: number
): number {
  switch (codigo) {
    case 'P1':
    case 'P4':
      return Math.max(separacionMinimaNorm, 1 + radioPenumbraNorm);
    case 'U1':
    case 'U4':
    case 'C1':
    case 'C4':
      return Math.max(separacionMinimaNorm, 1 + radioOcultadorNorm);
    case 'U2':
    case 'U3':
    case 'C2':
    case 'C3':
      return Math.max(separacionMinimaNorm, Math.abs(radioOcultadorNorm - 1));
    case 'MAX':
      return separacionMinimaNorm;
  }
}

function construirNodosTrayectoria(
  detalle: DetalleEclipseEfemeride,
  inicioVentanaMs: number,
  maximoEclipseMs: number,
  finVentanaMs: number,
  radioOcultadorNorm: number,
  radioPenumbraNorm: number,
  separacionMinimaNorm: number
): NodoTrayectoriaEclipse[] {
  const nodosContactos: NodoTrayectoriaEclipse[] = [];

  for (const contacto of detalle.contactos) {
    const tMs = Date.parse(contacto.instanteIsoUtc);
    if (!Number.isFinite(tMs)) continue;

    if (contacto.codigo === 'MAX') {
      nodosContactos.push({ instanteMs: tMs, dxNorm: 0 });
      continue;
    }

    const distanciaObjetivo = distanciaCentroEnContacto(
      contacto.codigo,
      radioOcultadorNorm,
      radioPenumbraNorm,
      separacionMinimaNorm
    );
    const magnitudDx = Math.sqrt(
      Math.max(0, distanciaObjetivo * distanciaObjetivo - separacionMinimaNorm * separacionMinimaNorm)
    );
    const signo = tMs <= maximoEclipseMs ? -1 : 1;
    nodosContactos.push({
      instanteMs: tMs,
      dxNorm: signo * magnitudDx,
    });
  }

  if (!nodosContactos.some((n) => Math.abs(n.instanteMs - maximoEclipseMs) < 1000)) {
    nodosContactos.push({ instanteMs: maximoEclipseMs, dxNorm: 0 });
  }

  nodosContactos.sort((a, b) => a.instanteMs - b.instanteMs);

  const radioExterior =
    esEclipseLunar(detalle.tipo) && radioPenumbraNorm > 0
      ? 1 + radioPenumbraNorm
      : 1 + radioOcultadorNorm;
  const dxBordeExterior = Math.sqrt(
    Math.max(0.25, radioExterior * radioExterior - separacionMinimaNorm * separacionMinimaNorm)
  );
  const dxFuera = dxBordeExterior * 1.18;

  const primerDx = nodosContactos[0]?.dxNorm ?? -dxBordeExterior;
  const ultimoDx = nodosContactos[nodosContactos.length - 1]?.dxNorm ?? dxBordeExterior;

  return [
    {
      instanteMs: inicioVentanaMs,
      dxNorm: Math.min(primerDx - 0.18, -dxFuera),
    },
    ...nodosContactos,
    {
      instanteMs: finVentanaMs,
      dxNorm: Math.max(ultimoDx + 0.18, dxFuera),
    },
  ];
}

function interpolarDxEnNodos(
  nodos: ReadonlyArray<NodoTrayectoriaEclipse>,
  instanteMs: number
): number {
  if (nodos.length === 0) return 0;
  if (instanteMs <= nodos[0].instanteMs) return nodos[0].dxNorm;
  const ultimo = nodos[nodos.length - 1];
  if (instanteMs >= ultimo.instanteMs) return ultimo.dxNorm;

  for (let i = 0; i < nodos.length - 1; i += 1) {
    const actual = nodos[i];
    const siguiente = nodos[i + 1];
    if (instanteMs >= actual.instanteMs && instanteMs <= siguiente.instanteMs) {
      const span = siguiente.instanteMs - actual.instanteMs;
      if (span <= 0) return actual.dxNorm;
      const t = (instanteMs - actual.instanteMs) / span;
      return actual.dxNorm + (siguiente.dxNorm - actual.dxNorm) * t;
    }
  }

  return 0;
}

function buscarInstanteContacto(
  detalle: DetalleEclipseEfemeride,
  codigo: FaseContactoEclipse
): number | null {
  const encontrado = detalle.contactos.find((c) => c.codigo === codigo);
  if (!encontrado) return null;
  const ms = Date.parse(encontrado.instanteIsoUtc);
  return Number.isFinite(ms) ? ms : null;
}

function clasificarFaseInstantanea(
  detalle: DetalleEclipseEfemeride,
  instanteMs: number,
  inicioEclipseMs: number,
  maximoEclipseMs: number,
  finEclipseMs: number
): { faseActiva: FaseInstantaneaEclipse; etiquetaFase: string } {
  const toleranciaMs = 500;
  if (instanteMs < inicioEclipseMs - toleranciaMs) {
    return {
      faseActiva: 'fuera',
      etiquetaFase: 'Previo al primer contacto',
    };
  }
  if (instanteMs > finEclipseMs + toleranciaMs) {
    return {
      faseActiva: 'fuera',
      etiquetaFase: 'Eclipse finalizado',
    };
  }

  if (esEclipseLunar(detalle.tipo)) {
    const tU2 = buscarInstanteContacto(detalle, 'U2');
    const tU3 = buscarInstanteContacto(detalle, 'U3');
    if (tU2 !== null && tU3 !== null && instanteMs >= tU2 && instanteMs <= tU3) {
      return {
        faseActiva: 'totalidad',
        etiquetaFase: 'Totalidad lunar (inmersión en umbra)',
      };
    }

    const tU1 = buscarInstanteContacto(detalle, 'U1');
    const tU4 = buscarInstanteContacto(detalle, 'U4');
    if (tU1 !== null && tU4 !== null && instanteMs >= tU1 && instanteMs <= tU4) {
      return instanteMs <= maximoEclipseMs
        ? {
            faseActiva: 'parcial_inicio',
            etiquetaFase: 'Fase parcial umbral (ingreso)',
          }
        : {
            faseActiva: 'parcial_fin',
            etiquetaFase: 'Fase parcial umbral (salida)',
          };
    }

    return instanteMs <= maximoEclipseMs
      ? {
          faseActiva: 'penumbral_inicio',
          etiquetaFase: 'Fase penumbral (ingreso)',
        }
      : {
          faseActiva: 'penumbral_fin',
          etiquetaFase: 'Fase penumbral (salida)',
        };
  }

  // Eclipse solar
  const tC2 = buscarInstanteContacto(detalle, 'C2');
  const tC3 = buscarInstanteContacto(detalle, 'C3');
  if (tC2 !== null && tC3 !== null && instanteMs >= tC2 && instanteMs <= tC3) {
    if (detalle.tipo === 'solar_anular') {
      return {
        faseActiva: 'anularidad',
        etiquetaFase: 'Anularidad solar (anillo de fuego)',
      };
    }
    return {
      faseActiva: 'totalidad',
      etiquetaFase: 'Totalidad solar (corona visible)',
    };
  }

  return instanteMs <= maximoEclipseMs
    ? {
        faseActiva: 'parcial_inicio',
        etiquetaFase: 'Fase parcial solar (ingreso)',
      }
    : {
        faseActiva: 'parcial_fin',
        etiquetaFase: 'Fase parcial solar (salida)',
      };
}

/**
 * Calcula el progreso normalizado `[0, 1]` exacto correspondiente a un contacto
 * real (`P1..P4` o `C1..C4` o `MAX`) dentro de la línea temporal del simulador.
 */
export function calcularProgresoDeContacto(
  detalle: DetalleEclipseEfemeride,
  codigoContacto: FaseContactoEclipse
): number {
  const { inicioVentanaMs, maximoEclipseMs, finVentanaMs } =
    obtenerLimitesTemporalesSimulacion(detalle);
  const span = finVentanaMs - inicioVentanaMs;
  if (!Number.isFinite(span) || span <= 0) return 0.5;

  const tContacto = buscarInstanteContacto(detalle, codigoContacto) ?? maximoEclipseMs;
  return Number(acotar((tContacto - inicioVentanaMs) / span, 0, 1).toFixed(6));
}

/**
 * Evalúa en `O(1)` el estado geométrico, fotométrico y topocéntrico instantáneo
 * de un eclipse lunar o solar para cualquier posición `progresoNorm` (`[0, 1]`) del scrubber.
 * Nunca lanza excepciones ante entradas fuera de rango o `NaN`/`Infinity`.
 */
export function evaluarEstadoSimulacionEclipse(
  detalle: DetalleEclipseEfemeride,
  progresoNorm: number,
  latitud: number,
  longitud: number,
  elevacionMetros = 0,
  zonaHorariaIana = 'UTC'
): EstadoSimulacionEclipse {
  const progresoSeguro = Number.isFinite(progresoNorm) ? acotar(progresoNorm, 0, 1) : 0.5;
  const latSegura = Number.isFinite(latitud) ? acotar(latitud, -90, 90) : 0;
  const lonSegura = Number.isFinite(longitud) ? acotar(longitud, -180, 180) : 0;
  const elevSegura = Number.isFinite(elevacionMetros) ? acotar(elevacionMetros, -500, 9000) : 0;
  const tzSegura = normalizarZonaHoraria(zonaHorariaIana, latSegura, lonSegura);

  const lunar = esEclipseLunar(detalle.tipo);
  const radioOcultadorNorm =
    Number.isFinite(detalle.radioOcultadorNorm) && detalle.radioOcultadorNorm > 0.1
      ? detalle.radioOcultadorNorm
      : lunar
        ? 2.65
        : 1.02;
  const radioPenumbraNorm =
    lunar && Number.isFinite(detalle.radioPenumbraNorm) && detalle.radioPenumbraNorm > 0
      ? detalle.radioPenumbraNorm
      : lunar
        ? 4.7
        : 0;
  const separacionMinimaNorm =
    Number.isFinite(detalle.separacionMinimaNorm) && detalle.separacionMinimaNorm >= 0
      ? detalle.separacionMinimaNorm
      : 0.25;

  const {
    inicioEclipseMs,
    maximoEclipseMs,
    finEclipseMs,
    inicioVentanaMs,
    finVentanaMs,
  } = obtenerLimitesTemporalesSimulacion(detalle);

  const instanteMs = Math.round(
    inicioVentanaMs + (finVentanaMs - inicioVentanaMs) * progresoSeguro
  );
  const fechaActual = new Date(
    Number.isFinite(instanteMs) ? instanteMs : Date.UTC(2026, 7, 12, 18, 30, 0)
  );

  const nodos = construirNodosTrayectoria(
    detalle,
    inicioVentanaMs,
    maximoEclipseMs,
    finVentanaMs,
    radioOcultadorNorm,
    radioPenumbraNorm,
    separacionMinimaNorm
  );

  const desplazamientoXNorm = Number(interpolarDxEnNodos(nodos, fechaActual.getTime()).toFixed(4));
  const desplazamientoYNorm = Number(separacionMinimaNorm.toFixed(4));
  const distanciaCentros = Math.hypot(desplazamientoXNorm, desplazamientoYNorm);

  const fraccionOscurecida = Number(
    calcularFraccionAreaSolapadaDiscos(radioOcultadorNorm, distanciaCentros).toFixed(4)
  );

  let magnitudInstantanea: number;
  if (detalle.tipo === 'lunar_penumbral') {
    magnitudInstantanea =
      distanciaCentros < 1 + radioPenumbraNorm
        ? Number(Math.max(0, (1 + radioPenumbraNorm - distanciaCentros) / 2).toFixed(3))
        : 0;
  } else {
    magnitudInstantanea =
      distanciaCentros < 1 + radioOcultadorNorm
        ? Number(Math.max(0, (1 + radioOcultadorNorm - distanciaCentros) / 2).toFixed(3))
        : 0;
  }

  const { faseActiva, etiquetaFase } = clasificarFaseInstantanea(
    detalle,
    fechaActual.getTime(),
    inicioEclipseMs,
    maximoEclipseMs,
    finEclipseMs
  );

  let altitudDeg = 0;
  let azimutDeg = 180;
  try {
    const observador = new Astronomy.Observer(latSegura, lonSegura, elevSegura);
    const cuerpo = lunar ? Astronomy.Body.Moon : Astronomy.Body.Sun;
    // Protección ante fechas extremas corruptas fuera del rango de efemérides
    if (Math.abs(fechaActual.getTime()) < 8_000_000 * MS_POR_HORA) {
      const eq = Astronomy.Equator(cuerpo, fechaActual, observador, true, true);
      const hor = Astronomy.Horizon(fechaActual, observador, eq.ra, eq.dec, 'normal');
      altitudDeg = Number.isFinite(hor.altitude) ? Number(hor.altitude.toFixed(1)) : 0;
      azimutDeg = Number.isFinite(hor.azimuth) ? Number(hor.azimuth.toFixed(1)) : 180;
    }
  } catch {
    altitudDeg = 0;
    azimutDeg = 180;
  }

  const desfaseRespectoMaxMin = Number(
    ((fechaActual.getTime() - maximoEclipseMs) / MS_POR_MINUTO).toFixed(1)
  );

  return {
    progresoNorm: Number(progresoSeguro.toFixed(6)),
    instanteIsoUtc: fechaActual.toISOString(),
    fechaHoraLocalTexto: formatearFechaHoraIana(fechaActual, tzSegura),
    desfaseRespectoMaxMin,
    desplazamientoXNorm,
    desplazamientoYNorm,
    radioOcultadorNorm,
    radioPenumbraNorm,
    fraccionOscurecida,
    magnitudInstantanea,
    faseActiva,
    etiquetaFase,
    altitudDeg,
    azimutDeg,
    visibleEnObservador: altitudDeg > 0,
  };
}

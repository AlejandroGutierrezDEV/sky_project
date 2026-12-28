import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { OpcionesVibracionAlineacion } from '../types/astronomy';
import { esPlataformaNativaSegura } from './entornoNativo';

export const COOLDOWN_HAPTICA_ALINEACION_MS = 1500;

export interface EstadoHapticaAlineacion {
  idAlineadoPrevio: string | null;
  precisionAltaPrevia: boolean;
  ultimoDisparoMs: number;
}

export interface EvaluacionHapticaAlineacion {
  debeVibrar: boolean;
  opciones: OpcionesVibracionAlineacion;
  siguienteEstado: EstadoHapticaAlineacion;
}

export function crearEstadoHapticaInicial(): EstadoHapticaAlineacion {
  return {
    idAlineadoPrevio: null,
    precisionAltaPrevia: false,
    ultimoDisparoMs: Number.NEGATIVE_INFINITY,
  };
}

/**
 * Evalúa si la transición de alineación actual debe emitir un pulso háptico único:
 * - Solo dispara al entrar en el margen (`!estabaAlineado && estaAlineado`), al cambiar de astro
 *   alineado, o al pasar de acimut alineado a acimut + altitud alineados.
 * - Respeta un cooldown mínimo de 1500 ms para evitar vibraciones repetitivas en el borde ±8°.
 */
export function evaluarTransicionHapticaAlineacion(
  estadoPrevio: EstadoHapticaAlineacion,
  idAlineadoActual: string | null,
  precisionAltaActual: boolean,
  ahoraMs: number
): EvaluacionHapticaAlineacion {
  const estabaAlineado = estadoPrevio.idAlineadoPrevio !== null;
  const estaAlineado = idAlineadoActual !== null;

  const entradaOCambioObjetivo =
    (!estabaAlineado && estaAlineado) ||
    (estaAlineado && estadoPrevio.idAlineadoPrevio !== idAlineadoActual);

  const mejoraAPrecisionAlta =
    estaAlineado &&
    estadoPrevio.idAlineadoPrevio === idAlineadoActual &&
    !estadoPrevio.precisionAltaPrevia &&
    precisionAltaActual;

  const cooldownCumplido = ahoraMs - estadoPrevio.ultimoDisparoMs >= COOLDOWN_HAPTICA_ALINEACION_MS;
  const debeVibrar = (entradaOCambioObjetivo || mejoraAPrecisionAlta) && cooldownCumplido;

  return {
    debeVibrar,
    opciones: {
      habilitada: debeVibrar,
      precisionAlta: estaAlineado && precisionAltaActual,
    },
    siguienteEstado: {
      idAlineadoPrevio: idAlineadoActual,
      precisionAltaPrevia: estaAlineado && precisionAltaActual,
      ultimoDisparoMs: debeVibrar ? ahoraMs : estadoPrevio.ultimoDisparoMs,
    },
  };
}

/**
 * Emite una vibración háptica nativa con `@capacitor/haptics` en plataformas nativas.
 * En entorno web/escritorio degrada de forma transparente a no-op silencioso.
 */
export async function dispararVibracionAlineacion(
  opciones: OpcionesVibracionAlineacion
): Promise<boolean> {
  if (!opciones.habilitada || !esPlataformaNativaSegura()) {
    return false;
  }

  try {
    await Haptics.impact({
      style: opciones.precisionAlta ? ImpactStyle.Medium : ImpactStyle.Light,
    });
    return true;
  } catch {
    return false;
  }
}

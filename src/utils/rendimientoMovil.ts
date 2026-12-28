import { detectarCapacidadesEntornoMovil } from './entornoNativo';

export type NivelPerfilGrafico = 'alto' | 'equilibrado' | 'ahorro';

export interface EntradasPerfilGrafico {
  dprDispositivo: number;
  esMovilOTactil: boolean;
  esWebViewAndroid: boolean;
  nucleosCpu: number | null;
  memoriaRamGb: number | null;
  movimientoReducido: boolean;
  dprMaximoBase?: number;
}

export interface ResultadoDprLienzo {
  perfil: NivelPerfilGrafico;
  dprEfectivo: number;
  anchoBufferPx: number;
  altoBufferPx: number;
  fueLimitadoPorArea: boolean;
}

interface NavigatorConCapacidades extends Navigator {
  readonly deviceMemory?: number;
}

export const DPR_MAXIMO_DEFECTO = 3;
export const DPR_LIMITE_EQUILIBRADO = 2;
export const DPR_LIMITE_AHORRO = 1.5;
export const MAX_PIXELES_LIENZO_MOVIL = 3_000_000;
const BREAKPOINT_MOVIL_GRAFICO_PX = 768;
const UMBRAL_NUCLEOS_AHORRO = 4;
const UMBRAL_MEMORIA_RAM_AHORRO_GB = 3;
const DPR_MINIMO_SEGURO = 0.25;

function normalizarPositivoOValor(valor: number | undefined, respaldo: number): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    return respaldo;
  }
  return valor;
}

function leerNumeroCapacidad(valor: unknown): number | null {
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) {
    return null;
  }
  return valor;
}

function redondearDprSeguro(valor: number, haciaAbajo: boolean): number {
  const factor = 1000;
  return haciaAbajo
    ? Math.floor(valor * factor) / factor
    : Math.round(valor * factor) / factor;
}

/**
 * Clasifica el perfil térmico/gráfico del dispositivo a partir de sus capacidades
 * de hardware y entorno de ejecución:
 * - `'ahorro'`: dispositivos con `nucleosCpu <= 4` o `memoriaRamGb <= 3` (DPR <= 1.5).
 * - `'equilibrado'`: dispositivos móviles, táctiles o WebView Android estándar (DPR <= 2).
 * - `'alto'`: escritorio o entornos de alta capacidad sin restricciones térmicas (DPR <= base).
 */
export function clasificarPerfilGraficoMovil(
  entradas: Readonly<EntradasPerfilGrafico>
): NivelPerfilGrafico {
  const nucleos = leerNumeroCapacidad(entradas.nucleosCpu);
  const memoriaRam = leerNumeroCapacidad(entradas.memoriaRamGb);

  if (
    (nucleos !== null && nucleos <= UMBRAL_NUCLEOS_AHORRO) ||
    (memoriaRam !== null && memoriaRam <= UMBRAL_MEMORIA_RAM_AHORRO_GB)
  ) {
    return 'ahorro';
  }

  if (entradas.esMovilOTactil || entradas.esWebViewAndroid) {
    return 'equilibrado';
  }

  return 'alto';
}

/**
 * Calcula de forma pura y defensiva el `devicePixelRatio` efectivo y las dimensiones
 * físicas del buffer de un `<canvas>`, aplicando límites térmicos por perfil y un tope
 * de área total en móvil/WebView (`MAX_PIXELES_LIENZO_MOVIL`) sin distorsionar el aspecto.
 */
export function calcularDprLienzoAdaptativo(
  anchoCss: number,
  altoCss: number,
  entradas: Readonly<EntradasPerfilGrafico>
): ResultadoDprLienzo {
  const anchoSeguro = normalizarPositivoOValor(anchoCss, 1);
  const altoSeguro = normalizarPositivoOValor(altoCss, 1);
  const dprDispositivoSeguro = normalizarPositivoOValor(entradas.dprDispositivo, 1);
  const dprMaximoBaseSeguro = normalizarPositivoOValor(
    entradas.dprMaximoBase,
    DPR_MAXIMO_DEFECTO
  );

  const perfil = clasificarPerfilGraficoMovil(entradas);

  let techoPerfil = dprMaximoBaseSeguro;
  if (perfil === 'ahorro') {
    techoPerfil = Math.min(dprMaximoBaseSeguro, DPR_LIMITE_AHORRO);
  } else if (perfil === 'equilibrado') {
    techoPerfil = Math.min(dprMaximoBaseSeguro, DPR_LIMITE_EQUILIBRADO);
  }

  let dprEfectivo = Math.min(dprDispositivoSeguro, techoPerfil);
  let fueLimitadoPorArea = false;

  const aplicarTopeArea = entradas.esMovilOTactil || entradas.esWebViewAndroid;
  const areaCss = anchoSeguro * altoSeguro;

  if (aplicarTopeArea && areaCss * dprEfectivo * dprEfectivo > MAX_PIXELES_LIENZO_MOVIL) {
    const dprLimiteArea = Math.sqrt(MAX_PIXELES_LIENZO_MOVIL / areaCss);
    if (dprLimiteArea < dprEfectivo) {
      dprEfectivo = Math.max(DPR_MINIMO_SEGURO, redondearDprSeguro(dprLimiteArea, true));
      fueLimitadoPorArea = true;
    }
  } else {
    dprEfectivo = redondearDprSeguro(dprEfectivo, false);
  }

  let anchoBufferPx = Math.max(1, Math.round(anchoSeguro * dprEfectivo));
  let altoBufferPx = Math.max(1, Math.round(altoSeguro * dprEfectivo));

  if (fueLimitadoPorArea && anchoBufferPx * altoBufferPx > MAX_PIXELES_LIENZO_MOVIL) {
    anchoBufferPx = Math.max(1, Math.floor(anchoSeguro * dprEfectivo));
    altoBufferPx = Math.max(1, Math.floor(altoSeguro * dprEfectivo));
  }

  return {
    perfil,
    dprEfectivo,
    anchoBufferPx,
    altoBufferPx,
    fueLimitadoPorArea,
  };
}

function detectarMovilOTactilSeguro(esNativo: boolean, esWebViewAndroid: boolean): boolean {
  if (esNativo || esWebViewAndroid) return true;
  if (typeof window === 'undefined') return false;
  if (window.innerWidth > 0 && window.innerWidth < BREAKPOINT_MOVIL_GRAFICO_PX) {
    return true;
  }
  try {
    if (typeof window.matchMedia === 'function') {
      return Boolean(window.matchMedia('(pointer: coarse)').matches);
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Recopila de forma defensiva las capacidades del navegador/WebView actual reutilizando
 * `detectarCapacidadesEntornoMovil` (SSOT en `src/utils/entornoNativo.ts`).
 */
export function obtenerEntradasPerfilGraficoDesdeEntorno(
  dprMaximoBase: number = DPR_MAXIMO_DEFECTO
): EntradasPerfilGrafico {
  const capacidades = detectarCapacidadesEntornoMovil();
  const dprDispositivo =
    typeof window !== 'undefined'
      ? normalizarPositivoOValor(window.devicePixelRatio, 1)
      : 1;

  const navegador: NavigatorConCapacidades | null =
    typeof navigator !== 'undefined' ? (navigator as NavigatorConCapacidades) : null;

  const nucleosCpu = navegador ? leerNumeroCapacidad(navegador.hardwareConcurrency) : null;
  const memoriaRamGb = navegador ? leerNumeroCapacidad(navegador.deviceMemory) : null;

  return {
    dprDispositivo,
    esMovilOTactil: detectarMovilOTactilSeguro(
      capacidades.esNativo,
      capacidades.esWebViewAndroid
    ),
    esWebViewAndroid: capacidades.esWebViewAndroid,
    nucleosCpu,
    memoriaRamGb,
    movimientoReducido: capacidades.movimientoReducido,
    dprMaximoBase: normalizarPositivoOValor(dprMaximoBase, DPR_MAXIMO_DEFECTO),
  };
}

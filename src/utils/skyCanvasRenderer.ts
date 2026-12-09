import type {
  AstroSeleccionado,
  CategoriaAstro,
  CelestialThemePalette,
  ConstelacionCalculada,
  CuerpoCeleste,
  EstrellaCalculada,
  InstrumentoObservacion,
  MessierCalculado,
  ParametrosProyeccionBoveda,
  PuntoProyectadoBoveda,
  PuntoTrayectoria,
  TemaVisual,
  TipoObjetoMessier,
} from '../types/astronomy';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import {
  proyectarCoordenadasHorizontalesBase,
  recortarSegmentoAlHorizonte,
} from './skyProjection';

export interface PuntoProyectado {
  x: number;
  y: number;
  escala: number;
  profundidad: number;
}

export interface ObjetoHover {
  id: string;
  categoria: CategoriaAstro;
  nombreCorto: string;
  nombre: string;
  subtitulo: string;
  altitud: number;
  acimut: number;
  magnitud: number | null;
  x: number;
  y: number;
}

export interface ConstelacionInteractiva {
  codigo: string;
  nombreEs: string;
  nombreLatin: string;
  centroAltitud: number;
  centroAcimut: number;
  xCentro: number;
  yCentro: number;
  segmentos2D: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

export interface CajaEtiqueta {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface EtiquetaPendiente {
  texto: string;
  x: number;
  y: number;
  color: string;
  fuente: string;
  alineacion: CanvasTextAlign;
  altura: number;
  sombraContraste?: boolean;
}

export const ETIQUETA_TIPO_MESSIER: Readonly<Record<TipoObjetoMessier, string>> = {
  Galaxia: 'Galaxia',
  Nebulosa: 'Nebulosa',
  CumuloGlobular: 'Cúmulo globular',
  CumuloAbierto: 'Cúmulo abierto',
  RemanenteSupernova: 'Remanente supernova',
  Asterismo: 'Asterismo',
};

export const ETIQUETA_INSTRUMENTO: Readonly<Record<InstrumentoObservacion, string>> = {
  'Ojo desnudo': 'Ojo desnudo',
  Prismaticos: 'Prismáticos',
  Telescopio: 'Telescopio',
};

/** Umbrales de histéresis espacial (px lógicos) y estabilización temporal de hover en la bóveda. */
export const RADIO_CAPTURA_HOVER_PX = 12;
export const RADIO_RETENCION_HOVER_PX = 24;
export const RADIO_DESPLAZAMIENTO_HOVER_PX = 8;
export const RETARDO_ESTABILIZACION_HOVER_MS = 70;

const PRIORIDAD_CATEGORIA_HOVER: Readonly<Record<CategoriaAstro, number>> = {
  cuerpo: 4,
  messier: 3,
  estrella: 2,
  constelacion: 1,
};

/** Calcula la distancia euclídea mínima entre un punto `(px, py)` y el segmento `[(x1, y1), (x2, y2)]`. */
export function distanciaPuntoASegmento(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function convertirConstelacionAObjetoHover(constelacion: ConstelacionInteractiva): ObjetoHover {
  return {
    id: constelacion.codigo,
    categoria: 'constelacion',
    nombreCorto: constelacion.nombreEs,
    nombre: constelacion.nombreEs,
    subtitulo: `Constelación · ${constelacion.nombreLatin}`,
    altitud: constelacion.centroAltitud,
    acimut: constelacion.centroAcimut,
    magnitud: null,
    x: constelacion.xCentro,
    y: constelacion.yCentro,
  };
}

function distanciaAConstelacionBase(
  xBase: number,
  yBase: number,
  constelacion: ConstelacionInteractiva
): number {
  let distMin = Math.hypot(constelacion.xCentro - xBase, constelacion.yCentro - yBase);
  for (const seg of constelacion.segmentos2D) {
    const dSeg = distanciaPuntoASegmento(xBase, yBase, seg.x1, seg.y1, seg.x2, seg.y2);
    if (dSeg < distMin) {
      distMin = dSeg;
    }
  }
  return distMin;
}

/**
 * Resuelve el astro bajo el puntero aplicando histéresis espacial para eliminar vibraciones:
 * - Sin objetivo fijado: exige distancia `<= 12 px` lógicos.
 * - Con objetivo fijado: lo retiene hasta superar `24 px` lógicos, salvo que aparezca otro astro
 *   significativamente más cercano (`< 8 px` lógicos) y más brillante (menor magnitud).
 */
export function resolverAstroHoverConHisteresis(
  xBase: number,
  yBase: number,
  nivelZoom: number,
  actual: ObjetoHover | null,
  interactivos: readonly ObjetoHover[],
  constelaciones: readonly ConstelacionInteractiva[]
): ObjetoHover | null {
  if (!Number.isFinite(xBase) || !Number.isFinite(yBase)) return null;
  const zoomSeguro = Number.isFinite(nivelZoom) && nivelZoom > 0 ? nivelZoom : 1;

  if (actual) {
    let actualizado: ObjetoHover | null = null;
    let distActualLogica = Number.POSITIVE_INFINITY;

    if (actual.categoria === 'constelacion') {
      const constEncontrada = constelaciones.find((c) => c.codigo === actual.id);
      if (constEncontrada) {
        distActualLogica = distanciaAConstelacionBase(xBase, yBase, constEncontrada) * zoomSeguro;
        actualizado = convertirConstelacionAObjetoHover(constEncontrada);
      }
    } else {
      const puntoEncontrado = interactivos.find(
        (item) => item.id === actual.id && item.categoria === actual.categoria
      );
      if (puntoEncontrado) {
        distActualLogica = Math.hypot(puntoEncontrado.x - xBase, puntoEncontrado.y - yBase) * zoomSeguro;
        actualizado = puntoEncontrado;
      }
    }

    if (actualizado && distActualLogica <= RADIO_RETENCION_HOVER_PX) {
      const magActual = actualizado.magnitud ?? 99;
      let mejorReemplazo: { obj: ObjetoHover; dist: number; mag: number } | null = null;

      for (const candidato of interactivos) {
        if (candidato.categoria === 'constelacion') continue;
        if (candidato.id === actualizado.id && candidato.categoria === actualizado.categoria) continue;
        const distLogica = Math.hypot(candidato.x - xBase, candidato.y - yBase) * zoomSeguro;
        if (distLogica >= RADIO_DESPLAZAMIENTO_HOVER_PX) continue;
        const magCandidato = candidato.magnitud ?? 99;
        if (magCandidato >= magActual) continue;
        if (actualizado.categoria !== 'constelacion' && distLogica >= distActualLogica) continue;

        if (
          !mejorReemplazo ||
          magCandidato < mejorReemplazo.mag ||
          (magCandidato === mejorReemplazo.mag && distLogica < mejorReemplazo.dist)
        ) {
          mejorReemplazo = { obj: candidato, dist: distLogica, mag: magCandidato };
        }
      }

      return mejorReemplazo ? mejorReemplazo.obj : actualizado;
    }
  }

  // Captura inicial (sin astro fijado o fuera del radio de retención de 24 px): exigir <= 12 px lógicos
  const candidatos: Array<{ obj: ObjetoHover; dist: number }> = [];
  let distMin = RADIO_CAPTURA_HOVER_PX;

  for (const obj of interactivos) {
    if (obj.categoria === 'constelacion') continue;
    const distLogica = Math.hypot(obj.x - xBase, obj.y - yBase) * zoomSeguro;
    if (distLogica <= RADIO_CAPTURA_HOVER_PX) {
      candidatos.push({ obj, dist: distLogica });
      if (distLogica < distMin) distMin = distLogica;
    }
  }

  if (candidatos.length > 0) {
    const cercanos = candidatos.filter((c) => c.dist <= distMin + 4);
    cercanos.sort((a, b) => {
      const diffPrio =
        PRIORIDAD_CATEGORIA_HOVER[b.obj.categoria] - PRIORIDAD_CATEGORIA_HOVER[a.obj.categoria];
      if (diffPrio !== 0) return diffPrio;
      const diffDist = a.dist - b.dist;
      if (Math.abs(diffDist) > 1.5) return diffDist;
      return (a.obj.magnitud ?? 99) - (b.obj.magnitud ?? 99);
    });
    return cercanos[0].obj;
  }

  let mejorConst: ConstelacionInteractiva | null = null;
  let distConstMin = RADIO_CAPTURA_HOVER_PX;

  for (const constelacion of constelaciones) {
    const distLogica = distanciaAConstelacionBase(xBase, yBase, constelacion) * zoomSeguro;
    if (distLogica <= distConstMin) {
      distConstMin = distLogica;
      mejorConst = constelacion;
    }
  }

  return mejorConst ? convertirConstelacionAObjetoHover(mejorConst) : null;
}

const CARDINALES = [
  { label: 'N', az: 0, destacar: true },
  { label: 'NE', az: 45, destacar: false },
  { label: 'E', az: 90, destacar: false },
  { label: 'SE', az: 135, destacar: false },
  { label: 'S', az: 180, destacar: false },
  { label: 'SO', az: 225, destacar: false },
  { label: 'O', az: 270, destacar: false },
  { label: 'NO', az: 315, destacar: false },
] as const;

export function adaptarPuntoProyectado(punto: PuntoProyectadoBoveda): PuntoProyectado {
  return {
    x: punto.x,
    y: punto.y,
    escala: punto.escala ?? 1,
    profundidad: punto.profundidad ?? 0,
  };
}

export function calcularEscalaFuenteZoom(nivelZoom: number): number {
  return nivelZoom > 1 ? 1 / Math.pow(nivelZoom, 0.85) : 1;
}

export function dibujarTextoConHalo(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  colorTexto: string,
  colorHalo: string,
  grosorHalo = 3
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = grosorHalo;
  ctx.strokeStyle = colorHalo;
  ctx.strokeText(texto, x, y);
  ctx.fillStyle = colorTexto;
  ctx.fillText(texto, x, y);
  ctx.restore();
}

export function obtenerColorEstrellaBV(
  bv: number | undefined,
  tema: TemaVisual,
  fallback: string
): string {
  if (tema === 'rojo') return fallback;
  if (bv === undefined || !Number.isFinite(bv)) return fallback;
  if (tema === 'claro') {
    if (bv < 0.0) return '#1d4ed8';
    if (bv < 0.4) return '#1e40af';
    if (bv < 0.8) return '#0f172a';
    if (bv < 1.3) return '#92400e';
    return '#991b1b';
  }
  if (bv < 0.0) return '#93c5fd';
  if (bv < 0.4) return '#e0f2fe';
  if (bv < 0.8) return '#fef9c3';
  if (bv < 1.3) return '#fed7aa';
  return '#fca5a5';
}

export function intentarReservarEtiqueta(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  cajas: CajaEtiqueta[],
  anchoCanvas: number,
  altoCanvas: number,
  alineacion: CanvasTextAlign = 'left',
  alturaTexto = 11
): boolean {
  const ancho = ctx.measureText(texto).width;
  const margen = 3;
  const x1 =
    alineacion === 'center'
      ? x - ancho / 2
      : alineacion === 'right'
        ? x - ancho
        : x;
  const x2 = x1 + ancho;
  const y1 = y - alturaTexto;
  const y2 = y + 2;

  if (x1 < 10 || x2 > anchoCanvas - 10 || y1 < 10 || y2 > altoCanvas - 10) {
    return false;
  }

  for (const caja of cajas) {
    const separaX = x2 + margen < caja.x1 || x1 - margen > caja.x2;
    const separaY = y2 + margen < caja.y1 || y1 - margen > caja.y2;
    if (!separaX && !separaY) {
      return false;
    }
  }

  cajas.push({ x1, y1, x2, y2 });
  return true;
}

/**
 * Dibuja la retícula cenital astronómica minimalista (`+` de precisión, aro discontinuo tenue y `90°`)
 * para la vista `2d` del planisferio cenital, respetando los 3 temas visuales.
 */
function dibujarReticulaCenital2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  escala: number
): void {
  const radioAro = 7.5 * escala;
  const huecoCentro = 2.2 * escala;
  const largoBrazo = 9.5 * escala;

  const colores =
    tema === 'rojo'
      ? {
          cruz: 'rgba(239, 68, 68, 0.72)',
          aro: 'rgba(220, 38, 38, 0.5)',
          punto: 'rgba(239, 68, 68, 0.85)',
          etiqueta: 'rgba(239, 68, 68, 0.75)',
        }
      : tema === 'claro'
        ? {
            cruz: 'rgba(3, 105, 161, 0.72)',
            aro: 'rgba(2, 132, 199, 0.45)',
            punto: 'rgba(3, 105, 161, 0.85)',
            etiqueta: 'rgba(12, 74, 110, 0.78)',
          }
        : {
            cruz: 'rgba(125, 211, 252, 0.68)',
            aro: 'rgba(56, 189, 248, 0.42)',
            punto: 'rgba(186, 230, 253, 0.82)',
            etiqueta: 'rgba(125, 211, 252, 0.72)',
          };

  ctx.save();

  // Aro discontinuo tenue del cenit
  ctx.beginPath();
  ctx.setLineDash([2.2 * escala, 2.2 * escala]);
  ctx.arc(x, y, radioAro, 0, Math.PI * 2);
  ctx.lineWidth = 0.9 * escala;
  ctx.strokeStyle = colores.aro;
  ctx.stroke();
  ctx.setLineDash([]);

  // Cruz de precisión (+) con pequeño hueco central para no tapar astros cenitales
  ctx.beginPath();
  ctx.moveTo(x - largoBrazo, y);
  ctx.lineTo(x - huecoCentro, y);
  ctx.moveTo(x + huecoCentro, y);
  ctx.lineTo(x + largoBrazo, y);
  ctx.moveTo(x, y - largoBrazo);
  ctx.lineTo(x, y - huecoCentro);
  ctx.moveTo(x, y + huecoCentro);
  ctx.lineTo(x, y + largoBrazo);
  ctx.lineWidth = 1 * escala;
  ctx.lineCap = 'round';
  ctx.strokeStyle = colores.cruz;
  ctx.stroke();

  // Punto cenital mínimo
  ctx.beginPath();
  ctx.arc(x, y, 1 * escala, 0, Math.PI * 2);
  ctx.fillStyle = colores.punto;
  ctx.fill();

  // Etiqueta discreta 90° junto a la retícula cenital
  ctx.font = `${(9 * escala).toFixed(2)}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = colores.etiqueta;
  ctx.fillText('90°', x + radioAro + 2.5 * escala, y - radioAro + 2 * escala);

  ctx.restore();
}

/**
 * Dibuja la referencia del observador en la bóveda celeste respetando los 3 temas visuales:
 * - En modo `'2d'` (planisferio cenital): retícula cenital minimalista (`+`, aro discontinuo y `90°`).
 * - En modo `'3d'` (bóveda): silueta vectorial del observador sobre el centro del plano horizontal.
 * En modo Filtro Rojo (`tema === 'rojo'`) emplea estrictamente negro puro y rojo.
 */
export function dibujarMarcadorObservador(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  nivelZoom = 1,
  modo: '2d' | '3d' = '3d'
): void {
  const escala = 1 / Math.sqrt(Math.max(1, nivelZoom));

  if (modo === '2d') {
    dibujarReticulaCenital2D(ctx, x, y, tema, escala);
    return;
  }

  const radioHalo = 16 * escala;
  const radioAnillo = 10.5 * escala;

  const colores =
    tema === 'rojo'
      ? {
          haloInicio: 'rgba(220, 38, 38, 0.28)',
          haloFin: 'rgba(220, 38, 38, 0)',
          fondoAnillo: 'rgba(0, 0, 0, 0.88)',
          bordeAnillo: 'rgba(239, 68, 68, 0.85)',
          silueta: '#ef4444',
          marcas: 'rgba(220, 38, 38, 0.72)',
        }
      : tema === 'claro'
        ? {
            haloInicio: 'rgba(29, 78, 216, 0.18)',
            haloFin: 'rgba(29, 78, 216, 0)',
            fondoAnillo: 'rgba(248, 250, 252, 0.9)',
            bordeAnillo: 'rgba(29, 78, 216, 0.82)',
            silueta: '#1e3a8a',
            marcas: 'rgba(29, 78, 216, 0.65)',
          }
        : {
            haloInicio: 'rgba(56, 189, 248, 0.24)',
            haloFin: 'rgba(56, 189, 248, 0)',
            fondoAnillo: 'rgba(2, 6, 23, 0.72)',
            bordeAnillo: 'rgba(56, 189, 248, 0.78)',
            silueta: '#e0f2fe',
            marcas: 'rgba(56, 189, 248, 0.65)',
          };

  ctx.save();

  // Halo radial suave de estación del observador sobre el plano del horizonte
  const gradHalo = ctx.createRadialGradient(x, y, radioAnillo * 0.4, x, y, radioHalo);
  gradHalo.addColorStop(0, colores.haloInicio);
  gradHalo.addColorStop(1, colores.haloFin);
  ctx.beginPath();
  ctx.arc(x, y, radioHalo, 0, Math.PI * 2);
  ctx.fillStyle = gradHalo;
  ctx.fill();

  // Pequeñas marcas cardinales de retícula alrededor del anillo
  const inicioMarca = radioAnillo + 1.4 * escala;
  const finMarca = inicioMarca + 2.6 * escala;
  ctx.strokeStyle = colores.marcas;
  ctx.lineWidth = 1.15 * escala;
  ctx.beginPath();
  ctx.moveTo(x - finMarca, y);
  ctx.lineTo(x - inicioMarca, y);
  ctx.moveTo(x + inicioMarca, y);
  ctx.lineTo(x + finMarca, y);
  ctx.moveTo(x, y - finMarca);
  ctx.lineTo(x, y - inicioMarca);
  ctx.moveTo(x, y + inicioMarca);
  ctx.lineTo(x, y + finMarca);
  ctx.stroke();

  // Anillo base de posición
  ctx.beginPath();
  ctx.arc(x, y, radioAnillo, 0, Math.PI * 2);
  ctx.fillStyle = colores.fondoAnillo;
  ctx.fill();
  ctx.lineWidth = 1.25 * escala;
  ctx.strokeStyle = colores.bordeAnillo;
  ctx.stroke();

  // Silueta minimalista de persona: cabeza + hombros/torso estilizados
  ctx.fillStyle = colores.silueta;
  ctx.beginPath();
  ctx.arc(x, y - 3.1 * escala, 2.45 * escala, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x - 4.7 * escala, y + 5.7 * escala);
  ctx.quadraticCurveTo(x - 4.7 * escala, y + 0.5 * escala, x, y + 0.5 * escala);
  ctx.quadraticCurveTo(x + 4.7 * escala, y + 0.5 * escala, x + 4.7 * escala, y + 5.7 * escala);
  ctx.quadraticCurveTo(x, y + 7.2 * escala, x - 4.7 * escala, y + 5.7 * escala);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/** Color RGB (formato `r, g, b`) del halo atmosférico por tema: cian orbital, cobalto técnico o carmesí. */
function obtenerRgbHaloAtmosferico(tema: TemaVisual): string {
  if (tema === 'rojo') return '220, 38, 38';
  if (tema === 'claro') return '2, 132, 199';
  return '56, 189, 248';
}

/** Color de sombra/resplandor seguro por tema (estrictamente rojo en Filtro Rojo). */
function obtenerColorResplandorHorizonte(tema: TemaVisual): string {
  if (tema === 'rojo') return 'rgba(239, 68, 68, 0.52)';
  if (tema === 'claro') return 'rgba(2, 132, 199, 0.32)';
  return 'rgba(56, 189, 248, 0.58)';
}

/**
 * Halo atmosférico bioluminiscente exterior alrededor del disco del horizonte (vista 2D).
 * En tema oscuro combina cian eléctrico e índigo orbital; en Filtro Rojo emplea solo carmesí.
 */
export function dibujarHaloAtmosferico(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  tema: TemaVisual
): void {
  if (!(radio > 0)) return;
  const rgb = obtenerRgbHaloAtmosferico(tema);
  const intensidad = tema === 'claro' ? 0.22 : tema === 'rojo' ? 0.34 : 0.38;
  const halo = ctx.createRadialGradient(cx, cy, radio * 0.94, cx, cy, radio * 1.13);
  halo.addColorStop(0, `rgba(${rgb}, ${intensidad})`);
  if (tema === 'oscuro') {
    halo.addColorStop(0.55, 'rgba(99, 102, 241, 0.16)');
  } else if (tema === 'rojo') {
    halo.addColorStop(0.55, 'rgba(153, 27, 27, 0.16)');
  } else {
    halo.addColorStop(0.55, 'rgba(29, 78, 216, 0.08)');
  }
  halo.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.beginPath();
  ctx.arc(cx, cy, radio * 1.13, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();
}

/**
 * Dibuja el doble anillo azimutal graduado alrededor del horizonte 2D:
 * aro exterior calibrado y marcas radiales cada 15° (finas) y 45°/90° (destacadas).
 */
function dibujarAnilloAzimutal2D(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radio: number,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  factorTrazo: number,
  azimutCamaraDeg = 0
): void {
  const separacionAro = 4.5 * factorTrazo;
  const radioExterior = radio + separacionAro;
  const azimutSeguro = Number.isFinite(azimutCamaraDeg) ? azimutCamaraDeg : 0;
  const colorAroExterior =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.48)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.38)';
  const colorMarcaFina =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.5)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.52)'
        : 'rgba(125, 211, 252, 0.45)';
  const colorMarcaDestacada =
    tema === 'rojo' ? '#ef4444' : tema === 'claro' ? '#0c4a6e' : paleta.horizonLine;

  ctx.save();

  // Segundo anillo concéntrico exterior de instrumento óptico
  ctx.beginPath();
  ctx.arc(cx, cy, radioExterior, 0, Math.PI * 2);
  ctx.lineWidth = 1 * factorTrazo;
  ctx.strokeStyle = colorAroExterior;
  ctx.stroke();

  // Marcas finas cada 15° (excluyendo múltiplos de 45°) sincronizadas con la rotación 2D
  ctx.beginPath();
  for (let az = 0; az < 360; az += 15) {
    if (az % 45 === 0) continue;
    const rad = ((az - azimutSeguro) * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const rFin = radioExterior + 2.6 * factorTrazo;
    ctx.moveTo(cx - radio * sinA, cy - radio * cosA);
    ctx.lineTo(cx - rFin * sinA, cy - rFin * cosA);
  }
  ctx.lineWidth = 0.9 * factorTrazo;
  ctx.strokeStyle = colorMarcaFina;
  ctx.stroke();

  // Marcas destacadas cada 45° y 90° sincronizadas con la rotación 2D
  ctx.beginPath();
  for (let az = 0; az < 360; az += 45) {
    const rad = ((az - azimutSeguro) * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const esPrincipal = az % 90 === 0;
    const rInicio = radio - (esPrincipal ? 2.5 : 1.2) * factorTrazo;
    const rFin = radioExterior + (esPrincipal ? 5.2 : 3.6) * factorTrazo;
    ctx.moveTo(cx - rInicio * sinA, cy - rInicio * cosA);
    ctx.lineTo(cx - rFin * sinA, cy - rFin * cosA);
  }
  ctx.lineWidth = 1.5 * factorTrazo;
  ctx.strokeStyle = colorMarcaDestacada;
  ctx.stroke();

  ctx.restore();
}

export function dibujarBaseMapa2D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  incluirBajoHorizonte = false,
  nivelZoom = 1
): void {
  const { centroX: cx, centroY: cy, radioHorizonte: radio } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);

  ctx.fillStyle = paleta.background;
  ctx.fillRect(0, 0, ancho, alto);
  dibujarHaloAtmosferico(ctx, cx, cy, radio, tema);

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, radio);
  if (tema === 'claro') {
    grad.addColorStop(0, '#f4f9ff');
    grad.addColorStop(0.75, paleta.domeSurface);
    grad.addColorStop(1, '#cbe1fb');
  } else if (tema === 'rojo') {
    grad.addColorStop(0, paleta.domeSurface);
    grad.addColorStop(0.76, '#090000');
    grad.addColorStop(1, '#1c0202');
  } else {
    grad.addColorStop(0, '#102247');
    grad.addColorStop(0.72, '#070f21');
    grad.addColorStop(0.95, '#0b1e3b');
    grad.addColorStop(1, '#123052');
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Aro principal del horizonte con resplandor atmosférico controlado (elemento singular)
  ctx.save();
  ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
  ctx.shadowBlur = tema === 'claro' ? 6 : 12;
  ctx.lineWidth = (incluirBajoHorizonte ? 1.35 : 2) * factorTrazo;
  ctx.strokeStyle = incluirBajoHorizonte ? paleta.gridPrimary : paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  const azimutCamaraSeguro = Number.isFinite(parametros.azimutCamaraDeg)
    ? parametros.azimutCamaraDeg
    : 0;
  dibujarAnilloAzimutal2D(ctx, cx, cy, radio, paleta, tema, factorTrazo, azimutCamaraSeguro);

  if (incluirBajoHorizonte) {
    // Línea sólida del horizonte real (altitud = 0°) a mitad de radio en vista de esfera completa
    ctx.save();
    ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
    ctx.shadowBlur = tema === 'claro' ? 4 : 9;
    ctx.beginPath();
    ctx.arc(cx, cy, radio * 0.5, 0, Math.PI * 2);
    ctx.lineWidth = 2 * factorTrazo;
    ctx.strokeStyle = paleta.horizonLine;
    ctx.stroke();
    ctx.restore();
  }

  ctx.strokeStyle = paleta.gridPrimary;
  ctx.lineWidth = (tema === 'claro' ? 1.1 : 1) * factorTrazo;
  ctx.setLineDash([4 * factorTrazo, 4 * factorTrazo]);

  const anillos = incluirBajoHorizonte ? [60, 30, -30, -60] : [30, 60];
  const divisorAnillos = incluirBajoHorizonte ? 180 : 90;
  for (const alt of anillos) {
    const rAnillo = radio * ((90 - alt) / divisorAnillos);
    ctx.beginPath();
    ctx.arc(cx, cy, rAnillo, 0, Math.PI * 2);
    ctx.stroke();
  }

  const anguloMeridianoRad = (-azimutCamaraSeguro * Math.PI) / 180;
  const sinMer = Math.sin(anguloMeridianoRad);
  const cosMer = Math.cos(anguloMeridianoRad);
  ctx.strokeStyle = paleta.gridSecondary;
  ctx.beginPath();
  ctx.moveTo(cx - radio * sinMer, cy - radio * cosMer);
  ctx.lineTo(cx + radio * sinMer, cy + radio * cosMer);
  ctx.moveTo(cx - radio * cosMer, cy + radio * sinMer);
  ctx.lineTo(cx + radio * cosMer, cy - radio * sinMer);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `bold ${tamanoCardinal}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const parametrosCardinales: ParametrosProyeccionBoveda = {
    ...parametros,
    incluirBajoHorizonte: false,
  };
  for (const { label, az, destacar } of CARDINALES) {
    const pos = proyectarCoordenadasHorizontalesBase(-7, az, parametrosCardinales);
    const colorTexto = destacar ? paleta.highlightAccent : paleta.labelText;
    if (tema === 'claro') {
      dibujarTextoConHalo(
        ctx,
        label,
        pos.x,
        pos.y,
        colorTexto,
        paleta.labelHalo,
        3.2 * escalaFuente
      );
    } else {
      ctx.fillStyle = colorTexto;
      ctx.fillText(label, pos.x, pos.y);
    }
  }
}

export function dibujarBaseMapa3D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1
): void {
  const { centroX: cx, centroY: cy, azimutCamaraDeg } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);
  const radioAtmosfera = Math.max(ancho, alto) * 0.56;

  ctx.fillStyle = paleta.background;
  ctx.fillRect(0, 0, ancho, alto);

  // Halo atmosférico panorámico detrás del hemisferio celeste
  const cenit = proyectarCoordenadasHorizontalesBase(45, azimutCamaraDeg, parametros);
  const gradCupula = ctx.createRadialGradient(cenit.x, cenit.y, 12, cx, cy, radioAtmosfera);
  if (tema === 'claro') {
    gradCupula.addColorStop(0, '#f4f9ff');
    gradCupula.addColorStop(0.62, paleta.domeSurface);
    gradCupula.addColorStop(1, paleta.background);
  } else if (tema === 'rojo') {
    gradCupula.addColorStop(0, paleta.domeSurface);
    gradCupula.addColorStop(0.65, '#0a0000');
    gradCupula.addColorStop(1, '#000000');
  } else {
    gradCupula.addColorStop(0, '#12264d');
    gradCupula.addColorStop(0.55, '#09142b');
    gradCupula.addColorStop(1, paleta.background);
  }
  ctx.fillStyle = gradCupula;
  ctx.fillRect(0, 0, ancho, alto);

  // Plano del horizonte (alt = 0°) con doble anillo graduado y resplandor controlado
  ctx.beginPath();
  const pasos = 72;
  for (let i = 0; i <= pasos; i++) {
    const az = (i / pasos) * 360;
    const p = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  if (tema === 'claro') {
    ctx.save();
    ctx.globalAlpha = paleta.domeOpacity;
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = tema === 'rojo' ? 'rgba(26, 0, 0, 0.58)' : 'rgba(11, 20, 40, 0.62)';
    ctx.fill();
  }

  ctx.save();
  ctx.shadowColor = obtenerColorResplandorHorizonte(tema);
  ctx.shadowBlur = tema === 'claro' ? 5 : 11;
  ctx.lineWidth = (tema === 'claro' ? 2 : 1.9) * factorTrazo;
  ctx.strokeStyle = paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  // Segundo anillo exterior calibrado en el plano del horizonte 3D
  const parametrosAroExterior: ParametrosProyeccionBoveda = {
    ...parametros,
    factorRadio: 1.038,
  };
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= pasos; i++) {
    const az = (i / pasos) * 360;
    const p = proyectarCoordenadasHorizontalesBase(0, az, parametrosAroExterior);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.lineWidth = 1 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.48)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.36)';
  ctx.stroke();

  // Marcas radiales finas cada 15° y destacadas cada 45°/90° en el perímetro 3D
  const parametrosMarca15: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.045 };
  const parametrosMarca45: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.058 };
  const parametrosMarca90: ParametrosProyeccionBoveda = { ...parametros, factorRadio: 1.072 };

  ctx.beginPath();
  for (let az = 0; az < 360; az += 15) {
    if (az % 45 === 0) continue;
    const p0 = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    const p1 = proyectarCoordenadasHorizontalesBase(0, az, parametrosMarca15);
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
  }
  ctx.lineWidth = 0.9 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo'
      ? 'rgba(220, 38, 38, 0.5)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.5)'
        : 'rgba(125, 211, 252, 0.45)';
  ctx.stroke();

  ctx.beginPath();
  for (let az = 0; az < 360; az += 45) {
    const p0 = proyectarCoordenadasHorizontalesBase(0, az, parametros);
    const p1 = proyectarCoordenadasHorizontalesBase(
      0,
      az,
      az % 90 === 0 ? parametrosMarca90 : parametrosMarca45
    );
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
  }
  ctx.lineWidth = 1.45 * factorTrazo;
  ctx.strokeStyle =
    tema === 'rojo' ? '#ef4444' : tema === 'claro' ? '#0c4a6e' : paleta.horizonLine;
  ctx.stroke();
  ctx.restore();

  // Anillos de altitud 30° y 60° en 3D
  ctx.strokeStyle = paleta.gridPrimary;
  ctx.lineWidth = (tema === 'claro' ? 1.15 : 1) * factorTrazo;
  ctx.setLineDash([4 * factorTrazo, 4 * factorTrazo]);

  for (const alt of [30, 60]) {
    ctx.beginPath();
    for (let i = 0; i <= pasos; i++) {
      const az = (i / pasos) * 360;
      const p = proyectarCoordenadasHorizontalesBase(alt, az, parametros);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  // Meridianos principales (N-S y E-O) sobre la cúpula
  ctx.strokeStyle = paleta.gridSecondary;
  for (const azBase of [0, 90]) {
    ctx.beginPath();
    for (let i = 0; i <= 36; i++) {
      const ang = (i / 36) * 180;
      const alt = ang <= 90 ? ang : 180 - ang;
      const az = ang <= 90 ? azBase : azBase + 180;
      const p = proyectarCoordenadasHorizontalesBase(alt, az, parametros);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Puntos cardinales en el perímetro del horizonte 3D
  ctx.font = `bold ${tamanoCardinal}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const parametrosCardinales: ParametrosProyeccionBoveda = {
    ...parametros,
    factorRadio: 1.12,
  };
  for (const { label, az, destacar } of CARDINALES) {
    const p = proyectarCoordenadasHorizontalesBase(0, az, parametrosCardinales);
    const profundidad = p.profundidad ?? 0;
    const alpha =
      tema === 'claro'
        ? Math.max(0.75, Math.min(1, 0.85 + profundidad * 0.2))
        : Math.max(0.45, Math.min(1, 0.72 + profundidad * 0.3));
    const colorTexto = destacar ? paleta.highlightAccent : paleta.labelText;
    ctx.globalAlpha = alpha;
    if (tema === 'claro') {
      dibujarTextoConHalo(
        ctx,
        label,
        p.x,
        p.y,
        colorTexto,
        paleta.labelHalo,
        3.2 * escalaFuente
      );
    } else {
      ctx.fillStyle = colorTexto;
      ctx.fillText(label, p.x, p.y);
    }
  }
  ctx.globalAlpha = 1;
}

export function dibujarConstelaciones(
  ctx: CanvasRenderingContext2D,
  constelaciones: ConstelacionCalculada[],
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  interactivasConstelacion: ConstelacionInteractiva[],
  soloPorEncimaHorizonte: boolean,
  destacada = false,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const etiquetas: EtiquetaPendiente[] = [];
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteConst = ((destacada ? 12 : 9) * escalaFuente).toFixed(2);

  ctx.save();
  ctx.strokeStyle = destacada
    ? tema === 'rojo'
      ? '#ff3b3b'
      : paleta.highlightAccent
    : paleta.constellationLine;
  ctx.lineWidth =
    (destacada ? (tema === 'claro' ? 2.4 : 2.1) : tema === 'claro' ? 1.25 : 1.0) *
    factorTrazo;
  ctx.lineCap = 'round';

  for (const constelacion of constelaciones) {
    const segmentos2D: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    let sumaX = 0;
    let sumaY = 0;
    let conteoPuntos = 0;

    for (const segmento of constelacion.segmentos) {
      let desde = segmento.desde;
      let hasta = segmento.hasta;
      let esBajoHorizonte = false;

      if (soloPorEncimaHorizonte) {
        const recortado = recortarSegmentoAlHorizonte(desde, hasta);
        if (!recortado) continue;
        desde = recortado.desde;
        hasta = recortado.hasta;
      } else {
        esBajoHorizonte = desde.altitud < 0 || hasta.altitud < 0;
      }

      const p1 = proyectarFn(desde.altitud, desde.acimut);
      const p2 = proyectarFn(hasta.altitud, hasta.acimut);

      ctx.globalAlpha = esBajoHorizonte ? (destacada ? 0.55 : 0.4) : 1;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      segmentos2D.push({ x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y });
      sumaX += p1.x + p2.x;
      sumaY += p1.y + p2.y;
      conteoPuntos += 2;
    }

    ctx.globalAlpha = 1;

    if (segmentos2D.length > 0) {
      const posCentro =
        !soloPorEncimaHorizonte || constelacion.centroAltitud >= 0
          ? proyectarFn(constelacion.centroAltitud, constelacion.centroAcimut)
          : { x: sumaX / conteoPuntos, y: sumaY / conteoPuntos };

      interactivasConstelacion.push({
        codigo: constelacion.codigo,
        nombreEs: constelacion.nombreEs,
        nombreLatin: constelacion.nombreLatin,
        centroAltitud: constelacion.centroAltitud,
        centroAcimut: constelacion.centroAcimut,
        xCentro: posCentro.x,
        yCentro: posCentro.y,
        segmentos2D,
      });

      if (destacada || (!soloPorEncimaHorizonte || constelacion.centroAltitud >= 5)) {
        etiquetas.push({
          texto: constelacion.nombreEs,
          x: posCentro.x,
          y: posCentro.y,
          color: destacada
            ? tema === 'rojo'
              ? '#ff5555'
              : paleta.highlightAccent
            : tema === 'claro'
              ? '#1e3a8a'
              : paleta.labelText,
          fuente: destacada
            ? `bold ${tamanoFuenteConst}px system-ui, sans-serif`
            : tema === 'claro'
              ? `600 ${tamanoFuenteConst}px system-ui, sans-serif`
              : `${tamanoFuenteConst}px system-ui, sans-serif`,
          alineacion: 'center',
          altura: (destacada ? 12 : 9) * escalaFuente,
        });
      }
    }
  }

  ctx.restore();
  return etiquetas;
}

export function dibujarEstrellas(
  ctx: CanvasRenderingContext2D,
  estrellas: EstrellaCalculada[],
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  interactivos: ObjetoHover[],
  soloPorEncimaHorizonte: boolean,
  magnitudLimiteVisible?: number,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteEstrella = (11.5 * escalaFuente).toFixed(2);
  const magMaxEtiqueta = nivelZoom > 2.5 ? 4.0 : nivelZoom > 1.5 ? 3.2 : 2.1;
  const maxEtiquetas = nivelZoom > 2.5 ? 72 : nivelZoom > 1.5 ? 48 : 24;
  const factorRadioEstrella = 1 / Math.sqrt(nivelZoom);
  const limiteMagnitud =
    typeof magnitudLimiteVisible === 'number' && Number.isFinite(magnitudLimiteVisible)
      ? magnitudLimiteVisible
      : Number.POSITIVE_INFINITY;

  const visibles = estrellas
    .filter((est) => (!soloPorEncimaHorizonte || est.altitud >= 0) && est.magnitud <= limiteMagnitud)
    .map((est) => ({ pos: proyectarFn(est.altitud, est.acimut), data: est }))
    .sort((a, b) => a.pos.profundidad - b.pos.profundidad);

  const candidatasEtiquetas: { mag: number; etiqueta: EtiquetaPendiente }[] = [];

  for (const { pos, data } of visibles) {
    const tamanoBase = Math.max(1.0, 3.6 - data.magnitud * 0.62);
    const tamano =
      tamanoBase * Math.max(0.75, Math.min(1.25, pos.escala)) * factorRadioEstrella;
    const colorEstrella = obtenerColorEstrellaBV(
      data.indiceColorBV,
      tema,
      paleta.starDefault
    );
    const esBajoHorizonte = data.altitud < 0;

    ctx.save();
    if (esBajoHorizonte) {
      ctx.globalAlpha = 0.4;
    }

    // Halo luminoso sutil para estrellas muy brillantes
    if (data.magnitud < 1.5) {
      const radioHalo = tamano * 3.2;
      const halo = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, radioHalo);
      if (tema === 'rojo') {
        halo.addColorStop(0, 'rgba(239, 68, 68, 0.35)');
        halo.addColorStop(1, 'rgba(239, 68, 68, 0)');
      } else if (tema === 'claro') {
        halo.addColorStop(0, `${colorEstrella}38`);
        halo.addColorStop(1, `${colorEstrella}00`);
      } else {
        halo.addColorStop(0, `${colorEstrella}66`);
        halo.addColorStop(1, `${colorEstrella}00`);
      }
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, radioHalo, 0, Math.PI * 2);
      ctx.fillStyle = halo;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, tamano, 0, Math.PI * 2);
    ctx.fillStyle = colorEstrella;
    ctx.fill();
    ctx.restore();

    if (data.nombre && data.magnitud <= magMaxEtiqueta) {
      candidatasEtiquetas.push({
        mag: data.magnitud,
        etiqueta: {
          texto: data.nombre,
          x: pos.x + tamano + 4 * escalaFuente,
          y: pos.y + 3 * escalaFuente,
          color: paleta.labelText,
          fuente:
            tema === 'claro'
              ? `600 ${tamanoFuenteEstrella}px system-ui, sans-serif`
              : `${tamanoFuenteEstrella}px system-ui, sans-serif`,
          alineacion: 'left',
          altura: 12 * escalaFuente,
        },
      });
    }

    const nombreVisible = data.nombre ?? data.id;
    interactivos.push({
      id: data.id,
      categoria: 'estrella',
      nombreCorto: nombreVisible,
      nombre: nombreVisible,
      subtitulo: data.nombre ? `Estrella (${data.id})` : `Estrella ${data.id}`,
      altitud: data.altitud,
      acimut: data.acimut,
      magnitud: data.magnitud,
      x: pos.x,
      y: pos.y,
    });
  }

  return candidatasEtiquetas
    .sort((a, b) => a.mag - b.mag)
    .slice(0, maxEtiquetas)
    .map((item) => item.etiqueta);
}

export function dibujarSimboloMessier(
  ctx: CanvasRenderingContext2D,
  tipo: TipoObjetoMessier,
  x: number,
  y: number,
  r: number,
  color: string,
  factorTrazo = 1
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3 * factorTrazo;

  if (tipo === 'Galaxia') {
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.15, r * 0.62, -0.45, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tipo === 'CumuloGlobular') {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
    ctx.moveTo(x - r * 0.9, y);
    ctx.lineTo(x + r * 0.9, y);
    ctx.moveTo(x, y - r * 0.9);
    ctx.lineTo(x, y + r * 0.9);
    ctx.stroke();
  } else if (tipo === 'CumuloAbierto') {
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (tipo === 'Nebulosa' || tipo === 'RemanenteSupernova') {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.95);
    ctx.lineTo(x + r * 0.9, y + r * 0.75);
    ctx.lineTo(x - r * 0.9, y + r * 0.75);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

export function dibujarMessier(
  ctx: CanvasRenderingContext2D,
  messier: MessierCalculado[],
  tema: TemaVisual,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  interactivos: ObjetoHover[],
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteMessier = (11 * escalaFuente).toFixed(2);
  const magMaxMessier = nivelZoom > 2.5 ? 11.0 : nivelZoom > 1.5 ? 9.5 : 8.0;
  const maxEtiquetasMessier = nivelZoom > 2.5 ? 90 : nivelZoom > 1.5 ? 55 : 28;
  const colorMessier =
    tema === 'rojo' ? '#dc2626' : tema === 'claro' ? '#047857' : '#34d399';
  const visibles = messier
    .filter((obj) => !soloPorEncimaHorizonte || obj.altitud >= 0)
    .sort((a, b) => a.magnitud - b.magnitud);

  const etiquetas: EtiquetaPendiente[] = [];
  const mostrarTodosEtiquetados = visibles.length <= 25;

  for (const obj of visibles) {
    const pos = proyectarFn(obj.altitud, obj.acimut);
    const r = 5.5 * Math.max(0.8, Math.min(1.2, pos.escala)) * factorTrazo;

    ctx.save();
    if (obj.altitud < 0) {
      ctx.globalAlpha = 0.42;
    }
    dibujarSimboloMessier(ctx, obj.tipo, pos.x, pos.y, r, colorMessier, factorTrazo);
    ctx.restore();

    if (
      (mostrarTodosEtiquetados || obj.magnitud <= magMaxMessier) &&
      etiquetas.length < maxEtiquetasMessier
    ) {
      etiquetas.push({
        texto: obj.id,
        x: pos.x + r + 3 * escalaFuente,
        y: pos.y + 3 * escalaFuente,
        color: colorMessier,
        fuente: `${tamanoFuenteMessier}px ui-monospace, monospace`,
        alineacion: 'left',
        altura: 11 * escalaFuente,
      });
    }

    const nombreVisible = obj.nombreComun
      ? `${obj.id} · ${obj.nombreComun}`
      : `${obj.id} · ${obj.nombreNGC}`;

    interactivos.push({
      id: obj.id,
      categoria: 'messier',
      nombreCorto: nombreVisible,
      nombre: nombreVisible,
      subtitulo: `${ETIQUETA_TIPO_MESSIER[obj.tipo]} · ${obtenerNombreConstelacionIAU(
        obj.constelacionIAU
      )} · ${ETIQUETA_INSTRUMENTO[obj.instrumentoMinimo]} · ${obj.tamanoArcmin}'`,
      altitud: obj.altitud,
      acimut: obj.acimut,
      magnitud: obj.magnitud,
      x: pos.x,
      y: pos.y,
    });
  }

  return etiquetas;
}

export function dibujarCuerpos(
  ctx: CanvasRenderingContext2D,
  cuerpos: CuerpoCeleste[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  interactivos: ObjetoHover[],
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): EtiquetaPendiente[] {
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteCuerpo = (13 * escalaFuente).toFixed(2);

  const visibles = cuerpos
    .filter((c) => !soloPorEncimaHorizonte || c.altitud > 0)
    .map((c) => ({ cuerpo: c, pos: proyectarFn(c.altitud, c.acimut) }))
    .sort((a, b) => a.pos.profundidad - b.pos.profundidad);

  const etiquetas: EtiquetaPendiente[] = [];

  for (const { cuerpo, pos } of visibles) {
    const colorCuerpo = tema === 'rojo' ? '#ff2a2a' : cuerpo.color;
    const rBase = cuerpo.tipo === 'luna' ? 7 : 5.5;
    const rCuerpo = rBase * Math.max(0.8, Math.min(1.25, pos.escala)) * factorTrazo;

    ctx.save();
    if (cuerpo.altitud <= 0) {
      ctx.globalAlpha = 0.45;
    }

    // Halo exterior
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, rCuerpo + 5 * factorTrazo, 0, Math.PI * 2);
    ctx.fillStyle =
      tema === 'rojo'
        ? 'rgba(255, 0, 0, 0.2)'
        : tema === 'claro'
          ? 'rgba(15, 23, 42, 0.14)'
          : `${colorCuerpo}33`;
    ctx.fill();

    // Anillo inclinado de Saturno
    const esSaturno = cuerpo.id === 'Saturn' || cuerpo.nombre === 'Saturno';
    if (esSaturno) {
      ctx.save();
      ctx.strokeStyle =
        tema === 'rojo' ? '#dc2626' : tema === 'claro' ? '#92400e' : '#fde68a';
      ctx.lineWidth = (tema === 'claro' ? 1.8 : 1.6) * factorTrazo;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y, rCuerpo * 2.15, rCuerpo * 0.72, -0.38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Disco del cuerpo
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, rCuerpo, 0, Math.PI * 2);
    ctx.fillStyle = colorCuerpo;
    ctx.fill();
    if (tema === 'claro') {
      ctx.lineWidth = 1.25 * factorTrazo;
      ctx.strokeStyle = paleta.horizonLine;
      ctx.stroke();
    }
    ctx.restore();

    etiquetas.push({
      texto: cuerpo.nombre,
      x: pos.x + rCuerpo + (esSaturno ? 10 : 6) * escalaFuente,
      y: pos.y + 4 * escalaFuente,
      color: tema === 'claro' ? paleta.labelText : colorCuerpo,
      fuente: `600 ${tamanoFuenteCuerpo}px system-ui, sans-serif`,
      alineacion: 'left',
      altura: 13 * escalaFuente,
      sombraContraste: true,
    });

    interactivos.push({
      id: cuerpo.id,
      categoria: 'cuerpo',
      nombreCorto: cuerpo.nombre,
      nombre: cuerpo.nombre,
      subtitulo: cuerpo.faseLunar ? `${cuerpo.faseLunar} (${cuerpo.iluminacion}%)` : 'Planeta',
      altitud: cuerpo.altitud,
      acimut: cuerpo.acimut,
      magnitud: cuerpo.magnitud,
      x: pos.x,
      y: pos.y,
    });
  }

  return etiquetas;
}

export function dibujarEtiquetasPrioritarias(
  ctx: CanvasRenderingContext2D,
  grupos: readonly EtiquetaPendiente[][],
  anchoCanvas: number,
  altoCanvas: number,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1,
  cajasIniciales: readonly CajaEtiqueta[] = []
): void {
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const cajas: CajaEtiqueta[] = [...cajasIniciales];
  ctx.save();

  for (const grupo of grupos) {
    for (const etiqueta of grupo) {
      ctx.font = etiqueta.fuente;
      if (
        intentarReservarEtiqueta(
          ctx,
          etiqueta.texto,
          etiqueta.x,
          etiqueta.y,
          cajas,
          anchoCanvas,
          altoCanvas,
          etiqueta.alineacion,
          etiqueta.altura
        )
      ) {
        ctx.textAlign = etiqueta.alineacion;
        if (tema === 'claro') {
          dibujarTextoConHalo(
            ctx,
            etiqueta.texto,
            etiqueta.x,
            etiqueta.y,
            etiqueta.color,
            paleta.labelHalo,
            3 * escalaFuente
          );
        } else if (etiqueta.sombraContraste) {
          ctx.save();
          ctx.shadowColor = tema === 'rojo' ? 'rgba(0, 0, 0, 0.95)' : 'rgba(2, 6, 23, 0.9)';
          ctx.shadowBlur = 3;
          ctx.fillStyle = etiqueta.color;
          ctx.fillText(etiqueta.texto, etiqueta.x, etiqueta.y);
          ctx.restore();
        } else {
          ctx.fillStyle = etiqueta.color;
          ctx.fillText(etiqueta.texto, etiqueta.x, etiqueta.y);
        }
      }
    }
  }

  ctx.restore();
}

export function dibujarTrayectoria(
  ctx: CanvasRenderingContext2D,
  trayectoria: PuntoTrayectoria[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
): void {
  if (trayectoria.length === 0) return;

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoFuenteHora = (9 * escalaFuente).toFixed(2);

  const colorLinea =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.8)'
      : tema === 'claro'
        ? 'rgba(29, 78, 216, 0.82)'
        : 'rgba(56, 189, 248, 0.78)';
  const colorPunto =
    tema === 'rojo' ? '#ff3b3b' : tema === 'claro' ? paleta.highlightAccent : '#7dd3fc';
  const colorTexto =
    tema === 'rojo'
      ? 'rgba(252, 165, 165, 0.88)'
      : tema === 'claro'
        ? paleta.labelText
        : 'rgba(186, 230, 253, 0.9)';

  ctx.save();
  ctx.strokeStyle = colorLinea;
  ctx.lineWidth = 1.6 * factorTrazo;
  ctx.setLineDash([5 * factorTrazo, 5 * factorTrazo]);
  ctx.beginPath();

  let enTrazo = false;
  const puntosVisibles: { pos: PuntoProyectado; horaEtiqueta: string; indice: number }[] = [];

  for (let i = 0; i < trayectoria.length; i++) {
    const punto = trayectoria[i];
    if (!soloPorEncimaHorizonte || punto.altitud > 0) {
      const pos = proyectarFn(punto.altitud, punto.acimut);
      if (!enTrazo) {
        ctx.moveTo(pos.x, pos.y);
        enTrazo = true;
      } else {
        ctx.lineTo(pos.x, pos.y);
      }
      puntosVisibles.push({ pos, horaEtiqueta: punto.horaEtiqueta, indice: i });
    } else {
      enTrazo = false;
    }
  }

  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = `${tamanoFuenteHora}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  for (const { pos, horaEtiqueta, indice } of puntosVisibles) {
    // Mostrar marcadores horarios discretos cada hora (índices pares)
    if (indice % 2 !== 0) continue;

    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 2.3 * factorTrazo, 0, Math.PI * 2);
    ctx.fillStyle = colorPunto;
    ctx.fill();

    if (tema === 'claro') {
      dibujarTextoConHalo(
        ctx,
        horaEtiqueta,
        pos.x,
        pos.y - 5 * escalaFuente,
        colorTexto,
        paleta.labelHalo,
        2.8 * escalaFuente
      );
    } else {
      ctx.fillStyle = colorTexto;
      ctx.fillText(horaEtiqueta, pos.x, pos.y - 5 * escalaFuente);
    }
  }

  ctx.restore();
}

export function dibujarReticulaSeleccion(
  ctx: CanvasRenderingContext2D,
  astroSeleccionado: AstroSeleccionado | null,
  interactivos: ObjetoHover[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  fasePulso: number,
  nivelZoom = 1
): void {
  if (!astroSeleccionado) return;

  const objetivo = interactivos.find(
    (item) => item.id === astroSeleccionado.id && item.categoria === astroSeleccionado.categoria
  );
  if (!objetivo) return;

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const colorPrincipal = tema === 'rojo' ? '#ef4444' : paleta.highlightAccent;
  const colorResplandor =
    tema === 'rojo'
      ? 'rgba(239, 68, 68, 0.72)'
      : tema === 'claro'
        ? 'rgba(2, 132, 199, 0.42)'
        : 'rgba(56, 189, 248, 0.75)';
  const radioBase = (objetivo.categoria === 'cuerpo' ? 14.5 : 11.5) * factorTrazo;
  const radioPulso = radioBase + fasePulso * 5 * factorTrazo;

  ctx.save();
  ctx.strokeStyle = colorPrincipal;
  ctx.shadowColor = colorResplandor;
  ctx.shadowBlur = tema === 'claro' ? 5 : 10;

  // Anillo exterior pulsante con halo holográfico de seguimiento orbital
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioPulso, 0, Math.PI * 2);
  ctx.globalAlpha = 0.88 - fasePulso * 0.46;
  ctx.lineWidth = 1.65 * factorTrazo;
  ctx.stroke();

  // Anillo interior discontinuo de calibración
  ctx.globalAlpha = 0.96;
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase - factorTrazo, 0, Math.PI * 2);
  ctx.lineWidth = 1.25 * factorTrazo;
  ctx.setLineDash([3.2 * factorTrazo, 3.2 * factorTrazo]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cuatro marcas cardinales de mira + cuatro escuadras diagonales de fijación de blanco
  const tamMarca = 5.2 * factorTrazo;
  const inicio = radioBase + 1.2 * factorTrazo;
  ctx.beginPath();
  ctx.moveTo(objetivo.x - inicio - tamMarca, objetivo.y);
  ctx.lineTo(objetivo.x - inicio, objetivo.y);
  ctx.moveTo(objetivo.x + inicio, objetivo.y);
  ctx.lineTo(objetivo.x + inicio + tamMarca, objetivo.y);
  ctx.moveTo(objetivo.x, objetivo.y - inicio - tamMarca);
  ctx.lineTo(objetivo.x, objetivo.y - inicio);
  ctx.moveTo(objetivo.x, objetivo.y + inicio);
  ctx.lineTo(objetivo.x, objetivo.y + inicio + tamMarca);

  // Escuadras tácticas de fijación en las 4 esquinas del objetivo
  const offsetEsquina = radioBase + 2.5 * factorTrazo;
  const brazoEsquina = 3.6 * factorTrazo;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const ex = objetivo.x + sx * offsetEsquina;
      const ey = objetivo.y + sy * offsetEsquina;
      ctx.moveTo(ex - sx * brazoEsquina, ey);
      ctx.lineTo(ex, ey);
      ctx.lineTo(ex, ey - sy * brazoEsquina);
    }
  }
  ctx.lineWidth = 1.45 * factorTrazo;
  ctx.stroke();

  ctx.restore();
}

/**
 * Dibuja un anillo sutil y estable de preselección (hover) sobre `<canvas>` para el astro
 * apuntado por el puntero, diferenciado visualmente de `dibujarReticulaSeleccion` (sin pulso
 * nervioso) y compatible con los 3 temas (`oscuro`, `claro` y `rojo` estricto).
 */
export function dibujarIndicadorHover(
  ctx: CanvasRenderingContext2D,
  hoverAstro: ObjetoHover | null,
  astroSeleccionado: AstroSeleccionado | null,
  interactivos: readonly ObjetoHover[],
  tema: TemaVisual,
  nivelZoom = 1
): void {
  if (!hoverAstro) return;
  if (
    astroSeleccionado &&
    astroSeleccionado.id === hoverAstro.id &&
    astroSeleccionado.categoria === hoverAstro.categoria
  ) {
    return;
  }

  const objetivo =
    hoverAstro.categoria === 'constelacion'
      ? hoverAstro
      : (interactivos.find(
          (item) => item.id === hoverAstro.id && item.categoria === hoverAstro.categoria
        ) ?? hoverAstro);

  const factorTrazo = 1 / Math.sqrt(Math.max(1, nivelZoom));
  const radioBase = (objetivo.categoria === 'cuerpo' ? 12.5 : 9.5) * factorTrazo;

  const colores =
    tema === 'rojo'
      ? {
          anillo: 'rgba(239, 68, 68, 0.78)',
          halo: 'rgba(220, 38, 38, 0.18)',
          marcas: 'rgba(220, 38, 38, 0.68)',
        }
      : tema === 'claro'
        ? {
            anillo: 'rgba(2, 132, 199, 0.8)',
            halo: 'rgba(2, 132, 199, 0.14)',
            marcas: 'rgba(3, 105, 161, 0.72)',
          }
        : {
            anillo: 'rgba(125, 211, 252, 0.82)',
            halo: 'rgba(56, 189, 248, 0.16)',
            marcas: 'rgba(125, 211, 252, 0.7)',
          };

  ctx.save();

  // Halo suave estático alrededor del astro preseleccionado
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase + 2.5 * factorTrazo, 0, Math.PI * 2);
  ctx.fillStyle = colores.halo;
  ctx.fill();

  // Aro fino de preselección sin pulso
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase, 0, Math.PI * 2);
  ctx.lineWidth = 1.2 * factorTrazo;
  ctx.strokeStyle = colores.anillo;
  ctx.stroke();

  // Cuatro marcas discretas exteriores
  const inicio = radioBase + 1.5 * factorTrazo;
  const fin = inicio + 3 * factorTrazo;
  ctx.beginPath();
  ctx.moveTo(objetivo.x - fin, objetivo.y);
  ctx.lineTo(objetivo.x - inicio, objetivo.y);
  ctx.moveTo(objetivo.x + inicio, objetivo.y);
  ctx.lineTo(objetivo.x + fin, objetivo.y);
  ctx.moveTo(objetivo.x, objetivo.y - fin);
  ctx.lineTo(objetivo.x, objetivo.y - inicio);
  ctx.moveTo(objetivo.x, objetivo.y + inicio);
  ctx.lineTo(objetivo.x, objetivo.y + fin);
  ctx.lineWidth = 1 * factorTrazo;
  ctx.strokeStyle = colores.marcas;
  ctx.stroke();

  ctx.restore();
}

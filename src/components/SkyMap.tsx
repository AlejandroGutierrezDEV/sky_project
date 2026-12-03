import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Clock,
  Compass,
  EyeOff,
  FileText,
  Globe,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AstroSeleccionado,
  CategoriaAstro,
  CelestialThemePalette,
  ConstelacionCalculada,
  ControlBovedaExpandidaProps,
  CuerpoCeleste,
  EscalaBortle,
  EstrellaCalculada,
  InstrumentoObservacion,
  MessierCalculado,
  ModoMapa,
  ParametrosProyeccionBoveda,
  PuntoProyectadoBoveda,
  PuntoTrayectoria,
  TemaVisual,
  TipoObjetoMessier,
} from '../types/astronomy';
import { useObservatorio } from '../context/ObservatoryContext';
import { BuscadorAstrosCombobox } from './BuscadorAstrosCombobox';
import { obtenerEstrellasDeConstelacion } from '../data/celestialDetails';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import { obtenerPaletaCeleste } from '../theme/celestialPalettes';
import { formatearDec, formatearRA } from '../utils/exportarSesion';
import { formatearHoraEnZona } from '../utils/lunarCalculations';
import {
  calcularBaseY3D,
  convertirPunteroACoordenadasLogicas,
  proyectarCoordenadasHorizontalesBase,
  recortarSegmentoAlHorizonte,
} from '../utils/skyProjection';

interface SkyMapProps extends ControlBovedaExpandidaProps {
  cuerpos: CuerpoCeleste[];
  estrellas: EstrellaCalculada[];
  messier: MessierCalculado[];
  constelaciones: ConstelacionCalculada[];
  estrellasCompletas?: EstrellaCalculada[];
  messierCompletos?: MessierCalculado[];
  constelacionesCompletas?: ConstelacionCalculada[];
  tema: TemaVisual;
  modoMapa: ModoMapa;
  onCambiarModoMapa: (modo: ModoMapa) => void;
  mostrarConstelaciones: boolean;
  mostrarEstrellas: boolean;
  mostrarMessier: boolean;
  soloPorEncimaHorizonte?: boolean;
  astroSeleccionado: AstroSeleccionado | null;
  focusedBodyId?: string | null;
  focusedBodyName?: string;
  isSheetOpen?: boolean;
  onToggleSheet?: (open?: boolean) => void;
  onClearFocus?: () => void;
  trayectoria: PuntoTrayectoria[];
  onSeleccionarAstro: (astro: AstroSeleccionado | null) => void;
  contadorFoco?: number;
  magnitudLimiteVisible?: number;
  bortle?: EscalaBortle;
  instrumentoActivo?: InstrumentoObservacion | 'Todos';
  objetivoDetalleSeleccionado?: EntradaObjetivoSesion | null;
  esObjetivoEnSesion?: boolean;
  onToggleObjetivo?: (astro: EntradaObjetivoSesion) => void;
}

interface Camara3D {
  rotAz: number;
  tilt: number;
}

interface PuntoProyectado {
  x: number;
  y: number;
  escala: number;
  profundidad: number;
}

function adaptarPuntoProyectado(punto: PuntoProyectadoBoveda): PuntoProyectado {
  return {
    x: punto.x,
    y: punto.y,
    escala: punto.escala ?? 1,
    profundidad: punto.profundidad ?? 0,
  };
}

interface ObjetoHover {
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

interface ConstelacionInteractiva {
  codigo: string;
  nombreEs: string;
  nombreLatin: string;
  centroAltitud: number;
  centroAcimut: number;
  xCentro: number;
  yCentro: number;
  segmentos2D: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

function distanciaPuntoASegmento(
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

interface CacheEscenaCanvas {
  canvas: HTMLCanvasElement;
  ancho: number;
  alto: number;
}

interface TamanoVisualLienzo {
  ancho: number;
  alto: number;
}

interface DimensionesLienzoHiDPI {
  anchoVisualCss: number;
  altoVisualCss: number;
  anchoLogicoDibujo: number;
  altoLogicoDibujo: number;
  tamanoLogicoBase: number;
  dprEfectivo: number;
  anchoBufferPx: number;
  altoBufferPx: number;
}

interface EstadoZoomBoveda {
  nivelZoom: number;
  desplazamientoX: number;
  desplazamientoY: number;
}

const TAMANO_CANVAS_DEFECTO: TamanoVisualLienzo = { ancho: 640, alto: 480 };
const TAMANO_CANVAS_MINIMO = 260;
const TAMANO_LOGICO_MINIMO = 640;
const TAMANO_LOGICO_MINIMO_EXPANDIDO = 840;
const BUFFER_MAXIMO_PX = 4096;
const DPR_MAXIMO = 3;
const ZOOM_MINIMO = 1.0;
const ZOOM_MAXIMO = 5.0;
const PASO_ZOOM = 0.25;
const UMBRAL_ARRASTRE_PX = 6;
const ESTADO_ZOOM_INICIAL: EstadoZoomBoveda = {
  nivelZoom: ZOOM_MINIMO,
  desplazamientoX: 0,
  desplazamientoY: 0,
};
const CAMARA_INICIAL: Camara3D = { rotAz: 0, tilt: 32 };
const DURACION_TRANSICION_CAMARA_MS = 480;
const UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS = 400;

function acotarEstadoZoom(
  estado: EstadoZoomBoveda,
  anchoLogico: number,
  altoLogico: number
): EstadoZoomBoveda {
  const nivelAcotado = Math.max(
    ZOOM_MINIMO,
    Math.min(ZOOM_MAXIMO, Math.round(estado.nivelZoom * 100) / 100)
  );
  if (nivelAcotado <= ZOOM_MINIMO + 0.001) {
    return ESTADO_ZOOM_INICIAL;
  }
  const limitePanX = (anchoLogico * (nivelAcotado - 1)) / 2;
  const limitePanY = (altoLogico * (nivelAcotado - 1)) / 2;
  return {
    nivelZoom: nivelAcotado,
    desplazamientoX: Math.max(-limitePanX, Math.min(limitePanX, estado.desplazamientoX)),
    desplazamientoY: Math.max(-limitePanY, Math.min(limitePanY, estado.desplazamientoY)),
  };
}

function calcularEscalaFuenteZoom(nivelZoom: number): number {
  return nivelZoom > 1 ? 1 / Math.pow(nivelZoom, 0.85) : 1;
}

function esElementoEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const etiqueta = target.tagName;
  return (
    etiqueta === 'INPUT' ||
    etiqueta === 'TEXTAREA' ||
    etiqueta === 'SELECT' ||
    target.isContentEditable
  );
}

function calcularDimensionesLienzo(
  tamanoVisual: TamanoVisualLienzo,
  bovedaExpandida: boolean
): DimensionesLienzoHiDPI {
  const anchoVisualCss = Math.max(TAMANO_CANVAS_MINIMO, Math.round(tamanoVisual.ancho));
  const altoVisualCss = Math.max(TAMANO_CANVAS_MINIMO, Math.round(tamanoVisual.alto));
  const ladoMenorVisual = Math.min(anchoVisualCss, altoVisualCss);
  const ladoMinimoLogico = bovedaExpandida
    ? TAMANO_LOGICO_MINIMO_EXPANDIDO
    : TAMANO_LOGICO_MINIMO;
  const escalaLogica = ladoMenorVisual < ladoMinimoLogico ? ladoMinimoLogico / ladoMenorVisual : 1;

  const anchoLogicoDibujo = Math.round(anchoVisualCss * escalaLogica);
  const altoLogicoDibujo = Math.round(altoVisualCss * escalaLogica);
  const tamanoLogicoBase = Math.min(anchoLogicoDibujo, altoLogicoDibujo);

  const dprBruto = Math.min(
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    DPR_MAXIMO
  );
  const ladoMayorLogico = Math.max(anchoLogicoDibujo, altoLogicoDibujo);
  const dprEfectivo = Math.max(1, Math.min(dprBruto, BUFFER_MAXIMO_PX / ladoMayorLogico));

  return {
    anchoVisualCss,
    altoVisualCss,
    anchoLogicoDibujo,
    altoLogicoDibujo,
    tamanoLogicoBase,
    dprEfectivo,
    anchoBufferPx: Math.round(anchoLogicoDibujo * dprEfectivo),
    altoBufferPx: Math.round(altoLogicoDibujo * dprEfectivo),
  };
}

function calcularMargenRadio2D(tamano: number): number {
  return Math.max(28, Math.min(38, Math.round(tamano * 0.06)));
}

function obtenerClaseBackdropExpandido(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black/90 backdrop-blur-sm';
  if (tema === 'claro') return 'bg-slate-900/55 backdrop-blur-sm';
  return 'bg-slate-950/80 backdrop-blur-sm';
}

function obtenerClaseSuperficieExpandida(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black border-red-700 text-red-400';
  if (tema === 'claro') return 'bg-slate-50 border-slate-300 text-slate-900 shadow-2xl';
  return 'bg-[#08090a] border-white/15 text-slate-100 shadow-2xl';
}

function obtenerClaseBarraFlotante(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black/95 border-red-700 text-red-400';
  if (tema === 'claro') return 'bg-white/95 border-slate-300 text-slate-900 shadow-sm';
  return 'bg-[#0f1011]/95 border-white/10 text-slate-100 shadow-lg';
}

function normalizarAcimut(grados: number): number {
  return ((grados % 360) + 360) % 360;
}

function diferenciaAngularCorta(origen: number, destino: number): number {
  return ((destino - origen + 540) % 360) - 180;
}

function calcularTiltParaAltitud(altitud: number): number {
  return Math.max(12, Math.min(85, 16 + altitud * 0.72));
}

function buscarPosicionAstroVisible(
  astro: AstroSeleccionado,
  cuerpos: CuerpoCeleste[],
  estrellas: EstrellaCalculada[],
  messier: MessierCalculado[],
  constelaciones: ConstelacionCalculada[],
  soloPorEncimaHorizonte: boolean
): { altitud: number; acimut: number } | null {
  if (astro.categoria === 'cuerpo') {
    const cuerpo = cuerpos.find((c) => c.id === astro.id);
    if (!cuerpo) return null;
    return !soloPorEncimaHorizonte || cuerpo.altitud > 0
      ? { altitud: cuerpo.altitud, acimut: cuerpo.acimut }
      : null;
  }
  if (astro.categoria === 'estrella') {
    const estrella = estrellas.find((e) => e.id === astro.id);
    if (!estrella) return null;
    return !soloPorEncimaHorizonte || estrella.altitud >= 0
      ? { altitud: estrella.altitud, acimut: estrella.acimut }
      : null;
  }
  if (astro.categoria === 'constelacion') {
    const constelacion = constelaciones.find((c) => c.codigo === astro.id);
    if (!constelacion) return null;
    const tieneVisible = constelacion.segmentos.some(
      (s) => s.desde.altitud > 0 || s.hasta.altitud > 0 || (s.desde.altitud >= 0 && s.hasta.altitud >= 0)
    );
    return !soloPorEncimaHorizonte || tieneVisible || constelacion.centroAltitud >= 0
      ? {
          altitud: soloPorEncimaHorizonte ? Math.max(0, constelacion.centroAltitud) : constelacion.centroAltitud,
          acimut: constelacion.centroAcimut,
        }
      : null;
  }
  const objMessier = messier.find((m) => m.id === astro.id);
  if (!objMessier) return null;
  return !soloPorEncimaHorizonte || objMessier.altitud >= 0
    ? { altitud: objMessier.altitud, acimut: objMessier.acimut }
    : null;
}

interface CajaEtiqueta {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const ETIQUETA_TIPO_MESSIER: Readonly<Record<TipoObjetoMessier, string>> = {
  Galaxia: 'Galaxia',
  Nebulosa: 'Nebulosa',
  CumuloGlobular: 'Cúmulo globular',
  CumuloAbierto: 'Cúmulo abierto',
  RemanenteSupernova: 'Remanente supernova',
  Asterismo: 'Asterismo',
};

const ETIQUETA_INSTRUMENTO: Readonly<Record<InstrumentoObservacion, string>> = {
  'Ojo desnudo': 'Ojo desnudo',
  Prismaticos: 'Prismáticos',
  Telescopio: 'Telescopio',
};

function dibujarTextoConHalo(
  ctx: CanvasRenderingContext2D,
  texto: string,
  x: number,
  y: number,
  colorTexto: string,
  colorHalo: string,
  grosorHalo = 3
) {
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

function obtenerColorEstrellaBV(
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

function intentarReservarEtiqueta(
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

const CLASES_TOOLTIP: Record<TemaVisual, string> = {
  oscuro: 'bg-slate-900/90 border-sky-500/40 text-slate-100 backdrop-blur-md',
  claro: 'bg-slate-50/95 border-slate-300 text-slate-900 shadow-md backdrop-blur-md',
  rojo: 'bg-black border-red-600 text-red-500',
};

const CARDINALES = [
  { label: 'N', az: 0, destacar: true },
  { label: 'NE', az: 45, destacar: false },
  { label: 'E', az: 90, destacar: false },
  { label: 'SE', az: 135, destacar: false },
  { label: 'S', az: 180, destacar: false },
  { label: 'SO', az: 225, destacar: false },
  { label: 'O', az: 270, destacar: false },
  { label: 'NO', az: 315, destacar: false },
];

/**
 * Dibuja el marcador vectorial del observador (silueta minimalista de persona
 * dentro de un anillo sutil de estación) respetando los 3 temas visuales.
 * En modo Filtro Rojo (`tema === 'rojo'`) emplea estrictamente negro puro y rojo.
 */
function dibujarMarcadorObservador(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tema: TemaVisual,
  nivelZoom = 1
) {
  const escala = 1 / Math.sqrt(Math.max(1, nivelZoom));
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

  // Halo radial suave de estación del observador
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

function dibujarBaseMapa2D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  incluirBajoHorizonte = false,
  nivelZoom = 1
) {
  const { centroX: cx, centroY: cy, radioHorizonte: radio } = parametros;
  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const escalaFuente = calcularEscalaFuenteZoom(nivelZoom);
  const tamanoCardinal = (14 * escalaFuente).toFixed(2);

  ctx.fillStyle = paleta.background;
  ctx.fillRect(0, 0, ancho, alto);

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, radio);
  if (tema === 'claro') {
    grad.addColorStop(0, '#eff6ff');
    grad.addColorStop(1, paleta.domeSurface);
  } else if (tema === 'rojo') {
    grad.addColorStop(0, paleta.domeSurface);
    grad.addColorStop(1, '#050000');
  } else {
    grad.addColorStop(0, paleta.domeSurface);
    grad.addColorStop(1, paleta.background);
  }

  ctx.beginPath();
  ctx.arc(cx, cy, radio, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = (incluirBajoHorizonte ? 1.2 : 2) * factorTrazo;
  ctx.strokeStyle = incluirBajoHorizonte ? paleta.gridPrimary : paleta.horizonLine;
  ctx.stroke();

  if (incluirBajoHorizonte) {
    // Línea sólida del horizonte real (altitud = 0°) a mitad de radio en vista de esfera completa
    ctx.beginPath();
    ctx.arc(cx, cy, radio * 0.5, 0, Math.PI * 2);
    ctx.lineWidth = 2 * factorTrazo;
    ctx.strokeStyle = paleta.horizonLine;
    ctx.stroke();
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

  ctx.strokeStyle = paleta.gridSecondary;
  ctx.beginPath();
  ctx.moveTo(cx, cy - radio);
  ctx.lineTo(cx, cy + radio);
  ctx.moveTo(cx - radio, cy);
  ctx.lineTo(cx + radio, cy);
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

function dibujarBaseMapa3D(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  parametros: ParametrosProyeccionBoveda,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1
) {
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
    gradCupula.addColorStop(0, '#eff6ff');
    gradCupula.addColorStop(0.65, paleta.domeSurface);
    gradCupula.addColorStop(1, paleta.background);
  } else {
    gradCupula.addColorStop(0, paleta.domeSurface);
    gradCupula.addColorStop(1, paleta.background);
  }
  ctx.fillStyle = gradCupula;
  ctx.fillRect(0, 0, ancho, alto);

  // Plano del horizonte (alt = 0°)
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
    ctx.fillStyle = tema === 'rojo' ? 'rgba(30, 0, 0, 0.5)' : 'rgba(15, 23, 42, 0.55)';
    ctx.fill();
  }
  ctx.lineWidth = (tema === 'claro' ? 2 : 1.8) * factorTrazo;
  ctx.strokeStyle = paleta.horizonLine;
  ctx.stroke();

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

interface EtiquetaPendiente {
  texto: string;
  x: number;
  y: number;
  color: string;
  fuente: string;
  alineacion: CanvasTextAlign;
  altura: number;
  sombraContraste?: boolean;
}

function dibujarConstelaciones(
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

function dibujarEstrellas(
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

function dibujarSimboloMessier(
  ctx: CanvasRenderingContext2D,
  tipo: TipoObjetoMessier,
  x: number,
  y: number,
  r: number,
  color: string,
  factorTrazo = 1
) {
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

function dibujarMessier(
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

function dibujarCuerpos(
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

function dibujarEtiquetasPrioritarias(
  ctx: CanvasRenderingContext2D,
  grupos: readonly EtiquetaPendiente[][],
  anchoCanvas: number,
  altoCanvas: number,
  paleta: CelestialThemePalette,
  tema: TemaVisual,
  nivelZoom = 1,
  cajasIniciales: readonly CajaEtiqueta[] = []
) {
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

function dibujarTrayectoria(
  ctx: CanvasRenderingContext2D,
  trayectoria: PuntoTrayectoria[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  proyectarFn: (alt: number, az: number) => PuntoProyectado,
  soloPorEncimaHorizonte: boolean,
  nivelZoom = 1
) {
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

function dibujarReticulaSeleccion(
  ctx: CanvasRenderingContext2D,
  astroSeleccionado: AstroSeleccionado | null,
  interactivos: ObjetoHover[],
  tema: TemaVisual,
  paleta: CelestialThemePalette,
  fasePulso: number,
  nivelZoom = 1
) {
  if (!astroSeleccionado) return;

  const objetivo = interactivos.find(
    (item) => item.id === astroSeleccionado.id && item.categoria === astroSeleccionado.categoria
  );
  if (!objetivo) return;

  const factorTrazo = 1 / Math.sqrt(nivelZoom);
  const colorPrincipal = tema === 'rojo' ? '#ff3b3b' : paleta.highlightAccent;
  const radioBase = (objetivo.categoria === 'cuerpo' ? 14 : 11) * factorTrazo;
  const radioPulso = radioBase + fasePulso * 4.5 * factorTrazo;

  ctx.save();

  // Anillo exterior pulsante
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioPulso, 0, Math.PI * 2);
  ctx.strokeStyle = colorPrincipal;
  ctx.globalAlpha = 0.85 - fasePulso * 0.45;
  ctx.lineWidth = 1.6 * factorTrazo;
  ctx.stroke();

  // Anillo interior y marcas de retícula
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.arc(objetivo.x, objetivo.y, radioBase - factorTrazo, 0, Math.PI * 2);
  ctx.lineWidth = 1.2 * factorTrazo;
  ctx.setLineDash([3 * factorTrazo, 3 * factorTrazo]);
  ctx.stroke();
  ctx.setLineDash([]);

  const tamMarca = 4.5 * factorTrazo;
  const inicio = radioBase + factorTrazo;
  ctx.beginPath();
  ctx.moveTo(objetivo.x - inicio - tamMarca, objetivo.y);
  ctx.lineTo(objetivo.x - inicio, objetivo.y);
  ctx.moveTo(objetivo.x + inicio, objetivo.y);
  ctx.lineTo(objetivo.x + inicio + tamMarca, objetivo.y);
  ctx.moveTo(objetivo.x, objetivo.y - inicio - tamMarca);
  ctx.lineTo(objetivo.x, objetivo.y - inicio);
  ctx.moveTo(objetivo.x, objetivo.y + inicio);
  ctx.lineTo(objetivo.x, objetivo.y + inicio + tamMarca);
  ctx.lineWidth = 1.5 * factorTrazo;
  ctx.stroke();

  ctx.restore();
}

export function SkyMap(props: Readonly<Partial<SkyMapProps>> = {}) {
  const obs = useObservatorio();
  const cuerpos = props.cuerpos ?? obs.cuerpos;
  const estrellas = props.estrellas ?? obs.estrellas;
  const messier = props.messier ?? obs.messier;
  const constelaciones = props.constelaciones ?? obs.constelaciones;
  const estrellasCompletas = props.estrellasCompletas ?? obs.estrellasCompletas;
  const messierCompletos = props.messierCompletos ?? obs.messierCompletos;
  const constelacionesCompletas =
    props.constelacionesCompletas ?? obs.constelacionesCompletas;
  const tema = props.tema ?? obs.tema;
  const modoMapa = props.modoMapa ?? obs.preferencias.modoMapa;
  const onCambiarModoMapa = props.onCambiarModoMapa ?? obs.setModoMapa;
  const mostrarConstelaciones =
    props.mostrarConstelaciones ?? obs.preferencias.capas.constelaciones;
  const mostrarEstrellas = props.mostrarEstrellas ?? obs.preferencias.capas.estrellas;
  const mostrarMessier = props.mostrarMessier ?? obs.preferencias.capas.messier;
  const soloPorEncimaHorizonte =
    props.soloPorEncimaHorizonte ?? obs.filtrosCatalogo.soloPorEncimaHorizonte;
  const astroSeleccionado =
    props.astroSeleccionado !== undefined ? props.astroSeleccionado : obs.astroSeleccionado;
  const focusedBodyId =
    props.focusedBodyId !== undefined
      ? props.focusedBodyId
      : obs.isFocusActive
        ? obs.astroSeleccionadoId
        : null;
  const focusedBodyName =
    props.focusedBodyName ?? obs.sheetData?.name ?? obs.contextoSeleccionado.fallbackName;
  const isSheetOpen = props.isSheetOpen ?? obs.isSheetOpen;
  const onToggleSheet = props.onToggleSheet ?? obs.toggleSheet;
  const onClearFocus = props.onClearFocus ?? obs.clearFocus;
  const trayectoria = props.trayectoria ?? obs.trayectoriaAstro;
  const onSeleccionarAstro =
    props.onSeleccionarAstro ??
    ((astro: AstroSeleccionado | null) => {
      obs.seleccionarAstro(astro ? astro.id : null);
    });
  const contadorFoco = props.contadorFoco ?? obs.contadorFoco;
  const magnitudLimiteVisible = props.magnitudLimiteVisible ?? obs.magnitudLimiteEfectiva;
  const bortle = props.bortle ?? obs.bortleActual;
  const instrumentoActivo = props.instrumentoActivo ?? obs.filtrosCatalogo.instrumento;
  const objetivoDetalleSeleccionado =
    props.objetivoDetalleSeleccionado !== undefined
      ? props.objetivoDetalleSeleccionado
      : obs.objetivoDetalleSeleccionado;
  const esObjetivoEnSesion =
    props.esObjetivoEnSesion ??
    (objetivoDetalleSeleccionado
      ? obs.idsEnSesion.has(objetivoDetalleSeleccionado.id)
      : false);
  const onToggleObjetivo = props.onToggleObjetivo ?? obs.toggleObjetivo;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contenedorCanvasRef = useRef<HTMLDivElement | null>(null);
  const escenaBaseRef = useRef<CacheEscenaCanvas | null>(null);
  const [camara, setCamara] = useState<Camara3D>(CAMARA_INICIAL);
  const [hoverInfo, setHoverInfo] = useState<ObjetoHover | null>(null);
  const [bovedaExpandidaInterna, setBovedaExpandidaInterna] = useState(false);
  const [estadoZoom, setEstadoZoom] = useState<EstadoZoomBoveda>(ESTADO_ZOOM_INICIAL);

  const esExpandidaControlada = props.bovedaExpandida !== undefined;
  const bovedaExpandida = esExpandidaControlada
    ? Boolean(props.bovedaExpandida)
    : bovedaExpandidaInterna;

  const zoomEfectivo = bovedaExpandida ? estadoZoom : ESTADO_ZOOM_INICIAL;

  const alAlternarBovedaExpandidaProp = props.alAlternarBovedaExpandida;
  const alternarBovedaExpandida = useCallback(
    (expandida: boolean) => {
      if (!expandida) {
        setEstadoZoom(ESTADO_ZOOM_INICIAL);
      }
      if (!esExpandidaControlada) {
        setBovedaExpandidaInterna(expandida);
      }
      alAlternarBovedaExpandidaProp?.(expandida);
    },
    [esExpandidaControlada, alAlternarBovedaExpandidaProp]
  );

  const [tamanoLienzo, setTamanoLienzo] = useState<TamanoVisualLienzo>(TAMANO_CANVAS_DEFECTO);
  const dimensionesLienzo = useMemo(
    () => calcularDimensionesLienzo(tamanoLienzo, bovedaExpandida),
    [tamanoLienzo, bovedaExpandida]
  );
  const bovedaExpandidaAnteriorRef = useRef(bovedaExpandida);
  const ultimoArrastreTimestampRef = useRef<number>(-10_000);
  const ultimoAperturaPointerUpRef = useRef<number>(-10_000);
  const multipunteroActivoRef = useRef<boolean>(false);

  const listaEstrellasFoco = estrellasCompletas ?? estrellas;
  const listaMessierFoco = messierCompletos ?? messier;
  const listaConstelacionesFoco = constelacionesCompletas ?? constelaciones;

  const camaraRef = useRef<Camara3D>(CAMARA_INICIAL);
  const animacionCamaraRef = useRef<number>(0);
  const rafArrastreRef = useRef<number>(0);
  const deltaArrastrePendienteRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const punterosActivosRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pellizcoRef = useRef<{
    activo: boolean;
    distanciaInicial: number;
    zoomInicial: number;
    centroInicialX: number;
    centroInicialY: number;
    desplInicialX: number;
    desplInicialY: number;
  } | null>(null);
  const estadoZoomRef = useRef<EstadoZoomBoveda>(zoomEfectivo);
  const parametrosProyeccionIniciales: ParametrosProyeccionBoveda = {
    modo: modoMapa === '2D' ? '2d' : '3d',
    tamanoLogico: dimensionesLienzo.tamanoLogicoBase,
    anchoLogico: dimensionesLienzo.anchoLogicoDibujo,
    altoLogico: dimensionesLienzo.altoLogicoDibujo,
    centroX: dimensionesLienzo.anchoLogicoDibujo / 2,
    centroY: dimensionesLienzo.altoLogicoDibujo / 2,
    radioHorizonte:
      dimensionesLienzo.tamanoLogicoBase / 2 -
      calcularMargenRadio2D(dimensionesLienzo.tamanoLogicoBase),
    azimutCamaraDeg: camara.rotAz,
    altitudCamaraDeg: camara.tilt,
    nivelZoom: zoomEfectivo.nivelZoom,
    desplazamientoX: zoomEfectivo.desplazamientoX,
    desplazamientoY: zoomEfectivo.desplazamientoY,
    incluirBajoHorizonte: !soloPorEncimaHorizonte,
  };
  const estadoComposicionRef = useRef<{
    astroSeleccionado: AstroSeleccionado | null;
    tema: TemaVisual;
    modoMapa: ModoMapa;
    dimensiones: DimensionesLienzoHiDPI;
    zoom: EstadoZoomBoveda;
    parametrosProyeccion: ParametrosProyeccionBoveda;
  }>({
    astroSeleccionado,
    tema,
    modoMapa,
    dimensiones: dimensionesLienzo,
    zoom: zoomEfectivo,
    parametrosProyeccion: parametrosProyeccionIniciales,
  });
  const datosAstrosRef = useRef({
    cuerpos,
    estrellas: listaEstrellasFoco,
    messier: listaMessierFoco,
    constelaciones: listaConstelacionesFoco,
  });
  const puntosInteractivosRef = useRef<ObjetoHover[]>([]);
  const constelacionesInteractivasRef = useRef<ConstelacionInteractiva[]>([]);
  const arrastreRef = useRef<{
    activo: boolean;
    modo: 'orbita3d' | 'pan2d' | 'clic';
    pointerId: number;
    inicioX: number;
    inicioY: number;
    ultimoX: number;
    ultimoY: number;
    movido: boolean;
    multipuntero: boolean;
  } | null>(null);

  const hayAstroSeleccionado = astroSeleccionado !== null;

  useEffect(() => {
    estadoZoomRef.current = zoomEfectivo;
  }, [zoomEfectivo]);

  const restablecerZoom = useCallback(() => {
    setEstadoZoom(ESTADO_ZOOM_INICIAL);
  }, []);

  const ajustarZoomDelta = useCallback(
    (delta: number) => {
      setEstadoZoom((prev) =>
        acotarEstadoZoom(
          {
            ...prev,
            nivelZoom: prev.nivelZoom + delta,
          },
          dimensionesLienzo.anchoLogicoDibujo,
          dimensionesLienzo.altoLogicoDibujo
        )
      );
    },
    [dimensionesLienzo.anchoLogicoDibujo, dimensionesLienzo.altoLogicoDibujo]
  );

  useEffect(() => {
    camaraRef.current = camara;
  }, [camara]);

  useEffect(() => {
    datosAstrosRef.current = {
      cuerpos,
      estrellas: listaEstrellasFoco,
      messier: listaMessierFoco,
      constelaciones: listaConstelacionesFoco,
    };
  }, [cuerpos, listaEstrellasFoco, listaMessierFoco, listaConstelacionesFoco]);

  const avisoBajoHorizonte = useMemo(() => {
    if (!focusedBodyId || !soloPorEncimaHorizonte) return null;
    const cuerpo = cuerpos.find((c) => c.id === focusedBodyId);
    if (cuerpo) {
      return cuerpo.altitud <= 0
        ? { nombre: cuerpo.nombre, altitud: cuerpo.altitud, acimut: cuerpo.acimut }
        : null;
    }
    const constelacion = listaConstelacionesFoco.find((c) => c.codigo === focusedBodyId);
    if (constelacion) {
      const tieneSegmentoVisible = constelacion.segmentos.some(
        (s) =>
          s.desde.altitud > 0 ||
          s.hasta.altitud > 0 ||
          (s.desde.altitud >= 0 && s.hasta.altitud >= 0)
      );
      return !tieneSegmentoVisible
        ? {
            nombre: constelacion.nombreEs,
            altitud: constelacion.centroAltitud,
            acimut: constelacion.centroAcimut,
          }
        : null;
    }
    const objMessier = listaMessierFoco.find((m) => m.id === focusedBodyId);
    if (objMessier) {
      return objMessier.altitud < 0
        ? {
            nombre: objMessier.nombreComun
              ? `${objMessier.id} · ${objMessier.nombreComun}`
              : objMessier.id,
            altitud: objMessier.altitud,
            acimut: objMessier.acimut,
          }
        : null;
    }
    const estrella = listaEstrellasFoco.find((e) => e.id === focusedBodyId);
    if (estrella) {
      return estrella.altitud < 0
        ? {
            nombre: estrella.nombre ?? estrella.id,
            altitud: estrella.altitud,
            acimut: estrella.acimut,
          }
        : null;
    }
    return null;
  }, [
    focusedBodyId,
    soloPorEncimaHorizonte,
    cuerpos,
    listaConstelacionesFoco,
    listaMessierFoco,
    listaEstrellasFoco,
  ]);

  const cancelarAnimacionCamara = useCallback(() => {
    if (animacionCamaraRef.current !== 0) {
      window.cancelAnimationFrame(animacionCamaraRef.current);
      animacionCamaraRef.current = 0;
    }
  }, []);

  const cancelarRafArrastre = useCallback(() => {
    if (rafArrastreRef.current !== 0) {
      window.cancelAnimationFrame(rafArrastreRef.current);
      rafArrastreRef.current = 0;
    }
    deltaArrastrePendienteRef.current.dx = 0;
    deltaArrastrePendienteRef.current.dy = 0;
  }, []);

  useEffect(() => {
    if (modoMapa !== '3D') {
      cancelarRafArrastre();
      arrastreRef.current = null;
    }
  }, [modoMapa, cancelarRafArrastre]);

  useEffect(() => {
    return () => {
      cancelarRafArrastre();
      cancelarAnimacionCamara();
    };
  }, [cancelarRafArrastre, cancelarAnimacionCamara]);

  // Observa el espacio real disponible del contenedor del lienzo (ancho y alto panorámicos sin bandas vacías)
  useEffect(() => {
    const contenedor = contenedorCanvasRef.current;
    if (!contenedor) return;

    const minimo = bovedaExpandida ? 280 : TAMANO_CANVAS_MINIMO;

    const actualizarTamano = (anchoRaw: number, altoRaw: number) => {
      const ancho = Math.floor(anchoRaw);
      const alto = Math.floor(altoRaw);
      if (ancho <= 0 && alto <= 0) return;

      const esEscritorio =
        typeof window !== 'undefined' && window.innerWidth >= 1024;

      let anchoFinal: number;
      let altoFinal: number;

      if (bovedaExpandida) {
        anchoFinal = ancho > 0 ? Math.max(minimo, ancho) : Math.max(minimo, alto);
        altoFinal = alto > 0 ? Math.max(minimo, alto) : anchoFinal;
      } else if (esEscritorio) {
        anchoFinal = ancho > 0 ? Math.max(minimo, ancho) : Math.max(minimo, alto);
        altoFinal = alto > 0 ? Math.max(minimo, alto) : anchoFinal;
      } else {
        const altoViewportSeguro =
          typeof window !== 'undefined' && window.innerHeight > 0
            ? Math.max(minimo, window.innerHeight - 230)
            : 480;
        anchoFinal = ancho > 0 ? Math.max(minimo, ancho) : Math.max(minimo, alto);
        altoFinal =
          alto >= minimo
            ? Math.min(alto, altoViewportSeguro)
            : Math.max(minimo, Math.min(anchoFinal, altoViewportSeguro));
      }

      setTamanoLienzo((prev) =>
        prev.ancho === anchoFinal && prev.alto === altoFinal
          ? prev
          : { ancho: anchoFinal, alto: altoFinal }
      );
    };

    const rectInicial = contenedor.getBoundingClientRect();
    actualizarTamano(rectInicial.width, rectInicial.height);

    if (typeof ResizeObserver === 'undefined') return;

    const observador = new ResizeObserver((entradas) => {
      for (const entrada of entradas) {
        actualizarTamano(entrada.contentRect.width, entrada.contentRect.height);
      }
    });
    observador.observe(contenedor);

    return () => {
      observador.disconnect();
    };
  }, [bovedaExpandida]);

  // Bloquea el scroll del fondo y habilita cierre por Escape y atajos de zoom (+, -, 0) en Modo Bóveda Expandida
  useEffect(() => {
    if (!bovedaExpandida || typeof document === 'undefined') return;

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const manejarTecladoExpandida = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') {
        const hayDialogoSuperior = Boolean(
          document.querySelector('[data-modal-superior="true"]')
        );
        if (
          obs.brujulaAbierta ||
          isSheetOpen ||
          obs.cuadernoAbierto ||
          obs.contadorMeteorosAbierto ||
          obs.planificadorAbierto ||
          hayDialogoSuperior
        ) {
          return;
        }
        evento.preventDefault();
        evento.stopPropagation();
        alternarBovedaExpandida(false);
        return;
      }

      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (esElementoEditable(evento.target)) return;

      if (evento.key === '+' || evento.key === '=') {
        evento.preventDefault();
        ajustarZoomDelta(PASO_ZOOM);
      } else if (evento.key === '-' || evento.key === '_') {
        evento.preventDefault();
        ajustarZoomDelta(-PASO_ZOOM);
      } else if (evento.key === '0') {
        evento.preventDefault();
        restablecerZoom();
      }
    };

    window.addEventListener('keydown', manejarTecladoExpandida, true);

    return () => {
      document.body.style.overflow = overflowPrevio;
      window.removeEventListener('keydown', manejarTecladoExpandida, true);
    };
  }, [
    bovedaExpandida,
    obs.brujulaAbierta,
    isSheetOpen,
    obs.cuadernoAbierto,
    obs.contadorMeteorosAbierto,
    obs.planificadorAbierto,
    alternarBovedaExpandida,
    ajustarZoomDelta,
    restablecerZoom,
  ]);

  // Zoom con rueda del ratón en Modo Bóveda Expandida (listener no pasivo para evitar scroll de fondo)
  useEffect(() => {
    if (!bovedaExpandida) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const manejarWheel = (evento: globalThis.WheelEvent) => {
      if (evento.deltaY === 0) return;
      evento.preventDefault();
      const delta = evento.deltaY < 0 ? PASO_ZOOM : -PASO_ZOOM;
      ajustarZoomDelta(delta);
    };

    canvas.addEventListener('wheel', manejarWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', manejarWheel);
    };
  }, [bovedaExpandida, ajustarZoomDelta]);

  // Devuelve el foco al lienzo de la bóveda tras cerrar la vista inmersiva
  useEffect(() => {
    const estabaExpandida = bovedaExpandidaAnteriorRef.current;
    bovedaExpandidaAnteriorRef.current = bovedaExpandida;
    if (estabaExpandida && !bovedaExpandida) {
      canvasRef.current?.focus();
    }
  }, [bovedaExpandida]);

  useEffect(() => {
    if (modoMapa !== '3D' || !astroSeleccionado) return;

    const {
      cuerpos: listaCuerpos,
      estrellas: listaEstrellas,
      messier: listaMessier,
      constelaciones: listaConstelaciones,
    } = datosAstrosRef.current;
    const posicion = buscarPosicionAstroVisible(
      astroSeleccionado,
      listaCuerpos,
      listaEstrellas,
      listaMessier,
      listaConstelaciones,
      soloPorEncimaHorizonte
    );
    if (!posicion) return;

    const destino: Camara3D = {
      rotAz: normalizarAcimut(posicion.acimut),
      tilt: calcularTiltParaAltitud(posicion.altitud),
    };

    const prefiereMovimientoReducido =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (animacionCamaraRef.current !== 0) {
      window.cancelAnimationFrame(animacionCamaraRef.current);
      animacionCamaraRef.current = 0;
    }

    if (prefiereMovimientoReducido) {
      animacionCamaraRef.current = window.requestAnimationFrame(() => {
        animacionCamaraRef.current = 0;
        camaraRef.current = destino;
        setCamara(destino);
      });
      return () => {
        if (animacionCamaraRef.current !== 0) {
          window.cancelAnimationFrame(animacionCamaraRef.current);
          animacionCamaraRef.current = 0;
        }
      };
    }

    const origen = camaraRef.current;
    const deltaAz = diferenciaAngularCorta(origen.rotAz, destino.rotAz);
    const deltaTilt = destino.tilt - origen.tilt;

    if (Math.abs(deltaAz) < 0.2 && Math.abs(deltaTilt) < 0.2) return;

    let inicio = 0;
    const paso = (tiempo: number) => {
      if (inicio === 0) inicio = tiempo;
      const progreso = Math.min(1, (tiempo - inicio) / DURACION_TRANSICION_CAMARA_MS);
      const suavizado = 1 - Math.pow(1 - progreso, 3);
      const siguiente: Camara3D = {
        rotAz: normalizarAcimut(origen.rotAz + deltaAz * suavizado),
        tilt: origen.tilt + deltaTilt * suavizado,
      };
      camaraRef.current = siguiente;
      setCamara(siguiente);

      if (progreso < 1) {
        animacionCamaraRef.current = window.requestAnimationFrame(paso);
      } else {
        animacionCamaraRef.current = 0;
      }
    };

    animacionCamaraRef.current = window.requestAnimationFrame(paso);

    return () => {
      if (animacionCamaraRef.current !== 0) {
        window.cancelAnimationFrame(animacionCamaraRef.current);
        animacionCamaraRef.current = 0;
      }
    };
  }, [astroSeleccionado, modoMapa, contadorFoco, soloPorEncimaHorizonte]);

  const componerCanvasVisible = useCallback((fasePulso: number) => {
    const canvas = canvasRef.current;
    const base = escenaBaseRef.current;
    if (!canvas || !base) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const {
      astroSeleccionado: astroActual,
      tema: temaActual,
      modoMapa: modoActual,
      dimensiones,
      zoom,
      parametrosProyeccion,
    } = estadoComposicionRef.current;

    const {
      anchoLogicoDibujo,
      altoLogicoDibujo,
      dprEfectivo,
      anchoBufferPx,
      altoBufferPx,
    } = dimensiones;
    if (canvas.width !== anchoBufferPx || canvas.height !== altoBufferPx) {
      canvas.width = anchoBufferPx;
      canvas.height = altoBufferPx;
    }

    ctx.setTransform(dprEfectivo, 0, 0, dprEfectivo, 0, 0);
    ctx.clearRect(0, 0, anchoLogicoDibujo, altoLogicoDibujo);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base.canvas, 0, 0, anchoLogicoDibujo, altoLogicoDibujo);

    if (astroActual) {
      ctx.save();
      const { centroX, centroY, radioHorizonte } = parametrosProyeccion;
      if (zoom.nivelZoom > 1 || zoom.desplazamientoX !== 0 || zoom.desplazamientoY !== 0) {
        ctx.translate(centroX + zoom.desplazamientoX, centroY + zoom.desplazamientoY);
        ctx.scale(zoom.nivelZoom, zoom.nivelZoom);
        ctx.translate(-centroX, -centroY);
      }
      if (modoActual === '2D') {
        ctx.beginPath();
        ctx.arc(centroX, centroY, radioHorizonte, 0, Math.PI * 2);
        ctx.clip();
      }
      dibujarReticulaSeleccion(
        ctx,
        astroActual,
        puntosInteractivosRef.current,
        temaActual,
        obtenerPaletaCeleste(temaActual),
        fasePulso,
        zoom.nivelZoom
      );
      ctx.restore();
    }
  }, []);

  // Effect 1: Renderizado de la escena celeste base en el canvas secundario y composición inmediata
  useEffect(() => {
    const {
      anchoLogicoDibujo: ancho,
      altoLogicoDibujo: alto,
      tamanoLogicoBase: tamanoBase,
      dprEfectivo,
      anchoBufferPx,
      altoBufferPx,
    } = dimensionesLienzo;
    const { nivelZoom, desplazamientoX, desplazamientoY } = zoomEfectivo;

    let cache = escenaBaseRef.current;
    if (!cache) {
      const canvasBase = document.createElement('canvas');
      canvasBase.width = anchoBufferPx;
      canvasBase.height = altoBufferPx;
      cache = {
        canvas: canvasBase,
        ancho: anchoBufferPx,
        alto: altoBufferPx,
      };
      escenaBaseRef.current = cache;
    } else if (cache.ancho !== anchoBufferPx || cache.alto !== altoBufferPx) {
      cache.canvas.width = anchoBufferPx;
      cache.canvas.height = altoBufferPx;
      cache.ancho = anchoBufferPx;
      cache.alto = altoBufferPx;
    }

    const ctxBase = cache.canvas.getContext('2d');
    if (!ctxBase) return;

    const cx = ancho / 2;
    const cy = alto / 2;
    const radio = tamanoBase / 2 - calcularMargenRadio2D(tamanoBase);
    const paleta = obtenerPaletaCeleste(tema);

    const incluirBajoHorizonte = !soloPorEncimaHorizonte;
    const limiteMagnitudEstrellas =
      instrumentoActivo === 'Todos' ? undefined : magnitudLimiteVisible;

    const parametrosProyeccion: ParametrosProyeccionBoveda = {
      modo: modoMapa === '2D' ? '2d' : '3d',
      tamanoLogico: tamanoBase,
      anchoLogico: ancho,
      altoLogico: alto,
      centroX: cx,
      centroY: cy,
      radioHorizonte: radio,
      azimutCamaraDeg: camara.rotAz,
      altitudCamaraDeg: camara.tilt,
      nivelZoom,
      desplazamientoX,
      desplazamientoY,
      incluirBajoHorizonte,
    };

    const proyectarFn = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, parametrosProyeccion));

    ctxBase.setTransform(dprEfectivo, 0, 0, dprEfectivo, 0, 0);
    ctxBase.clearRect(0, 0, ancho, alto);
    ctxBase.fillStyle = paleta.background;
    ctxBase.fillRect(0, 0, ancho, alto);

    ctxBase.save();
    if (nivelZoom > 1 || desplazamientoX !== 0 || desplazamientoY !== 0) {
      ctxBase.translate(cx + desplazamientoX, cy + desplazamientoY);
      ctxBase.scale(nivelZoom, nivelZoom);
      ctxBase.translate(-cx, -cy);
    }

    const interactivos: ObjetoHover[] = [];
    const constelacionesInteractivas: ConstelacionInteractiva[] = [];
    const posicionObservador =
      modoMapa === '2D'
        ? { x: cx, y: cy }
        : { x: cx, y: calcularBaseY3D(cy, radio, camara.tilt) };

    if (modoMapa === '2D') {
      dibujarBaseMapa2D(
        ctxBase,
        ancho,
        alto,
        parametrosProyeccion,
        paleta,
        tema,
        incluirBajoHorizonte,
        nivelZoom
      );
      ctxBase.save();
      ctxBase.beginPath();
      ctxBase.arc(cx, cy, radio, 0, Math.PI * 2);
      ctxBase.clip();
    } else {
      dibujarBaseMapa3D(
        ctxBase,
        ancho,
        alto,
        parametrosProyeccion,
        paleta,
        tema,
        nivelZoom
      );
      ctxBase.save();
    }

    // Marcador del observador (estación de observación en cenit 2D / centro del horizonte 3D)
    dibujarMarcadorObservador(
      ctxBase,
      posicionObservador.x,
      posicionObservador.y,
      tema,
      nivelZoom
    );

    const margenObservador = 15 / Math.sqrt(Math.max(1, nivelZoom));
    const cajaObservador: CajaEtiqueta = {
      x1: posicionObservador.x - margenObservador,
      y1: posicionObservador.y - margenObservador,
      x2: posicionObservador.x + margenObservador,
      y2: posicionObservador.y + margenObservador,
    };

    let etiquetasConstelaciones: EtiquetaPendiente[] = [];
    let etiquetasEstrellas: EtiquetaPendiente[] = [];
    let etiquetasMessier: EtiquetaPendiente[] = [];
    let etiquetasCuerpos: EtiquetaPendiente[] = [];

    if (focusedBodyId !== null) {
      // Modo Foco reactivo: mantiene horizonte/cardinales y aísla únicamente el objeto enfocado
      const cuerpoEnfocado = cuerpos.find((c) => c.id === focusedBodyId);
      const constelacionEnfocada = !cuerpoEnfocado
        ? listaConstelacionesFoco.find((c) => c.codigo === focusedBodyId)
        : undefined;
      const messierEnfocado =
        !cuerpoEnfocado && !constelacionEnfocada
          ? listaMessierFoco.find((m) => m.id === focusedBodyId)
          : undefined;
      const estrellaEnfocada =
        !cuerpoEnfocado && !constelacionEnfocada && !messierEnfocado
          ? listaEstrellasFoco.find((e) => e.id === focusedBodyId)
          : undefined;

      if (constelacionEnfocada) {
        etiquetasConstelaciones = dibujarConstelaciones(
          ctxBase,
          [constelacionEnfocada],
          proyectarFn,
          paleta,
          tema,
          constelacionesInteractivas,
          soloPorEncimaHorizonte,
          true,
          nivelZoom
        );
        const estrellasMiembro = obtenerEstrellasDeConstelacion(
          constelacionEnfocada.codigo,
          listaEstrellasFoco
        );
        etiquetasEstrellas = dibujarEstrellas(
          ctxBase,
          estrellasMiembro,
          proyectarFn,
          paleta,
          tema,
          interactivos,
          soloPorEncimaHorizonte,
          undefined,
          nivelZoom
        );
        const targetConst = constelacionesInteractivas[0];
        if (targetConst) {
          interactivos.push({
            id: targetConst.codigo,
            categoria: 'constelacion',
            nombreCorto: targetConst.nombreEs,
            nombre: targetConst.nombreEs,
            subtitulo: `Constelación · ${targetConst.nombreLatin}`,
            altitud: targetConst.centroAltitud,
            acimut: targetConst.centroAcimut,
            magnitud: null,
            x: targetConst.xCentro,
            y: targetConst.yCentro,
          });
        }
      } else if (cuerpoEnfocado) {
        dibujarTrayectoria(
          ctxBase,
          trayectoria,
          tema,
          paleta,
          proyectarFn,
          soloPorEncimaHorizonte,
          nivelZoom
        );
        etiquetasCuerpos = dibujarCuerpos(
          ctxBase,
          [cuerpoEnfocado],
          tema,
          paleta,
          proyectarFn,
          interactivos,
          soloPorEncimaHorizonte,
          nivelZoom
        );
      } else if (messierEnfocado) {
        dibujarTrayectoria(
          ctxBase,
          trayectoria,
          tema,
          paleta,
          proyectarFn,
          soloPorEncimaHorizonte,
          nivelZoom
        );
        etiquetasMessier = dibujarMessier(
          ctxBase,
          [messierEnfocado],
          tema,
          proyectarFn,
          interactivos,
          soloPorEncimaHorizonte,
          nivelZoom
        );
      } else if (estrellaEnfocada) {
        dibujarTrayectoria(
          ctxBase,
          trayectoria,
          tema,
          paleta,
          proyectarFn,
          soloPorEncimaHorizonte,
          nivelZoom
        );
        etiquetasEstrellas = dibujarEstrellas(
          ctxBase,
          [estrellaEnfocada],
          proyectarFn,
          paleta,
          tema,
          interactivos,
          soloPorEncimaHorizonte,
          undefined,
          nivelZoom
        );
      }
    } else {
      etiquetasConstelaciones = mostrarConstelaciones
        ? dibujarConstelaciones(
            ctxBase,
            constelaciones,
            proyectarFn,
            paleta,
            tema,
            constelacionesInteractivas,
            soloPorEncimaHorizonte,
            false,
            nivelZoom
          )
        : [];

      etiquetasEstrellas = mostrarEstrellas
        ? dibujarEstrellas(
            ctxBase,
            estrellas,
            proyectarFn,
            paleta,
            tema,
            interactivos,
            soloPorEncimaHorizonte,
            limiteMagnitudEstrellas,
            nivelZoom
          )
        : [];

      etiquetasMessier = mostrarMessier
        ? dibujarMessier(
            ctxBase,
            messier,
            tema,
            proyectarFn,
            interactivos,
            soloPorEncimaHorizonte,
            nivelZoom
          )
        : [];

      dibujarTrayectoria(
        ctxBase,
        trayectoria,
        tema,
        paleta,
        proyectarFn,
        soloPorEncimaHorizonte,
        nivelZoom
      );
      etiquetasCuerpos = dibujarCuerpos(
        ctxBase,
        cuerpos,
        tema,
        paleta,
        proyectarFn,
        interactivos,
        soloPorEncimaHorizonte,
        nivelZoom
      );
    }

    const escalaFuenteSeleccion = calcularEscalaFuenteZoom(nivelZoom);
    const etiquetasSeleccionado: EtiquetaPendiente[] = [];
    if (astroSeleccionado && astroSeleccionado.categoria !== 'constelacion') {
      const objSeleccionado = interactivos.find(
        (item) =>
          item.id === astroSeleccionado.id &&
          item.categoria === astroSeleccionado.categoria
      );
      if (objSeleccionado && objSeleccionado.categoria !== 'cuerpo') {
        etiquetasSeleccionado.push({
          texto: objSeleccionado.nombreCorto,
          x: objSeleccionado.x + 10 * escalaFuenteSeleccion,
          y: objSeleccionado.y + 3 * escalaFuenteSeleccion,
          color: tema === 'rojo' ? '#ff5555' : paleta.highlightAccent,
          fuente: `bold ${(11 * escalaFuenteSeleccion).toFixed(2)}px system-ui, sans-serif`,
          alineacion: 'left',
          altura: 11 * escalaFuenteSeleccion,
        });
      }
    }

    dibujarEtiquetasPrioritarias(
      ctxBase,
      [
        etiquetasSeleccionado,
        etiquetasCuerpos,
        etiquetasMessier,
        etiquetasEstrellas,
        etiquetasConstelaciones,
      ],
      ancho,
      alto,
      paleta,
      tema,
      nivelZoom,
      [cajaObservador]
    );

    ctxBase.restore();
    ctxBase.restore();
    puntosInteractivosRef.current = interactivos;
    constelacionesInteractivasRef.current = constelacionesInteractivas;
    estadoComposicionRef.current = {
      astroSeleccionado,
      tema,
      modoMapa,
      dimensiones: dimensionesLienzo,
      zoom: zoomEfectivo,
      parametrosProyeccion,
    };

    const prefiereMovimientoReducido =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const faseInicial =
      astroSeleccionado && !prefiereMovimientoReducido
        ? (Math.sin(performance.now() / 320) + 1) / 2
        : 0.5;
    componerCanvasVisible(faseInicial);
  }, [
    cuerpos,
    estrellas,
    messier,
    constelaciones,
    listaEstrellasFoco,
    listaMessierFoco,
    listaConstelacionesFoco,
    tema,
    modoMapa,
    camara,
    dimensionesLienzo,
    zoomEfectivo,
    bovedaExpandida,
    mostrarConstelaciones,
    mostrarEstrellas,
    mostrarMessier,
    soloPorEncimaHorizonte,
    instrumentoActivo,
    trayectoria,
    magnitudLimiteVisible,
    astroSeleccionado,
    focusedBodyId,
    componerCanvasVisible,
  ]);

  // Effect 2: Bucle independiente de animación de la retícula pulsante (sin reiniciar al mover cámara)
  useEffect(() => {
    const prefiereMovimientoReducido =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!hayAstroSeleccionado || prefiereMovimientoReducido) {
      return;
    }

    let animacionId = 0;
    const animar = (tiempo: number) => {
      const fase = (Math.sin(tiempo / 320) + 1) / 2;
      componerCanvasVisible(fase);
      animacionId = window.requestAnimationFrame(animar);
    };
    animacionId = window.requestAnimationFrame(animar);

    return () => {
      window.cancelAnimationFrame(animacionId);
    };
  }, [hayAstroSeleccionado, componerCanvasVisible]);

  const buscarAstroEnCoordenadas = (
    clientX: number,
    clientY: number,
    esTactil: boolean
  ): ObjetoHover | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;

    const { zoom, parametrosProyeccion } = estadoComposicionRef.current;
    const coordenadas = convertirPunteroACoordenadasLogicas(
      clientX,
      clientY,
      rect,
      parametrosProyeccion
    );
    if (!coordenadas) return null;

    const { xBase: posX, yBase: posY, escalaCssX, escalaCssY } = coordenadas;
    const escalaMedia = (escalaCssX + escalaCssY) / 2;
    const umbral = ((esTactil ? 26 : 17) * escalaMedia) / zoom.nivelZoom;
    const candidatos: { obj: ObjetoHover; dist: number }[] = [];
    let distMin = umbral;

    for (const obj of puntosInteractivosRef.current) {
      if (obj.categoria === 'constelacion') continue;
      const dist = Math.hypot(obj.x - posX, obj.y - posY);
      if (dist < umbral) {
        candidatos.push({ obj, dist });
        if (dist < distMin) distMin = dist;
      }
    }

    if (candidatos.length > 0) {
      const prioridadCategoria: Record<CategoriaAstro, number> = {
        cuerpo: 4,
        messier: 3,
        estrella: 2,
        constelacion: 1,
      };

      const margenCercano = (6 * escalaMedia) / zoom.nivelZoom;
      const margenDesempate = (1.5 * escalaMedia) / zoom.nivelZoom;
      const cercanos = candidatos.filter((c) => c.dist <= distMin + margenCercano);
      cercanos.sort((a, b) => {
        const diffPrio =
          prioridadCategoria[b.obj.categoria] - prioridadCategoria[a.obj.categoria];
        if (diffPrio !== 0) return diffPrio;
        const diffDist = a.dist - b.dist;
        if (Math.abs(diffDist) > margenDesempate) return diffDist;
        return (a.obj.magnitud ?? 99) - (b.obj.magnitud ?? 99);
      });

      return cercanos[0].obj;
    }

    // Si no se tocó un astro puntual, comprobar líneas o centro de constelaciones visibles
    const umbralConst = ((esTactil ? 20 : 12) * escalaMedia) / zoom.nivelZoom;
    let mejorConst: ConstelacionInteractiva | null = null;
    let distConstMin = umbralConst;

    for (const c of constelacionesInteractivasRef.current) {
      const distCentro = Math.hypot(c.xCentro - posX, c.yCentro - posY);
      if (distCentro < distConstMin) {
        distConstMin = distCentro;
        mejorConst = c;
      }
      for (const seg of c.segmentos2D) {
        const dSeg = distanciaPuntoASegmento(posX, posY, seg.x1, seg.y1, seg.x2, seg.y2);
        if (dSeg < distConstMin) {
          distConstMin = dSeg;
          mejorConst = c;
        }
      }
    }

    if (!mejorConst) return null;

    return {
      id: mejorConst.codigo,
      categoria: 'constelacion',
      nombreCorto: mejorConst.nombreEs,
      nombre: mejorConst.nombreEs,
      subtitulo: `Constelación · ${mejorConst.nombreLatin}`,
      altitud: mejorConst.centroAltitud,
      acimut: mejorConst.centroAcimut,
      magnitud: null,
      x: mejorConst.xCentro,
      y: mejorConst.yCentro,
    };
  };

  const buscarAstroEnPuntero = (e: PointerEvent<HTMLCanvasElement>): ObjetoHover | null =>
    buscarAstroEnCoordenadas(e.clientX, e.clientY, e.pointerType === 'touch');

  const inspeccionarPuntero = (e: PointerEvent<HTMLCanvasElement>) => {
    setHoverInfo(buscarAstroEnPuntero(e));
  };

  const aplicarPanLogico = (dxCss: number, dyCss: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const { anchoLogicoDibujo, altoLogicoDibujo } = estadoComposicionRef.current.dimensiones;
    const escalaX = anchoLogicoDibujo / rect.width;
    const escalaY = altoLogicoDibujo / rect.height;

    setEstadoZoom((prev) =>
      acotarEstadoZoom(
        {
          ...prev,
          desplazamientoX: prev.desplazamientoX + dxCss * escalaX,
          desplazamientoY: prev.desplazamientoY + dyCss * escalaY,
        },
        anchoLogicoDibujo,
        altoLogicoDibujo
      )
    );
  };

  const manejarPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    punterosActivosRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (punterosActivosRef.current.size >= 2) {
      multipunteroActivoRef.current = true;
      if (arrastreRef.current) {
        arrastreRef.current.multipuntero = true;
        arrastreRef.current.movido = true;
      }

      if (bovedaExpandida && punterosActivosRef.current.size === 2) {
        const [p1, p2] = Array.from(punterosActivosRef.current.values());
        cancelarAnimacionCamara();
        cancelarRafArrastre();
        arrastreRef.current = null;
        pellizcoRef.current = {
          activo: true,
          distanciaInicial: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
          zoomInicial: estadoZoomRef.current.nivelZoom,
          centroInicialX: (p1.x + p2.x) / 2,
          centroInicialY: (p1.y + p2.y) / 2,
          desplInicialX: estadoZoomRef.current.desplazamientoX,
          desplInicialY: estadoZoomRef.current.desplazamientoY,
        };
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }
      return;
    }

    const puedePan2D =
      bovedaExpandida && modoMapa === '2D' && estadoZoomRef.current.nivelZoom > ZOOM_MINIMO;
    const modoGesto: 'orbita3d' | 'pan2d' | 'clic' =
      modoMapa === '3D' ? 'orbita3d' : puedePan2D ? 'pan2d' : 'clic';

    if (modoGesto === 'orbita3d' || modoGesto === 'pan2d') {
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    } else {
      inspeccionarPuntero(e);
    }

    arrastreRef.current = {
      activo: true,
      modo: modoGesto,
      pointerId: e.pointerId,
      inicioX: e.clientX,
      inicioY: e.clientY,
      ultimoX: e.clientX,
      ultimoY: e.clientY,
      movido: false,
      multipuntero: false,
    };
  };

  const manejarPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (punterosActivosRef.current.has(e.pointerId)) {
      punterosActivosRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pellizco = pellizcoRef.current;
      if (bovedaExpandida && pellizco?.activo && punterosActivosRef.current.size >= 2) {
        const [p1, p2] = Array.from(punterosActivosRef.current.values());
        const distanciaActual = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const factor = distanciaActual / Math.max(1, pellizco.distanciaInicial);
        const nuevoZoom = Math.max(
          ZOOM_MINIMO,
          Math.min(ZOOM_MAXIMO, Math.round(pellizco.zoomInicial * factor * 20) / 20)
        );
        const canvas = canvasRef.current;
        const rect = canvas?.getBoundingClientRect();
        const { anchoLogicoDibujo, altoLogicoDibujo } = estadoComposicionRef.current.dimensiones;
        const escalaX = rect && rect.width > 0 ? anchoLogicoDibujo / rect.width : 1;
        const escalaY = rect && rect.height > 0 ? altoLogicoDibujo / rect.height : 1;
        const centroActualX = (p1.x + p2.x) / 2;
        const centroActualY = (p1.y + p2.y) / 2;

        setEstadoZoom(
          acotarEstadoZoom(
            {
              nivelZoom: nuevoZoom,
              desplazamientoX:
                pellizco.desplInicialX + (centroActualX - pellizco.centroInicialX) * escalaX,
              desplazamientoY:
                pellizco.desplInicialY + (centroActualY - pellizco.centroInicialY) * escalaY,
            },
            anchoLogicoDibujo,
            altoLogicoDibujo
          )
        );
        return;
      }
      if (pellizco?.activo) {
        return;
      }
    }

    const arrastre = arrastreRef.current;
    if (arrastre && arrastre.activo && arrastre.pointerId === e.pointerId) {
      const dx = e.clientX - arrastre.ultimoX;
      const dy = e.clientY - arrastre.ultimoY;
      if (Math.hypot(e.clientX - arrastre.inicioX, e.clientY - arrastre.inicioY) >= UMBRAL_ARRASTRE_PX) {
        arrastre.movido = true;
      }
      arrastre.ultimoX = e.clientX;
      arrastre.ultimoY = e.clientY;

      if (arrastre.modo === 'clic') {
        inspeccionarPuntero(e);
        return;
      }

      deltaArrastrePendienteRef.current.dx += dx;
      deltaArrastrePendienteRef.current.dy += dy;

      if (rafArrastreRef.current === 0) {
        const modoArrastre = arrastre.modo;
        rafArrastreRef.current = window.requestAnimationFrame(() => {
          rafArrastreRef.current = 0;
          const { dx: dxAcum, dy: dyAcum } = deltaArrastrePendienteRef.current;
          deltaArrastrePendienteRef.current.dx = 0;
          deltaArrastrePendienteRef.current.dy = 0;
          if (dxAcum === 0 && dyAcum === 0) return;

          if (modoArrastre === 'orbita3d') {
            setCamara((prev) => {
              const siguiente: Camara3D = {
                rotAz: normalizarAcimut(prev.rotAz - dxAcum * 0.45),
                tilt: Math.max(12, Math.min(85, prev.tilt + dyAcum * 0.35)),
              };
              camaraRef.current = siguiente;
              return siguiente;
            });
          } else {
            aplicarPanLogico(dxAcum, dyAcum);
          }
        });
      }
      return;
    }

    inspeccionarPuntero(e);
  };

  const manejarPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const estabaEnPellizco = Boolean(pellizcoRef.current?.activo);
    const habiaMultiPuntero =
      multipunteroActivoRef.current || punterosActivosRef.current.size > 1;

    if (punterosActivosRef.current.has(e.pointerId)) {
      punterosActivosRef.current.delete(e.pointerId);
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (punterosActivosRef.current.size === 0) {
      multipunteroActivoRef.current = false;
    }

    if (estabaEnPellizco || habiaMultiPuntero) {
      ultimoArrastreTimestampRef.current = performance.now();
      if (punterosActivosRef.current.size === 0) {
        pellizcoRef.current = null;
      }
      arrastreRef.current = null;
      return;
    }

    const arrastre = arrastreRef.current;
    const distanciaTotal =
      arrastre && arrastre.pointerId === e.pointerId
        ? Math.hypot(e.clientX - arrastre.inicioX, e.clientY - arrastre.inicioY)
        : 0;
    const fueArrastre = Boolean(
      arrastre &&
        arrastre.pointerId === e.pointerId &&
        (arrastre.movido || arrastre.multipuntero || distanciaTotal >= UMBRAL_ARRASTRE_PX)
    );

    if (arrastre && arrastre.pointerId === e.pointerId) {
      if (rafArrastreRef.current !== 0) {
        const { dx: dxPendiente, dy: dyPendiente } = deltaArrastrePendienteRef.current;
        const modoArrastre = arrastre.modo;
        cancelarRafArrastre();
        if (dxPendiente !== 0 || dyPendiente !== 0) {
          if (modoArrastre === 'orbita3d') {
            setCamara((prev) => {
              const siguiente: Camara3D = {
                rotAz: normalizarAcimut(prev.rotAz - dxPendiente * 0.45),
                tilt: Math.max(12, Math.min(85, prev.tilt + dyPendiente * 0.35)),
              };
              camaraRef.current = siguiente;
              return siguiente;
            });
          } else if (modoArrastre === 'pan2d') {
            aplicarPanLogico(dxPendiente, dyPendiente);
          }
        }
      }
      arrastreRef.current = null;
    }

    if (fueArrastre) {
      ultimoArrastreTimestampRef.current = performance.now();
      return;
    }

    // Vista normal (compacta): un clic o toque limpio (< 6 px y un solo puntero) abre el modal inmersivo
    if (!bovedaExpandida) {
      ultimoAperturaPointerUpRef.current = performance.now();
      alternarBovedaExpandida(true);
      return;
    }

    // Modal inmersivo: seleccionar astro y abrir su ficha técnica o herramientas sin cerrar la bóveda
    if (modoMapa === '3D') {
      inspeccionarPuntero(e);
    }

    const encontrado = buscarAstroEnPuntero(e);
    if (encontrado) {
      if (
        focusedBodyId !== null &&
        encontrado.id === focusedBodyId &&
        onToggleSheet &&
        !isSheetOpen
      ) {
        onToggleSheet(true);
        return;
      }
      onSeleccionarAstro({
        id: encontrado.id,
        nombre: encontrado.nombreCorto,
        categoria: encontrado.categoria,
      });
    } else if (astroSeleccionado && focusedBodyId === null) {
      onSeleccionarAstro(null);
    }
  };

  const manejarClickCanvas = () => {
    if (bovedaExpandida) return;
    const ahora = performance.now();
    if (arrastreRef.current?.movido || multipunteroActivoRef.current) return;
    if (ahora - ultimoArrastreTimestampRef.current < UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS) return;
    if (ahora - ultimoAperturaPointerUpRef.current < UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS) return;
    alternarBovedaExpandida(true);
  };

  const manejarPointerCancel = (e: PointerEvent<HTMLCanvasElement>) => {
    if (punterosActivosRef.current.has(e.pointerId)) {
      punterosActivosRef.current.delete(e.pointerId);
    }
    if (punterosActivosRef.current.size === 0) {
      pellizcoRef.current = null;
      multipunteroActivoRef.current = false;
    }
    const arrastre = arrastreRef.current;
    if (arrastre && arrastre.pointerId === e.pointerId) {
      cancelarRafArrastre();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      arrastreRef.current = null;
    }
  };

  const manejarKeyDown = (e: KeyboardEvent<HTMLCanvasElement>) => {
    if (!bovedaExpandida && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      alternarBovedaExpandida(true);
      return;
    }

    if (modoMapa !== '3D') return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, rotAz: normalizarAcimut(prev.rotAz - 10) }));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, rotAz: normalizarAcimut(prev.rotAz + 10) }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, tilt: Math.min(85, prev.tilt + 5) }));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => ({ ...prev, tilt: Math.max(12, prev.tilt - 5) }));
    } else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') {
      e.preventDefault();
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara(CAMARA_INICIAL);
    }
  };

  const claseBotonVista = (activo: boolean) => {
    if (!activo) return 'opacity-70 hover:opacity-100';
    if (tema === 'rojo') return 'bg-red-950 text-red-500 border border-red-600';
    if (tema === 'claro') return 'bg-slate-800 text-white';
    return 'bg-sky-600 text-white';
  };

  const claseBotonObjetivo = (activo: boolean) => {
    if (!activo) return 'border-current/30 hover:bg-current/10';
    if (tema === 'rojo') return 'border-red-500 bg-red-950/80 text-red-300';
    if (tema === 'claro') return 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700';
    return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30';
  };

  const etiquetaNelm =
    typeof magnitudLimiteVisible === 'number' && Number.isFinite(magnitudLimiteVisible)
      ? instrumentoActivo !== 'Todos'
        ? `Límite ≤ ${magnitudLimiteVisible.toFixed(1)} mag · ${
            ETIQUETA_INSTRUMENTO[instrumentoActivo]
          }`
        : `NELM ≤ ${magnitudLimiteVisible.toFixed(1)} mag${
            bortle !== undefined ? ` · B${bortle}` : ''
          }`
      : null;

  const claseCabecera = bovedaExpandida
    ? `w-full shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl border text-xs ${obtenerClaseBarraFlotante(
        tema
      )}`
    : 'w-full shrink-0 flex flex-wrap items-center justify-between gap-2 text-xs';

  const claseCheckboxCapa = tema === 'rojo' ? 'accent-red-600' : undefined;
  const horaSimulada = bovedaExpandida
    ? formatearHoraEnZona(obs.fechaSeleccionada, obs.coordinates.timezone)
    : '';

  const contenidoBoveda = (
    <>
      {/* Cabecera compacta de 1 sola fila en vista normal / barra minimalista en modal inmersivo */}
      <div className={claseCabecera}>
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {!bovedaExpandida && (
            <h2 className="font-semibold text-xs sm:text-sm uppercase tracking-wider text-[var(--texto-secundario)] shrink-0">
              Bóveda Celeste
            </h2>
          )}

          <div
            role="group"
            aria-label="Modo de proyección del mapa"
            className="flex items-center gap-1 p-1 rounded-xl border border-current/20 bg-current/5 shrink-0"
          >
            <button
              type="button"
              aria-pressed={modoMapa === '2D'}
              aria-label="Vista 2D Planisferio"
              onClick={() => onCambiarModoMapa('2D')}
              className={`min-h-11 sm:min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                modoMapa === '2D'
              )}`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{bovedaExpandida ? '2D Planisferio' : '2D'}</span>
            </button>
            <button
              type="button"
              aria-pressed={modoMapa === '3D'}
              aria-label="Vista 3D Bóveda"
              onClick={() => onCambiarModoMapa('3D')}
              className={`min-h-11 sm:min-h-9 flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                modoMapa === '3D'
              )}`}
            >
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{bovedaExpandida ? '3D Bóveda' : '3D'}</span>
            </button>
          </div>

          {modoMapa === '3D' && (
            <button
              type="button"
              aria-label="Centrar bóveda celeste"
              onClick={() => {
                cancelarAnimacionCamara();
                cancelarRafArrastre();
                setCamara(CAMARA_INICIAL);
                restablecerZoom();
              }}
              className="shrink-0 min-h-11 sm:min-h-9 flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Centrar</span>
            </button>
          )}

          {bovedaExpandida && (
            <div
              role="group"
              aria-label="Controles de zoom de la bóveda"
              className="flex items-center gap-0.5 p-0.5 rounded-xl border border-current/20 bg-current/5 shrink-0"
            >
              <button
                type="button"
                aria-label="Alejar zoom"
                disabled={zoomEfectivo.nivelZoom <= ZOOM_MINIMO}
                onClick={() => ajustarZoomDelta(-PASO_ZOOM)}
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-current/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
              >
                −
              </button>
              <button
                type="button"
                aria-label="Restablecer zoom a 1x"
                title="Restablecer zoom a 1.0× (tecla 0)"
                onClick={restablecerZoom}
                className="min-h-11 sm:min-h-9 px-2 inline-flex items-center justify-center rounded-lg font-mono text-xs font-semibold hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                {zoomEfectivo.nivelZoom.toFixed(1)}×
              </button>
              <button
                type="button"
                aria-label="Acercar zoom"
                disabled={zoomEfectivo.nivelZoom >= ZOOM_MAXIMO}
                onClick={() => ajustarZoomDelta(PASO_ZOOM)}
                className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-lg font-mono text-sm font-semibold hover:bg-current/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors motion-reduce:transition-none"
              >
                +
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <BuscadorAstrosCombobox className={bovedaExpandida ? 'w-44 sm:w-64' : 'w-44 sm:w-56'} />

          {etiquetaNelm && (
            <span
              title="Magnitud límite visible estimada según escala Bortle, brillo lunar e instrumento"
              className="shrink-0 px-2 py-1 rounded-lg border border-current/20 bg-current/5 font-mono text-[11px] opacity-85"
            >
              {etiquetaNelm}
            </span>
          )}

          {bovedaExpandida && (
            <button
              type="button"
              onClick={() => alternarBovedaExpandida(false)}
              aria-label="Cerrar bóveda inmersiva"
              className="shrink-0 min-h-11 sm:min-h-9 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-current/25 hover:bg-current/10 font-medium cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Cerrar</span>
              <span className="hidden sm:inline font-mono text-[10px] opacity-70">(Esc)</span>
            </button>
          )}
        </div>
      </div>

      {/* Contenedor panorámico del lienzo (ajustado por ResizeObserver a todo el ancho y alto disponibles) */}
      <div
        ref={contenedorCanvasRef}
        className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden"
      >
        <div
          className={`flex items-center justify-center shrink-0 max-w-full max-h-full ${
            bovedaExpandida ? 'absolute' : 'relative lg:absolute'
          }`}
          style={{
            width: `${dimensionesLienzo.anchoVisualCss}px`,
            height: `${dimensionesLienzo.altoVisualCss}px`,
          }}
        >
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="img"
            title={
              !bovedaExpandida
                ? 'Pulsa sobre la bóveda para abrir la vista inmersiva'
                : undefined
            }
            aria-label={
              bovedaExpandida
                ? modoMapa === '3D'
                  ? 'Bóveda celeste interactiva en 3D con estrellas, constelaciones, objetos Messier y planetas'
                  : 'Mapa celeste interactivo con estrellas, constelaciones, objetos Messier y planetas'
                : modoMapa === '3D'
                  ? 'Bóveda celeste interactiva en 3D. Pulsa para abrir la vista inmersiva o arrastra para girar'
                  : 'Mapa celeste interactivo. Pulsa para abrir la vista inmersiva'
            }
            onClick={manejarClickCanvas}
            onKeyDown={manejarKeyDown}
            onPointerDown={manejarPointerDown}
            onPointerMove={manejarPointerMove}
            onPointerUp={manejarPointerUp}
            onPointerCancel={manejarPointerCancel}
            onPointerLeave={() => {
              if (!arrastreRef.current?.activo) setHoverInfo(null);
            }}
            className={`w-full h-full max-w-full max-h-full rounded-2xl ${
              tema === 'rojo'
                ? 'border border-red-900/70'
                : tema === 'claro'
                  ? 'border border-slate-300 shadow-lg'
                  : 'shadow-2xl'
            } ${
              modoMapa === '3D' || (bovedaExpandida && zoomEfectivo.nivelZoom > ZOOM_MINIMO)
                ? 'cursor-grab active:cursor-grabbing touch-none'
                : bovedaExpandida
                  ? 'cursor-crosshair touch-none'
                  : 'cursor-pointer'
            }`}
          />

          {/* Chip flotante de control del Modo Foco */}
          {focusedBodyId !== null && (
            <div
              role="status"
              aria-live="polite"
              className={`absolute top-2.5 inset-x-2.5 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 z-10 px-3 py-1.5 rounded-xl border text-xs flex flex-wrap items-center justify-center gap-2 shadow-lg ${CLASES_TOOLTIP[tema]}`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold max-w-44 sm:max-w-56 truncate">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  En foco: {focusedBodyName ?? astroSeleccionado?.nombre ?? focusedBodyId}
                </span>
              </span>

              <div className="flex items-center gap-1.5">
                {onToggleSheet && (
                  <button
                    type="button"
                    onClick={() => onToggleSheet()}
                    aria-label={
                      isSheetOpen
                        ? 'Ocultar ficha técnica manteniendo el foco'
                        : 'Ver ficha técnica del objeto enfocado'
                    }
                    className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonObjetivo(
                      !isSheetOpen
                    )}`}
                  >
                    <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{isSheetOpen ? 'Ocultar ficha' : 'Ver ficha'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => (onClearFocus ? onClearFocus() : onSeleccionarAstro(null))}
                  aria-label="Salir del modo foco y mostrar todo el cielo"
                  className="min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/30 hover:bg-current/10 font-medium cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Mostrar todo</span>
                </button>
              </div>
            </div>
          )}

          {/* Insignia táctil discreta de acceso a Vista inmersiva en modo compacto */}
          {!bovedaExpandida && (
            <span
              className={`pointer-events-none absolute bottom-2.5 right-2.5 z-[5] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium shadow-sm ${CLASES_TOOLTIP[tema]}`}
            >
              <Maximize2 className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Vista inmersiva</span>
            </span>
          )}

          {/* Aviso discreto cuando el astro en foco se encuentra bajo el horizonte */}
          {avisoBajoHorizonte && (
            <div
              role="status"
              className={`pointer-events-none absolute left-1/2 bottom-3 -translate-x-1/2 max-w-[85%] px-3.5 py-2 rounded-xl border text-xs text-center shadow-lg ${CLASES_TOOLTIP[tema]}`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {avisoBajoHorizonte.nombre} está bajo el horizonte
              </span>
              <span className="block font-mono text-[11px] opacity-80 mt-0.5">
                Alt {avisoBajoHorizonte.altitud.toFixed(1)}° · Az{' '}
                {avisoBajoHorizonte.acimut.toFixed(1)}°
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Tarjeta de trayectoria en vista normal */}
      {!bovedaExpandida && astroSeleccionado && astroSeleccionado.categoria !== 'constelacion' && (
        <div
          className={`w-full shrink-0 px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${CLASES_TOOLTIP[tema]}`}
        >
          <div className="min-w-0 space-y-0.5">
            <div className="font-semibold flex flex-wrap items-center gap-2">
              <span>Trayectoria ±6h: {astroSeleccionado.nombre}</span>
              {objetivoDetalleSeleccionado && (
                <span className="font-mono text-[11px] opacity-80">
                  Mag {objetivoDetalleSeleccionado.magnitud.toFixed(1)}
                </span>
              )}
            </div>
            {objetivoDetalleSeleccionado && (
              <div className="font-mono text-[11px] opacity-75 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                {objetivoDetalleSeleccionado.constelacion && (
                  <span>{objetivoDetalleSeleccionado.constelacion}</span>
                )}
                <span>AR {formatearRA(objetivoDetalleSeleccionado.raHoras)}</span>
                <span>Dec {formatearDec(objetivoDetalleSeleccionado.decGrados)}</span>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {objetivoDetalleSeleccionado && onToggleObjetivo && (
              <button
                type="button"
                aria-pressed={esObjetivoEnSesion}
                onClick={() => onToggleObjetivo(objetivoDetalleSeleccionado)}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonObjetivo(
                  esObjetivoEnSesion
                )}`}
              >
                {esObjetivoEnSesion ? (
                  <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Objetivo esta noche</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSeleccionarAstro(null)}
              aria-label="Quitar selección de astro"
              className="min-h-11 sm:min-h-8 flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" /> Limpiar
            </button>
          </div>
        </div>
      )}

      {/* Pie inferior: barra de estado estable (+ controles de tiempo/capas y accesos en Modal Inmersivo) */}
      <div className="w-full shrink-0 flex flex-col gap-2">
        <div
          aria-live="polite"
          aria-atomic="true"
          className={`w-full min-h-11 px-3.5 py-2 rounded-xl border text-xs font-mono flex flex-wrap items-center justify-between gap-2 ${
            bovedaExpandida ? obtenerClaseBarraFlotante(tema) : CLASES_TOOLTIP[tema]
          }`}
        >
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 flex-1 min-w-0">
            {hoverInfo ? (
              <>
                <span className="font-bold text-sm">{hoverInfo.nombre}</span>
                <span className="opacity-80">{hoverInfo.subtitulo}</span>
                <span>Alt: {hoverInfo.altitud}°</span>
                <span>Acimut: {hoverInfo.acimut}°</span>
                {hoverInfo.magnitud !== null && <span>Mag: {hoverInfo.magnitud}</span>}
              </>
            ) : bovedaExpandida && astroSeleccionado ? (
              <>
                <span className="font-bold text-sm">{astroSeleccionado.nombre}</span>
                {objetivoDetalleSeleccionado && (
                  <>
                    <span>Mag {objetivoDetalleSeleccionado.magnitud.toFixed(1)}</span>
                    <span>AR {formatearRA(objetivoDetalleSeleccionado.raHoras)}</span>
                    <span>Dec {formatearDec(objetivoDetalleSeleccionado.decGrados)}</span>
                  </>
                )}
              </>
            ) : (
              <span className="font-sans opacity-70 text-center w-full sm:w-auto">
                {bovedaExpandida
                  ? 'Pulsa sobre cualquier astro para ver su ficha técnica o usa la rueda/pellizco para hacer zoom'
                  : 'Pasa el cursor sobre un astro · Pulsa sobre la bóveda para abrir la vista inmersiva'}
              </span>
            )}
          </div>

          {bovedaExpandida && (
            <div className="flex flex-wrap items-center gap-1.5 font-sans shrink-0">
              {astroSeleccionado && onToggleSheet && (
                <button
                  type="button"
                  onClick={() => onToggleSheet()}
                  aria-label={
                    isSheetOpen
                      ? 'Ocultar ficha técnica del astro seleccionado'
                      : 'Abrir ficha técnica del astro seleccionado'
                  }
                  className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonObjetivo(
                    !isSheetOpen
                  )}`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{isSheetOpen ? 'Ocultar ficha' : 'Ver ficha'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={obs.abrirBrujula}
                aria-label="Apuntar en brújula 3D"
                className="min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 font-medium cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Brújula 3D</span>
              </button>
            </div>
          )}
        </div>

        {/* Franja inferior de controles esenciales de tiempo y capas en Modal Inmersivo */}
        {bovedaExpandida && (
          <div
            role="region"
            aria-label="Controles rápidos de tiempo y capas en bóveda expandida"
            className={`w-full px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${obtenerClaseBarraFlotante(
              tema
            )}`}
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0 max-w-full">
              <button
                type="button"
                onClick={() => obs.ajustarTiempoRapido('ahora')}
                className="min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                Ahora
              </button>
              <button
                type="button"
                onClick={() => obs.ajustarTiempoRapido('noche')}
                className="min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                Esta noche
              </button>
              <button
                type="button"
                onClick={() => obs.ajustarTiempoRapido('mas1h')}
                className="min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>+1h</span>
              </button>
              <button
                type="button"
                onClick={obs.alternarTimeLapse}
                aria-pressed={obs.timeLapseActivo}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-current/25 font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                  obs.timeLapseActivo
                )}`}
              >
                {obs.timeLapseActivo ? (
                  <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{obs.timeLapseActivo ? 'Pausa' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={() => obs.cambiarVelocidadTimeLapse(15)}
                aria-pressed={obs.velocidadTimeLapse === 15}
                className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-lg border border-current/25 font-mono cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                  obs.velocidadTimeLapse === 15
                )}`}
              >
                +15 min/s
              </button>
              <button
                type="button"
                onClick={() => obs.cambiarVelocidadTimeLapse(60)}
                aria-pressed={obs.velocidadTimeLapse === 60}
                className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-lg border border-current/25 font-mono cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonVista(
                  obs.velocidadTimeLapse === 60
                )}`}
              >
                +1 h/s
              </button>
              <span
                aria-label="Hora local simulada y estado solar"
                className="min-h-8 max-w-full px-2.5 py-1 rounded-lg border border-current/20 bg-current/5 font-mono text-[11px] inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums"
              >
                <Clock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span className="font-semibold">{horaSimulada}</span>
                {obs.estadoSolar && (
                  <>
                    <span aria-hidden="true" className="opacity-60">
                      ·
                    </span>
                    <span className="opacity-85">
                      {obs.estadoSolar.fase} · Sol {obs.estadoSolar.altitudSol}°
                    </span>
                  </>
                )}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="opacity-70 inline-flex items-center gap-1 mr-0.5">
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Capas:</span>
              </span>
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
                <input
                  type="checkbox"
                  className={claseCheckboxCapa}
                  checked={obs.preferencias.capas.constelaciones}
                  onChange={(e) => obs.toggleCapa('constelaciones', e.target.checked)}
                />
                <span>Constelaciones</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
                <input
                  type="checkbox"
                  className={claseCheckboxCapa}
                  checked={obs.preferencias.capas.estrellas}
                  onChange={(e) => obs.toggleCapa('estrellas', e.target.checked)}
                />
                <span>Estrellas</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
                <input
                  type="checkbox"
                  className={claseCheckboxCapa}
                  checked={obs.preferencias.capas.messier}
                  onChange={(e) => obs.toggleCapa('messier', e.target.checked)}
                />
                <span>Messier</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </>
  );

  if (bovedaExpandida) {
    return (
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-3 ${obtenerClaseBackdropExpandido(
          tema
        )}`}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            alternarBovedaExpandida(false);
          }
        }}
      >
        <div
          role="dialog"
          aria-modal={true}
          aria-label="Bóveda Celeste Expandida"
          className={`w-[95vw] h-[94dvh] max-w-none rounded-2xl border flex flex-col justify-between gap-2 p-2.5 sm:p-3.5 overflow-hidden ${obtenerClaseSuperficieExpandida(
            tema
          )}`}
        >
          {contenidoBoveda}
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full flex-1 min-h-0 flex flex-col justify-between gap-1.5">
      {contenidoBoveda}
    </div>
  );
}

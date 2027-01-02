import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import type {
  CajaEtiquetaLienzo,
  PerfilHorizonteLocal,
  TemaVisual,
} from '../../types/astronomy';
import type {
  ConstelacionCartaProyectada,
  MarcadorCatalogoCartaEvaluado,
  ModoPaletaCartaEstelar,
  PaletaRenderCartaEstelar,
  PoligonoHorizonteCarta,
  ProjectedStar,
  PuntoPlanoCarta,
  StarChartLayers,
  StarChartObserver,
} from '../../types/starChart';
import { DEFAULT_CANVAS_PADDING } from '../../hooks/useStarChart';
import {
  calcularPoligonoHorizonteCarta,
  construirPaletaCartaEstelar,
} from '../../utils/astronomia/cartaEstelarAvanzada';
import {
  PRIORIDAD_ETIQUETA_LIENZO,
  resolverColisionesEtiquetas,
} from '../../utils/etiquetasLienzo';
import { formatearHoraEnZona } from '../../utils/lunarCalculations';
import {
  calcularDprLienzoAdaptativo,
  obtenerEntradasPerfilGraficoDesdeEntorno,
} from '../../utils/rendimientoMovil';
import {
  ALTITUD_MINIMA_ESTEREOGRAFICA,
  clamp,
  findNearestStar,
  getSpectralColor,
  projectStereographic,
  proyectarLoteEcuatorialAHorizontal,
} from '../../utils/skyProjection';

export interface PropsExtraStarChartCanvas {
  readonly perfilHorizonte?: PerfilHorizonteLocal | null;
  readonly mostrarHorizonte?: boolean;
  readonly marcadoresCatalogo?: readonly MarcadorCatalogoCartaEvaluado[];
  readonly modoPaletaForzado?: ModoPaletaCartaEstelar;
  readonly onExportarLienzoImpresion?: () => string | null;
}

export interface HandleExportacionCartaEstelar {
  readonly exportarDataUrlImpresionA4: () => string | null;
}

export interface StarChartCanvasProps extends PropsExtraStarChartCanvas {
  projectedStars: ReadonlyArray<ProjectedStar>;
  constellations: ReadonlyArray<ConstelacionCartaProyectada>;
  layers: StarChartLayers;
  selectedStar: ProjectedStar | null;
  hoveredStar: ProjectedStar | null;
  date: Date;
  timezone: string;
  locationName: string;
  visibleCount: number;
  tema: TemaVisual;
  padding?: number;
  observer?: StarChartObserver;
  modoEspejo?: boolean;
  refExportacion?: RefObject<HandleExportacionCartaEstelar | null>;
  onSizeChange?: (size: number) => void;
  onSelectStar: (star: ProjectedStar | null) => void;
  onHoverStar: (star: ProjectedStar | null) => void;
}

interface MarcadorDsoProyectado {
  readonly marcador: MarcadorCatalogoCartaEvaluado;
  readonly x: number;
  readonly y: number;
  readonly altitudGrados: number;
  readonly esComodo: boolean;
}

const DEG_TO_RAD = Math.PI / 180;
const STAR_HIT_RADIUS_PX = 18;
const MAX_ETIQUETAS_DSO_CARTA = 26;
const TAMANO_LOGICO_RESPALDO = 560;
const TAMANO_IMPRESION_MIN_PX = 640;
const TAMANO_IMPRESION_MAX_PX = 760;

function formatTimeForAria(date: Date, timezone: string): string {
  return formatearHoraEnZona(date, timezone, 'hora desconocida');
}

function getRedFilterStarColor(magnitude: number): string {
  if (magnitude < 0.8) return '#ff3b3b';
  if (magnitude < 2.2) return '#ef4444';
  return '#dc2626';
}

function colorConAlfa(colorHex: string, alfa: number): string {
  const alfaAcotada = clamp(alfa, 0, 1);
  const limpio = colorHex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(limpio)) {
    const r = Number.parseInt(limpio.slice(0, 2), 16);
    const g = Number.parseInt(limpio.slice(2, 4), 16);
    const b = Number.parseInt(limpio.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alfaAcotada})`;
  }
  if (/^[0-9a-fA-F]{3}$/.test(limpio)) {
    const r = Number.parseInt(limpio[0] + limpio[0], 16);
    const g = Number.parseInt(limpio[1] + limpio[1], 16);
    const b = Number.parseInt(limpio[2] + limpio[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alfaAcotada})`;
  }
  return colorHex;
}

function reflejarXSiEspejo(x: number, centro: number, modoEspejo: boolean): number {
  return modoEspejo ? centro * 2 - x : x;
}

function proyectarHorizontalCarta(
  altitudGrados: number,
  azimutGrados: number,
  centro: number,
  radioDisco: number,
  modoEspejo: boolean
): PuntoPlanoCarta {
  const punto = projectStereographic(
    altitudGrados,
    azimutGrados,
    centro,
    centro,
    radioDisco
  );
  return {
    x: reflejarXSiEspejo(punto.x, centro, modoEspejo),
    y: punto.y,
  };
}

interface ParametrosDibujoCarta {
  readonly ctx: CanvasRenderingContext2D;
  readonly tamanoLogico: number;
  readonly padding: number;
  readonly paleta: PaletaRenderCartaEstelar;
  readonly layers: StarChartLayers;
  readonly constellations: ReadonlyArray<ConstelacionCartaProyectada>;
  readonly projectedStars: ReadonlyArray<ProjectedStar>;
  readonly selectedStar: ProjectedStar | null;
  readonly hoveredStar: ProjectedStar | null;
  readonly poligonoHorizonte: PoligonoHorizonteCarta | null;
  readonly marcadoresDso: ReadonlyArray<MarcadorDsoProyectado>;
  readonly modoEspejo: boolean;
}

function dibujarCartaEnContexto({
  ctx,
  tamanoLogico,
  padding,
  paleta,
  layers,
  constellations,
  projectedStars,
  selectedStar,
  hoveredStar,
  poligonoHorizonte,
  marcadoresDso,
  modoEspejo,
}: ParametrosDibujoCarta): void {
  const esModoRojo = paleta.modo === 'rojo';
  const esAhorroTinta = paleta.esAhorroTinta;

  ctx.clearRect(0, 0, tamanoLogico, tamanoLogico);
  if (esAhorroTinta || esModoRojo) {
    ctx.fillStyle = paleta.fondoLienzo;
    ctx.fillRect(0, 0, tamanoLogico, tamanoLogico);
  }

  const safePadding = clamp(padding, 16, tamanoLogico * 0.25);
  const center = tamanoLogico / 2;
  const diskRadius = Math.max(10, center - safePadding);

  // 1. Fondo de la cúpula celeste
  ctx.beginPath();
  ctx.arc(center, center, diskRadius, 0, Math.PI * 2);
  if (esAhorroTinta || esModoRojo) {
    ctx.fillStyle = paleta.fondoCupula;
  } else {
    const skyGradient = ctx.createRadialGradient(
      center,
      center,
      diskRadius * 0.05,
      center,
      center,
      diskRadius
    );
    skyGradient.addColorStop(0, paleta.fondoCupula);
    skyGradient.addColorStop(0.72, paleta.fondoCupula);
    skyGradient.addColorStop(1, paleta.modo === 'claro' ? '#091326' : paleta.fondoLienzo);
    ctx.fillStyle = skyGradient;
  }
  ctx.fill();

  // 2. Clipping estricto al círculo del horizonte
  ctx.save();
  ctx.beginPath();
  ctx.arc(center, center, diskRadius, 0, Math.PI * 2);
  ctx.clip();

  // 3. Cuadrícula altazimutal opcional (círculos de 30° y 60° + ejes)
  if (layers.showAltAzGrid) {
    ctx.strokeStyle = paleta.rejillaSecundaria;
    ctx.lineWidth = esAhorroTinta ? 0.9 : 1;
    ctx.setLineDash([4, 4]);

    const altitudes = [30, 60] as const;
    for (const alt of altitudes) {
      const ringRadius = diskRadius * Math.tan(((90 - alt) / 2) * DEG_TO_RAD);
      ctx.beginPath();
      ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.save();
      ctx.setLineDash([]);
      ctx.font = '500 10px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.fillStyle = esAhorroTinta ? paleta.cardinalTexto : paleta.rejillaPrincipal;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`${alt}°`, center, center - ringRadius - 3);
      ctx.restore();
    }

    ctx.strokeStyle = paleta.rejillaPrincipal;
    ctx.beginPath();
    ctx.moveTo(center, center - diskRadius);
    ctx.lineTo(center, center + diskRadius);
    ctx.moveTo(center - diskRadius, center);
    ctx.lineTo(center + diskRadius, center);
    ctx.stroke();

    ctx.setLineDash([]);

    // Marca sutil del cenit (90°)
    ctx.strokeStyle = paleta.rejillaPrincipal;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(center - 5, center);
    ctx.lineTo(center + 5, center);
    ctx.moveTo(center, center - 5);
    ctx.lineTo(center, center + 5);
    ctx.stroke();
  }

  // 4. Líneas de constelaciones (recortadas al horizonte)
  if (layers.showConstellations) {
    ctx.strokeStyle = paleta.constelacionTrazo;
    ctx.lineWidth = esAhorroTinta ? 1.05 : 1.15;
    ctx.lineCap = 'round';
    ctx.beginPath();

    for (const constellation of constellations) {
      for (const segmento of constellation.segmentos) {
        if (
          segmento.altitudDesde <= ALTITUD_MINIMA_ESTEREOGRAFICA ||
          segmento.altitudHasta <= ALTITUD_MINIMA_ESTEREOGRAFICA
        ) {
          continue;
        }
        if (
          !Number.isFinite(segmento.x1) ||
          !Number.isFinite(segmento.y1) ||
          !Number.isFinite(segmento.x2) ||
          !Number.isFinite(segmento.y2)
        ) {
          continue;
        }
        const x1 = reflejarXSiEspejo(segmento.x1, center, modoEspejo);
        const x2 = reflejarXSiEspejo(segmento.x2, center, modoEspejo);
        ctx.moveTo(x1, segmento.y1);
        ctx.lineTo(x2, segmento.y2);
      }
    }
    ctx.stroke();
  }

  // 5. Nombres de constelaciones opcionales
  if (layers.showConstellationLabels) {
    ctx.font = '600 10px "Space Grotesk Variable", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = esAhorroTinta ? paleta.constelacionTrazo : paleta.etiquetaTexto;

    for (const constellation of constellations) {
      if (!constellation.mostrarEtiqueta) continue;
      if (
        !Number.isFinite(constellation.etiquetaX) ||
        !Number.isFinite(constellation.etiquetaY)
      ) {
        continue;
      }
      const lx = reflejarXSiEspejo(constellation.etiquetaX, center, modoEspejo);
      ctx.fillText(constellation.nombreEs.toUpperCase(), lx, constellation.etiquetaY);
    }
  }

  // 6. Silueta anular del horizonte local (si está activa y con obstáculos > 0°)
  if (
    poligonoHorizonte &&
    poligonoHorizonte.activo &&
    poligonoHorizonte.puntosHorizonte.length >= 3 &&
    poligonoHorizonte.puntosBordeExterior.length >= 3
  ) {
    const { puntosHorizonte, puntosBordeExterior } = poligonoHorizonte;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(puntosBordeExterior[0].x, puntosBordeExterior[0].y);
    for (let i = 1; i < puntosBordeExterior.length; i += 1) {
      ctx.lineTo(puntosBordeExterior[i].x, puntosBordeExterior[i].y);
    }
    ctx.closePath();

    const ultimoIdx = puntosHorizonte.length - 1;
    ctx.moveTo(puntosHorizonte[ultimoIdx].x, puntosHorizonte[ultimoIdx].y);
    for (let i = ultimoIdx - 1; i >= 0; i -= 1) {
      ctx.lineTo(puntosHorizonte[i].x, puntosHorizonte[i].y);
    }
    ctx.closePath();

    ctx.fillStyle = paleta.lineaHorizonteRelleno;
    ctx.fill('evenodd');

    // Contorno superior de obstáculos del horizonte
    ctx.beginPath();
    ctx.moveTo(puntosHorizonte[0].x, puntosHorizonte[0].y);
    for (let i = 1; i < puntosHorizonte.length; i += 1) {
      ctx.lineTo(puntosHorizonte[i].x, puntosHorizonte[i].y);
    }
    ctx.strokeStyle = paleta.lineaHorizonteTrazo;
    ctx.lineWidth = esAhorroTinta ? 1.5 : 1.7;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 7. Marcadores DSO filtrados (Messier + NGC/IC) con diferenciación visible vs. reto/parcial
  if (marcadoresDso.length > 0) {
    const candidatasEtiquetasDso: CajaEtiquetaLienzo[] = [];
    ctx.font = '500 9.5px "JetBrains Mono Variable", ui-monospace, monospace';

    for (const item of marcadoresDso) {
      const radioDso = item.esComodo ? 4.2 : 3.8;
      ctx.save();
      ctx.strokeStyle = item.esComodo ? paleta.dsoVisibleTrazo : paleta.dsoRetoTrazo;
      ctx.lineWidth = item.esComodo ? 1.35 : 1.2;

      if (item.esComodo) {
        ctx.beginPath();
        ctx.arc(item.x, item.y, radioDso, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.setLineDash([2.5, 2]);
        ctx.beginPath();
        ctx.moveTo(item.x, item.y - radioDso);
        ctx.lineTo(item.x + radioDso, item.y);
        ctx.lineTo(item.x, item.y + radioDso);
        ctx.lineTo(item.x - radioDso, item.y);
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      const textoId = item.marcador.id;
      const anchoMedido = Math.max(20, textoId.length * 5.8);
      const prioridadBase = item.esComodo
        ? PRIORIDAD_ETIQUETA_LIENZO.MESSIER + 6
        : PRIORIDAD_ETIQUETA_LIENZO.MESSIER;
      const bonusMag =
        item.marcador.magnitud !== null && Number.isFinite(item.marcador.magnitud)
          ? Math.max(0, 12 - item.marcador.magnitud)
          : 0;

      candidatasEtiquetasDso.push({
        id: `dso-${item.marcador.id}`,
        texto: textoId,
        x: item.x + radioDso + 4,
        y: item.y,
        ancho: anchoMedido,
        alto: 11,
        alineacion: 'left',
        lineaBase: 'middle',
        prioridad: prioridadBase + bonusMag * 0.4,
        colorTexto: paleta.etiquetaTexto,
        colorHalo: paleta.etiquetaFondo,
        fuente: '500 9.5px "JetBrains Mono Variable", ui-monospace, monospace',
      });
    }

    const etiquetasResueltas = resolverColisionesEtiquetas(
      candidatasEtiquetasDso,
      { ancho: tamanoLogico, alto: tamanoLogico },
      {
        padPx: 4,
        margenBordePx: safePadding + 6,
        maxEtiquetas: MAX_ETIQUETAS_DSO_CARTA,
      }
    );

    ctx.save();
    ctx.font = '500 9.5px "JetBrains Mono Variable", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = paleta.etiquetaFondo;
    ctx.fillStyle = paleta.etiquetaTexto;

    for (const etiqueta of etiquetasResueltas) {
      ctx.textAlign = etiqueta.alineacionFinal;
      ctx.strokeText(etiqueta.texto, etiqueta.xFinal, etiqueta.yFinal);
      ctx.fillText(etiqueta.texto, etiqueta.xFinal, etiqueta.yFinal);
    }
    ctx.restore();
  }

  // 8. Estrellas visibles (altitudeDeg >= 0 y magnitude <= maxMagnitude)
  for (const item of projectedStars) {
    if (!item.visible) continue;

    const sx = reflejarXSiEspejo(item.x, center, modoEspejo);
    const sy = item.y;

    const starColor = esAhorroTinta
      ? paleta.estrellaColor
      : esModoRojo
        ? getRedFilterStarColor(item.star.magnitude)
        : getSpectralColor(item.star.spectralClass);

    // Brillo (glow) suave para estrellas brillantes solo en pantalla (no en ahorro de tinta)
    if (!esAhorroTinta && item.star.magnitude < 1.5) {
      const glowRadius = item.radius * 3.4;
      const glow = ctx.createRadialGradient(
        sx,
        sy,
        item.radius * 0.2,
        sx,
        sy,
        glowRadius
      );
      glow.addColorStop(0, starColor);
      glow.addColorStop(
        0.35,
        esModoRojo ? 'rgba(220, 0, 0, 0.30)' : colorConAlfa(starColor, 0.33)
      );
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy, glowRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Disco central de la estrella
    ctx.fillStyle = starColor;
    ctx.beginPath();
    ctx.arc(sx, sy, item.radius, 0, Math.PI * 2);
    ctx.fill();

    // Etiquetas de estrellas destacadas o seleccionadas
    const isSelected = !esAhorroTinta && selectedStar?.star.id === item.star.id;
    const isHovered = !esAhorroTinta && hoveredStar?.star.id === item.star.id;
    const shouldShowLabel =
      isSelected ||
      isHovered ||
      (layers.showStarLabels &&
        (item.star.magnitude <= 2.15 ||
          item.star.id === 'Alp UMi' ||
          item.star.name === 'Polaris'));

    if (shouldShowLabel) {
      const labelX = sx + item.radius + 5;
      const labelY = sy - 2;
      ctx.font =
        isSelected || isHovered
          ? '600 11px "Inter Variable", system-ui, sans-serif'
          : '500 10px "Inter Variable", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = paleta.etiquetaFondo;
      ctx.strokeText(item.star.name, labelX, labelY);
      ctx.fillStyle = paleta.etiquetaTexto;
      ctx.fillText(item.star.name, labelX, labelY);
    }
  }

  // 9. Halo de hover y retícula de selección (solo en pantalla)
  if (
    !esAhorroTinta &&
    hoveredStar &&
    hoveredStar.visible &&
    hoveredStar.star.id !== selectedStar?.star.id
  ) {
    const hx = reflejarXSiEspejo(hoveredStar.x, center, modoEspejo);
    ctx.save();
    ctx.strokeStyle = paleta.etiquetaTexto;
    ctx.lineWidth = 1.25;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(hx, hoveredStar.y, hoveredStar.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (!esAhorroTinta && selectedStar && selectedStar.visible) {
    const selX = reflejarXSiEspejo(selectedStar.x, center, modoEspejo);
    const ringRadius = selectedStar.radius + 9;
    ctx.save();
    ctx.strokeStyle = paleta.dsoVisibleTrazo;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(selX, selectedStar.y, ringRadius, 0, Math.PI * 2);
    ctx.stroke();

    const tickInner = ringRadius + 2;
    const tickOuter = ringRadius + 6;
    ctx.beginPath();
    ctx.moveTo(selX, selectedStar.y - tickInner);
    ctx.lineTo(selX, selectedStar.y - tickOuter);
    ctx.moveTo(selX, selectedStar.y + tickInner);
    ctx.lineTo(selX, selectedStar.y + tickOuter);
    ctx.moveTo(selX - tickInner, selectedStar.y);
    ctx.lineTo(selX - tickOuter, selectedStar.y);
    ctx.moveTo(selX + tickInner, selectedStar.y);
    ctx.lineTo(selX + tickOuter, selectedStar.y);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore(); // Fin del clipping circular del horizonte

  // 10. Anillo exterior del horizonte y marcas de azimut
  ctx.strokeStyle = paleta.bordeCupula;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(center, center, diskRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = paleta.rejillaPrincipal;
  const signoEspejo = modoEspejo ? 1 : -1;
  for (let az = 0; az < 360; az += 15) {
    const isMajor = az % 90 === 0;
    const isMid = az % 45 === 0 && !isMajor;
    const tickLen = isMajor ? 7 : isMid ? 5 : 3;
    const azRad = az * DEG_TO_RAD;
    const dx = signoEspejo * Math.sin(azRad);
    const dy = -Math.cos(azRad);
    ctx.lineWidth = isMajor ? 1.6 : 1;
    ctx.beginPath();
    ctx.moveTo(center + dx * diskRadius, center + dy * diskRadius);
    ctx.lineTo(
      center + dx * (diskRadius + tickLen),
      center + dy * (diskRadius + tickLen)
    );
    ctx.stroke();
  }

  // 11. Puntos cardinales (N arriba; E izquierda en vista normal o derecha en modo espejo)
  const cardinalOffset = diskRadius + Math.min(20, safePadding * 0.56);
  const cardinals: ReadonlyArray<{
    label: string;
    azDeg: number;
    major: boolean;
  }> = [
    { label: 'N', azDeg: 0, major: true },
    { label: 'NE', azDeg: 45, major: false },
    { label: 'E', azDeg: 90, major: true },
    { label: 'SE', azDeg: 135, major: false },
    { label: 'S', azDeg: 180, major: true },
    { label: 'SO', azDeg: 225, major: false },
    { label: 'O', azDeg: 270, major: true },
    { label: 'NO', azDeg: 315, major: false },
  ];

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const point of cardinals) {
    const azRad = point.azDeg * DEG_TO_RAD;
    const tx = center + signoEspejo * Math.sin(azRad) * cardinalOffset;
    const ty = center - Math.cos(azRad) * cardinalOffset;

    ctx.font = point.major
      ? '700 13px "Space Grotesk Variable", system-ui, sans-serif'
      : '500 10px "JetBrains Mono Variable", ui-monospace, monospace';
    ctx.fillStyle =
      point.label === 'N'
        ? esAhorroTinta
          ? paleta.cardinalTexto
          : paleta.dsoVisibleTrazo
        : point.major
          ? paleta.cardinalTexto
          : paleta.rejillaPrincipal;
    ctx.fillText(point.label, tx, ty);
  }
}

export function StarChartCanvas({
  projectedStars,
  constellations,
  layers,
  selectedStar,
  hoveredStar,
  date,
  timezone,
  locationName,
  visibleCount,
  tema,
  padding = DEFAULT_CANVAS_PADDING,
  observer,
  modoEspejo = false,
  perfilHorizonte = null,
  mostrarHorizonte = false,
  marcadoresCatalogo,
  modoPaletaForzado,
  refExportacion,
  onSizeChange,
  onSelectStar,
  onHoverStar,
}: StarChartCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastHoveredIdRef = useRef<string | null>(null);
  const [measuredSize, setMeasuredSize] = useState<number>(0);

  // Observa el contenedor para mantener el círculo nítido y proporcional al redimensionar
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const updateSize = (width: number) => {
      const nextSize = Math.max(240, Math.floor(width));
      setMeasuredSize((prev) => (prev === nextSize ? prev : nextSize));
      onSizeChange?.(nextSize);
    };

    if (typeof ResizeObserver !== 'undefined') {
      const observerResize = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.contentRect.width > 0) {
          updateSize(entry.contentRect.width);
        }
      });
      observerResize.observe(element);
      return () => observerResize.disconnect();
    }

    const handleResize = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0) {
        updateSize(rect.width);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [onSizeChange]);

  const modoPaletaActivo: ModoPaletaCartaEstelar = modoPaletaForzado ?? tema;
  const paleta = useMemo(
    () => construirPaletaCartaEstelar(modoPaletaActivo),
    [modoPaletaActivo]
  );

  const tamanoLogicoActivo = measuredSize > 0 ? measuredSize : TAMANO_LOGICO_RESPALDO;

  const dimensionesBuffer = useMemo(() => {
    if (measuredSize <= 0) return null;
    const entradasPerfil = obtenerEntradasPerfilGraficoDesdeEntorno(3);
    return calcularDprLienzoAdaptativo(measuredSize, measuredSize, entradasPerfil);
  }, [measuredSize]);

  // Polígono anular del horizonte local usando la misma proyección estereográfica (normal/espejo)
  const poligonoHorizonte = useMemo<PoligonoHorizonteCarta | null>(() => {
    if (!mostrarHorizonte || !perfilHorizonte) {
      return null;
    }
    const safePadding = clamp(padding, 16, tamanoLogicoActivo * 0.25);
    const center = tamanoLogicoActivo / 2;
    const diskRadius = Math.max(10, center - safePadding);

    return calcularPoligonoHorizonteCarta({
      perfilHorizonte,
      proyectar: ({ azimutGrados, altitudGrados }) =>
        proyectarHorizontalCarta(
          altitudGrados,
          azimutGrados,
          center,
          diskRadius,
          modoEspejo
        ),
    });
  }, [mostrarHorizonte, perfilHorizonte, padding, tamanoLogicoActivo, modoEspejo]);

  const timestampObservador = observer?.date instanceof Date ? observer.date.getTime() : Number.NaN;
  const latitudObservador = observer?.latitude ?? Number.NaN;
  const longitudObservador = observer?.longitude ?? Number.NaN;

  // Proyección de marcadores DSO (Messier + NGC/IC) filtrados sobre el horizonte
  const marcadoresDsoProyectados = useMemo<MarcadorDsoProyectado[]>(() => {
    if (
      !marcadoresCatalogo ||
      marcadoresCatalogo.length === 0 ||
      !Number.isFinite(timestampObservador) ||
      !Number.isFinite(latitudObservador) ||
      !Number.isFinite(longitudObservador)
    ) {
      return [];
    }

    const safePadding = clamp(padding, 16, tamanoLogicoActivo * 0.25);
    const center = tamanoLogicoActivo / 2;
    const diskRadius = Math.max(10, center - safePadding);

    const horizontales = proyectarLoteEcuatorialAHorizontal(marcadoresCatalogo, {
      latitude: latitudObservador,
      longitude: longitudObservador,
      date: new Date(timestampObservador),
    });

    const lista: MarcadorDsoProyectado[] = [];
    for (let i = 0; i < marcadoresCatalogo.length; i += 1) {
      const marcador = marcadoresCatalogo[i];
      const hor = horizontales[i];
      if (!hor || hor.altitudeDeg < 0) continue;

      const punto = proyectarHorizontalCarta(
        hor.altitudeDeg,
        hor.azimuthDeg,
        center,
        diskRadius,
        modoEspejo
      );
      if (!Number.isFinite(punto.x) || !Number.isFinite(punto.y)) continue;

      const esComodo =
        marcador.estadoObservabilidad === 'facil' ||
        marcador.estadoObservabilidad === 'moderada';

      lista.push({
        marcador,
        x: punto.x,
        y: punto.y,
        altitudGrados: hor.altitudeDeg,
        esComodo,
      });
    }

    return lista;
  }, [
    marcadoresCatalogo,
    timestampObservador,
    latitudObservador,
    longitudObservador,
    padding,
    tamanoLogicoActivo,
    modoEspejo,
  ]);

  // Exportación offscreen A4 ahorro de tinta sin modificar el <canvas> visible
  const exportarDataUrlImpresionA4 = useCallback((): string | null => {
    if (typeof document === 'undefined') return null;

    const lienzoOffscreen = document.createElement('canvas');
    const ctxOffscreen = lienzoOffscreen.getContext('2d');
    if (!ctxOffscreen) return null;

    const tamanoSalidaCss = clamp(
      tamanoLogicoActivo,
      TAMANO_IMPRESION_MIN_PX,
      TAMANO_IMPRESION_MAX_PX
    );
    const entradasPerfil = obtenerEntradasPerfilGraficoDesdeEntorno(2);
    const dimsOffscreen = calcularDprLienzoAdaptativo(
      tamanoSalidaCss,
      tamanoSalidaCss,
      entradasPerfil
    );

    lienzoOffscreen.width = dimsOffscreen.anchoBufferPx;
    lienzoOffscreen.height = dimsOffscreen.altoBufferPx;

    const escalaX = dimsOffscreen.anchoBufferPx / tamanoLogicoActivo;
    const escalaY = dimsOffscreen.altoBufferPx / tamanoLogicoActivo;
    ctxOffscreen.setTransform(escalaX, 0, 0, escalaY, 0, 0);

    const paletaImpresion = construirPaletaCartaEstelar('impresion_a4');
    dibujarCartaEnContexto({
      ctx: ctxOffscreen,
      tamanoLogico: tamanoLogicoActivo,
      padding,
      paleta: paletaImpresion,
      layers,
      constellations,
      projectedStars,
      selectedStar: null,
      hoveredStar: null,
      poligonoHorizonte,
      marcadoresDso: marcadoresDsoProyectados,
      modoEspejo,
    });

    try {
      return lienzoOffscreen.toDataURL('image/png');
    } catch {
      return null;
    }
  }, [
    tamanoLogicoActivo,
    padding,
    layers,
    constellations,
    projectedStars,
    poligonoHorizonte,
    marcadoresDsoProyectados,
    modoEspejo,
  ]);

  useImperativeHandle(
    refExportacion,
    () => ({
      exportarDataUrlImpresionA4,
    }),
    [exportarDataUrlImpresionA4]
  );

  // Renderizado HiDPI adaptativo en el <canvas> visible
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || measuredSize <= 0 || !dimensionesBuffer) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = dimensionesBuffer.dprEfectivo;
    const targetWidth = dimensionesBuffer.anchoBufferPx;
    const targetHeight = dimensionesBuffer.altoBufferPx;

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    dibujarCartaEnContexto({
      ctx,
      tamanoLogico: measuredSize,
      padding,
      paleta,
      layers,
      constellations,
      projectedStars,
      selectedStar,
      hoveredStar,
      poligonoHorizonte,
      marcadoresDso: marcadoresDsoProyectados,
      modoEspejo,
    });
  }, [
    measuredSize,
    dimensionesBuffer,
    padding,
    paleta,
    layers,
    constellations,
    projectedStars,
    selectedStar,
    hoveredStar,
    poligonoHorizonte,
    marcadoresDsoProyectados,
    modoEspejo,
  ]);

  const getCanvasPoint = (
    clientX: number,
    clientY: number
  ): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const rawX = clientX - rect.left;
    const x = modoEspejo ? rect.width - rawX : rawX;
    return {
      x,
      y: clientY - rect.top,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'touch') return;
    const point = getCanvasPoint(event.clientX, event.clientY);
    if (!point) return;

    const nearest = findNearestStar(
      point.x,
      point.y,
      projectedStars,
      STAR_HIT_RADIUS_PX
    );
    const nextId = nearest ? nearest.star.id : null;
    if (nextId !== lastHoveredIdRef.current) {
      lastHoveredIdRef.current = nextId;
      onHoverStar(nearest);
    }
  };

  const handlePointerLeave = () => {
    if (lastHoveredIdRef.current !== null) {
      lastHoveredIdRef.current = null;
      onHoverStar(null);
    }
  };

  const handleClick = (event: MouseEvent<HTMLCanvasElement>) => {
    const point = getCanvasPoint(event.clientX, event.clientY);
    if (!point) return;
    const nearest = findNearestStar(
      point.x,
      point.y,
      projectedStars,
      STAR_HIT_RADIUS_PX
    );
    onSelectStar(nearest);
  };

  const orientacionAria = modoEspejo
    ? 'Orientación en espejo con Norte arriba, Oeste a la izquierda y Este a la derecha.'
    : 'Orientación celeste con Norte arriba, Este a la izquierda y Oeste a la derecha.';

  const ariaLabel = `Carta astronómica para ${locationName} a las ${formatTimeForAria(
    date,
    timezone
  )}. ${visibleCount} estrellas visibles sobre el horizonte con magnitud hasta ${layers.maxMagnitude.toFixed(
    1
  )}. ${orientacionAria}`;

  const claseContenedorTema =
    tema === 'rojo' ? 'bg-[#000000] text-[#ef4444]' : '';

  return (
    <div
      ref={containerRef}
      data-carta-estelar-contenedor="true"
      className={`relative w-full aspect-square max-w-[640px] mx-auto select-none overscroll-none ${claseContenedorTema}`}
    >
      {measuredSize === 0 ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Preparando carta astronómica"
          className="absolute inset-4 rounded-full border border-current/20 bg-current/5 flex items-center justify-center motion-safe:animate-pulse"
        >
          <span className="text-xs font-mono opacity-70">
            Calculando bóveda celeste...
          </span>
        </div>
      ) : (
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleClick}
          style={{ width: measuredSize, height: measuredSize }}
          className={`lienzo-tactil-interactivo overscroll-none block touch-none ${
            hoveredStar ? 'cursor-pointer' : 'cursor-crosshair'
          }`}
        />
      )}
    </div>
  );
}

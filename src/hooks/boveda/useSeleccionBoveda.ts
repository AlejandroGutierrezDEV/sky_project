import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type {
  CategoriaAstro,
  ConstelacionInteractivaMapa,
  ParametrosProyeccionBoveda,
} from '../../types/astronomy';
import {
  RETARDO_ESTABILIZACION_HOVER_MS,
  distanciaPuntoASegmento,
  resolverAstroHoverConHisteresis,
  type ConstelacionInteractiva,
  type ObjetoHover,
} from '../../utils/skyCanvasRenderer';
import {
  calcularRadiosCapturaCanvas,
  convertirPunteroACoordenadasLogicas,
  invertirTransformacionZoomBoveda,
  type EstadoZoomBoveda,
} from '../../utils/skyProjection';

const BREAKPOINT_MOVIL_PX = 768;

/** Detecta si la interacción actual corresponde a pantalla táctil o viewport móvil. */
export function esEntornoMovilOTactil(pointerType?: string): boolean {
  if (pointerType === 'touch' || pointerType === 'pen') return true;
  if (typeof window === 'undefined') return false;
  if (window.innerWidth > 0 && window.innerWidth < BREAKPOINT_MOVIL_PX) return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(pointer: coarse)').matches;
  }
  return false;
}

export interface ContextoSeleccionCanvas {
  zoom: EstadoZoomBoveda;
  parametrosProyeccion: ParametrosProyeccionBoveda;
}

export interface OpcionesSeleccionBoveda {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  obtenerContextoProyeccion: () => ContextoSeleccionCanvas;
  puntosInteractivosRef: RefObject<ObjetoHover[]>;
  constelacionesInteractivasRef: RefObject<ConstelacionInteractiva[]>;
  constelacionesMapaInteractivasRef: RefObject<ConstelacionInteractivaMapa[]>;
  onSolicitarRecomposicionHover: () => void;
}

export interface ResultadoSeleccionBoveda {
  hoverInfo: ObjetoHover | null;
  hoverCanvasRef: RefObject<ObjetoHover | null>;
  buscarAstroEnCoordenadasLogicas: (
    xLogico: number,
    yLogico: number,
    esTactil: boolean
  ) => ObjetoHover | null;
  buscarAstroEnCliente: (
    clientX: number,
    clientY: number,
    esTactil: boolean
  ) => ObjetoHover | null;
  inspeccionarPuntero: (clientX: number, clientY: number) => void;
  limpiarHover: () => void;
}

const PRIORIDAD_CATEGORIA_HIT: Record<CategoriaAstro, number> = {
  cuerpo: 4,
  messier: 3,
  estrella: 2,
  constelacion: 1,
};

function buscarAstroEnCoordenadasBase(
  posX: number,
  posY: number,
  escalaMedia: number,
  nivelZoom: number,
  esTactil: boolean,
  puntosInteractivos: ReadonlyArray<ObjetoHover>,
  constelacionesInteractivas: ReadonlyArray<ConstelacionInteractiva>,
  constelacionesMapaInteractivas: ReadonlyArray<ConstelacionInteractivaMapa>
): ObjetoHover | null {
  const esMovilOTactil = esTactil || esEntornoMovilOTactil();
  const { radioAstroPx, radioConstelacionPx } = calcularRadiosCapturaCanvas(
    esMovilOTactil,
    nivelZoom
  );

  // Prioridad 1: toque directo sobre un astro puntual (<= 14 px escritorio, <= 22 px móvil/táctil con zoom < 1.5)
  const umbralAstroBase = radioAstroPx / nivelZoom;
  const candidatos: { obj: ObjetoHover; dist: number }[] = [];
  let distMin = umbralAstroBase;

  for (const obj of puntosInteractivos) {
    if (obj.categoria === 'constelacion') continue;
    const dist = Math.hypot(obj.x - posX, obj.y - posY);
    if (dist <= umbralAstroBase) {
      candidatos.push({ obj, dist });
      if (dist < distMin) distMin = dist;
    }
  }

  if (candidatos.length > 0) {
    const margenCercano = (5 * escalaMedia) / nivelZoom;
    const margenDesempate = (1.5 * escalaMedia) / nivelZoom;
    const cercanos = candidatos.filter((c) => c.dist <= distMin + margenCercano);
    cercanos.sort((a, b) => {
      const diffPrio =
        PRIORIDAD_CATEGORIA_HIT[b.obj.categoria] - PRIORIDAD_CATEGORIA_HIT[a.obj.categoria];
      if (diffPrio !== 0) return diffPrio;
      const diffDist = a.dist - b.dist;
      if (Math.abs(diffDist) > margenDesempate) return diffDist;
      return (a.obj.magnitud ?? 99) - (b.obj.magnitud ?? 99);
    });

    return cercanos[0].obj;
  }

  // Prioridad 2: toque sobre etiqueta/centroide proyectado de constelación (<= 26 px escritorio, <= 32 px móvil/táctil con zoom < 1.5)
  const umbralEtiquetaConstBase = radioConstelacionPx / nivelZoom;
  let mejorEtiquetaConst: ConstelacionInteractivaMapa | null = null;
  let distEtiquetaMin = umbralEtiquetaConstBase;

  for (const c of constelacionesMapaInteractivas) {
    const distEtiqueta = Math.hypot(c.xEtiqueta - posX, c.yEtiqueta - posY);
    if (distEtiqueta <= distEtiquetaMin) {
      distEtiquetaMin = distEtiqueta;
      mejorEtiquetaConst = c;
    }
  }

  if (mejorEtiquetaConst) {
    const constInfo = constelacionesInteractivas.find(
      (item) => item.codigo === mejorEtiquetaConst.codigoIAU
    );
    return {
      id: mejorEtiquetaConst.codigoIAU,
      categoria: 'constelacion',
      nombreCorto: mejorEtiquetaConst.nombre,
      nombre: mejorEtiquetaConst.nombre,
      subtitulo: constInfo
        ? `Constelación · ${constInfo.nombreLatin}`
        : `Constelación · ${mejorEtiquetaConst.codigoIAU}`,
      altitud: mejorEtiquetaConst.altitudCentroDeg,
      acimut: mejorEtiquetaConst.azimutCentroDeg,
      magnitud: null,
      x: mejorEtiquetaConst.xEtiqueta,
      y: mejorEtiquetaConst.yEtiqueta,
    };
  }

  // Prioridad 3: respaldo sobre trazos de constelaciones visibles
  const umbralConst = ((esTactil ? 20 : 12) * escalaMedia) / nivelZoom;
  let mejorConst: ConstelacionInteractiva | null = null;
  let distConstMin = umbralConst;

  for (const c of constelacionesInteractivas) {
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
}

/**
 * Encapsula el hit-testing adaptativo sobre el lienzo (radios táctiles ampliados con `zoom < 1.5`)
 * y el estado de hover estabilizado con histéresis (`12 px` captura / `24 px` retención / `70 ms`).
 */
export function useSeleccionBoveda({
  canvasRef,
  obtenerContextoProyeccion,
  puntosInteractivosRef,
  constelacionesInteractivasRef,
  constelacionesMapaInteractivasRef,
  onSolicitarRecomposicionHover,
}: OpcionesSeleccionBoveda): ResultadoSeleccionBoveda {
  const [hoverInfo, setHoverInfo] = useState<ObjetoHover | null>(null);
  const hoverCanvasRef = useRef<ObjetoHover | null>(null);
  const timerHoverRef = useRef<number>(0);
  const rafHoverRef = useRef<number>(0);

  const obtenerContextoRef = useRef(obtenerContextoProyeccion);
  const onRecomposicionRef = useRef(onSolicitarRecomposicionHover);

  useEffect(() => {
    obtenerContextoRef.current = obtenerContextoProyeccion;
  }, [obtenerContextoProyeccion]);

  useEffect(() => {
    onRecomposicionRef.current = onSolicitarRecomposicionHover;
  }, [onSolicitarRecomposicionHover]);

  const programarComposicionHover = useCallback(() => {
    if (rafHoverRef.current !== 0 || typeof window === 'undefined') return;
    rafHoverRef.current = window.requestAnimationFrame(() => {
      rafHoverRef.current = 0;
      onRecomposicionRef.current();
    });
  }, []);

  const limpiarHover = useCallback(() => {
    if (timerHoverRef.current !== 0 && typeof window !== 'undefined') {
      window.clearTimeout(timerHoverRef.current);
      timerHoverRef.current = 0;
    }
    if (hoverCanvasRef.current !== null) {
      hoverCanvasRef.current = null;
      programarComposicionHover();
    }
    setHoverInfo((prev) => (prev === null ? prev : null));
  }, [programarComposicionHover]);

  const buscarAstroEnCoordenadasLogicas = useCallback(
    (xLogico: number, yLogico: number, esTactil: boolean): ObjetoHover | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      const { zoom, parametrosProyeccion } = obtenerContextoRef.current();
      const anchoLogico = parametrosProyeccion.anchoLogico ?? parametrosProyeccion.tamanoLogico;
      const altoLogico = parametrosProyeccion.altoLogico ?? parametrosProyeccion.tamanoLogico;
      const escalaMedia = (anchoLogico / rect.width + altoLogico / rect.height) / 2;
      const base = invertirTransformacionZoomBoveda(xLogico, yLogico, parametrosProyeccion);

      return buscarAstroEnCoordenadasBase(
        base.x,
        base.y,
        escalaMedia,
        zoom.nivelZoom,
        esTactil,
        puntosInteractivosRef.current,
        constelacionesInteractivasRef.current,
        constelacionesMapaInteractivasRef.current
      );
    },
    [
      canvasRef,
      puntosInteractivosRef,
      constelacionesInteractivasRef,
      constelacionesMapaInteractivasRef,
    ]
  );

  const buscarAstroEnCliente = useCallback(
    (clientX: number, clientY: number, esTactil: boolean): ObjetoHover | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;

      const { zoom, parametrosProyeccion } = obtenerContextoRef.current();
      const coordenadas = convertirPunteroACoordenadasLogicas(
        clientX,
        clientY,
        rect,
        parametrosProyeccion
      );
      if (!coordenadas) return null;

      const escalaMedia = (coordenadas.escalaCssX + coordenadas.escalaCssY) / 2;
      return buscarAstroEnCoordenadasBase(
        coordenadas.xBase,
        coordenadas.yBase,
        escalaMedia,
        zoom.nivelZoom,
        esTactil,
        puntosInteractivosRef.current,
        constelacionesInteractivasRef.current,
        constelacionesMapaInteractivasRef.current
      );
    },
    [
      canvasRef,
      puntosInteractivosRef,
      constelacionesInteractivasRef,
      constelacionesMapaInteractivasRef,
    ]
  );

  const inspeccionarPuntero = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const { zoom, parametrosProyeccion } = obtenerContextoRef.current();
      const coordenadas = convertirPunteroACoordenadasLogicas(
        clientX,
        clientY,
        rect,
        parametrosProyeccion
      );
      if (!coordenadas) return;

      const anterior = hoverCanvasRef.current;
      const siguiente = resolverAstroHoverConHisteresis(
        coordenadas.xBase,
        coordenadas.yBase,
        zoom.nivelZoom,
        anterior,
        puntosInteractivosRef.current,
        constelacionesInteractivasRef.current
      );

      hoverCanvasRef.current = siguiente;
      const cambioObjetivo =
        anterior?.id !== siguiente?.id || anterior?.categoria !== siguiente?.categoria;

      if (!cambioObjetivo) return;

      programarComposicionHover();

      if (timerHoverRef.current !== 0 && typeof window !== 'undefined') {
        window.clearTimeout(timerHoverRef.current);
      }
      if (typeof window !== 'undefined') {
        timerHoverRef.current = window.setTimeout(() => {
          timerHoverRef.current = 0;
          const objetivoEstable = hoverCanvasRef.current;
          setHoverInfo((prev) => {
            if (
              prev?.id === objetivoEstable?.id &&
              prev?.categoria === objetivoEstable?.categoria
            ) {
              return prev;
            }
            return objetivoEstable;
          });
        }, RETARDO_ESTABILIZACION_HOVER_MS);
      }
    },
    [
      canvasRef,
      puntosInteractivosRef,
      constelacionesInteractivasRef,
      programarComposicionHover,
    ]
  );

  useEffect(() => {
    return () => {
      if (timerHoverRef.current !== 0 && typeof window !== 'undefined') {
        window.clearTimeout(timerHoverRef.current);
        timerHoverRef.current = 0;
      }
      if (rafHoverRef.current !== 0 && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafHoverRef.current);
        rafHoverRef.current = 0;
      }
    };
  }, []);

  return {
    hoverInfo,
    hoverCanvasRef,
    buscarAstroEnCoordenadasLogicas,
    buscarAstroEnCliente,
    inspeccionarPuntero,
    limpiarHover,
  };
}

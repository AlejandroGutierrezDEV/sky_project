import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { detectarMovimientoReducido } from '../../utils/movimientoCinetico';
import {
  ZOOM_MAXIMO_BOVEDA,
  ZOOM_MINIMO_BOVEDA,
  calcularEasedOutCubico,
  calcularZoomFocalBoveda,
  evaluarAnimacionCamaraBoveda,
  normalizarDeltaAngularDeg,
  normalizeDegrees,
  proyectarCoordenadasHorizontalesBase,
  type EstadoAnimacionCamaraBoveda,
  type EstadoZoomBoveda,
  type ParametrosProyeccionBoveda,
  type RectanguloLienzo,
} from '../../utils/skyProjection';

export interface CamaraBoveda {
  rotAz: number;
  tilt: number;
}

export interface OpcionesVueloObjetivoBoveda {
  acimutDeg: number;
  altitudDeg: number;
  /** Nivel de zoom objetivo mínimo (por defecto `2.2×`; nunca reduce si el usuario ya hizo más zoom). */
  zoomObjetivo?: number;
  /** Desplazamiento vertical relativo respecto al centro (p. ej. `-0.11` para despejar la tarjeta inferior). */
  desplazamientoVerticalRelativo?: number;
  /** Duración del vuelo orbital en ms (por defecto `540 ms`). */
  duracionMs?: number;
  /** Permite proyectar correctamente objetivos bajo el horizonte cuando esa capa está activa. */
  incluirBajoHorizonte?: boolean;
  /** Callback opcional al completarse o aplicarse inmediatamente el vuelo. */
  alCompletar?: () => void;
}

export const PASO_ZOOM_BOVEDA = 0.25;
export const UMBRAL_ARRASTRE_PX = 6;
export const DURACION_TRANSICION_CAMARA_MS = 420;
export const DURACION_VUELO_OBJETIVO_MS = 540;
export const ZOOM_VUELO_OBJETIVO_DEFECTO = 2.2;
export const DESPLAZAMIENTO_VERTICAL_OBJETIVO_DEFECTO = -0.11;
export const RADIO_MINIMO_GIRO_CIRCULAR_PX = 24;
export const UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS = 400;

export const ESTADO_ZOOM_INICIAL: EstadoZoomBoveda = {
  nivelZoom: ZOOM_MINIMO_BOVEDA,
  desplazamientoX: 0,
  desplazamientoY: 0,
};

export const CAMARA_BOVEDA_INICIAL: CamaraBoveda = {
  rotAz: 0,
  tilt: 32,
};

const ANCHO_LOGICO_DEFECTO = 640;
const ALTO_LOGICO_DEFECTO = 480;

export interface OpcionesGestosBoveda {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  modoProyeccion: '2d' | '3d';
  orientacionARActiva: boolean;
  estaExpandido: boolean;
  onTapEnLienzo: (xLogico: number, yLogico: number, esTactil: boolean) => void;
  onInteraccionUsuario?: () => void;
  anchoLogico?: number;
  altoLogico?: number;
  desactivarOrientacionAR?: () => void;
  obtenerFocoZoomDefecto?: () => { xBase: number; yBase: number } | null;
  onHoverPuntero?: (clientX: number, clientY: number) => void;
}

export interface ResultadoGestosBoveda {
  estadoZoom: EstadoZoomBoveda;
  azimutCamaraDeg: number;
  altitudCamaraDeg: number;
  estaArrastrando: boolean;
  reiniciarVista: () => void;
  restablecerZoom: () => void;
  aplicarZoomDesdeBoton: (factorDelta: number) => void;
  orientarACardinal: (azimutDestinoDeg: number) => void;
  volarCamaraHacia: (azimutDestinoDeg: number, altitudDestinoDeg: number) => void;
  volarHaciaObjetivoBoveda: (opciones: OpcionesVueloObjetivoBoveda) => void;
  establecerOrientacionDesdeAR: (azimutDeg: number, altitudCamaraDeg: number) => void;
  ajustarCamaraPorTeclado: (deltaAzDeg: number, deltaTiltDeg: number) => void;
  cancelarAnimacionesCamara: () => void;
  esClicBloqueadoTrasGesto: () => boolean;
  manejadoresPuntero: {
    onPointerDown: (evento: ReactPointerEvent<HTMLCanvasElement>) => void;
    onPointerMove: (evento: ReactPointerEvent<HTMLCanvasElement>) => void;
    onPointerUp: (evento: ReactPointerEvent<HTMLCanvasElement>) => void;
    onPointerCancel: (evento: ReactPointerEvent<HTMLCanvasElement>) => void;
    onWheel: (evento: ReactWheelEvent<HTMLCanvasElement>) => void;
  };
}

/** Acota el nivel de zoom a `[1.0, 5.0]` y el desplazamiento a `±(lado * (zoom - 1)) / 2`. */
export function acotarEstadoZoomBoveda(
  estado: EstadoZoomBoveda,
  anchoLogico: number,
  altoLogico: number
): EstadoZoomBoveda {
  const nivelBruto = Number.isFinite(estado.nivelZoom) ? estado.nivelZoom : ZOOM_MINIMO_BOVEDA;
  const nivelAcotado = Math.max(
    ZOOM_MINIMO_BOVEDA,
    Math.min(ZOOM_MAXIMO_BOVEDA, Math.round(nivelBruto * 100) / 100)
  );
  if (nivelAcotado <= ZOOM_MINIMO_BOVEDA + 0.001) {
    return ESTADO_ZOOM_INICIAL;
  }
  const anchoSeguro = Number.isFinite(anchoLogico) && anchoLogico > 0 ? anchoLogico : 0;
  const altoSeguro = Number.isFinite(altoLogico) && altoLogico > 0 ? altoLogico : 0;
  const limitePanX = (anchoSeguro * (nivelAcotado - 1)) / 2;
  const limitePanY = (altoSeguro * (nivelAcotado - 1)) / 2;
  const dxSeguro = Number.isFinite(estado.desplazamientoX) ? estado.desplazamientoX : 0;
  const dySeguro = Number.isFinite(estado.desplazamientoY) ? estado.desplazamientoY : 0;

  return {
    nivelZoom: nivelAcotado,
    desplazamientoX: Math.max(-limitePanX, Math.min(limitePanX, dxSeguro)),
    desplazamientoY: Math.max(-limitePanY, Math.min(limitePanY, dySeguro)),
  };
}

/** Calcula la diferencia angular más corta en grados dentro de `[-180, 180]`. */
export function diferenciaAngularCorta(origen: number, destino: number): number {
  return normalizarDeltaAngularDeg(origen, destino);
}

/** Convierte una altitud celeste al ángulo de inclinación de cámara 3D acotado en `[12°, 85°]`. */
export function calcularTiltParaAltitud(altitud: number): number {
  return Math.max(12, Math.min(85, 16 + altitud * 0.72));
}

/** Determina si un gesto de puntero corresponde a un toque limpio sin arrastre ni multipuntero. */
export function esTapSinArrastre(
  inicioX: number,
  inicioY: number,
  finX: number,
  finY: number,
  movido: boolean,
  multipuntero: boolean,
  umbralPx = UMBRAL_ARRASTRE_PX
): boolean {
  if (movido || multipuntero) return false;
  return Math.hypot(finX - inicioX, finY - inicioY) < umbralPx;
}

/** Calcula el delta de rotación azimutal (grados) al arrastrar circularmente en vista 2D. */
export function calcularDeltaRotacion2D(
  xAnterior: number,
  yAnterior: number,
  xActual: number,
  yActual: number,
  rect: RectanguloLienzo | null
): number {
  const dx = xActual - xAnterior;
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return dx * 0.45;
  }

  const cxCss = rect.left + rect.width / 2;
  const cyCss = rect.top + rect.height / 2;
  const radioAnterior = Math.hypot(xAnterior - cxCss, yAnterior - cyCss);
  const radioActual = Math.hypot(xActual - cxCss, yActual - cyCss);

  if (
    radioAnterior < RADIO_MINIMO_GIRO_CIRCULAR_PX ||
    radioActual < RADIO_MINIMO_GIRO_CIRCULAR_PX
  ) {
    return dx * 0.45;
  }

  const anguloAnterior = Math.atan2(yAnterior - cyCss, xAnterior - cxCss);
  const anguloActual = Math.atan2(yActual - cyCss, xActual - cxCss);
  const deltaRad = Math.atan2(
    Math.sin(anguloActual - anguloAnterior),
    Math.cos(anguloActual - anguloAnterior)
  );
  return (deltaRad * 180) / Math.PI;
}

function liberarCapturaPunteroSegura(
  elemento: HTMLCanvasElement | null,
  pointerId: number
): void {
  if (!elemento) return;
  try {
    if (
      typeof elemento.hasPointerCapture === 'function' &&
      elemento.hasPointerCapture(pointerId)
    ) {
      elemento.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignorar si el puntero ya no está activo en el navegador
  }
}

/**
 * Gestiona la cámara 2D/3D (rotación azimutal libre, inclinación y vuelos suaves),
 * el zoom focal `1.0×–5.0×`, el pan acotado, el pinch-to-zoom multitáctil y la detección
 * de toque limpio vs. arrastre sobre el lienzo de la Bóveda Celeste.
 */
export function useGestosBoveda({
  canvasRef,
  modoProyeccion,
  orientacionARActiva,
  estaExpandido,
  onTapEnLienzo,
  onInteraccionUsuario,
  anchoLogico = ANCHO_LOGICO_DEFECTO,
  altoLogico = ALTO_LOGICO_DEFECTO,
  desactivarOrientacionAR,
  obtenerFocoZoomDefecto,
  onHoverPuntero,
}: OpcionesGestosBoveda): ResultadoGestosBoveda {
  const [camara, setCamara] = useState<CamaraBoveda>(CAMARA_BOVEDA_INICIAL);
  const [estadoZoomBruto, setEstadoZoomBruto] = useState<EstadoZoomBoveda>(ESTADO_ZOOM_INICIAL);
  const [estaArrastrando, setEstaArrastrando] = useState(false);

  const estadoZoom = useMemo(
    () => acotarEstadoZoomBoveda(estadoZoomBruto, anchoLogico, altoLogico),
    [estadoZoomBruto, anchoLogico, altoLogico]
  );

  const camaraRef = useRef<CamaraBoveda>(CAMARA_BOVEDA_INICIAL);
  const estadoZoomRef = useRef<EstadoZoomBoveda>(estadoZoom);
  const dimensionesLogicasRef = useRef<{ ancho: number; alto: number }>({
    ancho: anchoLogico,
    alto: altoLogico,
  });
  const modoProyeccionRef = useRef<'2d' | '3d'>(modoProyeccion);
  const orientacionARActivaRef = useRef<boolean>(orientacionARActiva);
  const estaExpandidoRef = useRef<boolean>(estaExpandido);
  const onTapEnLienzoRef = useRef(onTapEnLienzo);
  const onInteraccionUsuarioRef = useRef(onInteraccionUsuario);
  const desactivarOrientacionARRef = useRef(desactivarOrientacionAR);
  const obtenerFocoZoomDefectoRef = useRef(obtenerFocoZoomDefecto);
  const onHoverPunteroRef = useRef(onHoverPuntero);

  const animacionCamaraRef = useRef<number>(0);
  const rafArrastreRef = useRef<number>(0);
  const deltaArrastrePendienteRef = useRef<{ dx: number; dy: number; dRot2d: number }>({
    dx: 0,
    dy: 0,
    dRot2d: 0,
  });
  const punterosActivosRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const elementoCapturadoRef = useRef<HTMLCanvasElement | null>(null);
  const multipunteroActivoRef = useRef<boolean>(false);
  const pellizcoRef = useRef<{
    activo: boolean;
    distanciaInicial: number;
    zoomInicial: number;
    desplInicialX: number;
    desplInicialY: number;
  } | null>(null);
  const arrastreRef = useRef<{
    activo: boolean;
    modo: 'orbita3d' | 'rotar2d' | 'pan2d';
    pointerId: number;
    inicioX: number;
    inicioY: number;
    ultimoX: number;
    ultimoY: number;
    movido: boolean;
    multipuntero: boolean;
  } | null>(null);
  const ultimoArrastreTimestampRef = useRef<number>(-10_000);
  const ultimoTapPointerUpRef = useRef<number>(-10_000);
  const estaArrastrandoRef = useRef<boolean>(false);

  useEffect(() => {
    camaraRef.current = camara;
  }, [camara]);

  useEffect(() => {
    estadoZoomRef.current = estadoZoom;
  }, [estadoZoom]);

  useEffect(() => {
    dimensionesLogicasRef.current = { ancho: anchoLogico, alto: altoLogico };
  }, [anchoLogico, altoLogico]);

  useEffect(() => {
    modoProyeccionRef.current = modoProyeccion;
  }, [modoProyeccion]);

  useEffect(() => {
    orientacionARActivaRef.current = orientacionARActiva;
  }, [orientacionARActiva]);

  useEffect(() => {
    estaExpandidoRef.current = estaExpandido;
  }, [estaExpandido]);

  useEffect(() => {
    onTapEnLienzoRef.current = onTapEnLienzo;
  }, [onTapEnLienzo]);

  useEffect(() => {
    onInteraccionUsuarioRef.current = onInteraccionUsuario;
  }, [onInteraccionUsuario]);

  useEffect(() => {
    desactivarOrientacionARRef.current = desactivarOrientacionAR;
  }, [desactivarOrientacionAR]);

  useEffect(() => {
    obtenerFocoZoomDefectoRef.current = obtenerFocoZoomDefecto;
  }, [obtenerFocoZoomDefecto]);

  useEffect(() => {
    onHoverPunteroRef.current = onHoverPuntero;
  }, [onHoverPuntero]);

  const actualizarEstaArrastrando = useCallback((activo: boolean) => {
    if (estaArrastrandoRef.current !== activo) {
      estaArrastrandoRef.current = activo;
      setEstaArrastrando(activo);
    }
  }, []);

  const cancelarAnimacionCamara = useCallback(() => {
    if (animacionCamaraRef.current !== 0 && typeof window !== 'undefined') {
      window.cancelAnimationFrame(animacionCamaraRef.current);
      animacionCamaraRef.current = 0;
    }
  }, []);

  const cancelarRafArrastre = useCallback(() => {
    if (rafArrastreRef.current !== 0 && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafArrastreRef.current);
      rafArrastreRef.current = 0;
    }
    deltaArrastrePendienteRef.current.dx = 0;
    deltaArrastrePendienteRef.current.dy = 0;
    deltaArrastrePendienteRef.current.dRot2d = 0;
  }, []);

  const cancelarAnimacionesCamara = useCallback(() => {
    cancelarAnimacionCamara();
    cancelarRafArrastre();
  }, [cancelarAnimacionCamara, cancelarRafArrastre]);

  const animarCamaraHacia = useCallback(
    (destino: CamaraBoveda) => {
      cancelarAnimacionCamara();

      const origen = camaraRef.current;
      const deltaAz = diferenciaAngularCorta(origen.rotAz, destino.rotAz);
      const deltaTilt = destino.tilt - origen.tilt;

      if (Math.abs(deltaAz) < 0.1 && Math.abs(deltaTilt) < 0.1) {
        camaraRef.current = destino;
        setCamara(destino);
        return;
      }

      if (detectarMovimientoReducido() || typeof window === 'undefined') {
        camaraRef.current = destino;
        setCamara(destino);
        return;
      }

      let inicio = 0;
      const paso = (tiempo: number) => {
        if (inicio === 0) inicio = tiempo;
        const progreso = Math.min(1, (tiempo - inicio) / DURACION_TRANSICION_CAMARA_MS);
        const suavizado = calcularEasedOutCubico(progreso);
        const siguiente: CamaraBoveda = {
          rotAz: normalizeDegrees(origen.rotAz + deltaAz * suavizado),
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
    },
    [cancelarAnimacionCamara]
  );

  const restablecerZoom = useCallback(() => {
    cancelarAnimacionCamara();
    setEstadoZoomBruto(ESTADO_ZOOM_INICIAL);
  }, [cancelarAnimacionCamara]);

  const aplicarZoomDesdeBoton = useCallback(
    (factorDelta: number) => {
      if (!Number.isFinite(factorDelta) || factorDelta === 0) return;
      cancelarAnimacionCamara();
      const { ancho, alto } = dimensionesLogicasRef.current;
      const cx = ancho / 2;
      const cy = alto / 2;

      setEstadoZoomBruto((prev) => {
        let focoX = cx;
        let focoY = cy;
        const puntoBase = obtenerFocoZoomDefectoRef.current?.() ?? null;
        if (puntoBase) {
          focoX = cx + prev.desplazamientoX + (puntoBase.xBase - cx) * prev.nivelZoom;
          focoY = cy + prev.desplazamientoY + (puntoBase.yBase - cy) * prev.nivelZoom;
        }
        return calcularZoomFocalBoveda(prev, prev.nivelZoom + factorDelta, focoX, focoY, ancho, alto);
      });
    },
    [cancelarAnimacionCamara]
  );

  const reiniciarVista = useCallback(() => {
    if (orientacionARActivaRef.current) {
      desactivarOrientacionARRef.current?.();
    }
    cancelarRafArrastre();
    restablecerZoom();
    animarCamaraHacia(CAMARA_BOVEDA_INICIAL);
  }, [cancelarRafArrastre, restablecerZoom, animarCamaraHacia]);

  const orientarACardinal = useCallback(
    (azimutDestinoDeg: number) => {
      if (orientacionARActivaRef.current) {
        desactivarOrientacionARRef.current?.();
      }
      cancelarRafArrastre();
      if (
        estadoZoomRef.current.desplazamientoX !== 0 ||
        estadoZoomRef.current.desplazamientoY !== 0
      ) {
        setEstadoZoomBruto((prev) => ({
          ...prev,
          desplazamientoX: 0,
          desplazamientoY: 0,
        }));
      }
      animarCamaraHacia({
        rotAz: normalizeDegrees(azimutDestinoDeg),
        tilt: camaraRef.current.tilt,
      });
    },
    [cancelarRafArrastre, animarCamaraHacia]
  );

  const volarCamaraHacia = useCallback(
    (azimutDestinoDeg: number, altitudDestinoDeg: number) => {
      if (orientacionARActivaRef.current) {
        desactivarOrientacionARRef.current?.();
      }
      cancelarRafArrastre();
      if (
        estadoZoomRef.current.desplazamientoX !== 0 ||
        estadoZoomRef.current.desplazamientoY !== 0
      ) {
        setEstadoZoomBruto((prev) => ({
          ...prev,
          desplazamientoX: 0,
          desplazamientoY: 0,
        }));
      }
      const destino: CamaraBoveda =
        modoProyeccionRef.current === '3d'
          ? {
              rotAz: normalizeDegrees(azimutDestinoDeg),
              tilt: calcularTiltParaAltitud(altitudDestinoDeg),
            }
          : {
              rotAz: normalizeDegrees(azimutDestinoDeg),
              tilt: camaraRef.current.tilt,
            };
      animarCamaraHacia(destino);
    },
    [cancelarRafArrastre, animarCamaraHacia]
  );

  const volarHaciaObjetivoBoveda = useCallback(
    (opciones: OpcionesVueloObjetivoBoveda) => {
      if (orientacionARActivaRef.current) {
        return;
      }
      if (!Number.isFinite(opciones.acimutDeg) || !Number.isFinite(opciones.altitudDeg)) {
        return;
      }

      cancelarAnimacionCamara();
      cancelarRafArrastre();

      const { ancho, alto } = dimensionesLogicasRef.current;
      const cx = ancho / 2;
      const cy = alto / 2;
      const tamanoBase = Math.min(ancho, alto);
      const margen2D = Math.max(28, Math.min(38, Math.round(tamanoBase * 0.06)));
      const radioHorizonte = Math.max(1, tamanoBase / 2 - margen2D);

      const origenCamara = camaraRef.current;
      const origenZoom = estadoZoomRef.current;
      const modoActual = modoProyeccionRef.current;

      const zoomMinimoDeseado =
        opciones.zoomObjetivo !== undefined && Number.isFinite(opciones.zoomObjetivo)
          ? opciones.zoomObjetivo
          : ZOOM_VUELO_OBJETIVO_DEFECTO;
      const zoomObjetivoSinAcotar = Math.max(
        ZOOM_MINIMO_BOVEDA,
        Math.min(ZOOM_MAXIMO_BOVEDA, Math.max(origenZoom.nivelZoom, zoomMinimoDeseado))
      );

      const destinoAzimutDeg = normalizeDegrees(opciones.acimutDeg);
      const destinoTiltDeg =
        modoActual === '3d'
          ? calcularTiltParaAltitud(opciones.altitudDeg)
          : origenCamara.tilt;

      const parametrosDestino: ParametrosProyeccionBoveda = {
        modo: modoActual,
        tamanoLogico: tamanoBase,
        anchoLogico: ancho,
        altoLogico: alto,
        centroX: cx,
        centroY: cy,
        radioHorizonte,
        azimutCamaraDeg: destinoAzimutDeg,
        altitudCamaraDeg: destinoTiltDeg,
        nivelZoom: zoomObjetivoSinAcotar,
        desplazamientoX: 0,
        desplazamientoY: 0,
        incluirBajoHorizonte: Boolean(opciones.incluirBajoHorizonte),
      };

      const puntoBaseDestino = proyectarCoordenadasHorizontalesBase(
        opciones.altitudDeg,
        opciones.acimutDeg,
        parametrosDestino
      );

      const desplazamientoRelativo =
        opciones.desplazamientoVerticalRelativo !== undefined &&
        Number.isFinite(opciones.desplazamientoVerticalRelativo)
          ? opciones.desplazamientoVerticalRelativo
          : DESPLAZAMIENTO_VERTICAL_OBJETIVO_DEFECTO;
      const objetivoPantallaY = cy + alto * desplazamientoRelativo;

      const panXBruto = -(puntoBaseDestino.x - cx) * zoomObjetivoSinAcotar;
      const panYBruto =
        objetivoPantallaY - cy - (puntoBaseDestino.y - cy) * zoomObjetivoSinAcotar;
      const zoomDestinoAcotado = acotarEstadoZoomBoveda(
        {
          nivelZoom: zoomObjetivoSinAcotar,
          desplazamientoX: panXBruto,
          desplazamientoY: panYBruto,
        },
        ancho,
        alto
      );

      const duracionMs =
        opciones.duracionMs !== undefined &&
        Number.isFinite(opciones.duracionMs) &&
        opciones.duracionMs > 0
          ? opciones.duracionMs
          : DURACION_VUELO_OBJETIVO_MS;

      const estadoAnimacion: EstadoAnimacionCamaraBoveda = {
        activa: true,
        inicioMs: 0,
        duracionMs,
        origenZoom: origenZoom.nivelZoom,
        origenPanX: origenZoom.desplazamientoX,
        origenPanY: origenZoom.desplazamientoY,
        origenAzimutDeg: origenCamara.rotAz,
        destinoZoom: zoomDestinoAcotado.nivelZoom,
        destinoPanX: zoomDestinoAcotado.desplazamientoX,
        destinoPanY: zoomDestinoAcotado.desplazamientoY,
        destinoAzimutDeg,
      };

      const aplicarEstadoFinal = () => {
        const camaraFinal: CamaraBoveda = {
          rotAz: destinoAzimutDeg,
          tilt: destinoTiltDeg,
        };
        camaraRef.current = camaraFinal;
        setCamara(camaraFinal);
        estadoZoomRef.current = zoomDestinoAcotado;
        setEstadoZoomBruto(zoomDestinoAcotado);
        opciones.alCompletar?.();
      };

      const sinCambioRelevante =
        Math.abs(normalizarDeltaAngularDeg(origenCamara.rotAz, destinoAzimutDeg)) < 0.1 &&
        Math.abs(destinoTiltDeg - origenCamara.tilt) < 0.1 &&
        Math.abs(zoomDestinoAcotado.nivelZoom - origenZoom.nivelZoom) < 0.01 &&
        Math.abs(zoomDestinoAcotado.desplazamientoX - origenZoom.desplazamientoX) < 0.5 &&
        Math.abs(zoomDestinoAcotado.desplazamientoY - origenZoom.desplazamientoY) < 0.5;

      if (sinCambioRelevante || detectarMovimientoReducido() || typeof window === 'undefined') {
        aplicarEstadoFinal();
        return;
      }

      const deltaTilt = destinoTiltDeg - origenCamara.tilt;
      const paso = (tiempoMs: number) => {
        if (estadoAnimacion.inicioMs === 0) {
          estadoAnimacion.inicioMs = tiempoMs;
        }
        const resultado = evaluarAnimacionCamaraBoveda(estadoAnimacion, tiempoMs);
        const progresoTilt = calcularEasedOutCubico(
          (tiempoMs - estadoAnimacion.inicioMs) / estadoAnimacion.duracionMs
        );
        const siguienteCamara: CamaraBoveda = {
          rotAz: resultado.azimutDeg,
          tilt: origenCamara.tilt + deltaTilt * progresoTilt,
        };
        const siguienteZoom: EstadoZoomBoveda = acotarEstadoZoomBoveda(
          {
            nivelZoom: resultado.zoom,
            desplazamientoX: resultado.panX,
            desplazamientoY: resultado.panY,
          },
          ancho,
          alto
        );

        camaraRef.current = siguienteCamara;
        setCamara(siguienteCamara);
        estadoZoomRef.current = siguienteZoom;
        setEstadoZoomBruto(siguienteZoom);

        if (resultado.finalizada) {
          animacionCamaraRef.current = 0;
          opciones.alCompletar?.();
        } else {
          animacionCamaraRef.current = window.requestAnimationFrame(paso);
        }
      };

      animacionCamaraRef.current = window.requestAnimationFrame(paso);
    },
    [cancelarAnimacionCamara, cancelarRafArrastre]
  );

  const establecerOrientacionDesdeAR = useCallback((azimutDeg: number, altitudCamaraDeg: number) => {
    const siguiente: CamaraBoveda = {
      rotAz: normalizeDegrees(azimutDeg),
      tilt: Math.max(12, Math.min(85, altitudCamaraDeg)),
    };
    camaraRef.current = siguiente;
    setCamara(siguiente);
  }, []);

  const ajustarCamaraPorTeclado = useCallback(
    (deltaAzDeg: number, deltaTiltDeg: number) => {
      if (orientacionARActivaRef.current) {
        desactivarOrientacionARRef.current?.();
      }
      cancelarAnimacionCamara();
      cancelarRafArrastre();
      setCamara((prev) => {
        const siguiente: CamaraBoveda = {
          rotAz: normalizeDegrees(prev.rotAz + deltaAzDeg),
          tilt: Math.max(12, Math.min(85, prev.tilt + deltaTiltDeg)),
        };
        camaraRef.current = siguiente;
        return siguiente;
      });
    },
    [cancelarAnimacionCamara, cancelarRafArrastre]
  );

  const aplicarPanLogico = useCallback(
    (dxCss: number, dyCss: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const { ancho, alto } = dimensionesLogicasRef.current;
      const escalaX = ancho / rect.width;
      const escalaY = alto / rect.height;

      setEstadoZoomBruto((prev) =>
        acotarEstadoZoomBoveda(
          {
            ...prev,
            desplazamientoX: prev.desplazamientoX + dxCss * escalaX,
            desplazamientoY: prev.desplazamientoY + dyCss * escalaY,
          },
          ancho,
          alto
        )
      );
    },
    [canvasRef]
  );

  const aplicarDeltasArrastre = useCallback(
    (modoArrastre: 'orbita3d' | 'rotar2d' | 'pan2d', dx: number, dy: number, dRot2d: number) => {
      if (dx === 0 && dy === 0 && dRot2d === 0) return;

      if (modoArrastre === 'orbita3d') {
        setCamara((prev) => {
          const siguiente: CamaraBoveda = {
            rotAz: normalizeDegrees(prev.rotAz - dx * 0.45),
            tilt: Math.max(12, Math.min(85, prev.tilt + dy * 0.35)),
          };
          camaraRef.current = siguiente;
          return siguiente;
        });
      } else if (modoArrastre === 'rotar2d') {
        setCamara((prev) => {
          const siguiente: CamaraBoveda = {
            ...prev,
            rotAz: normalizeDegrees(prev.rotAz + dRot2d),
          };
          camaraRef.current = siguiente;
          return siguiente;
        });
      } else {
        aplicarPanLogico(dx, dy);
      }
    },
    [aplicarPanLogico]
  );

  const onPointerDown = useCallback(
    (evento: ReactPointerEvent<HTMLCanvasElement>) => {
      if (estaExpandidoRef.current) {
        onInteraccionUsuarioRef.current?.();
      }
      punterosActivosRef.current.set(evento.pointerId, {
        x: evento.clientX,
        y: evento.clientY,
      });

      if (punterosActivosRef.current.size >= 2) {
        multipunteroActivoRef.current = true;
        if (arrastreRef.current) {
          arrastreRef.current.multipuntero = true;
          arrastreRef.current.movido = true;
        }

        if (punterosActivosRef.current.size === 2) {
          const [p1, p2] = Array.from(punterosActivosRef.current.values());
          cancelarAnimacionCamara();
          cancelarRafArrastre();
          arrastreRef.current = null;
          actualizarEstaArrastrando(true);
          pellizcoRef.current = {
            activo: true,
            distanciaInicial: Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
            zoomInicial: estadoZoomRef.current.nivelZoom,
            desplInicialX: estadoZoomRef.current.desplazamientoX,
            desplInicialY: estadoZoomRef.current.desplazamientoY,
          };
          if (
            typeof evento.currentTarget.hasPointerCapture === 'function' &&
            !evento.currentTarget.hasPointerCapture(evento.pointerId)
          ) {
            evento.currentTarget.setPointerCapture(evento.pointerId);
            elementoCapturadoRef.current = evento.currentTarget;
          }
        }
        return;
      }

      const puedePan = estadoZoomRef.current.nivelZoom > ZOOM_MINIMO_BOVEDA;
      const modoGesto: 'orbita3d' | 'rotar2d' | 'pan2d' = puedePan
        ? 'pan2d'
        : modoProyeccionRef.current === '3d'
          ? 'orbita3d'
          : 'rotar2d';

      cancelarAnimacionCamara();
      cancelarRafArrastre();
      if (
        typeof evento.currentTarget.hasPointerCapture === 'function' &&
        !evento.currentTarget.hasPointerCapture(evento.pointerId)
      ) {
        evento.currentTarget.setPointerCapture(evento.pointerId);
        elementoCapturadoRef.current = evento.currentTarget;
      }

      arrastreRef.current = {
        activo: true,
        modo: modoGesto,
        pointerId: evento.pointerId,
        inicioX: evento.clientX,
        inicioY: evento.clientY,
        ultimoX: evento.clientX,
        ultimoY: evento.clientY,
        movido: false,
        multipuntero: false,
      };
    },
    [cancelarAnimacionCamara, cancelarRafArrastre, actualizarEstaArrastrando]
  );

  const onPointerMove = useCallback(
    (evento: ReactPointerEvent<HTMLCanvasElement>) => {
      if (estaExpandidoRef.current) {
        onInteraccionUsuarioRef.current?.();
      }

      if (punterosActivosRef.current.has(evento.pointerId)) {
        punterosActivosRef.current.set(evento.pointerId, {
          x: evento.clientX,
          y: evento.clientY,
        });
        const pellizco = pellizcoRef.current;
        if (pellizco?.activo && punterosActivosRef.current.size >= 2) {
          const [p1, p2] = Array.from(punterosActivosRef.current.values());
          const distanciaActual = Math.hypot(p2.x - p1.x, p2.y - p1.y);
          const factor = distanciaActual / Math.max(1, pellizco.distanciaInicial);
          const nuevoZoom = Math.round(pellizco.zoomInicial * factor * 20) / 20;
          const canvas = canvasRef.current;
          const rect = canvas?.getBoundingClientRect();
          const { ancho, alto } = dimensionesLogicasRef.current;
          const centroActualCssX = (p1.x + p2.x) / 2;
          const centroActualCssY = (p1.y + p2.y) / 2;
          const focoActualX =
            rect && rect.width > 0
              ? ((centroActualCssX - rect.left) * ancho) / rect.width
              : ancho / 2;
          const focoActualY =
            rect && rect.height > 0
              ? ((centroActualCssY - rect.top) * alto) / rect.height
              : alto / 2;

          setEstadoZoomBruto(
            calcularZoomFocalBoveda(
              {
                nivelZoom: pellizco.zoomInicial,
                desplazamientoX: pellizco.desplInicialX,
                desplazamientoY: pellizco.desplInicialY,
              },
              nuevoZoom,
              focoActualX,
              focoActualY,
              ancho,
              alto
            )
          );
          return;
        }
        if (pellizco?.activo) {
          return;
        }
      }

      const arrastre = arrastreRef.current;
      if (arrastre && arrastre.activo && arrastre.pointerId === evento.pointerId) {
        const dx = evento.clientX - arrastre.ultimoX;
        const dy = evento.clientY - arrastre.ultimoY;
        const rect = canvasRef.current?.getBoundingClientRect() ?? null;
        const dRot2d =
          arrastre.modo === 'rotar2d'
            ? calcularDeltaRotacion2D(
                arrastre.ultimoX,
                arrastre.ultimoY,
                evento.clientX,
                evento.clientY,
                rect
              )
            : 0;
        if (
          Math.hypot(evento.clientX - arrastre.inicioX, evento.clientY - arrastre.inicioY) >=
          UMBRAL_ARRASTRE_PX
        ) {
          arrastre.movido = true;
          actualizarEstaArrastrando(true);
          if (orientacionARActivaRef.current) {
            desactivarOrientacionARRef.current?.();
          }
        }
        arrastre.ultimoX = evento.clientX;
        arrastre.ultimoY = evento.clientY;

        deltaArrastrePendienteRef.current.dx += dx;
        deltaArrastrePendienteRef.current.dy += dy;
        deltaArrastrePendienteRef.current.dRot2d += dRot2d;

        if (rafArrastreRef.current === 0 && typeof window !== 'undefined') {
          const modoArrastre = arrastre.modo;
          rafArrastreRef.current = window.requestAnimationFrame(() => {
            rafArrastreRef.current = 0;
            const {
              dx: dxAcum,
              dy: dyAcum,
              dRot2d: dRotAcum,
            } = deltaArrastrePendienteRef.current;
            deltaArrastrePendienteRef.current.dx = 0;
            deltaArrastrePendienteRef.current.dy = 0;
            deltaArrastrePendienteRef.current.dRot2d = 0;
            aplicarDeltasArrastre(modoArrastre, dxAcum, dyAcum, dRotAcum);
          });
        }
        return;
      }

      onHoverPunteroRef.current?.(evento.clientX, evento.clientY);
    },
    [canvasRef, actualizarEstaArrastrando, aplicarDeltasArrastre]
  );

  const onPointerUp = useCallback(
    (evento: ReactPointerEvent<HTMLCanvasElement>) => {
      const estabaEnPellizco = Boolean(pellizcoRef.current?.activo);
      const habiaMultiPuntero =
        multipunteroActivoRef.current || punterosActivosRef.current.size > 1;

      if (punterosActivosRef.current.has(evento.pointerId)) {
        punterosActivosRef.current.delete(evento.pointerId);
      }
      liberarCapturaPunteroSegura(evento.currentTarget, evento.pointerId);

      if (punterosActivosRef.current.size === 0) {
        multipunteroActivoRef.current = false;
        elementoCapturadoRef.current = null;
      }

      if (estabaEnPellizco || habiaMultiPuntero) {
        ultimoArrastreTimestampRef.current = performance.now();
        if (punterosActivosRef.current.size === 0) {
          pellizcoRef.current = null;
          actualizarEstaArrastrando(false);
        }
        arrastreRef.current = null;
        return;
      }

      const arrastre = arrastreRef.current;
      const fueArrastre =
        arrastre !== null &&
        arrastre.pointerId === evento.pointerId &&
        !esTapSinArrastre(
          arrastre.inicioX,
          arrastre.inicioY,
          evento.clientX,
          evento.clientY,
          arrastre.movido,
          arrastre.multipuntero
        );

      if (arrastre && arrastre.pointerId === evento.pointerId) {
        if (rafArrastreRef.current !== 0) {
          const {
            dx: dxPendiente,
            dy: dyPendiente,
            dRot2d: dRotPendiente,
          } = deltaArrastrePendienteRef.current;
          const modoArrastre = arrastre.modo;
          cancelarRafArrastre();
          aplicarDeltasArrastre(modoArrastre, dxPendiente, dyPendiente, dRotPendiente);
        }
        arrastreRef.current = null;
      }

      actualizarEstaArrastrando(false);

      if (fueArrastre) {
        ultimoArrastreTimestampRef.current = performance.now();
        return;
      }

      ultimoTapPointerUpRef.current = performance.now();
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const { ancho, alto } = dimensionesLogicasRef.current;
      const xLogico =
        rect && rect.width > 0
          ? ((evento.clientX - rect.left) * ancho) / rect.width
          : evento.clientX;
      const yLogico =
        rect && rect.height > 0
          ? ((evento.clientY - rect.top) * alto) / rect.height
          : evento.clientY;
      const esTactil = evento.pointerType === 'touch' || evento.pointerType === 'pen';

      onTapEnLienzoRef.current(xLogico, yLogico, esTactil);
    },
    [canvasRef, cancelarRafArrastre, aplicarDeltasArrastre, actualizarEstaArrastrando]
  );

  const onPointerCancel = useCallback(
    (evento: ReactPointerEvent<HTMLCanvasElement>) => {
      if (punterosActivosRef.current.has(evento.pointerId)) {
        punterosActivosRef.current.delete(evento.pointerId);
      }
      liberarCapturaPunteroSegura(evento.currentTarget, evento.pointerId);

      if (punterosActivosRef.current.size === 0) {
        pellizcoRef.current = null;
        multipunteroActivoRef.current = false;
        elementoCapturadoRef.current = null;
      }
      const arrastre = arrastreRef.current;
      if (arrastre && arrastre.pointerId === evento.pointerId) {
        cancelarRafArrastre();
        arrastreRef.current = null;
      }
      if (punterosActivosRef.current.size === 0 && arrastreRef.current === null) {
        actualizarEstaArrastrando(false);
      }
    },
    [cancelarRafArrastre, actualizarEstaArrastrando]
  );

  const onWheel = useCallback(
    (evento: ReactWheelEvent<HTMLCanvasElement>) => {
      if (evento.deltaY === 0) return;
      cancelarAnimacionCamara();
      if (estaExpandidoRef.current) {
        onInteraccionUsuarioRef.current?.();
      }
      const delta = evento.deltaY < 0 ? PASO_ZOOM_BOVEDA : -PASO_ZOOM_BOVEDA;
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const { ancho, alto } = dimensionesLogicasRef.current;
      const focoX =
        rect && rect.width > 0
          ? ((evento.clientX - rect.left) * ancho) / rect.width
          : ancho / 2;
      const focoY =
        rect && rect.height > 0
          ? ((evento.clientY - rect.top) * alto) / rect.height
          : alto / 2;

      setEstadoZoomBruto((prev) =>
        calcularZoomFocalBoveda(prev, prev.nivelZoom + delta, focoX, focoY, ancho, alto)
      );
    },
    [canvasRef, cancelarAnimacionCamara]
  );

  // Listener nativo no-pasivo solo para evitar el scroll del navegador al usar rueda sobre el lienzo.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prevenirScrollRueda = (evento: globalThis.WheelEvent) => {
      if (evento.deltaY !== 0) {
        evento.preventDefault();
      }
    };

    canvas.addEventListener('wheel', prevenirScrollRueda, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', prevenirScrollRueda);
    };
  }, [canvasRef, estaExpandido]);

  // Al activar Apuntar al cielo AR, cancela inmediatamente cualquier vuelo o arrastre en curso.
  useEffect(() => {
    if (orientacionARActiva) {
      cancelarAnimacionCamara();
      cancelarRafArrastre();
    }
  }, [orientacionARActiva, cancelarAnimacionCamara, cancelarRafArrastre]);

  // Al cambiar entre 2D y 3D cancela cualquier arrastre pendiente.
  useEffect(() => {
    cancelarRafArrastre();
    arrastreRef.current = null;
  }, [modoProyeccion, cancelarRafArrastre]);

  // Al pasar la app a segundo plano cancela animaciones de cámara y arrastres pendientes.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const manejarVisibilidad = () => {
      if (document.hidden) {
        cancelarAnimacionCamara();
        cancelarRafArrastre();
      }
    };
    document.addEventListener('visibilitychange', manejarVisibilidad);
    return () => {
      document.removeEventListener('visibilitychange', manejarVisibilidad);
    };
  }, [cancelarAnimacionCamara, cancelarRafArrastre]);

  // Limpieza obligatoria de animaciones, rAF y pointerCapture al desmontar.
  useEffect(() => {
    const punteros = punterosActivosRef.current;
    return () => {
      cancelarRafArrastre();
      cancelarAnimacionCamara();
      const canvasCapturado = elementoCapturadoRef.current;
      for (const pointerId of punteros.keys()) {
        liberarCapturaPunteroSegura(canvasCapturado, pointerId);
      }
      if (arrastreRef.current) {
        liberarCapturaPunteroSegura(canvasCapturado, arrastreRef.current.pointerId);
      }
      punteros.clear();
      elementoCapturadoRef.current = null;
      arrastreRef.current = null;
      pellizcoRef.current = null;
      multipunteroActivoRef.current = false;
    };
  }, [cancelarRafArrastre, cancelarAnimacionCamara]);

  const esClicBloqueadoTrasGesto = useCallback((): boolean => {
    const ahora = performance.now();
    if (arrastreRef.current?.movido || multipunteroActivoRef.current) return true;
    if (ahora - ultimoArrastreTimestampRef.current < UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS) {
      return true;
    }
    if (ahora - ultimoTapPointerUpRef.current < UMBRAL_BLOQUEO_CLIC_TRAS_ARRASTRE_MS) {
      return true;
    }
    return false;
  }, []);

  const manejadoresPuntero = useMemo(
    () => ({
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onWheel,
    }),
    [onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onWheel]
  );

  return {
    estadoZoom,
    azimutCamaraDeg: camara.rotAz,
    altitudCamaraDeg: camara.tilt,
    estaArrastrando,
    reiniciarVista,
    restablecerZoom,
    aplicarZoomDesdeBoton,
    orientarACardinal,
    volarCamaraHacia,
    volarHaciaObjetivoBoveda,
    establecerOrientacionDesdeAR,
    ajustarCamaraPorTeclado,
    cancelarAnimacionesCamara,
    esClicBloqueadoTrasGesto,
    manejadoresPuntero,
  };
}

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as EventoTecladoReact,
  type PointerEvent as EventoPunteroReact,
} from 'react';
import type {
  CajaEtiquetaLienzo,
  CuerpoOrreryEstado,
  EscalaOrrery,
  EstadoCamaraOrrery,
  GeometriaLeaderLineOrrery,
  TemaVisual,
  TrayectoriaOrbitalOrrery,
} from '../../types/astronomy';
import {
  CAMARA_ORRERY_INICIAL,
  INCLINACION_MAX_ORRERY,
  INCLINACION_MIN_ORRERY,
  ZOOM_MAX_ORRERY,
  ZOOM_MIN_ORRERY,
  calcularGeometriaLeaderLine,
  construirSegmentosOrbitaProfundidad,
  encontrarIndicePerihelioTrayectoria,
  escalarVectorUaAEscena,
  obtenerColorCuerpoOrrery,
  obtenerPaletaOrrery,
  proyectarPuntoOrrery3D,
  type PuntoProyectadoOrrery3D,
} from '../../utils/astronomia/orrerySistemaSolar';
import {
  PRIORIDAD_ETIQUETA_LIENZO,
  resolverColisionesEtiquetas,
} from '../../utils/etiquetasLienzo';
import {
  calcularDprLienzoAdaptativo,
  obtenerEntradasPerfilGraficoDesdeEntorno,
} from '../../utils/rendimientoMovil';

const DPR_MAXIMO_ORRERY = 3;
const DEBOUNCE_REDIMENSION_ORRERY_MS = 100;
const UMBRAL_TAP_PX = 6;
const SENSIBILIDAD_ROTACION_RAD_PX = 0.0075;
const FACTOR_ZOOM_RUEDA = 1.1;

export interface Orrery3DCanvasProps {
  tema: TemaVisual;
  cuerpos: ReadonlyArray<CuerpoOrreryEstado>;
  trayectorias: ReadonlyArray<TrayectoriaOrbitalOrrery>;
  escala: EscalaOrrery;
  planetaSeleccionadoId: string;
  onSeleccionarPlaneta: (id: string) => void;
  camara: EstadoCamaraOrrery;
  onCambiarCamara: (
    actualizador: EstadoCamaraOrrery | ((prev: EstadoCamaraOrrery) => EstadoCamaraOrrery)
  ) => void;
  onInteraccionManual?: () => void;
  mostrarLineaTierra?: boolean;
}

interface CuerpoProyectadoOrdenado {
  cuerpo: CuerpoOrreryEstado;
  proy: PuntoProyectadoOrrery3D;
  radioPx: number;
}

interface PunteroActivo {
  x: number;
  y: number;
}

function dibujarAnilloSaturnoMitad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radioPlanetaPx: number,
  inclinacionCamaraRad: number,
  colorRelleno: string,
  colorBorde: string,
  mitad: 'trasera' | 'delantera'
): void {
  const rx = radioPlanetaPx * 2.15;
  const factorAchatamiento = Math.max(0.24, Math.abs(Math.cos(inclinacionCamaraRad * 0.85)));
  const ry = rx * factorAchatamiento;
  const inclinacionAnilloRad = -0.34;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(inclinacionAnilloRad);

  const anguloInicio = mitad === 'trasera' ? Math.PI : 0;
  const anguloFin = mitad === 'trasera' ? Math.PI * 2 : Math.PI;

  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, anguloInicio, anguloFin);
  ctx.lineWidth = Math.max(2.2, radioPlanetaPx * 0.42);
  ctx.strokeStyle = colorRelleno;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 1.06, ry * 1.06, 0, anguloInicio, anguloFin);
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = colorBorde;
  ctx.stroke();

  ctx.restore();
}

function dibujarDiscoPlaneta(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radioPx: number,
  colorBase: string,
  solX: number,
  solY: number,
  tema: TemaVisual
): void {
  const dxSol = solX - x;
  const dySol = solY - y;
  const distSol = Math.hypot(dxSol, dySol) || 1;
  const focoX = x + (dxSol / distSol) * radioPx * 0.35;
  const focoY = y + (dySol / distSol) * radioPx * 0.35;

  const grad = ctx.createRadialGradient(
    focoX,
    focoY,
    Math.max(0.5, radioPx * 0.14),
    x,
    y,
    radioPx
  );

  if (tema === 'rojo') {
    grad.addColorStop(0, '#ef4444');
    grad.addColorStop(0.55, colorBase);
    grad.addColorStop(1, '#450a0a');
  } else if (tema === 'claro') {
    grad.addColorStop(0, colorBase);
    grad.addColorStop(0.72, colorBase);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.55)');
  } else {
    grad.addColorStop(0, colorBase);
    grad.addColorStop(0.68, colorBase);
    grad.addColorStop(1, 'rgba(2, 6, 23, 0.72)');
  }

  ctx.beginPath();
  ctx.arc(x, y, radioPx, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();
}

/**
 * Dibuja una retícula de calibración instrumental (4 corchetes de 1 px) alrededor del disco
 * del planeta seleccionado, al estilo NASA Eyes / JPL.
 */
function dibujarReticulaCorchetesOrrery(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  semiladoPx: number,
  color: string
): void {
  const largoBrazo = Math.max(4, Math.min(8, semiladoPx * 0.45));
  const xIzq = x - semiladoPx;
  const xDer = x + semiladoPx;
  const yArr = y - semiladoPx;
  const yAba = y + semiladoPx;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.lineCap = 'square';
  ctx.beginPath();
  // Esquina superior izquierda
  ctx.moveTo(xIzq, yArr + largoBrazo);
  ctx.lineTo(xIzq, yArr);
  ctx.lineTo(xIzq + largoBrazo, yArr);
  // Esquina superior derecha
  ctx.moveTo(xDer - largoBrazo, yArr);
  ctx.lineTo(xDer, yArr);
  ctx.lineTo(xDer, yArr + largoBrazo);
  // Esquina inferior derecha
  ctx.moveTo(xDer, yAba - largoBrazo);
  ctx.lineTo(xDer, yAba);
  ctx.lineTo(xDer - largoBrazo, yAba);
  // Esquina inferior izquierda
  ctx.moveTo(xIzq + largoBrazo, yAba);
  ctx.lineTo(xIzq, yAba);
  ctx.lineTo(xIzq, yAba - largoBrazo);
  ctx.stroke();
  ctx.restore();
}

/**
 * Traza la *leader line* quebrada (`borde de retícula → codo → ancla`) de 1 px hacia la
 * etiqueta determinista del planeta seleccionado.
 */
function dibujarLeaderLineOrrery(
  ctx: CanvasRenderingContext2D,
  geometria: Readonly<GeometriaLeaderLineOrrery>,
  semiladoReticulaPx: number,
  anclaDestinoX: number,
  anclaDestinoY: number,
  color: string
): void {
  const dx = geometria.codoX - geometria.origenX;
  const dy = geometria.codoY - geometria.origenY;
  const distDiag = Math.hypot(dx, dy);
  const inicioX =
    distDiag > semiladoReticulaPx + 1
      ? geometria.origenX + (dx / distDiag) * (semiladoReticulaPx + 1.5)
      : geometria.origenX;
  const inicioY =
    distDiag > semiladoReticulaPx + 1
      ? geometria.origenY + (dy / distDiag) * (semiladoReticulaPx + 1.5)
      : geometria.origenY;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(inicioX, inicioY);
  ctx.lineTo(geometria.codoX, geometria.codoY);
  ctx.lineTo(anclaDestinoX, anclaDestinoY);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(anclaDestinoX, anclaDestinoY, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Lienzo 3D interactivo del Orrery del Sistema Solar sobre `<canvas>` 2D nativo:
 * proyección en perspectiva con *depth sorting* del pintor, anillos inclinados de Saturno,
 * etiquetas anticolisión (`resolverColisionesEtiquetas`), gestos táctiles/ratón con `rAF`
 * y blindaje completo en los 3 temas (`oscuro`, `claro`, `rojo` OLED `#000000`).
 */
export function Orrery3DCanvas({
  tema,
  cuerpos,
  trayectorias,
  escala,
  planetaSeleccionadoId,
  onSeleccionarPlaneta,
  camara,
  onCambiarCamara,
  onInteraccionManual,
  mostrarLineaTierra = true,
}: Readonly<Orrery3DCanvasProps>) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dimensiones, setDimensiones] = useState<{ ancho: number; alto: number }>({
    ancho: 360,
    alto: 320,
  });

  // Cuerpos proyectados del último fotograma para hit-testing preciso 1:1
  const cuerposProyectadosRef = useRef<CuerpoProyectadoOrdenado[]>([]);

  // Estado de gestos interactivos (arrastre 1 puntero + pellizco 2 punteros)
  const punterosRef = useRef<Map<number, PunteroActivo>>(new Map());
  const inicioArrastreRef = useRef<{
    pointerId: number;
    xInicial: number;
    yInicial: number;
    xPrev: number;
    yPrev: number;
    distanciaTotal: number;
    esTactil: boolean;
  } | null>(null);
  const distanciaPellizcoPrevRef = useRef<number | null>(null);
  const deltaPendienteRef = useRef<{ dRotZ: number; dIncl: number; factorZoom: number }>({
    dRotZ: 0,
    dIncl: 0,
    factorZoom: 1,
  });
  const rafGestoIdRef = useRef<number | null>(null);

  const aplicarDeltasGesto = useCallback(() => {
    rafGestoIdRef.current = null;
    const { dRotZ, dIncl, factorZoom } = deltaPendienteRef.current;
    deltaPendienteRef.current = { dRotZ: 0, dIncl: 0, factorZoom: 1 };

    if (dRotZ === 0 && dIncl === 0 && factorZoom === 1) return;

    onCambiarCamara((prev) => ({
      ...prev,
      rotacionZRad: prev.rotacionZRad + dRotZ,
      inclinacionRad: Math.max(
        INCLINACION_MIN_ORRERY,
        Math.min(INCLINACION_MAX_ORRERY, prev.inclinacionRad + dIncl)
      ),
      zoom: Math.max(ZOOM_MIN_ORRERY, Math.min(ZOOM_MAX_ORRERY, prev.zoom * factorZoom)),
    }));
  }, [onCambiarCamara]);

  const dimensionesBuffer = useMemo(() => {
    const entradasPerfil = obtenerEntradasPerfilGraficoDesdeEntorno(DPR_MAXIMO_ORRERY);
    return calcularDprLienzoAdaptativo(dimensiones.ancho, dimensiones.alto, entradasPerfil);
  }, [dimensiones]);

  const programarAplicacionGesto = useCallback(() => {
    if (rafGestoIdRef.current !== null) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      aplicarDeltasGesto();
      return;
    }
    rafGestoIdRef.current = window.requestAnimationFrame(aplicarDeltasGesto);
  }, [aplicarDeltasGesto]);

  useEffect(() => {
    const cancelarGestoPendiente = () => {
      if (rafGestoIdRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafGestoIdRef.current);
        rafGestoIdRef.current = null;
      }
      deltaPendienteRef.current = { dRotZ: 0, dIncl: 0, factorZoom: 1 };
    };

    const manejarVisibilidad = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        cancelarGestoPendiente();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', manejarVisibilidad);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', manejarVisibilidad);
      }
      cancelarGestoPendiente();
    };
  }, []);

  // Observación responsiva de la caja CSS real del <canvas> (excluye el borde del contenedor padre)
  useEffect(() => {
    const contenedor = contenedorRef.current;
    const canvas = canvasRef.current;
    if (!contenedor) return undefined;

    const actualizarDimensiones = () => {
      const rectCanvas = canvas ? canvas.getBoundingClientRect() : null;
      const anchoMedido =
        rectCanvas && rectCanvas.width > 0
          ? rectCanvas.width
          : contenedor.clientWidth;
      const altoMedido =
        rectCanvas && rectCanvas.height > 0
          ? rectCanvas.height
          : contenedor.clientHeight;
      const ancho = anchoMedido > 0 ? anchoMedido : 360;
      const alto = altoMedido > 0 ? altoMedido : 320;
      setDimensiones((prev) =>
        Math.abs(prev.ancho - ancho) < 0.01 && Math.abs(prev.alto - alto) < 0.01
          ? prev
          : { ancho, alto }
      );
    };

    actualizarDimensiones();

    let timerDebounce: number | null = null;
    const programarActualizacion = () => {
      if (timerDebounce !== null) {
        window.clearTimeout(timerDebounce);
      }
      timerDebounce = window.setTimeout(() => {
        timerDebounce = null;
        actualizarDimensiones();
      }, DEBOUNCE_REDIMENSION_ORRERY_MS);
    };

    if (typeof ResizeObserver !== 'undefined') {
      const observador = new ResizeObserver(programarActualizacion);
      observador.observe(canvas ?? contenedor);
      return () => {
        if (timerDebounce !== null) {
          window.clearTimeout(timerDebounce);
        }
        observador.disconnect();
      };
    }

    window.addEventListener('resize', programarActualizacion);
    return () => {
      if (timerDebounce !== null) {
        window.clearTimeout(timerDebounce);
      }
      window.removeEventListener('resize', programarActualizacion);
    };
  }, []);

  // Zoom con rueda del ratón (`passive: false` para prevenir scroll de la página)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const manejarRueda = (evento: WheelEvent) => {
      evento.preventDefault();
      onInteraccionManual?.();
      const factor = evento.deltaY < 0 ? FACTOR_ZOOM_RUEDA : 1 / FACTOR_ZOOM_RUEDA;
      deltaPendienteRef.current.factorZoom *= factor;
      programarAplicacionGesto();
    };

    canvas.addEventListener('wheel', manejarRueda, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', manejarRueda);
    };
  }, [onInteraccionManual, programarAplicacionGesto]);

  // Renderizado Canvas 2D con proyección 3D, depth sorting y anticolisión de etiquetas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { ancho, alto } = dimensiones;
    const {
      dprEfectivo: dpr,
      anchoBufferPx: anchoFisico,
      altoBufferPx: altoFisico,
    } = dimensionesBuffer;
    if (canvas.width !== anchoFisico || canvas.height !== altoFisico) {
      canvas.width = anchoFisico;
      canvas.height = altoFisico;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const paleta = obtenerPaletaOrrery(tema);
    const anchoRelleno = Math.ceil(anchoFisico / dpr);
    const altoRelleno = Math.ceil(altoFisico / dpr);

    // 1. Fondo del lienzo (negro OLED puro #000000 en Filtro Rojo)
    if (tema === 'rojo') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, anchoRelleno, altoRelleno);
    } else {
      const gradFondo = ctx.createRadialGradient(
        ancho * 0.5,
        alto * 0.48,
        Math.min(ancho, alto) * 0.08,
        ancho * 0.5,
        alto * 0.5,
        Math.max(ancho, alto) * 0.72
      );
      gradFondo.addColorStop(0, paleta.fondoInicio);
      gradFondo.addColorStop(1, paleta.fondoFin);
      ctx.fillStyle = gradFondo;
      ctx.fillRect(0, 0, anchoRelleno, altoRelleno);
    }

    // 2. Retícula eclíptica de referencia sutil (eje equinoccio vernal ♈)
    const centroSol = proyectarPuntoOrrery3D({ x: 0, y: 0, z: 0 }, camara, ancho, alto);
    const ejeEquinoccio = proyectarPuntoOrrery3D({ x: 1.08, y: 0, z: 0 }, camara, ancho, alto);
    if (centroSol.visible && ejeEquinoccio.visible) {
      ctx.save();
      ctx.strokeStyle = paleta.ejeEquinoccio;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(centroSol.x, centroSol.y);
      ctx.lineTo(ejeEquinoccio.x, ejeEquinoccio.y);
      ctx.stroke();
      ctx.restore();
    }

    // 3. Elipses orbitales con atenuación por profundidad Z (sin recalcular trayectorias)
    for (const trayectoria of trayectorias) {
      const esSeleccionada = trayectoria.id === planetaSeleccionadoId;
      const puntosProyectados: PuntoProyectadoOrrery3D[] = [];

      for (const puntoUa of trayectoria.puntosUa) {
        const escena = escalarVectorUaAEscena(puntoUa.x, puntoUa.y, puntoUa.z, escala);
        puntosProyectados.push(proyectarPuntoOrrery3D(escena, camara, ancho, alto));
      }

      const segmentos = construirSegmentosOrbitaProfundidad(puntosProyectados, esSeleccionada);
      if (segmentos.length > 0) {
        ctx.save();
        ctx.strokeStyle = esSeleccionada
          ? paleta.orbitaSeleccionadaTrazo
          : paleta.orbitaBaseTrazo;
        ctx.lineWidth = esSeleccionada ? 1.65 : 1;
        ctx.lineCap = 'round';

        for (const segmento of segmentos) {
          ctx.globalAlpha = segmento.opacidad;
          ctx.beginPath();
          ctx.moveTo(segmento.x1, segmento.y1);
          ctx.lineTo(segmento.x2, segmento.y2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Marca sutil de perihelio reutilizando la trayectoria cacheada
      const indicePerihelio = encontrarIndicePerihelioTrayectoria(trayectoria.puntosUa);
      const puntoPerihelio = indicePerihelio >= 0 ? puntosProyectados[indicePerihelio] : null;
      if (puntoPerihelio?.visible) {
        const tamanoMarca = esSeleccionada ? 3 : 2;
        ctx.save();
        ctx.globalAlpha = esSeleccionada ? 0.85 : 0.42;
        ctx.strokeStyle = paleta.marcaNodoOrbital;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(puntoPerihelio.x, puntoPerihelio.y - tamanoMarca);
        ctx.lineTo(puntoPerihelio.x + tamanoMarca, puntoPerihelio.y);
        ctx.lineTo(puntoPerihelio.x, puntoPerihelio.y + tamanoMarca);
        ctx.lineTo(puntoPerihelio.x - tamanoMarca, puntoPerihelio.y);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 4. Proyectar todos los cuerpos y preparar depth sorting (del más lejano al más cercano)
    const proyectados: CuerpoProyectadoOrdenado[] = [];
    let tierraProy: PuntoProyectadoOrrery3D | null = null;
    let seleccionadoProy: PuntoProyectadoOrrery3D | null = null;

    for (const cuerpo of cuerpos) {
      const escena = escalarVectorUaAEscena(cuerpo.xUa, cuerpo.yUa, cuerpo.zUa, escala);
      const proy = proyectarPuntoOrrery3D(escena, camara, ancho, alto);
      if (!proy.visible) continue;

      const factorTamano = Math.max(0.65, Math.min(2.1, Math.pow(proy.escala, 0.45)));
      const radioPx = Math.max(3.2, cuerpo.radioVisualPx * factorTamano);

      proyectados.push({ cuerpo, proy, radioPx });
      if (cuerpo.id === 'Earth') tierraProy = proy;
      if (cuerpo.id === planetaSeleccionadoId) seleccionadoProy = proy;
    }

    // Línea opcional Tierra -> Planeta seleccionado (visualización de elongación)
    if (
      mostrarLineaTierra &&
      tierraProy &&
      seleccionadoProy &&
      planetaSeleccionadoId !== 'Earth' &&
      planetaSeleccionadoId !== 'Sun'
    ) {
      ctx.save();
      ctx.strokeStyle = paleta.lineaTierraPlaneta;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(tierraProy.x, tierraProy.y);
      ctx.lineTo(seleccionadoProy.x, seleccionadoProy.y);
      ctx.stroke();
      ctx.restore();
    }

    // Ordenación del pintor: mayor profundidad (más lejos de la cámara) se dibuja primero
    proyectados.sort((a, b) => b.proy.profundidad - a.proy.profundidad);
    cuerposProyectadosRef.current = proyectados;

    const solX = centroSol.visible ? centroSol.x : ancho / 2;
    const solY = centroSol.visible ? centroSol.y : alto / 2;

    // 5. Renderizado de cada cuerpo respetando profundidad Z
    for (const item of proyectados) {
      const { cuerpo, proy, radioPx } = item;
      const colorBase = obtenerColorCuerpoOrrery(cuerpo, tema);
      const esSeleccionado = cuerpo.id === planetaSeleccionadoId;

      if (cuerpo.id === 'Sun') {
        const radioHalo = radioPx * 2.9;
        const halo = ctx.createRadialGradient(proy.x, proy.y, radioPx * 0.2, proy.x, proy.y, radioHalo);
        halo.addColorStop(0, paleta.haloSolCentro);
        halo.addColorStop(0.45, paleta.haloSolMedio);
        halo.addColorStop(1, paleta.haloSolExterior);

        ctx.beginPath();
        ctx.arc(proy.x, proy.y, radioHalo, 0, Math.PI * 2);
        ctx.fillStyle = halo;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(proy.x, proy.y, radioPx, 0, Math.PI * 2);
        ctx.fillStyle = colorBase;
        ctx.fill();
      } else {
        // Mitad trasera de los anillos de Saturno
        if (cuerpo.id === 'Saturn') {
          dibujarAnilloSaturnoMitad(
            ctx,
            proy.x,
            proy.y,
            radioPx,
            camara.inclinacionRad,
            paleta.anilloSaturno,
            paleta.anilloSaturnoBorde,
            'trasera'
          );
        }

        // Aro discreto en la Tierra para localizar rápido el punto de observación
        if (cuerpo.id === 'Earth') {
          ctx.beginPath();
          ctx.arc(proy.x, proy.y, radioPx + 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = paleta.indicadorTierra;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Disco esférico iluminado direccionalmente respecto al Sol
        dibujarDiscoPlaneta(ctx, proy.x, proy.y, radioPx, colorBase, solX, solY, tema);

        // Mitad delantera de los anillos de Saturno sobre el disco
        if (cuerpo.id === 'Saturn') {
          dibujarAnilloSaturnoMitad(
            ctx,
            proy.x,
            proy.y,
            radioPx,
            camara.inclinacionRad,
            paleta.anilloSaturno,
            paleta.anilloSaturnoBorde,
            'delantera'
          );
        }
      }

      // Retícula de calibración instrumental (4 corchetes de 1 px) sobre el cuerpo seleccionado
      if (esSeleccionado) {
        const semiladoReticula = radioPx + (cuerpo.id === 'Saturn' ? 9 : 6);
        dibujarReticulaCorchetesOrrery(
          ctx,
          proy.x,
          proy.y,
          semiladoReticula,
          paleta.reticulaSeleccion
        );
      }
    }

    // 6. Etiquetas planetarias con resolución anticolisión SSOT (etiquetasLienzo.ts) y leader line
    const candidatasEtiquetas: CajaEtiquetaLienzo[] = [];
    let geometriaLeaderSeleccionado: GeometriaLeaderLineOrrery | null = null;
    let semiladoReticulaSeleccionado = 12;

    for (const { cuerpo, proy, radioPx } of proyectados) {
      const esSeleccionado = cuerpo.id === planetaSeleccionadoId;
      const textoEtiqueta =
        esSeleccionado && cuerpo.id !== 'Sun' && ancho >= 320
          ? `${cuerpo.nombre} · ${cuerpo.distanciaSolUa.toFixed(1)} UA`
          : cuerpo.nombre;
      const fuente = esSeleccionado
        ? '600 11px ui-monospace, SFMono-Regular, Menlo, monospace'
        : '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.font = fuente;
      const medicion = ctx.measureText(textoEtiqueta);
      const anchoTexto =
        Number.isFinite(medicion.width) && medicion.width > 0
          ? medicion.width
          : textoEtiqueta.length * 6.5;

      let prioridad: number = PRIORIDAD_ETIQUETA_LIENZO.PLANETA_SOL_LUNA;
      if (esSeleccionado) {
        prioridad = PRIORIDAD_ETIQUETA_LIENZO.ASTRO_SELECCIONADO;
      } else if (cuerpo.id === 'Sun' || cuerpo.id === 'Earth') {
        prioridad = PRIORIDAD_ETIQUETA_LIENZO.PLANETA_SOL_LUNA + 4;
      }

      if (esSeleccionado) {
        const geometria = calcularGeometriaLeaderLine(
          { x: proy.x, y: proy.y },
          ancho,
          alto,
          radioPx
        );
        geometriaLeaderSeleccionado = geometria;
        semiladoReticulaSeleccionado = radioPx + (cuerpo.id === 'Saturn' ? 9 : 6);
        const offsetTexto = geometria.alineacion === 'left' ? 5 : -5;

        candidatasEtiquetas.push({
          id: `orrery-${cuerpo.id}`,
          texto: textoEtiqueta,
          x: geometria.anclaX + offsetTexto,
          y: geometria.anclaY,
          ancho: anchoTexto + 4,
          alto: 12,
          prioridad,
          alineacion: geometria.alineacion,
          lineaBase: 'middle',
          colorTexto: paleta.etiquetaTextoSeleccionado,
          colorHalo: paleta.etiquetaHalo,
          fuente,
        });
      } else {
        candidatasEtiquetas.push({
          id: `orrery-${cuerpo.id}`,
          texto: textoEtiqueta,
          x: proy.x,
          y: proy.y - radioPx - 7,
          ancho: anchoTexto + 4,
          alto: 12,
          prioridad,
          alineacion: 'center',
          lineaBase: 'bottom',
          colorTexto: paleta.etiquetaTexto,
          colorHalo: paleta.etiquetaHalo,
          fuente,
        });
      }
    }

    const etiquetasResueltas = resolverColisionesEtiquetas(
      candidatasEtiquetas,
      { ancho, alto },
      { padPx: 4, margenBordePx: 8, permitirReubicacion: true, desplazamientoCandidatoPx: 10 }
    );

    const etiquetaSeleccionada = etiquetasResueltas.find(
      (item) => item.id === `orrery-${planetaSeleccionadoId}`
    );
    if (etiquetaSeleccionada && geometriaLeaderSeleccionado) {
      const esOriginal = etiquetaSeleccionada.cuadrante === 'original';
      const anclaX = esOriginal
        ? geometriaLeaderSeleccionado.anclaX
        : etiquetaSeleccionada.xFinal +
          (etiquetaSeleccionada.alineacionFinal === 'right' ? 4 : -4);
      const anclaY = esOriginal
        ? geometriaLeaderSeleccionado.anclaY
        : etiquetaSeleccionada.yFinal;

      dibujarLeaderLineOrrery(
        ctx,
        geometriaLeaderSeleccionado,
        semiladoReticulaSeleccionado,
        anclaX,
        anclaY,
        paleta.leaderLine
      );
    }

    ctx.lineJoin = 'round';
    for (const etiqueta of etiquetasResueltas) {
      ctx.font = etiqueta.fuente;
      ctx.textAlign = etiqueta.alineacionFinal;
      ctx.textBaseline = etiqueta.lineaBase;
      ctx.lineWidth = 3;
      ctx.strokeStyle = etiqueta.colorHalo;
      ctx.strokeText(etiqueta.texto, etiqueta.xFinal, etiqueta.yFinal);
      ctx.fillStyle = etiqueta.colorTexto;
      ctx.fillText(etiqueta.texto, etiqueta.xFinal, etiqueta.yFinal);
    }

    ctx.restore();
  }, [
    tema,
    cuerpos,
    trayectorias,
    escala,
    planetaSeleccionadoId,
    camara,
    dimensiones,
    dimensionesBuffer,
    mostrarLineaTierra,
  ]);

  const buscarCuerpoEnPunto = useCallback(
    (xLogico: number, yLogico: number, esTactil: boolean): string | null => {
      const lista = cuerposProyectadosRef.current;
      let candidatoId: string | null = null;
      let mejorDistancia = Number.POSITIVE_INFINITY;

      // Recorremos del más cercano al más lejano para priorizar cuerpos en primer plano
      for (let i = lista.length - 1; i >= 0; i -= 1) {
        const { cuerpo, proy, radioPx } = lista[i];
        const radioCaptura = Math.max(esTactil ? 24 : 16, radioPx + 8);
        const dist = Math.hypot(xLogico - proy.x, yLogico - proy.y);
        if (dist <= radioCaptura && dist < mejorDistancia) {
          mejorDistancia = dist;
          candidatoId = cuerpo.id;
        }
      }
      return candidatoId;
    },
    []
  );

  const manejarPointerDown = (evento: EventoPunteroReact<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(evento.pointerId);
      } catch {
        // Algunos entornos sintéticos/jsdom no soportan setPointerCapture
      }
    }

    punterosRef.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });

    if (punterosRef.current.size === 1) {
      inicioArrastreRef.current = {
        pointerId: evento.pointerId,
        xInicial: evento.clientX,
        yInicial: evento.clientY,
        xPrev: evento.clientX,
        yPrev: evento.clientY,
        distanciaTotal: 0,
        esTactil: evento.pointerType !== 'mouse',
      };
      distanciaPellizcoPrevRef.current = null;
    } else if (punterosRef.current.size === 2) {
      const [p1, p2] = Array.from(punterosRef.current.values());
      distanciaPellizcoPrevRef.current = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      inicioArrastreRef.current = null;
    }
  };

  const manejarPointerMove = (evento: EventoPunteroReact<HTMLCanvasElement>) => {
    if (!punterosRef.current.has(evento.pointerId)) return;
    punterosRef.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });

    // Pellizco táctil (2 dedos -> zoom)
    if (punterosRef.current.size >= 2) {
      const [p1, p2] = Array.from(punterosRef.current.values());
      const distActual = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const distPrev = distanciaPellizcoPrevRef.current;
      if (distPrev !== null && distPrev > 8 && distActual > 8) {
        onInteraccionManual?.();
        deltaPendienteRef.current.factorZoom *= distActual / distPrev;
        programarAplicacionGesto();
      }
      distanciaPellizcoPrevRef.current = distActual;
      return;
    }

    // Arrastre con un puntero (rotación orbital 3D)
    const arrastre = inicioArrastreRef.current;
    if (!arrastre || arrastre.pointerId !== evento.pointerId) return;

    const dx = evento.clientX - arrastre.xPrev;
    const dy = evento.clientY - arrastre.yPrev;
    arrastre.xPrev = evento.clientX;
    arrastre.yPrev = evento.clientY;
    arrastre.distanciaTotal += Math.hypot(dx, dy);

    if (arrastre.distanciaTotal >= UMBRAL_TAP_PX) {
      onInteraccionManual?.();
      deltaPendienteRef.current.dRotZ += dx * SENSIBILIDAD_ROTACION_RAD_PX;
      deltaPendienteRef.current.dIncl -= dy * SENSIBILIDAD_ROTACION_RAD_PX;
      programarAplicacionGesto();
    }
  };

  const finalizarPuntero = (
    evento: EventoPunteroReact<HTMLCanvasElement>,
    evaluarTap: boolean
  ) => {
    const arrastre = inicioArrastreRef.current;
    punterosRef.current.delete(evento.pointerId);

    if (
      evaluarTap &&
      arrastre &&
      arrastre.pointerId === evento.pointerId &&
      arrastre.distanciaTotal < UMBRAL_TAP_PX
    ) {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const xLogico = evento.clientX - rect.left;
        const yLogico = evento.clientY - rect.top;
        const idEncontrado = buscarCuerpoEnPunto(xLogico, yLogico, arrastre.esTactil);
        if (idEncontrado) {
          onSeleccionarPlaneta(idEncontrado);
        }
      }
    }

    if (arrastre && arrastre.pointerId === evento.pointerId) {
      inicioArrastreRef.current = null;
    }
    if (punterosRef.current.size < 2) {
      distanciaPellizcoPrevRef.current = null;
    }
  };

  const manejarTecla = (evento: EventoTecladoReact<HTMLCanvasElement>) => {
    if (evento.key === 'ArrowLeft') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara((prev) => ({ ...prev, rotacionZRad: prev.rotacionZRad - 0.14 }));
    } else if (evento.key === 'ArrowRight') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara((prev) => ({ ...prev, rotacionZRad: prev.rotacionZRad + 0.14 }));
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara((prev) => ({
        ...prev,
        inclinacionRad: Math.max(INCLINACION_MIN_ORRERY, prev.inclinacionRad - 0.1),
      }));
    } else if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara((prev) => ({
        ...prev,
        inclinacionRad: Math.min(INCLINACION_MAX_ORRERY, prev.inclinacionRad + 0.1),
      }));
    } else if (evento.key === '+' || evento.key === '=') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara((prev) => ({
        ...prev,
        zoom: Math.min(ZOOM_MAX_ORRERY, Number((prev.zoom * 1.15).toFixed(3))),
      }));
    } else if (evento.key === '-') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara((prev) => ({
        ...prev,
        zoom: Math.max(ZOOM_MIN_ORRERY, Number((prev.zoom / 1.15).toFixed(3))),
      }));
    } else if (evento.key === '0') {
      evento.preventDefault();
      onInteraccionManual?.();
      onCambiarCamara({ ...CAMARA_ORRERY_INICIAL });
    }
  };

  const claseBordeLienzo =
    tema === 'rojo'
      ? 'border-red-900 bg-[#000000] hud-rojo'
      : tema === 'claro'
        ? 'border-slate-300 bg-slate-100 hud-claro'
        : 'border-[var(--borde-hud)] bg-[#020617] hud-oscuro';

  return (
    <div
      ref={contenedorRef}
      data-orrery-lienzo="true"
      className={`hud-esquinas overscroll-none relative w-full h-[300px] sm:h-[340px] rounded-2xl overflow-hidden border ${claseBordeLienzo}`}
    >
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="application"
        aria-label="Planetario Orrery 3D interactivo del Sistema Solar. Arrastra o usa las flechas para rotar, rueda o teclas más y menos para zoom y cero para centrar en el Sol."
        onPointerDown={manejarPointerDown}
        onPointerMove={manejarPointerMove}
        onPointerUp={(evento) => finalizarPuntero(evento, true)}
        onPointerCancel={(evento) => finalizarPuntero(evento, false)}
        onKeyDown={manejarTecla}
        className="foco-editorial lienzo-tactil-interactivo overscroll-none block w-full h-full touch-none cursor-grab active:cursor-grabbing select-none"
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-2 left-2.5 font-mono text-[10px] px-2 py-0.5 rounded-md border ${
          tema === 'rojo'
            ? 'bg-black/95 border-red-900 text-[#dc2626]'
            : 'barra-telemetria text-[var(--texto-secundario)]'
        }`}
      >
        Arrastra para orbitar · Zoom {camara.zoom.toFixed(1)}×
      </div>
    </div>
  );
}

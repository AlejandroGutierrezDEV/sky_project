import { useEffect, useRef } from 'react';
import type { TemaVisual } from '../types/astronomy';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';
import {
  calcularDprLienzoAdaptativo,
  obtenerEntradasPerfilGraficoDesdeEntorno,
} from '../utils/rendimientoMovil';

interface StarfieldBackgroundProps {
  tema: TemaVisual;
}

interface EstrellaFondo {
  x: number;
  y: number;
  radio: number;
  opacidadBase: number;
  velocidadParpadeo: number;
  fase: number;
  tinteOscuro: string;
}

interface EstrellaFugaz {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vida: number;
  vidaMax: number;
  longitud: number;
}

/** Paso de la micro-rejilla de coordenadas (alineado con la rejilla CSS de `src/index.css`). */
const PASO_RETICULA = 32;
/** Cada cuántos píxeles se marca una división mayor en la retícula. */
const PASO_RETICULA_MAYOR = 160;

function crearSemillaEstrellas(cantidad: number): EstrellaFondo[] {
  const tintes = ['#f8fafc', '#e0f2fe', '#bae6fd', '#fef3c7', '#e2e8f0'];
  const resultado: EstrellaFondo[] = [];
  let semilla = 1337;

  const siguiente = () => {
    semilla = (semilla * 16807) % 2147483647;
    return (semilla - 1) / 2147483646;
  };

  for (let i = 0; i < cantidad; i++) {
    const capa = i % 3;
    const radio = capa === 0 ? 0.6 + siguiente() * 0.5 : capa === 1 ? 0.9 + siguiente() * 0.7 : 1.3 + siguiente() * 0.8;
    resultado.push({
      x: siguiente(),
      y: siguiente(),
      radio,
      opacidadBase: capa === 0 ? 0.28 + siguiente() * 0.25 : capa === 1 ? 0.45 + siguiente() * 0.35 : 0.65 + siguiente() * 0.3,
      velocidadParpadeo: 0.4 + siguiente() * 1.4,
      fase: siguiente() * Math.PI * 2,
      tinteOscuro: tintes[Math.floor(siguiente() * tintes.length)],
    });
  }

  return resultado;
}

const ESTRELLAS_FONDO = crearSemillaEstrellas(125);

/** Marcas de retícula (reglas de coordenadas) a lo largo de los 4 bordes del lienzo. */
function trazarMarcasBorde(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  colorMenor: string,
  colorMayor: string
): void {
  const trazar = (mayor: boolean, color: string, largo: number) => {
    ctx.beginPath();
    for (let x = PASO_RETICULA; x < ancho; x += PASO_RETICULA) {
      if ((x % PASO_RETICULA_MAYOR === 0) !== mayor) continue;
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, largo);
      ctx.moveTo(x + 0.5, alto);
      ctx.lineTo(x + 0.5, alto - largo);
    }
    for (let y = PASO_RETICULA; y < alto; y += PASO_RETICULA) {
      if ((y % PASO_RETICULA_MAYOR === 0) !== mayor) continue;
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(largo, y + 0.5);
      ctx.moveTo(ancho, y + 0.5);
      ctx.lineTo(ancho - largo, y + 0.5);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  trazar(false, colorMenor, 4);
  trazar(true, colorMayor, 10);
}

function pintarNebulosa(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  centroX: number,
  centroY: number,
  radio: number,
  rgb: string,
  alfa: number
): void {
  const gradiente = ctx.createRadialGradient(centroX, centroY, 0, centroX, centroY, radio);
  gradiente.addColorStop(0, `rgba(${rgb}, ${alfa})`);
  gradiente.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradiente;
  ctx.fillRect(0, 0, ancho, alto);
}

/**
 * Capa estática del tema oscuro: abismo profundo (`#04070f`), nebulosidad ambiental de doble capa
 * (índigo orbital + cian eléctrico), retícula celeste sutil en perspectiva y reglas en los bordes.
 * Se pinta una sola vez por cambio de tamaño y se reutiliza en cada fotograma sin realocar memoria.
 */
function pintarBaseOscura(ctx: CanvasRenderingContext2D, ancho: number, alto: number): void {
  const fondo = ctx.createLinearGradient(0, 0, 0, alto);
  fondo.addColorStop(0, '#04070f');
  fondo.addColorStop(0.5, '#060c1a');
  fondo.addColorStop(1, '#04070f');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ancho, alto);

  const mayor = Math.max(ancho, alto);
  // Nebulosa índigo orbital (halo amplio + núcleo)
  pintarNebulosa(ctx, ancho, alto, ancho * 0.16, alto * 0.18, mayor * 0.56, '99, 102, 241', 0.085);
  pintarNebulosa(ctx, ancho, alto, ancho * 0.16, alto * 0.18, mayor * 0.24, '99, 102, 241', 0.055);
  // Nebulosa cian eléctrico (halo amplio + núcleo)
  pintarNebulosa(ctx, ancho, alto, ancho * 0.84, alto * 0.78, mayor * 0.52, '56, 189, 248', 0.06);
  pintarNebulosa(ctx, ancho, alto, ancho * 0.84, alto * 0.78, mayor * 0.22, '56, 189, 248', 0.04);

  // Retícula celeste sutil en perspectiva (arcos elípticos de altitud + meridianos orbitales)
  const centroX = ancho * 0.5;
  const centroY = alto * 0.52;
  const radioMax = Math.hypot(ancho, alto) * 0.55;

  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let r = PASO_RETICULA_MAYOR; r < radioMax; r += PASO_RETICULA_MAYOR) {
    ctx.moveTo(centroX + r, centroY);
    ctx.ellipse(centroX, centroY, r, r * 0.62, 0, 0, Math.PI * 2);
  }
  ctx.stroke();

  // Radios azimutales sutiles cada 30° en perspectiva
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.045)';
  ctx.beginPath();
  for (let grados = 0; grados < 180; grados += 30) {
    const rad = (grados * Math.PI) / 180;
    const dx = Math.cos(rad) * radioMax;
    const dy = Math.sin(rad) * radioMax * 0.62;
    ctx.moveTo(centroX - dx, centroY - dy);
    ctx.lineTo(centroX + dx, centroY + dy);
  }
  ctx.stroke();
  ctx.restore();

  trazarMarcasBorde(ctx, ancho, alto, 'rgba(125, 170, 230, 0.14)', 'rgba(56, 189, 248, 0.36)');
}

/**
 * Fondo técnico del tema claro: carta celeste / blueprint sobre alabastro con división mayor
 * de coordenadas, círculos de altura, radios de acimut y reglas cobalto en los bordes.
 * La micro-rejilla fina la aporta `src/index.css`, por eso aquí solo se traza la división mayor.
 */
function pintarBaseClara(ctx: CanvasRenderingContext2D, ancho: number, alto: number): void {
  const fondo = ctx.createLinearGradient(0, 0, 0, alto);
  fondo.addColorStop(0, '#dbeafe');
  fondo.addColorStop(1, '#dbeafe');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ancho, alto);

  const centroX = ancho / 2;
  const centroY = alto / 2;
  const diagonal = Math.hypot(ancho, alto) / 2;

  const luz = ctx.createRadialGradient(centroX, centroY, 0, centroX, centroY, diagonal);
  luz.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
  luz.addColorStop(1, 'rgba(219, 234, 254, 0)');
  ctx.fillStyle = luz;
  ctx.fillRect(0, 0, ancho, alto);

  // División mayor de la cuadrícula de coordenadas
  ctx.beginPath();
  for (let x = PASO_RETICULA_MAYOR; x < ancho; x += PASO_RETICULA_MAYOR) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, alto);
  }
  for (let y = PASO_RETICULA_MAYOR; y < alto; y += PASO_RETICULA_MAYOR) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(ancho, y + 0.5);
  }
  ctx.strokeStyle = 'rgba(29, 78, 216, 0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Círculos concéntricos de altura y radios de acimut cada 30° (carta celeste)
  ctx.beginPath();
  for (let r = PASO_RETICULA_MAYOR; r < diagonal; r += PASO_RETICULA_MAYOR) {
    ctx.moveTo(centroX + r, centroY);
    ctx.arc(centroX, centroY, r, 0, Math.PI * 2);
  }
  ctx.strokeStyle = 'rgba(3, 105, 161, 0.09)';
  ctx.stroke();

  ctx.beginPath();
  for (let grados = 0; grados < 180; grados += 30) {
    const angulo = (grados * Math.PI) / 180;
    ctx.moveTo(centroX - Math.cos(angulo) * diagonal, centroY - Math.sin(angulo) * diagonal);
    ctx.lineTo(centroX + Math.cos(angulo) * diagonal, centroY + Math.sin(angulo) * diagonal);
  }
  ctx.strokeStyle = 'rgba(3, 105, 161, 0.06)';
  ctx.stroke();

  trazarMarcasBorde(ctx, ancho, alto, 'rgba(29, 78, 216, 0.22)', 'rgba(29, 78, 216, 0.45)');
}

/** Negro absoluto con estrellas tenues en rojo oscuro: cero canales fuera del espectro rojo. */
function pintarBaseRoja(ctx: CanvasRenderingContext2D, ancho: number, alto: number): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, ancho, alto);

  for (let i = 0; i < 90; i++) {
    const est = ESTRELLAS_FONDO[i];
    const alpha = Math.min(0.25, est.opacidadBase * 0.28);
    ctx.beginPath();
    ctx.arc(est.x * ancho, est.y * alto, Math.min(est.radio, 1.3), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220, 38, 38, ${alpha.toFixed(3)})`;
    ctx.fill();
  }
}

export function StarfieldBackground({ tema }: Readonly<StarfieldBackgroundProps>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let mediaReduced: MediaQueryList | null = null;
    try {
      if (typeof window.matchMedia === 'function') {
        mediaReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      }
    } catch {
      mediaReduced = null;
    }
    let animacionId = 0;
    let dpr = 1;
    let ancho = window.innerWidth;
    let alto = window.innerHeight;
    let fugaz: EstrellaFugaz | null = null;
    let proximoFugazMs = 5500;
    // Capa estática precalculada del tema oscuro (se reconstruye solo al redimensionar)
    let capaFondo: HTMLCanvasElement | null = null;

    const reconstruirCapaFondo = () => {
      capaFondo = null;
      if (tema !== 'oscuro') return;
      const capa = document.createElement('canvas');
      capa.width = canvas.width;
      capa.height = canvas.height;
      const ctxCapa = capa.getContext('2d');
      if (!ctxCapa) return;
      ctxCapa.setTransform(dpr, 0, 0, dpr, 0, 0);
      pintarBaseOscura(ctxCapa, ancho, alto);
      capaFondo = capa;
    };

    const ajustarTamano = () => {
      ancho = Math.max(1, window.innerWidth);
      alto = Math.max(1, window.innerHeight);
      const resultadoDpr = calcularDprLienzoAdaptativo(
        ancho,
        alto,
        obtenerEntradasPerfilGraficoDesdeEntorno(2)
      );
      dpr = resultadoDpr.dprEfectivo;
      canvas.width = resultadoDpr.anchoBufferPx;
      canvas.height = resultadoDpr.altoBufferPx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      reconstruirCapaFondo();
    };

    const dibujarOscuro = (tiempoMs: number, deltaMs: number, reducirMovimiento: boolean) => {
      if (capaFondo) {
        ctx.drawImage(capaFondo, 0, 0, ancho, alto);
      } else {
        pintarBaseOscura(ctx, ancho, alto);
      }

      const seg = tiempoMs * 0.001;
      for (const est of ESTRELLAS_FONDO) {
        const parpadeo = reducirMovimiento
          ? 1
          : 0.72 + 0.28 * Math.sin(seg * est.velocidadParpadeo + est.fase);
        const alpha = Math.max(0.1, Math.min(1, est.opacidadBase * parpadeo));
        const px = est.x * ancho;
        const py = est.y * alto;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = est.tinteOscuro;
        ctx.beginPath();
        ctx.arc(px, py, est.radio, 0, Math.PI * 2);
        ctx.fill();

        // Destello suave de difracción de 4 puntas solo en estrellas de mayor magnitud
        if (est.radio >= 1.75) {
          const brazo = est.radio * (2.6 + parpadeo * 1.1);
          ctx.globalAlpha = alpha * 0.42;
          ctx.strokeStyle = est.tinteOscuro;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(px - brazo, py);
          ctx.lineTo(px + brazo, py);
          ctx.moveTo(px, py - brazo);
          ctx.lineTo(px, py + brazo);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Estrella fugaz muy ocasional y discreta
      if (!reducirMovimiento) {
        if (!fugaz && tiempoMs >= proximoFugazMs) {
          const inicioX = ancho * (0.2 + Math.random() * 0.65);
          const inicioY = alto * (0.05 + Math.random() * 0.35);
          fugaz = {
            x: inicioX,
            y: inicioY,
            vx: -0.42 - Math.random() * 0.22,
            vy: 0.22 + Math.random() * 0.14,
            vida: 0,
            vidaMax: 750 + Math.random() * 350,
            longitud: 65 + Math.random() * 45,
          };
          proximoFugazMs = tiempoMs + 8500 + Math.random() * 9000;
        }

        if (fugaz) {
          fugaz.vida += deltaMs;
          fugaz.x += fugaz.vx * deltaMs;
          fugaz.y += fugaz.vy * deltaMs;
          const progreso = fugaz.vida / fugaz.vidaMax;

          if (progreso >= 1) {
            fugaz = null;
          } else {
            const opacidad = Math.sin(progreso * Math.PI) * 0.55;
            const norm = Math.hypot(fugaz.vx, fugaz.vy) || 1;
            const colaX = fugaz.x - (fugaz.vx / norm) * fugaz.longitud;
            const colaY = fugaz.y - (fugaz.vy / norm) * fugaz.longitud;

            const gradFugaz = ctx.createLinearGradient(fugaz.x, fugaz.y, colaX, colaY);
            gradFugaz.addColorStop(0, `rgba(224, 242, 254, ${opacidad.toFixed(3)})`);
            gradFugaz.addColorStop(1, 'rgba(56, 189, 248, 0)');

            ctx.strokeStyle = gradFugaz;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(fugaz.x, fugaz.y);
            ctx.lineTo(colaX, colaY);
            ctx.stroke();
          }
        }
      }
    };

    const pintarEstatico = () => {
      if (tema === 'claro') pintarBaseClara(ctx, ancho, alto);
      else if (tema === 'rojo') pintarBaseRoja(ctx, ancho, alto);
      else dibujarOscuro(0, 0, true);
    };

    const detenerBucle = () => {
      if (animacionId) window.cancelAnimationFrame(animacionId);
      animacionId = 0;
    };

    // Solo el tema oscuro anima; con movimiento reducido o pestaña oculta se pausa para ahorrar batería.
    const iniciar = () => {
      detenerBucle();
      const reducirMovimiento = mediaReduced ? mediaReduced.matches : detectarMovimientoReducido();
      if (tema !== 'oscuro' || reducirMovimiento) {
        pintarEstatico();
        return;
      }
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      fugaz = null;
      let ultimoTiempo = performance.now();
      const bucle = (ahora: number) => {
        if (typeof document !== 'undefined' && document.hidden) {
          animacionId = 0;
          return;
        }
        const delta = Math.min(50, ahora - ultimoTiempo);
        ultimoTiempo = ahora;
        dibujarOscuro(ahora, delta, false);
        animacionId = window.requestAnimationFrame(bucle);
      };
      animacionId = window.requestAnimationFrame(bucle);
    };

    ajustarTamano();
    iniciar();

    const manejarResize = () => {
      ajustarTamano();
      if (!animacionId) pintarEstatico();
    };

    const manejarCambioMovimiento = () => iniciar();
    const manejarVisibilidad = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        detenerBucle();
      } else {
        iniciar();
      }
    };

    window.addEventListener('resize', manejarResize);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', manejarVisibilidad);
    }
    if (mediaReduced && typeof mediaReduced.addEventListener === 'function') {
      mediaReduced.addEventListener('change', manejarCambioMovimiento);
    }

    return () => {
      window.removeEventListener('resize', manejarResize);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', manejarVisibilidad);
      }
      if (mediaReduced && typeof mediaReduced.removeEventListener === 'function') {
        mediaReduced.removeEventListener('change', manejarCambioMovimiento);
      }
      detenerBucle();
      if (capaFondo) {
        capaFondo.width = 0;
        capaFondo.height = 0;
        capaFondo = null;
      }
    };
  }, [tema]);

  return (
    <div className="fixed inset-0 -z-10 pointer-events-none overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
}

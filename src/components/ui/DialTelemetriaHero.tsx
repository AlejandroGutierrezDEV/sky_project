import { useEffect, useRef } from 'react';
import { useSecuenciaCinetica } from '../../hooks/useSecuenciaCinetica';
import type { TemaVisual } from '../../types/astronomy';
import { TrazadoSvgAnimado } from './TrazadoSvgAnimado';

export interface DialTelemetriaHeroProps {
  /** Tema visual activo (en `'rojo'` usa exclusivamente `#000000`, `#450a0a`, `#991b1b` y `#dc2626`). */
  tema: TemaVisual;
  /** Clases adicionales para el contenedor decorativo. */
  className?: string;
  /** Activa el paralaje sutil al puntero mediante variables CSS sin re-renders (por defecto `true`). */
  activarParalaje?: boolean;
}

interface PaletaDialTelemetria {
  anilloPrincipal: string;
  anilloSecundario: string;
  acento: string;
  marcas: string;
  fondo: string;
  claseOpacidad: string;
}

interface MarcaRadialDial {
  indice: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  esCardinal: boolean;
}

const CENTRO_X = 490;
const CENTRO_Y = 110;
const RADIO_EXTERIOR = 96;
const RADIO_MEDIO = 66;
const RADIO_INTERIOR = 36;
const TOTAL_MARCAS_RADIALES = 24;
const AMPLITUD_PARALAJE_X_PX = 8;
const AMPLITUD_PARALAJE_Y_PX = 5;

/** Marcas radiales de ascensión/declinación precalculadas una sola vez en carga del módulo. */
const MARCAS_RADIALES_DIAL: readonly MarcaRadialDial[] = Array.from(
  { length: TOTAL_MARCAS_RADIALES },
  (_, indice) => {
    const anguloRad = (indice * (360 / TOTAL_MARCAS_RADIALES) * Math.PI) / 180;
    const esCardinal = indice % 6 === 0;
    const radioInicio = esCardinal ? RADIO_EXTERIOR - 11 : RADIO_EXTERIOR - 5;
    const radioFin = RADIO_EXTERIOR + (esCardinal ? 4 : 1);
    return {
      indice,
      x1: Number((CENTRO_X + Math.cos(anguloRad) * radioInicio).toFixed(2)),
      y1: Number((CENTRO_Y + Math.sin(anguloRad) * radioInicio).toFixed(2)),
      x2: Number((CENTRO_X + Math.cos(anguloRad) * radioFin).toFixed(2)),
      y2: Number((CENTRO_Y + Math.sin(anguloRad) * radioFin).toFixed(2)),
      esCardinal,
    };
  }
);

function obtenerPaletaDial(tema: TemaVisual): PaletaDialTelemetria {
  if (tema === 'rojo') {
    return {
      anilloPrincipal: '#991b1b',
      anilloSecundario: '#450a0a',
      acento: '#dc2626',
      marcas: '#991b1b',
      fondo: '#000000',
      claseOpacidad: 'opacity-45',
    };
  }
  if (tema === 'claro') {
    return {
      anilloPrincipal: '#0284c7',
      anilloSecundario: '#0369a1',
      acento: '#0ea5e9',
      marcas: '#475569',
      fondo: 'transparent',
      claseOpacidad: 'opacity-25',
    };
  }
  return {
    anilloPrincipal: '#38bdf8',
    anilloSecundario: '#7dd3fc',
    acento: '#38bdf8',
    marcas: '#94a3b8',
    fondo: 'transparent',
    claseOpacidad: 'opacity-30',
  };
}

/**
 * Fondo geométrico minimalista de telemetría orbital para la cabecera de `SeccionCielo`.
 * Compuesto por anillos orbitales trazados con `TrazadoSvgAnimado`, marcas radiales de
 * ascensión/declinación y respuesta sutil de paralaje mediante `--dial-x`/`--dial-y`
 * sin provocar re-renders en React. Estrictamente `aria-hidden="true"` y `pointer-events-none`.
 */
export function DialTelemetriaHero({
  tema,
  className = '',
  activarParalaje = true,
}: Readonly<DialTelemetriaHeroProps>) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const capaRef = useRef<HTMLDivElement | null>(null);
  const { activa, movimientoReducido } = useSecuenciaCinetica(contenedorRef, {
    inmediata: true,
  });

  useEffect(() => {
    const capa = capaRef.current;
    if (!activarParalaje || movimientoReducido) {
      if (capa) {
        capa.style.setProperty('--dial-x', '0px');
        capa.style.setProperty('--dial-y', '0px');
      }
      return undefined;
    }

    const contenedor = contenedorRef.current;
    const padre = contenedor?.parentElement;
    if (!padre || !capa) {
      return undefined;
    }

    const manejarMovimiento = (evento: PointerEvent) => {
      if (evento.pointerType !== 'mouse') return;
      const rect = padre.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const normalizadoX = (evento.clientX - rect.left) / rect.width - 0.5;
      const normalizadoY = (evento.clientY - rect.top) / rect.height - 0.5;
      const dx = Math.max(-1, Math.min(1, normalizadoX * 2)) * AMPLITUD_PARALAJE_X_PX;
      const dy = Math.max(-1, Math.min(1, normalizadoY * 2)) * AMPLITUD_PARALAJE_Y_PX;

      capa.style.setProperty('--dial-x', `${dx.toFixed(1)}px`);
      capa.style.setProperty('--dial-y', `${dy.toFixed(1)}px`);
    };

    const restablecerParalaje = () => {
      capa.style.setProperty('--dial-x', '0px');
      capa.style.setProperty('--dial-y', '0px');
    };

    padre.addEventListener('pointermove', manejarMovimiento, { passive: true });
    padre.addEventListener('pointerleave', restablecerParalaje, { passive: true });

    return () => {
      padre.removeEventListener('pointermove', manejarMovimiento);
      padre.removeEventListener('pointerleave', restablecerParalaje);
    };
  }, [activarParalaje, movimientoReducido]);

  const paleta = obtenerPaletaDial(tema);

  return (
    <div
      ref={contenedorRef}
      aria-hidden="true"
      data-dial-telemetria="hero"
      data-tema-dial={tema}
      style={tema === 'rojo' ? { backgroundColor: paleta.fondo } : undefined}
      className={`dial-telemetria-fondo pointer-events-none select-none no-imprimir print:hidden ${className}`.trim()}
    >
      <div
        ref={capaRef}
        className={`dial-telemetria-capa w-full h-full ${paleta.claseOpacidad}`}
      >
        <svg
          viewBox="0 0 640 220"
          preserveAspectRatio="xMaxYMid slice"
          className="w-full h-full"
          aria-hidden="true"
          focusable="false"
        >
          {/* Ejes de calibración ascensión/declinación */}
          <TrazadoSvgAnimado
            forma="line"
            x1={356}
            y1={CENTRO_Y}
            x2={624}
            y2={CENTRO_Y}
            stroke={paleta.anilloSecundario}
            strokeWidth={0.75}
            strokeOpacity={0.65}
            retrasoMs={40}
            duracionMs={640}
            activo={activa}
            movimientoReducido={movimientoReducido}
          />
          <TrazadoSvgAnimado
            forma="line"
            x1={CENTRO_X}
            y1={8}
            x2={CENTRO_X}
            y2={212}
            stroke={paleta.anilloSecundario}
            strokeWidth={0.75}
            strokeOpacity={0.65}
            retrasoMs={90}
            duracionMs={640}
            activo={activa}
            movimientoReducido={movimientoReducido}
          />

          {/* Tres anillos orbitales concéntricos */}
          <TrazadoSvgAnimado
            forma="circle"
            cx={CENTRO_X}
            cy={CENTRO_Y}
            r={RADIO_EXTERIOR}
            stroke={paleta.anilloPrincipal}
            strokeWidth={1}
            strokeOpacity={0.78}
            retrasoMs={60}
            duracionMs={860}
            activo={activa}
            movimientoReducido={movimientoReducido}
          />
          <TrazadoSvgAnimado
            forma="circle"
            cx={CENTRO_X}
            cy={CENTRO_Y}
            r={RADIO_MEDIO}
            stroke={paleta.acento}
            strokeWidth={0.9}
            strokeOpacity={0.65}
            retrasoMs={160}
            duracionMs={780}
            activo={activa}
            movimientoReducido={movimientoReducido}
          />
          <TrazadoSvgAnimado
            forma="circle"
            cx={CENTRO_X}
            cy={CENTRO_Y}
            r={RADIO_INTERIOR}
            stroke={paleta.anilloSecundario}
            strokeWidth={0.85}
            strokeOpacity={0.7}
            retrasoMs={240}
            duracionMs={680}
            activo={activa}
            movimientoReducido={movimientoReducido}
          />

          {/* Arco elíptico de trayectoria meridiana */}
          <TrazadoSvgAnimado
            forma="path"
            d="M 320 198 Q 455 18 628 76"
            stroke={paleta.acento}
            strokeWidth={0.9}
            strokeOpacity={0.55}
            retrasoMs={200}
            duracionMs={900}
            activo={activa}
            movimientoReducido={movimientoReducido}
          />

          {/* Marcas radiales finas cada 15° (cardinales cada 90°) */}
          <g stroke={paleta.marcas} strokeLinecap="round" aria-hidden="true">
            {MARCAS_RADIALES_DIAL.map((marca) => (
              <line
                key={marca.indice}
                x1={marca.x1}
                y1={marca.y1}
                x2={marca.x2}
                y2={marca.y2}
                strokeWidth={marca.esCardinal ? 1.15 : 0.7}
                strokeOpacity={marca.esCardinal ? 0.85 : 0.45}
              />
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
}

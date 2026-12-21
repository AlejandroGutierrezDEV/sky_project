import type { CSSProperties } from 'react';
import { detectarMovimientoReducido } from '../../utils/movimientoCinetico';

type EstiloConVariablesCss = CSSProperties & Record<`--${string}`, string>;

interface BaseTrazadoSvgAnimadoProps {
  /** Controla si el trazo debe mostrarse dibujado (`true`) o retraído (`false`). Por defecto `true`. */
  activo?: boolean;
  /** Retraso en milisegundos antes de iniciar el dibujo del trazo (por defecto 0). */
  retrasoMs?: number;
  /** Duración del dibujo del trazo en milisegundos (por defecto 760). */
  duracionMs?: number;
  /** Marca el elemento como decorativo (`aria-hidden="true"`). Por defecto `true`. */
  decorativo?: boolean;
  /** Override explícito del atributo `aria-hidden`. */
  'aria-hidden'?: boolean;
  /** Override opcional para el estado de movimiento reducido. */
  movimientoReducido?: boolean;
  className?: string;
  stroke?: string;
  strokeWidth?: number | string;
  strokeOpacity?: number | string;
  strokeLinecap?: 'butt' | 'round' | 'square' | 'inherit';
  strokeLinejoin?: 'miter' | 'round' | 'bevel' | 'inherit';
  fill?: string;
  /** Identificador semántico opcional para depuración y pruebas (`data-trazo`). */
  dataTrazo?: string;
  style?: CSSProperties;
}

export type TrazadoSvgAnimadoProps =
  | (BaseTrazadoSvgAnimadoProps & {
      forma: 'path';
      d: string;
    })
  | (BaseTrazadoSvgAnimadoProps & {
      forma: 'circle';
      cx: number | string;
      cy: number | string;
      r: number | string;
    })
  | (BaseTrazadoSvgAnimadoProps & {
      forma: 'line';
      x1: number | string;
      y1: number | string;
      x2: number | string;
      y2: number | string;
    });

/**
 * Primitivo SVG reutilizable que dibuja progresivamente trazos (`path`, `circle` o `line`)
 * usando `pathLength={1}`, `strokeDasharray="1"` y `strokeDashoffset` transicionado de `1` a `0`.
 * Respeta `prefers-reduced-motion: reduce` renderizando `strokeDashoffset={0}` de inmediato.
 */
export function TrazadoSvgAnimado(props: Readonly<TrazadoSvgAnimadoProps>) {
  const {
    activo = true,
    retrasoMs = 0,
    duracionMs = 760,
    decorativo = true,
    'aria-hidden': ariaHiddenProp,
    movimientoReducido: movimientoReducidoProp,
    className = '',
    stroke = 'currentColor',
    strokeWidth = 1,
    strokeOpacity,
    strokeLinecap = 'round',
    strokeLinejoin,
    fill = 'none',
    dataTrazo,
    style,
  } = props;

  const reducirMovimiento = movimientoReducidoProp ?? detectarMovimientoReducido();
  const retrasoSeguro = Number.isFinite(retrasoMs) ? Math.max(0, Math.round(retrasoMs)) : 0;
  const duracionSegura = Number.isFinite(duracionMs) ? Math.max(0, Math.round(duracionMs)) : 760;

  const estaDibujado = reducirMovimiento || activo;
  const ariaHidden = ariaHiddenProp ?? (decorativo ? true : undefined);

  const clasesCombinadas = [
    'trazo-svg-animado',
    !reducirMovimiento && activo ? 'trazo-svg-animado-activo' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const estiloCombinado: EstiloConVariablesCss = {
    ...style,
    '--retraso-trazo': `${retrasoSeguro}ms`,
    '--duracion-trazo': `${duracionSegura}ms`,
  };

  const atributosComunes = {
    pathLength: 1,
    strokeDasharray: '1',
    strokeDashoffset: estaDibujado ? 0 : 1,
    stroke,
    strokeWidth,
    strokeOpacity,
    strokeLinecap,
    strokeLinejoin,
    fill,
    className: clasesCombinadas,
    style: estiloCombinado,
    'aria-hidden': ariaHidden,
    'data-movimiento-reducido': reducirMovimiento ? 'true' : undefined,
    'data-trazo-activo': estaDibujado ? 'true' : 'false',
    'data-trazo': dataTrazo,
  } as const;

  if (props.forma === 'circle') {
    return <circle cx={props.cx} cy={props.cy} r={props.r} {...atributosComunes} />;
  }

  if (props.forma === 'line') {
    return (
      <line
        x1={props.x1}
        y1={props.y1}
        x2={props.x2}
        y2={props.y2}
        {...atributosComunes}
      />
    );
  }

  return <path d={props.d} {...atributosComunes} />;
}

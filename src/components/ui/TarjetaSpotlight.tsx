import type { ElementType, PointerEvent as EventoPunteroReact, ReactNode } from 'react';

export interface TarjetaSpotlightProps {
  /** Etiqueta semántica del contenedor (por defecto 'div'). */
  como?: ElementType;
  /** Contenido interno de la tarjeta. */
  children: ReactNode;
  /** Clases adicionales de Tailwind. */
  className?: string;
  /** Activa el trazo luminoso lento en el borde (solo para 1 elemento destacado por vista). */
  conHazBorde?: boolean;
  /** Desactiva el halo radial al pasar el cursor (útil en tarjetas meramente informativas). */
  desactivarSpotlight?: boolean;
  /** Etiqueta accesible opcional para contenedores semánticos (`section`, `article`, etc.). */
  'aria-label'?: string;
  /** Referencia al identificador de encabezado accesible opcional. */
  'aria-labelledby'?: string;
}

function prefiereMovimientoReducido(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Contenedor minimalista con halo radial de puntero (actualizado directamente vía
 * variables CSS sin provocar re-renders en React) y haz perimetral opcional.
 */
export function TarjetaSpotlight({
  como = 'div',
  children,
  className = '',
  conHazBorde = false,
  desactivarSpotlight = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
}: Readonly<TarjetaSpotlightProps>) {
  const Etiqueta = como;

  const manejarMovimientoPuntero = (evento: EventoPunteroReact<HTMLElement>) => {
    if (desactivarSpotlight || evento.pointerType !== 'mouse' || prefiereMovimientoReducido()) {
      return;
    }
    const elemento = evento.currentTarget;
    const rect = elemento.getBoundingClientRect();
    const x = evento.clientX - rect.left;
    const y = evento.clientY - rect.top;
    elemento.style.setProperty('--spotlight-x', `${x}px`);
    elemento.style.setProperty('--spotlight-y', `${y}px`);
  };

  const clasesCombinadas = [
    'tarjeta-spotlight',
    conHazBorde ? 'haz-borde-activo' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Etiqueta
      data-spotlight={desactivarSpotlight ? 'inactivo' : 'activo'}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      onPointerMove={desactivarSpotlight ? undefined : manejarMovimientoPuntero}
      className={clasesCombinadas}
    >
      {children}
    </Etiqueta>
  );
}

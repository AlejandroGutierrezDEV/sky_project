import { detectarMovimientoReducido } from '../../utils/movimientoCinetico';
import { TrazadoSvgAnimado } from './TrazadoSvgAnimado';

export interface CargadorDiferidoProps {
  /** Texto técnico breve accesible que describe el módulo en carga */
  etiqueta?: string;
  /** Cuando es `true`, se muestra como superposición modal centrada */
  modal?: boolean;
}

/**
 * Fallback orbital minimalista para límites `<Suspense>` de vistas y modales diferidos.
 * Usa exclusivamente tokens CSS por tema (`oscuro`, `claro`, `rojo`) y degrada
 * a un trazo estático inmediato cuando `prefers-reduced-motion: reduce` está activo.
 */
export function CargadorDiferido({
  etiqueta = 'Calibrando instrumento…',
  modal = false,
}: Readonly<CargadorDiferidoProps>) {
  const movimientoReducido = detectarMovimientoReducido();

  const contenido = (
    <div
      role="status"
      aria-live="polite"
      className="superficie-hud rounded-2xl px-4 py-3 inline-flex items-center gap-3 text-xs text-[var(--texto-principal)]"
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        aria-hidden="true"
        data-indicador-orbital="svg"
        data-movimiento-reducido={movimientoReducido ? 'true' : 'false'}
        className="w-6 h-6 shrink-0 text-[var(--acento-principal)]"
      >
        <circle
          cx="12"
          cy="12"
          r="9"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <TrazadoSvgAnimado
          forma="circle"
          cx={12}
          cy={12}
          r={9}
          stroke="currentColor"
          strokeWidth={1.35}
          strokeOpacity={0.85}
          duracionMs={900}
          movimientoReducido={movimientoReducido}
          dataTrazo="orbita-cargador"
        />
        <circle cx="12" cy="12" r="2.2" fill="currentColor" opacity="0.9" />
        <g
          data-satelite-orbital="true"
          className={movimientoReducido ? '' : 'cargador-orbital-giro'}
        >
          <circle cx="12" cy="3" r="1.75" fill="currentColor" />
        </g>
      </svg>
      <span className="etiqueta-telemetria text-[11px] text-[var(--texto-secundario)]">
        {etiqueta}
      </span>
    </div>
  );

  if (modal) {
    return (
      <div className="no-imprimir fixed inset-0 z-[60] grid place-items-center p-4 bg-black/70">
        {contenido}
      </div>
    );
  }

  return <div className="flex-1 min-h-36 grid place-items-center p-4">{contenido}</div>;
}

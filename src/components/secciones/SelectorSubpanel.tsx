import { useId, useRef, type KeyboardEvent as EventoTecladoReact } from 'react';
import type { LucideIcon } from 'lucide-react';
import { calcularIndicePestanaDestino } from '../../utils/navegacion';

export interface OpcionSubpanel<T extends string> {
  id: T;
  etiqueta: string;
  Icono: LucideIcon;
  insignia?: string | number | null;
}

export interface SelectorSubpanelProps<T extends string> {
  etiquetaAria: string;
  opciones: readonly OpcionSubpanel<T>[];
  activo: T;
  onCambiar: (valor: T) => void;
  idPanelDestino?: string;
}

/**
 * Selector segmentado accesible (`role="tablist"`) con navegación por teclado
 * (roving tabindex), áreas táctiles mínimas de 44 px en móvil y compatibilidad
 * estricta con los tres temas (`oscuro`, `claro`, `rojo`) mediante tokens CSS.
 */
export function SelectorSubpanel<T extends string>({
  etiquetaAria,
  opciones,
  activo,
  onCambiar,
  idPanelDestino,
}: Readonly<SelectorSubpanelProps<T>>) {
  const prefijoId = useId();
  const refsBotones = useRef<(HTMLButtonElement | null)[]>([]);

  const manejarTecla = (evento: EventoTecladoReact<HTMLButtonElement>, indice: number) => {
    const destino = calcularIndicePestanaDestino(evento.key, indice, opciones.length);
    if (destino === null) return;
    evento.preventDefault();
    const opcionDestino = opciones[destino];
    if (!opcionDestino) return;
    onCambiar(opcionDestino.id);
    refsBotones.current[destino]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={etiquetaAria}
      className="control-segmentado-hud flex items-center gap-1 p-1 rounded-xl shrink-0 max-w-full overflow-x-auto ocultar-scrollbar"
    >
      {opciones.map(({ id, etiqueta, Icono, insignia }, indice) => {
        const seleccionado = activo === id;
        return (
          <button
            key={id}
            ref={(nodo) => {
              refsBotones.current[indice] = nodo;
            }}
            id={`${prefijoId}-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={seleccionado}
            aria-controls={idPanelDestino}
            tabIndex={seleccionado ? 0 : -1}
            onClick={() => onCambiar(id)}
            onKeyDown={(evento) => manejarTecla(evento, indice)}
            className={`relative shrink-0 sm:flex-1 sm:min-w-0 inline-flex items-center justify-center gap-2 min-h-11 lg:min-h-9 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${
              seleccionado
                ? 'segmento-hud-activo font-semibold'
                : 'segmento-hud-inactivo text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]'
            }`}
          >
            <Icono
              className={`w-3.5 h-3.5 shrink-0 transition-colors duration-200 motion-reduce:transition-none ${
                seleccionado ? 'text-[var(--acento-texto)]' : 'opacity-75'
              }`}
              aria-hidden="true"
            />
            <span className="sm:truncate">{etiqueta}</span>
            {insignia !== undefined && insignia !== null && insignia !== '' && (
              <span
                aria-hidden="true"
                className={`dato-tabular shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none border ${
                  seleccionado
                    ? 'border-[var(--borde-activo)] bg-[var(--superficie-panel)]/70 text-[var(--acento-texto)]'
                    : 'border-[var(--borde-sutil)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                }`}
              >
                {insignia}
              </span>
            )}
            {seleccionado && (
              <span
                aria-hidden="true"
                className="indicador-hud inset-x-3 bottom-0.5"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

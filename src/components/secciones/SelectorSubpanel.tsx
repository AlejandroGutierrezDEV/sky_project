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
      className="panel-observatorio borde-fino flex items-center gap-1 p-1 rounded-xl shrink-0"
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
            className={`flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 min-h-11 lg:min-h-8 px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
              seleccionado
                ? 'bg-[var(--superficie-elevada)] text-[var(--texto-principal)] shadow-[inset_0_0_0_1px_var(--borde-activo)]'
                : 'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:bg-[var(--superficie-elevada)]/60'
            }`}
          >
            <Icono
              className={`w-3.5 h-3.5 shrink-0 ${
                seleccionado ? 'text-[var(--acento-texto)]' : ''
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{etiqueta}</span>
            {insignia !== undefined && insignia !== null && insignia !== '' && (
              <span
                aria-hidden="true"
                className="dato-tabular shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none bg-[var(--acento-suave)] text-[var(--acento-texto)]"
              >
                {insignia}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

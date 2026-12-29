import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as EventoTecladoReact,
  type ReactNode,
} from 'react';
import { calcularIndicePestanaDestino } from '../../utils/navegacion';

export interface OpcionPestanaDeslizante<T extends string> {
  id: T;
  etiqueta: string;
  icono?: ReactNode;
  ariaLabel?: string;
  /** Insignia numérica o de texto breve opcional. */
  insignia?: string | number | null;
}

export interface PestanaDeslizanteProps<T extends string> {
  opciones: ReadonlyArray<OpcionPestanaDeslizante<T>>;
  valorActivo: T;
  onChange: (nuevoValor: T) => void;
  ariaLabel: string;
  className?: string;
  /** Identificador del `tabpanel` controlado por estas pestañas (para `aria-controls`). */
  idPanelDestino?: string;
  /** Mantiene el área táctil de 44 px (`min-h-11`) también en escritorio (sin compactar a `lg:min-h-9`). */
  alturaTactilCompleta?: boolean;
  /** Callback ref opcional para observar el contenedor desplazable `tablist`. */
  onRefContenedor?: (nodo: HTMLDivElement | null) => void;
  /** Indicador opcional de contenido oculto por desplazar a la izquierda. */
  dataDesbordeIzq?: boolean;
  /** Indicador opcional de contenido oculto por desplazar a la derecha. */
  dataDesbordeDer?: boolean;
}

interface GeometriaPildora {
  desplazamientoX: number;
  ancho: number;
  visible: boolean;
}

const GEOMETRIA_INICIAL: GeometriaPildora = {
  desplazamientoX: 0,
  ancho: 0,
  visible: false,
};

/**
 * Control segmentado accesible (`role="tablist"`) con píldora indicadora deslizante
 * medida mediante `ResizeObserver` / `getBoundingClientRect` y animada solo con
 * `transform: translateX(...)` y `width`.
 */
export function PestanaDeslizante<T extends string>({
  opciones,
  valorActivo,
  onChange,
  ariaLabel,
  className = '',
  idPanelDestino,
  alturaTactilCompleta = false,
  onRefContenedor,
  dataDesbordeIzq,
  dataDesbordeDer,
}: Readonly<PestanaDeslizanteProps<T>>) {
  const prefijoId = useId();
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const refsBotones = useRef<(HTMLButtonElement | null)[]>([]);
  const [geometria, setGeometria] = useState<GeometriaPildora>(GEOMETRIA_INICIAL);

  const medirPildoraActiva = useCallback(() => {
    const contenedor = contenedorRef.current;
    const indiceActivo = opciones.findIndex((opcion) => opcion.id === valorActivo);
    const botonActivo = indiceActivo >= 0 ? refsBotones.current[indiceActivo] : null;
    if (!contenedor || !botonActivo) {
      setGeometria((previo) => (previo.visible ? GEOMETRIA_INICIAL : previo));
      return;
    }

    const rectContenedor = contenedor.getBoundingClientRect();
    const rectBoton = botonActivo.getBoundingClientRect();
    const ancho = rectBoton.width;
    const desplazamientoX = rectBoton.left - rectContenedor.left + contenedor.scrollLeft;

    if (ancho <= 0) {
      setGeometria((previo) => (previo.visible ? GEOMETRIA_INICIAL : previo));
      return;
    }

    setGeometria((previo) => {
      if (
        previo.visible &&
        Math.abs(previo.desplazamientoX - desplazamientoX) < 0.5 &&
        Math.abs(previo.ancho - ancho) < 0.5
      ) {
        return previo;
      }
      return { desplazamientoX, ancho, visible: true };
    });
  }, [opciones, valorActivo]);

  useLayoutEffect(() => {
    medirPildoraActiva();
  }, [medirPildoraActiva]);

  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor) return undefined;

    if (typeof ResizeObserver !== 'undefined') {
      const observador = new ResizeObserver(() => {
        medirPildoraActiva();
      });
      observador.observe(contenedor);
      refsBotones.current.forEach((boton) => {
        if (boton) observador.observe(boton);
      });
      return () => {
        observador.disconnect();
      };
    }

    window.addEventListener('resize', medirPildoraActiva);
    return () => {
      window.removeEventListener('resize', medirPildoraActiva);
    };
  }, [medirPildoraActiva, opciones.length]);

  const manejarTecla = (evento: EventoTecladoReact<HTMLButtonElement>, indice: number) => {
    const destino = calcularIndicePestanaDestino(evento.key, indice, opciones.length);
    if (destino === null) return;
    evento.preventDefault();
    const opcionDestino = opciones[destino];
    if (!opcionDestino) return;
    onChange(opcionDestino.id);
    refsBotones.current[destino]?.focus();
  };

  return (
    <div
      ref={(nodo) => {
        contenedorRef.current = nodo;
        onRefContenedor?.(nodo);
      }}
      role="tablist"
      aria-label={ariaLabel}
      data-desborde-izq={
        dataDesbordeIzq !== undefined ? (dataDesbordeIzq ? 'true' : 'false') : undefined
      }
      data-desborde-der={
        dataDesbordeDer !== undefined ? (dataDesbordeDer ? 'true' : 'false') : undefined
      }
      className={`control-segmentado-hud scroll-horizontal-tactil relative flex items-center gap-1 p-1 scroll-px-3 rounded-xl shrink-0 min-w-0 max-w-full overflow-x-auto ocultar-scrollbar ${className}`.trim()}
    >
      <span
        aria-hidden="true"
        data-pildora-deslizante="true"
        className="pildora-deslizante"
        style={{
          transform: `translateX(${geometria.desplazamientoX}px)`,
          width: `${geometria.ancho}px`,
          opacity: geometria.visible ? 1 : 0,
        }}
      />

      {opciones.map(({ id, etiqueta, icono, ariaLabel: etiquetaBoton, insignia }, indice) => {
        const seleccionado = valorActivo === id;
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
            aria-label={etiquetaBoton}
            tabIndex={seleccionado ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(evento) => manejarTecla(evento, indice)}
            className={`foco-editorial-interno relative z-10 shrink-0 sm:flex-1 sm:min-w-0 inline-flex items-center justify-center gap-2 min-h-11 ${alturaTactilCompleta ? '' : 'lg:min-h-9'} px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${
              seleccionado
                ? 'text-[var(--texto-principal)] font-semibold'
                : 'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]'
            }`}
          >
            {icono && (
              <span
                aria-hidden="true"
                className={`inline-flex shrink-0 transition-colors duration-200 motion-reduce:transition-none ${
                  seleccionado ? 'text-[var(--acento-texto)]' : 'opacity-75'
                }`}
              >
                {icono}
              </span>
            )}
            <span className="sm:truncate">{etiqueta}</span>
            {insignia !== undefined && insignia !== null && insignia !== '' && (
              <span
                aria-hidden="true"
                className={`dato-tabular shrink-0 whitespace-nowrap px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none border ${
                  seleccionado
                    ? 'border-[var(--borde-activo)] bg-[var(--superficie-panel)]/70 text-[var(--acento-texto)]'
                    : 'border-[var(--borde-sutil)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                }`}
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

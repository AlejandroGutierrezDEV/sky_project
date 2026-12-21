import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  useRef,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from 'react';
import { useSecuenciaCinetica } from '../../hooks/useSecuenciaCinetica';
import {
  calcularRetrasoEscalonado,
  calcularRetrasoRadial,
  MAXIMO_ESCALONADO_DEFECTO_MS,
  PASO_ESCALONADO_DEFECTO_MS,
} from '../../utils/movimientoCinetico';

type EstiloConVariablesCss = CSSProperties & Record<`--${string}`, string>;

interface PropsElementoEscalonado {
  className?: string;
  style?: CSSProperties;
  'data-retraso-cinetico'?: string;
  'data-movimiento-reducido'?: string;
}

export interface RejillaEscalonadaProps {
  /** Etiqueta semántica del contenedor (por defecto `'div'`). */
  como?: ElementType;
  /** Estrategia de escalonado: lineal (por índice) o radial (desde el centro de la rejilla). */
  modo?: 'lineal' | 'radial';
  /** Retraso base entre elementos en milisegundos (por defecto 45 ms). */
  pasoMs?: number;
  /** Retraso máximo acotado en milisegundos (por defecto 360 ms). */
  maximoMs?: number;
  /** Desfase inicial antes del primer elemento en milisegundos (solo modo lineal, por defecto 0). */
  inicioMs?: number;
  /** Número de columnas para modo radial (por defecto 2). */
  totalColumnas?: number;
  /** Número de filas para modo radial (si se omite se deduce de los hijos y `totalColumnas`). */
  totalFilas?: number;
  /** Módulo opcional para acotar índices en listas paginadas largas (p. ej. `12`). */
  moduloIndice?: number;
  /** Si es true, activa la entrada sin esperar a IntersectionObserver. */
  inmediata?: boolean;
  /** Umbral de intersección (0..1) para disparar la entrada en viewport. */
  umbral?: number;
  /** Clases adicionales del contenedor. */
  className?: string;
  /** Clases adicionales aplicadas a cada elemento hijo escalonado. */
  claseElemento?: string;
  /** Etiqueta accesible opcional para el contenedor. */
  'aria-label'?: string;
  /** Referencia al encabezado accesible del contenedor. */
  'aria-labelledby'?: string;
  children: ReactNode;
}

/**
 * Envuelve colecciones o tarjetas de UI aplicando retrasos escalonados mediante
 * la variable CSS `--retraso-cinetico`, sin re-renders por fotograma y con
 * degradación inmediata a visible en `prefers-reduced-motion: reduce` o jsdom.
 */
export function RejillaEscalonada({
  como = 'div',
  modo = 'lineal',
  pasoMs = PASO_ESCALONADO_DEFECTO_MS,
  maximoMs = MAXIMO_ESCALONADO_DEFECTO_MS,
  inicioMs = 0,
  totalColumnas = 2,
  totalFilas,
  moduloIndice,
  inmediata = false,
  umbral,
  className = '',
  claseElemento = '',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby,
  children,
}: Readonly<RejillaEscalonadaProps>) {
  const contenedorRef = useRef<HTMLElement | null>(null);
  const { activa, movimientoReducido } = useSecuenciaCinetica(contenedorRef, {
    inmediata,
    umbral,
  });

  const Etiqueta = como;
  const hijos = Children.toArray(children);
  const columnasSeguras = Number.isFinite(totalColumnas)
    ? Math.max(1, Math.floor(totalColumnas))
    : 1;
  const filasCalculadas =
    totalFilas !== undefined && Number.isFinite(totalFilas)
      ? Math.max(1, Math.floor(totalFilas))
      : Math.max(1, Math.ceil(hijos.length / columnasSeguras));
  const moduloSeguro =
    moduloIndice !== undefined && Number.isFinite(moduloIndice) && moduloIndice >= 1
      ? Math.floor(moduloIndice)
      : null;

  const claseEstadoElemento = [
    'entrada-cinetica',
    activa || movimientoReducido ? 'entrada-cinetica-activa' : '',
    claseElemento,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Etiqueta
      ref={contenedorRef}
      data-rejilla-escalonada={modo}
      data-cinetica-activa={activa || movimientoReducido ? 'true' : 'false'}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      className={className}
    >
      {hijos.map((hijo, indiceOriginal) => {
        const indiceEfectivo = moduloSeguro ? indiceOriginal % moduloSeguro : indiceOriginal;
        const retrasoMs = movimientoReducido
          ? 0
          : modo === 'radial'
            ? calcularRetrasoRadial({
                indice: indiceEfectivo,
                totalColumnas: columnasSeguras,
                totalFilas: filasCalculadas,
                pasoMs,
                maximoMs,
              })
            : calcularRetrasoEscalonado({
                indice: indiceEfectivo,
                pasoMs,
                maximoMs,
                inicioMs,
              });

        const valorRetrasoCss = `${retrasoMs}ms`;

        if (isValidElement<PropsElementoEscalonado>(hijo) && hijo.type !== Fragment) {
          const estiloCombinado: EstiloConVariablesCss = {
            ...hijo.props.style,
            '--retraso-cinetico': valorRetrasoCss,
          };
          const claseCombinada = [hijo.props.className, claseEstadoElemento]
            .filter(Boolean)
            .join(' ');

          return cloneElement(hijo, {
            className: claseCombinada,
            style: estiloCombinado,
            'data-retraso-cinetico': valorRetrasoCss,
            'data-movimiento-reducido': movimientoReducido ? 'true' : undefined,
          });
        }

        const estiloEnvoltorio: EstiloConVariablesCss = {
          '--retraso-cinetico': valorRetrasoCss,
        };

        return (
          <div
            key={`escalonado-${indiceOriginal}`}
            className={claseEstadoElemento}
            style={estiloEnvoltorio}
            data-retraso-cinetico={valorRetrasoCss}
            data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
          >
            {hijo}
          </div>
        );
      })}
    </Etiqueta>
  );
}

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { BookOpen, HelpCircle, X } from 'lucide-react';
import {
  ETIQUETAS_CATEGORIA_GLOSARIO,
  obtenerTerminoGlosario,
} from '../../data/glosarioAstronomico';

export interface AyudaGlosarioProps {
  /** ID exacto existente en GLOSARIO_ASTRONOMICO */
  terminoId: string;
  /** Etiqueta accesible opcional si se desea contextualizar más el botón */
  etiquetaAria?: string;
  /** Alineación preferida de la tarjeta flotante para evitar recortes laterales */
  alineacion?: 'inicio' | 'centro' | 'fin';
  /** Clase opcional para ajuste fino de espaciado */
  className?: string;
  /** Callback opcional para ir a la vista de guía/diccionario si el componente lo recibe */
  onAbrirDiccionario?: () => void;
}

const CLASE_ALINEACION: Readonly<Record<NonNullable<AyudaGlosarioProps['alineacion']>, string>> = {
  inicio: 'left-0',
  centro: 'left-1/2 -translate-x-1/2',
  fin: 'right-0',
};

/**
 * Micro-ayuda contextual ligera alimentada desde el glosario astronómico SSOT.
 * No bloquea el scroll ni se acopla al reloj del Time-Lapse; soporta teclado,
 * cierre por Escape sin propagación al contenedor padre y blindaje en los 3 temas.
 */
export function AyudaGlosario({
  terminoId,
  etiquetaAria,
  alineacion = 'centro',
  className = '',
  onAbrirDiccionario,
}: Readonly<AyudaGlosarioProps>) {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef<HTMLSpanElement | null>(null);
  const botonRef = useRef<HTMLButtonElement | null>(null);
  const idUnico = useId();
  const panelId = `ayuda-glosario-panel-${idUnico}`;
  const tituloId = `ayuda-glosario-titulo-${idUnico}`;

  const termino = obtenerTerminoGlosario(terminoId);

  const cerrarYDevolverFoco = useCallback(() => {
    setAbierto(false);
    botonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!abierto) return;

    const manejarEscapeCaptura = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      evento.preventDefault();
      evento.stopPropagation();
      cerrarYDevolverFoco();
    };

    const manejarPointerDownExterior = (evento: globalThis.PointerEvent) => {
      const nodoObjetivo = evento.target;
      if (
        contenedorRef.current &&
        nodoObjetivo instanceof Node &&
        !contenedorRef.current.contains(nodoObjetivo)
      ) {
        setAbierto(false);
      }
    };

    document.addEventListener('keydown', manejarEscapeCaptura, true);
    document.addEventListener('pointerdown', manejarPointerDownExterior);

    return () => {
      document.removeEventListener('keydown', manejarEscapeCaptura, true);
      document.removeEventListener('pointerdown', manejarPointerDownExterior);
    };
  }, [abierto, cerrarYDevolverFoco]);

  if (!termino) {
    return null;
  }

  const etiquetaBoton = etiquetaAria ?? `Ayuda sobre ${termino.termino}`;

  return (
    <span
      ref={contenedorRef}
      className={`ayuda-glosario-contenedor no-imprimir relative inline-flex items-center align-middle ${className}`}
      onKeyDown={(evento) => {
        if (abierto && evento.key === 'Escape') {
          evento.preventDefault();
          evento.stopPropagation();
          cerrarYDevolverFoco();
        }
      }}
    >
      <button
        ref={botonRef}
        type="button"
        aria-expanded={abierto}
        aria-controls={panelId}
        aria-label={etiquetaBoton}
        title={`¿Qué es ${termino.termino}?`}
        onClick={(evento) => {
          evento.stopPropagation();
          setAbierto((prev) => !prev);
        }}
        className="ayuda-glosario-boton foco-editorial inline-flex items-center justify-center min-h-11 min-w-11 -my-3 -mx-1.5 rounded-full cursor-pointer transition-colors motion-reduce:transition-none"
      >
        <span className="ayuda-glosario-icono inline-flex items-center justify-center w-5 h-5 rounded-full border">
          <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </span>
      </button>

      {abierto && (
        <div
          id={panelId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={tituloId}
          className={`ayuda-glosario-panel absolute top-full mt-1.5 z-50 w-72 max-w-[min(20rem,calc(100vw-2rem))] p-3.5 rounded-2xl border text-left normal-case tracking-normal font-sans font-normal space-y-2.5 ${CLASE_ALINEACION[alineacion]}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-1">
              <span className="ayuda-glosario-categoria inline-block px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider">
                {ETIQUETAS_CATEGORIA_GLOSARIO[termino.categoria]}
              </span>
              <h4
                id={tituloId}
                className="font-display text-sm font-bold leading-snug text-[var(--texto-principal)]"
              >
                {termino.termino}
              </h4>
            </div>

            <button
              type="button"
              onClick={cerrarYDevolverFoco}
              aria-label={`Cerrar ayuda sobre ${termino.termino}`}
              className="ayuda-glosario-cerrar foco-editorial inline-flex items-center justify-center min-h-11 min-w-11 -mt-2 -mr-2 rounded-xl cursor-pointer shrink-0 transition-colors motion-reduce:transition-none"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <p className="text-xs leading-relaxed text-[var(--texto-principal)]">
            {termino.resumenSimple}
          </p>

          <div className="ayuda-glosario-bloque p-2.5 rounded-xl border space-y-1">
            <p className="text-[10px] font-mono uppercase tracking-wider text-[var(--acento-texto)] font-semibold">
              ¿En qué te afecta hoy?
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--texto-principal)]">
              {termino.comoTeAfectaHoy}
            </p>
          </div>

          {termino.ejemploPractico && (
            <p className="text-[11px] leading-relaxed text-[var(--texto-secundario)]">
              <strong className="text-[var(--texto-principal)] font-semibold">Ejemplo:</strong>{' '}
              {termino.ejemploPractico}
            </p>
          )}

          {onAbrirDiccionario && (
            <div className="pt-1 border-t borde-separador-editorial">
              <button
                type="button"
                onClick={() => {
                  setAbierto(false);
                  onAbrirDiccionario();
                }}
                className="ayuda-glosario-enlace foco-editorial inline-flex items-center gap-1.5 min-h-11 px-2 -mx-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ver en el diccionario</span>
              </button>
            </div>
          )}
        </div>
      )}
    </span>
  );
}

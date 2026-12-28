import { useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  calcularEstadoDesbordeHorizontal,
  resolverClaseMascaraDesborde,
  type EstadoDesbordeHorizontal,
} from '../../utils/navegacion';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from '../ui/PestanaDeslizante';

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

const DESBORDE_INICIAL: EstadoDesbordeHorizontal = {
  puedeDesplazarIzquierda: false,
  puedeDesplazarDerecha: false,
};

/**
 * Selector segmentado accesible (`role="tablist"`) apoyado en `PestanaDeslizante`
 * con navegación por teclado (roving tabindex), píldora deslizante, detección
 * reactiva de desborde horizontal con máscaras laterales para 360–390 px, áreas
 * táctiles mínimas de 44 px en móvil y compatibilidad estricta con los tres temas.
 */
export function SelectorSubpanel<T extends string>({
  etiquetaAria,
  opciones,
  activo,
  onCambiar,
  idPanelDestino,
}: Readonly<SelectorSubpanelProps<T>>) {
  const [nodoScroll, setNodoScroll] = useState<HTMLDivElement | null>(null);
  const [desborde, setDesborde] = useState<EstadoDesbordeHorizontal>(DESBORDE_INICIAL);

  useEffect(() => {
    if (!nodoScroll) return undefined;

    const actualizarDesborde = () => {
      const siguiente = calcularEstadoDesbordeHorizontal(
        nodoScroll.scrollLeft,
        nodoScroll.scrollWidth,
        nodoScroll.clientWidth
      );
      setDesborde((previo) =>
        previo.puedeDesplazarIzquierda === siguiente.puedeDesplazarIzquierda &&
        previo.puedeDesplazarDerecha === siguiente.puedeDesplazarDerecha
          ? previo
          : siguiente
      );
    };

    actualizarDesborde();
    nodoScroll.addEventListener('scroll', actualizarDesborde, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      const observador = new ResizeObserver(actualizarDesborde);
      observador.observe(nodoScroll);
      return () => {
        nodoScroll.removeEventListener('scroll', actualizarDesborde);
        observador.disconnect();
      };
    }

    window.addEventListener('resize', actualizarDesborde);
    return () => {
      nodoScroll.removeEventListener('scroll', actualizarDesborde);
      window.removeEventListener('resize', actualizarDesborde);
    };
  }, [nodoScroll, opciones.length]);

  const opcionesDeslizantes = useMemo<ReadonlyArray<OpcionPestanaDeslizante<T>>>(
    () =>
      opciones.map(({ id, etiqueta, Icono, insignia }) => ({
        id,
        etiqueta,
        icono: <Icono className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
        insignia,
      })),
    [opciones]
  );

  const claseMascara = resolverClaseMascaraDesborde(desborde);

  return (
    <PestanaDeslizante
      opciones={opcionesDeslizantes}
      valorActivo={activo}
      onChange={onCambiar}
      ariaLabel={etiquetaAria}
      idPanelDestino={idPanelDestino}
      className={`w-full min-w-0 scroll-horizontal-tactil ${claseMascara}`.trim()}
      onRefContenedor={setNodoScroll}
      dataDesbordeIzq={desborde.puedeDesplazarIzquierda}
      dataDesbordeDer={desborde.puedeDesplazarDerecha}
    />
  );
}

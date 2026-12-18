import { useMemo } from 'react';
import type { LucideIcon } from 'lucide-react';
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

/**
 * Selector segmentado accesible (`role="tablist"`) apoyado en `PestanaDeslizante`
 * con navegación por teclado (roving tabindex), píldora deslizante, áreas táctiles
 * mínimas de 44 px en móvil y compatibilidad estricta con los tres temas.
 */
export function SelectorSubpanel<T extends string>({
  etiquetaAria,
  opciones,
  activo,
  onCambiar,
  idPanelDestino,
}: Readonly<SelectorSubpanelProps<T>>) {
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

  return (
    <PestanaDeslizante
      opciones={opcionesDeslizantes}
      valorActivo={activo}
      onChange={onCambiar}
      ariaLabel={etiquetaAria}
      idPanelDestino={idPanelDestino}
    />
  );
}

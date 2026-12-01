import type { LucideIcon } from 'lucide-react';
import { BookText, ClipboardList, Compass, Lightbulb, Sparkles, Telescope } from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';

interface PanelHerramientasProps {
  claseTarjeta: string;
  totalRegistrosCuaderno: number;
  sesionMeteorosActiva: boolean;
  totalMeteorosSesion: number;
}

interface AccesoHerramienta {
  id: string;
  titulo: string;
  descripcion: string;
  Icono: LucideIcon;
  estado: string | null;
  abreDialogo: boolean;
  accion: () => void;
}

/**
 * Lanzador de herramientas de campo: centraliza los accesos a Planificador,
 * Cuaderno, Contador de Meteoros, Brújula 3D, Simulador y Pantalla activa
 * reutilizando las acciones expuestas por `ObservatoryContext`.
 */
export function PanelHerramientas({
  claseTarjeta,
  totalRegistrosCuaderno,
  sesionMeteorosActiva,
  totalMeteorosSesion,
}: PanelHerramientasProps) {
  const {
    abrirPlanificador,
    abrirCuaderno,
    abrirContadorMeteoros,
    abrirBrujula,
    irASimuladorTelescopio,
    totalObjetivosSesion,
    pantallaActiva,
    pantallaActivaSoportada,
    alternarPantallaActiva,
  } = useObservatorio();

  const accesos: AccesoHerramienta[] = [
    {
      id: 'planificador',
      titulo: 'Planificador de sesión',
      descripcion: 'Objetivos ordenados por culminación, exportables a Markdown y PDF.',
      Icono: ClipboardList,
      estado: totalObjetivosSesion > 0 ? `${totalObjetivosSesion} objetivos` : null,
      abreDialogo: true,
      accion: abrirPlanificador,
    },
    {
      id: 'cuaderno',
      titulo: 'Cuaderno de campo',
      descripcion: 'Registra observaciones, seeing, equipo y progreso Messier.',
      Icono: BookText,
      estado: totalRegistrosCuaderno > 0 ? `${totalRegistrosCuaderno} registros` : null,
      abreDialogo: true,
      accion: abrirCuaderno,
    },
    {
      id: 'meteoros',
      titulo: 'Contador de meteoros',
      descripcion: 'Conteo en vivo con adaptación ocular de 20 min y volcado al cuaderno.',
      Icono: Sparkles,
      estado: sesionMeteorosActiva ? `En curso · ${totalMeteorosSesion}` : null,
      abreDialogo: true,
      accion: () => abrirContadorMeteoros(),
    },
    {
      id: 'brujula',
      titulo: 'Brújula 3D',
      descripcion: 'Orienta el móvil hacia el astro seleccionado con declinación magnética.',
      Icono: Compass,
      estado: null,
      abreDialogo: true,
      accion: abrirBrujula,
    },
    {
      id: 'simulador',
      titulo: 'Simulador de telescopio',
      descripcion: 'Campo visual real con tubos, oculares y lentes de Barlow.',
      Icono: Telescope,
      estado: null,
      abreDialogo: false,
      accion: irASimuladorTelescopio,
    },
  ];

  return (
    <section aria-labelledby="titulo-herramientas" className={`p-4 md:p-6 rounded-2xl border ${claseTarjeta}`}>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h2 id="titulo-herramientas" className="text-lg font-semibold text-[var(--texto-principal)]">
            Herramientas de campo
          </h2>
          <p className="text-sm text-[var(--texto-secundario)]">
            Instrumentos para planificar, registrar y orientarte durante la sesión.
          </p>
        </div>
        {pantallaActivaSoportada && (
          <button
            type="button"
            onClick={() => {
              void alternarPantallaActiva();
            }}
            aria-pressed={pantallaActiva}
            className={`inline-flex items-center gap-2 min-h-11 sm:min-h-9 px-3 rounded-md border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
              pantallaActiva
                ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]'
            }`}
          >
            <Lightbulb className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Pantalla activa: {pantallaActiva ? 'sí' : 'no'}</span>
          </button>
        )}
      </div>

      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {accesos.map(({ id, titulo, descripcion, Icono, estado, abreDialogo, accion }) => (
          <li key={id}>
            <button
              type="button"
              onClick={accion}
              aria-haspopup={abreDialogo ? 'dialog' : undefined}
              className="superficie-elevada group w-full h-full min-h-11 flex items-start gap-3 p-4 rounded-xl border text-left cursor-pointer transition-colors motion-reduce:transition-none hover:border-[var(--borde-activo)]"
            >
              <span
                aria-hidden="true"
                className="grid place-items-center w-9 h-9 shrink-0 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)] text-[var(--acento-texto)]"
              >
                <Icono className="w-4.5 h-4.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-[var(--texto-principal)] truncate">
                    {titulo}
                  </span>
                  {estado && (
                    <span className="dato-tabular shrink-0 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                      {estado}
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-[var(--texto-secundario)]">
                  {descripcion}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

import { useId, useMemo } from 'react';
import { BookText, Compass, Lightbulb, Sparkles, Telescope } from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import type { SubpanelHerramientas } from '../../types/astronomy';
import { ContadorMeteorosModal } from '../ContadorMeteorosModal';
import { CuadernoObservacionModal } from '../CuadernoObservacionModal';
import { SimuladorTelescopio } from '../SimuladorTelescopio';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

export interface SeccionHerramientasProps {
  totalRegistrosCuaderno: number;
  sesionMeteorosActiva: boolean;
  totalMeteorosSesion: number;
}

/**
 * Sección Herramientas de Equipo y Campo (`seccionActiva === 'herramientas'`):
 * Navegación rápida mediante subpaneles integrados entre el Simulador de Telescopio
 * y Oculares, el Contador de Meteoros en Vivo (+ adaptación ocular 20 min) y el
 * Cuaderno de Campo Astronómico, con accesos directos a Brújula 3D y Pantalla Activa.
 */
export function SeccionHerramientas({
  totalRegistrosCuaderno,
  sesionMeteorosActiva,
  totalMeteorosSesion,
}: Readonly<SeccionHerramientasProps>) {
  const {
    subpanelHerramientas,
    setSubpanelHerramientas,
    abrirBrujula,
    pantallaActiva,
    pantallaActivaSoportada,
    alternarPantallaActiva,
  } = useObservatorio();

  const idPanelHerramienta = useId();

  const opcionesSubpanel = useMemo<readonly OpcionSubpanel<SubpanelHerramientas>[]>(
    () => [
      { id: 'telescopio', etiqueta: 'Telescopio', Icono: Telescope },
      {
        id: 'meteoros',
        etiqueta: 'Meteoros',
        Icono: Sparkles,
        insignia: sesionMeteorosActiva ? totalMeteorosSesion : null,
      },
      {
        id: 'cuaderno',
        etiqueta: 'Cuaderno',
        Icono: BookText,
        insignia: totalRegistrosCuaderno > 0 ? totalRegistrosCuaderno : null,
      },
    ],
    [sesionMeteorosActiva, totalMeteorosSesion, totalRegistrosCuaderno]
  );

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      <h1 className="sr-only">SkyProject · Herramientas de campo</h1>

      {/* Cabecera fija con selector de herramienta y utilidades de campo */}
      <div className="panel-observatorio borde-fino rounded-2xl p-2.5 sm:p-3 shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-auto sm:min-w-[340px]">
          <SelectorSubpanel
            etiquetaAria="Herramientas de equipo y campo"
            opciones={opcionesSubpanel}
            activo={subpanelHerramientas}
            onCambiar={setSubpanelHerramientas}
            idPanelDestino={idPanelHerramienta}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={abrirBrujula}
            aria-haspopup="dialog"
            className="inline-flex items-center gap-1.5 min-h-11 lg:min-h-9 px-3 rounded-xl border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)] text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
            <span>Brújula 3D</span>
          </button>

          {pantallaActivaSoportada && (
            <button
              type="button"
              onClick={() => {
                void alternarPantallaActiva();
              }}
              aria-pressed={pantallaActiva}
              className={`inline-flex items-center gap-1.5 min-h-11 lg:min-h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
                pantallaActiva
                  ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                  : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Pantalla activa: {pantallaActiva ? 'sí' : 'no'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Panel de herramienta activa (solo se monta la vista seleccionada) */}
      <div
        id={idPanelHerramienta}
        role="tabpanel"
        aria-label={
          subpanelHerramientas === 'telescopio'
            ? 'Simulador de telescopio y oculares'
            : subpanelHerramientas === 'meteoros'
              ? 'Contador de meteoros en vivo y adaptación ocular'
              : 'Cuaderno de campo astronómico'
        }
        className="flex-1 min-h-0 flex flex-col"
      >
        {subpanelHerramientas === 'telescopio' && (
          <div className="flex-1 min-h-0 lg:overflow-y-auto pr-0.5">
            <SimuladorTelescopio
              claseTarjeta="panel-observatorio borde-fino"
              idSeccion="simulador-telescopio"
            />
          </div>
        )}

        {subpanelHerramientas === 'meteoros' && <ContadorMeteorosModal embebido />}

        {subpanelHerramientas === 'cuaderno' && <CuadernoObservacionModal embebido />}
      </div>
    </div>
  );
}

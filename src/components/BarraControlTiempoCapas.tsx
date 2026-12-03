import { useMemo } from 'react';
import { Calendar, Clock, Layers, Moon, Pause, Play, Sun } from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import type { TemaVisual } from '../types/astronomy';
import {
  formatearFechaInputEnZona,
  parsearFechaInputEnZona,
} from '../utils/lunarCalculations';

function obtenerClaseBotonControlActivo(tema: TemaVisual, activo: boolean): string {
  if (!activo) return 'opacity-75 hover:opacity-100';
  if (tema === 'rojo') return 'bg-red-950 text-red-500 border border-red-600';
  if (tema === 'claro') return 'bg-slate-800 text-slate-50';
  return 'bg-sky-600 text-slate-50';
}

export interface BarraControlTiempoCapasProps {
  claseTarjeta: string;
  /** Variante compacta pensada para situarse bajo el mapa en escritorio panorámico. */
  compacto?: boolean;
}

export function BarraControlTiempoCapas({
  claseTarjeta,
  compacto = false,
}: BarraControlTiempoCapasProps) {
  const {
    fechaSeleccionada,
    establecerFecha,
    ajustarTiempoRapido,
    timeLapseActivo,
    alternarTimeLapse,
    velocidadTimeLapse,
    cambiarVelocidadTimeLapse,
    estadoSolar,
    preferencias,
    toggleCapa,
    tema,
    coordinates,
  } = useObservatorio();

  const fechaStr = useMemo(
    () => formatearFechaInputEnZona(fechaSeleccionada, coordinates.timezone),
    [fechaSeleccionada, coordinates.timezone]
  );

  const manejarCambioFecha = (nuevoValor: string) => {
    if (!nuevoValor) return;
    const fecha = parsearFechaInputEnZona(nuevoValor, coordinates.timezone);
    if (!fecha) return;
    establecerFecha(fecha);
  };

  const claseEsquemaInput = tema !== 'claro' ? '[color-scheme:dark]' : '';
  const claseCheckboxCapa = tema === 'rojo' ? 'accent-red-600' : undefined;

  return (
    <section
      aria-label="Controles de fecha, Time-Lapse y capas del cielo"
      className={`${compacto ? 'p-2.5 sm:p-3 gap-2.5' : 'p-4 gap-4'} rounded-2xl border ${claseTarjeta} flex flex-wrap items-center justify-between`}
    >
      <div className={`flex flex-wrap items-center ${compacto ? 'gap-2' : 'gap-3'}`}>
        <Calendar className="w-5 h-5 opacity-75" aria-hidden="true" />
        <input
          type="datetime-local"
          aria-label="Fecha y hora de observación"
          value={fechaStr}
          onChange={(e) => manejarCambioFecha(e.target.value)}
          className={`w-full sm:w-auto min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent font-mono text-sm ${claseEsquemaInput}`}
        />
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => ajustarTiempoRapido('ahora')}
            className="min-h-11 sm:min-h-8 px-2.5 py-1.5 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
          >
            Ahora
          </button>
          <button
            type="button"
            onClick={() => ajustarTiempoRapido('noche')}
            className="min-h-11 sm:min-h-8 px-2.5 py-1.5 rounded-lg border border-current/25 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
          >
            Esta noche 23:30
          </button>
          <button
            type="button"
            onClick={() => ajustarTiempoRapido('mas1h')}
            className="min-h-11 sm:min-h-8 px-2.5 py-1.5 rounded-lg border border-current/25 hover:bg-current/10 flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none"
          >
            <Clock className="w-3 h-3" aria-hidden="true" /> +1h
          </button>
        </div>

        {/* Control de Time-Lapse */}
        <div className="flex items-center gap-1 p-1 rounded-xl border border-current/20 bg-current/5 text-xs">
          <button
            type="button"
            onClick={alternarTimeLapse}
            aria-pressed={timeLapseActivo}
            className={`min-h-11 sm:min-h-8 flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonControlActivo(
              tema,
              timeLapseActivo
            )}`}
          >
            {timeLapseActivo ? (
              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {timeLapseActivo ? 'Pausa' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => cambiarVelocidadTimeLapse(15)}
            aria-pressed={velocidadTimeLapse === 15}
            className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-lg font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonControlActivo(
              tema,
              velocidadTimeLapse === 15
            )}`}
          >
            +15 min/s
          </button>
          <button
            type="button"
            onClick={() => cambiarVelocidadTimeLapse(60)}
            aria-pressed={velocidadTimeLapse === 60}
            className={`min-h-11 sm:min-h-8 px-2 py-1 rounded-lg font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonControlActivo(
              tema,
              velocidadTimeLapse === 60
            )}`}
          >
            +1 h/s
          </button>
        </div>

        {estadoSolar && (
          <span className="text-xs font-mono px-2.5 py-1 rounded-full border border-current/20 bg-current/5 flex items-center gap-1.5">
            {estadoSolar.altitudSol >= 0 ? (
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {estadoSolar.fase} (Sol {estadoSolar.altitudSol}°)
          </span>
        )}
      </div>

      {/* Capas del Mapa */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="opacity-70 flex items-center gap-1">
          <Layers className="w-3.5 h-3.5" aria-hidden="true" /> Capas:
        </span>
        <label className="flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
          <input
            type="checkbox"
            className={claseCheckboxCapa}
            checked={preferencias.capas.constelaciones}
            onChange={(e) => toggleCapa('constelaciones', e.target.checked)}
          />
          <span>Constelaciones</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
          <input
            type="checkbox"
            className={claseCheckboxCapa}
            checked={preferencias.capas.estrellas}
            onChange={(e) => toggleCapa('estrellas', e.target.checked)}
          />
          <span>Estrellas</span>
        </label>
        <label className="flex items-center gap-1.5 cursor-pointer min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border border-current/20 hover:bg-current/10 transition-colors motion-reduce:transition-none">
          <input
            type="checkbox"
            className={claseCheckboxCapa}
            checked={preferencias.capas.messier}
            onChange={(e) => toggleCapa('messier', e.target.checked)}
          />
          <span>Messier</span>
        </label>
      </div>
    </section>
  );
}

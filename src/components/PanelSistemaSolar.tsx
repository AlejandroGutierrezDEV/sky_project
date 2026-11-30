import { Bookmark, BookmarkCheck, Compass } from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import type { CuerpoCeleste, TemaVisual } from '../types/astronomy';
import {
  TEXTO_SIN_OCASO,
  TEXTO_SIN_ORTO,
  formatearHoraEnZona,
} from '../utils/lunarCalculations';
import { MoonPhase3D } from './MoonPhase3D';

function obtenerEstadoVisibilidadCuerpo(cuerpo: CuerpoCeleste): {
  etiqueta: string;
  opacidad: string;
} {
  if (cuerpo.altitud > 5) {
    return { etiqueta: 'Sobre el horizonte', opacidad: 'opacity-100' };
  }
  if (cuerpo.altitud > 0) {
    return { etiqueta: 'Muy bajo en el horizonte', opacidad: 'opacity-85' };
  }
  return { etiqueta: 'Bajo el horizonte', opacidad: 'opacity-65' };
}

function obtenerClaseTarjetaSeleccionada(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-500 ring-1 ring-red-500/50';
  if (tema === 'claro') return 'border-sky-600 ring-1 ring-sky-600/30';
  return 'border-sky-400/80 ring-1 ring-sky-400/40';
}

function obtenerClaseBotonObjetivoPlaneta(tema: TemaVisual, activo: boolean): string {
  if (!activo) return 'border-current/25 hover:bg-current/10';
  if (tema === 'rojo') return 'border-red-500 bg-red-950/80 text-red-300';
  if (tema === 'claro') return 'border-sky-600 bg-sky-600 text-slate-50 hover:bg-sky-700';
  return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30';
}

function construirObjetivoPlaneta(cuerpo: CuerpoCeleste): EntradaObjetivoSesion | null {
  if (cuerpo.tipo !== 'planeta') return null;
  if (typeof cuerpo.raHoras !== 'number' || typeof cuerpo.decGrados !== 'number') {
    return null;
  }
  return {
    id: `planeta-${cuerpo.id}`,
    codigo: cuerpo.nombre,
    nombre: cuerpo.nombre,
    categoria: 'planeta',
    magnitud: cuerpo.magnitud,
    constelacion: cuerpo.constelacionIAU
      ? obtenerNombreConstelacionIAU(cuerpo.constelacionIAU)
      : 'Eclíptica',
    raHoras: cuerpo.raHoras,
    decGrados: cuerpo.decGrados,
  };
}

export interface PanelSistemaSolarProps {
  claseTarjeta: string;
  claseHoverTarjeta: string;
}

export function PanelSistemaSolar({
  claseTarjeta,
  claseHoverTarjeta,
}: PanelSistemaSolarProps) {
  const {
    tema,
    cuerpos,
    ubicacion,
    coordinates,
    lunarData,
    astroSeleccionado,
    seleccionarAstro,
    transitoSeleccionado,
    idsEnSesion,
    toggleObjetivo,
    abrirBrujula,
  } = useObservatorio();

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="font-semibold text-sm uppercase tracking-wider opacity-75">
          Sistema Solar y Luna
        </h2>
        <button
          type="button"
          onClick={abrirBrujula}
          aria-haspopup="dialog"
          className="inline-flex items-center gap-1.5 px-3 min-h-11 sm:min-h-10 rounded-lg border border-current/25 hover:bg-current/10 text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none"
        >
          <Compass className="w-3.5 h-3.5 brujula-icono-animada" aria-hidden="true" />
          Apuntar con la brújula
        </button>
      </div>

      {cuerpos.map((obj) => {
        const visibilidad = obtenerEstadoVisibilidadCuerpo(obj);
        const esLunaConFase =
          obj.tipo === 'luna' &&
          obj.faseLunar !== undefined &&
          obj.iluminacion !== undefined;
        const estaSeleccionado =
          astroSeleccionado?.categoria === 'cuerpo' && astroSeleccionado.id === obj.id;
        const claseSeleccion = estaSeleccionado
          ? obtenerClaseTarjetaSeleccionada(tema)
          : '';
        const objetivoPlaneta = construirObjetivoPlaneta(obj);
        const estaEnPlanificador =
          objetivoPlaneta !== null && idsEnSesion.has(objetivoPlaneta.id);

        return (
          <div
            key={obj.id}
            className={`w-full tarjeta-3d rounded-xl border ${claseTarjeta} ${claseHoverTarjeta} ${claseSeleccion} ${
              estaSeleccionado ? 'opacity-100' : visibilidad.opacidad
            }`}
          >
            <button
              type="button"
              aria-pressed={estaSeleccionado}
              onClick={() => seleccionarAstro(estaSeleccionado ? null : obj.id)}
              className="w-full text-left cursor-pointer p-3.5"
            >
              <div className="flex items-center gap-3.5">
                {esLunaConFase && (
                  <MoonPhase3D
                    iluminacion={obj.iluminacion ?? 0}
                    faseLunar={obj.faseLunar ?? ''}
                    anguloFase={obj.anguloFase}
                    latitud={ubicacion.latitud}
                    tema={tema}
                  />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-bold flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                        style={{
                          backgroundColor: tema === 'rojo' ? '#ef4444' : obj.color,
                        }}
                      />
                      {obj.nombre}
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full border border-current/25 shrink-0">
                      {visibilidad.etiqueta}
                    </span>
                  </div>

                  <div className="text-xs flex flex-wrap items-center justify-between gap-2 opacity-85 font-mono">
                    <span className="flex items-center gap-1">
                      <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                      {obj.direccion} ({obj.acimut}°)
                    </span>
                    <span>Alt: {obj.altitud}°</span>
                    <span>Mag: {obj.magnitud}</span>
                    {obj.faseLunar && (
                      <span>
                        {obj.faseLunar} ({obj.iluminacion}%)
                      </span>
                    )}
                  </div>

                  {obj.tipo === 'luna' && lunarData && (
                    <div className="mt-1.5 text-[11px] font-mono opacity-75 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>Edad: {lunarData.ageDays.toFixed(1)} d</span>
                      <span>
                        Orto:{' '}
                        {formatearHoraEnZona(
                          lunarData.moonrise,
                          coordinates.timezone,
                          TEXTO_SIN_ORTO
                        )}
                      </span>
                      <span>
                        Ocaso:{' '}
                        {formatearHoraEnZona(
                          lunarData.moonset,
                          coordinates.timezone,
                          TEXTO_SIN_OCASO
                        )}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {estaSeleccionado && transitoSeleccionado && (
                <div className="mt-2.5 pt-2 border-t border-current/15 text-xs font-mono flex flex-wrap items-center justify-between gap-2 opacity-90">
                  <span>
                    Salida:{' '}
                    {formatearHoraEnZona(
                      transitoSeleccionado.salida,
                      coordinates.timezone,
                      TEXTO_SIN_ORTO
                    )}
                  </span>
                  <span>
                    Culminación:{' '}
                    {formatearHoraEnZona(
                      transitoSeleccionado.culminacion,
                      coordinates.timezone,
                      '—'
                    )}
                    {transitoSeleccionado.alturaMaxima !== null
                      ? ` (${transitoSeleccionado.alturaMaxima}°)`
                      : ''}
                  </span>
                  <span>
                    Puesta:{' '}
                    {formatearHoraEnZona(
                      transitoSeleccionado.puesta,
                      coordinates.timezone,
                      TEXTO_SIN_OCASO
                    )}
                  </span>
                </div>
              )}
            </button>

            {objetivoPlaneta && (
              <div className="px-3.5 pb-3 pt-0 flex justify-end">
                <button
                  type="button"
                  aria-pressed={estaEnPlanificador}
                  onClick={() => toggleObjetivo(objetivoPlaneta)}
                  className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonObjetivoPlaneta(
                    tema,
                    estaEnPlanificador
                  )}`}
                >
                  {estaEnPlanificador ? (
                    <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>Objetivo esta noche</span>
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

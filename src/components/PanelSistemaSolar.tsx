import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Bookmark, BookmarkCheck, Compass } from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { obtenerUrlFotografiaAstro } from '../data/celestialDetails';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import { useSecuenciaCinetica } from '../hooks/useSecuenciaCinetica';
import type { CuerpoCeleste, TemaVisual } from '../types/astronomy';
import {
  TEXTO_SIN_OCASO,
  TEXTO_SIN_ORTO,
  formatearHoraEnZona,
} from '../utils/lunarCalculations';
import { calcularRetrasoEscalonado } from '../utils/movimientoCinetico';
import { ID_FILTRO_ROJO_ASTRONOMICO, MATRIZ_FILTRO_ROJO } from './CelestialPreview';
import { MoonPhase3D } from './MoonPhase3D';
import { NumeroAnimado } from './ui/NumeroAnimado';
import { RejillaEscalonada } from './ui/RejillaEscalonada';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';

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
  if (tema === 'rojo') {
    return 'border-red-500 ring-1 ring-red-500/60 shadow-[0_0_20px_-6px_rgb(239_68_68/0.6)]';
  }
  if (tema === 'claro') {
    return 'border-sky-600 ring-1 ring-sky-600/40 shadow-[0_0_16px_-6px_rgb(2_132_199/0.35)]';
  }
  return 'border-sky-400/85 ring-1 ring-sky-400/50 shadow-[0_0_22px_-6px_rgb(56_189_248/0.6)]';
}

function obtenerClaseBotonObjetivoPlaneta(tema: TemaVisual, activo: boolean): string {
  if (!activo) return 'boton-hud text-[var(--texto-principal)]';
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/85 text-[#ef4444] shadow-[0_0_12px_-4px_rgb(239_68_68/0.55)]';
  }
  if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-slate-50 hover:bg-sky-800';
  return 'border-sky-400/75 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30 shadow-[0_0_12px_-4px_rgb(56_189_248/0.55)]';
}

function calcularPorcentajeElevacion(altitud: number): number {
  if (!Number.isFinite(altitud) || altitud <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((altitud / 90) * 100)));
}

function describirBandaElevacion(altitud: number): string {
  if (!Number.isFinite(altitud) || altitud <= 0) return 'Bajo horizonte';
  if (altitud >= 45) return 'Alto';
  if (altitud >= 20) return 'Favorable';
  if (altitud > 5) return 'Bajo';
  return 'Rozando horizonte';
}

function obtenerClaseRellenoElevacion(altitud: number, tema: TemaVisual): string {
  if (tema === 'rojo') return '';
  if (altitud >= 30) return 'barra-telemetria-relleno-optimo';
  if (altitud > 10) return '';
  if (altitud > 0) return 'barra-telemetria-relleno-alerta';
  return '';
}

function obtenerColoresArcoElevacion(
  altitud: number,
  tema: TemaVisual
): { pista: string; arco: string } {
  if (tema === 'rojo') {
    return {
      pista: '#450a0a',
      arco: altitud >= 20 ? '#ef4444' : '#dc2626',
    };
  }
  if (tema === 'claro') {
    if (altitud >= 30) return { pista: 'rgba(15, 23, 42, 0.16)', arco: '#059669' };
    if (altitud > 10) return { pista: 'rgba(15, 23, 42, 0.16)', arco: '#0284c7' };
    return { pista: 'rgba(15, 23, 42, 0.16)', arco: '#d97706' };
  }
  if (altitud >= 30) return { pista: 'rgba(148, 163, 184, 0.24)', arco: '#34d399' };
  if (altitud > 10) return { pista: 'rgba(148, 163, 184, 0.24)', arco: '#38bdf8' };
  return { pista: 'rgba(148, 163, 184, 0.24)', arco: '#fbbf24' };
}

function obtenerDecimalesNumero(valor: number): number {
  return Number.isInteger(valor) ? 0 : 1;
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

interface MiniaturaPlanetaProps {
  id: string;
  nombre: string;
  color: string;
  tema: TemaVisual;
}

const RGB_AURA_PLANETA_OSCURO: Readonly<Record<string, string>> = {
  Sun: '251, 191, 36',
  Moon: '203, 213, 225',
  Mercury: '203, 213, 225',
  Venus: '254, 240, 138',
  Mars: '248, 113, 113',
  Jupiter: '251, 146, 60',
  Saturn: '253, 224, 71',
  Uranus: '103, 232, 249',
  Neptune: '96, 165, 250',
};

const RGB_AURA_PLANETA_CLARO: Readonly<Record<string, string>> = {
  Sun: '217, 119, 6',
  Moon: '100, 116, 139',
  Mercury: '100, 116, 139',
  Venus: '202, 138, 4',
  Mars: '220, 38, 38',
  Jupiter: '217, 119, 6',
  Saturn: '202, 138, 4',
  Uranus: '8, 145, 178',
  Neptune: '37, 99, 235',
};

/**
 * Calcula el estilo radial ambiental sutil alrededor de cada cuerpo planetario o lunar.
 * En Filtro Rojo (`tema === 'rojo'`) emplea estrictamente rojo tenue `rgba(220, 38, 38, 0.22)`.
 */
function obtenerEstiloAuraPlaneta(id: string, tema: TemaVisual): CSSProperties {
  if (tema === 'rojo') {
    return {
      backgroundImage:
        'radial-gradient(circle, rgba(220, 38, 38, 0.22) 0%, rgba(153, 27, 27, 0.1) 56%, transparent 76%)',
      boxShadow: '0 0 18px -2px rgba(220, 38, 38, 0.22)',
    };
  }

  const esClaro = tema === 'claro';
  const rgb = esClaro
    ? (RGB_AURA_PLANETA_CLARO[id] ?? '2, 132, 199')
    : (RGB_AURA_PLANETA_OSCURO[id] ?? '148, 163, 184');
  const alfaCentro = esClaro ? 0.22 : 0.34;
  const alfaMedio = esClaro ? 0.09 : 0.14;
  const alfaSombra = esClaro ? 0.24 : 0.32;

  return {
    backgroundImage: `radial-gradient(circle, rgba(${rgb}, ${alfaCentro}) 0%, rgba(${rgb}, ${alfaMedio}) 58%, transparent 78%)`,
    boxShadow: `0 0 18px -3px rgba(${rgb}, ${alfaSombra})`,
  };
}

function MiniaturaPlaneta({ id, nombre, color, tema }: Readonly<MiniaturaPlanetaProps>) {
  const urlFoto = obtenerUrlFotografiaAstro(id);
  const [urlCargada, setUrlCargada] = useState<string | null>(null);
  const [urlConError, setUrlConError] = useState<string | null>(null);
  const imagenRef = useRef<HTMLImageElement | null>(null);

  const imagenCargada = Boolean(urlFoto) && urlCargada === urlFoto;
  const mostrarFoto = Boolean(urlFoto) && urlConError !== urlFoto;
  const estiloAura = obtenerEstiloAuraPlaneta(id, tema);

  useEffect(() => {
    if (!urlFoto || imagenCargada || !mostrarFoto) return;
    const img = imagenRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      const frameId = window.requestAnimationFrame(() => {
        setUrlCargada(urlFoto);
      });
      return () => {
        window.cancelAnimationFrame(frameId);
      };
    }
    return undefined;
  }, [urlFoto, imagenCargada, mostrarFoto]);

  return (
    <div
      data-aura-planeta={id}
      style={estiloAura}
      className="relative w-15 h-15 rounded-full p-[3px] shrink-0 flex items-center justify-center transition-shadow duration-200 motion-reduce:transition-none"
    >
      <div className="w-full h-full rounded-full overflow-hidden bg-black flex items-center justify-center">
        {mostrarFoto && urlFoto ? (
          <img
            ref={imagenRef}
            src={urlFoto}
            alt={`Fotografía real de ${nombre}`}
            draggable={false}
            decoding="async"
            onLoad={() => setUrlCargada(urlFoto)}
            onError={() => setUrlConError(urlFoto)}
            style={
              tema === 'rojo'
                ? { filter: `url(#${ID_FILTRO_ROJO_ASTRONOMICO})` }
                : undefined
            }
            className={`w-full h-full object-contain bg-black select-none transition-opacity duration-150 motion-reduce:transition-none ${
              imagenCargada ? 'opacity-100' : 'opacity-0'
            } ${id === 'Saturn' ? 'p-0.5' : ''}`}
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full inline-block"
            style={{ backgroundColor: tema === 'rojo' ? '#ef4444' : color }}
          />
        )}
      </div>
    </div>
  );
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

  const listaPlanetasRef = useRef<HTMLDivElement | null>(null);
  const { activa: secuenciaActiva, movimientoReducido } = useSecuenciaCinetica(listaPlanetasRef);

  return (
    <div ref={listaPlanetasRef} className="space-y-2.5">
      {tema === 'rojo' && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="absolute w-0 h-0 overflow-hidden pointer-events-none"
        >
          <defs>
            <filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
            </filter>
          </defs>
        </svg>
      )}
      <div className="flex items-center justify-between gap-2 px-1">
        <h2 className="etiqueta-telemetria font-semibold text-xs text-[var(--texto-secundario)]">
          Sistema Solar y Luna
        </h2>
        <button
          type="button"
          onClick={abrirBrujula}
          aria-haspopup="dialog"
          className="boton-hud inline-flex items-center gap-1.5 px-3 min-h-11 sm:min-h-10 rounded-lg text-xs font-medium text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none"
        >
          <Compass className="w-3.5 h-3.5 brujula-icono-animada text-[var(--acento-texto)]" aria-hidden="true" />
          Apuntar con la brújula
        </button>
      </div>

      <RejillaEscalonada pasoMs={40} maximoMs={280} className="space-y-2.5">
        {cuerpos.map((obj, indice) => {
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
          const porcentajeElevacion = calcularPorcentajeElevacion(obj.altitud);
          const fraccionElevacion = porcentajeElevacion / 100;
          const claseRellenoElevacion = obtenerClaseRellenoElevacion(obj.altitud, tema);
          const coloresArco = obtenerColoresArcoElevacion(obj.altitud, tema);
          const bandaElevacion = describirBandaElevacion(obj.altitud);
          const altitudAcotada = Math.max(0, Math.min(90, Math.round(obj.altitud)));
          const retrasoIndicadorMs = movimientoReducido
            ? 0
            : calcularRetrasoEscalonado({ indice, pasoMs: 35, maximoMs: 240 });
          const mostrarProgreso = secuenciaActiva || movimientoReducido;

          return (
            <TarjetaSpotlight
              key={obj.id}
              className={`w-full rounded-2xl tarjeta-interactiva-escritorio ${claseTarjeta} ${claseHoverTarjeta} ${claseSeleccion} ${
                estaSeleccionado ? 'opacity-100' : visibilidad.opacidad
              }`}
            >
              <button
                type="button"
                aria-pressed={estaSeleccionado}
                onClick={() => seleccionarAstro(estaSeleccionado ? null : obj.id)}
                className="w-full text-left cursor-pointer p-4"
              >
                <div className="flex items-center gap-3.5">
                  {esLunaConFase ? (
                    <div
                      data-aura-planeta="Moon"
                      style={obtenerEstiloAuraPlaneta('Moon', tema)}
                      className="relative rounded-full p-[3px] shrink-0 flex items-center justify-center transition-shadow duration-200 motion-reduce:transition-none"
                    >
                      <MoonPhase3D
                        iluminacion={obj.iluminacion ?? 0}
                        faseLunar={obj.faseLunar ?? ''}
                        anguloFase={obj.anguloFase}
                        latitud={ubicacion.latitud}
                        tema={tema}
                      />
                    </div>
                  ) : (
                    obj.tipo === 'planeta' && (
                      <MiniaturaPlaneta
                        id={obj.id}
                        nombre={obj.nombre}
                        color={obj.color}
                        tema={tema}
                      />
                    )
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-display font-semibold tracking-tight flex items-center gap-2 text-[var(--texto-principal)]">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                          style={{
                            backgroundColor: tema === 'rojo' ? '#ef4444' : obj.color,
                          }}
                        />
                        {obj.nombre}
                      </span>
                      <span
                        className={`font-mono text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${
                          obj.altitud > 5
                            ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                            : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)]'
                        }`}
                      >
                        {visibilidad.etiqueta}
                      </span>
                    </div>

                    <div className="dato-tabular text-xs flex flex-wrap items-center justify-between gap-2 text-[var(--texto-secundario)] font-mono">
                      <span className="flex items-center gap-1 text-[var(--texto-principal)]">
                        <Compass className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                        {obj.direccion} (
                        <NumeroAnimado
                          valor={obj.acimut}
                          decimales={obtenerDecimalesNumero(obj.acimut)}
                          sufijo="°"
                        />
                        )
                      </span>
                      <span>
                        Alt:{' '}
                        <NumeroAnimado
                          valor={obj.altitud}
                          decimales={obtenerDecimalesNumero(obj.altitud)}
                          sufijo="°"
                        />
                      </span>
                      <span>
                        Mag: <NumeroAnimado valor={obj.magnitud} decimales={1} />
                      </span>
                      {obj.faseLunar && obj.iluminacion !== undefined && (
                        <span>
                          {obj.faseLunar} (
                          <NumeroAnimado valor={obj.iluminacion} decimales={0} sufijo="%" />)
                        </span>
                      )}
                    </div>

                    {/* Arco SVG y barra visual HUD de elevación sobre el horizonte (0° a 90°) */}
                    <div className="mt-2 space-y-1" data-elevacion-planeta={obj.id}>
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--texto-secundario)]">
                        <span className="inline-flex items-center gap-1.5">
                          <svg
                            width="22"
                            height="13"
                            viewBox="0 0 22 13"
                            aria-hidden="true"
                            focusable="false"
                            data-arco-elevacion={obj.id}
                            className="shrink-0 overflow-visible"
                          >
                            <path
                              d="M 2 11 A 9 9 0 0 1 20 11"
                              fill="none"
                              stroke={coloresArco.pista}
                              strokeWidth={2}
                              strokeLinecap="round"
                            />
                            {porcentajeElevacion > 0 && (
                              <path
                                d="M 2 11 A 9 9 0 0 1 20 11"
                                fill="none"
                                stroke={coloresArco.arco}
                                strokeWidth={2}
                                strokeLinecap="round"
                                pathLength={1}
                                strokeDasharray="1"
                                strokeDashoffset={
                                  mostrarProgreso ? Number((1 - fraccionElevacion).toFixed(3)) : 1
                                }
                                data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
                                style={
                                  movimientoReducido
                                    ? undefined
                                    : {
                                        transition: `stroke-dashoffset 520ms var(--curva-desaceleracion-orbital) ${retrasoIndicadorMs}ms`,
                                      }
                                }
                              />
                            )}
                          </svg>
                          <span className="etiqueta-telemetria text-[9px]">Elevación 0°–90°</span>
                        </span>
                        <span className="dato-tabular text-[var(--texto-principal)] truncate">
                          {obj.altitud > 0 ? (
                            <>
                              <NumeroAnimado
                                valor={obj.altitud}
                                decimales={obtenerDecimalesNumero(obj.altitud)}
                                sufijo="°"
                              />
                              {' · '}
                              {bandaElevacion}
                            </>
                          ) : (
                            bandaElevacion
                          )}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`Elevación de ${obj.nombre} sobre el horizonte`}
                        aria-valuemin={0}
                        aria-valuemax={90}
                        aria-valuenow={altitudAcotada}
                        className={`barra-telemetria w-full h-1.5 ${
                          tema === 'rojo' ? 'bg-[#450a0a]/75 border-[#991b1b]' : ''
                        }`}
                      >
                        <div
                          className={`barra-telemetria-relleno ${claseRellenoElevacion}`}
                          style={{
                            width: mostrarProgreso ? `${porcentajeElevacion}%` : '0%',
                            ...(movimientoReducido
                              ? { transition: 'none' }
                              : {
                                  transitionDelay: `${retrasoIndicadorMs}ms`,
                                }),
                            ...(tema === 'rojo'
                              ? {
                                  backgroundImage:
                                    'linear-gradient(90deg, #991b1b 0%, #dc2626 55%, #ef4444 100%)',
                                }
                              : {}),
                          }}
                        />
                      </div>
                    </div>

                    {obj.tipo === 'luna' && lunarData && (
                      <div className="mt-1.5 text-[11px] font-mono opacity-75 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>
                          Edad: <NumeroAnimado valor={lunarData.ageDays} decimales={1} sufijo=" d" />
                        </span>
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
                <div className="px-4 pb-3.5 pt-0 flex justify-end">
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
            </TarjetaSpotlight>
          );
        })}
      </RejillaEscalonada>
    </div>
  );
}

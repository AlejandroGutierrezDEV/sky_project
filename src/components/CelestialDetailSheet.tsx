import { useEffect, useId, useRef } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  BookText,
  Camera,
  Check,
  Compass,
  Eye,
  EyeOff,
  Map as MapIcon,
  RotateCcw,
  Sparkles,
  Telescope,
  X,
} from 'lucide-react';
import { CelestialPreview } from './CelestialPreview';
import { GraficaCurvaAltitud } from './GraficaCurvaAltitud';
import { resolverColoresEstrellaBV } from '../data/celestialDetails';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import type { DatosCurvaAltitudNocturna, TemaVisual } from '../types/astronomy';
import type {
  CelestialCategory,
  CelestialTechnicalSheet,
  CelestialVisualSpec,
  LiveEphemerisSnapshot,
  SheetLoadStatus,
} from '../types/celestialDetails';

export interface CelestialDetailSheetProps {
  isOpen: boolean;
  status: SheetLoadStatus;
  sheet: CelestialTechnicalSheet | null;
  fallbackName?: string;
  fallbackSubtitle?: string;
  ephemeris: LiveEphemerisSnapshot | null;
  errorMessage: string | null;
  tema: TemaVisual;
  onMinimize: () => void;
  onCloseAll: () => void;
  onRetry?: () => void;
  onApuntarEnBrujula?: () => void;
  onSimularEnTelescopio?: () => void;
  onEncuadrarEnAstrofoto?: () => void;
  objetivoSesion?: EntradaObjetivoSesion | null;
  esObjetivoEnSesion?: boolean;
  onToggleObjetivo?: (astro: EntradaObjetivoSesion) => void;
  observadoEnCuaderno?: boolean;
  onRegistrarEnCuaderno?: () => void;
  /** Curva horaria de altitud nocturna precalculada (memoizada por claveDiaCivil + ubicación + astroId) */
  datosCurvaAltitud?: DatosCurvaAltitudNocturna | null;
  /** Instante UTC activo para dibujar la línea vertical de hora actual sin recalcular la curva */
  instanteActualMs?: number;
}

const ETIQUETA_CATEGORIA: Readonly<Record<CelestialCategory, string>> = {
  planet: 'Planeta',
  constellation: 'Constelación',
  galaxy: 'Galaxia',
  star: 'Estrella',
  moon: 'Luna',
  sun: 'Sol',
  deep_sky: 'Cielo profundo',
};

function obtenerClasesTelonFondo(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000]/95';
  }
  if (tema === 'claro') {
    return 'bg-slate-900/25 backdrop-blur-md';
  }
  return 'bg-slate-950/60 backdrop-blur-md';
}

function obtenerClasesPanel(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000]/95 border-red-600 text-[#ef4444] shadow-[0_-12px_40px_rgba(0,0,0,0.98)]';
  }
  if (tema === 'claro') {
    return 'bg-slate-50/96 border-slate-300 text-slate-900 shadow-[0_-16px_44px_rgba(15,23,42,0.2)] backdrop-blur-md';
  }
  return 'bg-slate-950/94 border-cyan-400/30 text-slate-100 shadow-[0_-20px_54px_rgba(0,0,0,0.78)] backdrop-blur-md';
}

function obtenerClasesCabecera(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] border-red-800/80';
  if (tema === 'claro') return 'bg-white/80 border-slate-200/90';
  return 'bg-slate-900/60 border-cyan-400/15';
}

function obtenerClasesTextoSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-[#dc2626]';
  if (tema === 'claro') return 'text-slate-600';
  return 'text-slate-400';
}

function obtenerClasesBadgeCategoria(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/60 text-[#ef4444]';
  if (tema === 'claro') return 'border-sky-300 bg-sky-50 text-sky-900';
  return 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200';
}

function obtenerClasesBadgeHorizonte(tema: TemaVisual, visible: boolean): string {
  if (!visible) {
    if (tema === 'rojo') return 'border-red-800 bg-[#000000] text-[#dc2626]';
    if (tema === 'claro') return 'border-slate-300 bg-slate-200/80 text-slate-700';
    return 'border-slate-700 bg-slate-900/80 text-slate-300';
  }
  if (tema === 'rojo') return 'border-red-500 bg-red-950/75 text-[#ef4444]';
  if (tema === 'claro') return 'border-emerald-400 bg-emerald-50 text-emerald-900';
  return 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
}

function obtenerClasesTarjetaMetrica(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800/80 bg-[#000000] shadow-[inset_0_1px_0_rgba(220,38,38,0.18)]';
  }
  if (tema === 'claro') {
    return 'border-slate-200/95 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]';
  }
  return 'border-slate-800/95 bg-slate-900/75 shadow-[inset_0_1px_0_rgba(148,163,184,0.09)]';
}

function obtenerClasesBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/80 text-[#ef4444] hover:bg-red-950';
  if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  return 'border-sky-500/60 bg-sky-600 text-white hover:bg-sky-500';
}

function obtenerClasesBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-800 text-[#ef4444] hover:bg-red-950/60';
  if (tema === 'claro') return 'border-slate-300 text-slate-800 hover:bg-slate-200/70';
  return 'border-slate-700 text-slate-200 hover:bg-slate-800/80';
}

function obtenerClasesBotonObjetivo(tema: TemaVisual, activo: boolean): string {
  if (!activo) return obtenerClasesBotonSecundario(tema);
  if (tema === 'rojo') return 'border-red-500 bg-red-950/90 text-[#ef4444]';
  if (tema === 'claro') return 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700';
  return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 hover:bg-cyan-500/30';
}

function obtenerClasesAlerta(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/40 text-[#ef4444]';
  if (tema === 'claro') return 'border-rose-300 bg-rose-50 text-rose-900';
  return 'border-rose-500/40 bg-rose-500/10 text-rose-200';
}

function formatearGrados(valor: number): string {
  return Number.isFinite(valor) ? `${valor.toFixed(1)}°` : '—';
}

function renderEstadoEfemerides(
  ephemeris: LiveEphemerisSnapshot | null,
  tema: TemaVisual
) {
  if (!ephemeris) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-medium ${obtenerClasesBadgeHorizonte(
            tema,
            ephemeris.isAboveHorizon
          )}`}
        >
          {ephemeris.isAboveHorizon ? (
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          {ephemeris.isAboveHorizon ? 'Visible ahora' : 'Bajo el horizonte'}
        </span>
        {typeof ephemeris.magnitude === 'number' && Number.isFinite(ephemeris.magnitude) && (
          <span
            className={`dato-tabular px-2.5 py-1 rounded-full border font-mono text-[11px] font-medium ${obtenerClasesTarjetaMetrica(
              tema
            )}`}
          >
            Mag {ephemeris.magnitude.toFixed(1)}
          </span>
        )}
      </div>

      <div
        className={`grid grid-cols-2 divide-x divide-current/10 p-2.5 rounded-xl border text-center font-mono text-xs ${obtenerClasesTarjetaMetrica(
          tema
        )}`}
      >
        <div className="px-2">
          <span
            className={`etiqueta-telemetria block text-[10px] ${obtenerClasesTextoSecundario(
              tema
            )}`}
          >
            Altitud actual
          </span>
          <span className="dato-tabular mt-0.5 block text-sm font-semibold">
            {formatearGrados(ephemeris.altitudeDeg)}
          </span>
        </div>
        <div className="px-2">
          <span
            className={`etiqueta-telemetria block text-[10px] ${obtenerClasesTextoSecundario(
              tema
            )}`}
          >
            Azimut actual
          </span>
          <span className="dato-tabular mt-0.5 block text-sm font-semibold">
            {formatearGrados(ephemeris.azimuthDeg)}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Panel/drawer desplegable accesible con vista dividida en 2 columnas:
 * representación visual grande a la izquierda + ficha astronómica y consejos a la derecha.
 */
export function CelestialDetailSheet({
  isOpen,
  status,
  sheet,
  fallbackName = 'Objeto celeste',
  fallbackSubtitle = 'Objeto del catálogo celeste',
  ephemeris,
  errorMessage,
  tema,
  onMinimize,
  onCloseAll,
  onRetry,
  onApuntarEnBrujula,
  onSimularEnTelescopio,
  onEncuadrarEnAstrofoto,
  objetivoSesion = null,
  esObjetivoEnSesion = false,
  onToggleObjetivo,
  observadoEnCuaderno = false,
  onRegistrarEnCuaderno,
  datosCurvaAltitud = null,
  instanteActualMs,
}: Readonly<CelestialDetailSheetProps>) {
  const tituloId = useId();
  const encabezadoFocoRef = useRef<HTMLDivElement | null>(null);
  const elementoPrevioRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      elementoPrevioRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      encabezadoFocoRef.current?.focus();
      return;
    }

    const previo = elementoPrevioRef.current;
    elementoPrevioRef.current = null;
    if (previo && previo.isConnected) {
      previo.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      elementoPrevioRef.current = null;
    };
  }, []);

  if (!isOpen) return null;

  const tituloVisible = sheet?.name ?? fallbackName;
  const tieneIndiceBV =
    typeof ephemeris?.indiceColorBV === 'number' && Number.isFinite(ephemeris.indiceColorBV);
  const infoEspectral = resolverColoresEstrellaBV(ephemeris?.indiceColorBV, tema);
  const visualFallback: CelestialVisualSpec = {
    kind: 'star_render',
    primaryColor: infoEspectral.colorPrimario,
    secondaryColor: infoEspectral.colorSecundario,
    altText: tieneIndiceBV
      ? `Representación estelar espectral de ${tituloVisible} (${infoEspectral.clase}, color ${infoEspectral.descripcionColor})`
      : `Representación estelar genérica de ${tituloVisible}`,
  };

  return (
    <div
      data-modal-superior="true"
      onPointerDown={(evento) => {
        if (evento.target === evento.currentTarget) {
          onMinimize();
        }
      }}
      className={`fixed inset-0 z-[60] flex items-end justify-center px-2 sm:px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-colors duration-200 motion-reduce:transition-none ${obtenerClasesTelonFondo(
        tema
      )}`}
    >
      <aside
        role="dialog"
        aria-modal="false"
        aria-labelledby={tituloId}
        className={`w-full max-w-5xl mx-auto rounded-2xl border overflow-hidden flex flex-col max-h-[82dvh] transition-all duration-200 motion-reduce:transition-none ${obtenerClasesPanel(
          tema
        )}`}
      >
        {/* Cabecera fija con foco inicial accesible y controles de acción */}
        <header
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0 ${obtenerClasesCabecera(
            tema
          )}`}
        >
          <div
            ref={encabezadoFocoRef}
            tabIndex={-1}
            className="flex items-center gap-2 min-w-0 rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
          >
            <Compass className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
            <span
              className={`etiqueta-telemetria text-[11px] font-semibold truncate ${obtenerClasesTextoSecundario(
                tema
              )}`}
            >
              Ficha técnica · Modo Foco
            </span>
            {observadoEnCuaderno && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold shrink-0 ${obtenerClasesBadgeHorizonte(
                  tema,
                  true
                )}`}
              >
                <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Observado</span>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRegistrarEnCuaderno && (
              <button
                type="button"
                onClick={onRegistrarEnCuaderno}
                aria-haspopup="dialog"
                aria-label={`Registrar ${tituloVisible} en el Cuaderno de Campo`}
                className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonSecundario(
                  tema
                )}`}
              >
                <BookText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Registrar en Cuaderno</span>
              </button>
            )}
            {onApuntarEnBrujula && (
              <button
                type="button"
                onClick={onApuntarEnBrujula}
                aria-haspopup="dialog"
                aria-label={`Apuntar hacia ${tituloVisible} en la Brújula 3D`}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonSecundario(
                  tema
                )}`}
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Apuntar en Brújula 3D</span>
              </button>
            )}

            {onSimularEnTelescopio && (
              <button
                type="button"
                onClick={onSimularEnTelescopio}
                aria-label={`Simular ${tituloVisible} en el visor de telescopio`}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonSecundario(
                  tema
                )}`}
              >
                <Telescope className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ver en telescopio</span>
              </button>
            )}

            {onEncuadrarEnAstrofoto && (
              <button
                type="button"
                onClick={onEncuadrarEnAstrofoto}
                aria-label={`Encuadrar ${tituloVisible} en el Estudio de Astrofotografía`}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonSecundario(
                  tema
                )}`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Encuadrar en Astrofoto</span>
              </button>
            )}

            {objetivoSesion && onToggleObjetivo && (
              <button
                type="button"
                aria-pressed={esObjetivoEnSesion}
                onClick={() => onToggleObjetivo(objetivoSesion)}
                className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonObjetivo(
                  tema,
                  esObjetivoEnSesion
                )}`}
              >
                {esObjetivoEnSesion ? (
                  <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>Objetivo esta noche</span>
              </button>
            )}

            <button
              type="button"
              onClick={onMinimize}
              aria-label="Ver en mapa y ocultar ficha manteniendo el foco"
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonPrimario(
                tema
              )}`}
            >
              <MapIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Ver en mapa
            </button>

            <button
              type="button"
              onClick={onCloseAll}
              aria-label="Cerrar ficha y mostrar todo el cielo"
              className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasesBotonSecundario(
                tema
              )}`}
            >
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              Cerrar y ver todo
            </button>
          </div>
        </header>

        {/* Cuerpo con scroll interno fluido para móvil y escritorio */}
        <div className="overflow-y-auto p-4 md:p-6">
          {status === 'loading' && (
            <div
              role="status"
              aria-live="polite"
              className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start"
            >
              <div className="md:col-span-5 space-y-3">
                <div className="aspect-square w-full max-w-68 mx-auto rounded-2xl border border-current/15 bg-current/10 animate-pulse motion-reduce:animate-none" />
                {renderEstadoEfemerides(ephemeris, tema)}
              </div>
              <div className="md:col-span-7 space-y-4">
                <h2 id={tituloId} className="text-xl font-bold">
                  {tituloVisible}
                </h2>
                <p className="text-xs opacity-75">Cargando ficha técnica astronómica…</p>
                <div className="space-y-2 animate-pulse motion-reduce:animate-none">
                  <div className="h-3.5 rounded bg-current/15 w-5/6" />
                  <div className="h-3.5 rounded bg-current/15 w-full" />
                  <div className="h-3.5 rounded bg-current/15 w-3/4" />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 animate-pulse motion-reduce:animate-none">
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div key={idx} className="h-14 rounded-xl border border-current/15 bg-current/10" />
                  ))}
                </div>
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-5 space-y-3">
                <CelestialPreview
                  key={`error-${tituloVisible}`}
                  visual={visualFallback}
                  category="star"
                  tema={tema}
                />
                {renderEstadoEfemerides(ephemeris, tema)}
              </div>
              <div className="md:col-span-7 space-y-4">
                <div>
                  <h2 id={tituloId} className="text-xl font-bold">
                    {tituloVisible}
                  </h2>
                  <p className="text-xs opacity-75 mt-0.5">{fallbackSubtitle}</p>
                </div>

                <div
                  role="alert"
                  className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${obtenerClasesAlerta(
                    tema
                  )}`}
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      {errorMessage ??
                        'No se pudo cargar la ficha técnica completa. Seguimos mostrando sus coordenadas efeméricas en vivo.'}
                    </p>
                  </div>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className="min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-current/40 hover:bg-current/10 font-medium cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Reintentar carga
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {status === 'empty' && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-5 space-y-3">
                <CelestialPreview
                  key={`empty-${tituloVisible}`}
                  visual={visualFallback}
                  category="star"
                  tema={tema}
                />
                {renderEstadoEfemerides(ephemeris, tema)}
              </div>
              <div className="md:col-span-7 space-y-4">
                <div>
                  <span
                    className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full border mb-2 ${obtenerClasesBadgeCategoria(
                      tema
                    )}`}
                  >
                    Catálogo celeste
                  </span>
                  <h2 id={tituloId} className="text-xl font-bold">
                    {tituloVisible}
                  </h2>
                  <p className="text-xs opacity-75 mt-0.5">{fallbackSubtitle}</p>
                </div>

                <p className="text-sm leading-relaxed opacity-85">
                  Este objeto aún no dispone de una ficha divulgativa ampliada en el catálogo
                  offline, pero puedes consultar su posición en tiempo real y mantenerlo aislado en
                  la bóveda 3D y el planisferio 2D.
                </p>

                {ephemeris && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className={`p-3 rounded-xl border ${obtenerClasesTarjetaMetrica(tema)}`}>
                      <span
                        className={`etiqueta-telemetria block text-[10px] ${obtenerClasesTextoSecundario(
                          tema
                        )}`}
                      >
                        Estado
                      </span>
                      <span className="mt-1 block text-sm font-semibold">
                        {ephemeris.isAboveHorizon ? 'Sobre horizonte' : 'Bajo horizonte'}
                      </span>
                    </div>
                    <div className={`p-3 rounded-xl border ${obtenerClasesTarjetaMetrica(tema)}`}>
                      <span
                        className={`etiqueta-telemetria block text-[10px] ${obtenerClasesTextoSecundario(
                          tema
                        )}`}
                      >
                        Altitud
                      </span>
                      <span className="dato-tabular mt-1 block text-sm font-mono font-semibold">
                        {formatearGrados(ephemeris.altitudeDeg)}
                      </span>
                    </div>
                    <div className={`p-3 rounded-xl border ${obtenerClasesTarjetaMetrica(tema)}`}>
                      <span
                        className={`etiqueta-telemetria block text-[10px] ${obtenerClasesTextoSecundario(
                          tema
                        )}`}
                      >
                        Azimut
                      </span>
                      <span className="dato-tabular mt-1 block text-sm font-mono font-semibold">
                        {formatearGrados(ephemeris.azimuthDeg)}
                      </span>
                    </div>
                    {tieneIndiceBV && typeof ephemeris.indiceColorBV === 'number' && (
                      <div className={`p-3 rounded-xl border col-span-2 sm:col-span-3 ${obtenerClasesTarjetaMetrica(tema)}`}>
                        <span
                          className={`etiqueta-telemetria block text-[10px] ${obtenerClasesTextoSecundario(
                            tema
                          )}`}
                        >
                          Color espectral (índice B−V)
                        </span>
                        <span className="text-sm font-semibold flex flex-wrap items-center gap-2 mt-1">
                          <span
                            aria-hidden="true"
                            className="w-3 h-3 rounded-full border border-current/30 shrink-0"
                            style={{ backgroundColor: infoEspectral.colorPrimario }}
                          />
                          <span>{infoEspectral.clase}</span>
                          <span
                            className={`dato-tabular font-mono text-xs ${obtenerClasesTextoSecundario(
                              tema
                            )}`}
                          >
                            B−V {ephemeris.indiceColorBV >= 0 ? `+${ephemeris.indiceColorBV.toFixed(2)}` : ephemeris.indiceColorBV.toFixed(2)} · {infoEspectral.temperatura}
                          </span>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {datosCurvaAltitud && datosCurvaAltitud.puntos.length > 0 && (
                  <section aria-label="Visibilidad esta noche" className="space-y-2.5">
                    <h3
                      className={`etiqueta-telemetria text-[11px] font-semibold ${obtenerClasesTextoSecundario(
                        tema
                      )}`}
                    >
                      Visibilidad esta noche
                    </h3>
                    <GraficaCurvaAltitud
                      datos={datosCurvaAltitud}
                      tema={tema}
                      instanteActualMs={instanteActualMs}
                    />
                  </section>
                )}
              </div>
            </div>
          )}

          {status === 'ready' && sheet && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Columna Izquierda: Visual grande + categoría + estado efemérico en vivo */}
              <div className="md:col-span-5 space-y-3.5">
                <CelestialPreview
                  key={sheet.id}
                  visual={sheet.visual}
                  category={sheet.category}
                  tema={tema}
                />

                <div className="flex justify-center">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${obtenerClasesBadgeCategoria(
                      tema
                    )}`}
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    {ETIQUETA_CATEGORIA[sheet.category]}
                  </span>
                </div>

                {renderEstadoEfemerides(ephemeris, tema)}
              </div>

              {/* Columna Derecha: Descripción, métricas técnicas y consejos */}
              <div className="md:col-span-7 space-y-5">
                <div className="border-b border-current/10 pb-3">
                  <h2 id={tituloId} className="text-2xl font-bold tracking-tight">
                    {sheet.name}
                  </h2>
                  <p className={`text-sm mt-0.5 ${obtenerClasesTextoSecundario(tema)}`}>
                    {sheet.subtitle}
                  </p>
                </div>

                <p className="text-sm leading-relaxed opacity-90">{sheet.description}</p>

                {sheet.metrics.length > 0 && (
                  <section aria-label="Datos astronómicos principales" className="space-y-2.5">
                    <h3
                      className={`etiqueta-telemetria text-[11px] font-semibold ${obtenerClasesTextoSecundario(
                        tema
                      )}`}
                    >
                      Datos astronómicos
                    </h3>
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {sheet.metrics.map((metric) => (
                        <div
                          key={metric.label}
                          className={`px-3 py-2.5 rounded-xl border ${obtenerClasesTarjetaMetrica(tema)}`}
                        >
                          <dt
                            className={`etiqueta-telemetria text-[10px] truncate ${obtenerClasesTextoSecundario(
                              tema
                            )}`}
                          >
                            {metric.label}
                          </dt>
                          <dd className="dato-tabular text-sm font-semibold font-mono mt-1 break-words">
                            {metric.value}
                            {metric.unit ? (
                              <span
                                className={`text-[11px] font-sans font-normal ml-1 ${obtenerClasesTextoSecundario(
                                  tema
                                )}`}
                              >
                                {metric.unit}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}

                {datosCurvaAltitud && datosCurvaAltitud.puntos.length > 0 && (
                  <section aria-label="Visibilidad esta noche" className="space-y-2.5">
                    <h3
                      className={`etiqueta-telemetria text-[11px] font-semibold ${obtenerClasesTextoSecundario(
                        tema
                      )}`}
                    >
                      Visibilidad esta noche
                    </h3>
                    <GraficaCurvaAltitud
                      datos={datosCurvaAltitud}
                      tema={tema}
                      instanteActualMs={instanteActualMs}
                    />
                  </section>
                )}

                {sheet.observationTips.length > 0 && (
                  <section aria-label="Consejos de observación" className="space-y-2.5">
                    <h3
                      className={`etiqueta-telemetria text-[11px] font-semibold ${obtenerClasesTextoSecundario(
                        tema
                      )}`}
                    >
                      Consejos de observación
                    </h3>
                    <ul
                      className={`space-y-2 p-3 rounded-xl border text-xs sm:text-sm leading-relaxed ${obtenerClasesTarjetaMetrica(
                        tema
                      )}`}
                    >
                      {sheet.observationTips.map((tip, idx) => (
                        <li key={idx} className="flex items-start gap-2.5">
                          <span
                            aria-hidden="true"
                            className="mt-1.5 w-1.5 h-1.5 rounded-full bg-current opacity-65 shrink-0"
                          />
                          <span className="opacity-95">{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

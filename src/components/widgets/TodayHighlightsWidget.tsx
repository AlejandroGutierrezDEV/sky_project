import { useId, useRef } from 'react';
import {
  AlertTriangle,
  Clock,
  Eye,
  Moon,
  Orbit,
  RefreshCw,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useSecuenciaCinetica } from '../../hooks/useSecuenciaCinetica';
import type { DailyHighlightItem, TemaVisual } from '../../types/astronomy';
import { formatearHoraEnZona } from '../../utils/lunarCalculations';
import { calcularRetrasoEscalonado } from '../../utils/movimientoCinetico';
import { NumeroAnimado } from '../ui/NumeroAnimado';
import { RejillaEscalonada } from '../ui/RejillaEscalonada';
import { TarjetaSpotlight } from '../ui/TarjetaSpotlight';

export interface TodayHighlightsWidgetProps {
  items: DailyHighlightItem[];
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  timezone: string;
  locationName?: string;
  tema: TemaVisual;
  claseTarjeta: string;
  onRetry: () => void;
  onSelectTimestamp?: (date: Date) => void;
  /** Cuando es `true`, usa rejilla de 1–2 columnas adecuada para paneles laterales. */
  compacto?: boolean;
}

const ETIQUETA_CATEGORIA: Readonly<Record<DailyHighlightItem['category'], string>> = {
  lunar: 'Lunar',
  solar: 'Solar',
  planetary: 'Planetario',
  meteor: 'Meteoros',
  visibility: 'Visibilidad',
};

const ETIQUETA_PRIORIDAD: Readonly<Record<DailyHighlightItem['priority'], string>> = {
  1: 'Clave hoy',
  2: 'Destacado',
  3: 'Referencia',
};

function renderIconoCategoria(
  category: DailyHighlightItem['category'],
  claseColor: string
) {
  const props = { className: `w-4 h-4 shrink-0 ${claseColor}`, 'aria-hidden': true as const };
  switch (category) {
    case 'lunar':
      return <Moon {...props} />;
    case 'solar':
      return <Sun {...props} />;
    case 'planetary':
      return <Orbit {...props} />;
    case 'meteor':
      return <Sparkles {...props} />;
    case 'visibility':
      return <Eye {...props} />;
  }
}

function obtenerClaseIconoCategoria(
  tema: TemaVisual,
  category: DailyHighlightItem['category']
): string {
  if (tema === 'rojo') return 'text-red-500';
  if (tema === 'claro') {
    switch (category) {
      case 'lunar':
        return 'text-indigo-700';
      case 'solar':
        return 'text-amber-700';
      case 'planetary':
        return 'text-sky-700';
      case 'meteor':
        return 'text-violet-700';
      case 'visibility':
        return 'text-emerald-700';
    }
  }
  switch (category) {
    case 'lunar':
      return 'text-indigo-300';
    case 'solar':
      return 'text-amber-300';
    case 'planetary':
      return 'text-cyan-300';
    case 'meteor':
      return 'text-fuchsia-300';
    case 'visibility':
      return 'text-emerald-300';
  }
}

function obtenerClaseContenedorIcono(
  tema: TemaVisual,
  category: DailyHighlightItem['category']
): string {
  if (tema === 'rojo') return 'border-red-800/80 bg-red-950/55';
  if (tema === 'claro') {
    switch (category) {
      case 'lunar':
        return 'border-indigo-200 bg-indigo-50/90';
      case 'solar':
        return 'border-amber-200 bg-amber-50/90';
      case 'planetary':
        return 'border-sky-200 bg-sky-50/90';
      case 'meteor':
        return 'border-violet-200 bg-violet-50/90';
      case 'visibility':
        return 'border-emerald-200 bg-emerald-50/90';
    }
  }
  switch (category) {
    case 'lunar':
      return 'border-indigo-400/25 bg-indigo-500/12';
    case 'solar':
      return 'border-amber-400/25 bg-amber-500/12';
    case 'planetary':
      return 'border-cyan-400/25 bg-cyan-500/12';
    case 'meteor':
      return 'border-fuchsia-400/25 bg-fuchsia-500/12';
    case 'visibility':
      return 'border-emerald-400/25 bg-emerald-500/12';
  }
}

function obtenerClaseBadge(
  tema: TemaVisual,
  priority: DailyHighlightItem['priority']
): string {
  if (tema === 'rojo') {
    if (priority === 1) return 'border-red-500/90 bg-red-950/80 text-red-400';
    if (priority === 2) return 'border-red-700/85 bg-red-950/45 text-red-500';
    return 'border-red-900/90 bg-black text-red-500';
  }
  if (tema === 'claro') {
    if (priority === 1) return 'border-sky-700/35 bg-sky-100/90 text-sky-900';
    if (priority === 2) return 'border-emerald-700/30 bg-emerald-50/90 text-emerald-900';
    return 'border-slate-300/90 bg-slate-100/90 text-slate-700';
  }
  if (priority === 1) return 'border-cyan-400/45 bg-cyan-500/15 text-cyan-100';
  if (priority === 2) return 'border-emerald-400/38 bg-emerald-500/14 text-emerald-200';
  return 'border-slate-600/60 bg-slate-800/75 text-slate-200';
}

function obtenerClaseBordeItem(
  tema: TemaVisual,
  priority: DailyHighlightItem['priority']
): string {
  if (tema === 'rojo') {
    return priority === 1
      ? 'border-red-600/85 bg-red-950/28 hover:border-red-500'
      : 'border-red-900/75 bg-black/75 hover:border-red-700';
  }
  if (tema === 'claro') {
    return priority === 1
      ? 'border-sky-300/90 bg-white/95 hover:border-sky-500 shadow-xs'
      : 'border-slate-200/90 bg-white/80 hover:border-slate-300';
  }
  return priority === 1
    ? 'border-cyan-400/38 bg-slate-900/78 hover:border-cyan-400/65 shadow-[inset_0_1px_0_rgba(125,211,252,0.12)]'
    : 'border-current/15 bg-slate-950/45 hover:border-sky-400/40';
}

function obtenerClaseBotonVerHora(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-700/85 bg-red-950/40 text-red-400 hover:bg-red-950/80 hover:border-red-500';
  }
  if (tema === 'claro') {
    return 'border-sky-700/30 bg-sky-50/80 text-sky-900 hover:bg-sky-100 hover:border-sky-600/50';
  }
  return 'border-sky-400/30 bg-sky-500/10 text-sky-100 hover:bg-sky-500/20 hover:border-sky-400/55';
}

function obtenerClaseBotonReintento(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-600 bg-red-950/70 text-red-400 hover:bg-red-950';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25';
}

function obtenerClaseErrorCaja(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-700 bg-red-950/40 text-red-400';
  if (tema === 'claro') return 'border-rose-300 bg-rose-50 text-rose-800';
  return 'border-rose-500/40 bg-rose-500/10 text-rose-200';
}

function obtenerClaseSkeleton(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-950/60';
  if (tema === 'claro') return 'bg-slate-200';
  return 'bg-slate-700/60';
}

function obtenerPorcentajeRelevancia(priority: DailyHighlightItem['priority']): number {
  if (priority === 1) return 100;
  if (priority === 2) return 68;
  return 40;
}

function obtenerClaseRellenoPrioridad(
  tema: TemaVisual,
  priority: DailyHighlightItem['priority']
): string {
  if (tema === 'rojo') {
    return priority === 1 ? 'bg-[#ef4444]' : 'bg-[#dc2626]';
  }
  if (tema === 'claro') {
    if (priority === 1) return 'bg-sky-600';
    if (priority === 2) return 'bg-emerald-600';
    return 'bg-slate-400';
  }
  if (priority === 1) return 'bg-cyan-400';
  if (priority === 2) return 'bg-emerald-400';
  return 'bg-slate-500';
}

function obtenerClasePistaPrioridad(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#450a0a]';
  if (tema === 'claro') return 'bg-slate-200/90';
  return 'bg-slate-800/80';
}

const SKELETON_SLOTS = [0, 1, 2, 3] as const;

export function TodayHighlightsWidget({
  items,
  isLoading,
  error,
  lastUpdated,
  timezone,
  locationName,
  tema,
  claseTarjeta,
  onRetry,
  onSelectTimestamp,
  compacto = false,
}: Readonly<TodayHighlightsWidgetProps>) {
  const headingId = useId();
  const seccionRef = useRef<HTMLElement | null>(null);
  const { activa: secuenciaActiva, movimientoReducido } = useSecuenciaCinetica(seccionRef);
  const claseSkeleton = obtenerClaseSkeleton(tema);
  const claseRejilla = compacto
    ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5'
    : 'grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5';
  const horaActualizacion = lastUpdated
    ? formatearHoraEnZona(lastUpdated, timezone)
    : null;
  const mostrarProgreso = secuenciaActiva || movimientoReducido;

  return (
    <section
      ref={seccionRef}
      aria-labelledby={headingId}
      className={`p-4 md:p-5 rounded-2xl border space-y-4 ${claseTarjeta}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles
            className={`w-4 h-4 shrink-0 ${obtenerClaseIconoCategoria(tema, 'planetary')}`}
            aria-hidden="true"
          />
          <h2
            id={headingId}
            className="font-display font-semibold text-sm uppercase tracking-wider opacity-95"
          >
            Destacados de hoy
          </h2>
          {!isLoading && !error && items.length > 0 && (
            <span
              className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseBadge(
                tema,
                2
              )}`}
            >
              <NumeroAnimado valor={items.length} />
            </span>
          )}
          {locationName && (
            <span className="text-xs opacity-65 truncate hidden sm:inline">
              · {locationName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-mono opacity-80">
          <span
            className="px-2.5 py-0.5 rounded-full border border-current/20 bg-current/5"
            title="Zona horaria IANA aplicada a los horarios de hoy"
          >
            {timezone}
          </span>
          {horaActualizacion && !isLoading && !error && (
            <span className="hidden sm:inline dato-tabular opacity-85">
              Act. {horaActualizacion}
            </span>
          )}
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            aria-label="Actualizar destacados de hoy"
            title="Actualizar destacados de hoy"
            className="inline-flex items-center justify-center min-w-11 min-h-11 sm:min-w-8 sm:min-h-8 rounded-lg border border-current/20 hover:bg-current/10 cursor-pointer disabled:opacity-50 transition-colors motion-reduce:transition-none"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? 'motion-safe:animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Estado Loading: skeletons con altura estable para evitar CLS */}
      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Calculando destacados astronómicos de hoy"
          className={claseRejilla}
        >
          {SKELETON_SLOTS.map((slot) => (
            <div
              key={slot}
              className="min-h-[142px] p-4 rounded-xl border border-current/15 bg-current/5 flex flex-col justify-between gap-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className={`h-4 w-24 rounded-md motion-safe:animate-pulse ${claseSkeleton}`} />
                <div className={`h-5 w-16 rounded-full motion-safe:animate-pulse ${claseSkeleton}`} />
              </div>
              <div className="space-y-1.5">
                <div className={`h-4 w-4/5 rounded-md motion-safe:animate-pulse ${claseSkeleton}`} />
                <div className={`h-3 w-full rounded-md motion-safe:animate-pulse ${claseSkeleton}`} />
                <div className={`h-3 w-2/3 rounded-md motion-safe:animate-pulse ${claseSkeleton}`} />
              </div>
              <div className={`h-3 w-20 rounded-md motion-safe:animate-pulse ${claseSkeleton}`} />
            </div>
          ))}
        </div>
      )}

      {/* Estado Error con botón de reintento accesible */}
      {!isLoading && error && (
        <div
          role="alert"
          className={`min-h-[126px] p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${obtenerClaseErrorCaja(
            tema
          )}`}
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-sm">
                No se pudieron cargar los destacados de hoy
              </p>
              <p className="text-xs opacity-90">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onRetry}
            aria-label="Reintentar carga de destacados de hoy"
            className={`min-h-11 sm:min-h-9 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer shrink-0 transition-colors motion-reduce:transition-none ${obtenerClaseBotonReintento(
              tema
            )}`}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Reintentar
          </button>
        </div>
      )}

      {/* Estado Empty / Fallback */}
      {!isLoading && !error && items.length === 0 && (
        <div
          role="status"
          aria-live="polite"
          className="min-h-[126px] p-4 rounded-xl border border-current/15 bg-current/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-1">
            <p className="font-semibold text-sm">
              Sin destacados disponibles para esta configuración
            </p>
            <p className="text-xs opacity-75">
              Comprueba las coordenadas del observatorio o actualiza para recalcular las efemérides de hoy.
            </p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            aria-label="Recalcular destacados de hoy"
            className={`min-h-11 sm:min-h-9 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer shrink-0 transition-colors motion-reduce:transition-none ${obtenerClaseBotonReintento(
              tema
            )}`}
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Recalcular
          </button>
        </div>
      )}

      {/* Lista semántica de tarjetas priorizadas con entrada escalonada */}
      {!isLoading && !error && items.length > 0 && (
        <RejillaEscalonada como="ul" pasoMs={45} maximoMs={220} className={claseRejilla}>
          {items.map((item, indice) => {
            const tieneHoraValida =
              item.timestamp instanceof Date && !Number.isNaN(item.timestamp.getTime());
            const horaFormateada = tieneHoraValida
              ? formatearHoraEnZona(item.timestamp, timezone)
              : null;
            const iconoColor = obtenerClaseIconoCategoria(tema, item.category);
            const badgeTexto = item.badgeText ?? ETIQUETA_PRIORIDAD[item.priority];
            const porcentajeRelevancia = obtenerPorcentajeRelevancia(item.priority);
            const retrasoBarraMs = movimientoReducido
              ? 0
              : calcularRetrasoEscalonado({ indice, inicioMs: 60, pasoMs: 45, maximoMs: 240 });

            return (
              <TarjetaSpotlight
                como="li"
                key={item.id}
                className={`min-h-[146px] p-4 sm:p-4.5 rounded-2xl flex flex-col justify-between gap-3.5 tarjeta-interactiva-escritorio ${obtenerClaseBordeItem(
                  tema,
                  item.priority
                )}`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-[10.5px] font-mono font-medium uppercase tracking-wider opacity-85">
                      <span
                        className={`w-6 h-6 rounded-lg border inline-flex items-center justify-center shrink-0 ${obtenerClaseContenedorIcono(
                          tema,
                          item.category
                        )}`}
                      >
                        {renderIconoCategoria(item.category, iconoColor)}
                      </span>
                      <span>{ETIQUETA_CATEGORIA[item.category]}</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-semibold tracking-wide px-2.5 py-0.5 rounded-full border shrink-0 ${obtenerClaseBadge(
                        tema,
                        item.priority
                      )}`}
                    >
                      {badgeTexto}
                    </span>
                  </div>

                  {/* Barra sutil de relevancia diaria ligada a la secuencia cinética */}
                  <div
                    aria-hidden="true"
                    className={`h-1 w-full rounded-full overflow-hidden ${obtenerClasePistaPrioridad(
                      tema
                    )}`}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${obtenerClaseRellenoPrioridad(
                        tema,
                        item.priority
                      )}`}
                      style={{
                        width: mostrarProgreso ? `${porcentajeRelevancia}%` : '0%',
                        ...(movimientoReducido
                          ? { transition: 'none' }
                          : { transitionDelay: `${retrasoBarraMs}ms` }),
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-display font-semibold text-sm sm:text-[15px] leading-snug tracking-tight">
                      {item.title}
                    </h3>
                    <p className="text-xs opacity-80 leading-relaxed">{item.subtitle}</p>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-current/10 flex items-center justify-between gap-2.5 text-[11px] font-mono">
                  {tieneHoraValida && item.timestamp && horaFormateada ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 dato-tabular font-semibold opacity-90">
                        <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                        <time dateTime={item.timestamp.toISOString()} className="dato-tabular">
                          {horaFormateada}
                        </time>
                      </span>
                      {onSelectTimestamp && (
                        <button
                          type="button"
                          onClick={() => onSelectTimestamp(item.timestamp as Date)}
                          aria-label={`Ver ${item.title} a las ${horaFormateada} en el mapa celeste`}
                          className={`min-h-11 sm:min-h-7 inline-flex items-center px-3 sm:px-2.5 py-1 sm:py-0.5 rounded-lg border font-sans text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonVerHora(
                            tema
                          )}`}
                        >
                          Ver hora
                        </button>
                      )}
                    </>
                  ) : (
                    <span className="opacity-70">{ETIQUETA_PRIORIDAD[item.priority]}</span>
                  )}
                </div>
              </TarjetaSpotlight>
            );
          })}
        </RejillaEscalonada>
      )}
    </section>
  );
}

import { useId } from 'react';
import { CalendarClock, Sparkles, Eclipse, ArrowUpRight, Moon } from 'lucide-react';
import type {
  EventoCeleste,
  InterferenciaLunarLluvia,
  TemaVisual,
} from '../types/astronomy';
import {
  ZONA_HORARIA_POR_DEFECTO,
  formatearFechaCortaEnZona,
} from '../utils/lunarCalculations';

interface EventsPanelProps {
  eventos: EventoCeleste[];
  tema: TemaVisual;
  claseTarjeta: string;
  timezone?: string;
  onSeleccionarFecha: (fecha: Date) => void;
  onContarMeteoros?: (lluviaId?: string) => void;
  /** Cuando es `true`, omite borde exterior para integrarse dentro de un panel contenedor. */
  sinMarco?: boolean;
}

function formatearBadgeDias(dias: number): string {
  if (dias < 0) return 'Ayer';
  if (dias === 0) return '¡Hoy!';
  if (dias === 1) return 'Mañana';
  return `En ${dias} días`;
}

function obtenerClaseIconoEvento(tema: TemaVisual, tipo: EventoCeleste['tipo']): string {
  if (tema === 'rojo') return 'text-red-500';
  if (tema === 'claro') return tipo === 'lluvia' ? 'text-amber-700' : 'text-sky-700';
  return tipo === 'lluvia' ? 'text-amber-400' : 'text-sky-400';
}

function obtenerClaseBadgeDias(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 text-red-500';
  if (tema === 'claro') return 'border-sky-700/40 bg-sky-50 text-sky-800';
  return 'border-sky-500/40 bg-sky-500/10 text-sky-400';
}

function formatearInsigniaLunar(
  iluminacionLunarPico: number,
  interferenciaLunar?: InterferenciaLunarLluvia
): string {
  const porcentaje = Math.max(0, Math.min(100, Math.round(iluminacionLunarPico)));
  if (interferenciaLunar === 'favorable') return `Luna ${porcentaje}% · Favorable`;
  if (interferenciaLunar === 'moderada') return `Luna ${porcentaje}% · Moderada`;
  if (interferenciaLunar === 'desfavorable') return `Luna ${porcentaje}% · Brillante`;
  return `Luna ${porcentaje}%`;
}

function obtenerClaseBadgeLunar(
  tema: TemaVisual,
  interferenciaLunar?: InterferenciaLunarLluvia
): string {
  if (tema === 'rojo') {
    if (interferenciaLunar === 'desfavorable') {
      return 'border-red-500 bg-red-950/80 text-red-500 font-semibold';
    }
    if (interferenciaLunar === 'moderada') {
      return 'border-red-600/80 bg-red-950/50 text-red-400';
    }
    return 'border-red-700/70 bg-red-950/30 text-red-400';
  }

  if (tema === 'claro') {
    if (interferenciaLunar === 'favorable') {
      return 'border-emerald-700/35 bg-emerald-50 text-emerald-900';
    }
    if (interferenciaLunar === 'moderada') {
      return 'border-amber-700/35 bg-amber-50 text-amber-900';
    }
    if (interferenciaLunar === 'desfavorable') {
      return 'border-rose-700/35 bg-rose-50 text-rose-900';
    }
    return 'border-slate-400/50 bg-slate-100 text-slate-800';
  }

  if (interferenciaLunar === 'favorable') {
    return 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300';
  }
  if (interferenciaLunar === 'moderada') {
    return 'border-amber-400/35 bg-amber-500/10 text-amber-300';
  }
  if (interferenciaLunar === 'desfavorable') {
    return 'border-rose-400/40 bg-rose-500/10 text-rose-300';
  }
  return 'border-slate-500/40 bg-slate-500/10 text-slate-300';
}

export function EventsPanel({
  eventos,
  tema,
  claseTarjeta,
  timezone = ZONA_HORARIA_POR_DEFECTO,
  onSeleccionarFecha,
  onContarMeteoros,
  sinMarco = false,
}: Readonly<EventsPanelProps>) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className={
        sinMarco ? 'space-y-3' : `p-4 rounded-2xl border space-y-3 ${claseTarjeta}`
      }
    >
      <div className="flex items-center justify-between">
        <h2 id={headingId} className="font-semibold text-sm uppercase tracking-wider opacity-75 flex items-center gap-2">
          <CalendarClock className="w-4 h-4" aria-hidden="true" /> Próximos Eventos Celestes
        </h2>
        <span className="text-[11px] opacity-60">Lluvias y Eclipses</span>
      </div>

      <div className="space-y-2.5">
        {eventos.map((ev) => {
          const fechaTexto = formatearFechaCortaEnZona(ev.fechaPico, timezone);

          const claseHoverEvento =
            tema === 'rojo'
              ? 'hover:border-red-600/80'
              : tema === 'claro'
                ? 'hover:border-slate-300 hover:shadow-md'
                : 'hover:border-sky-500/40';

          return (
            <div
              key={ev.id}
              className={`tarjeta-3d p-3.5 rounded-xl border border-current/15 bg-current/5 flex flex-col gap-1.5 ${claseHoverEvento}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-bold text-sm flex items-center gap-1.5">
                  {ev.tipo === 'lluvia' ? (
                    <Sparkles
                      className={`w-3.5 h-3.5 shrink-0 ${obtenerClaseIconoEvento(tema, 'lluvia')}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Eclipse
                      className={`w-3.5 h-3.5 shrink-0 ${obtenerClaseIconoEvento(tema, 'eclipse')}`}
                      aria-hidden="true"
                    />
                  )}
                  {ev.titulo}
                </span>

                <span
                  className={`text-[11px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${obtenerClaseBadgeDias(
                    tema
                  )}`}
                >
                  {formatearBadgeDias(ev.diasRestantes)}
                </span>
              </div>

              <div className="text-xs opacity-80 font-mono flex flex-wrap items-center justify-between gap-2">
                <span>
                  {fechaTexto} · {ev.resumen}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {ev.tipo === 'lluvia' && onContarMeteoros && (
                    <button
                      type="button"
                      onClick={() => onContarMeteoros(ev.lluviaId)}
                      aria-label={`Contar meteoros de ${ev.titulo}`}
                      className={`inline-flex items-center gap-1 min-h-11 sm:min-h-9 px-3 sm:px-2.5 py-1 rounded-lg border cursor-pointer font-sans font-medium transition-colors ${
                        tema === 'rojo'
                          ? 'border-red-600 bg-red-950/60 text-red-400 hover:bg-red-950'
                          : tema === 'claro'
                            ? 'border-sky-700/40 bg-sky-50 text-sky-900 hover:bg-sky-100'
                            : 'border-cyan-400/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" aria-hidden="true" /> Contar meteoros
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSeleccionarFecha(ev.fechaPico)}
                    aria-label={`Ver ${ev.titulo} en el mapa celeste`}
                    className="inline-flex items-center gap-1 min-h-11 sm:min-h-9 px-3 sm:px-2.5 py-1 rounded-lg border border-current/25 hover:bg-current/10 no-underline hover:opacity-100 cursor-pointer font-sans font-medium transition-colors"
                  >
                    Ver en mapa <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] opacity-65">{ev.detalle}</p>
                {ev.tipo === 'lluvia' && ev.iluminacionLunarPico !== undefined && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${obtenerClaseBadgeLunar(
                      tema,
                      ev.interferenciaLunar
                    )}`}
                  >
                    <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                    {formatearInsigniaLunar(ev.iluminacionLunarPico, ev.interferenciaLunar)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

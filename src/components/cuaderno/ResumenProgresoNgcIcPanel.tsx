import { useId, useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import type {
  FiltroEstadoCatalogoNgcIc,
  FiltroPrefijoNgcIc,
  ResumenProgresoNgcIc,
  TemaVisual,
} from '../../types/astronomy';

export interface ResumenProgresoNgcIcPanelProps {
  resumen: ResumenProgresoNgcIc;
  tema: TemaVisual;
  variante: 'barra' | 'detalle';
  filtroEstado?: FiltroEstadoCatalogoNgcIc;
  onCambiarFiltroEstado?: (estado: FiltroEstadoCatalogoNgcIc) => void;
  filtroPrefijo?: FiltroPrefijoNgcIc;
  onCambiarFiltroPrefijo?: (prefijo: FiltroPrefijoNgcIc) => void;
  filtroConstelacion?: string;
  onCambiarFiltroConstelacion?: (constelacion: string) => void;
  textoBusqueda?: string;
  onCambiarTextoBusqueda?: (texto: string) => void;
  onLimpiarFiltros?: () => void;
  hayFiltrosActivos?: boolean;
}

const OPCIONES_ESTADO: readonly {
  id: FiltroEstadoCatalogoNgcIc;
  etiqueta: string;
}[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'pendientes', etiqueta: 'Pendientes' },
  { id: 'observados', etiqueta: 'Observados' },
];

const OPCIONES_PREFIJO: readonly {
  id: FiltroPrefijoNgcIc;
  etiqueta: string;
}[] = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'NGC', etiqueta: 'NGC' },
  { id: 'IC', etiqueta: 'IC' },
];

function obtenerClaseContenedor(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-900/80 bg-black text-red-400';
  }
  if (tema === 'claro') {
    return 'border-slate-200 bg-white text-slate-900';
  }
  return 'border-slate-800 bg-slate-900/55 text-slate-100';
}

function obtenerClaseSubtarjeta(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-900/70 bg-black text-red-400';
  }
  if (tema === 'claro') {
    return 'border-slate-200 bg-slate-50 text-slate-800';
  }
  return 'border-slate-800/80 bg-slate-950/50 text-slate-200';
}

function obtenerClaseAcento(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-red-500';
  if (tema === 'claro') return 'text-sky-700';
  return 'text-cyan-300';
}

function obtenerClaseFoco(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';
}

function obtenerClasePistaBarra(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-950/60 border-red-900/70';
  if (tema === 'claro') return 'bg-slate-200/80 border-slate-300/70';
  return 'bg-slate-800/80 border-slate-700/70';
}

function obtenerClaseRellenoBarra(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-500';
  if (tema === 'claro') return 'bg-sky-600';
  return 'bg-cyan-400';
}

function obtenerClaseChip(tema: TemaVisual, activo: boolean): string {
  if (!activo) {
    if (tema === 'rojo') {
      return 'border-red-900/80 bg-black text-red-500/80 hover:bg-red-950/40';
    }
    if (tema === 'claro') {
      return 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100';
    }
    return 'border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800';
  }
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/80 text-red-400 font-semibold';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-slate-50 font-semibold';
  }
  return 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 font-semibold';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800/80 bg-black text-red-400 placeholder:text-red-700 [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-400 [color-scheme:dark]';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-400 hover:bg-red-950/60';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

/**
 * Panel compacto y reutilizable de progreso del catálogo curado NGC/IC (`/76`).
 * - Variante `barra`: tira de progreso y filtros cruzados para `SeccionExplorar.tsx`.
 * - Variante `detalle`: resumen completo (prefijos, tipos y constelaciones desplegables)
 *   para `CuadernoObservacionModal.tsx`.
 */
export function ResumenProgresoNgcIcPanel({
  resumen,
  tema,
  variante,
  filtroEstado = 'todos',
  onCambiarFiltroEstado,
  filtroPrefijo = 'todos',
  onCambiarFiltroPrefijo,
  filtroConstelacion = '',
  onCambiarFiltroConstelacion,
  textoBusqueda = '',
  onCambiarTextoBusqueda,
  onLimpiarFiltros,
  hayFiltrosActivos = false,
}: Readonly<ResumenProgresoNgcIcPanelProps>) {
  const [constelacionesAbiertas, setConstelacionesAbiertas] = useState(false);
  const idListaConstelaciones = useId();
  const idSelectConstelacion = useId();
  const idInputBusqueda = useId();

  const claseFoco = obtenerClaseFoco(tema);
  const claseAcento = obtenerClaseAcento(tema);
  const anchoBarraPct = Math.max(0, Math.min(100, resumen.porcentajeTotal));

  if (variante === 'barra') {
    return (
      <div
        className={`rounded-xl border p-3 space-y-3 min-w-0 ${obtenerClaseContenedor(tema)}`}
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Sparkles className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span className="etiqueta-telemetria text-xs font-semibold uppercase tracking-wider">
                Progreso NGC/IC
              </span>
              <span className="dato-tabular font-mono text-xs font-bold">
                {resumen.observadosTotal}/{resumen.totalCatalogo}
              </span>
              <span className="dato-tabular font-mono text-xs opacity-80">
                ({resumen.porcentajeTotal}%)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono opacity-80">
              <span className="dato-tabular">
                NGC {resumen.porPrefijo.ngc.observados}/{resumen.porPrefijo.ngc.total}
              </span>
              <span aria-hidden="true">·</span>
              <span className="dato-tabular">
                IC {resumen.porPrefijo.ic.observados}/{resumen.porPrefijo.ic.total}
              </span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Progreso total del catálogo NGC e IC"
            aria-valuenow={resumen.porcentajeTotal}
            aria-valuemin={0}
            aria-valuemax={100}
            className={`h-2 w-full rounded-full border overflow-hidden ${obtenerClasePistaBarra(
              tema
            )}`}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${obtenerClaseRellenoBarra(
                tema
              )}`}
              style={{ width: `${anchoBarraPct}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {onCambiarFiltroEstado && (
            <div
              role="group"
              aria-label="Filtrar catálogo NGC/IC por estado"
              className="flex flex-wrap items-center gap-1.5"
            >
              {OPCIONES_ESTADO.map(({ id, etiqueta }) => {
                const activo = filtroEstado === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => onCambiarFiltroEstado(id)}
                    className={`min-h-11 sm:min-h-9 px-3 rounded-xl border text-xs whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChip(
                      tema,
                      activo
                    )} ${claseFoco}`}
                  >
                    {etiqueta}
                  </button>
                );
              })}
            </div>
          )}

          {onCambiarFiltroPrefijo && (
            <div
              role="group"
              aria-label="Filtrar catálogo NGC/IC por prefijo"
              className="flex flex-wrap items-center gap-1.5"
            >
              {OPCIONES_PREFIJO.map(({ id, etiqueta }) => {
                const activo = filtroPrefijo === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => onCambiarFiltroPrefijo(id)}
                    className={`min-h-11 sm:min-h-9 px-3 rounded-xl border text-xs font-mono whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChip(
                      tema,
                      activo
                    )} ${claseFoco}`}
                  >
                    {etiqueta}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 min-w-0">
          {onCambiarTextoBusqueda && (
            <div className="relative sm:col-span-6 min-w-0">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id={idInputBusqueda}
                type="search"
                value={textoBusqueda}
                onChange={(e) => onCambiarTextoBusqueda(e.target.value)}
                aria-label="Buscar en el catálogo NGC e IC"
                placeholder="Buscar NGC 7000, Roseta, C49..."
                className={`w-full min-w-0 min-h-11 pl-9 ${
                  textoBusqueda.length > 0 ? 'pr-11' : 'pr-3'
                } rounded-xl border text-xs sm:text-sm transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                  tema
                )} ${claseFoco}`}
              />
              {textoBusqueda.length > 0 && (
                <button
                  type="button"
                  onClick={() => onCambiarTextoBusqueda('')}
                  aria-label="Limpiar búsqueda NGC/IC"
                  className={`absolute right-0 top-1/2 -translate-y-1/2 grid place-items-center min-w-11 min-h-11 rounded-r-xl opacity-80 hover:opacity-100 cursor-pointer ${claseFoco}`}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {onCambiarFiltroConstelacion && (
            <div className="sm:col-span-4 min-w-0">
              <label htmlFor={idSelectConstelacion} className="sr-only">
                Filtrar por constelación
              </label>
              <select
                id={idSelectConstelacion}
                value={filtroConstelacion}
                onChange={(e) => onCambiarFiltroConstelacion(e.target.value)}
                className={`w-full min-w-0 min-h-11 px-3 rounded-xl border text-xs sm:text-sm transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                  tema
                )} ${claseFoco}`}
              >
                <option value="">Todas las constelaciones ({resumen.porConstelacion.length})</option>
                {resumen.porConstelacion.map((item) => (
                  <option key={item.constelacion} value={item.constelacion}>
                    {obtenerNombreConstelacionIAU(item.constelacion)} ({item.constelacion}) ·{' '}
                    {item.observados}/{item.total}
                  </option>
                ))}
              </select>
            </div>
          )}

          {onLimpiarFiltros && hayFiltrosActivos && (
            <div className="sm:col-span-2 flex items-stretch">
              <button
                type="button"
                onClick={onLimpiarFiltros}
                className={`w-full min-h-11 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Limpiar</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Variante 'detalle' para CuadernoObservacionModal.tsx
  return (
    <section
      aria-label="Progreso del catálogo NGC e IC"
      className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 min-w-0 ${obtenerClaseContenedor(
        tema
      )}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold uppercase tracking-wider opacity-85 flex items-center gap-1.5">
            <Sparkles className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
            <span>Progreso NGC/IC (/{resumen.totalCatalogo})</span>
          </h3>
          <p className="text-[11px] opacity-75 mt-0.5">
            Calculado sobre la bitácora completa, independiente de los filtros del historial.
          </p>
        </div>

        <div className="flex items-baseline gap-1.5 shrink-0">
          <span className="dato-tabular font-mono text-base sm:text-lg font-bold">
            {resumen.observadosTotal}/{resumen.totalCatalogo}
          </span>
          <span className="dato-tabular font-mono text-xs opacity-80">
            ({resumen.porcentajeTotal}%)
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Progreso total del catálogo NGC e IC"
        aria-valuenow={resumen.porcentajeTotal}
        aria-valuemin={0}
        aria-valuemax={100}
        className={`h-2.5 w-full rounded-full border overflow-hidden ${obtenerClasePistaBarra(
          tema
        )}`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${obtenerClaseRellenoBarra(
            tema
          )}`}
          style={{ width: `${anchoBarraPct}%` }}
        />
      </div>

      <div className="grid grid-cols-2 gap-2 min-w-0">
        <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseSubtarjeta(tema)}`}>
          <span className="block text-[10px] uppercase tracking-wider opacity-70">Catálogo NGC</span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span className="dato-tabular font-mono text-sm font-bold">
              {resumen.porPrefijo.ngc.observados}/{resumen.porPrefijo.ngc.total}
            </span>
            <span className="dato-tabular font-mono text-[11px] opacity-75">
              {resumen.porPrefijo.ngc.porcentaje}%
            </span>
          </div>
        </div>

        <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseSubtarjeta(tema)}`}>
          <span className="block text-[10px] uppercase tracking-wider opacity-70">Catálogo IC</span>
          <div className="flex items-baseline justify-between gap-2 mt-0.5">
            <span className="dato-tabular font-mono text-sm font-bold">
              {resumen.porPrefijo.ic.observados}/{resumen.porPrefijo.ic.total}
            </span>
            <span className="dato-tabular font-mono text-[11px] opacity-75">
              {resumen.porPrefijo.ic.porcentaje}%
            </span>
          </div>
        </div>
      </div>

      {resumen.porTipo.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium opacity-75">Desglose por tipo</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {resumen.porTipo.map((item) => (
              <div
                key={item.tipo}
                className={`min-w-0 px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${obtenerClaseSubtarjeta(
                  tema
                )}`}
              >
                <span className="truncate min-w-0">{item.etiqueta}</span>
                <span className="dato-tabular font-mono text-[11px] opacity-85 shrink-0">
                  {item.observados}/{item.total} · {item.porcentaje}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {resumen.porConstelacion.length > 0 && (
        <div className="pt-1">
          <button
            type="button"
            aria-expanded={constelacionesAbiertas}
            aria-controls={idListaConstelaciones}
            onClick={() => setConstelacionesAbiertas((prev) => !prev)}
            className={`w-full min-h-11 px-3 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
              tema
            )} ${claseFoco}`}
          >
            <span className="truncate">
              Avance por constelación ({resumen.porConstelacion.length})
            </span>
            {constelacionesAbiertas ? (
              <ChevronUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
            )}
          </button>

          {constelacionesAbiertas && (
            <ul
              id={idListaConstelaciones}
              aria-label="Progreso NGC/IC por constelación"
              className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1"
            >
              {resumen.porConstelacion.map((item) => (
                <li
                  key={item.constelacion}
                  className={`min-w-0 px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs ${obtenerClaseSubtarjeta(
                    tema
                  )}`}
                >
                  <span className="truncate min-w-0">
                    {obtenerNombreConstelacionIAU(item.constelacion)}{' '}
                    <span className="font-mono text-[10px] opacity-70">({item.constelacion})</span>
                  </span>
                  <span className="dato-tabular font-mono text-[11px] shrink-0">
                    {item.observados}/{item.total} · {item.porcentaje}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

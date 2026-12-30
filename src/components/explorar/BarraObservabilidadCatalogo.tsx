import { Eye, Mountain, SlidersHorizontal, Telescope } from 'lucide-react';
import type {
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
  FiltroObservabilidadCatalogo,
  ResumenObservabilidadCatalogo,
  TemaVisual,
} from '../../types/astronomy';
import { ETIQUETA_FILTRO_OBSERVABILIDAD } from '../../utils/astronomia/observabilidadReal';

export interface BarraObservabilidadCatalogoProps {
  resumen: ResumenObservabilidadCatalogo;
  filtroActivo: FiltroObservabilidadCatalogo;
  onCambiarFiltro: (filtro: FiltroObservabilidadCatalogo) => void;
  tema: TemaVisual;
  porcentajeCieloObstruido?: number;
  onIrAMaletinOptico?: () => void;
}

export interface InsigniaObservabilidadObjetoProps {
  evaluacion: EvaluacionObservabilidadObjeto;
  tema: TemaVisual;
}

function obtenerClaseEstadoObservabilidad(
  estado: EstadoObservabilidadReal,
  tema: TemaVisual
): string {
  if (tema === 'rojo') {
    switch (estado) {
      case 'facil':
        return 'border-red-500 bg-red-950/75 text-red-400';
      case 'moderada':
      case 'parcial_horizonte':
        return 'border-red-600/80 bg-red-950/50 text-red-400';
      case 'reto_cielo_equipo':
      case 'oculta_horizonte':
        return 'border-red-800/90 bg-black text-red-500';
      case 'no_alcanza_horizonte':
      case 'sin_datos':
        return 'border-red-900/70 bg-black text-red-600';
    }
  }

  if (tema === 'claro') {
    switch (estado) {
      case 'facil':
        return 'border-emerald-700/40 bg-emerald-50 text-emerald-800';
      case 'moderada':
        return 'border-sky-700/40 bg-sky-50 text-sky-900';
      case 'parcial_horizonte':
        return 'border-amber-700/45 bg-amber-50 text-amber-900';
      case 'reto_cielo_equipo':
        return 'border-orange-700/40 bg-orange-50 text-orange-900';
      case 'oculta_horizonte':
        return 'border-rose-700/40 bg-rose-50 text-rose-900';
      case 'no_alcanza_horizonte':
      case 'sin_datos':
        return 'border-slate-300 bg-slate-100 text-slate-600';
    }
  }

  switch (estado) {
    case 'facil':
      return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300';
    case 'moderada':
      return 'border-sky-400/45 bg-sky-500/15 text-sky-200';
    case 'parcial_horizonte':
      return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
    case 'reto_cielo_equipo':
      return 'border-orange-400/45 bg-orange-500/15 text-orange-200';
    case 'oculta_horizonte':
      return 'border-rose-400/45 bg-rose-500/15 text-rose-200';
    case 'no_alcanza_horizonte':
    case 'sin_datos':
      return 'border-slate-600/50 bg-slate-800/60 text-slate-400';
  }
}

function formatearDecimalEs(valor: number): string {
  return valor.toFixed(1).replace('.', ',');
}

/**
 * Insignia compacta de observabilidad real para filas de catálogo (Messier y NGC/IC),
 * con soporte estricto de los 3 temas y altitud/culminación en zona horaria IANA.
 */
export function InsigniaObservabilidadObjeto({
  evaluacion,
  tema,
}: Readonly<InsigniaObservabilidadObjetoProps>) {
  const claseEstado = obtenerClaseEstadoObservabilidad(evaluacion.estado, tema);
  const textoCulminacion =
    evaluacion.horaCulminacion && evaluacion.estado !== 'no_alcanza_horizonte'
      ? ` · Máx ${Math.round(evaluacion.altitudMaximaGrados)}° (${evaluacion.horaCulminacion})`
      : '';

  return (
    <span
      title={evaluacion.motivoPrincipal}
      className={`dato-tabular inline-flex items-center font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${claseEstado}`}
    >
      {evaluacion.etiquetaCorta}
      {textoCulminacion}
    </span>
  );
}

/**
 * Barra compacta de observabilidad real por equipo, cielo (Bortle/Luna) y horizonte local.
 * Permite filtrar los catálogos Messier y NGC/IC con conteos en tiempo real y sin sobrecarga visual.
 */
export function BarraObservabilidadCatalogo({
  resumen,
  filtroActivo,
  onCambiarFiltro,
  tema,
  porcentajeCieloObstruido = 0,
  onIrAMaletinOptico,
}: Readonly<BarraObservabilidadCatalogoProps>) {
  const { contexto, modoEquipo, magnitudLimiteBase } = resumen;
  const esSimpleVista = modoEquipo === 'simple_vista';
  const limiteTexto = formatearDecimalEs(magnitudLimiteBase);

  const opcionesFiltro: ReadonlyArray<{
    id: FiltroObservabilidadCatalogo;
    etiqueta: string;
    conteo: number;
  }> = [
    {
      id: 'todos',
      etiqueta: ETIQUETA_FILTRO_OBSERVABILIDAD.todos,
      conteo: resumen.totalCatalogo,
    },
    {
      id: 'observables_noche',
      etiqueta: ETIQUETA_FILTRO_OBSERVABILIDAD.observables_noche,
      conteo: resumen.totalObservablesNoche,
    },
    {
      id: 'facil_o_moderada',
      etiqueta: ETIQUETA_FILTRO_OBSERVABILIDAD.facil_o_moderada,
      conteo: resumen.totalFacilOModerada,
    },
    {
      id: 'reto_apertura',
      etiqueta: ETIQUETA_FILTRO_OBSERVABILIDAD.reto_apertura,
      conteo: resumen.totalRetoApertura,
    },
    {
      id: 'bloqueados_horizonte',
      etiqueta: ETIQUETA_FILTRO_OBSERVABILIDAD.bloqueados_horizonte,
      conteo: resumen.totalBloqueadosHorizonte,
    },
  ];

  const claseContenedor =
    tema === 'rojo'
      ? 'border-red-900/80 bg-black text-red-400'
      : 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]/70 text-[var(--texto-principal)]';

  const claseChipInactivo =
    tema === 'rojo'
      ? 'border-red-900/80 bg-black text-red-500 hover:border-red-500 hover:text-red-400'
      : 'border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/70 text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]';

  const claseChipActivo =
    tema === 'rojo'
      ? 'border-red-500 bg-red-950/70 text-red-400 font-semibold'
      : 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] font-semibold';

  const claseInsigniaHorizonte =
    tema === 'rojo'
      ? 'border-red-700/80 bg-red-950/50 text-red-400'
      : tema === 'claro'
        ? 'border-amber-700/35 bg-amber-50 text-amber-900'
        : 'border-amber-400/40 bg-amber-500/12 text-amber-200';

  return (
    <div
      className={`rounded-xl border p-2.5 sm:p-3 space-y-2.5 min-w-0 ${claseContenedor}`}
      aria-label="Filtro de observabilidad real esta noche"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--texto-principal)] min-w-0">
            {esSimpleVista ? (
              <Eye className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
            ) : (
              <Telescope
                className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]"
                aria-hidden="true"
              />
            )}
            <span className="truncate">
              {esSimpleVista
                ? 'Evaluando a simple vista (sin telescopio activo)'
                : `${contexto.nombreEquipoActivo ?? 'Telescopio'} (${contexto.aperturaMm} mm)`}
            </span>
          </span>
          <span aria-hidden="true" className="text-[var(--texto-secundario)]">
            ·
          </span>
          <span className="dato-tabular text-[var(--texto-secundario)]">
            Bortle {contexto.escalaBortle} · Lím. ~{limiteTexto} mag (orientativo)
          </span>
          {!contexto.horizonteEsDespejado && (
            <span
              className={`dato-tabular inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${claseInsigniaHorizonte}`}
            >
              <Mountain className="w-3 h-3 shrink-0" aria-hidden="true" />
              Horizonte activo
              {porcentajeCieloObstruido > 0 ? ` (${Math.round(porcentajeCieloObstruido)} %)` : ''}
            </span>
          )}
        </div>

        {esSimpleVista && onIrAMaletinOptico && (
          <button
            type="button"
            onClick={onIrAMaletinOptico}
            className={`inline-flex items-center gap-1.5 min-h-11 sm:min-h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)] ${claseChipInactivo}`}
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" aria-hidden="true" />
            Configurar equipo
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Filtrar catálogo por observabilidad real esta noche"
        className="flex flex-wrap items-center gap-1.5"
      >
        {opcionesFiltro.map(({ id, etiqueta, conteo }) => {
          const activo = filtroActivo === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={activo}
              onClick={() => onCambiarFiltro(id)}
              className={`dato-tabular inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)] ${
                activo ? claseChipActivo : claseChipInactivo
              }`}
            >
              <span>{etiqueta}</span>
              <span className="font-mono text-[10px] opacity-85">({conteo})</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

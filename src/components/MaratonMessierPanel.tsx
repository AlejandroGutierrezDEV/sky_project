import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Filter,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { CATALOGO_MESSIER } from '../data/messier110';
import { normalizarTextoBusqueda } from '../hooks/useBuscadorAstros';
import { useCuadernoObservacion } from '../hooks/useCuadernoObservacion';
import type {
  FiltroEstadoMessier,
  ObjetivoMaratonMessier,
  TemaVisual,
} from '../types/astronomy';
import {
  ALTITUD_MINIMA_HORIZONTE_MARATON_DEG,
  ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG,
  calcularFechaReferenciaNocturnaMaraton,
  calcularResumenMaratonMessier,
  formatearEtiquetaTipoMessier,
} from '../utils/astronomia/maratonMessier';
import { formatearHoraEnZona, normalizarZonaHoraria } from '../utils/lunarCalculations';
import { azimuthToCardinal } from '../utils/skyProjection';
import { NumeroAnimado } from './ui/NumeroAnimado';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from './ui/PestanaDeslizante';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';

export interface MaratonMessierPanelProps {
  /** Callback opcional al pulsar "Ver en Bóveda" / "Ver siguiente en Bóveda". */
  onVerEnBoveda?: (objetivo: ObjetivoMaratonMessier) => void;
  /** Callback opcional al pulsar "Anotar en Cuaderno" (por defecto abre el cuaderno con el objeto pre-rellenado). */
  onAnotarEnCuaderno?: (objetivo: ObjetivoMaratonMessier) => void;
  /** Callback opcional al pulsar "Enviar al Planificador". */
  onEnviarAlPlanificador?: (objetivo: ObjetivoMaratonMessier) => void;
}

const CLASE_FOCO: Readonly<Record<TemaVisual, string>> = {
  oscuro:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950',
  claro:
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1 focus-visible:ring-offset-white',
  rojo: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444] focus-visible:ring-offset-1 focus-visible:ring-offset-black',
};

const CLASE_ACENTO: Readonly<Record<TemaVisual, string>> = {
  oscuro: 'text-cyan-300',
  claro: 'text-sky-700',
  rojo: 'text-[#ef4444]',
};

function obtenerClaseSuperficie(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-slate-200 bg-white text-slate-900';
  }
  return 'border-slate-800 bg-slate-900/65 text-slate-100';
}

function obtenerClaseTarjetaDestacada(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a]/45 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-300 bg-sky-50/80 text-slate-900';
  }
  return 'border-cyan-400/35 bg-cyan-950/25 text-slate-100';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444] hover:bg-[#991b1b]/50';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-cyan-400/60 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] placeholder:text-[#991b1b] [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-400 [color-scheme:dark]';
}

function obtenerClaseInsigniaEstado(tema: TemaVisual, observado: boolean): string {
  if (tema === 'rojo') {
    return observado
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (observado) {
    return tema === 'claro'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200';
  }
  return tema === 'claro'
    ? 'border-slate-300 bg-slate-100 text-slate-700'
    : 'border-slate-700 bg-slate-800/80 text-slate-300';
}

function obtenerClaseInsigniaAltitud(tema: TemaVisual, altitudDeg: number): string {
  const optima = altitudDeg >= ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG;
  const sobreHorizonte = altitudDeg > ALTITUD_MINIMA_HORIZONTE_MARATON_DEG;

  if (tema === 'rojo') {
    return optima
      ? 'border-[#dc2626] bg-[#450a0a]/75 text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (optima) {
    return tema === 'claro'
      ? 'border-sky-300 bg-sky-50 text-sky-900'
      : 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200';
  }
  if (sobreHorizonte) {
    return tema === 'claro'
      ? 'border-amber-300 bg-amber-50 text-amber-900'
      : 'border-amber-400/35 bg-amber-500/15 text-amber-200';
  }
  return tema === 'claro'
    ? 'border-slate-200 bg-slate-100 text-slate-600'
    : 'border-slate-700/80 bg-slate-900/70 text-slate-400';
}

function obtenerClasePistaBarra(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#450a0a] border border-[#991b1b]';
  if (tema === 'claro') return 'bg-slate-200';
  return 'bg-slate-800';
}

function obtenerClaseRellenoBarra(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#dc2626]';
  if (tema === 'claro') return 'bg-sky-600';
  return 'bg-cyan-400';
}

function obtenerClaseOptionSelect(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'bg-white text-slate-900';
  return 'bg-slate-900 text-slate-100';
}

function obtenerClaseAvisoPlanificador(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a]/70 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-900';
  }
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
}

/**
 * Panel interactivo del Desafío Maratón Messier (`/110`):
 * - Lee exclusivamente el progreso desde `useCuadernoObservacion` (SSOT).
 * - Calcula visibilidad y recomendación memoizada por día civil IANA (`fechaMediodiaCivil`) y ubicación.
 * - Ofrece filtros por estado (`PestanaDeslizante`), búsqueda rápida, filtro por constelación
 *   y acciones directas a la Bóveda Celeste y al Cuaderno de Campo.
 */
export function MaratonMessierPanel({
  onVerEnBoveda,
  onAnotarEnCuaderno,
  onEnviarAlPlanificador,
}: Readonly<MaratonMessierPanelProps> = {}) {
  const {
    tema,
    ubicacion,
    claveDiaCivil,
    fechaMediodiaCivil,
    irACieloConAstro,
    abrirCuadernoConContexto,
    idsEnSesion,
    toggleObjetivo,
  } = useObservatorio();

  const { registros } = useCuadernoObservacion();

  const [filtroEstado, setFiltroEstado] = useState<FiltroEstadoMessier>('todos');
  const [consulta, setConsulta] = useState('');
  const [constelacionSeleccionada, setConstelacionSeleccionada] = useState<string>('todas');
  const [avisoPlanificador, setAvisoPlanificador] = useState<string | null>(null);
  const timeoutAvisoPlanificadorRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutAvisoPlanificadorRef.current !== null) {
        window.clearTimeout(timeoutAvisoPlanificadorRef.current);
      }
    };
  }, []);

  const idInputBusqueda = useId();
  const idSelectConstelacion = useId();
  const idPanelLista = useId();

  const zonaHoraria = useMemo(
    () => normalizarZonaHoraria(ubicacion.timezone, ubicacion.latitud, ubicacion.longitud),
    [ubicacion.timezone, ubicacion.latitud, ubicacion.longitud]
  );

  // Memoizado por fechaMediodiaCivil (derivada de claveDiaCivil IANA) y coordenadas del observatorio,
  // nunca acoplado al reloj por segundo del Time-Lapse.
  const fechaReferenciaNocturna = useMemo(
    () =>
      calcularFechaReferenciaNocturnaMaraton(
        ubicacion.latitud,
        ubicacion.longitud,
        fechaMediodiaCivil
      ),
    [ubicacion.latitud, ubicacion.longitud, fechaMediodiaCivil]
  );

  const horaReferenciaTexto = useMemo(
    () => formatearHoraEnZona(fechaReferenciaNocturna, zonaHoraria),
    [fechaReferenciaNocturna, zonaHoraria]
  );

  const resumen = useMemo(
    () =>
      calcularResumenMaratonMessier({
        registros,
        latitud: ubicacion.latitud,
        longitud: ubicacion.longitud,
        fechaReferencia: fechaReferenciaNocturna,
      }),
    [registros, ubicacion.latitud, ubicacion.longitud, fechaReferenciaNocturna]
  );

  const opcionesFiltro = useMemo<ReadonlyArray<OpcionPestanaDeslizante<FiltroEstadoMessier>>>(
    () => [
      { id: 'todos', etiqueta: 'Todos', insignia: resumen.totalCatalogo },
      { id: 'pendientes', etiqueta: 'Pendientes', insignia: resumen.pendientes },
      { id: 'observados', etiqueta: 'Observados', insignia: resumen.observados },
    ],
    [resumen.totalCatalogo, resumen.pendientes, resumen.observados]
  );

  const objetivosFiltrados = useMemo(() => {
    const consultaNormalizada = normalizarTextoBusqueda(consulta);

    return resumen.objetivos.filter((objetivo) => {
      if (filtroEstado === 'pendientes' && objetivo.observado) return false;
      if (filtroEstado === 'observados' && !objetivo.observado) return false;
      if (
        constelacionSeleccionada !== 'todas' &&
        objetivo.codigoConstelacion !== constelacionSeleccionada
      ) {
        return false;
      }
      if (!consultaNormalizada) return true;

      const textoBuscable = normalizarTextoBusqueda(
        `${objetivo.id} ${objetivo.nombre} ${objetivo.nombreConstelacion} ${objetivo.codigoConstelacion} ${formatearEtiquetaTipoMessier(objetivo.tipo)}`
      );
      return textoBuscable.includes(consultaNormalizada);
    });
  }, [resumen.objetivos, filtroEstado, constelacionSeleccionada, consulta]);

  const mostrarAvisoPlanificador = useCallback((mensaje: string) => {
    setAvisoPlanificador(mensaje);
    if (timeoutAvisoPlanificadorRef.current !== null) {
      window.clearTimeout(timeoutAvisoPlanificadorRef.current);
    }
    timeoutAvisoPlanificadorRef.current = window.setTimeout(() => {
      setAvisoPlanificador(null);
      timeoutAvisoPlanificadorRef.current = null;
    }, 4000);
  }, []);

  const manejarVerEnBoveda = useCallback(
    (objetivo: ObjetivoMaratonMessier) => {
      if (onVerEnBoveda) {
        onVerEnBoveda(objetivo);
        return;
      }
      irACieloConAstro(objetivo.id, undefined, { abrirFicha: false });
    },
    [onVerEnBoveda, irACieloConAstro]
  );

  const manejarEnviarAlPlanificador = useCallback(
    (objetivo: ObjetivoMaratonMessier) => {
      if (onEnviarAlPlanificador) {
        onEnviarAlPlanificador(objetivo);
        mostrarAvisoPlanificador(`${objetivo.nombre} enviado al planificador nocturno.`);
        return;
      }

      const idSesion = `messier-${objetivo.id}`;
      if (idsEnSesion.has(idSesion)) {
        mostrarAvisoPlanificador(`${objetivo.nombre} ya está incluido en tu planificador nocturno.`);
        return;
      }

      const itemCatalogo = CATALOGO_MESSIER.find((m) => m.id === objetivo.id);
      if (!itemCatalogo) return;

      toggleObjetivo({
        id: idSesion,
        codigo: itemCatalogo.id,
        nombre: itemCatalogo.nombreComun ?? itemCatalogo.nombreNGC,
        categoria: 'messier',
        magnitud: itemCatalogo.magnitud,
        constelacion: objetivo.nombreConstelacion,
        raHoras: itemCatalogo.raHoras,
        decGrados: itemCatalogo.decGrados,
      });

      mostrarAvisoPlanificador(`${objetivo.nombre} añadido al planificador de sesión nocturna.`);
    },
    [onEnviarAlPlanificador, idsEnSesion, toggleObjetivo, mostrarAvisoPlanificador]
  );

  const manejarAnotarEnCuaderno = useCallback(
    (objetivo: ObjetivoMaratonMessier) => {
      if (onAnotarEnCuaderno) {
        onAnotarEnCuaderno(objetivo);
        return;
      }
      abrirCuadernoConContexto({
        astroId: objetivo.id,
        nombreAstro: objetivo.nombre,
      });
    },
    [onAnotarEnCuaderno, abrirCuadernoConContexto]
  );

  const claseFoco = CLASE_FOCO[tema];
  const claseAcento = CLASE_ACENTO[tema];
  const claseSuperficie = obtenerClaseSuperficie(tema);
  const claseBotonPrimario = obtenerClaseBotonPrimario(tema);
  const claseBotonSecundario = obtenerClaseBotonSecundario(tema);
  const claseInput = obtenerClaseInput(tema);
  const claseOption = obtenerClaseOptionSelect(tema);

  const porcentajeBarra = Math.max(0, Math.min(100, resumen.porcentajeGlobal));

  return (
    <section
      aria-label="Desafío Maratón Messier"
      className="space-y-4 min-w-0"
    >
      {/* Cabecera de progreso global */}
      <TarjetaSpotlight
        como="div"
        className={`rounded-2xl border p-4 space-y-3 min-w-0 ${claseSuperficie}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className={`text-[10px] uppercase tracking-[0.22em] font-mono ${claseAcento}`}>
              Desafío catálogo completo
            </p>
            <h3 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2">
              <Trophy className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Maratón Messier</span>
            </h3>
            <p className="text-xs opacity-75">
              Visibilidad nocturna calculada para {claveDiaCivil} · {horaReferenciaTexto} ({zonaHoraria})
            </p>
          </div>

          <div className="flex items-baseline gap-2 shrink-0">
            <span className="text-2xl sm:text-3xl font-bold font-mono">
              <NumeroAnimado valor={resumen.observados} />
              <span className="text-sm font-normal opacity-70"> / {resumen.totalCatalogo}</span>
            </span>
            <span
              className={`text-xs font-mono font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaEstado(
                tema,
                resumen.observados === resumen.totalCatalogo
              )}`}
            >
              <NumeroAnimado valor={resumen.porcentajeGlobal} decimales={1} sufijo="%" />
            </span>
          </div>
        </div>

        {/* Barra horizontal de progreso */}
        <div className="space-y-1.5">
          <div
            role="progressbar"
            aria-label="Progreso global del Maratón Messier"
            aria-valuenow={resumen.observados}
            aria-valuemin={0}
            aria-valuemax={resumen.totalCatalogo}
            className={`w-full h-2.5 rounded-full overflow-hidden ${obtenerClasePistaBarra(tema)}`}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${obtenerClaseRellenoBarra(
                tema
              )}`}
              style={{ width: `${porcentajeBarra}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] opacity-75 font-mono">
            <span>{resumen.observados} observados en cuaderno</span>
            <span>{resumen.pendientes} pendientes</span>
          </div>
        </div>
      </TarjetaSpotlight>

      {/* Aviso inline no intrusivo al enviar objetos al planificador */}
      {avisoPlanificador && (
        <p
          role="status"
          aria-live="polite"
          className={`text-xs px-3.5 py-2.5 rounded-xl border flex items-center gap-2 ${obtenerClaseAvisoPlanificador(
            tema
          )}`}
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{avisoPlanificador}</span>
        </p>
      )}

      {/* Tarjeta destacada: Siguiente objeto recomendado / Estado completado / Bajo horizonte */}
      <TarjetaSpotlight
        como="div"
        conHazBorde={resumen.siguienteRecomendado !== null}
        className={`rounded-2xl border p-4 space-y-3 min-w-0 ${obtenerClaseTarjetaDestacada(tema)}`}
      >
        {resumen.pendientes === 0 ? (
          <div className="flex flex-wrap items-center gap-3">
            <Trophy className={`w-6 h-6 shrink-0 ${claseAcento}`} aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-bold">
                ¡Maratón Messier completado! (110 / 110)
              </p>
              <p className="text-xs opacity-80">
                Has registrado los 110 objetos del catálogo Messier en tu Cuaderno de Campo.
              </p>
            </div>
          </div>
        ) : resumen.siguienteRecomendado !== null ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <p
                  className={`text-[10px] uppercase tracking-[0.2em] font-mono inline-flex items-center gap-1.5 ${claseAcento}`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Siguiente objeto recomendado</span>
                </p>
                <h4 className="text-base font-bold leading-snug break-words">
                  {resumen.siguienteRecomendado.nombre}
                </h4>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs opacity-85">
                  <span>{formatearEtiquetaTipoMessier(resumen.siguienteRecomendado.tipo)}</span>
                  <span>·</span>
                  <span>{resumen.siguienteRecomendado.nombreConstelacion}</span>
                  <span className="font-mono dato-tabular">
                    Mag {resumen.siguienteRecomendado.magnitud.toFixed(1)}
                  </span>
                  <span className="font-mono dato-tabular">
                    Alt {Math.round(resumen.siguienteRecomendado.altitudDeg)}° ·{' '}
                    {azimuthToCardinal(resumen.siguienteRecomendado.azimutDeg)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (resumen.siguienteRecomendado) {
                      manejarVerEnBoveda(resumen.siguienteRecomendado);
                    }
                  }}
                  aria-label={`Ver ${resumen.siguienteRecomendado.nombre} en la bóveda celeste con ruta de salto estelar`}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonPrimario} ${claseFoco}`}
                >
                  <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Ver siguiente en Bóveda</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (resumen.siguienteRecomendado) {
                      manejarEnviarAlPlanificador(resumen.siguienteRecomendado);
                    }
                  }}
                  aria-label={`Enviar ${resumen.siguienteRecomendado.nombre} al planificador de sesión nocturna`}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonSecundario} ${claseFoco}`}
                >
                  {idsEnSesion.has(`messier-${resumen.siguienteRecomendado.id}`) ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {idsEnSesion.has(`messier-${resumen.siguienteRecomendado.id}`)
                      ? 'En el Planificador'
                      : 'Enviar al Planificador'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (resumen.siguienteRecomendado) {
                      manejarAnotarEnCuaderno(resumen.siguienteRecomendado);
                    }
                  }}
                  aria-label={`Anotar ${resumen.siguienteRecomendado.nombre} en el cuaderno de campo`}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonSecundario} ${claseFoco}`}
                >
                  <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Anotar en Cuaderno</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <p className={`text-xs font-semibold uppercase tracking-wider ${claseAcento}`}>
              Sin objetos pendientes en altura óptima
            </p>
            <p className="text-xs opacity-85 leading-relaxed">
              Los objetos pendientes todavía no alcanzan los {ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG}°
              sobre el horizonte a las {horaReferenciaTexto}. La lista inferior ordena los pendientes
              por brillo y cercanía a la salida.
            </p>
          </div>
        )}
      </TarjetaSpotlight>

      {/* Filtros: PestanaDeslizante + buscador + constelación */}
      <div className="space-y-2.5 min-w-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <PestanaDeslizante<FiltroEstadoMessier>
            opciones={opcionesFiltro}
            valorActivo={filtroEstado}
            onChange={setFiltroEstado}
            ariaLabel="Filtrar objetos Messier por estado"
            idPanelDestino={idPanelLista}
            className="w-full md:w-auto"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1 min-w-0">
            <div className="relative min-w-0">
              <Search
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor={idInputBusqueda} className="sr-only">
                Buscar objeto Messier por código o nombre
              </label>
              <input
                id={idInputBusqueda}
                type="search"
                value={consulta}
                onChange={(evento) => setConsulta(evento.target.value)}
                placeholder="Buscar M42, Andrómeda, Orión..."
                className={`w-full min-h-11 pl-9 pr-3 rounded-xl border text-xs sm:text-sm transition-colors motion-reduce:transition-none ${claseInput} ${claseFoco}`}
              />
            </div>

            <div className="relative min-w-0">
              <Filter
                className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor={idSelectConstelacion} className="sr-only">
                Filtrar por constelación IAU
              </label>
              <select
                id={idSelectConstelacion}
                value={constelacionSeleccionada}
                onChange={(evento) => setConstelacionSeleccionada(evento.target.value)}
                className={`w-full min-h-11 pl-9 pr-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-colors motion-reduce:transition-none ${claseInput} ${claseFoco}`}
              >
                <option value="todas" className={claseOption}>
                  Todas las constelaciones ({resumen.totalCatalogo})
                </option>
                {resumen.progresoPorConstelacion.map((item) => (
                  <option key={item.codigoIAU} value={item.codigoIAU} className={claseOption}>
                    {item.nombreConstelacion} ({item.observados}/{item.total})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Lista accesible de objetivos */}
      <div
        id={idPanelLista}
        role="tabpanel"
        aria-label="Lista de objetos del Maratón Messier"
        className="space-y-2 min-w-0"
      >
        <div className="flex items-center justify-between gap-2 text-xs opacity-75">
          <span>
            Mostrando <strong className="font-mono dato-tabular">{objetivosFiltrados.length}</strong>{' '}
            {objetivosFiltrados.length === 1 ? 'objeto' : 'objetos'}
          </span>
          {constelacionSeleccionada !== 'todas' && (
            <button
              type="button"
              onClick={() => setConstelacionSeleccionada('todas')}
              className={`min-h-11 px-3 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonSecundario} ${claseFoco}`}
            >
              Ver todas las constelaciones
            </button>
          )}
        </div>

        {objetivosFiltrados.length === 0 ? (
          <div className={`p-5 rounded-2xl border text-center text-xs sm:text-sm opacity-80 ${claseSuperficie}`}>
            No hay objetos Messier que coincidan con el filtro actual.
          </div>
        ) : (
          <ul className="space-y-2 min-w-0">
            {objetivosFiltrados.map((objetivo) => {
              const etiquetaAltitud =
                objetivo.altitudDeg > 0
                  ? `Alt ${Math.round(objetivo.altitudDeg)}° · ${azimuthToCardinal(objetivo.azimutDeg)}`
                  : 'Bajo horizonte';

              return (
                <li
                  key={objetivo.id}
                  className={`p-3 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0 ${claseSuperficie}`}
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {objetivo.observado ? (
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${claseAcento}`}
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle className="w-4 h-4 shrink-0 opacity-45" aria-hidden="true" />
                      )}
                      <span className="font-semibold text-sm break-words">{objetivo.nombre}</span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaEstado(
                          tema,
                          objetivo.observado
                        )}`}
                      >
                        {objetivo.observado ? 'Observado' : 'Pendiente'}
                      </span>
                      <span
                        className={`text-[11px] font-mono dato-tabular px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaAltitud(
                          tema,
                          objetivo.altitudDeg
                        )}`}
                      >
                        {etiquetaAltitud}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs opacity-75">
                      <span>{formatearEtiquetaTipoMessier(objetivo.tipo)}</span>
                      <span>·</span>
                      <span>{objetivo.nombreConstelacion}</span>
                      <span>·</span>
                      <span className="font-mono dato-tabular">
                        Mag {objetivo.magnitud.toFixed(1)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
                    {!objetivo.observado && (
                      <button
                        type="button"
                        onClick={() => manejarEnviarAlPlanificador(objetivo)}
                        aria-label={`Enviar ${objetivo.nombre} al planificador de sesión nocturna`}
                        className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonSecundario} ${claseFoco}`}
                      >
                        {idsEnSesion.has(`messier-${objetivo.id}`) ? (
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {idsEnSesion.has(`messier-${objetivo.id}`)
                            ? 'En el Planificador'
                            : 'Enviar al Planificador'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => manejarVerEnBoveda(objetivo)}
                      aria-label={`Ver ${objetivo.nombre} en la bóveda celeste`}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonSecundario} ${claseFoco}`}
                    >
                      <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Ver en Bóveda</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => manejarAnotarEnCuaderno(objetivo)}
                      aria-label={`Anotar ${objetivo.nombre} en el cuaderno de campo`}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonPrimario} ${claseFoco}`}
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Anotar en Cuaderno</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

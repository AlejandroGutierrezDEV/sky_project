import { useEffect, useId, useMemo, useState } from 'react';
import {
  BookCheck,
  Eye,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { LLUVIAS_ESTRELLAS } from '../data/meteorShowers';
import { useContadorMeteoros } from '../hooks/useContadorMeteoros';
import { useCuadernoObservacion } from '../hooks/useCuadernoObservacion';
import type { TemaVisual } from '../types/astronomy';
import {
  calcularTasaMeteorosObservable,
  obtenerLluviaPorId,
  seleccionarLluviaMasCercana,
} from '../utils/astronomia/tasaMeteoros';
import {
  formatearHoraEnZona,
  normalizarZonaHoraria,
} from '../utils/lunarCalculations';

export const DURACION_ADAPTACION_OCULAR_MS = 20 * 60 * 1000;

const CLASE_PANEL_MODAL: Readonly<Record<TemaVisual, string>> = {
  oscuro: 'bg-slate-950/95 border-cyan-400/25 text-slate-100 shadow-2xl shadow-black/80',
  claro: 'bg-slate-50 border-slate-300 text-slate-900 shadow-2xl shadow-slate-900/20',
  rojo: 'bg-black border-red-800 text-red-500 shadow-2xl shadow-black',
};

const CLASE_FOCO: Readonly<Record<TemaVisual, string>> = {
  oscuro: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
  claro: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600',
  rojo: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500',
};

const CLASE_ACENTO: Readonly<Record<TemaVisual, string>> = {
  oscuro: 'text-cyan-300',
  claro: 'text-sky-700',
  rojo: 'text-red-500',
};

function obtenerClaseTarjetaInterna(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-900/80 bg-red-950/15';
  if (tema === 'claro') return 'border-slate-200 bg-white';
  return 'border-slate-800 bg-slate-900/60';
}

function obtenerClaseSelect(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-400 [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900';
  }
  return 'border-slate-700 bg-slate-900 text-slate-100 [color-scheme:dark]';
}

function obtenerClaseBarraFondo(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-950/70 border border-red-900/80';
  if (tema === 'claro') return 'bg-slate-200';
  return 'bg-slate-800';
}

function obtenerClaseBarraRelleno(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-600';
  if (tema === 'claro') return 'bg-sky-600';
  return 'bg-cyan-400';
}

function obtenerClaseBotonPrincipalCampo(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-2 border-red-500 bg-red-950/85 text-red-300 hover:bg-red-950 active:bg-red-900/70';
  }
  if (tema === 'claro') {
    return 'border-2 border-sky-700 bg-sky-700 text-white hover:bg-sky-800 active:bg-sky-900';
  }
  return 'border-2 border-cyan-400/70 bg-cyan-500/20 text-cyan-100 hover:bg-cyan-500/30 active:bg-cyan-500/40';
}

function obtenerClaseBotonSecundarioCampo(tema: TemaVisual, variante: 'esporadico' | 'bolido'): string {
  if (tema === 'rojo') {
    return variante === 'bolido'
      ? 'border-2 border-red-600 bg-red-950/60 text-red-400 hover:bg-red-950'
      : 'border border-red-800 bg-black text-red-400 hover:bg-red-950/50';
  }
  if (tema === 'claro') {
    return variante === 'bolido'
      ? 'border-2 border-amber-600 bg-amber-50 text-amber-900 hover:bg-amber-100'
      : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100';
  }
  return variante === 'bolido'
    ? 'border-2 border-amber-400/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
    : 'border border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseBotonAccion(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-400 hover:bg-red-950/60 disabled:opacity-40';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 disabled:opacity-40';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-200 hover:bg-slate-800 disabled:opacity-40';
}

function obtenerClaseBotonGuardar(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-600 bg-red-950/80 text-red-300 hover:bg-red-950 disabled:opacity-40';
  }
  if (tema === 'claro') {
    return 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-40';
  }
  return 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40';
}

function obtenerClaseAvisoInline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-700 bg-red-950/50 text-red-400';
  if (tema === 'claro') return 'border-emerald-300 bg-emerald-50 text-emerald-900';
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
}

function formatearMinutosSegundos(msRestantes: number): string {
  const totalSegundos = Math.max(0, Math.ceil(msRestantes / 1000));
  const minutos = Math.floor(totalSegundos / 60);
  const segundos = totalSegundos % 60;
  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
}

function describirEstadoEscotopico(porcentaje: number, enMarcha: boolean): string {
  if (porcentaje >= 100) {
    return 'Visión escotópica óptima · Bastones retinianos completamente adaptados';
  }
  if (porcentaje >= 70) {
    return 'Adaptación avanzada · Evita cualquier pantalla sin Filtro Rojo';
  }
  if (porcentaje >= 25) {
    return 'Bastones en proceso de adaptación · Sensibilidad nocturna en aumento';
  }
  if (enMarcha || porcentaje > 0) {
    return 'Inicio de adaptación ocular · Mantén la vista lejos de luces blancas';
  }
  return 'Opcional · Inicia 20 min de adaptación a la oscuridad antes de contar';
}

export interface ContadorMeteorosModalProps {
  /** Cuando es `true`, se renderiza integrado dentro de una sección sin backdrop modal. */
  embebido?: boolean;
}

export function ContadorMeteorosModal({
  embebido = false,
}: Readonly<ContadorMeteorosModalProps> = {}) {
  const {
    tema,
    ubicacion,
    fechaSeleccionada,
    calidadCielo,
    meteo,
    lluviaPreseleccionadaId,
    cerrarContadorMeteoros,
  } = useObservatorio();

  const {
    activo,
    inicioIso,
    avistamientos,
    lluviaSeleccionadaId,
    totalAvistamientos,
    conteoPorCategoria,
    seleccionarLluvia,
    registrarAvistamiento,
    deshacerUltimo,
    reiniciarSesion,
    construirResumenCuaderno,
  } = useContadorMeteoros();

  const { registrarObservacion } = useCuadernoObservacion();

  const idTitulo = useId();
  const idSelectLluvia = useId();

  // Sincroniza la lluvia preseleccionada cuando el modal se abre desde EventsPanel
  useEffect(() => {
    if (lluviaPreseleccionadaId) {
      seleccionarLluvia(lluviaPreseleccionadaId);
    }
  }, [lluviaPreseleccionadaId, seleccionarLluvia]);

  // Cierre accesible con tecla Escape (solo en modo modal)
  useEffect(() => {
    if (embebido) return;
    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') {
        cerrarContadorMeteoros();
      }
    };
    document.addEventListener('keydown', manejarTecla);
    return () => document.removeEventListener('keydown', manejarTecla);
  }, [embebido, cerrarContadorMeteoros]);

  // Temporizador de adaptación ocular de 20 min basado en marcas de tiempo reales (Date.now())
  const [inicioAdaptacionMs, setInicioAdaptacionMs] = useState<number | null>(null);
  const [acumuladoAdaptacionMs, setAcumuladoAdaptacionMs] = useState(0);
  const [ahoraMs, setAhoraMs] = useState<number>(() => Date.now());

  const adaptacionEnMarcha = inicioAdaptacionMs !== null;

  useEffect(() => {
    if (!adaptacionEnMarcha) return;
    const intervalo = window.setInterval(() => {
      const instante = Date.now();
      setAhoraMs(instante);
      if (
        inicioAdaptacionMs !== null &&
        acumuladoAdaptacionMs + (instante - inicioAdaptacionMs) >= DURACION_ADAPTACION_OCULAR_MS
      ) {
        setAcumuladoAdaptacionMs(DURACION_ADAPTACION_OCULAR_MS);
        setInicioAdaptacionMs(null);
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalo);
    };
  }, [adaptacionEnMarcha, inicioAdaptacionMs, acumuladoAdaptacionMs]);

  const transcurridoAdaptacionMs = useMemo(() => {
    if (inicioAdaptacionMs === null) {
      return Math.min(DURACION_ADAPTACION_OCULAR_MS, acumuladoAdaptacionMs);
    }
    const delta = Math.max(0, ahoraMs - inicioAdaptacionMs);
    return Math.min(DURACION_ADAPTACION_OCULAR_MS, acumuladoAdaptacionMs + delta);
  }, [inicioAdaptacionMs, acumuladoAdaptacionMs, ahoraMs]);

  const restanteAdaptacionMs = Math.max(
    0,
    DURACION_ADAPTACION_OCULAR_MS - transcurridoAdaptacionMs
  );
  const porcentajeAdaptacion = Math.min(
    100,
    Math.round((transcurridoAdaptacionMs / DURACION_ADAPTACION_OCULAR_MS) * 100)
  );

  const alternarAdaptacionOcular = () => {
    const instante = Date.now();
    setAhoraMs(instante);
    if (inicioAdaptacionMs !== null) {
      const delta = Math.max(0, instante - inicioAdaptacionMs);
      setAcumuladoAdaptacionMs((prev) =>
        Math.min(DURACION_ADAPTACION_OCULAR_MS, prev + delta)
      );
      setInicioAdaptacionMs(null);
      return;
    }
    if (acumuladoAdaptacionMs >= DURACION_ADAPTACION_OCULAR_MS) {
      setAcumuladoAdaptacionMs(0);
    }
    setInicioAdaptacionMs(instante);
  };

  const reiniciarAdaptacionOcular = () => {
    setInicioAdaptacionMs(null);
    setAcumuladoAdaptacionMs(0);
    setAhoraMs(Date.now());
  };

  const [avisoEstado, setAvisoEstado] = useState<string | null>(null);
  const [confirmandoReinicio, setConfirmandoReinicio] = useState(false);

  const timezone = normalizarZonaHoraria(
    ubicacion.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );

  const lluviaMasCercana = useMemo(
    () => seleccionarLluviaMasCercana(fechaSeleccionada, timezone),
    [fechaSeleccionada, timezone]
  );

  const lluviaActiva = useMemo(
    () => obtenerLluviaPorId(lluviaSeleccionadaId) ?? lluviaMasCercana.lluvia,
    [lluviaSeleccionadaId, lluviaMasCercana.lluvia]
  );

  const nubesPct = meteo?.nubesTotal ?? 0;

  const tasaReal = useMemo(
    () =>
      calcularTasaMeteorosObservable(
        lluviaActiva,
        fechaSeleccionada,
        ubicacion,
        calidadCielo.magnitudLimiteVisible,
        nubesPct
      ),
    [lluviaActiva, fechaSeleccionada, ubicacion, calidadCielo.magnitudLimiteVisible, nubesPct]
  );

  const horaInicioFormateada = useMemo(() => {
    if (!inicioIso || Number.isNaN(Date.parse(inicioIso))) return null;
    return formatearHoraEnZona(new Date(inicioIso), timezone);
  }, [inicioIso, timezone]);

  const ultimoAvistamiento = avistamientos.length > 0 ? avistamientos[avistamientos.length - 1] : null;
  const horaUltimoFormateada = useMemo(() => {
    if (!ultimoAvistamiento || Number.isNaN(Date.parse(ultimoAvistamiento.instanteIso))) {
      return null;
    }
    return formatearHoraEnZona(new Date(ultimoAvistamiento.instanteIso), timezone);
  }, [ultimoAvistamiento, timezone]);

  const manejarGuardarEnCuaderno = () => {
    const resumen = construirResumenCuaderno({
      tasaEstimadaHora: tasaReal.tasaEstimadaHora,
    });
    const guardado = registrarObservacion(resumen);
    if (guardado) {
      setAvisoEstado(
        `Sesión guardada en el Cuaderno de Campo (${totalAvistamientos} meteoros registrados).`
      );
      setConfirmandoReinicio(false);
    }
  };

  const manejarReiniciar = () => {
    if (!confirmandoReinicio && totalAvistamientos > 0) {
      setConfirmandoReinicio(true);
      return;
    }
    reiniciarSesion();
    setConfirmandoReinicio(false);
    setAvisoEstado('Contador reiniciado para una nueva sesión.');
  };

  const claseFoco = CLASE_FOCO[tema];
  const claseAcento = CLASE_ACENTO[tema];
  const claseTarjeta = obtenerClaseTarjetaInterna(tema);

  const contenidoContador = (
    <div
      role={embebido ? undefined : 'dialog'}
      aria-modal={embebido ? undefined : 'true'}
      aria-labelledby={idTitulo}
      className={
        embebido
          ? 'panel-observatorio borde-fino w-full lg:h-full lg:overflow-y-auto rounded-2xl p-4 sm:p-5 space-y-5'
          : `w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border p-4 sm:p-6 space-y-5 ${CLASE_PANEL_MODAL[tema]}`
      }
    >
      {/* Cabecera */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={idTitulo}
            className="font-display text-lg sm:text-xl font-bold flex items-center gap-2"
          >
            <Sparkles className={`w-5 h-5 shrink-0 ${claseAcento}`} aria-hidden="true" />
            Contador de Meteoros en Vivo
          </h2>
          <p className="text-xs opacity-75 mt-0.5">
            {ubicacion.nombre} · {timezone}
            {horaInicioFormateada ? ` · Inicio ${horaInicioFormateada}` : ''}
          </p>
        </div>
        {!embebido && (
          <button
            type="button"
            onClick={cerrarContadorMeteoros}
            aria-label="Cerrar contador de meteoros"
            className={`grid place-items-center min-w-11 min-h-11 rounded-xl border border-current/20 hover:bg-current/10 cursor-pointer shrink-0 motion-safe:transition-colors ${claseFoco}`}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

        {/* Bloque superior: Temporizador de adaptación ocular (20 min) */}
        <section
          aria-label="Temporizador de adaptación ocular"
          className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${claseTarjeta}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span className="text-xs font-semibold uppercase tracking-wider opacity-85">
                Adaptación ocular (20 min)
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono text-sm font-bold">
              <span>{formatearMinutosSegundos(restanteAdaptacionMs)}</span>
              <span className="opacity-50">·</span>
              <span className={claseAcento}>{porcentajeAdaptacion}% bastones</span>
            </div>
          </div>

          <div
            role="progressbar"
            aria-label="Progreso de adaptación de los bastones retinianos"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porcentajeAdaptacion}
            className={`h-2.5 w-full rounded-full overflow-hidden ${obtenerClaseBarraFondo(tema)}`}
          >
            <div
              className={`h-full rounded-full motion-safe:transition-all motion-safe:duration-300 ${obtenerClaseBarraRelleno(tema)}`}
              style={{ width: `${porcentajeAdaptacion}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs opacity-80">
              {describirEstadoEscotopico(porcentajeAdaptacion, adaptacionEnMarcha)}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={alternarAdaptacionOcular}
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-lg border text-xs font-semibold cursor-pointer motion-safe:transition-colors ${obtenerClaseBotonAccion(
                  tema
                )} ${claseFoco}`}
              >
                {adaptacionEnMarcha ? (
                  <>
                    <Pause className="w-3.5 h-3.5" aria-hidden="true" /> Pausar
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />{' '}
                    {porcentajeAdaptacion > 0 && porcentajeAdaptacion < 100
                      ? 'Reanudar'
                      : 'Iniciar 20:00'}
                  </>
                )}
              </button>
              {(porcentajeAdaptacion > 0 || adaptacionEnMarcha) && (
                <button
                  type="button"
                  onClick={reiniciarAdaptacionOcular}
                  aria-label="Reiniciar temporizador de adaptación ocular"
                  className={`inline-flex items-center justify-center min-w-11 min-h-11 rounded-lg border cursor-pointer motion-safe:transition-colors ${obtenerClaseBotonAccion(
                    tema
                  )} ${claseFoco}`}
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Selector de lluvia y tasa real observable */}
        <section
          aria-label="Lluvia de estrellas y tasa horaria observable"
          className={`rounded-xl border p-3.5 sm:p-4 space-y-3 ${claseTarjeta}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 min-w-0">
              <label
                htmlFor={idSelectLluvia}
                className="block text-[11px] font-semibold uppercase tracking-wider opacity-75 mb-1.5"
              >
                Lluvia activa ({lluviaMasCercana.lluvia.nombre} es la más cercana)
              </label>
              <select
                id={idSelectLluvia}
                value={lluviaActiva.id}
                onChange={(evento) => {
                  seleccionarLluvia(evento.target.value);
                  setAvisoEstado(null);
                }}
                className={`w-full min-h-11 px-3 rounded-xl border text-sm font-medium cursor-pointer ${obtenerClaseSelect(
                  tema
                )} ${claseFoco}`}
              >
                {LLUVIAS_ESTRELLAS.map((lluvia) => (
                  <option key={lluvia.id} value={lluvia.id}>
                    {lluvia.nombre} · Const. {lluvia.radiante} (THZ {lluvia.thz})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-3 shrink-0 font-mono">
              <div className="px-3 py-2 rounded-xl border border-current/20 bg-current/5 text-center">
                <div className="text-[10px] uppercase opacity-70">Tasa real</div>
                <div className={`text-lg font-bold leading-tight ${claseAcento}`}>
                  {tasaReal.tasaEstimadaHora}
                  <span className="text-[11px] font-normal opacity-80">/h</span>
                </div>
              </div>
              <div className="px-3 py-2 rounded-xl border border-current/15 text-center">
                <div className="text-[10px] uppercase opacity-65">THZ teórico</div>
                <div className="text-lg font-bold leading-tight opacity-85">
                  {tasaReal.zhrNominal}
                  <span className="text-[11px] font-normal opacity-70">/h</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs opacity-80 font-mono">
            <span>
              Radiante ({lluviaActiva.radiante}):{' '}
              <strong>{tasaReal.altitudRadianteGrados}°</strong>
            </span>
            <span>
              Mag. límite: <strong>{calidadCielo.magnitudLimiteVisible.toFixed(1)}</strong>
            </span>
            <span>
              Nubes: <strong>{Math.round(nubesPct)}%</strong>
            </span>
            <span>
              Visibilidad: <strong>{Math.round(tasaReal.factorVisibilidad * 100)}%</strong>
            </span>
          </div>

          {tasaReal.altitudRadianteGrados <= 0 && (
            <p className="text-xs opacity-75">
              El radiante de {lluviaActiva.nombre} está actualmente bajo el horizonte (
              {tasaReal.altitudRadianteGrados}°). Aun así puedes registrar meteoros esporádicos o
              bólidos.
            </p>
          )}
        </section>

        {/* Pad táctil de campo para conteo a ciegas */}
        <section aria-label="Pad táctil de conteo de meteoros" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider opacity-75">
              Conteo en campo {activo ? '· Sesión activa' : ''}
            </span>
            <span className="font-mono opacity-80">
              Total: <strong>{totalAvistamientos}</strong>
              {horaUltimoFormateada ? ` · Último a las ${horaUltimoFormateada}` : ''}
            </span>
          </div>

          {/* Pulsador principal amplio para pulsar mirando al cielo */}
          <button
            type="button"
            onClick={() => {
              registrarAvistamiento('lluvia_activa');
              setAvisoEstado(null);
              setConfirmandoReinicio(false);
            }}
            className={`w-full min-h-28 rounded-2xl px-5 py-4 flex flex-col items-center justify-center gap-1.5 cursor-pointer select-none motion-safe:transition-colors ${obtenerClaseBotonPrincipalCampo(
              tema
            )} ${claseFoco}`}
          >
            <Sparkles className="w-7 h-7" aria-hidden="true" />
            <span className="font-display text-lg sm:text-xl font-bold tracking-tight">
              +1 Meteoro de lluvia
            </span>
            <span className="font-mono text-xs opacity-85">
              {lluviaActiva.nombre} · Registrados: {conteoPorCategoria.lluvia_activa}
            </span>
          </button>

          {/* Pulsadores secundarios: Esporádico y Bólido */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                registrarAvistamiento('esporadico');
                setAvisoEstado(null);
                setConfirmandoReinicio(false);
              }}
              className={`min-h-14 rounded-xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none motion-safe:transition-colors ${obtenerClaseBotonSecundarioCampo(
                tema,
                'esporadico'
              )} ${claseFoco}`}
            >
              <span className="flex items-center gap-2 font-display font-semibold text-sm">
                <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                +1 Esporádico
              </span>
              <span className="font-mono text-base font-bold">
                {conteoPorCategoria.esporadico}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                registrarAvistamiento('bolido');
                setAvisoEstado(null);
                setConfirmandoReinicio(false);
              }}
              className={`min-h-14 rounded-xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none motion-safe:transition-colors ${obtenerClaseBotonSecundarioCampo(
                tema,
                'bolido'
              )} ${claseFoco}`}
            >
              <span className="flex items-center gap-2 font-display font-semibold text-sm">
                <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
                +1 Bólido
              </span>
              <span className="font-mono text-base font-bold">
                {conteoPorCategoria.bolido}
              </span>
            </button>
          </div>
        </section>

        {/* Aviso inline (sin alert/confirm nativos) */}
        {avisoEstado && (
          <p
            role="status"
            className={`text-xs px-3.5 py-2.5 rounded-xl border font-medium ${obtenerClaseAvisoInline(
              tema
            )}`}
          >
            {avisoEstado}
          </p>
        )}

        {/* Acciones de sesión: Deshacer, Guardar en Cuaderno, Reiniciar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-current/15">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const deshecho = deshacerUltimo();
                if (deshecho) {
                  setAvisoEstado('Se ha deshecho el último avistamiento registrado.');
                }
              }}
              disabled={totalAvistamientos === 0}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer disabled:cursor-not-allowed motion-safe:transition-colors ${obtenerClaseBotonAccion(
                tema
              )} ${claseFoco}`}
            >
              <Undo2 className="w-4 h-4" aria-hidden="true" />
              Deshacer último
            </button>

            <button
              type="button"
              onClick={manejarReiniciar}
              disabled={!activo && totalAvistamientos === 0}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer disabled:cursor-not-allowed motion-safe:transition-colors ${obtenerClaseBotonAccion(
                tema
              )} ${claseFoco}`}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              {confirmandoReinicio ? 'Confirmar reinicio' : 'Reiniciar'}
            </button>
          </div>

          <button
            type="button"
            onClick={manejarGuardarEnCuaderno}
            disabled={totalAvistamientos === 0}
            className={`inline-flex items-center gap-2 px-4 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer disabled:cursor-not-allowed motion-safe:transition-colors ${obtenerClaseBotonGuardar(
              tema
            )} ${claseFoco}`}
          >
            <BookCheck className="w-4 h-4" aria-hidden="true" />
            Guardar en Cuaderno de Campo
          </button>
        </div>
      </div>
  );

  if (embebido) {
    return contenidoContador;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
      onClick={(evento) => {
        if (evento.target === evento.currentTarget) {
          cerrarContadorMeteoros();
        }
      }}
    >
      {contenidoContador}
    </div>
  );
}

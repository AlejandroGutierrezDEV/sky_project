import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Compass,
  Download,
  Eye,
  FileText,
  Mountain,
  Printer,
  Telescope,
  X,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import {
  PRIORIDAD_ATRAS_MODAL_SUPERIOR,
  useBotonAtrasAndroid,
} from '../../hooks/useBotonAtrasAndroid';
import { useViewportMovil } from '../../hooks/useViewportMovil';
import type {
  BloqueHorarioIcsSesion,
  DatosLunares,
  EscalaBortle,
  EstadoVisibilidadHojaCampo,
  FilaObjetivoHojaCampo,
  MaletinOpticoUsuario,
  ModoImpresionHojaCampo,
  ObjetivoPlanificado,
  OpcionesHojaCampo,
  PerfilHorizonteLocal,
  PuntoMiniCurvaHojaCampo,
  TemaVisual,
  Ubicacion,
} from '../../types/astronomy';
import {
  ETIQUETA_VISIBILIDAD_HOJA_CAMPO,
  OPCIONES_HOJA_CAMPO_POR_DEFECTO,
  construirDocumentoHojaCampo,
  descargarHojaCampoMarkdown,
} from '../../utils/astronomia/hojaCampo';
import { exportarSecuenciaNocturnaIcs } from '../../utils/exportarCalendarioIcs';
import { EmblemaMarca } from '../ui/EmblemaMarca';

export interface HojaCampoModalProps {
  readonly tema?: TemaVisual;
  readonly objetivos?: ReadonlyArray<ObjetivoPlanificado>;
  readonly ubicacion?: Ubicacion;
  readonly claveDiaCivil?: string;
  readonly bortle?: EscalaBortle;
  readonly datosLunares?: DatosLunares | null;
  readonly perfilHorizonte?: PerfilHorizonteLocal;
  readonly maletinOptico?: MaletinOpticoUsuario;
  readonly onCerrar: () => void;
}

const OPCIONES_FILAS_EXTRA: ReadonlyArray<0 | 4 | 8> = [0, 4, 8];

function obtenerClaseModalContenedor(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000] border-[#991b1b] text-[#ef4444] shadow-2xl shadow-black';
  }
  if (tema === 'claro') {
    return 'bg-slate-50 border-slate-300 text-slate-900 shadow-2xl shadow-slate-900/20';
  }
  return 'bg-slate-950 border-cyan-400/25 text-slate-100 shadow-2xl shadow-black/80';
}

function obtenerClaseHojaA4(
  tema: TemaVisual,
  modoImpresion: ModoImpresionHojaCampo
): string {
  // Blindaje estricto de Filtro Rojo: nunca mostrar fondos blancos ni grises en pantalla
  if (tema === 'rojo') {
    return 'bg-[#000000] text-[#ef4444] border-[#7f1d1d]';
  }
  if (modoImpresion === 'tinta_ahorro') {
    return 'bg-white text-slate-950 border-slate-300 shadow-md';
  }
  if (tema === 'claro') {
    return 'bg-white text-slate-900 border-slate-300 shadow-md';
  }
  return 'bg-slate-950 text-slate-100 border-slate-700/80 shadow-lg';
}

function obtenerClaseFoco(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444] hover:bg-[#7f1d1d]/70';
  }
  if (tema === 'claro') {
    return 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700';
  }
  return 'border-cyan-400/50 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]/60';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/85 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseChipActivo(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#7f1d1d] bg-[#000000] text-[#dc2626] hover:bg-[#450a0a]/45';
  }
  if (tema === 'claro') {
    return activo
      ? 'border-sky-600 bg-sky-600 text-white'
      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100';
  }
  return activo
    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
    : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800';
}

function obtenerClaseInsigniaVisibilidad(
  tema: TemaVisual,
  modoImpresion: ModoImpresionHojaCampo,
  estado: EstadoVisibilidadHojaCampo
): string {
  if (tema === 'rojo') {
    if (estado === 'optima') return 'border-[#dc2626] bg-[#450a0a]/75 text-[#ef4444]';
    if (estado === 'parcial_horizonte') return 'border-[#991b1b] bg-[#450a0a]/45 text-[#ef4444]';
    if (estado === 'baja_altitud') return 'border-[#7f1d1d] bg-[#000000] text-[#dc2626]';
    return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
  }
  if (modoImpresion === 'tinta_ahorro' || tema === 'claro') {
    if (estado === 'optima') return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    if (estado === 'parcial_horizonte') return 'border-amber-300 bg-amber-50 text-amber-900';
    if (estado === 'baja_altitud') return 'border-slate-300 bg-slate-100 text-slate-800';
    return 'border-rose-300 bg-rose-50 text-rose-900';
  }
  if (estado === 'optima') return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
  if (estado === 'parcial_horizonte') return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
  if (estado === 'baja_altitud') return 'border-slate-600 bg-slate-800/80 text-slate-200';
  return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
}

function obtenerPaletaMiniCurva(
  tema: TemaVisual,
  modoImpresion: ModoImpresionHojaCampo
): {
  fondo: string;
  borde: string;
  base: string;
  horizonte: string;
  rellenoHorizonte: string;
  astro: string;
} {
  if (tema === 'rojo') {
    return {
      fondo: '#000000',
      borde: '#7f1d1d',
      base: '#7f1d1d',
      horizonte: '#dc2626',
      rellenoHorizonte: '#450a0a',
      astro: '#ef4444',
    };
  }
  if (modoImpresion === 'tinta_ahorro' || tema === 'claro') {
    return {
      fondo: '#f8fafc',
      borde: '#cbd5e1',
      base: '#94a3b8',
      horizonte: '#475569',
      rellenoHorizonte: '#e2e8f0',
      astro: '#0f172a',
    };
  }
  return {
    fondo: '#0f172a',
    borde: '#334155',
    base: '#475569',
    horizonte: '#f59e0b',
    rellenoHorizonte: '#1e293b',
    astro: '#38bdf8',
  };
}

interface MiniCurvaSvgProps {
  readonly puntos: ReadonlyArray<PuntoMiniCurvaHojaCampo>;
  readonly nombreAstro: string;
  readonly altitudMaximaGrados: number;
  readonly altitudHorizonteGrados: number;
  readonly tema: TemaVisual;
  readonly modoImpresion: ModoImpresionHojaCampo;
}

function MiniCurvaAltitudSvg({
  puntos,
  nombreAstro,
  altitudMaximaGrados,
  altitudHorizonteGrados,
  tema,
  modoImpresion,
}: MiniCurvaSvgProps) {
  if (puntos.length < 2) {
    return null;
  }

  const ancho = 120;
  const alto = 36;
  const padX = 4;
  const padY = 4;
  const utilX = ancho - padX * 2;
  const utilY = alto - padY * 2;

  const mapearX = (progreso: number) =>
    Number((padX + Math.min(1, Math.max(0, progreso)) * utilX).toFixed(1));
  const mapearY = (altGrados: number) => {
    const acotada = Math.min(90, Math.max(0, altGrados));
    return Number((alto - padY - (acotada / 90) * utilY).toFixed(1));
  };

  const rutaAstro = puntos
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${mapearX(p.progreso)} ${mapearY(p.altitudAstroGrados)}`)
    .join(' ');

  const tieneHorizonteElevado = puntos.some((p) => p.altitudHorizonteGrados > 0);
  const rutaHorizonte = tieneHorizonteElevado
    ? puntos
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${mapearX(p.progreso)} ${mapearY(p.altitudHorizonteGrados)}`
        )
        .join(' ')
    : '';

  const poligonoHorizonte = tieneHorizonteElevado
    ? `${rutaHorizonte} L ${mapearX(1)} ${alto - padY} L ${mapearX(0)} ${alto - padY} Z`
    : '';

  const paleta = obtenerPaletaMiniCurva(tema, modoImpresion);

  return (
    <svg
      viewBox="0 0 120 36"
      className="hoja-campo-mini-curva w-[120px] h-[36px] shrink-0 rounded border"
      style={{ borderColor: paleta.borde, backgroundColor: paleta.fondo }}
      role="img"
      aria-label={`Mini-curva nocturna de ${nombreAstro}: altitud máxima ${Math.round(
        altitudMaximaGrados
      )} grados, horizonte local ${Math.round(altitudHorizonteGrados)} grados`}
    >
      <line
        x1={padX}
        y1={alto - padY}
        x2={ancho - padX}
        y2={alto - padY}
        stroke={paleta.base}
        strokeWidth="0.8"
      />
      {tieneHorizonteElevado && (
        <>
          <path d={poligonoHorizonte} fill={paleta.rellenoHorizonte} fillOpacity="0.65" />
          <path
            d={rutaHorizonte}
            fill="none"
            stroke={paleta.horizonte}
            strokeWidth="1"
            strokeDasharray="2.5 2"
          />
        </>
      )}
      <path
        d={rutaAstro}
        fill="none"
        stroke={paleta.astro}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HojaCampoModal({
  tema: temaProp,
  objetivos: objetivosProp,
  ubicacion: ubicacionProp,
  claveDiaCivil: claveDiaProp,
  bortle: bortleProp,
  datosLunares: datosLunaresProp,
  perfilHorizonte: perfilHorizonteProp,
  maletinOptico: maletinOpticoProp,
  onCerrar,
}: HojaCampoModalProps) {
  const obs = useObservatorio();
  const { tecladoVirtualAbierto } = useViewportMovil();

  const tema = temaProp ?? obs.tema;
  const objetivos = objetivosProp ?? obs.objetivosPlanificados;
  const ubicacion = ubicacionProp ?? obs.coordenadasEstables;
  const claveDiaCivil = claveDiaProp ?? obs.claveDiaCivil;
  const bortle = bortleProp ?? obs.bortleActual;
  const datosLunares = datosLunaresProp !== undefined ? datosLunaresProp : obs.datosLunares;
  const perfilHorizonte = perfilHorizonteProp ?? obs.perfilHorizonte;
  const maletinOptico = maletinOpticoProp ?? obs.maletinOptico;

  const [opciones, setOpciones] = useState<OpcionesHojaCampo>(
    OPCIONES_HOJA_CAMPO_POR_DEFECTO
  );
  const [mensajeEstado, setMensajeEstado] = useState<string | null>(null);

  const idTitulo = useId();
  const idDescripcion = useId();
  const idToggleMiniCurvas = useId();
  const idToggleStarHopping = useId();
  const idToggleEquipo = useId();
  const botonCerrarRef = useRef<HTMLButtonElement>(null);
  const timeoutEstadoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const limpiarAtributosImpresion = useCallback(() => {
    if (typeof document === 'undefined' || !document.body) return;
    document.body.removeAttribute('data-imprimiendo-hoja-campo');
    document.body.removeAttribute('data-modo-impresion-hoja-campo');
  }, []);

  const mostrarAvisoTemporal = useCallback((texto: string) => {
    setMensajeEstado(texto);
    if (timeoutEstadoRef.current !== null) {
      globalThis.clearTimeout(timeoutEstadoRef.current);
    }
    timeoutEstadoRef.current = globalThis.setTimeout(() => {
      setMensajeEstado(null);
      timeoutEstadoRef.current = null;
    }, 3500);
  }, []);

  // Registra prioridad superior para que el botón físico Atrás cierre primero esta vista previa
  useBotonAtrasAndroid({
    capaActiva: 'modal_planificador',
    prioridad: PRIORIDAD_ATRAS_MODAL_SUPERIOR + 10,
    cerrarCapaSuperior: () => {
      onCerrar();
      return true;
    },
  });

  useEffect(() => {
    botonCerrarRef.current?.focus();

    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.stopPropagation();
        onCerrar();
      }
    };

    const manejarDespuesImprimir = () => {
      limpiarAtributosImpresion();
    };

    window.addEventListener('keydown', manejarTecla, true);
    window.addEventListener('afterprint', manejarDespuesImprimir);

    return () => {
      window.removeEventListener('keydown', manejarTecla, true);
      window.removeEventListener('afterprint', manejarDespuesImprimir);
      limpiarAtributosImpresion();
      if (timeoutEstadoRef.current !== null) {
        globalThis.clearTimeout(timeoutEstadoRef.current);
        timeoutEstadoRef.current = null;
      }
    };
  }, [onCerrar, limpiarAtributosImpresion]);

  // Cálculo memoizado por claveDiaCivil, perfilHorizonte, maletinOptico y opciones (aislado del Time-Lapse)
  const documento = useMemo(
    () =>
      construirDocumentoHojaCampo({
        objetivos,
        ubicacion,
        claveDiaCivil,
        bortle,
        datosLunares,
        perfilHorizonte,
        maletinOptico,
        opciones,
      }),
    [
      objetivos,
      ubicacion,
      claveDiaCivil,
      bortle,
      datosLunares,
      perfilHorizonte,
      maletinOptico,
      opciones,
    ]
  );

  const manejarImprimir = () => {
    if (typeof document !== 'undefined' && document.body) {
      document.body.setAttribute('data-imprimiendo-hoja-campo', 'true');
      document.body.setAttribute(
        'data-modo-impresion-hoja-campo',
        opciones.modoImpresion
      );
    }
    try {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
        mostrarAvisoTemporal('Diálogo de impresión A4 / PDF preparado.');
      } else {
        limpiarAtributosImpresion();
        mostrarAvisoTemporal('La impresión nativa no está disponible en este entorno.');
      }
    } catch {
      limpiarAtributosImpresion();
      mostrarAvisoTemporal('No se pudo abrir el diálogo de impresión.');
    }
  };

  const bloquesIcsHojaCampo = useMemo<BloqueHorarioIcsSesion[]>(
    () =>
      documento.objetivos.map((fila) => ({
        idObjetivo: fila.id,
        nombreObjetivo: fila.nombre,
        inicioMs: typeof fila.ventanaInicioMs === 'number' ? fila.ventanaInicioMs : Number.NaN,
        finMs: typeof fila.ventanaFinMs === 'number' ? fila.ventanaFinMs : Number.NaN,
        constelacion: fila.constelacion ?? undefined,
        altitudMaximaGrados: fila.altitudMaximaGrados,
        magnitud: fila.magnitud,
        ocularSugerido: fila.recomendacionOcular?.etiquetaCorta ?? null,
        riesgoLunarEtiqueta: fila.riesgoLunarEtiqueta,
        notas: fila.notas,
      })),
    [documento.objetivos]
  );

  const bloquesIcsValidosCount = useMemo(
    () =>
      bloquesIcsHojaCampo.filter(
        (b) =>
          Number.isFinite(b.inicioMs) &&
          Number.isFinite(b.finMs) &&
          b.finMs - b.inicioMs >= 10 * 60_000
      ).length,
    [bloquesIcsHojaCampo]
  );

  const manejarExportarIcs = () => {
    const resultado = exportarSecuenciaNocturnaIcs({
      origen: 'hoja_campo',
      claveDiaCivil: documento.entorno.claveDiaCivil,
      zonaHorariaIana: documento.entorno.zonaHorariaIana,
      nombreObservatorio: documento.entorno.nombreObservatorio,
      latitud: documento.entorno.latitud,
      longitud: documento.entorno.longitud,
      bloques: bloquesIcsHojaCampo,
      incluirAlarmaInicio: true,
    });
    mostrarAvisoTemporal(resultado.mensajeEstado);
  };

  const manejarDescargarMarkdown = () => {
    const ok = descargarHojaCampoMarkdown(documento, opciones);
    mostrarAvisoTemporal(
      ok
        ? `Hoja descargada: considera-astro-hoja-campo-${documento.entorno.claveDiaCivil}.md`
        : 'No se pudo descargar el archivo Markdown en este dispositivo.'
    );
  };

  const claseFoco = obtenerClaseFoco(tema);
  const { entorno } = documento;
  const filasManuscritas = Array.from(
    { length: documento.filasManuscritasExtra },
    (_, indice) => indice + 1
  );

  const textoCrepusculo =
    entorno.crepusculoAstronomicoInicio && entorno.crepusculoAstronomicoFin
      ? `${entorno.crepusculoAstronomicoInicio}–${entorno.crepusculoAstronomicoFin}`
      : 'Sin noche astronómica completa';

  return (
    <div
      data-modal-superior="true"
      data-hoja-campo-modal="true"
      className={`hoja-campo-overlay fixed inset-0 z-[70] flex ${
        tecladoVirtualAbierto ? 'items-start' : 'items-center'
      } justify-center overscroll-contain pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] sm:p-4 bg-black/80 backdrop-blur-sm`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) {
          onCerrar();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idDescripcion}
        className={`hoja-campo-dialogo relative w-full max-w-4xl max-h-[min(94dvh,calc(var(--alto-viewport-visible,100dvh)-1rem))] flex flex-col rounded-3xl border overflow-hidden ${obtenerClaseModalContenedor(
          tema
        )}`}
      >
        {/* Barra superior de herramientas (oculta en impresión) */}
        <div className="oculto-impresion no-imprimir p-3.5 sm:p-4 border-b border-current/15 shrink-0 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="etiqueta-telemetria text-[10px] opacity-75">
                Vista previa A4 / PDF · Markdown offline
              </p>
              <h2
                id={idTitulo}
                className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 mt-0.5"
              >
                <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Hoja de campo nocturna imprimible</span>
              </h2>
              <p id={idDescripcion} className="text-xs opacity-75 mt-0.5">
                Configura qué bloques incluir en papel A4 o Markdown antes de salir al campo.
              </p>
            </div>

            <button
              ref={botonCerrarRef}
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar vista previa de hoja de campo"
              className={`grid place-items-center min-w-11 min-h-11 rounded-xl border border-current/25 hover:bg-current/10 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none ${claseFoco}`}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Controles compactos de configuración */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Selector modo de impresión */}
            <div
              role="group"
              aria-label="Modo de impresión en papel"
              className="inline-flex flex-wrap items-center gap-1"
            >
              <button
                type="button"
                aria-pressed={opciones.modoImpresion === 'tinta_ahorro'}
                onClick={() =>
                  setOpciones((prev) => ({ ...prev, modoImpresion: 'tinta_ahorro' }))
                }
                className={`min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipActivo(
                  tema,
                  opciones.modoImpresion === 'tinta_ahorro'
                )} ${claseFoco}`}
              >
                Tinta ahorro (B/N)
              </button>
              <button
                type="button"
                aria-pressed={opciones.modoImpresion === 'fiel_tema'}
                onClick={() =>
                  setOpciones((prev) => ({ ...prev, modoImpresion: 'fiel_tema' }))
                }
                className={`min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipActivo(
                  tema,
                  opciones.modoImpresion === 'fiel_tema'
                )} ${claseFoco}`}
              >
                Fiel al tema
              </button>
            </div>

            {/* Toggles de bloques opcionales */}
            <label
              htmlFor={idToggleMiniCurvas}
              className={`inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer select-none ${obtenerClaseChipActivo(
                tema,
                opciones.incluirMiniCurvas
              )}`}
            >
              <input
                id={idToggleMiniCurvas}
                type="checkbox"
                checked={opciones.incluirMiniCurvas}
                onChange={(e) =>
                  setOpciones((prev) => ({
                    ...prev,
                    incluirMiniCurvas: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-current"
              />
              <span>Mini-curvas</span>
            </label>

            <label
              htmlFor={idToggleStarHopping}
              className={`inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer select-none ${obtenerClaseChipActivo(
                tema,
                opciones.incluirStarHopping
              )}`}
            >
              <input
                id={idToggleStarHopping}
                type="checkbox"
                checked={opciones.incluirStarHopping}
                onChange={(e) =>
                  setOpciones((prev) => ({
                    ...prev,
                    incluirStarHopping: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-current"
              />
              <span>Star-hopping</span>
            </label>

            <label
              htmlFor={idToggleEquipo}
              className={`inline-flex items-center gap-2 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer select-none ${obtenerClaseChipActivo(
                tema,
                opciones.incluirResumenEquipo
              )}`}
            >
              <input
                id={idToggleEquipo}
                type="checkbox"
                checked={opciones.incluirResumenEquipo}
                onChange={(e) =>
                  setOpciones((prev) => ({
                    ...prev,
                    incluirResumenEquipo: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-current"
              />
              <span>Equipo activo</span>
            </label>

            {/* Selector segmentado de filas manuscritas */}
            <div
              role="group"
              aria-label="Filas manuscritas extra"
              className="inline-flex items-center gap-1"
            >
              <span className="text-[11px] font-mono opacity-75 px-1">Filas extra:</span>
              {OPCIONES_FILAS_EXTRA.map((cantidad) => (
                <button
                  key={cantidad}
                  type="button"
                  aria-pressed={opciones.filasManuscritasExtra === cantidad}
                  onClick={() =>
                    setOpciones((prev) => ({
                      ...prev,
                      filasManuscritasExtra: cantidad,
                    }))
                  }
                  className={`dato-tabular min-w-11 min-h-11 px-2.5 rounded-xl border text-xs font-mono font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipActivo(
                    tema,
                    opciones.filasManuscritasExtra === cantidad
                  )} ${claseFoco}`}
                >
                  {cantidad}
                </button>
              ))}
            </div>
          </div>

          {/* Botones de acción principales + aviso de estado */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={manejarImprimir}
                className={`inline-flex items-center gap-2 min-h-11 min-w-0 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                  tema
                )} ${claseFoco}`}
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Imprimir / Guardar PDF</span>
              </button>
              <button
                type="button"
                disabled={bloquesIcsValidosCount === 0}
                onClick={manejarExportarIcs}
                title={
                  bloquesIcsValidosCount === 0
                    ? 'No hay objetivos con ventana horaria válida (>= 10 min) para exportar a calendario'
                    : 'Exportar secuencia de la hoja de campo a calendario (.ics)'
                }
                className={`inline-flex items-center gap-2 min-h-11 min-w-0 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-40 disabled:cursor-not-allowed ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Exportar .ics</span>
              </button>
              <button
                type="button"
                onClick={manejarDescargarMarkdown}
                className={`inline-flex items-center gap-2 min-h-11 min-w-0 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Descargar .md</span>
              </button>
            </div>

            {tema === 'rojo' && opciones.modoImpresion === 'tinta_ahorro' && (
              <p className="text-[11px] font-mono opacity-80">
                En pantalla se preserva el Filtro Rojo; al imprimir saldrá en B/N ahorro de tinta.
              </p>
            )}
          </div>

          {mensajeEstado && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-current/25 px-3 py-2 text-xs font-medium"
            >
              {mensajeEstado}
            </div>
          )}

          {documento.objetivos.length === 0 && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-current/25 px-3 py-2 text-xs"
            >
              No hay objetivos cargados en el plan actual. Se ha preparado una plantilla de
              registro manuscrito en blanco lista para imprimir o descargar.
            </div>
          )}
        </div>

        {/* Área desplazable con la hoja A4 imprimible */}
        <div className="hoja-campo-scroll modal-desplazable-movil flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 sm:p-5">
          <article
            data-hoja-campo-imprimible="true"
            data-modo-impresion={opciones.modoImpresion}
            className={`hoja-campo-imprimible mx-auto w-full max-w-[210mm] rounded-2xl border p-4 sm:p-6 space-y-5 ${obtenerClaseHojaA4(
              tema,
              opciones.modoImpresion
            )}`}
          >
            {/* Cabecera de la hoja A4 */}
            <header className="hoja-campo-cabecera flex flex-wrap items-start justify-between gap-3 border-b border-current/25 pb-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <EmblemaMarca tamanoPx={28} decorativo />
                <div className="min-w-0">
                  <div className="marca-considera text-base sm:text-lg">
                    {documento.marcaVisible}
                  </div>
                  <p className="text-[11px] font-mono opacity-80">
                    Hoja de Campo Nocturna · {entorno.claveDiaCivil} ({entorno.zonaHorariaIana})
                  </p>
                </div>
              </div>

              <div className="dato-tabular text-right text-xs font-mono">
                <div className="font-bold">{entorno.nombreObservatorio}</div>
                <div className="opacity-80">
                  {entorno.latitud.toFixed(4)}°, {entorno.longitud.toFixed(4)}°
                </div>
              </div>
            </header>

            {/* Resumen del entorno de observación */}
            <section aria-label="Resumen del entorno nocturno" className="space-y-2.5">
              <dl className="dato-tabular grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-xl border border-current/20 p-2.5 min-w-0">
                  <dt className="text-[10px] uppercase tracking-wider font-mono opacity-70">
                    Cielo · Bortle / NELM
                  </dt>
                  <dd className="font-semibold mt-0.5">
                    Bortle {entorno.escalaBortle} · {entorno.nelmEstimada.toFixed(1)} mag
                  </dd>
                </div>
                <div className="rounded-xl border border-current/20 p-2.5 min-w-0">
                  <dt className="text-[10px] uppercase tracking-wider font-mono opacity-70">
                    Luna iluminada
                  </dt>
                  <dd className="font-semibold mt-0.5">
                    {entorno.iluminacionLunarPorcentaje}%
                  </dd>
                </div>
                <div className="rounded-xl border border-current/20 p-2.5 min-w-0">
                  <dt className="text-[10px] uppercase tracking-wider font-mono opacity-70">
                    Noche astronómica
                  </dt>
                  <dd className="font-semibold mt-0.5">{textoCrepusculo}</dd>
                </div>
                <div className="rounded-xl border border-current/20 p-2.5 min-w-0">
                  <dt className="text-[10px] uppercase tracking-wider font-mono opacity-70 flex items-center gap-1">
                    <Mountain className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Horizonte local</span>
                  </dt>
                  <dd className="font-semibold mt-0.5 break-words">
                    {entorno.horizonteResumenTexto}
                  </dd>
                </div>
              </dl>

              {opciones.incluirResumenEquipo && (
                <div className="rounded-xl border border-current/20 px-3 py-2 text-xs flex flex-wrap items-center gap-2">
                  <Telescope className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="font-mono text-[11px] uppercase tracking-wider opacity-75">
                    Equipo activo:
                  </span>
                  <span className="font-semibold min-w-0 break-words">
                    {entorno.resumenEquipoActivo ?? 'Sin maletín óptico activo'}
                  </span>
                </div>
              )}

              {documento.totalObjetivosOcultosHorizonte > 0 && (
                <div className="rounded-xl border border-current/35 px-3 py-2 text-xs flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {documento.totalObjetivosOcultosHorizonte} objetivo(s) del plan quedan
                    ocultos tras el perfil de horizonte local.
                  </span>
                </div>
              )}
            </section>

            {/* Objetivos planificados */}
            {documento.objetivos.length > 0 && (
              <section aria-label="Lista de objetivos nocturnos" className="space-y-2.5">
                <h3 className="hoja-campo-titulo-seccion text-xs font-mono uppercase tracking-wider font-bold border-b border-current/20 pb-1">
                  Secuencia de observación ({documento.objetivos.length})
                </h3>

                <ol className="space-y-2.5">
                  {documento.objetivos.map((fila: FilaObjetivoHojaCampo) => {
                    const ventanaTexto =
                      fila.ventanaInicioHora && fila.ventanaFinHora
                        ? `${fila.ventanaInicioHora}–${fila.ventanaFinHora}`
                        : fila.horaCulminacion
                          ? `Culm. ${fila.horaCulminacion}`
                          : 'Sin ventana óptima';

                    return (
                      <li
                        key={fila.id}
                        className="hoja-campo-tarjeta rounded-xl border border-current/20 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="dato-tabular font-mono text-xs font-bold">
                                #{fila.orden}
                              </span>
                              <span className="font-bold text-sm break-words">
                                {fila.nombre}
                              </span>
                              <span className="text-[11px] font-mono opacity-75">
                                {fila.categoriaEtiqueta}
                                {fila.constelacion ? ` · ${fila.constelacion}` : ''}
                                {fila.magnitud !== null
                                  ? ` · Mag ${fila.magnitud.toFixed(1)}`
                                  : ''}
                              </span>
                            </div>

                            <div className="dato-tabular flex flex-wrap items-center gap-2 text-[11px] font-mono">
                              <span>Ventana: {ventanaTexto}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Alt. máx. {Math.round(fila.altitudMaximaGrados)}° / Horiz.{' '}
                                {Math.round(fila.altitudHorizonteEnCulminacionGrados)}°
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>Riesgo lunar: {fila.riesgoLunarEtiqueta}</span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span
                              className={`text-[11px] font-mono px-2 py-0.5 rounded-lg border ${obtenerClaseInsigniaVisibilidad(
                                tema,
                                opciones.modoImpresion,
                                fila.estadoVisibilidad
                              )}`}
                            >
                              {ETIQUETA_VISIBILIDAD_HOJA_CAMPO[fila.estadoVisibilidad]}
                            </span>
                            <span className="text-xs font-mono border border-current/30 rounded-lg px-2 py-0.5">
                              ☐ Observado
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1 text-xs">
                            {opciones.incluirResumenEquipo && fila.recomendacionOcular && (
                              <div className="dato-tabular flex flex-wrap items-center gap-1.5">
                                <Eye className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                                <span className="font-semibold">
                                  Ocular: {fila.recomendacionOcular.etiquetaCorta}
                                </span>
                                <span className="opacity-75 font-mono text-[11px]">
                                  (pupila {fila.recomendacionOcular.pupilaSalidaMm.toFixed(2)} mm ·{' '}
                                  {fila.recomendacionOcular.motivo})
                                </span>
                              </div>
                            )}

                            {opciones.incluirStarHopping && fila.resumenStarHopping && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono opacity-85">
                                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span className="break-words">
                                  Star-hopping: {fila.resumenStarHopping}
                                </span>
                              </div>
                            )}

                            <div className="text-[11px] opacity-80 pt-0.5">
                              <span className="font-mono uppercase tracking-wider opacity-70">
                                Notas:{' '}
                              </span>
                              <span>
                                {fila.notas ?? '__________________________________________'}
                              </span>
                            </div>
                          </div>

                          {opciones.incluirMiniCurvas && fila.miniCurva.length >= 2 && (
                            <MiniCurvaAltitudSvg
                              puntos={fila.miniCurva}
                              nombreAstro={fila.nombre}
                              altitudMaximaGrados={fila.altitudMaximaGrados}
                              altitudHorizonteGrados={fila.altitudHorizonteEnCulminacionGrados}
                              tema={tema}
                              modoImpresion={opciones.modoImpresion}
                            />
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            )}

            {/* Tabla manuscrita en campo */}
            {filasManuscritas.length > 0 && (
              <section
                aria-label="Tabla de registro manuscrito en campo"
                className="hoja-campo-bloque-manuscrito space-y-2"
              >
                <h3 className="hoja-campo-titulo-seccion text-xs font-mono uppercase tracking-wider font-bold border-b border-current/20 pb-1">
                  Registro manuscrito en campo ({filasManuscritas.length} filas)
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className="border border-current/25 px-2 py-1.5 text-left font-mono text-[11px] w-16"
                        >
                          Hora
                        </th>
                        <th
                          scope="col"
                          className="border border-current/25 px-2 py-1.5 text-left font-mono text-[11px] w-36"
                        >
                          Objeto
                        </th>
                        <th
                          scope="col"
                          className="border border-current/25 px-2 py-1.5 text-left font-mono text-[11px] w-32"
                        >
                          Ocular / Filtro
                        </th>
                        <th
                          scope="col"
                          className="border border-current/25 px-2 py-1.5 text-left font-mono text-[11px] w-20"
                        >
                          Seeing
                        </th>
                        <th
                          scope="col"
                          className="border border-current/25 px-2 py-1.5 text-left font-mono text-[11px]"
                        >
                          Notas de campo
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasManuscritas.map((numFila) => (
                        <tr key={numFila} className="hoja-campo-fila-manuscrita">
                          <td className="border border-current/25 px-2 py-3">&nbsp;</td>
                          <td className="border border-current/25 px-2 py-3">&nbsp;</td>
                          <td className="border border-current/25 px-2 py-3">&nbsp;</td>
                          <td className="border border-current/25 px-2 py-3">&nbsp;</td>
                          <td className="border border-current/25 px-2 py-3">&nbsp;</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </article>
        </div>
      </div>
    </div>
  );
}

export default HojaCampoModal;

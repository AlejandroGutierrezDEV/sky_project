import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as EventoTecladoReact,
} from 'react';
import {
  AlertTriangle,
  CalendarPlus,
  Compass,
  Eye,
  EyeOff,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  DetalleEclipseEfemeride,
  EfemerideAnual,
  FaseContactoEclipse,
  TemaVisual,
} from '../types/astronomy';
import {
  calcularProgresoDeContacto,
  evaluarEstadoSimulacionEclipse,
} from '../utils/astronomia/simuladorEclipses';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';
import { azimuthToCardinal } from '../utils/skyProjection';
import { TrazadoSvgAnimado } from './ui/TrazadoSvgAnimado';

export type VelocidadSimuladorEclipse = 60 | 300;

export interface SimuladorEclipsesProps {
  /** Efeméride de eclipse activa (debe contener `evento.eclipse`). */
  evento: EfemerideAnual;
  /** Lista opcional de eclipses del año para conmutar rápidamente sin salir del simulador. */
  eclipsesDisponibles?: ReadonlyArray<EfemerideAnual>;
  tema: TemaVisual;
  latitud: number;
  longitud: number;
  elevacionMetros?: number;
  zonaHorariaIana: string;
  onSeleccionarEclipse?: (eclipse: EfemerideAnual) => void;
  onViajarABoveda?: (fechaInstante: Date, astroIdBoveda: string | null) => void;
  onExportarIcs?: (evento: EfemerideAnual) => void;
  onCerrar?: () => void;
}

interface PaletaSimuladorSvg {
  fondoLienzo: string;
  rejilla: string;
  textoGuia: string;
  textoDestacado: string;
  orbitaTrazo: string;
  penumbraRelleno: string;
  penumbraBorde: string;
  umbraRelleno: string;
  umbraNucleo: string;
  umbraBorde: string;
  lunaBase: string;
  lunaMar: string;
  lunaCobre: string;
  lunaBorde: string;
  solNucleo: string;
  solBorde: string;
  coronaInterior: string;
  coronaExterior: string;
  siluetaLunarSolar: string;
  siluetaLunarBorde: string;
  horizonteSuelo: string;
  horizonteLinea: string;
  indicadorActivo: string;
  indicadorBajo: string;
}

const PALETA_SIMULADOR_POR_TEMA: Readonly<Record<TemaVisual, PaletaSimuladorSvg>> = {
  oscuro: {
    fondoLienzo: '#030712',
    rejilla: 'rgba(148, 163, 184, 0.16)',
    textoGuia: '#94a3b8',
    textoDestacado: '#e2e8f0',
    orbitaTrazo: '#38bdf8',
    penumbraRelleno: 'rgba(148, 163, 184, 0.12)',
    penumbraBorde: 'rgba(148, 163, 184, 0.42)',
    umbraRelleno: 'rgba(127, 29, 29, 0.48)',
    umbraNucleo: 'rgba(69, 10, 10, 0.72)',
    umbraBorde: 'rgba(248, 113, 113, 0.62)',
    lunaBase: '#e2e8f0',
    lunaMar: '#94a3b8',
    lunaCobre: '#b91c1c',
    lunaBorde: '#cbd5e1',
    solNucleo: '#fde047',
    solBorde: '#f59e0b',
    coronaInterior: 'rgba(254, 240, 138, 0.55)',
    coronaExterior: 'rgba(56, 189, 248, 0.04)',
    siluetaLunarSolar: '#050b16',
    siluetaLunarBorde: 'rgba(148, 163, 184, 0.45)',
    horizonteSuelo: 'rgba(15, 23, 42, 0.78)',
    horizonteLinea: '#38bdf8',
    indicadorActivo: '#34d399',
    indicadorBajo: '#fb7185',
  },
  claro: {
    fondoLienzo: '#0f172a',
    rejilla: 'rgba(148, 163, 184, 0.2)',
    textoGuia: '#cbd5e1',
    textoDestacado: '#f8fafc',
    orbitaTrazo: '#38bdf8',
    penumbraRelleno: 'rgba(226, 232, 240, 0.13)',
    penumbraBorde: 'rgba(203, 213, 225, 0.48)',
    umbraRelleno: 'rgba(153, 27, 27, 0.52)',
    umbraNucleo: 'rgba(69, 10, 10, 0.76)',
    umbraBorde: 'rgba(248, 113, 113, 0.7)',
    lunaBase: '#f1f5f9',
    lunaMar: '#94a3b8',
    lunaCobre: '#b91c1c',
    lunaBorde: '#e2e8f0',
    solNucleo: '#fde047',
    solBorde: '#f59e0b',
    coronaInterior: 'rgba(254, 240, 138, 0.58)',
    coronaExterior: 'rgba(56, 189, 248, 0.05)',
    siluetaLunarSolar: '#0f172a',
    siluetaLunarBorde: 'rgba(203, 213, 225, 0.5)',
    horizonteSuelo: 'rgba(2, 6, 23, 0.78)',
    horizonteLinea: '#38bdf8',
    indicadorActivo: '#34d399',
    indicadorBajo: '#fb7185',
  },
  // Blindaje innegociable de visión nocturna: fondo #000000 puro y exclusivamente espectro rojo
  rojo: {
    fondoLienzo: '#000000',
    rejilla: 'rgba(153, 27, 27, 0.34)',
    textoGuia: '#dc2626',
    textoDestacado: '#ef4444',
    orbitaTrazo: '#dc2626',
    penumbraRelleno: 'rgba(69, 10, 10, 0.38)',
    penumbraBorde: '#991b1b',
    umbraRelleno: 'rgba(127, 29, 29, 0.55)',
    umbraNucleo: 'rgba(69, 10, 10, 0.86)',
    umbraBorde: '#ef4444',
    lunaBase: '#dc2626',
    lunaMar: '#991b1b',
    lunaCobre: '#7f1d1d',
    lunaBorde: '#ef4444',
    solNucleo: '#ef4444',
    solBorde: '#dc2626',
    coronaInterior: 'rgba(239, 68, 68, 0.46)',
    coronaExterior: 'rgba(69, 10, 10, 0.04)',
    siluetaLunarSolar: '#000000',
    siluetaLunarBorde: '#991b1b',
    horizonteSuelo: 'rgba(69, 10, 10, 0.42)',
    horizonteLinea: '#dc2626',
    indicadorActivo: '#ef4444',
    indicadorBajo: '#991b1b',
  },
};

const CENTRO_ESCENA_X = 232;
const CENTRO_ESCENA_Y = 148;
const ESCALA_LUNAR_PX = 20;
const ESCALA_SOLAR_PX = 58;

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function esDetalleLunar(detalle: DetalleEclipseEfemeride): boolean {
  return (
    detalle.tipo === 'lunar_total' ||
    detalle.tipo === 'lunar_parcial' ||
    detalle.tipo === 'lunar_penumbral'
  );
}

function obtenerClaseBannerSolar(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'banner-seguridad-solar border-[#dc2626] bg-[#450a0a] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'banner-seguridad-solar border-amber-400 bg-amber-50 text-amber-950';
  }
  return 'banner-seguridad-solar border-amber-400/45 bg-amber-500/12 text-amber-200';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444] hover:bg-[#7f1d1d]/60';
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

function obtenerClaseContactoChip(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] font-semibold'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626] hover:border-[#ef4444] hover:text-[#ef4444]';
  }
  if (tema === 'claro') {
    return activo
      ? 'border-sky-600 bg-sky-100 text-sky-950 font-semibold'
      : 'border-slate-300 bg-white text-slate-700 hover:border-sky-500 hover:text-slate-900';
  }
  return activo
    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200 font-semibold'
    : 'border-slate-700 bg-slate-900/75 text-slate-300 hover:border-cyan-400/60 hover:text-slate-100';
}

function obtenerClaseSelect(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900';
  }
  return 'border-slate-700 bg-slate-900/90 text-slate-100 [color-scheme:dark]';
}

function obtenerClaseOption(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'bg-white text-slate-900';
  return 'bg-slate-900 text-slate-100';
}

function formatearDesfaseMinutos(desfaseMin: number): string {
  if (!Number.isFinite(desfaseMin) || Math.abs(desfaseMin) < 0.2) {
    return 'Máximo (T 0 min)';
  }
  const signo = desfaseMin > 0 ? '+' : '−';
  const abs = Math.abs(Math.round(desfaseMin));
  const horas = Math.floor(abs / 60);
  const mins = abs % 60;
  if (horas === 0) return `T ${signo}${mins} min`;
  return `T ${signo}${horas}h ${String(mins).padStart(2, '0')}m`;
}

/**
 * Simulador geométrico y fotométrico interactivo de eclipses lunares y solares.
 * Desacoplado del reloj por segundo de Time-Lapse, evalúa cada posición del scrubber en O(1)
 * y cumple estrictamente WCAG 2.1 AA, `prefers-reduced-motion: reduce` y el Filtro Rojo `#000000`.
 */
export function SimuladorEclipses({
  evento,
  eclipsesDisponibles = [],
  tema,
  latitud,
  longitud,
  elevacionMetros = 0,
  zonaHorariaIana,
  onSeleccionarEclipse,
  onViajarABoveda,
  onExportarIcs,
  onCerrar,
}: Readonly<SimuladorEclipsesProps>) {
  const idBase = useId();
  const detalle = evento.eclipse;
  const reducirMovimiento = detectarMovimientoReducido();

  const progresoMaximoActual = useMemo(
    () => (detalle ? calcularProgresoDeContacto(detalle, 'MAX') : 0.5),
    [detalle]
  );

  // Estado del scrubber acoplado al ID del evento para reiniciarse limpiamente en MAX al cambiar de eclipse
  const [estadoScrubber, setEstadoScrubber] = useState<{
    eventoId: string;
    progreso: number;
  }>(() => ({
    eventoId: evento.id,
    progreso: progresoMaximoActual,
  }));

  const [reproduciendoEstado, setReproduciendoEstado] = useState<{
    eventoId: string;
    activo: boolean;
  }>({
    eventoId: evento.id,
    activo: false,
  });

  const [velocidad, setVelocidad] = useState<VelocidadSimuladorEclipse>(60);
  const rafRef = useRef<number | null>(null);
  const ultimoFrameMsRef = useRef<number | null>(null);

  const progresoActivo =
    estadoScrubber.eventoId === evento.id ? estadoScrubber.progreso : progresoMaximoActual;
  const reproduciendo =
    reproduciendoEstado.eventoId === evento.id && reproduciendoEstado.activo;

  const actualizarProgreso = useCallback(
    (nuevoProgreso: number) => {
      setEstadoScrubber({
        eventoId: evento.id,
        progreso: acotar(nuevoProgreso, 0, 1),
      });
    },
    [evento.id]
  );

  const detenerReproduccion = useCallback(() => {
    setReproduciendoEstado({ eventoId: evento.id, activo: false });
  }, [evento.id]);

  // Cierre accesible por tecla Escape cuando no hay modales superiores abiertos
  useEffect(() => {
    if (!onCerrar) return undefined;
    const manejarEscape = (ev: globalThis.KeyboardEvent) => {
      if (ev.key !== 'Escape') return;
      if (typeof document !== 'undefined' && document.querySelector('[data-modal-superior="true"]')) {
        return;
      }
      onCerrar();
    };
    document.addEventListener('keydown', manejarEscape);
    return () => {
      document.removeEventListener('keydown', manejarEscape);
    };
  }, [onCerrar]);

  // Reproducción fluida mediante requestAnimationFrame con limpieza garantizada al desmontar
  useEffect(() => {
    if (!reproduciendo || !detalle) {
      ultimoFrameMsRef.current = null;
      return undefined;
    }

    const duracionSimuladaSeg = Math.max(1800, detalle.duracionTotalMin * 60 * 1.12);

    const bucle = (marcaMs: number) => {
      if (ultimoFrameMsRef.current === null) {
        ultimoFrameMsRef.current = marcaMs;
      }
      const deltaSeg = Math.min(0.1, Math.max(0, (marcaMs - ultimoFrameMsRef.current) / 1000));
      ultimoFrameMsRef.current = marcaMs;

      // Escala de avance visual fluida calibrada (x60 ≈ 18 s recorrido completo; x300 ≈ 5.5 s)
      const factorVisual = velocidad === 300 ? 3200 : 1000;
      const incremento = (deltaSeg * factorVisual) / duracionSimuladaSeg;

      let alcanzadoFinal = false;
      setEstadoScrubber((prev) => {
        const base = prev.eventoId === evento.id ? prev.progreso : progresoMaximoActual;
        const siguiente = Math.min(1, base + incremento);
        if (siguiente >= 1) {
          alcanzadoFinal = true;
        }
        return { eventoId: evento.id, progreso: siguiente };
      });

      if (alcanzadoFinal) {
        setReproduciendoEstado({ eventoId: evento.id, activo: false });
        ultimoFrameMsRef.current = null;
        return;
      }

      rafRef.current = window.requestAnimationFrame(bucle);
    };

    rafRef.current = window.requestAnimationFrame(bucle);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ultimoFrameMsRef.current = null;
    };
  }, [reproduciendo, velocidad, detalle, evento.id, progresoMaximoActual]);

  const progresosContactos = useMemo(() => {
    if (!detalle) return new Map<FaseContactoEclipse, number>();
    const mapa = new Map<FaseContactoEclipse, number>();
    for (const c of detalle.contactos) {
      mapa.set(c.codigo, calcularProgresoDeContacto(detalle, c.codigo));
    }
    return mapa;
  }, [detalle]);

  if (!detalle) {
    return null;
  }

  const esLunar = esDetalleLunar(detalle);
  const paleta = PALETA_SIMULADOR_POR_TEMA[tema];

  const estado = evaluarEstadoSimulacionEclipse(
    detalle,
    progresoActivo,
    latitud,
    longitud,
    elevacionMetros,
    zonaHorariaIana
  );

  // Contacto más cercano para resaltado activo en la botonera
  let contactoCercano: FaseContactoEclipse | null = null;
  let menorDifProgreso = 0.025;
  for (const [codigo, progContacto] of progresosContactos.entries()) {
    const dif = Math.abs(progContacto - estado.progresoNorm);
    if (dif <= menorDifProgreso) {
      menorDifProgreso = dif;
      contactoCercano = codigo;
    }
  }

  const manejarAlternarReproduccion = () => {
    if (reproduciendo) {
      detenerReproduccion();
      return;
    }
    if (progresoActivo >= 0.995) {
      actualizarProgreso(0);
    }
    setReproduciendoEstado({ eventoId: evento.id, activo: true });
  };

  const manejarTecladoScrubber = (ev: EventoTecladoReact<HTMLInputElement>) => {
    const paso = ev.shiftKey ? 0.05 : 0.02;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      detenerReproduccion();
      actualizarProgreso(progresoActivo + paso);
    } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') {
      ev.preventDefault();
      detenerReproduccion();
      actualizarProgreso(progresoActivo - paso);
    } else if (ev.key === 'Home') {
      ev.preventDefault();
      detenerReproduccion();
      actualizarProgreso(0);
    } else if (ev.key === 'End') {
      ev.preventDefault();
      detenerReproduccion();
      actualizarProgreso(1);
    }
  };

  // Geometría SVG calculada en tiempo real a partir del estado O(1)
  const escalaPx = esLunar ? ESCALA_LUNAR_PX : ESCALA_SOLAR_PX;
  const xMovil = CENTRO_ESCENA_X + estado.desplazamientoXNorm * escalaPx;
  const yMovil = CENTRO_ESCENA_Y - estado.desplazamientoYNorm * escalaPx;

  const radioPenumbraPx = esLunar ? estado.radioPenumbraNorm * escalaPx : 0;
  const radioUmbraPx = esLunar ? estado.radioOcultadorNorm * escalaPx : 0;
  const radioLunaOcultadoraSolarPx = !esLunar ? estado.radioOcultadorNorm * escalaPx : 0;

  // Opacidad cobriza en eclipse lunar proporcional a la fracción umbral cubierta
  const opacidadCobreLunar = esLunar
    ? acotar(estado.fraccionOscurecida * 0.86, 0, 0.86)
    : 0;
  const distanciaLunarNorm = Math.hypot(estado.desplazamientoXNorm, estado.desplazamientoYNorm);
  const inmersionPenumbral =
    esLunar && estado.radioPenumbraNorm > 0
      ? acotar((1 + estado.radioPenumbraNorm - distanciaLunarNorm) / 2.2, 0, 0.38)
      : 0;

  // Intensidad de la corona solar cerca de la totalidad o anularidad
  const intensidadCoronaSolar = !esLunar
    ? estado.faseActiva === 'totalidad'
      ? 1
      : estado.faseActiva === 'anularidad'
        ? 0.72
        : acotar((estado.fraccionOscurecida - 0.75) * 2.4, 0.14, 0.65)
    : 0;

  // Coordenada Y del medidor lateral de horizonte (-90° a +90°, horizonte 0° en y = 178)
  const yHorizonteCero = 178;
  const yCenit = 52;
  const yNadir = 248;
  const yIndicadorAltitud =
    estado.altitudDeg >= 0
      ? yHorizonteCero - (acotar(estado.altitudDeg, 0, 90) / 90) * (yHorizonteCero - yCenit)
      : yHorizonteCero + (Math.abs(acotar(estado.altitudDeg, -90, 0)) / 90) * (yNadir - yHorizonteCero);

  const idGradienteCorona = `${idBase}-grad-corona`;
  const idGradienteUmbra = `${idBase}-grad-umbra`;
  const idClipLuna = `${idBase}-clip-luna`;
  const cardinalTexto = azimuthToCardinal(estado.azimutDeg);
  const porcentajeOscurecido = Math.round(estado.fraccionOscurecida * 100);
  const claseHudTema =
    tema === 'rojo' ? 'hud-rojo' : tema === 'claro' ? 'hud-claro' : 'hud-oscuro';

  const marcasEjeX = [-180, -140, -100, -60, -20, 20, 60, 100, 140, 180];
  const marcasEjeY = [-100, -60, -20, 20, 60, 100];

  return (
    <section
      aria-labelledby={`${idBase}-titulo`}
      className="superficie-hud rounded-2xl p-3.5 sm:p-4 space-y-3.5"
    >
      {/* Cabecera del simulador con selector rápido de eclipses y cierre */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-0.5 min-w-0">
          <p className="etiqueta-telemetria text-[10px] text-[var(--acento-texto)]">
            Simulador interactivo de eclipses · Geometría en vivo
          </p>
          <h3
            id={`${idBase}-titulo`}
            className="font-display text-base sm:text-lg font-semibold text-[var(--texto-principal)]"
          >
            {evento.titulo}
          </h3>
          <p className="text-xs text-[var(--texto-secundario)]">{evento.resumenVisibilidad}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0 max-w-full">
          {eclipsesDisponibles.length > 1 && onSeleccionarEclipse && (
            <label className="inline-flex items-center gap-1.5 text-xs min-w-0 max-w-full flex-1 sm:flex-initial">
              <span className="sr-only">Cambiar eclipse simulado</span>
              <select
                aria-label="Cambiar eclipse simulado"
                value={evento.id}
                onChange={(ev) => {
                  const elegido = eclipsesDisponibles.find((item) => item.id === ev.target.value);
                  if (elegido) {
                    detenerReproduccion();
                    onSeleccionarEclipse(elegido);
                  }
                }}
                className={`foco-editorial min-h-11 w-full sm:w-auto max-w-full min-w-0 px-3 rounded-xl border text-xs font-medium cursor-pointer ${obtenerClaseSelect(tema)}`}
              >
                {eclipsesDisponibles.map((item) => (
                  <option
                    key={item.id}
                    value={item.id}
                    className={obtenerClaseOption(tema)}
                  >
                    {item.claveDiaCivil} · {item.titulo}
                  </option>
                ))}
              </select>
            </label>
          )}

          {onCerrar && (
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar simulador"
              className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(tema)}`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cerrar simulador</span>
            </button>
          )}
        </div>
      </div>

      {/* Banner obligatorio de seguridad ocular ISO 12312-2 en eclipses solares */}
      {!esLunar && (
        <div
          role="note"
          aria-label="Advertencia de seguridad ocular solar ISO 12312-2"
          className={`px-3.5 py-2.5 flex items-start gap-2.5 text-xs leading-relaxed ${obtenerClaseBannerSolar(tema)}`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Protección ocular obligatoria · Norma ISO 12312-2
            </p>
            <p className="opacity-95">{detalle.notaSeguridad}</p>
          </div>
        </div>
      )}

      {/* Lienzo SVG astronómico + indicador lateral de horizonte local */}
      <div className={`lienzo-simulador-eclipse hud-esquinas ${claseHudTema} overflow-hidden`}>
        <svg
          viewBox="0 0 560 288"
          role="img"
          aria-label={`Simulación geométrica de ${evento.titulo}: ${estado.etiquetaFase}, oscurecimiento ${porcentajeOscurecido} por ciento, altitud local ${estado.altitudDeg} grados`}
          className="w-full h-auto block select-none"
        >
          <defs>
            <radialGradient id={idGradienteCorona} cx="50%" cy="50%" r="50%">
              <stop offset="28%" stopColor={paleta.coronaInterior} />
              <stop offset="70%" stopColor={paleta.coronaExterior} />
              <stop offset="100%" stopColor={paleta.fondoLienzo} stopOpacity="0" />
            </radialGradient>

            <radialGradient id={idGradienteUmbra} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={paleta.umbraNucleo} />
              <stop offset="78%" stopColor={paleta.umbraRelleno} />
              <stop offset="100%" stopColor={paleta.umbraRelleno} />
            </radialGradient>

            <clipPath id={idClipLuna}>
              <circle cx={xMovil} cy={yMovil} r={escalaPx} />
            </clipPath>
          </defs>

          <rect x="0" y="0" width="560" height="288" fill={paleta.fondoLienzo} />

          {/* Retícula y ejes graduados tenues 1px calibrados sobre el plano del eclipse */}
          <g aria-hidden="true" data-reticula-calibrada="eclipse">
            <line
              x1="24"
              y1={CENTRO_ESCENA_Y}
              x2="436"
              y2={CENTRO_ESCENA_Y}
              stroke={paleta.rejilla}
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <line
              x1={CENTRO_ESCENA_X}
              y1="20"
              x2={CENTRO_ESCENA_X}
              y2="270"
              stroke={paleta.rejilla}
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            {marcasEjeX.map((dx) => {
              const xMarca = CENTRO_ESCENA_X + dx;
              const esMayor = Math.abs(dx) % 60 === 0;
              const semialto = esMayor ? 4.5 : 2.5;
              return (
                <line
                  key={`tx-${dx}`}
                  x1={xMarca}
                  y1={CENTRO_ESCENA_Y - semialto}
                  x2={xMarca}
                  y2={CENTRO_ESCENA_Y + semialto}
                  stroke={paleta.rejilla}
                  strokeWidth="1"
                />
              );
            })}
            {marcasEjeY.map((dy) => {
              const yMarca = CENTRO_ESCENA_Y + dy;
              const esMayor = Math.abs(dy) % 60 === 0;
              const semiancho = esMayor ? 4.5 : 2.5;
              return (
                <line
                  key={`ty-${dy}`}
                  x1={CENTRO_ESCENA_X - semiancho}
                  y1={yMarca}
                  x2={CENTRO_ESCENA_X + semiancho}
                  y2={yMarca}
                  stroke={paleta.rejilla}
                  strokeWidth="1"
                />
              );
            })}
            {/* Regla perimetral superior e inferior de 1px */}
            {[72, 152, 232, 312, 392].map((xBorde) => (
              <g key={`tb-${xBorde}`}>
                <line x1={xBorde} y1="6" x2={xBorde} y2="11" stroke={paleta.rejilla} strokeWidth="1" />
                <line x1={xBorde} y1="277" x2={xBorde} y2="282" stroke={paleta.rejilla} strokeWidth="1" />
              </g>
            ))}
          </g>

          {esLunar ? (
            <g>
              {/* Cono de penumbra terrestre */}
              <circle
                cx={CENTRO_ESCENA_X}
                cy={CENTRO_ESCENA_Y}
                r={radioPenumbraPx}
                fill={paleta.penumbraRelleno}
                stroke={paleta.penumbraBorde}
                strokeWidth="1"
                strokeDasharray="4 3"
              />
              <text
                x={CENTRO_ESCENA_X}
                y={Math.max(18, CENTRO_ESCENA_Y - radioPenumbraPx - 6)}
                textAnchor="middle"
                fill={paleta.textoGuia}
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                PENUMBRA
              </text>

              {/* Cono de umbra terrestre */}
              <circle
                cx={CENTRO_ESCENA_X}
                cy={CENTRO_ESCENA_Y}
                r={radioUmbraPx}
                fill={`url(#${idGradienteUmbra})`}
                stroke={paleta.umbraBorde}
                strokeWidth="1.25"
              />
              <text
                x={CENTRO_ESCENA_X}
                y={CENTRO_ESCENA_Y + radioUmbraPx + 13}
                textAnchor="middle"
                fill={paleta.textoGuia}
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                UMBRA TERRESTRE
              </text>

              {/* Cuerda orbital animada del centro lunar */}
              <TrazadoSvgAnimado
                key={`orbita-lunar-${evento.id}`}
                forma="line"
                x1={34}
                y1={yMovil}
                x2={428}
                y2={yMovil}
                stroke={paleta.orbitaTrazo}
                strokeWidth={1.2}
                strokeOpacity={0.55}
                duracionMs={680}
                movimientoReducido={reducirMovimiento}
                dataTrazo="orbita-eclipse-lunar"
              />

              {/* Disco lunar con mares vectoriales, atenuación penumbral y viraje cobrizo en umbra */}
              <g clipPath={`url(#${idClipLuna})`}>
                <circle
                  cx={xMovil}
                  cy={yMovil}
                  r={escalaPx}
                  fill={paleta.lunaBase}
                />
                <circle
                  cx={xMovil - escalaPx * 0.28}
                  cy={yMovil - escalaPx * 0.18}
                  r={escalaPx * 0.34}
                  fill={paleta.lunaMar}
                  opacity="0.38"
                />
                <circle
                  cx={xMovil + escalaPx * 0.22}
                  cy={yMovil + escalaPx * 0.16}
                  r={escalaPx * 0.26}
                  fill={paleta.lunaMar}
                  opacity="0.3"
                />
                {inmersionPenumbral > 0 && (
                  <circle
                    cx={xMovil}
                    cy={yMovil}
                    r={escalaPx}
                    fill={paleta.fondoLienzo}
                    opacity={inmersionPenumbral}
                  />
                )}
                {opacidadCobreLunar > 0 && (
                  <circle
                    cx={CENTRO_ESCENA_X}
                    cy={CENTRO_ESCENA_Y}
                    r={radioUmbraPx}
                    fill={paleta.lunaCobre}
                    opacity={opacidadCobreLunar}
                  />
                )}
              </g>
              <circle
                cx={xMovil}
                cy={yMovil}
                r={escalaPx}
                fill="none"
                stroke={paleta.lunaBorde}
                strokeWidth="1.2"
              />
            </g>
          ) : (
            <g>
              {/* Corona solar exterior */}
              <circle
                cx={CENTRO_ESCENA_X}
                cy={CENTRO_ESCENA_Y}
                r={escalaPx * (estado.faseActiva === 'totalidad' ? 2.15 : 1.78)}
                fill={`url(#${idGradienteCorona})`}
                opacity={intensidadCoronaSolar}
                className={
                  !reducirMovimiento &&
                  (estado.faseActiva === 'totalidad' || estado.faseActiva === 'anularidad')
                    ? 'corona-eclipse-activa'
                    : undefined
                }
              />

              {/* Trayectoria aparente de la Luna */}
              <TrazadoSvgAnimado
                key={`orbita-solar-${evento.id}`}
                forma="line"
                x1={34}
                y1={yMovil}
                x2={428}
                y2={yMovil}
                stroke={paleta.orbitaTrazo}
                strokeWidth={1.15}
                strokeOpacity={0.45}
                duracionMs={680}
                movimientoReducido={reducirMovimiento}
                dataTrazo="orbita-eclipse-solar"
              />

              {/* Disco solar principal */}
              <circle
                cx={CENTRO_ESCENA_X}
                cy={CENTRO_ESCENA_Y}
                r={escalaPx}
                fill={paleta.solNucleo}
                stroke={paleta.solBorde}
                strokeWidth="1.5"
              />

              {/* Silueta del disco lunar móvil */}
              <circle
                cx={xMovil}
                cy={yMovil}
                r={radioLunaOcultadoraSolarPx}
                fill={paleta.siluetaLunarSolar}
                stroke={paleta.siluetaLunarBorde}
                strokeWidth="1.15"
              />
            </g>
          )}

          {/* Leyenda superior izquierda en el lienzo */}
          <text
            x="18"
            y="24"
            fill={paleta.textoDestacado}
            fontSize="11"
            fontWeight="600"
            fontFamily="var(--font-mono)"
          >
            {estado.etiquetaFase}
          </text>
          <text
            x="18"
            y="40"
            fill={paleta.textoGuia}
            fontSize="10"
            fontFamily="var(--font-mono)"
          >
            {estado.fechaHoraLocalTexto} · {formatearDesfaseMinutos(estado.desfaseRespectoMaxMin)}
          </text>

          {/* Columna derecha: medidor compacto de horizonte y altitud local (-90° a +90°) */}
          <g transform="translate(454, 0)">
            <line
              x1="0"
              y1="16"
              x2="0"
              y2="272"
              stroke={paleta.rejilla}
              strokeWidth="1"
            />
            <text
              x="52"
              y="26"
              textAnchor="middle"
              fill={paleta.textoGuia}
              fontSize="9"
              fontFamily="var(--font-mono)"
            >
              ALTITUD LOCAL
            </text>

            {/* Zona bajo el horizonte (0° a -90°) */}
            <rect
              x="16"
              y={yHorizonteCero}
              width="72"
              height={yNadir - yHorizonteCero}
              rx="4"
              fill={paleta.horizonteSuelo}
            />

            {/* Escala vertical 90°, 60°, 30°, 0° */}
            {[90, 60, 30, 0].map((marcaDeg) => {
              const yMarca =
                yHorizonteCero - (marcaDeg / 90) * (yHorizonteCero - yCenit);
              return (
                <g key={marcaDeg}>
                  <line
                    x1="16"
                    y1={yMarca}
                    x2="88"
                    y2={yMarca}
                    stroke={marcaDeg === 0 ? paleta.horizonteLinea : paleta.rejilla}
                    strokeWidth={marcaDeg === 0 ? '1.5' : '1'}
                  />
                  <text
                    x="13"
                    y={yMarca + 3}
                    textAnchor="end"
                    fill={paleta.textoGuia}
                    fontSize="8.5"
                    fontFamily="var(--font-mono)"
                  >
                    {marcaDeg}°
                  </text>
                </g>
              );
            })}

            {/* Marcador dinámico de altitud del astro */}
            <line
              x1="20"
              y1={yIndicadorAltitud}
              x2="84"
              y2={yIndicadorAltitud}
              stroke={estado.visibleEnObservador ? paleta.indicadorActivo : paleta.indicadorBajo}
              strokeWidth="1.5"
            />
            <circle
              cx="52"
              cy={yIndicadorAltitud}
              r="5"
              fill={estado.visibleEnObservador ? paleta.indicadorActivo : paleta.indicadorBajo}
            />

            <text
              x="52"
              y="265"
              textAnchor="middle"
              fill={estado.visibleEnObservador ? paleta.indicadorActivo : paleta.indicadorBajo}
              fontSize="9.5"
              fontWeight="600"
              fontFamily="var(--font-mono)"
            >
              {estado.altitudDeg > 0 ? `+${estado.altitudDeg.toFixed(1)}°` : `${estado.altitudDeg.toFixed(1)}°`} · {cardinalTexto}
            </text>
            <text
              x="52"
              y="278"
              textAnchor="middle"
              fill={paleta.textoGuia}
              fontSize="8.5"
              fontFamily="var(--font-mono)"
            >
              {estado.visibleEnObservador ? 'VISIBLE AQUÍ' : 'BAJO HORIZ.'}
            </text>
          </g>
        </svg>
      </div>

      {/* Consola de telemetría tabular en tiempo real estilo NASA/JPL */}
      <div className="superficie-elevada rounded-xl px-3.5 py-3 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
            {esLunar ? 'Umbra / Fase' : 'Ocultación / Fase'}
          </p>
          <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
            {porcentajeOscurecido}
            <span className="font-mono text-xs font-medium text-[var(--texto-secundario)] ml-0.5">
              %
            </span>
          </p>
          <p
            className="font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate"
            title={estado.etiquetaFase}
          >
            {estado.etiquetaFase}
          </p>
        </div>

        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
            Magnitud instantánea
          </p>
          <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
            {estado.magnitudInstantanea.toFixed(2)}
          </p>
          <p className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate">
            Máx {detalle.magnitud.toFixed(2)} · {detalle.duracionTotalMin} min
          </p>
        </div>

        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
            Altitud local
          </p>
          <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
            {estado.altitudDeg > 0 ? `+${estado.altitudDeg.toFixed(1)}°` : `${estado.altitudDeg.toFixed(1)}°`}
          </p>
          <p className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 inline-flex items-center gap-1 max-w-full">
            {estado.visibleEnObservador ? (
              <Eye className="w-3 h-3 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3 h-3 opacity-75 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              Az {Math.round(estado.azimutDeg)}° ({cardinalTexto})
            </span>
          </p>
        </div>

        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
            Instante ({zonaHorariaIana})
          </p>
          <p className="dato-telemetria-xl text-base sm:text-lg text-[var(--texto-principal)] mt-1.5 truncate" title={estado.fechaHoraLocalTexto}>
            {estado.fechaHoraLocalTexto}
          </p>
          <p className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate">
            {formatearDesfaseMinutos(estado.desfaseRespectoMaxMin)}
          </p>
        </div>
      </div>

      {/* Línea de tiempo interactiva (scrubber accesible por ratón, tacto y teclado) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label
            htmlFor={`${idBase}-scrubber`}
            className="font-medium text-[var(--texto-principal)]"
          >
            Línea de tiempo del eclipse
          </label>
          <span className="dato-tabular font-mono text-[var(--acento-texto)]">
            {formatearDesfaseMinutos(estado.desfaseRespectoMaxMin)}
          </span>
        </div>

        <input
          id={`${idBase}-scrubber`}
          type="range"
          min={0}
          max={1000}
          step={1}
          value={Math.round(estado.progresoNorm * 1000)}
          aria-label="Línea de tiempo del eclipse"
          aria-valuemin={0}
          aria-valuemax={1000}
          aria-valuenow={Math.round(estado.progresoNorm * 1000)}
          aria-valuetext={`${estado.fechaHoraLocalTexto}, ${estado.etiquetaFase}, oscurecimiento ${porcentajeOscurecido}%`}
          onChange={(ev) => {
            detenerReproduccion();
            actualizarProgreso(Number(ev.target.value) / 1000);
          }}
          onKeyDown={manejarTecladoScrubber}
          className="rango-hud foco-editorial min-h-11 text-[var(--acento-principal)]"
        />

        {/* Píldoras de salto directo a contactos reales (P1..P4 / C1..C4) */}
        <div
          role="group"
          aria-label="Contactos principales del eclipse"
          className="flex flex-wrap items-center gap-1.5"
        >
          {detalle.contactos.map((contacto) => {
            const esContactoActivo = contactoCercano === contacto.codigo;
            return (
              <button
                key={contacto.codigo}
                type="button"
                onClick={() => {
                  detenerReproduccion();
                  const destino = progresosContactos.get(contacto.codigo) ?? 0.5;
                  actualizarProgreso(destino);
                }}
                title={`${contacto.etiqueta} (${contacto.horaLocalTexto} · Alt ${contacto.altitudDeg}°)`}
                aria-pressed={esContactoActivo}
                className={`foco-editorial dato-tabular inline-flex items-center gap-1.5 min-h-11 px-2.5 py-1.5 rounded-xl border text-xs font-mono whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseContactoChip(
                  tema,
                  esContactoActivo
                )}`}
              >
                <span className="font-bold">{contacto.codigo}</span>
                <span>{contacto.horaLocalTexto}</span>
                <span className="text-[10px] opacity-80">
                  ({contacto.altitudDeg > 0 ? `+${Math.round(contacto.altitudDeg)}°` : `${Math.round(contacto.altitudDeg)}°`})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Barra inferior de controles de reproducción y acciones puente */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--borde-separador)]">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={manejarAlternarReproduccion}
            aria-pressed={reproduciendo}
            className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
              tema
            )}`}
          >
            {reproduciendo ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pausar</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reproducir</span>
              </>
            )}
          </button>

          <div
            role="group"
            aria-label="Velocidad de simulación"
            className="inline-flex items-center rounded-xl border border-[var(--borde-sutil)] p-0.5 bg-[var(--superficie-panel)]/60"
          >
            {([60, 300] as const).map((vel) => {
              const activa = velocidad === vel;
              return (
                <button
                  key={vel}
                  type="button"
                  aria-pressed={activa}
                  onClick={() => setVelocidad(vel)}
                  className={`foco-editorial dato-tabular min-h-11 px-2.5 rounded-lg font-mono text-xs cursor-pointer transition-colors motion-reduce:transition-none ${
                    activa
                      ? 'bg-[var(--acento-suave)] text-[var(--acento-texto)] font-semibold border border-[var(--borde-activo)]'
                      : 'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]'
                  }`}
                >
                  ×{vel}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              detenerReproduccion();
              actualizarProgreso(progresoMaximoActual);
            }}
            className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
              tema
            )}`}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ir al máximo</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onViajarABoveda && (
            <button
              type="button"
              onClick={() => {
                detenerReproduccion();
                const fechaInstante = new Date(estado.instanteIsoUtc);
                onViajarABoveda(fechaInstante, evento.astroIdBoveda);
              }}
              className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema
              )}`}
            >
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Viajar a este instante en la Bóveda</span>
            </button>
          )}

          {onExportarIcs && (
            <button
              type="button"
              onClick={() => onExportarIcs(evento)}
              className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema
              )}`}
            >
              <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar .ics</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

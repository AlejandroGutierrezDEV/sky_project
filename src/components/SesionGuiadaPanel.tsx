import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  BookText,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Eye,
  Lightbulb,
  MapPin,
  MoonStar,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Telescope,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import {
  DURACION_ADAPTACION_OCULAR_MS,
  useContadorMeteoros,
} from '../hooks/useContadorMeteoros';
import { useCuadernoObservacion } from '../hooks/useCuadernoObservacion';
import {
  MAX_LONGITUD_NOTAS_SESION,
  useSesionGuiada,
} from '../hooks/useSesionGuiada';
import { useSecuenciaCinetica } from '../hooks/useSecuenciaCinetica';
import type {
  FaseSesionGuiada,
  ObjetivoSesionGuiada,
  RegistroObservacion,
  TemaVisual,
} from '../types/astronomy';
import {
  formatearResumenEquipoOptico,
  leerConfiguracionTelescopioGuardada,
} from '../utils/astronomia/opticaTelescopio';
import { calcularIndicePestanaDestino } from '../utils/navegacion';
import { NumeroAnimado } from './ui/NumeroAnimado';
import { RejillaEscalonada } from './ui/RejillaEscalonada';
import { TrazadoSvgAnimado } from './ui/TrazadoSvgAnimado';

interface DefinicionFaseUI {
  id: FaseSesionGuiada;
  numero: number;
  etiquetaCorta: string;
  titulo: string;
}

const FASES_SESION: readonly DefinicionFaseUI[] = [
  { id: 'preparacion', numero: 1, etiquetaCorta: 'Preparación', titulo: 'Preparación de campo' },
  {
    id: 'adaptacion_ocular',
    numero: 2,
    etiquetaCorta: 'Adaptación',
    titulo: 'Adaptación ocular (20 min)',
  },
  {
    id: 'observacion_objetivos',
    numero: 3,
    etiquetaCorta: 'Objetivos',
    titulo: 'Ruta de observación',
  },
  { id: 'cierre_cuaderno', numero: 4, etiquetaCorta: 'Cierre', titulo: 'Cierre y cuaderno' },
];

const ETIQUETA_CATEGORIA_OBJETIVO: Readonly<
  Record<ObjetivoSesionGuiada['categoria'], string>
> = {
  planeta: 'Planeta',
  luna: 'Luna',
  messier: 'Messier',
  estrella: 'Estrella',
};

const CLASE_FOCO: Record<TemaVisual, string> = {
  oscuro: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
  claro: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600',
  rojo: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500',
};

function obtenerClaseContenedorPrincipal(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'hud-esquinas hud-rojo bg-black border-red-800 text-red-500';
  }
  if (tema === 'claro') {
    return 'panel-observatorio hud-esquinas hud-claro border-slate-300 text-slate-900';
  }
  return 'panel-observatorio hud-esquinas hud-oscuro border-cyan-400/20 text-slate-100';
}

function obtenerClaseTarjetaInterna(tema: TemaVisual, destacada = false): string {
  if (tema === 'rojo') {
    return destacada
      ? 'border-red-500 bg-red-950/35 text-red-500'
      : 'border-red-900/80 bg-black text-red-500';
  }
  if (tema === 'claro') {
    return destacada
      ? 'border-sky-600/50 bg-sky-50/90 text-slate-900'
      : 'border-slate-200 bg-white/95 text-slate-900';
  }
  return destacada
    ? 'border-cyan-400/50 bg-cyan-950/25 text-slate-100'
    : 'border-slate-800 bg-slate-900/60 text-slate-100';
}

function obtenerClasePasoTab(tema: TemaVisual, activo: boolean): string {
  if (activo) {
    if (tema === 'rojo') {
      return 'border-red-500 bg-red-950/80 text-red-400 font-semibold';
    }
    if (tema === 'claro') {
      return 'border-sky-700 bg-sky-700 text-white font-semibold';
    }
    return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 font-semibold';
  }
  if (tema === 'rojo') {
    return 'border-red-900/80 bg-black text-red-600 hover:bg-red-950/40 hover:text-red-500';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100';
  }
  return 'border-slate-700/80 bg-slate-900/50 text-slate-300 hover:bg-slate-800/80';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/85 text-red-400 hover:bg-red-950';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-cyan-400/60 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-500 hover:bg-red-950/50';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseBotonExito(tema: TemaVisual, activo: boolean): string {
  if (!activo) {
    return obtenerClaseBotonSecundario(tema);
  }
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950 text-red-400 font-semibold';
  }
  if (tema === 'claro') {
    return 'border-emerald-700 bg-emerald-50 text-emerald-900 font-semibold';
  }
  return 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 font-semibold';
}

function obtenerClaseBotonPeligro(tema: TemaVisual, confirmando: boolean): string {
  if (confirmando) {
    if (tema === 'rojo') return 'border-red-500 bg-red-950 text-red-400 hover:bg-red-900/70';
    if (tema === 'claro') return 'border-rose-600 bg-rose-600 text-white hover:bg-rose-700';
    return 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500';
  }
  if (tema === 'rojo') return 'border-red-800 bg-black text-red-500 hover:bg-red-950/50';
  if (tema === 'claro') return 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100';
  return 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20';
}

function obtenerClaseInsignia(tema: TemaVisual, destacada = false): string {
  if (tema === 'rojo') {
    return destacada
      ? 'border-red-500 bg-red-950/80 text-red-400'
      : 'border-red-800 bg-black text-red-500';
  }
  if (tema === 'claro') {
    return destacada
      ? 'border-emerald-600/40 bg-emerald-50 text-emerald-900'
      : 'border-sky-300 bg-sky-50 text-sky-900';
  }
  return destacada
    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
    : 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200';
}

function obtenerClasePistaProgreso(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-950/70 border border-red-900/80';
  if (tema === 'claro') return 'bg-slate-200';
  return 'bg-slate-800';
}

function obtenerClaseRellenoProgreso(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-600';
  if (tema === 'claro') return 'bg-sky-700';
  return 'bg-cyan-400';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-500 placeholder:text-red-800 [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-400 [color-scheme:dark]';
}

function obtenerClaseTextoSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-red-600';
  if (tema === 'claro') return 'text-slate-600';
  return 'text-slate-400';
}

function obtenerColorBrujulaObjetivo(
  categoria: ObjetivoSesionGuiada['categoria'],
  tema: TemaVisual
): string {
  if (tema === 'rojo') return '#ef4444';
  if (categoria === 'luna') return '#f8fafc';
  if (categoria === 'planeta') return '#fbbf24';
  if (categoria === 'messier') return '#34d399';
  return '#38bdf8';
}

interface PaletaAnilloFases {
  pista: string;
  activo: string;
  fondoInterior: string;
}

function obtenerPaletaAnilloFases(tema: TemaVisual): PaletaAnilloFases {
  if (tema === 'rojo') {
    return {
      pista: '#450a0a',
      activo: '#ef4444',
      fondoInterior: '#000000',
    };
  }
  if (tema === 'claro') {
    return {
      pista: 'rgba(15, 23, 42, 0.14)',
      activo: '#0284c7',
      fondoInterior: 'transparent',
    };
  }
  return {
    pista: 'rgba(148, 163, 184, 0.22)',
    activo: '#38bdf8',
    fondoInterior: 'transparent',
  };
}

/** Construye un arco circular SVG en sentido horario entre dos ángulos en grados (0° = 3 h, -90° = 12 h). */
function construirArcoSegmentoFase(
  cx: number,
  cy: number,
  radio: number,
  anguloInicioDeg: number,
  anguloFinDeg: number
): string {
  const radInicio = (anguloInicioDeg * Math.PI) / 180;
  const radFin = (anguloFinDeg * Math.PI) / 180;
  const x1 = cx + radio * Math.cos(radInicio);
  const y1 = cy + radio * Math.sin(radInicio);
  const x2 = cx + radio * Math.cos(radFin);
  const y2 = cy + radio * Math.sin(radFin);
  const arcoGrande = anguloFinDeg - anguloInicioDeg > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${radio} ${radio} 0 ${arcoGrande} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

const ARCOS_FASES_SESION: readonly string[] = [
  construirArcoSegmentoFase(22, 22, 17, -84, -6),
  construirArcoSegmentoFase(22, 22, 17, 6, 84),
  construirArcoSegmentoFase(22, 22, 17, 96, 174),
  construirArcoSegmentoFase(22, 22, 17, 186, 264),
];

function formatearMinutosSegundos(ms: number): string {
  const segundosTotales = Math.max(0, Math.floor(ms / 1000));
  const minutos = Math.floor(segundosTotales / 60);
  const segundos = segundosTotales % 60;
  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`;
}

function mapearCategoriaARegistroCuaderno(
  categoria: ObjetivoSesionGuiada['categoria']
): RegistroObservacion['categoriaAstro'] {
  return categoria;
}

/**
 * Panel de Sesión Nocturna Guiada paso a paso en 4 fases:
 * 1. Preparación de campo (checklist + Filtro Rojo + Pantalla activa)
 * 2. Adaptación ocular de 20 min sincronizada con `useContadorMeteoros`
 * 3. Ruta de 5–8 objetivos ordenados por culminación (Bóveda, Brújula 3D, Cuaderno)
 * 4. Cierre, resumen de la noche y reinicio con confirmación en línea
 */
export function SesionGuiadaPanel() {
  const {
    tema,
    cambiarTema,
    ubicacion,
    bortleActual,
    pantallaActiva,
    pantallaActivaSoportada,
    alternarPantallaActiva,
    irACieloConAstro,
    apuntarObjetivoEnBrujula,
    abrirCuadernoConContexto,
  } = useObservatorio();

  const {
    claveDiaCivil,
    faseActiva,
    setFaseActiva,
    checklistPreparacion,
    alternarPasoPreparacion,
    objetivos,
    marcarObjetivoObservado,
    alternarObjetivoObservado,
    notasRapidasSesion,
    setNotasRapidasSesion,
    totalObservados,
    progresoPorcentaje,
    reiniciarSesionGuiada,
  } = useSesionGuiada();

  const {
    inicioAdaptacionMs,
    acumuladoAdaptacionMs,
    alternarAdaptacionOcular,
    reiniciarAdaptacionOcular,
  } = useContadorMeteoros();

  const { registros: registrosCuaderno, registrarObservacion } = useCuadernoObservacion();

  const idTitulo = useId();
  const idPanelFase = useId();
  const idNotasCierre = useId();
  const seccionRef = useRef<HTMLElement | null>(null);
  const refsPestanas = useRef<Array<HTMLButtonElement | null>>([]);
  const { activa: secuenciaActiva, movimientoReducido } = useSecuenciaCinetica(seccionRef, {
    inmediata: true,
  });

  const [ahoraMs, setAhoraMs] = useState<number>(() => Date.now());
  const [confirmandoReinicio, setConfirmandoReinicio] = useState(false);
  const [avisoAccion, setAvisoAccion] = useState<string | null>(null);

  useEffect(() => {
    if (inicioAdaptacionMs === null || typeof window === 'undefined') return;
    const intervalo = window.setInterval(() => {
      setAhoraMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(intervalo);
    };
  }, [inicioAdaptacionMs]);

  const transcurridoAdaptacionMs = useMemo(() => {
    const delta =
      inicioAdaptacionMs !== null ? Math.max(0, ahoraMs - inicioAdaptacionMs) : 0;
    return Math.min(DURACION_ADAPTACION_OCULAR_MS, acumuladoAdaptacionMs + delta);
  }, [inicioAdaptacionMs, acumuladoAdaptacionMs, ahoraMs]);

  const restanteAdaptacionMs = Math.max(
    0,
    DURACION_ADAPTACION_OCULAR_MS - transcurridoAdaptacionMs
  );
  const adaptacionEnMarcha = inicioAdaptacionMs !== null;
  const adaptacionCompletada =
    transcurridoAdaptacionMs >= DURACION_ADAPTACION_OCULAR_MS;
  const porcentajeAdaptacion = Math.round(
    (transcurridoAdaptacionMs / DURACION_ADAPTACION_OCULAR_MS) * 100
  );

  const equipoOpticoActual = useMemo(
    () => formatearResumenEquipoOptico(leerConfiguracionTelescopioGuardada()),
    []
  );

  const idsRegistradosHoyEnCuaderno = useMemo(() => {
    const conjunto = new Set<string>();
    for (const registro of registrosCuaderno) {
      if (registro.claveDiaCivil === claveDiaCivil) {
        conjunto.add(registro.astroId.trim().toLowerCase());
      }
    }
    return conjunto;
  }, [registrosCuaderno, claveDiaCivil]);

  const pasosPreparacion = useMemo(
    () => [
      {
        id: 'ubicacion_bortle',
        titulo: 'Ubicación y escala Bortle verificadas',
        detalle: `${ubicacion.nombre} · Bortle ${bortleActual} · ${ubicacion.timezone ?? 'UTC'}`,
        completado: Boolean(checklistPreparacion.ubicacion_bortle),
      },
      {
        id: 'filtro_rojo',
        titulo: 'Filtro Rojo de visión nocturna activado',
        detalle:
          tema === 'rojo'
            ? 'Filtro Rojo activo: espectro seguro para visión escotópica.'
            : 'Activa el Filtro Rojo antes de mirar al cielo para preservar la adaptación.',
        completado: tema === 'rojo' || Boolean(checklistPreparacion.filtro_rojo),
      },
      {
        id: 'pantalla_activa',
        titulo: 'Pantalla activa configurada para campo',
        detalle: pantallaActivaSoportada
          ? pantallaActiva
            ? 'Bloqueo de suspensión activo.'
            : 'Recomendado activar para evitar desbloqueos con luz brillante.'
          : 'Comprueba el tiempo de apagado automático en ajustes del dispositivo.',
        completado: pantallaActiva || Boolean(checklistPreparacion.pantalla_activa),
      },
      {
        id: 'equipo_optico',
        titulo: 'Equipo óptico preparado y colimado',
        detalle: equipoOpticoActual,
        completado: Boolean(checklistPreparacion.equipo_optico),
      },
    ],
    [
      ubicacion.nombre,
      ubicacion.timezone,
      bortleActual,
      checklistPreparacion,
      tema,
      pantallaActiva,
      pantallaActivaSoportada,
      equipoOpticoActual,
    ]
  );

  const totalPasosPreparacionCompletos = pasosPreparacion.filter((p) => p.completado).length;

  const manejarTeclaTabFase = useCallback(
    (evento: React.KeyboardEvent<HTMLButtonElement>, indiceActual: number) => {
      const siguienteIndice = calcularIndicePestanaDestino(
        evento.key,
        indiceActual,
        FASES_SESION.length
      );
      if (siguienteIndice === null) return;
      evento.preventDefault();
      const faseDestino = FASES_SESION[siguienteIndice];
      if (!faseDestino) return;
      setFaseActiva(faseDestino.id);
      refsPestanas.current[siguienteIndice]?.focus();
    },
    [setFaseActiva]
  );

  const manejarAbrirCuadernoObjetivo = useCallback(
    (objetivo: ObjetivoSesionGuiada) => {
      marcarObjetivoObservado(objetivo.id);
      abrirCuadernoConContexto({
        astroId: objetivo.id,
        nombreAstro: objetivo.nombre,
        equipoOptico: equipoOpticoActual,
        notasIniciales: `Sesión guiada (${claveDiaCivil}) · Alt ${objetivo.altitudActualDeg.toFixed(
          0
        )}°, Culm. ${objetivo.horaCulminacionTexto}.`,
      });
    },
    [marcarObjetivoObservado, abrirCuadernoConContexto, equipoOpticoActual, claveDiaCivil]
  );

  const manejarMarcarObservadoRapido = useCallback(
    (objetivo: ObjetivoSesionGuiada) => {
      if (objetivo.observado) {
        alternarObjetivoObservado(objetivo.id);
        setAvisoAccion(`${objetivo.nombre} desmarcado de la sesión actual.`);
        return;
      }

      marcarObjetivoObservado(objetivo.id);
      const yaEnCuadernoHoy = idsRegistradosHoyEnCuaderno.has(
        objetivo.id.trim().toLowerCase()
      );
      if (!yaEnCuadernoHoy) {
        registrarObservacion({
          astroId: objetivo.id,
          nombreAstro: objetivo.nombre,
          categoriaAstro: mapearCategoriaARegistroCuaderno(objetivo.categoria),
          seeing: 3,
          equipoUsado: equipoOpticoActual,
          notas: `Observado en sesión nocturna guiada (Alt ${objetivo.altitudActualDeg.toFixed(
            0
          )}°, Az ${objetivo.azimutActualDeg.toFixed(0)}°, Culm. ${objetivo.horaCulminacionTexto}).`,
        });
        setAvisoAccion(`${objetivo.nombre} marcado como observado y guardado en el cuaderno.`);
      } else {
        setAvisoAccion(`${objetivo.nombre} marcado como observado (ya constaba hoy en el cuaderno).`);
      }
    },
    [
      alternarObjetivoObservado,
      marcarObjetivoObservado,
      idsRegistradosHoyEnCuaderno,
      registrarObservacion,
      equipoOpticoActual,
    ]
  );

  const manejarConfirmarReinicio = useCallback(() => {
    reiniciarSesionGuiada();
    setConfirmandoReinicio(false);
    setAvisoAccion('Sesión nocturna guiada reiniciada para esta noche.');
  }, [reiniciarSesionGuiada]);

  const claseFoco = CLASE_FOCO[tema];
  const claseTextoSecundario = obtenerClaseTextoSecundario(tema);
  const indiceFaseActiva = Math.max(
    0,
    FASES_SESION.findIndex((fase) => fase.id === faseActiva)
  );
  const numeroFaseActiva = indiceFaseActiva + 1;
  const definicionFaseActiva = FASES_SESION[indiceFaseActiva] ?? FASES_SESION[0];
  const paletaAnilloFases = obtenerPaletaAnilloFases(tema);

  return (
    <section
      ref={seccionRef}
      aria-labelledby={idTitulo}
      className={`rounded-2xl border p-4 sm:p-5 flex-1 min-h-0 flex flex-col gap-4 overflow-y-auto transition-colors motion-reduce:transition-none ${obtenerClaseContenedorPrincipal(
        tema
      )}`}
    >
      {/* Cabecera de la Sesión Nocturna Guiada */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-current/15 pb-3.5 shrink-0">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] opacity-80">
            Protocolo de observación · {claveDiaCivil}
          </p>
          <h2
            id={idTitulo}
            className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 mt-0.5"
          >
            <MoonStar className="w-5 h-5 shrink-0" aria-hidden="true" />
            Sesión Nocturna Guiada
          </h2>
          <p className={`text-xs mt-0.5 ${claseTextoSecundario}`}>
            Ruta paso a paso adaptada a {ubicacion.nombre} (Bortle {bortleActual}) con horas en{' '}
            {ubicacion.timezone ?? 'UTC'}.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Anillo SVG segmentado de progreso de las 4 fases */}
          <div
            role="img"
            aria-label={`Progreso de fases: fase ${numeroFaseActiva} de ${FASES_SESION.length}, ${definicionFaseActiva.titulo}`}
            data-indicador-fases-sesion={numeroFaseActiva}
            className="relative w-11 h-11 shrink-0 flex items-center justify-center"
          >
            <svg
              width="44"
              height="44"
              viewBox="0 0 44 44"
              aria-hidden="true"
              focusable="false"
              data-anillo-fases-sesion="svg"
              className="w-11 h-11"
            >
              <circle cx="22" cy="22" r="14" fill={paletaAnilloFases.fondoInterior} />
              {ARCOS_FASES_SESION.map((rutaArco, indiceSegmento) => (
                <g key={FASES_SESION[indiceSegmento].id}>
                  <path
                    d={rutaArco}
                    fill="none"
                    stroke={paletaAnilloFases.pista}
                    strokeWidth={3.2}
                    strokeLinecap="round"
                  />
                  {indiceSegmento <= indiceFaseActiva && (
                    <TrazadoSvgAnimado
                      forma="path"
                      d={rutaArco}
                      stroke={paletaAnilloFases.activo}
                      strokeWidth={3.2}
                      strokeLinecap="round"
                      retrasoMs={indiceSegmento * 65}
                      duracionMs={420}
                      activo={secuenciaActiva}
                      movimientoReducido={movimientoReducido}
                      dataTrazo={`fase-sesion-${indiceSegmento + 1}`}
                    />
                  )}
                </g>
              ))}
            </svg>
            <span className="dato-tabular absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold">
              <NumeroAnimado valor={numeroFaseActiva} />
              <span className="opacity-70">/{FASES_SESION.length}</span>
            </span>
          </div>

          <span
            className={`dato-tabular font-mono text-xs px-2.5 py-1 rounded-full border ${obtenerClaseInsignia(
              tema,
              totalObservados > 0
            )}`}
          >
            <NumeroAnimado valor={totalObservados} />/{objetivos.length} observados (
            <NumeroAnimado valor={progresoPorcentaje} sufijo="%" />)
          </span>
        </div>
      </header>

      {/* Navegación por las 4 fases (tablist accesible) */}
      <div
        role="tablist"
        aria-label="Fases de la sesión nocturna guiada"
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0"
      >
        {FASES_SESION.map((fase, indice) => {
          const activa = faseActiva === fase.id;
          return (
            <button
              key={fase.id}
              ref={(el) => {
                refsPestanas.current[indice] = el;
              }}
              type="button"
              role="tab"
              aria-selected={activa}
              aria-controls={idPanelFase}
              tabIndex={activa ? 0 : -1}
              onClick={() => setFaseActiva(fase.id)}
              onKeyDown={(e) => manejarTeclaTabFase(e, indice)}
              className={`min-h-11 px-3 py-2 rounded-xl border text-left text-xs cursor-pointer transition-colors motion-reduce:transition-none flex items-center gap-2 ${obtenerClasePasoTab(
                tema,
                activa
              )} ${claseFoco}`}
            >
              <span className="dato-tabular font-mono text-[11px] opacity-80 shrink-0">
                0{fase.numero}
              </span>
              <span className="truncate">{fase.etiquetaCorta}</span>
            </button>
          );
        })}
      </div>

      {avisoAccion && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 shrink-0 ${obtenerClaseInsignia(
            tema,
            true
          )}`}
        >
          <span>{avisoAccion}</span>
          <button
            type="button"
            onClick={() => setAvisoAccion(null)}
            className={`min-h-11 sm:min-h-7 px-2 font-mono text-[11px] underline cursor-pointer ${claseFoco}`}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Contenido de la fase activa con transición cinética al cambiar de fase */}
      <div
        id={idPanelFase}
        role="tabpanel"
        aria-label={definicionFaseActiva.titulo}
        className="flex-1 min-h-0"
      >
        <div
          key={faseActiva}
          data-fase-sesion-activa={faseActiva}
          data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
          className="entrada-cinetica entrada-cinetica-activa space-y-4"
        >
        {/* FASE 1: Preparación de campo */}
        {faseActiva === 'preparacion' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">1. Preparación de campo</h3>
                <p className={`text-xs ${claseTextoSecundario}`}>
                  Verifica el entorno antes de comenzar la adaptación a la oscuridad (
                  {totalPasosPreparacionCompletos}/{pasosPreparacion.length} listos).
                </p>
              </div>
              {tema !== 'rojo' && (
                <button
                  type="button"
                  onClick={() => {
                    cambiarTema('rojo');
                    alternarPasoPreparacion('filtro_rojo', true);
                  }}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${
                    tema === 'claro'
                      ? 'border-red-700/50 bg-red-50 text-red-900 hover:bg-red-100'
                      : 'border-red-500/60 bg-red-950/60 text-red-300 hover:bg-red-950/90'
                  } ${claseFoco}`}
                >
                  <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Activar Filtro Rojo</span>
                </button>
              )}
            </div>

            <ul className="space-y-2.5">
              {pasosPreparacion.map((paso) => (
                <li
                  key={paso.id}
                  className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 ${obtenerClaseTarjetaInterna(
                    tema,
                    paso.completado
                  )}`}
                >
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={paso.completado}
                    onClick={() => alternarPasoPreparacion(paso.id)}
                    className={`min-h-11 flex-1 min-w-[220px] flex items-start gap-3 text-left cursor-pointer ${claseFoco}`}
                  >
                    {paso.completado ? (
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                    ) : (
                      <Circle className="w-5 h-5 shrink-0 mt-0.5 opacity-60" aria-hidden="true" />
                    )}
                    <span className="min-w-0">
                      <span className="block text-xs sm:text-sm font-semibold">{paso.titulo}</span>
                      <span className={`block text-[11px] mt-0.5 ${claseTextoSecundario}`}>
                        {paso.detalle}
                      </span>
                    </span>
                  </button>

                  {paso.id === 'pantalla_activa' && pantallaActivaSoportada && !pantallaActiva && (
                    <button
                      type="button"
                      onClick={() => {
                        void alternarPantallaActiva();
                        alternarPasoPreparacion('pantalla_activa', true);
                      }}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                        tema
                      )} ${claseFoco}`}
                    >
                      <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Activar pantalla</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setFaseActiva('adaptacion_ocular')}
                className={`min-h-11 inline-flex items-center gap-2 px-4 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                  tema
                )} ${claseFoco}`}
              >
                <span>Continuar a Adaptación ocular</span>
              </button>
            </div>
          </div>
        )}

        {/* FASE 2: Adaptación ocular (20 min) */}
        {faseActiva === 'adaptacion_ocular' && (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-4 space-y-4 ${obtenerClaseTarjetaInterna(tema)}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">2. Adaptación ocular a la oscuridad</h3>
                  <p className={`text-xs mt-0.5 ${claseTextoSecundario}`}>
                    Sincronizado con el temporizador de 20 minutos del Contador de Meteoros.
                  </p>
                </div>
                <span
                  className={`dato-tabular font-mono text-xs px-2.5 py-1 rounded-full border ${obtenerClaseInsignia(
                    tema,
                    adaptacionCompletada
                  )}`}
                >
                  {adaptacionCompletada
                    ? 'Adaptación completada'
                    : adaptacionEnMarcha
                      ? 'En curso'
                      : transcurridoAdaptacionMs > 0
                        ? 'En pausa'
                        : 'Sin iniciar'}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className={`block text-[11px] uppercase tracking-wider ${claseTextoSecundario}`}>
                    Transcurrido
                  </span>
                  <span className="dato-tabular font-mono text-3xl sm:text-4xl font-bold">
                    {formatearMinutosSegundos(transcurridoAdaptacionMs)}
                  </span>
                  <span className={`dato-tabular font-mono text-xs ml-2 ${claseTextoSecundario}`}>
                    / 20:00
                  </span>
                </div>

                <div className="text-right">
                  <span className={`block text-[11px] uppercase tracking-wider ${claseTextoSecundario}`}>
                    Restante
                  </span>
                  <span className="dato-tabular font-mono text-lg font-semibold">
                    {formatearMinutosSegundos(restanteAdaptacionMs)}
                  </span>
                </div>
              </div>

              <div
                role="progressbar"
                aria-label="Progreso de adaptación ocular"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={porcentajeAdaptacion}
                className={`h-2.5 w-full rounded-full overflow-hidden ${obtenerClasePistaProgreso(
                  tema
                )}`}
              >
                <div
                  className={`h-full transition-[width] duration-300 motion-reduce:transition-none ${obtenerClaseRellenoProgreso(
                    tema
                  )}`}
                  style={{ width: `${porcentajeAdaptacion}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={alternarAdaptacionOcular}
                  className={`min-h-11 inline-flex items-center gap-2 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                    tema
                  )} ${claseFoco}`}
                >
                  {adaptacionEnMarcha ? (
                    <>
                      <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Pausar temporizador</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {adaptacionCompletada
                          ? 'Iniciar nuevo ciclo (20 min)'
                          : transcurridoAdaptacionMs > 0
                            ? 'Continuar adaptación'
                            : 'Iniciar adaptación (20 min)'}
                      </span>
                    </>
                  )}
                </button>

                {transcurridoAdaptacionMs > 0 && (
                  <button
                    type="button"
                    onClick={reiniciarAdaptacionOcular}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Reiniciar</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setFaseActiva('observacion_objetivos')}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ml-auto ${obtenerClaseBotonSecundario(
                    tema
                  )} ${claseFoco}`}
                >
                  <SkipForward className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Ya estoy adaptado · Ir a objetivos</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FASE 3: Ruta de observación */}
        {faseActiva === 'observacion_objetivos' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">
                  3. Ruta de observación ({objetivos.length} objetivos)
                </h3>
                <p className={`text-xs ${claseTextoSecundario}`}>
                  Ordenados cronológicamente por culminación meridiana en{' '}
                  {ubicacion.timezone ?? 'UTC'} (altitud nocturna ≥ 15°).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFaseActiva('cierre_cuaderno')}
                className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <span>Ir al cierre</span>
              </button>
            </div>

            {objetivos.length === 0 ? (
              <div
                className={`rounded-2xl border p-5 text-center text-xs ${obtenerClaseTarjetaInterna(
                  tema
                )}`}
              >
                No se encontraron objetivos sobre 15° para las condiciones actuales. Revisa la
                ubicación o fecha del observatorio.
              </div>
            ) : (
              <RejillaEscalonada
                como="ul"
                pasoMs={35}
                maximoMs={210}
                inmediata
                className="space-y-2.5"
              >
                {objetivos.map((objetivo, indice) => (
                  <li
                    key={objetivo.id}
                    className={`rounded-2xl border p-3.5 space-y-3 tarjeta-interactiva-escritorio ${obtenerClaseTarjetaInterna(
                      tema,
                      objetivo.observado
                    )}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="dato-tabular font-mono text-[11px] opacity-75">
                            #{indice + 1}
                          </span>
                          <span className="text-sm font-bold">{objetivo.nombre}</span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseInsignia(
                              tema,
                              false
                            )}`}
                          >
                            {ETIQUETA_CATEGORIA_OBJETIVO[objetivo.categoria]}
                          </span>
                          {objetivo.observado && (
                            <span
                              className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseInsignia(
                                tema,
                                true
                              )}`}
                            >
                              <Check className="w-3 h-3" aria-hidden="true" />
                              Observado
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] dato-tabular opacity-85">
                          <span>Alt {objetivo.altitudActualDeg.toFixed(1)}°</span>
                          <span>Az {objetivo.azimutActualDeg.toFixed(1)}°</span>
                          <span>Mag {objetivo.magnitud.toFixed(1)}</span>
                          <span>Culm. {objetivo.horaCulminacionTexto}</span>
                        </div>
                      </div>
                    </div>

                    <p className={`text-xs flex items-start gap-1.5 ${claseTextoSecundario}`}>
                      <Telescope className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{objetivo.consejoOptico}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => irACieloConAstro(objetivo.id)}
                        className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                          tema
                        )} ${claseFoco}`}
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Localizar en Bóveda</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          apuntarObjetivoEnBrujula({
                            id: objetivo.id,
                            nombre: objetivo.nombre,
                            acimut: objetivo.azimutActualDeg,
                            altitud: objetivo.altitudActualDeg,
                            color: obtenerColorBrujulaObjetivo(objetivo.categoria, tema),
                          })
                        }
                        className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                          tema
                        )} ${claseFoco}`}
                      >
                        <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Apuntar Brújula 3D</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => manejarAbrirCuadernoObjetivo(objetivo)}
                        className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                          tema
                        )} ${claseFoco}`}
                      >
                        <BookText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Registrar en Cuaderno</span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={objetivo.observado}
                        onClick={() => manejarMarcarObservadoRapido(objetivo)}
                        className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonExito(
                          tema,
                          objetivo.observado
                        )} ${claseFoco}`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{objetivo.observado ? 'Observado' : 'Marcar observado'}</span>
                      </button>
                    </div>
                  </li>
                ))}
              </RejillaEscalonada>
            )}
          </div>
        )}

        {/* FASE 4: Cierre y resumen */}
        {faseActiva === 'cierre_cuaderno' && (
          <div className="space-y-4">
            <div className={`rounded-2xl border p-4 space-y-4 ${obtenerClaseTarjetaInterna(tema)}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">4. Cierre y resumen de la noche</h3>
                  <p className={`text-xs mt-0.5 ${claseTextoSecundario}`}>
                    Sesión del {claveDiaCivil} en {ubicacion.nombre} (Bortle {bortleActual}).
                  </p>
                </div>
                <span
                  className={`dato-tabular font-mono text-sm font-bold px-3 py-1 rounded-full border ${obtenerClaseInsignia(
                    tema,
                    totalObservados > 0
                  )}`}
                >
                  {totalObservados} / {objetivos.length} completados
                </span>
              </div>

              <div
                role="progressbar"
                aria-label="Progreso de objetivos observados en la sesión"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progresoPorcentaje}
                className={`h-2.5 w-full rounded-full overflow-hidden ${obtenerClasePistaProgreso(
                  tema
                )}`}
              >
                <div
                  className={`h-full transition-[width] duration-300 motion-reduce:transition-none ${obtenerClaseRellenoProgreso(
                    tema
                  )}`}
                  style={{ width: `${progresoPorcentaje}%` }}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={idNotasCierre}
                  className="flex items-center justify-between text-xs font-medium"
                >
                  <span>Notas rápidas de la sesión</span>
                  <span className={`dato-tabular font-mono text-[10px] ${claseTextoSecundario}`}>
                    {notasRapidasSesion.length}/{MAX_LONGITUD_NOTAS_SESION}
                  </span>
                </label>
                <textarea
                  id={idNotasCierre}
                  rows={3}
                  maxLength={MAX_LONGITUD_NOTAS_SESION}
                  value={notasRapidasSesion}
                  onChange={(e) => setNotasRapidasSesion(e.target.value)}
                  placeholder="Transparencia del cielo, humedad, rocío, impresiones generales de la noche..."
                  className={`w-full min-h-11 px-3 py-2 rounded-xl border text-xs sm:text-sm resize-y transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                    tema
                  )} ${claseFoco}`}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    abrirCuadernoConContexto({
                      equipoOptico: equipoOpticoActual,
                      notasIniciales: notasRapidasSesion.trim() || undefined,
                    })
                  }
                  className={`min-h-11 inline-flex items-center gap-2 px-4 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                    tema
                  )} ${claseFoco}`}
                >
                  <BookText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Abrir Cuaderno de Campo</span>
                </button>

                {!confirmandoReinicio ? (
                  <button
                    type="button"
                    onClick={() => setConfirmandoReinicio(true)}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPeligro(
                      tema,
                      false
                    )} ${claseFoco}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Reiniciar sesión</span>
                  </button>
                ) : (
                  <div
                    role="group"
                    aria-label="Confirmar reinicio de la sesión guiada"
                    className="flex flex-wrap items-center gap-2"
                  >
                    <span className="text-xs font-medium">¿Reiniciar checklist y progreso?</span>
                    <button
                      type="button"
                      onClick={manejarConfirmarReinicio}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPeligro(
                        tema,
                        true
                      )} ${claseFoco}`}
                    >
                      Confirmar reinicio
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmandoReinicio(false)}
                      className={`min-h-11 inline-flex items-center px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                        tema
                      )} ${claseFoco}`}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}

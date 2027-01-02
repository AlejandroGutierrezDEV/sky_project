import { Suspense, lazy, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  CalendarDays,
  CalendarPlus,
  Check,
  ClipboardList,
  Clock,
  Download,
  FileText,
  LocateFixed,
  Moon,
  Mountain,
  Printer,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { IDENTIDAD_MARCA } from '../data/marca';
import type {
  BloqueHorarioIcsSesion,
  ClaveDiaCivil,
  EstadoVisibilidadObjetivo,
  MetadatosExportacionSesion,
  NivelRiesgoLunarPlan,
  ObjetivoPlanificado,
  PerfilHorizonteLocal,
  ResumenVentanaPlanObjetivo,
  TemaVisual,
  Ubicacion,
} from '../types/astronomy';
import { exportarSecuenciaNocturnaIcs } from '../utils/exportarCalendarioIcs';
import {
  ETIQUETA_CATEGORIA_OBJETIVO,
  descargarSesionMarkdown,
  formatearDec,
  formatearEtiquetaRiesgoLunar,
  formatearRA,
  formatearVentanaOptimaPlan,
  imprimirHojaObservacionPDF,
  ordenarObjetivosPorVentanaOptima,
} from '../utils/exportarSesion';
import {
  formatearHoraEnZona,
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
  obtenerFechaReferenciaDiaCivil,
} from '../utils/lunarCalculations';
import { useObservatorio } from '../context/ObservatoryContext';
import { useViewportMovil } from '../hooks/useViewportMovil';
import {
  MAX_LONGITUD_NOTA,
  type EntradaObjetivoSesion,
} from '../hooks/usePlanificadorSesion';
import {
  calcularCurvaAltitudNocturna,
  construirResumenVentanaPlan,
} from '../utils/astronomia/curvaAltitud';
import {
  analizarVentanasOptimasOffline,
  extraerMuestrasNubosidadDesdeMeteo,
} from '../utils/astronomia/ventanaOptimaOffline';
import { AlertaVentanaOptima } from './cielo/AlertaVentanaOptima';
import { GraficaCurvaAltitud } from './GraficaCurvaAltitud';
import {
  ComparadorNochesPanel,
  type EscenarioAplicadoPlan,
} from './planificador/ComparadorNochesPanel';
import { OptimizadorSesionPanel } from './planificador/OptimizadorSesionPanel';
import { PerfilHorizontePanel } from './planificador/PerfilHorizontePanel';
import { AyudaGlosario } from './ui/AyudaGlosario';
import { CargadorDiferido } from './ui/CargadorDiferido';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from './ui/PestanaDeslizante';

const HojaCampoModal = lazy(() => import('./planificador/HojaCampoModal'));

interface PlanificadorSesionModalProps {
  tema?: TemaVisual;
  objetivos?: ObjetivoPlanificado[];
  metadatos?: MetadatosExportacionSesion;
  onMarcarObservado?: (id: string) => void;
  onActualizarNota?: (id: string, texto: string) => void;
  onEliminarObjetivo?: (objetivo: ObjetivoPlanificado) => void;
  onLimpiarSesion?: () => void;
  onLocalizarEnMapa?: (objetivo: ObjetivoPlanificado) => void;
  onCerrar?: () => void;
  /** Cuando es `true`, se renderiza integrado dentro de una sección sin backdrop modal. */
  embebido?: boolean;
}

interface HojaImpresionSesionProps {
  objetivos?: ObjetivoPlanificado[];
  metadatos?: MetadatosExportacionSesion;
}

const CLASE_PANEL_MODAL: Record<TemaVisual, string> = {
  oscuro: 'bg-slate-950/95 border-cyan-400/25 text-slate-100 shadow-2xl shadow-black/80',
  claro: 'bg-slate-50 border-slate-300 text-slate-900 shadow-2xl shadow-slate-900/20',
  rojo: 'bg-black border-red-800 text-red-500 shadow-2xl shadow-black',
};

const CLASE_ACENTO: Record<TemaVisual, string> = {
  oscuro: 'text-cyan-300',
  claro: 'text-sky-700',
  rojo: 'text-red-500',
};

const CLASE_BARRA_PROGRESO: Record<TemaVisual, string> = {
  oscuro: 'bg-cyan-400',
  claro: 'bg-sky-600',
  rojo: 'bg-red-600',
};

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-600 bg-red-950/80 text-[#ef4444] hover:bg-red-950';
  }
  if (tema === 'claro') {
    return 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700';
  }
  return 'border-cyan-400/50 bg-cyan-600/90 text-white hover:bg-cyan-500';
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

function obtenerClaseBotonPeligro(tema: TemaVisual, confirmando: boolean): string {
  if (confirmando) {
    if (tema === 'rojo') return 'border-red-500 bg-red-950 text-[#ef4444] hover:bg-red-900/80';
    if (tema === 'claro') return 'border-rose-600 bg-rose-600 text-white hover:bg-rose-700';
    return 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500';
  }
  if (tema === 'rojo') return 'border-red-800/80 text-red-400 hover:bg-red-950/60';
  if (tema === 'claro') return 'border-rose-300 text-rose-700 hover:bg-rose-50';
  return 'border-rose-500/40 text-rose-300 hover:bg-rose-500/15';
}

function obtenerClaseInsigniaVisibilidad(
  tema: TemaVisual,
  estado: EstadoVisibilidadObjetivo
): string {
  if (tema === 'rojo') {
    if (estado === 'optimo_noche') return 'border-[#dc2626] bg-[#450a0a]/70 text-[#ef4444]';
    if (estado === 'visible_parcial') return 'border-[#991b1b] bg-[#450a0a]/35 text-[#dc2626]';
    return 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }

  if (tema === 'claro') {
    if (estado === 'optimo_noche') return 'border-emerald-300 bg-emerald-50 text-emerald-800';
    if (estado === 'visible_parcial') return 'border-amber-300 bg-amber-50 text-amber-800';
    return 'border-rose-300 bg-rose-50 text-rose-800';
  }

  if (estado === 'optimo_noche') return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
  if (estado === 'visible_parcial') return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
  return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
}

function obtenerClaseInsigniaRiesgoLunar(
  tema: TemaVisual,
  riesgo: NivelRiesgoLunarPlan
): string {
  if (tema === 'rojo') {
    if (riesgo === 'alto') return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    if (riesgo === 'moderado') return 'border-[#dc2626] bg-[#450a0a]/60 text-[#ef4444]';
    return 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    if (riesgo === 'alto') return 'border-rose-300 bg-rose-50 text-rose-900';
    if (riesgo === 'moderado') return 'border-amber-300 bg-amber-50 text-amber-900';
    return 'border-emerald-300 bg-emerald-50 text-emerald-900';
  }
  if (riesgo === 'alto') return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  if (riesgo === 'moderado') return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
}

function obtenerClasePistaTimeline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] border-[#991b1b]';
  if (tema === 'claro') return 'bg-slate-200 border-slate-300';
  return 'bg-slate-900/90 border-slate-700/80';
}

function obtenerClaseBarraTimeline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#dc2626] border border-[#ef4444]';
  if (tema === 'claro') return 'bg-sky-600';
  return 'bg-cyan-400';
}

function obtenerClaseFoco(tema: TemaVisual): string {
  if (tema === 'rojo') return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]';
  if (tema === 'claro') return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600';
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';
}

function obtenerClaseAvisoIcs(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-950';
  }
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
}

function calcularResumenesVentanasObjetivos(
  objetivos: readonly ObjetivoPlanificado[],
  ubicacion: Ubicacion,
  claveDiaCivil: ClaveDiaCivil,
  timezone: string,
  perfilHorizonte?: PerfilHorizonteLocal
): Map<string, ResumenVentanaPlanObjetivo> {
  const tzSegura = normalizarZonaHoraria(timezone, ubicacion.latitud, ubicacion.longitud);
  const mapa = new Map<string, ResumenVentanaPlanObjetivo>();

  for (const obj of objetivos) {
    const tituloPrincipal =
      obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
        ? obj.nombre
        : `${obj.codigo} · ${obj.nombre}`;
    const curva = calcularCurvaAltitudNocturna({
      astroId: obj.id,
      nombreAstro: tituloPrincipal,
      categoria: obj.categoria,
      raHoras: obj.raHoras,
      decGrados: obj.decGrados,
      ubicacion,
      claveDiaCivil,
      perfilHorizonte,
    });
    const horaCulmRespaldo = obj.horaCulminacion
      ? formatearHoraEnZona(obj.horaCulminacion, tzSegura)
      : '—';

    mapa.set(
      obj.id,
      construirResumenVentanaPlan({
        id: obj.id,
        nombre: tituloPrincipal,
        tipoEtiqueta: ETIQUETA_CATEGORIA_OBJETIVO[obj.categoria],
        curva,
        timezone: tzSegura,
        horaCulminacionRespaldo: horaCulmRespaldo,
        altitudMaximaRespaldoDeg: obj.altitudMaximaGrados,
      })
    );
  }

  return mapa;
}

function formatearFechaEncabezado(fecha: Date, timezone: string): string {
  const valida = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  const tzSegura = normalizarZonaHoraria(timezone);
  try {
    return new Intl.DateTimeFormat('es-ES', {
      dateStyle: 'long',
      timeZone: tzSegura,
    }).format(valida);
  } catch {
    return obtenerClaveDiaCivil(valida, tzSegura);
  }
}

export function PlanificadorSesionModal({
  tema: temaProp,
  objetivos: objetivosProp,
  metadatos: metadatosProp,
  onMarcarObservado: onMarcarProp,
  onActualizarNota: onActualizarProp,
  onEliminarObjetivo: onEliminarProp,
  onLimpiarSesion: onLimpiarProp,
  onLocalizarEnMapa: onLocalizarProp,
  onCerrar: onCerrarProp,
  embebido = false,
}: PlanificadorSesionModalProps = {}) {
  const obs = useObservatorio();
  const tema = temaProp ?? obs.tema;
  const objetivos = objetivosProp ?? obs.objetivosPlanificados;
  const metadatos = metadatosProp ?? obs.metadatosSesion;
  const onMarcarObservado = onMarcarProp ?? obs.marcarObservado;
  const onActualizarNota = onActualizarProp ?? obs.actualizarNota;
  const onEliminarObjetivo = onEliminarProp ?? obs.toggleObjetivo;
  const onLimpiarSesion = onLimpiarProp ?? obs.limpiarSesion;
  const onLocalizarEnMapa = onLocalizarProp ?? obs.localizarObjetivoEnMapa;
  const onCerrar = onCerrarProp ?? obs.cerrarPlanificador;
  const idTitulo = useId();
  const idDescripcion = useId();
  const botonCerrarRef = useRef<HTMLButtonElement | null>(null);
  const [confirmandoLimpiar, setConfirmandoLimpiar] = useState(false);
  const [hojaCampoAbierta, setHojaCampoAbierta] = useState(false);
  const [objetivoCurvaId, setObjetivoCurvaId] = useState<string | null>(null);
  const [avisoExportacionIcs, setAvisoExportacionIcs] = useState<string | null>(null);
  const [vistaActiva, setVistaActiva] = useState<
    'hoja' | 'ventanas' | 'optimizador' | 'comparador' | 'horizonte'
  >('hoja');
  const { tecladoVirtualAbierto } = useViewportMovil();
  const idContenidoPlanificador = useId();
  const timeoutConfirmarRef = useRef<number | null>(null);
  const timeoutAvisoIcsRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const total = objetivos.length;
  const observados = objetivos.filter((o) => o.observado).length;
  const porcentaje = total > 0 ? Math.round((observados / total) * 100) : 0;

  const opcionesVistaPlanificador = useMemo<
    ReadonlyArray<
      OpcionPestanaDeslizante<
        'hoja' | 'ventanas' | 'optimizador' | 'comparador' | 'horizonte'
      >
    >
  >(
    () => [
      {
        id: 'hoja',
        etiqueta: 'Hoja de observación',
        icono: <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />,
        insignia: total > 0 ? total : undefined,
      },
      {
        id: 'ventanas',
        etiqueta: '7 noches',
        icono: <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />,
      },
      {
        id: 'optimizador',
        etiqueta: 'Optimizador auto',
        icono: <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />,
      },
      {
        id: 'comparador',
        etiqueta: 'Comparar noches / lugares',
        icono: <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />,
      },
      {
        id: 'horizonte',
        etiqueta: 'Horizonte local',
        icono: <Mountain className="w-3.5 h-3.5" aria-hidden="true" />,
        insignia: !obs.resumenPerfilHorizonte.esDespejado
          ? `${Math.round(obs.resumenPerfilHorizonte.altitudMaximaGrados)}°`
          : undefined,
      },
    ],
    [total, obs.resumenPerfilHorizonte.esDespejado, obs.resumenPerfilHorizonte.altitudMaximaGrados]
  );

  const manejarCargarSecuenciaOptimizada = (
    entradas: readonly EntradaObjetivoSesion[]
  ): number => {
    let agregados = 0;
    for (const entrada of entradas) {
      if (!obs.idsEnSesion.has(entrada.id)) {
        obs.toggleObjetivo(entrada);
        agregados += 1;
      }
    }
    return agregados;
  };

  const claveDiaPlanificador = obs.claveDiaCivil;
  const ubicacionPlanificador = obs.coordenadasEstables;

  const muestrasNubosidad48h = useMemo(
    () => extraerMuestrasNubosidadDesdeMeteo(obs.meteo),
    [obs.meteo]
  );
  const objetivosIdsPlan = useMemo(() => objetivos.map((obj) => obj.id), [objetivos]);
  const resumenVentanasOptimas = useMemo(
    () =>
      analizarVentanasOptimasOffline({
        claveDiaCivilInicio: claveDiaPlanificador,
        diasHorizonte: 7,
        latitud: ubicacionPlanificador.latitud,
        longitud: ubicacionPlanificador.longitud,
        zonaHorariaIANA: metadatos.timezone,
        escalaBortle: obs.bortleActual,
        horariosNubosidad48h: muestrasNubosidad48h,
        objetivosIds: objetivosIdsPlan,
        perfilHorizonte: obs.perfilHorizonte,
      }),
    [
      claveDiaPlanificador,
      ubicacionPlanificador.latitud,
      ubicacionPlanificador.longitud,
      metadatos.timezone,
      obs.bortleActual,
      muestrasNubosidad48h,
      objetivosIdsPlan,
      obs.perfilHorizonte,
    ]
  );

  const manejarAplicarEscenarioComparado = (escenario: EscenarioAplicadoPlan) => {
    if (escenario.ubicacion) {
      obs.actualizarUbicacion(escenario.ubicacion);
    }
    const nuevaFecha = obtenerFechaReferenciaDiaCivil(
      escenario.claveDiaCivil,
      escenario.zonaHorariaIana,
      22
    );
    obs.establecerFecha(nuevaFecha);
  };

  // Resúmenes de ventanas óptimas memoizados estrictamente por claveDiaCivil + ubicación + objetivos + horizonte
  const resumenesPorId = useMemo(
    () =>
      calcularResumenesVentanasObjetivos(
        objetivos,
        ubicacionPlanificador,
        claveDiaPlanificador,
        metadatos.timezone,
        obs.perfilHorizonte
      ),
    [objetivos, ubicacionPlanificador, claveDiaPlanificador, metadatos.timezone, obs.perfilHorizonte]
  );

  // Orden cronológico de ataque nocturno (horaInicioOptima asc → horaCulminacion → sin ventana al final)
  const objetivosOrdenados = useMemo(
    () => ordenarObjetivosPorVentanaOptima(objetivos, resumenesPorId),
    [objetivos, resumenesPorId]
  );

  // Bloques horarios UTC derivados de curvaAltitud.ts para exportación .ics (aislado de ticks por segundo)
  const bloquesIcsSesion = useMemo<BloqueHorarioIcsSesion[]>(() => {
    const lista: BloqueHorarioIcsSesion[] = [];
    for (const obj of objetivosOrdenados) {
      const resumen = resumenesPorId.get(obj.id);
      const inicioMs = resumen?.ventanaInicioMs ?? Number.NaN;
      const finMs = resumen?.ventanaFinMs ?? Number.NaN;
      const tituloPrincipal =
        obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
          ? obj.nombre
          : `${obj.codigo} · ${obj.nombre}`;
      lista.push({
        idObjetivo: obj.id,
        nombreObjetivo: tituloPrincipal,
        inicioMs,
        finMs,
        constelacion: obj.constelacion || undefined,
        altitudMaximaGrados: resumen ? resumen.altitudMaximaGrados : obj.altitudMaximaGrados,
        magnitud: Number.isFinite(obj.magnitud) ? obj.magnitud : null,
        riesgoLunarEtiqueta: resumen ? formatearEtiquetaRiesgoLunar(resumen.riesgoLunar) : null,
        notas: obj.notas ?? null,
      });
    }
    return lista;
  }, [objetivosOrdenados, resumenesPorId]);

  const bloquesIcsValidosCount = useMemo(
    () =>
      bloquesIcsSesion.filter(
        (b) =>
          Number.isFinite(b.inicioMs) &&
          Number.isFinite(b.finMs) &&
          b.finMs - b.inicioMs >= 10 * 60_000
      ).length,
    [bloquesIcsSesion]
  );

  const manejarExportarIcs = () => {
    const resultado = exportarSecuenciaNocturnaIcs({
      origen: 'hoja_observacion',
      claveDiaCivil: claveDiaPlanificador,
      zonaHorariaIana: metadatos.timezone,
      nombreObservatorio: metadatos.ubicacionNombre,
      latitud: ubicacionPlanificador.latitud,
      longitud: ubicacionPlanificador.longitud,
      bloques: bloquesIcsSesion,
      incluirAlarmaInicio: true,
    });
    setAvisoExportacionIcs(resultado.mensajeEstado);
    if (timeoutAvisoIcsRef.current !== null) {
      globalThis.clearTimeout(timeoutAvisoIcsRef.current);
    }
    timeoutAvisoIcsRef.current = globalThis.setTimeout(() => {
      setAvisoExportacionIcs(null);
      timeoutAvisoIcsRef.current = null;
    }, 4500);
  };

  // Selecciona el objetivo elegido o el primero de la sesión por defecto
  const objetivoCurvaActivo = useMemo(() => {
    if (objetivosOrdenados.length === 0) return null;
    if (objetivoCurvaId) {
      const encontrado = objetivosOrdenados.find((o) => o.id === objetivoCurvaId);
      if (encontrado) return encontrado;
    }
    return objetivosOrdenados[0];
  }, [objetivosOrdenados, objetivoCurvaId]);

  const objetivoCurvaActivoId = objetivoCurvaActivo?.id ?? null;
  const objetivoCurvaActivoNombre = objetivoCurvaActivo?.nombre ?? '';
  const objetivoCurvaActivoCodigo = objetivoCurvaActivo?.codigo ?? '';
  const objetivoCurvaActivoCategoria = objetivoCurvaActivo?.categoria;
  const objetivoCurvaActivoRa = objetivoCurvaActivo?.raHoras;
  const objetivoCurvaActivoDec = objetivoCurvaActivo?.decGrados;

  // Curva nocturna memoizada estrictamente por claveDiaCivil + ubicación + objetivo + perfil de horizonte
  const datosCurvaObjetivoActivo = useMemo(() => {
    if (!objetivoCurvaActivoId || !objetivoCurvaActivoCategoria) return null;
    return calcularCurvaAltitudNocturna({
      astroId: objetivoCurvaActivoId,
      nombreAstro:
        objetivoCurvaActivoNombre.toLowerCase() === objetivoCurvaActivoCodigo.toLowerCase()
          ? objetivoCurvaActivoNombre
          : `${objetivoCurvaActivoCodigo} · ${objetivoCurvaActivoNombre}`,
      categoria: objetivoCurvaActivoCategoria,
      raHoras: objetivoCurvaActivoRa,
      decGrados: objetivoCurvaActivoDec,
      ubicacion: ubicacionPlanificador,
      claveDiaCivil: claveDiaPlanificador,
      perfilHorizonte: obs.perfilHorizonte,
    });
  }, [
    objetivoCurvaActivoId,
    objetivoCurvaActivoNombre,
    objetivoCurvaActivoCodigo,
    objetivoCurvaActivoCategoria,
    objetivoCurvaActivoRa,
    objetivoCurvaActivoDec,
    ubicacionPlanificador,
    claveDiaPlanificador,
    obs.perfilHorizonte,
  ]);

  useEffect(() => {
    if (embebido) {
      return () => {
        if (timeoutConfirmarRef.current !== null) {
          window.clearTimeout(timeoutConfirmarRef.current);
        }
        if (timeoutAvisoIcsRef.current !== null) {
          globalThis.clearTimeout(timeoutAvisoIcsRef.current);
          timeoutAvisoIcsRef.current = null;
        }
      };
    }

    botonCerrarRef.current?.focus();
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape' && !hojaCampoAbierta) {
        onCerrar();
      }
    };

    document.addEventListener('keydown', manejarTecla);
    return () => {
      document.body.style.overflow = overflowPrevio;
      document.removeEventListener('keydown', manejarTecla);
      if (timeoutConfirmarRef.current !== null) {
        window.clearTimeout(timeoutConfirmarRef.current);
      }
      if (timeoutAvisoIcsRef.current !== null) {
        globalThis.clearTimeout(timeoutAvisoIcsRef.current);
        timeoutAvisoIcsRef.current = null;
      }
    };
  }, [embebido, onCerrar, hojaCampoAbierta]);

  const manejarClickLimpiar = () => {
    if (!confirmandoLimpiar) {
      setConfirmandoLimpiar(true);
      if (timeoutConfirmarRef.current !== null) {
        window.clearTimeout(timeoutConfirmarRef.current);
      }
      timeoutConfirmarRef.current = window.setTimeout(() => {
        setConfirmandoLimpiar(false);
        timeoutConfirmarRef.current = null;
      }, 3000);
      return;
    }

    if (timeoutConfirmarRef.current !== null) {
      window.clearTimeout(timeoutConfirmarRef.current);
      timeoutConfirmarRef.current = null;
    }
    setConfirmandoLimpiar(false);
    onLimpiarSesion();
  };

  const claseAcento = CLASE_ACENTO[tema];
  const claseFoco = obtenerClaseFoco(tema);
  const claseEsquemaInput = tema !== 'claro' ? '[color-scheme:dark]' : '';

  const contenidoPanel = (
    <div
      role={embebido ? undefined : 'dialog'}
      aria-modal={embebido ? undefined : 'true'}
      aria-labelledby={idTitulo}
      aria-describedby={idDescripcion}
      className={
        embebido
          ? 'panel-observatorio borde-fino relative w-full flex flex-col min-h-0 lg:h-full rounded-2xl overflow-hidden'
          : `hud-esquinas hud-${tema} relative w-full max-w-3xl ${
              tecladoVirtualAbierto
                ? 'max-h-[calc(var(--alto-viewport-visible,100dvh)-1rem)]'
                : 'max-h-[min(92dvh,calc(var(--alto-viewport-visible,100dvh)-1.5rem))]'
            } flex flex-col rounded-3xl border overflow-hidden ${CLASE_PANEL_MODAL[tema]}`
      }
    >
      {/* Cabecera */}
      <div className="p-4 sm:p-5 pb-4 border-b border-current/15 shrink-0 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[10px] uppercase tracking-[0.25em] font-mono ${claseAcento}`}>
              Hoja de campo offline
            </p>
            <h2
              id={idTitulo}
              className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2 mt-0.5"
            >
              <ClipboardList className={`w-5 h-5 shrink-0 ${claseAcento}`} aria-hidden="true" />
              Planificador de sesión nocturna
            </h2>
            <p id={idDescripcion} className="text-xs opacity-75 mt-1 flex flex-wrap items-center gap-1">
              <span>
                Objetivos ordenados automáticamente por su hora óptima de culminación meridiana.
              </span>
              <AyudaGlosario
                terminoId="culminacion"
                alineacion="inicio"
                onAbrirDiccionario={() => {
                  if (!embebido) onCerrar();
                  obs.setSeccionActiva('guia');
                }}
              />
            </p>
            <div className="dato-tabular flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] font-mono opacity-80">
              <span>{metadatos.ubicacionNombre}</span>
              <span aria-hidden="true">·</span>
              <span>{formatearFechaEncabezado(metadatos.fecha, metadatos.timezone)}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <span>Bortle {metadatos.bortle}</span>
                <AyudaGlosario
                  terminoId="escala-bortle"
                  alineacion="centro"
                  onAbrirDiccionario={() => {
                    if (!embebido) onCerrar();
                    obs.setSeccionActiva('guia');
                  }}
                />
              </span>
              <span aria-hidden="true">·</span>
              <span>{metadatos.faseLunar}</span>
            </div>
            {obs.resumenTrenOpticoActivo.telescopio && (
              <p className="dato-tabular mt-1 text-[11px] font-mono opacity-80 truncate">
                Equipo activo:{' '}
                <strong>
                  {obs.resumenTrenOpticoActivo.etiquetaVisualCuaderno ??
                    obs.resumenTrenOpticoActivo.telescopio.nombre}
                </strong>
              </p>
            )}
          </div>

          {!embebido && (
            <button
              ref={botonCerrarRef}
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar el planificador de sesión nocturna"
              className={`grid place-items-center min-w-11 min-h-11 rounded-xl border border-current/25 hover:bg-current/10 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none ${claseFoco}`}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

          {/* Barra de progreso y acciones de exportación */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-52 space-y-1.5">
              <div className="dato-tabular flex items-center justify-between text-xs font-mono">
                <span>
                  Progreso: <strong>{observados}</strong> de <strong>{total}</strong> observados
                </span>
                <span className="opacity-75">{porcentaje}%</span>
              </div>
              <div
                role="progressbar"
                aria-label="Progreso de objetivos observados"
                aria-valuemin={0}
                aria-valuemax={Math.max(1, total)}
                aria-valuenow={observados}
                className="h-2 rounded-full bg-current/15 overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${CLASE_BARRA_PROGRESO[tema]}`}
                  style={{ width: `${porcentaje}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setHojaCampoAbierta(true)}
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                  tema
                )} ${claseFoco}`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Hoja de campo
              </button>
              <button
                type="button"
                disabled={bloquesIcsValidosCount === 0}
                onClick={manejarExportarIcs}
                title={
                  bloquesIcsValidosCount === 0
                    ? 'No hay objetivos con ventana horaria válida (>= 10 min) para exportar a calendario'
                    : 'Exportar secuencia nocturna a calendario (.ics)'
                }
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-40 disabled:cursor-not-allowed ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Exportar .ics</span>
              </button>
              <button
                type="button"
                disabled={total === 0}
                onClick={() =>
                  descargarSesionMarkdown(
                    objetivosOrdenados,
                    metadatos,
                    metadatos.timezone,
                    resumenesPorId,
                    claveDiaPlanificador
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-40 disabled:cursor-not-allowed ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Descargar .md
              </button>
              <button
                type="button"
                disabled={total === 0}
                onClick={imprimirHojaObservacionPDF}
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-40 disabled:cursor-not-allowed ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Guardar PDF
              </button>
              {total > 0 && (
                <button
                  type="button"
                  onClick={manejarClickLimpiar}
                  aria-label={
                    confirmandoLimpiar
                      ? 'Confirmar vaciado de todos los objetivos de la sesión'
                      : 'Vaciar lista de objetivos de la sesión'
                  }
                  className={`inline-flex items-center gap-1.5 px-3 min-h-11 min-w-0 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPeligro(
                    tema,
                    confirmandoLimpiar
                  )} ${claseFoco}`}
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {confirmandoLimpiar ? '¿Confirmar?' : 'Vaciar'}
                </button>
              )}
            </div>
          </div>

          {avisoExportacionIcs && (
            <p
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-3 py-2 text-xs font-medium ${obtenerClaseAvisoIcs(
                tema
              )}`}
            >
              {avisoExportacionIcs}
            </p>
          )}
          {total > 0 && bloquesIcsValidosCount === 0 && !avisoExportacionIcs && (
            <p className="text-[11px] font-mono opacity-75">
              Exportar .ics requiere al menos un objetivo con ventana horaria válida (&ge; 10 min).
            </p>
          )}
          {/* Selector entre Hoja de observación y Comparador de noches/lugares */}
          <PestanaDeslizante
            opciones={opcionesVistaPlanificador}
            valorActivo={vistaActiva}
            onChange={setVistaActiva}
            ariaLabel="Vistas del planificador de sesión nocturna"
            idPanelDestino={idContenidoPlanificador}
            alturaTactilCompleta
          />
        </div>

        {/* Lista de objetivos, comparador o estado vacío */}
        <div
          id={idContenidoPlanificador}
          role="tabpanel"
          className="modal-desplazable-movil flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-3"
        >
          {vistaActiva === 'ventanas' ? (
            <AlertaVentanaOptima
              resumen={resumenVentanasOptimas}
              tema={tema}
              nombreObservatorio={metadatos.ubicacionNombre}
              modo="lista"
            />
          ) : vistaActiva === 'optimizador' ? (
            <OptimizadorSesionPanel
              tema={tema}
              ubicacion={ubicacionPlanificador}
              claveDiaCivil={claveDiaPlanificador}
              idsEnSesion={obs.idsEnSesion}
              perfilHorizonte={obs.perfilHorizonte}
              onCargarEnPlanificador={manejarCargarSecuenciaOptimizada}
              onIrAHojaObservacion={() => setVistaActiva('hoja')}
            />
          ) : vistaActiva === 'comparador' ? (
            <ComparadorNochesPanel
              tema={tema}
              objetivos={objetivosOrdenados}
              ubicacionActual={obs.ubicacion}
              claveDiaCivilActual={claveDiaPlanificador}
              favoritos={obs.favoritos}
              tieneMeteoActual={obs.meteo !== null}
              perfilHorizonteActual={obs.perfilHorizonte}
              onAplicarEscenario={manejarAplicarEscenarioComparado}
            />
          ) : vistaActiva === 'horizonte' ? (
            <PerfilHorizontePanel
              perfilHorizonte={obs.perfilHorizonte}
              resumenPerfilHorizonte={obs.resumenPerfilHorizonte}
              tema={tema}
              onAplicarPreset={obs.aplicarPresetHorizonte}
              onActualizarSector={obs.actualizarSectorHorizonte}
              onRotarPerfil={obs.rotarPerfilHorizonte}
              onRestablecer={obs.restablecerPerfilHorizonte}
            />
          ) : total === 0 ? (
            <div className="py-10 px-4 text-center rounded-2xl border border-dashed border-current/25 bg-current/5 space-y-3">
              <Sparkles className={`w-8 h-8 mx-auto opacity-80 ${claseAcento}`} aria-hidden="true" />
              <div className="space-y-1 max-w-md mx-auto">
                <p className="font-display font-semibold text-base">
                  Tu hoja de observación está vacía
                </p>
                <p className="text-xs opacity-75 leading-relaxed">
                  Selecciona cualquier objeto Messier, estrella o planeta en el mapa celeste, en el
                  buscador o en el panel del Sistema Solar y pulsa{' '}
                  <strong>«Objetivo esta noche»</strong> para planificar su hora óptima de tránsito.
                </p>
              </div>
            </div>
          ) : (
            <>
              {objetivoCurvaActivo && datosCurvaObjetivoActivo && (
                <section
                  aria-label={`Curva de altitud nocturna de ${datosCurvaObjetivoActivo.nombreAstro}`}
                  className="space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-mono uppercase tracking-wider opacity-80 flex items-center gap-1.5">
                      <Activity className={`w-3.5 h-3.5 shrink-0 ${claseAcento}`} aria-hidden="true" />
                      <span>Curva nocturna · {datosCurvaObjetivoActivo.nombreAstro}</span>
                    </h3>
                    {objetivos.length > 1 && (
                      <span className="text-[11px] opacity-65">
                        Pulsa «Curva» en otro objetivo para comparar
                      </span>
                    )}
                  </div>
                  <GraficaCurvaAltitud
                    datos={datosCurvaObjetivoActivo}
                    tema={tema}
                    instanteActualMs={obs.fechaSeleccionada.getTime()}
                    compacta
                  />
                </section>
              )}

              <ol className="space-y-3">
              {objetivosOrdenados.map((obj) => {
                const esNuncaSale = obj.estadoVisibilidad === 'nunca_sale';
                const esCurvaSeleccionada = objetivoCurvaActivo?.id === obj.id;
                const resumenVentana = resumenesPorId.get(obj.id);
                const tituloPrincipal =
                  obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
                    ? obj.nombre
                    : `${obj.codigo} · ${obj.nombre}`;
                const textoVentanaOptima = resumenVentana
                  ? formatearVentanaOptimaPlan(resumenVentana)
                  : 'Sin ventana óptima';
                const tieneBarraVentana =
                  resumenVentana !== undefined &&
                  resumenVentana.inicioBarraPct !== null &&
                  resumenVentana.anchoBarraPct !== null;

                return (
                  <li
                    key={obj.id}
                    className={`rounded-2xl border p-3.5 sm:p-4 transition-colors motion-reduce:transition-none ${
                      esNuncaSale
                        ? 'border-current/20 opacity-75 bg-current/5'
                        : obj.observado
                          ? 'border-current/20 bg-current/5'
                          : 'border-current/25 bg-current/[0.03]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Casilla observado */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={obj.observado}
                        aria-label={`Marcar ${tituloPrincipal} como ${
                          obj.observado ? 'pendiente' : 'observado'
                        }`}
                        onClick={() => onMarcarObservado(obj.id)}
                        className={`mt-0.5 grid place-items-center min-w-11 min-h-11 rounded-lg border cursor-pointer shrink-0 transition-colors motion-reduce:transition-none ${
                          obj.observado
                            ? obtenerClaseBotonPrimario(tema)
                            : 'border-current/35 hover:bg-current/10'
                        } ${claseFoco}`}
                      >
                        {obj.observado && <Check className="w-4 h-4" aria-hidden="true" />}
                      </button>

                      {/* Contenido principal */}
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span
                                className={`font-display font-bold text-sm sm:text-base break-words ${
                                  obj.observado ? 'line-through opacity-65' : ''
                                }`}
                              >
                                {tituloPrincipal}
                              </span>
                              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border border-current/25 opacity-80 whitespace-nowrap shrink-0">
                                {ETIQUETA_CATEGORIA_OBJETIVO[obj.categoria]}
                              </span>
                            </div>
                            <div className="dato-tabular flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono opacity-75 mt-0.5">
                              <span>{obj.constelacion || '—'}</span>
                              <span>Mag {obj.magnitud.toFixed(1)}</span>
                              <span>AR {formatearRA(obj.raHoras)}</span>
                              <span>Dec {formatearDec(obj.decGrados)}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-pressed={esCurvaSeleccionada}
                              onClick={() => setObjetivoCurvaId(obj.id)}
                              aria-label={`Ver curva horaria de altitud de ${tituloPrincipal}`}
                              title="Ver curva de altitud"
                              className={`inline-flex items-center gap-1 px-2.5 min-h-11 rounded-lg border text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${
                                esCurvaSeleccionada
                                  ? obtenerClaseBotonPrimario(tema)
                                  : obtenerClaseBotonSecundario(tema)
                              } ${claseFoco}`}
                            >
                              <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Curva</span>
                            </button>
                            {onLocalizarEnMapa && !esNuncaSale && (
                              <button
                                type="button"
                                onClick={() => {
                                  onLocalizarEnMapa(obj);
                                  if (!embebido) {
                                    onCerrar();
                                  }
                                }}
                                aria-label={`Localizar ${tituloPrincipal} en el mapa celeste`}
                                title="Localizar en el mapa celeste"
                                className={`grid place-items-center min-w-11 min-h-11 rounded-lg border border-current/20 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none ${claseFoco}`}
                              >
                                <LocateFixed className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEliminarObjetivo(obj)}
                              aria-label={`Quitar ${tituloPrincipal} de la sesión`}
                              title="Quitar de la sesión"
                              className={`grid place-items-center min-w-11 min-h-11 rounded-lg border border-current/20 hover:bg-current/10 cursor-pointer opacity-75 hover:opacity-100 transition-colors motion-reduce:transition-none ${claseFoco}`}
                            >
                              <X className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        {/* Etiqueta horaria, ventana óptima y riesgo lunar */}
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span
                            className={`inline-flex flex-wrap items-center gap-1.5 max-w-full text-[11px] font-mono dato-tabular px-2.5 py-1 rounded-lg border ${obtenerClaseInsigniaVisibilidad(
                              tema,
                              obj.estadoVisibilidad
                            )}`}
                          >
                            {esNuncaSale || !tieneBarraVentana ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span className="font-semibold">
                              {tieneBarraVentana
                                ? `Ventana: ${textoVentanaOptima}`
                                : textoVentanaOptima}
                            </span>
                            {resumenVentana && (
                              <span className="opacity-85">
                                · Culm. {resumenVentana.horaCulminacion} (Máx.{' '}
                                {Math.round(resumenVentana.altitudMaximaGrados)}°)
                              </span>
                            )}
                          </span>

                          {resumenVentana && (
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-mono px-2 py-1 rounded-lg border ${obtenerClaseInsigniaRiesgoLunar(
                                tema,
                                resumenVentana.riesgoLunar
                              )}`}
                            >
                              <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>
                                Riesgo lunar: {formatearEtiquetaRiesgoLunar(resumenVentana.riesgoLunar)}
                              </span>
                            </span>
                          )}
                        </div>

                        {/* Mini-línea de tiempo nocturna (18:00 – 08:00 IANA) */}
                        {resumenVentana && (
                          <div
                            className="space-y-1"
                            aria-label={`Línea de tiempo nocturna de ${tituloPrincipal}: ${textoVentanaOptima}`}
                          >
                            <div
                              className={`relative h-2 w-full rounded-full border overflow-hidden ${obtenerClasePistaTimeline(
                                tema
                              )}`}
                            >
                              {tieneBarraVentana &&
                              resumenVentana.inicioBarraPct !== null &&
                              resumenVentana.anchoBarraPct !== null ? (
                                <div
                                  className={`absolute top-0 bottom-0 rounded-full ${obtenerClaseBarraTimeline(
                                    tema
                                  )}`}
                                  style={{
                                    left: `${resumenVentana.inicioBarraPct}%`,
                                    width: `${Math.max(2, resumenVentana.anchoBarraPct)}%`,
                                  }}
                                />
                              ) : null}
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono dato-tabular opacity-65">
                              <span>18:00</span>
                              <span>01:00</span>
                              <span>08:00</span>
                            </div>
                          </div>
                        )}

                        {/* Campo breve de notas */}
                        <div>
                          <input
                            type="text"
                            maxLength={MAX_LONGITUD_NOTA}
                            value={obj.notas ?? ''}
                            onChange={(e) => onActualizarNota(obj.id, e.target.value)}
                            aria-label={`Notas de observación para ${tituloPrincipal}`}
                            placeholder="Notas de campo (ocular, filtro, transparencia, dibujo...)"
                            className={`w-full min-h-11 sm:min-h-9 px-3 py-1.5 rounded-lg border border-current/20 bg-transparent text-xs placeholder:opacity-50 focus:border-current/60 ${claseEsquemaInput} ${claseFoco}`}
                          />
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
              </ol>
            </>
          )}
        </div>
      </div>
  );

  const modalHojaCampo = hojaCampoAbierta ? (
    <Suspense
      fallback={<CargadorDiferido modal etiqueta="Preparando hoja de campo A4…" />}
    >
      <HojaCampoModal
        tema={tema}
        objetivos={objetivosOrdenados}
        ubicacion={ubicacionPlanificador}
        claveDiaCivil={claveDiaPlanificador}
        bortle={obs.bortleActual}
        datosLunares={obs.datosLunares}
        perfilHorizonte={obs.perfilHorizonte}
        maletinOptico={obs.maletinOptico}
        onCerrar={() => setHojaCampoAbierta(false)}
      />
    </Suspense>
  ) : null;

  if (embebido) {
    return (
      <>
        {contenidoPanel}
        {modalHojaCampo}
      </>
    );
  }

  return (
    <>
      <div
        data-modal-superior="true"
        className={`no-imprimir fixed inset-0 z-[60] flex ${
          tecladoVirtualAbierto ? 'items-start' : 'items-center'
        } justify-center overscroll-contain pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-5 bg-black/70 backdrop-blur-sm`}
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) {
            onCerrar();
          }
        }}
      >
        {contenidoPanel}
      </div>
      {modalHojaCampo}
    </>
  );
}

/**
 * Vista dedicada para exportación PDF mediante `@media print` y `window.print()`.
 * Permanece oculta en pantalla y se renderiza en alto contraste vectorial al imprimir.
 */
export function HojaImpresionSesion({
  objetivos: objetivosProp,
  metadatos: metadatosProp,
}: HojaImpresionSesionProps = {}) {
  const obs = useObservatorio();
  const objetivos = objetivosProp ?? obs.objetivosPlanificados;
  const metadatos = metadatosProp ?? obs.metadatosSesion;
  const ubicacionImpresion = obs.coordenadasEstables;
  const claveDiaImpresion = obs.claveDiaCivil;
  const observados = objetivos.filter((o) => o.observado).length;

  const resumenesPorId = useMemo(
    () =>
      calcularResumenesVentanasObjetivos(
        objetivos,
        ubicacionImpresion,
        claveDiaImpresion,
        metadatos.timezone,
        obs.perfilHorizonte
      ),
    [objetivos, ubicacionImpresion, claveDiaImpresion, metadatos.timezone, obs.perfilHorizonte]
  );

  const objetivosOrdenados = useMemo(
    () => ordenarObjetivosPorVentanaOptima(objetivos, resumenesPorId),
    [objetivos, resumenesPorId]
  );

  return (
    <section
      aria-label="Hoja de observación nocturna imprimible"
      className="hoja-impresion-sesion"
    >
      <header className="hoja-impresion-cabecera">
        <div>
          <h1>Hoja de Observación Nocturna — {IDENTIDAD_MARCA.nombreVisible}</h1>
          <p className="hoja-impresion-subtitulo">
            Orden sugerido por ventana óptima nocturna ({metadatos.timezone}) · {claveDiaImpresion}
          </p>
        </div>
        <div className="hoja-impresion-progreso">
          Progreso: {observados} / {objetivos.length}
        </div>
      </header>

      <dl className="hoja-impresion-metadatos">
        <div>
          <dt>Fecha civil</dt>
          <dd>
            {formatearFechaEncabezado(metadatos.fecha, metadatos.timezone)} ({claveDiaImpresion})
          </dd>
        </div>
        <div>
          <dt>Ubicación y zona IANA</dt>
          <dd>
            {metadatos.ubicacionNombre || 'Observatorio sin nombre'} · {metadatos.timezone}
          </dd>
        </div>
        <div>
          <dt>Cielo (Bortle)</dt>
          <dd>Escala Bortle {metadatos.bortle}</dd>
        </div>
        <div>
          <dt>Fase lunar</dt>
          <dd>{metadatos.faseLunar || 'Sin datos'}</dd>
        </div>
      </dl>

      {objetivosOrdenados.length === 0 ? (
        <p className="hoja-impresion-vacia">
          No hay objetivos seleccionados en esta sesión nocturna.
        </p>
      ) : (
        <table className="hoja-impresion-tabla">
          <thead>
            <tr>
              <th scope="col" className="col-check">
                Obs.
              </th>
              <th scope="col">Objeto</th>
              <th scope="col">Ventana óptima ({metadatos.timezone})</th>
              <th scope="col">Culminación</th>
              <th scope="col" className="col-num">
                Alt. máx.
              </th>
              <th scope="col">Riesgo lunar</th>
              <th scope="col">Notas de campo</th>
            </tr>
          </thead>
          <tbody>
            {objetivosOrdenados.map((obj) => {
              const tituloPrincipal =
                obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
                  ? obj.nombre
                  : `${obj.codigo} · ${obj.nombre}`;
              const resumen = resumenesPorId.get(obj.id);
              const textoVentana = resumen
                ? formatearVentanaOptimaPlan(resumen)
                : 'Sin ventana óptima';
              const textoCulminacion = resumen ? resumen.horaCulminacion : '—';
              const altMax = Math.round(
                resumen ? resumen.altitudMaximaGrados : obj.altitudMaximaGrados
              );
              const textoRiesgo = resumen
                ? formatearEtiquetaRiesgoLunar(resumen.riesgoLunar)
                : 'Bajo';

              return (
                <tr key={obj.id}>
                  <td className="col-check">{obj.observado ? '☑' : '☐'}</td>
                  <td className="col-astro">
                    <div>{tituloPrincipal}</div>
                    <div className="col-mono">
                      {ETIQUETA_CATEGORIA_OBJETIVO[obj.categoria]} · Mag {obj.magnitud.toFixed(1)} · AR{' '}
                      {formatearRA(obj.raHoras)} / Dec {formatearDec(obj.decGrados)}
                    </div>
                  </td>
                  <td className="col-mono">
                    <div>{textoVentana}</div>
                    {resumen &&
                      resumen.inicioBarraPct !== null &&
                      resumen.anchoBarraPct !== null && (
                        <div className="hoja-impresion-barra-pista" aria-hidden="true">
                          <div
                            className="hoja-impresion-barra-ventana"
                            style={{
                              left: `${resumen.inicioBarraPct}%`,
                              width: `${Math.max(2, resumen.anchoBarraPct)}%`,
                            }}
                          />
                        </div>
                      )}
                  </td>
                  <td className="col-mono">{textoCulminacion}</td>
                  <td className="col-num">{altMax}°</td>
                  <td>{textoRiesgo}</td>
                  <td>{obj.notas && obj.notas.trim().length > 0 ? obj.notas : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

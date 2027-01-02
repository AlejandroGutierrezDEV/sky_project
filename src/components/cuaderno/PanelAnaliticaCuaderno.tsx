import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  CalendarPlus,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  FileText,
  Flame,
  PencilLine,
  RotateCcw,
  Search,
  Sparkles,
  Telescope,
  X,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CATALOGO_NGC_IC_CURADO, obtenerObjetoNgcIcPorId } from '../../data/ngcIcCurado';
import type { EntradaObjetivoSesion } from '../../hooks/usePlanificadorSesion';
import type {
  CeldaMapaCalorCuaderno,
  ObjetoMessier,
  ObjetoNgcIcCurado,
  RegistroObservacion,
  ResumenConstelacionUnificado,
  SugerenciaPendienteHoy,
  TemaVisual,
} from '../../types/astronomy';
import {
  calcularAnaliticaCuaderno,
  calcularSugerenciasPendientesHoy,
  MAX_SUGERENCIAS_PENDIENTES_HOY,
} from '../../utils/analiticaCuaderno';
import {
  construirContextoObservabilidadReal,
  evaluarObservabilidadCatalogo,
} from '../../utils/astronomia/observabilidadReal';
import { normalizarTextoBusqueda } from '../../utils/filtrosCuaderno';
import { InsigniaObservabilidadObjeto } from '../explorar/BarraObservabilidadCatalogo';
import { RejillaEscalonada } from '../ui/RejillaEscalonada';

export type FiltroEstadoAtlasConstelaciones =
  | 'todas'
  | 'en_progreso'
  | 'completas'
  | 'pendientes'
  | 'sin_catalogo_curado';

export interface PropsPanelAnaliticaCuaderno {
  readonly registros: readonly RegistroObservacion[];
  readonly alCerrarModal: () => void;
  readonly alFiltrarBitacora: (texto: string) => void;
  readonly alPrepararRegistro: (objetoId: string, nombre: string) => void;
}

const ETIQUETAS_DIAS_SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;

const OPCIONES_FILTRO_ATLAS: readonly {
  readonly id: FiltroEstadoAtlasConstelaciones;
  readonly etiqueta: string;
}[] = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'en_progreso', etiqueta: 'En progreso' },
  { id: 'completas', etiqueta: 'Completas' },
  { id: 'pendientes', etiqueta: 'Pendientes' },
  { id: 'sin_catalogo_curado', etiqueta: 'Sin catálogo curado' },
];

const ETIQUETAS_ESTADO_ATLAS: Readonly<
  Record<ResumenConstelacionUnificado['estado'], string>
> = {
  completa: 'Completa',
  en_progreso: 'En progreso',
  pendiente: 'Pendiente',
  sin_catalogo_curado: 'Sin catálogo',
};

const TAMANO_CELDA_MAPA_PX = 11;
const SEPARACION_CELDA_MAPA_PX = 3;
const PASO_CELDA_MAPA_PX = TAMANO_CELDA_MAPA_PX + SEPARACION_CELDA_MAPA_PX;
const MARGEN_IZQ_MAPA_PX = 20;
const MARGEN_SUP_MAPA_PX = 16;

interface PaletaGraficaSeeing {
  readonly rejilla: string;
  readonly texto: string;
  readonly linea: string;
  readonly relleno: string;
  readonly punto: string;
  readonly puntoBorde: string;
}

const PALETA_GRAFICA_SEEING: Readonly<Record<TemaVisual, PaletaGraficaSeeing>> = {
  oscuro: {
    rejilla: 'rgba(148, 184, 232, 0.18)',
    texto: '#94a3b8',
    linea: '#38bdf8',
    relleno: 'rgba(56, 189, 248, 0.18)',
    punto: '#7dd3fc',
    puntoBorde: '#080f1d',
  },
  claro: {
    rejilla: 'rgba(15, 23, 42, 0.18)',
    texto: '#334155',
    linea: '#0369a1',
    relleno: 'rgba(3, 105, 161, 0.14)',
    punto: '#0284c7',
    puntoBorde: '#ffffff',
  },
  rojo: {
    rejilla: '#450a0a',
    texto: '#dc2626',
    linea: '#ef4444',
    relleno: '#450a0a',
    punto: '#ef4444',
    puntoBorde: '#000000',
  },
};

function obtenerClaseTarjeta(tema: TemaVisual): string {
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
    return 'border-red-900/80 bg-black text-red-400';
  }
  if (tema === 'claro') {
    return 'border-slate-200 bg-slate-50 text-slate-800';
  }
  return 'border-slate-800/80 bg-slate-950/60 text-slate-200';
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

function obtenerClaseChip(tema: TemaVisual, activo: boolean): string {
  if (!activo) {
    if (tema === 'rojo') {
      return 'border-red-900/80 bg-black text-red-500 hover:bg-red-950/50';
    }
    if (tema === 'claro') {
      return 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100';
    }
    return 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800';
  }
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/80 text-red-400 font-semibold';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-slate-50 font-semibold';
  }
  return 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200 font-semibold';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-400 hover:bg-red-950/60';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/80 text-red-400 hover:bg-red-950';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-cyan-400/50 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800/90 bg-black text-red-400 placeholder:text-red-700 [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-500';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-400 [color-scheme:dark]';
}

function obtenerClasePistaBarra(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black border-red-900/80';
  if (tema === 'claro') return 'bg-slate-200 border-slate-300';
  return 'bg-slate-800/85 border-slate-700/80';
}

function obtenerClaseRellenoBarra(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-500';
  if (tema === 'claro') return 'bg-sky-700';
  return 'bg-cyan-400';
}

function obtenerClaseInsigniaEstadoAtlas(
  tema: TemaVisual,
  estado: ResumenConstelacionUnificado['estado']
): string {
  if (tema === 'rojo') {
    if (estado === 'completa') return 'border-red-500 bg-red-950/80 text-red-400';
    if (estado === 'en_progreso') return 'border-red-700 bg-red-950/50 text-red-400';
    return 'border-red-900/80 bg-black text-red-500';
  }
  if (tema === 'claro') {
    if (estado === 'completa') return 'border-emerald-700/40 bg-emerald-50 text-emerald-900';
    if (estado === 'en_progreso') return 'border-sky-700/40 bg-sky-50 text-sky-900';
    if (estado === 'pendiente') return 'border-slate-300 bg-slate-100 text-slate-700';
    return 'border-slate-200 bg-slate-50 text-slate-500';
  }
  if (estado === 'completa') return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
  if (estado === 'en_progreso') return 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200';
  if (estado === 'pendiente') return 'border-slate-700 bg-slate-900/70 text-slate-300';
  return 'border-slate-800 bg-slate-950/60 text-slate-400';
}

function obtenerClaseAvisoEstado(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/60 text-red-400';
  if (tema === 'claro') return 'border-sky-600/35 bg-sky-50 text-sky-900';
  return 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200';
}

function construirEntradaPlanMessier(obj: ObjetoMessier): EntradaObjetivoSesion {
  return {
    id: `messier-${obj.id}`,
    codigo: obj.id,
    nombre: obj.nombreComun ?? obj.nombreNGC,
    categoria: 'messier',
    magnitud: obj.magnitud,
    constelacion: obtenerNombreConstelacionIAU(obj.constelacionIAU),
    raHoras: obj.raHoras,
    decGrados: obj.decGrados,
  };
}

function construirEntradaPlanNgcIc(obj: ObjetoNgcIcCurado): EntradaObjetivoSesion {
  return {
    id: `ngc_ic-${obj.id}`,
    codigo: obj.designacion,
    nombre: obj.nombreComun,
    categoria: 'ngc_ic',
    magnitud: obj.magnitud,
    constelacion: obtenerNombreConstelacionIAU(obj.constelacion),
    raHoras: obj.raHoras,
    decGrados: obj.decGrados,
  };
}

function describirCeldaMapaCalor(celda: CeldaMapaCalorCuaderno): string {
  if (celda.totalRegistros <= 0) {
    return `${celda.etiquetaFechaCorta}: Sin observaciones`;
  }
  const sustantivo = celda.totalRegistros === 1 ? 'observación' : 'observaciones';
  const seeingTexto =
    celda.seeingMedio !== null ? ` · Seeing medio ${celda.seeingMedio.toFixed(2)}/5` : '';
  return `${celda.etiquetaFechaCorta}: ${celda.totalRegistros} ${sustantivo}${seeingTexto}`;
}

function coincideFiltroEstadoAtlas(
  constelacion: ResumenConstelacionUnificado,
  filtro: FiltroEstadoAtlasConstelaciones
): boolean {
  switch (filtro) {
    case 'todas':
      return true;
    case 'en_progreso':
      return constelacion.estado === 'en_progreso';
    case 'completas':
      return constelacion.estado === 'completa';
    case 'pendientes':
      return constelacion.estado === 'pendiente';
    case 'sin_catalogo_curado':
      return constelacion.estado === 'sin_catalogo_curado';
  }
}

/**
 * Panel completo de Analítica del Cuaderno Vivo:
 * 1. Rachas históricas y mapa de calor anual SVG (365 días IANA).
 * 2. Evolución histórica de seeing (hasta 24 noches) y uso por equipo óptico.
 * 3. Atlas unificado de las 88 constelaciones IAU (Messier + NGC/IC).
 * 4. Ranking accionable "¿Qué me falta observar hoy?" enlazado con `observabilidadReal.ts`.
 */
export function PanelAnaliticaCuaderno({
  registros,
  alCerrarModal,
  alFiltrarBitacora,
  alPrepararRegistro,
}: Readonly<PropsPanelAnaliticaCuaderno>) {
  const {
    tema,
    ubicacion,
    coordinates,
    bortleActual,
    claveDiaCivil,
    lunarData,
    datosLunares,
    perfilHorizonte,
    resumenTrenOpticoActivo,
    totalObjetivosSesion,
    irACieloConAstro,
    anadirObjetivosAlPlan,
    abrirHojaCampo,
  } = useObservatorio();

  const idInputBusquedaAtlas = useId();
  const timeoutEstadoPlanRef = useRef<ReturnType<typeof globalThis.setTimeout> | null>(null);

  const [claveCeldaSeleccionada, setClaveCeldaSeleccionada] = useState<string | null>(null);
  const [filtroEstadoAtlas, setFiltroEstadoAtlas] =
    useState<FiltroEstadoAtlasConstelaciones>('todas');
  const [busquedaAtlas, setBusquedaAtlas] = useState('');
  const [codigoConstelacionExpandida, setCodigoConstelacionExpandida] = useState<string | null>(
    null
  );
  const [mensajeEstadoPlan, setMensajeEstadoPlan] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutEstadoPlanRef.current !== null) {
        globalThis.clearTimeout(timeoutEstadoPlanRef.current);
        timeoutEstadoPlanRef.current = null;
      }
    };
  }, []);

  const mostrarAvisoEstadoPlan = useCallback((mensaje: string) => {
    setMensajeEstadoPlan(mensaje);
    if (timeoutEstadoPlanRef.current !== null) {
      globalThis.clearTimeout(timeoutEstadoPlanRef.current);
    }
    timeoutEstadoPlanRef.current = globalThis.setTimeout(() => {
      setMensajeEstadoPlan(null);
      timeoutEstadoPlanRef.current = null;
    }, 5000);
  }, []);

  const zonaHorariaIana = coordinates.timezone;

  const analitica = useMemo(
    () =>
      calcularAnaliticaCuaderno({
        registros,
        claveDiaCivilReferencia: claveDiaCivil,
        zonaHorariaIana,
      }),
    [registros, claveDiaCivil, zonaHorariaIana]
  );

  // Anclado a lunarData (fechaMediodiaCivil / claveDiaCivil) para aislar del tick de Time-Lapse
  const iluminacionLunarDiaPct =
    lunarData && Number.isFinite(lunarData.illumination)
      ? Math.min(100, Math.max(0, lunarData.illumination))
      : Math.min(1, Math.max(0, datosLunares.iluminacion)) * 100;
  const iluminacionLunarPaso5 = Math.round(iluminacionLunarDiaPct / 5) * 5;
  const aperturaMaletinActivaMm = resumenTrenOpticoActivo.telescopio?.aperturaMm ?? null;
  const nombreMaletinActivo = resumenTrenOpticoActivo.telescopio?.nombre ?? null;

  const contextoObservabilidad = useMemo(
    () =>
      construirContextoObservabilidadReal({
        claveDiaCivil,
        ubicacion: {
          latitud: ubicacion.latitud,
          longitud: ubicacion.longitud,
          altitud: ubicacion.altitud,
          nombre: ubicacion.nombre,
          timezone: zonaHorariaIana,
        },
        escalaBortle: bortleActual,
        iluminacionLunarPorcentaje: iluminacionLunarPaso5,
        resumenTrenOpticoActivo:
          aperturaMaletinActivaMm !== null && nombreMaletinActivo !== null
            ? resumenTrenOpticoActivo
            : null,
        perfilHorizonte,
      }),
    [
      claveDiaCivil,
      ubicacion.latitud,
      ubicacion.longitud,
      ubicacion.altitud,
      ubicacion.nombre,
      zonaHorariaIana,
      bortleActual,
      iluminacionLunarPaso5,
      aperturaMaletinActivaMm,
      nombreMaletinActivo,
      resumenTrenOpticoActivo,
      perfilHorizonte,
    ]
  );

  const resumenObsMessier = useMemo(
    () =>
      evaluarObservabilidadCatalogo({
        catalogo: 'messier',
        objetos: CATALOGO_MESSIER,
        contexto: contextoObservabilidad,
        perfilHorizonte,
      }),
    [contextoObservabilidad, perfilHorizonte]
  );

  const resumenObsNgcIc = useMemo(
    () =>
      evaluarObservabilidadCatalogo({
        catalogo: 'ngc_ic',
        objetos: CATALOGO_NGC_IC_CURADO,
        contexto: contextoObservabilidad,
        perfilHorizonte,
      }),
    [contextoObservabilidad, perfilHorizonte]
  );

  const sugerenciasHoy = useMemo(
    () =>
      calcularSugerenciasPendientesHoy({
        atlas: analitica.atlasConstelaciones,
        evaluacionesMessier: resumenObsMessier.evaluacionesPorId,
        evaluacionesNgcIc: resumenObsNgcIc.evaluacionesPorId,
        limite: MAX_SUGERENCIAS_PENDIENTES_HOY,
      }),
    [
      analitica.atlasConstelaciones,
      resumenObsMessier.evaluacionesPorId,
      resumenObsNgcIc.evaluacionesPorId,
    ]
  );

  const celdaActivaMapa = useMemo(() => {
    const celdasEnRango = analitica.mapaCalor.filter((c) => c.enRango);
    if (claveCeldaSeleccionada) {
      const encontrada = celdasEnRango.find(
        (c) => c.claveDiaCivil === claveCeldaSeleccionada
      );
      if (encontrada) return encontrada;
    }
    if (analitica.rachas.ultimaNocheClave) {
      const ultima = celdasEnRango.find(
        (c) => c.claveDiaCivil === analitica.rachas.ultimaNocheClave
      );
      if (ultima) return ultima;
    }
    return (
      celdasEnRango.find((c) => c.esHoy) ??
      celdasEnRango[celdasEnRango.length - 1] ??
      null
    );
  }, [analitica.mapaCalor, analitica.rachas.ultimaNocheClave, claveCeldaSeleccionada]);

  const marcasMesesMapa = useMemo(() => {
    const marcas: Array<{ semanaIndice: number; etiqueta: string }> = [];
    let ultimoMes = '';
    for (const celda of analitica.mapaCalor) {
      if (!celda.enRango) continue;
      const claveMes = celda.claveDiaCivil.slice(0, 7);
      if (claveMes === ultimoMes) continue;
      const partesEtiqueta = celda.etiquetaFechaCorta.split(/\s+/);
      const mesCorto = partesEtiqueta[partesEtiqueta.length - 1] ?? '';
      if (
        marcas.length === 0 ||
        celda.semanaIndice - marcas[marcas.length - 1].semanaIndice >= 3
      ) {
        marcas.push({ semanaIndice: celda.semanaIndice, etiqueta: mesCorto });
        ultimoMes = claveMes;
      }
    }
    return marcas;
  }, [analitica.mapaCalor]);

  const constelacionesFiltradas = useMemo(() => {
    const consulta = normalizarTextoBusqueda(busquedaAtlas);
    return analitica.atlasConstelaciones.constelaciones.filter((constelacion) => {
      if (!coincideFiltroEstadoAtlas(constelacion, filtroEstadoAtlas)) {
        return false;
      }
      if (consulta.length === 0) return true;
      const textoCombinado = normalizarTextoBusqueda(
        [
          constelacion.codigoIau,
          constelacion.nombre,
          ...constelacion.idsPendientes,
        ].join(' ')
      );
      return textoCombinado.includes(consulta);
    });
  }, [analitica.atlasConstelaciones.constelaciones, filtroEstadoAtlas, busquedaAtlas]);

  const manejarVerObjetoEnBoveda = useCallback(
    (objetoId: string) => {
      alCerrarModal();
      irACieloConAstro(objetoId, undefined, { abrirFicha: false });
    },
    [alCerrarModal, irACieloConAstro]
  );

  const manejarPlanificarSugerencia = useCallback(
    (sugerencia: SugerenciaPendienteHoy) => {
      let entrada: EntradaObjetivoSesion | null = null;
      if (sugerencia.catalogo === 'messier') {
        const objMessier = CATALOGO_MESSIER.find((m) => m.id === sugerencia.id);
        if (objMessier) {
          entrada = construirEntradaPlanMessier(objMessier);
        }
      } else {
        const objNgcIc = obtenerObjetoNgcIcPorId(sugerencia.id);
        if (objNgcIc) {
          entrada = construirEntradaPlanNgcIc(objNgcIc);
        }
      }

      if (!entrada) {
        mostrarAvisoEstadoPlan(`No se encontró ${sugerencia.id} en los catálogos activos.`);
        return;
      }

      const resultado = anadirObjetivosAlPlan([entrada]);
      mostrarAvisoEstadoPlan(resultado.mensajeEstado);
    },
    [anadirObjetivosAlPlan, mostrarAvisoEstadoPlan]
  );

  const manejarRestablecerFiltrosAtlas = useCallback(() => {
    setFiltroEstadoAtlas('todas');
    setBusquedaAtlas('');
  }, []);

  const claseTarjeta = obtenerClaseTarjeta(tema);
  const claseSubtarjeta = obtenerClaseSubtarjeta(tema);
  const claseAcento = obtenerClaseAcento(tema);
  const claseFoco = obtenerClaseFoco(tema);
  const paletaSeeing = PALETA_GRAFICA_SEEING[tema];

  const anchoSvgMapa =
    MARGEN_IZQ_MAPA_PX + analitica.totalSemanasMapa * PASO_CELDA_MAPA_PX + 4;
  const altoSvgMapa = MARGEN_SUP_MAPA_PX + 7 * PASO_CELDA_MAPA_PX + 4;

  // Geometría determinista de la gráfica SVG de evolución de seeing (1..5)
  const geometriaSeeing = useMemo(() => {
    const puntos = analitica.evolucionSeeing;
    if (puntos.length < 2) return null;

    const ancho = 360;
    const alto = 156;
    const padIzq = 28;
    const padDer = 14;
    const padSup = 14;
    const padInf = 26;
    const anchoUtil = ancho - padIzq - padDer;
    const altoUtil = alto - padSup - padInf;

    const coordenadas = puntos.map((punto, indice) => {
      const fraccionX = puntos.length > 1 ? indice / (puntos.length - 1) : 0.5;
      const fraccionY = (Math.min(5, Math.max(1, punto.seeingMedio)) - 1) / 4;
      const x = Number((padIzq + fraccionX * anchoUtil).toFixed(1));
      const y = Number((padSup + (1 - fraccionY) * altoUtil).toFixed(1));
      return { punto, x, y };
    });

    const rutaLinea = coordenadas
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x} ${c.y}`)
      .join(' ');
    const baseY = padSup + altoUtil;
    const rutaArea = `${rutaLinea} L ${coordenadas[coordenadas.length - 1].x} ${baseY} L ${coordenadas[0].x} ${baseY} Z`;

    const nivelesY = [1, 2, 3, 4, 5].map((nivel) => ({
      nivel,
      y: Number((padSup + (1 - (nivel - 1) / 4) * altoUtil).toFixed(1)),
    }));

    const indicesEtiquetaX = Array.from(
      new Set([0, Math.floor((coordenadas.length - 1) / 2), coordenadas.length - 1])
    );

    return {
      ancho,
      alto,
      padIzq,
      padDer,
      coordenadas,
      rutaLinea,
      rutaArea,
      nivelesY,
      indicesEtiquetaX,
    };
  }, [analitica.evolucionSeeing]);

  const { rachas, atlasConstelaciones } = analitica;
  const todoCatalogoCompletado =
    atlasConstelaciones.messierObservados >= atlasConstelaciones.totalMessier &&
    atlasConstelaciones.ngcIcObservados >= atlasConstelaciones.totalNgcIc;
  const esSimpleVista = resumenObsMessier.modoEquipo === 'simple_vista';
  const hayFiltrosAtlasActivos =
    filtroEstadoAtlas !== 'todas' || busquedaAtlas.trim().length > 0;

  return (
    <div
      className="panel-analitica-cuaderno space-y-5 min-w-0"
      data-panel-analitica-cuaderno="true"
    >
      {/* Bloque 1: Rachas + Mapa de calor anual SVG (365 días IANA) */}
      <section
        aria-label="Actividad anual y rachas de observación"
        className={`p-3.5 sm:p-4 rounded-2xl border space-y-3.5 min-w-0 ${claseTarjeta}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold uppercase tracking-wider opacity-90 flex items-center gap-1.5">
              <Flame className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Actividad anual y rachas</span>
            </h3>
            <p className="text-[11px] opacity-75 mt-0.5">
              Últimos 365 días en zona IANA {analitica.zonaHorariaIana} (hasta{' '}
              <span className="dato-tabular font-mono">{analitica.claveDiaCivilReferencia}</span>).
            </p>
          </div>

          <div
            className="flex items-center gap-1.5 text-[10px] font-mono opacity-80 shrink-0"
            aria-label="Leyenda de intensidad del mapa de calor"
          >
            <span>Menos</span>
            {([0, 1, 2, 3, 4] as const).map((nivel) => (
              <span
                key={nivel}
                aria-hidden="true"
                className={`mapa-calor-leyenda-muestra mapa-calor-nivel-${nivel}`}
              />
            ))}
            <span>Más</span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 min-w-0">
          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Racha actual
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {rachas.rachaActualNoches}{' '}
              <span className="text-[11px] font-normal opacity-80">
                {rachas.rachaActualNoches === 1 ? 'noche' : 'noches'}
              </span>
            </span>
          </div>

          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Mejor racha
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {rachas.mejorRachaNoches}{' '}
              <span className="text-[11px] font-normal opacity-80">
                {rachas.mejorRachaNoches === 1 ? 'noche' : 'noches'}
              </span>
            </span>
          </div>

          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Noches activas (12 meses)
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {rachas.totalNochesActivasPeriodo}
            </span>
          </div>

          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Registros válidos
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {analitica.totalRegistrosValidos}
            </span>
          </div>
        </div>

        <div className="scroll-horizontal-tactil overflow-x-auto pb-1 min-w-0">
          <svg
            role="grid"
            aria-label="Mapa de calor anual de observaciones (365 días)"
            width={anchoSvgMapa}
            height={altoSvgMapa}
            viewBox={`0 0 ${anchoSvgMapa} ${altoSvgMapa}`}
            className="block max-w-none"
          >
            {marcasMesesMapa.map((marca) => (
              <text
                key={`${marca.semanaIndice}-${marca.etiqueta}`}
                x={MARGEN_IZQ_MAPA_PX + marca.semanaIndice * PASO_CELDA_MAPA_PX}
                y={10}
                fontSize={9}
                fill={paletaSeeing.texto}
                className="font-mono select-none"
              >
                {marca.etiqueta}
              </text>
            ))}

            {ETIQUETAS_DIAS_SEMANA.map((etiquetaDia, indiceDia) => (
              <text
                key={etiquetaDia}
                x={4}
                y={MARGEN_SUP_MAPA_PX + indiceDia * PASO_CELDA_MAPA_PX + 9}
                fontSize={9}
                fill={paletaSeeing.texto}
                className="font-mono select-none"
              >
                {etiquetaDia}
              </text>
            ))}

            {analitica.mapaCalor.map((celda) => {
              const x = MARGEN_IZQ_MAPA_PX + celda.semanaIndice * PASO_CELDA_MAPA_PX;
              const y = MARGEN_SUP_MAPA_PX + celda.diaSemanaIndice * PASO_CELDA_MAPA_PX;
              const esSeleccionada =
                celda.enRango &&
                celdaActivaMapa?.claveDiaCivil === celda.claveDiaCivil;

              if (!celda.enRango) {
                return (
                  <rect
                    key={celda.claveDiaCivil}
                    x={x}
                    y={y}
                    width={TAMANO_CELDA_MAPA_PX}
                    height={TAMANO_CELDA_MAPA_PX}
                    rx={2}
                    className="mapa-calor-celda mapa-calor-fuera-rango"
                    aria-hidden="true"
                  />
                );
              }

              const etiquetaAccesible = describirCeldaMapaCalor(celda);

              return (
                <rect
                  key={celda.claveDiaCivil}
                  role="gridcell"
                  tabIndex={0}
                  aria-label={etiquetaAccesible}
                  aria-selected={esSeleccionada}
                  data-clave-dia={celda.claveDiaCivil}
                  data-nivel-calor={celda.nivel}
                  x={x}
                  y={y}
                  width={TAMANO_CELDA_MAPA_PX}
                  height={TAMANO_CELDA_MAPA_PX}
                  rx={2}
                  onClick={() => setClaveCeldaSeleccionada(celda.claveDiaCivil)}
                  onFocus={() => setClaveCeldaSeleccionada(celda.claveDiaCivil)}
                  onKeyDown={(evento) => {
                    if (evento.key === 'Enter' || evento.key === ' ') {
                      evento.preventDefault();
                      setClaveCeldaSeleccionada(celda.claveDiaCivil);
                    }
                  }}
                  className={`mapa-calor-celda mapa-calor-nivel-${celda.nivel} ${
                    esSeleccionada ? 'mapa-calor-celda-seleccionada' : ''
                  } ${celda.esHoy ? 'mapa-calor-celda-hoy' : ''}`}
                >
                  <title>{etiquetaAccesible}</title>
                </rect>
              );
            })}
          </svg>
        </div>

        <div
          aria-live="polite"
          data-mapa-calor-detalle="true"
          className={`px-3 py-2 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 min-w-0 ${claseSubtarjeta}`}
        >
          {celdaActivaMapa ? (
            <>
              <span className="font-semibold">
                {celdaActivaMapa.etiquetaFechaCorta}{' '}
                <span className="dato-tabular font-mono opacity-75">
                  ({celdaActivaMapa.claveDiaCivil})
                </span>
              </span>
              <span className="dato-tabular font-mono">
                {celdaActivaMapa.totalRegistros > 0 ? (
                  <>
                    {celdaActivaMapa.totalRegistros}{' '}
                    {celdaActivaMapa.totalRegistros === 1 ? 'observación' : 'observaciones'}
                    {celdaActivaMapa.seeingMedio !== null
                      ? ` · Seeing medio ${celdaActivaMapa.seeingMedio.toFixed(2)}/5`
                      : ''}
                  </>
                ) : (
                  'Sin observaciones'
                )}
              </span>
            </>
          ) : (
            <span>Selecciona un día del calendario para consultar su actividad.</span>
          )}
        </div>
      </section>

      {/* Bloque 2: Evolución histórica de seeing + Uso por equipo */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 min-w-0">
        <section
          aria-label="Evolución histórica de seeing"
          className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 min-w-0 ${claseTarjeta}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <h3 className="text-sm font-semibold uppercase tracking-wider opacity-90 flex items-center gap-1.5">
              <Activity className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Evolución de seeing</span>
            </h3>
            {analitica.evolucionSeeing.length > 0 && (
              <span className="dato-tabular font-mono text-[11px] opacity-80">
                Últimas {analitica.evolucionSeeing.length}{' '}
                {analitica.evolucionSeeing.length === 1 ? 'noche' : 'noches'}
              </span>
            )}
          </div>

          {geometriaSeeing ? (
            <div className="space-y-2 min-w-0">
              <svg
                role="img"
                aria-label={`Gráfica de evolución histórica de seeing en ${analitica.evolucionSeeing.length} noches`}
                viewBox={`0 0 ${geometriaSeeing.ancho} ${geometriaSeeing.alto}`}
                className="w-full h-auto block"
              >
                {geometriaSeeing.nivelesY.map(({ nivel, y }) => (
                  <g key={nivel}>
                    <line
                      x1={geometriaSeeing.padIzq}
                      y1={y}
                      x2={geometriaSeeing.ancho - geometriaSeeing.padDer}
                      y2={y}
                      stroke={paletaSeeing.rejilla}
                      strokeDasharray="3 3"
                      strokeWidth={1}
                    />
                    <text
                      x={geometriaSeeing.padIzq - 6}
                      y={y + 3}
                      textAnchor="end"
                      fontSize={9}
                      fill={paletaSeeing.texto}
                      className="dato-tabular font-mono"
                    >
                      {nivel}
                    </text>
                  </g>
                ))}

                <path d={geometriaSeeing.rutaArea} fill={paletaSeeing.relleno} />
                <path
                  d={geometriaSeeing.rutaLinea}
                  fill="none"
                  stroke={paletaSeeing.linea}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {geometriaSeeing.coordenadas.map(({ punto, x, y }) => (
                  <circle
                    key={punto.claveDiaCivil}
                    cx={x}
                    cy={y}
                    r={3.5}
                    fill={paletaSeeing.punto}
                    stroke={paletaSeeing.puntoBorde}
                    strokeWidth={1.5}
                  >
                    <title>
                      {`${punto.etiquetaCorta}: Seeing ${punto.seeingMedio.toFixed(2)}/5 (${punto.registros} reg., ${punto.astrosUnicos} astros)`}
                    </title>
                  </circle>
                ))}

                {geometriaSeeing.indicesEtiquetaX.map((idx) => {
                  const coord = geometriaSeeing.coordenadas[idx];
                  if (!coord) return null;
                  const anclaje =
                    idx === 0
                      ? 'start'
                      : idx === geometriaSeeing.coordenadas.length - 1
                        ? 'end'
                        : 'middle';
                  return (
                    <text
                      key={`eje-x-${coord.punto.claveDiaCivil}`}
                      x={coord.x}
                      y={geometriaSeeing.alto - 6}
                      textAnchor={anclaje}
                      fontSize={9}
                      fill={paletaSeeing.texto}
                      className="font-mono"
                    >
                      {coord.punto.etiquetaCorta}
                    </text>
                  );
                })}
              </svg>

              <p className="dato-tabular font-mono text-[11px] opacity-80">
                Última noche (
                {analitica.evolucionSeeing[analitica.evolucionSeeing.length - 1]?.etiquetaCorta}):{' '}
                <strong>
                  {analitica.evolucionSeeing[
                    analitica.evolucionSeeing.length - 1
                  ]?.seeingMedio.toFixed(2)}
                  /5
                </strong>{' '}
                ·{' '}
                {analitica.evolucionSeeing[analitica.evolucionSeeing.length - 1]?.astrosUnicos}{' '}
                astros únicos
              </p>
            </div>
          ) : (
            <div className={`p-3 rounded-xl border text-xs opacity-85 ${claseSubtarjeta}`}>
              Registra al menos 2 noches con seeing (1–5) para ver la evolución histórica.
            </div>
          )}
        </section>

        <section
          aria-label="Uso por equipo óptico"
          className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 min-w-0 ${claseTarjeta}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
            <h3 className="text-sm font-semibold uppercase tracking-wider opacity-90 flex items-center gap-1.5">
              <Telescope className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Uso por equipo</span>
            </h3>
            {analitica.usoEquipos.length > 0 && (
              <span className="dato-tabular font-mono text-[11px] opacity-80">
                {analitica.usoEquipos.length}{' '}
                {analitica.usoEquipos.length === 1 ? 'equipo' : 'equipos'}
              </span>
            )}
          </div>

          {analitica.usoEquipos.length === 0 ? (
            <div className={`p-3 rounded-xl border text-xs opacity-85 ${claseSubtarjeta}`}>
              Aún no hay observaciones registradas para analizar el reparto por equipo.
            </div>
          ) : (
            <ul className="space-y-2.5 min-w-0">
              {analitica.usoEquipos.map((equipo) => (
                <li key={equipo.claveNormalizada} className="space-y-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2 text-xs min-w-0">
                    <span className="font-medium truncate min-w-0">
                      {equipo.equipoEtiqueta}
                    </span>
                    <span className="dato-tabular font-mono text-[11px] opacity-85 shrink-0">
                      {equipo.registros} ({equipo.porcentajeRegistros}%)
                      {equipo.seeingMedio !== null
                        ? ` · S ${equipo.seeingMedio.toFixed(1)}`
                        : ''}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Uso de ${equipo.equipoEtiqueta}`}
                    aria-valuenow={Math.round(equipo.porcentajeRegistros)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className={`h-2 w-full rounded-full border overflow-hidden ${obtenerClasePistaBarra(
                      tema
                    )}`}
                  >
                    <div
                      className={`h-full rounded-full ${obtenerClaseRellenoBarra(tema)}`}
                      style={{
                        width: `${Math.max(2, Math.min(100, equipo.porcentajeRegistros))}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Bloque 3: Atlas unificado de 88 constelaciones */}
      <section
        aria-label="Atlas unificado de 88 constelaciones"
        className={`p-3.5 sm:p-4 rounded-2xl border space-y-3.5 min-w-0 ${claseTarjeta}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold uppercase tracking-wider opacity-90 flex items-center gap-1.5">
              <Sparkles className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Atlas de {atlasConstelaciones.totalConstelacionesIau} constelaciones</span>
            </h3>
            <p className="dato-tabular font-mono text-[11px] opacity-80 mt-0.5">
              Messier {atlasConstelaciones.messierObservados}/{atlasConstelaciones.totalMessier} ·
              NGC/IC {atlasConstelaciones.ngcIcObservados}/{atlasConstelaciones.totalNgcIc}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 min-w-0">
          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Completadas
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {atlasConstelaciones.completadas}
            </span>
          </div>
          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              En progreso
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {atlasConstelaciones.enProgreso}
            </span>
          </div>
          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Pendientes
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {atlasConstelaciones.pendientes}
            </span>
          </div>
          <div className={`min-w-0 px-3 py-2 rounded-xl border ${claseSubtarjeta}`}>
            <span className="block text-[10px] uppercase tracking-wider opacity-75 truncate">
              Con catálogo curado
            </span>
            <span className="dato-tabular font-mono text-base font-bold">
              {atlasConstelaciones.conCatalogoCurado}
              <span className="text-[11px] font-normal opacity-75">
                /{atlasConstelaciones.totalConstelacionesIau}
              </span>
            </span>
          </div>
        </div>

        <div className="space-y-2.5 min-w-0">
          <div className="relative min-w-0">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor={idInputBusquedaAtlas} className="sr-only">
              Buscar constelación en el atlas
            </label>
            <input
              id={idInputBusquedaAtlas}
              type="search"
              value={busquedaAtlas}
              onChange={(evento) => setBusquedaAtlas(evento.target.value)}
              placeholder="Buscar constelación (Orión, AND, M31, NGC 7000)..."
              className={`w-full min-w-0 min-h-11 pl-9 ${
                busquedaAtlas.length > 0 ? 'pr-11' : 'pr-3'
              } rounded-xl border text-xs sm:text-sm ${obtenerClaseInput(tema)} ${claseFoco}`}
            />
            {busquedaAtlas.length > 0 && (
              <button
                type="button"
                onClick={() => setBusquedaAtlas('')}
                aria-label="Limpiar búsqueda de constelaciones"
                className={`absolute right-0 top-1/2 -translate-y-1/2 grid place-items-center min-w-11 min-h-11 rounded-r-xl cursor-pointer ${claseFoco}`}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Filtrar constelaciones del atlas por estado"
            className="flex flex-wrap items-center gap-1.5"
          >
            {OPCIONES_FILTRO_ATLAS.map((opcion) => {
              const activo = filtroEstadoAtlas === opcion.id;
              return (
                <button
                  key={opcion.id}
                  type="button"
                  aria-pressed={activo}
                  onClick={() => setFiltroEstadoAtlas(opcion.id)}
                  className={`min-h-11 px-3 rounded-xl border text-xs whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChip(
                    tema,
                    activo
                  )} ${claseFoco}`}
                >
                  {opcion.etiqueta}
                </button>
              );
            })}
          </div>
        </div>

        {constelacionesFiltradas.length === 0 ? (
          <div className={`p-4 rounded-xl border text-center space-y-2.5 ${claseSubtarjeta}`}>
            <p className="text-xs opacity-85">
              No se encontraron constelaciones con los criterios actuales.
            </p>
            {hayFiltrosAtlasActivos && (
              <button
                type="button"
                onClick={manejarRestablecerFiltrosAtlas}
                className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Mostrar todas</span>
              </button>
            )}
          </div>
        ) : (
          <div className="max-h-[420px] overflow-y-auto pr-1 min-w-0">
            <RejillaEscalonada
              como="ul"
              inmediata
              moduloIndice={12}
              aria-label={`Lista de constelaciones (${constelacionesFiltradas.length})`}
              className="grid grid-cols-1 md:grid-cols-2 gap-2 min-w-0"
            >
              {constelacionesFiltradas.map((constelacion) => {
                const expandida = codigoConstelacionExpandida === constelacion.codigoIau;
                const idDetalleConst = `detalle-atlas-${constelacion.codigoIau}`;
                return (
                  <li
                    key={constelacion.codigoIau}
                    className={`rounded-xl border min-w-0 overflow-hidden ${claseSubtarjeta}`}
                  >
                    <button
                      type="button"
                      aria-expanded={expandida}
                      aria-controls={idDetalleConst}
                      onClick={() =>
                        setCodigoConstelacionExpandida((actual) =>
                          actual === constelacion.codigoIau ? null : constelacion.codigoIau
                        )
                      }
                      className={`w-full min-h-11 px-3 py-2 text-left flex flex-col gap-1.5 cursor-pointer min-w-0 ${claseFoco}`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded border border-current/25 shrink-0">
                            {constelacion.codigoIau}
                          </span>
                          <span className="text-xs sm:text-sm font-semibold truncate min-w-0">
                            {constelacion.nombre}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaEstadoAtlas(
                              tema,
                              constelacion.estado
                            )}`}
                          >
                            {ETIQUETAS_ESTADO_ATLAS[constelacion.estado]}
                          </span>
                          {expandida ? (
                            <ChevronUp className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
                          ) : (
                            <ChevronDown
                              className="w-4 h-4 shrink-0 opacity-75"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[11px] font-mono opacity-80 w-full min-w-0">
                        <span className="dato-tabular truncate">
                          M: {constelacion.messierObservados}/{constelacion.messierTotal} · NGC/IC:{' '}
                          {constelacion.ngcIcObservados}/{constelacion.ngcIcTotal}
                        </span>
                        <span className="dato-tabular shrink-0">{constelacion.porcentaje}%</span>
                      </div>

                      <div
                        className={`h-1.5 w-full rounded-full border overflow-hidden ${obtenerClasePistaBarra(
                          tema
                        )}`}
                      >
                        <div
                          className={`h-full rounded-full ${obtenerClaseRellenoBarra(tema)}`}
                          style={{
                            width: `${Math.max(0, Math.min(100, constelacion.porcentaje))}%`,
                          }}
                        />
                      </div>
                    </button>

                    {expandida && (
                      <div
                        id={idDetalleConst}
                        className="px-3 pb-3 pt-2 border-t border-current/15 space-y-2.5 min-w-0"
                      >
                        {constelacion.idsPendientes.length > 0 ? (
                          <div className="space-y-1.5 min-w-0">
                            <p className="text-[11px] opacity-80">
                              Pendientes ({constelacion.idsPendientes.length}) — pulsa para ver en
                              Bóveda:
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {constelacion.idsPendientes.map((idPendiente) => (
                                <button
                                  key={idPendiente}
                                  type="button"
                                  aria-label={`Ver ${idPendiente} en Bóveda`}
                                  onClick={() => manejarVerObjetoEnBoveda(idPendiente)}
                                  className={`min-h-11 px-2.5 rounded-lg border text-xs font-mono inline-flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                                    tema
                                  )} ${claseFoco}`}
                                >
                                  <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>{idPendiente}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] opacity-80">
                            {constelacion.totalCurado === 0
                              ? 'Sin objetos Messier o NGC/IC en el catálogo curado.'
                              : 'Todos los objetos curados de esta constelación ya están registrados.'}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => alFiltrarBitacora(constelacion.nombre)}
                            className={`min-h-11 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                              tema
                            )} ${claseFoco}`}
                          >
                            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Filtrar en Bitácora</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => manejarVerObjetoEnBoveda(constelacion.codigoIau)}
                            className={`min-h-11 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                              tema
                            )} ${claseFoco}`}
                          >
                            <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Ver en Bóveda</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </RejillaEscalonada>
          </div>
        )}
      </section>

      {/* Bloque 4: ¿Qué me falta observar hoy? (puente accionable) */}
      <section
        aria-label="¿Qué me falta observar hoy?"
        className={`p-3.5 sm:p-4 rounded-2xl border space-y-3.5 min-w-0 ${claseTarjeta}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-semibold uppercase tracking-wider opacity-90 flex items-center gap-1.5">
              <Eye className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>¿Qué me falta observar hoy?</span>
            </h3>
            <p className="text-[11px] font-mono opacity-80 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                {esSimpleVista
                  ? 'Evaluando a simple vista (sin telescopio activo)'
                  : `${contextoObservabilidad.nombreEquipoActivo ?? 'Telescopio'} (${contextoObservabilidad.aperturaMm} mm)`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="dato-tabular">Bortle {contextoObservabilidad.escalaBortle}</span>
              <span aria-hidden="true">·</span>
              <span className="dato-tabular">
                Luna {contextoObservabilidad.iluminacionLunarPorcentaje}%
              </span>
            </p>
          </div>

          {totalObjetivosSesion > 0 && (
            <button
              type="button"
              onClick={abrirHojaCampo}
              className={`min-h-11 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema
              )} ${claseFoco}`}
            >
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Hoja de campo ({totalObjetivosSesion})</span>
            </button>
          )}
        </div>

        {mensajeEstadoPlan && (
          <div
            role="status"
            aria-live="polite"
            className={`px-3 py-2 rounded-xl border text-xs font-medium ${obtenerClaseAvisoEstado(
              tema
            )}`}
          >
            {mensajeEstadoPlan}
          </div>
        )}

        {sugerenciasHoy.length === 0 ? (
          <div className={`p-3.5 rounded-xl border text-xs opacity-85 ${claseSubtarjeta}`}>
            {todoCatalogoCompletado
              ? '¡Has completado todo el catálogo curado Messier y NGC/IC!'
              : 'No hay objetivos pendientes observables esta noche con el cielo, horizonte y equipo actuales.'}
          </div>
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
            {sugerenciasHoy.map((sugerencia) => (
              <li
                key={`${sugerencia.catalogo}-${sugerencia.id}`}
                className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 min-w-0 ${claseSubtarjeta}`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-1.5 min-w-0">
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold leading-snug truncate">
                        {sugerencia.nombre}
                      </p>
                      <p className="text-[11px] opacity-80 truncate">
                        {sugerencia.tipo} · {sugerencia.nombreConstelacion} (
                        {sugerencia.codigoConstelacion})
                        {sugerencia.magnitud !== null
                          ? ` · Mag ${sugerencia.magnitud.toFixed(1)}`
                          : ''}
                      </p>
                    </div>
                    <InsigniaObservabilidadObjeto
                      evaluacion={sugerencia.evaluacion}
                      tema={tema}
                    />
                  </div>
                  <p className="text-[11px] opacity-85 leading-relaxed">
                    {sugerencia.motivoSugerencia}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    aria-label={`Ver ${sugerencia.id} en Bóveda`}
                    onClick={() => manejarVerObjetoEnBoveda(sugerencia.id)}
                    className={`min-h-11 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Bóveda</span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Planificar ${sugerencia.id}`}
                    onClick={() => manejarPlanificarSugerencia(sugerencia)}
                    className={`min-h-11 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Planificar</span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Anotar ${sugerencia.id} en el cuaderno`}
                    onClick={() => alPrepararRegistro(sugerencia.id, sugerencia.nombre)}
                    className={`min-h-11 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <PencilLine className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Anotar</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

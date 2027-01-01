import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookText,
  CalendarPlus,
  Check,
  ClipboardList,
  Compass,
  FileText,
  Layers,
  Map as IconoMapa,
  Plus,
  RotateCcw,
  Sparkles,
  Star,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CATALOGO_NGC_IC_CURADO, obtenerObjetoNgcIcPorId } from '../../data/ngcIcCurado';
import { useCuadernoObservacion } from '../../hooks/useCuadernoObservacion';
import {
  coincideFiltroTipoMessier,
  esCompatibleConInstrumento,
} from '../../hooks/useFiltrosCatalogo';
import type { EntradaObjetivoSesion } from '../../hooks/usePlanificadorSesion';
import type {
  FiltroEstadoCatalogoNgcIc,
  FiltroObservabilidadCatalogo,
  FiltroPrefijoNgcIc,
  ObjetoMessier,
  ObjetoNgcIcCurado,
  SubpanelExplorar,
} from '../../types/astronomy';
import { extraerIdsMessierObservados } from '../../utils/astronomia/maratonMessier';
import {
  MAX_OBJETIVOS_LOTE_EXPLORAR,
  construirContextoObservabilidadReal,
  cumpleFiltroObservabilidad,
  evaluarObservabilidadCatalogo,
  seleccionarLoteObservabilidad,
} from '../../utils/astronomia/observabilidadReal';
import {
  calcularResumenProgresoNgcIc,
  filtrarCatalogoNgcIc,
  formatearEtiquetaTipoNgcIc,
  normalizarIdNgcIc,
} from '../../utils/astronomia/progresoNgcIc';
import { obtenerConfiguracionSeccion } from '../../utils/navegacion';
import { BarraFiltrosCatalogo } from '../BarraFiltrosCatalogo';
import { BuscadorAstrosCombobox } from '../BuscadorAstrosCombobox';
import { ResumenProgresoNgcIcPanel } from '../cuaderno/ResumenProgresoNgcIcPanel';
import {
  BarraObservabilidadCatalogo,
  InsigniaObservabilidadObjeto,
} from '../explorar/BarraObservabilidadCatalogo';
import { EventsPanel } from '../EventsPanel';
import { CargadorDiferido } from '../ui/CargadorDiferido';
import { RejillaEscalonada } from '../ui/RejillaEscalonada';
import { TodayHighlightsWidget } from '../widgets/TodayHighlightsWidget';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

const PlanificadorSesionModal = lazy(() =>
  import('../PlanificadorSesionModal').then((modulo) => ({
    default: modulo.PlanificadorSesionModal,
  }))
);
const HojaCampoModal = lazy(() => import('../planificador/HojaCampoModal'));
const StarChartTab = lazy(() =>
  import('../star-chart/StarChartTab').then((modulo) => ({ default: modulo.StarChartTab }))
);

function construirEntradaPlanMessier(obj: Pick<
  ObjetoMessier,
  'id' | 'nombreComun' | 'nombreNGC' | 'magnitud' | 'constelacionIAU' | 'raHoras' | 'decGrados'
>): EntradaObjetivoSesion {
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

type PestanaCatalogo = 'messier' | 'ngc_ic' | 'estrellas' | 'constelaciones';

const TAMANO_PAGINA_CATALOGO = 40;

/**
 * Sección Explorar (`seccionActiva === 'explorar'`):
 * Rejilla panorámica de 12 columnas con buscador global, catálogos (Estrellas,
 * Messier /110, Constelaciones), Destacados de Hoy, Planificador de Sesión Nocturna
 * (con exportación .MD y PDF) y acceso integrado a la Carta Astronómica.
 */
export function SeccionExplorar() {
  const {
    coordinates,
    ubicacion,
    bortleActual,
    lunarData,
    datosLunares,
    perfilHorizonte,
    resumenPerfilHorizonte,
    resumenTrenOpticoActivo,
    tema,
    claveDiaCivil,
    subpanelExplorar,
    setSubpanelExplorar,
    irACieloConAstro,
    irASimuladorTelescopio,
    seleccionarAstro,
    abrirCuadernoConContexto,
    filtrosCatalogo,
    actualizarFiltrosCatalogo,
    resetearFiltrosCatalogo,
    preferencias,
    messier,
    estrellas,
    constelaciones,
    totalMessierSobreHorizonte,
    magnitudLimiteEfectiva,
    destacadosHoy,
    cargandoDestacados,
    errorDestacados,
    destacadosActualizadosEn,
    recargarDestacados,
    eventos,
    abrirContadorMeteoros,
    idsEnSesion,
    totalObjetivosSesion,
    anadirObjetivosAlPlan,
    hojaCampoAbierta,
    abrirHojaCampo,
    cerrarHojaCampo,
  } = useObservatorio();

  const { estaObservado, registros } = useCuadernoObservacion();
  const [pestanaCatalogo, setPestanaCatalogo] = useState<PestanaCatalogo>('messier');
  const [filtroEstadoNgcIc, setFiltroEstadoNgcIc] =
    useState<FiltroEstadoCatalogoNgcIc>('todos');
  const [filtroPrefijoNgcIc, setFiltroPrefijoNgcIc] =
    useState<FiltroPrefijoNgcIc>('todos');
  const [filtroConstelacionNgcIc, setFiltroConstelacionNgcIc] = useState<string>('');
  const [textoBusquedaNgcIc, setTextoBusquedaNgcIc] = useState<string>('');
  const [filtroObservabilidad, setFiltroObservabilidad] =
    useState<FiltroObservabilidadCatalogo>('todos');
  const [cartaAbierta, setCartaAbierta] = useState(false);
  const [mensajeEstadoPuente, setMensajeEstadoPuente] = useState<string | null>(null);
  const timeoutPuenteRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idPanelExplorar = useId();

  useEffect(() => {
    return () => {
      if (timeoutPuenteRef.current !== null) {
        globalThis.clearTimeout(timeoutPuenteRef.current);
        timeoutPuenteRef.current = null;
      }
    };
  }, []);

  const mostrarMensajePuente = useCallback((mensaje: string) => {
    setMensajeEstadoPuente(mensaje);
    if (timeoutPuenteRef.current !== null) {
      globalThis.clearTimeout(timeoutPuenteRef.current);
    }
    timeoutPuenteRef.current = globalThis.setTimeout(() => {
      setMensajeEstadoPuente(null);
      timeoutPuenteRef.current = null;
    }, 5000);
  }, []);

  // Anclada a lunarData (fechaMediodiaCivil / claveDiaCivil) para evitar recálculos durante Time-Lapse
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
          timezone: coordinates.timezone,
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
      coordinates.timezone,
      bortleActual,
      iluminacionLunarPaso5,
      aperturaMaletinActivaMm,
      nombreMaletinActivo,
      resumenTrenOpticoActivo,
      perfilHorizonte,
    ]
  );

  const resumenObservabilidadMessier = useMemo(() => {
    if (subpanelExplorar !== 'catalogo' || pestanaCatalogo !== 'messier') {
      return null;
    }
    return evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER,
      contexto: contextoObservabilidad,
      perfilHorizonte,
    });
  }, [subpanelExplorar, pestanaCatalogo, contextoObservabilidad, perfilHorizonte]);

  const resumenObservabilidadNgcIc = useMemo(() => {
    if (subpanelExplorar !== 'catalogo' || pestanaCatalogo !== 'ngc_ic') {
      return null;
    }
    return evaluarObservabilidadCatalogo({
      catalogo: 'ngc_ic',
      objetos: CATALOGO_NGC_IC_CURADO,
      contexto: contextoObservabilidad,
      perfilHorizonte,
    });
  }, [subpanelExplorar, pestanaCatalogo, contextoObservabilidad, perfilHorizonte]);

  const totalMessierObservados = useMemo(
    () => extraerIdsMessierObservados(registros).size,
    [registros]
  );

  const resumenNgcIc = useMemo(
    () => calcularResumenProgresoNgcIc(registros, claveDiaCivil),
    [registros, claveDiaCivil]
  );

  const idsNgcIcObservados = useMemo(
    () => new Set(resumenNgcIc.idsObservados),
    [resumenNgcIc.idsObservados]
  );

  const hayFiltrosNgcIcActivos =
    filtroEstadoNgcIc !== 'todos' ||
    filtroPrefijoNgcIc !== 'todos' ||
    filtroConstelacionNgcIc.trim().length > 0 ||
    textoBusquedaNgcIc.trim().length > 0;

  const limpiarFiltrosNgcIc = () => {
    setFiltroEstadoNgcIc('todos');
    setFiltroPrefijoNgcIc('todos');
    setFiltroConstelacionNgcIc('');
    setTextoBusquedaNgcIc('');
  };

  const opcionesSubpanel = useMemo<readonly OpcionSubpanel<SubpanelExplorar>[]>(
    () => [
      { id: 'destacados', etiqueta: 'Destacados', Icono: Sparkles },
      { id: 'catalogo', etiqueta: 'Catálogos', Icono: Layers },
      {
        id: 'planificador',
        etiqueta: 'Planificador',
        Icono: ClipboardList,
        insignia: totalObjetivosSesion > 0 ? totalObjetivosSesion : null,
      },
    ],
    [totalObjetivosSesion]
  );

  const clavePaginacionCatalogo = `${pestanaCatalogo}|${filtrosCatalogo.tipo}|${filtrosCatalogo.instrumento}|${String(filtrosCatalogo.soloPorEncimaHorizonte)}|${filtroEstadoNgcIc}|${filtroPrefijoNgcIc}|${filtroConstelacionNgcIc}|${textoBusquedaNgcIc}|${filtroObservabilidad}`;
  const [paginacionCatalogo, setPaginacionCatalogo] = useState<{
    clave: string;
    limite: number;
  }>({
    clave: clavePaginacionCatalogo,
    limite: TAMANO_PAGINA_CATALOGO,
  });

  const limiteVisible =
    paginacionCatalogo.clave === clavePaginacionCatalogo
      ? paginacionCatalogo.limite
      : TAMANO_PAGINA_CATALOGO;

  const estrellasOrdenadas = useMemo(
    () => [...estrellas].sort((a, b) => a.magnitud - b.magnitud),
    [estrellas]
  );

  const messierOrdenados = useMemo(
    () => [...messier].sort((a, b) => b.altitud - a.altitud),
    [messier]
  );

  const messierConObservabilidad = useMemo(() => {
    if (filtroObservabilidad === 'todos' || !resumenObservabilidadMessier) {
      return messierOrdenados;
    }
    return messierOrdenados.filter((obj) =>
      cumpleFiltroObservabilidad(
        resumenObservabilidadMessier.evaluacionesPorId[obj.id],
        filtroObservabilidad
      )
    );
  }, [messierOrdenados, filtroObservabilidad, resumenObservabilidadMessier]);

  const constelacionesOrdenadas = useMemo(
    () => [...constelaciones].sort((a, b) => b.centroAltitud - a.centroAltitud),
    [constelaciones]
  );

  const ngcIcFiltrados = useMemo(
    () =>
      filtrarCatalogoNgcIc(CATALOGO_NGC_IC_CURADO, idsNgcIcObservados, {
        estado: filtroEstadoNgcIc,
        prefijo: filtroPrefijoNgcIc,
        constelacion: filtroConstelacionNgcIc,
        textoBusqueda: textoBusquedaNgcIc,
      }),
    [
      idsNgcIcObservados,
      filtroEstadoNgcIc,
      filtroPrefijoNgcIc,
      filtroConstelacionNgcIc,
      textoBusquedaNgcIc,
    ]
  );

  const ngcIcConObservabilidad = useMemo(() => {
    if (filtroObservabilidad === 'todos' || !resumenObservabilidadNgcIc) {
      return ngcIcFiltrados;
    }
    return ngcIcFiltrados.filter((obj) =>
      cumpleFiltroObservabilidad(
        resumenObservabilidadNgcIc.evaluacionesPorId[obj.id],
        filtroObservabilidad
      )
    );
  }, [ngcIcFiltrados, filtroObservabilidad, resumenObservabilidadNgcIc]);

  // Lote Messier anclado exclusivamente a resumenObservabilidadMessier (claveDiaCivil) + filtros de catálogo (nunca al tick de Time-Lapse)
  const loteIdsMessier = useMemo(() => {
    if (!resumenObservabilidadMessier) return [];
    const idsFiltrados = CATALOGO_MESSIER.filter((obj) => {
      if (!coincideFiltroTipoMessier(obj.tipo, filtrosCatalogo.tipo)) {
        return false;
      }
      if (!esCompatibleConInstrumento(obj.instrumentoMinimo, filtrosCatalogo.instrumento)) {
        return false;
      }
      return cumpleFiltroObservabilidad(
        resumenObservabilidadMessier.evaluacionesPorId[obj.id],
        filtroObservabilidad
      );
    }).map((obj) => obj.id);

    return seleccionarLoteObservabilidad(
      idsFiltrados,
      resumenObservabilidadMessier.evaluacionesPorId,
      {
        maximoObjetivos: MAX_OBJETIVOS_LOTE_EXPLORAR,
        soloObservablesHoy: true,
      }
    );
  }, [
    resumenObservabilidadMessier,
    filtrosCatalogo.tipo,
    filtrosCatalogo.instrumento,
    filtroObservabilidad,
  ]);

  // Lote NGC/IC anclado exclusivamente a resumenObservabilidadNgcIc (claveDiaCivil) + filtros activos
  const loteIdsNgcIc = useMemo(() => {
    if (!resumenObservabilidadNgcIc) return [];
    return seleccionarLoteObservabilidad(
      ngcIcConObservabilidad.map((obj) => obj.id),
      resumenObservabilidadNgcIc.evaluacionesPorId,
      {
        maximoObjetivos: MAX_OBJETIVOS_LOTE_EXPLORAR,
        soloObservablesHoy: true,
      }
    );
  }, [resumenObservabilidadNgcIc, ngcIcConObservabilidad]);

  const manejarEnviarLoteMessier = useCallback(() => {
    const entradas: EntradaObjetivoSesion[] = [];
    for (const id of loteIdsMessier) {
      const obj = CATALOGO_MESSIER.find((m) => m.id === id);
      if (obj) entradas.push(construirEntradaPlanMessier(obj));
    }
    const resultado = anadirObjetivosAlPlan(entradas);
    mostrarMensajePuente(resultado.mensajeEstado);
  }, [loteIdsMessier, anadirObjetivosAlPlan, mostrarMensajePuente]);

  const manejarEnviarLoteNgcIc = useCallback(() => {
    const entradas: EntradaObjetivoSesion[] = [];
    for (const id of loteIdsNgcIc) {
      const obj = obtenerObjetoNgcIcPorId(id);
      if (obj) entradas.push(construirEntradaPlanNgcIc(obj));
    }
    const resultado = anadirObjetivosAlPlan(entradas);
    mostrarMensajePuente(resultado.mensajeEstado);
  }, [loteIdsNgcIc, anadirObjetivosAlPlan, mostrarMensajePuente]);

  const manejarAbrirHojaCampoDesdeCatalogo = useCallback(
    (catalogo: 'messier' | 'ngc_ic') => {
      const idsLote = catalogo === 'messier' ? loteIdsMessier : loteIdsNgcIc;
      if (idsLote.length > 0) {
        const entradas: EntradaObjetivoSesion[] = [];
        for (const id of idsLote) {
          if (catalogo === 'messier') {
            const obj = CATALOGO_MESSIER.find((m) => m.id === id);
            if (obj) entradas.push(construirEntradaPlanMessier(obj));
          } else {
            const obj = obtenerObjetoNgcIcPorId(id);
            if (obj) entradas.push(construirEntradaPlanNgcIc(obj));
          }
        }
        const resultado = anadirObjetivosAlPlan(entradas);
        mostrarMensajePuente(resultado.mensajeEstado);
      } else if (totalObjetivosSesion <= 0) {
        mostrarMensajePuente('No hay objetivos observables para preparar la hoja de campo.');
        return;
      }
      abrirHojaCampo();
    },
    [
      loteIdsMessier,
      loteIdsNgcIc,
      anadirObjetivosAlPlan,
      totalObjetivosSesion,
      mostrarMensajePuente,
      abrirHojaCampo,
    ]
  );

  const manejarPlanificarMessierIndividual = useCallback(
    (obj: Pick<
      ObjetoMessier,
      'id' | 'nombreComun' | 'nombreNGC' | 'magnitud' | 'constelacionIAU' | 'raHoras' | 'decGrados'
    >) => {
      const resultado = anadirObjetivosAlPlan([construirEntradaPlanMessier(obj)]);
      mostrarMensajePuente(resultado.mensajeEstado);
    },
    [anadirObjetivosAlPlan, mostrarMensajePuente]
  );

  const manejarPlanificarNgcIcIndividual = useCallback(
    (obj: ObjetoNgcIcCurado) => {
      const resultado = anadirObjetivosAlPlan([construirEntradaPlanNgcIc(obj)]);
      mostrarMensajePuente(resultado.mensajeEstado);
    },
    [anadirObjetivosAlPlan, mostrarMensajePuente]
  );

  const estrellasMostradas = useMemo(
    () => estrellasOrdenadas.slice(0, limiteVisible),
    [estrellasOrdenadas, limiteVisible]
  );

  const messierMostrados = useMemo(
    () => messierConObservabilidad.slice(0, limiteVisible),
    [messierConObservabilidad, limiteVisible]
  );

  const constelacionesMostradas = useMemo(
    () => constelacionesOrdenadas.slice(0, limiteVisible),
    [constelacionesOrdenadas, limiteVisible]
  );

  const ngcIcMostrados = useMemo(
    () => ngcIcConObservabilidad.slice(0, limiteVisible),
    [ngcIcConObservabilidad, limiteVisible]
  );

  const totalOrdenados =
    pestanaCatalogo === 'messier'
      ? messierConObservabilidad.length
      : pestanaCatalogo === 'ngc_ic'
        ? ngcIcConObservabilidad.length
        : pestanaCatalogo === 'estrellas'
          ? estrellasOrdenadas.length
          : constelacionesOrdenadas.length;

  const cantidadMostrada =
    pestanaCatalogo === 'messier'
      ? messierMostrados.length
      : pestanaCatalogo === 'ngc_ic'
        ? ngcIcMostrados.length
        : pestanaCatalogo === 'estrellas'
          ? estrellasMostradas.length
          : constelacionesMostradas.length;

  const restantesCatalogo = Math.max(0, totalOrdenados - cantidadMostrada);
  const incrementoSiguiente = Math.min(TAMANO_PAGINA_CATALOGO, restantesCatalogo);

  const mostrarMasElementos = () => {
    setPaginacionCatalogo({
      clave: clavePaginacionCatalogo,
      limite: limiteVisible + TAMANO_PAGINA_CATALOGO,
    });
  };

  const obtenerClaseInsigniaHorizonte = (sobreHorizonte: boolean): string => {
    if (tema === 'rojo') {
      return sobreHorizonte
        ? 'border-red-500/80 bg-red-950/60 text-red-400'
        : 'border-red-900/70 bg-black text-red-600';
    }
    if (tema === 'claro') {
      return sobreHorizonte
        ? 'border-emerald-700/40 bg-emerald-50 text-emerald-800'
        : 'border-slate-300 bg-slate-100 text-slate-600';
    }
    return sobreHorizonte
      ? 'border-emerald-400/40 bg-emerald-500/12 text-emerald-300'
      : 'border-slate-600/50 bg-slate-800/50 text-slate-400';
  };

  const obtenerClaseBadgeEstadoNgcIc = (observado: boolean): string => {
    if (tema === 'rojo') {
      return observado
        ? 'border-red-500 bg-red-950/70 text-red-400'
        : 'border-red-900/70 bg-black text-red-600';
    }
    if (tema === 'claro') {
      return observado
        ? 'border-sky-600/40 bg-sky-50 text-sky-900'
        : 'border-slate-300 bg-slate-100 text-slate-600';
    }
    return observado
      ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
      : 'border-slate-600/50 bg-slate-800/50 text-slate-400';
  };

  const obtenerClaseBotonPlanificarFila = (enPlan: boolean): string => {
    if (tema === 'rojo') {
      return enPlan
        ? 'border-red-500 bg-red-950/70 text-red-400 hover:bg-red-950'
        : 'border-red-800 bg-black text-red-400 hover:border-red-500 hover:bg-red-950/50';
    }
    if (tema === 'claro') {
      return enPlan
        ? 'border-emerald-700/45 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
        : 'border-slate-300 bg-white text-slate-800 hover:border-sky-600 hover:bg-slate-50';
    }
    return enPlan
      ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/20'
      : 'border-slate-700 bg-slate-900/75 text-slate-100 hover:border-cyan-400/50 hover:bg-slate-800';
  };

  const infoSeccion = obtenerConfiguracionSeccion('explorar');

  if (cartaAbierta) {
    return (
      <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
        <header className="cabecera-seccion-limpia shrink-0">
          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--texto-principal)]">
            Carta Astronómica
          </h1>
          <p className="text-xs text-[var(--texto-secundario)]">
            Planisferio cenital sincronizado con {ubicacion.nombre}
          </p>
        </header>
        <div className="panel-observatorio borde-fino rounded-2xl p-2.5 sm:p-3 shrink-0 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCartaAbierta(false)}
            className="inline-flex items-center gap-1.5 min-h-11 lg:min-h-8 px-3 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)] text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Volver a Explorar
          </button>
          <span className="text-xs text-[var(--texto-secundario)] font-mono">
            {coordinates.timezone}
          </span>
        </div>

        <div className="flex-1 min-h-0 lg:overflow-y-auto pr-0.5">
          <Suspense fallback={<CargadorDiferido etiqueta="Cargando Carta Astronómica…" />}>
            <StarChartTab claseTarjeta="panel-observatorio borde-fino" />
          </Suspense>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <header className="cabecera-seccion-limpia shrink-0">
        <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--texto-principal)]">
          {infoSeccion.etiqueta}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--texto-secundario)]">
          {infoSeccion.descripcionCorta}
        </p>
      </header>

      {/* Cabecera de control de Explorar */}
      <div className="panel-observatorio borde-fino rounded-2xl p-2.5 sm:p-3 shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-auto sm:min-w-[320px]">
          <SelectorSubpanel
            etiquetaAria="Subpaneles de Explorar"
            opciones={opcionesSubpanel}
            activo={subpanelExplorar}
            onCambiar={setSubpanelExplorar}
            idPanelDestino={idPanelExplorar}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
          <BuscadorAstrosCombobox />
          <button
            type="button"
            onClick={() => setCartaAbierta(true)}
            className="inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-9 px-3 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none"
          >
            <IconoMapa className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            Carta Astronómica
          </button>
        </div>
      </div>

      {/* Rejilla panorámica de 12 columnas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Columna principal (8 cols): Destacados, Catálogos o Planificador */}
        <section
          id={idPanelExplorar}
          role="tabpanel"
          aria-label={
            subpanelExplorar === 'destacados'
              ? 'Destacados astronómicos de hoy'
              : subpanelExplorar === 'catalogo'
                ? 'Catálogos celestes filtrables'
                : 'Planificador de sesión nocturna'
          }
          className="lg:col-span-8 flex flex-col min-h-0"
        >
          {subpanelExplorar === 'destacados' && (
            <div className="flex-1 min-h-0 lg:overflow-y-auto space-y-4 pr-0.5">
              <TodayHighlightsWidget
                items={destacadosHoy}
                isLoading={cargandoDestacados}
                error={errorDestacados}
                lastUpdated={destacadosActualizadosEn}
                timezone={coordinates.timezone}
                locationName={coordinates.name}
                tema={tema}
                claseTarjeta="panel-observatorio borde-fino"
                compacto
                onRetry={recargarDestacados}
                onSelectTimestamp={(fechaObjetivo) => {
                  irACieloConAstro(undefined, fechaObjetivo);
                }}
              />

              <EventsPanel
                eventos={eventos}
                tema={tema}
                claseTarjeta="panel-observatorio borde-fino"
                timezone={coordinates.timezone}
                onSeleccionarFecha={(fechaEvento) => {
                  irACieloConAstro(undefined, fechaEvento);
                }}
                onContarMeteoros={(lluviaId) => abrirContadorMeteoros(lluviaId)}
              />
            </div>
          )}

          {subpanelExplorar === 'catalogo' && (
            <div className="panel-observatorio borde-fino rounded-2xl p-4 sm:p-5 flex-1 min-h-0 flex flex-col gap-4 overflow-hidden">
              <div className="shrink-0 space-y-3.5 pb-3.5 border-b border-[var(--borde-sutil)]">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div
                    role="group"
                    aria-label="Seleccionar catálogo astronómico"
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    {(
                      [
                        {
                          id: 'messier' as const,
                          etiqueta: `Messier (${messierConObservabilidad.length}/110)`,
                        },
                        {
                          id: 'ngc_ic' as const,
                          etiqueta: `NGC/IC (${ngcIcConObservabilidad.length}/${resumenNgcIc.totalCatalogo})`,
                        },
                        {
                          id: 'estrellas' as const,
                          etiqueta: `Estrellas (${estrellas.length})`,
                        },
                        {
                          id: 'constelaciones' as const,
                          etiqueta: `Constelaciones (${constelaciones.length})`,
                        },
                      ] as const
                    ).map(({ id, etiqueta }) => {
                      const activa = pestanaCatalogo === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={activa}
                          onClick={() => setPestanaCatalogo(id)}
                          className={`dato-tabular min-h-11 sm:min-h-8 px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${
                            activa
                              ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] font-semibold'
                              : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]'
                          }`}
                        >
                          {etiqueta}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[var(--texto-secundario)]">
                    <span className="dato-tabular">
                      Mostrando {cantidadMostrada} de {totalOrdenados}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="dato-tabular">
                      {pestanaCatalogo === 'ngc_ic'
                        ? `Observados: ${resumenNgcIc.observadosTotal}/${resumenNgcIc.totalCatalogo} NGC/IC`
                        : `Observados: ${totalMessierObservados}/110 Messier`}
                    </span>
                  </div>
                </div>

                {pestanaCatalogo === 'messier' && (
                  <>
                    {resumenObservabilidadMessier && (
                      <BarraObservabilidadCatalogo
                        resumen={resumenObservabilidadMessier}
                        filtroActivo={filtroObservabilidad}
                        onCambiarFiltro={setFiltroObservabilidad}
                        tema={tema}
                        porcentajeCieloObstruido={resumenPerfilHorizonte.porcentajeCieloObstruido}
                        onIrAMaletinOptico={irASimuladorTelescopio}
                        cantidadLoteSeleccionable={loteIdsMessier.length}
                        totalObjetivosEnPlan={totalObjetivosSesion}
                        onEnviarLoteAlPlan={manejarEnviarLoteMessier}
                        onAbrirHojaCampo={() => manejarAbrirHojaCampoDesdeCatalogo('messier')}
                        mensajeEstadoPuente={mensajeEstadoPuente}
                      />
                    )}
                    <BarraFiltrosCatalogo
                      filtros={filtrosCatalogo}
                      onCambiarFiltros={actualizarFiltrosCatalogo}
                      onResetearFiltros={resetearFiltrosCatalogo}
                      tema={tema}
                      totalMessierFiltrados={messier.length}
                      totalMessierSobreHorizonte={totalMessierSobreHorizonte}
                      magnitudLimiteEfectiva={magnitudLimiteEfectiva}
                      capaMessierActiva={preferencias.capas.messier}
                    />
                  </>
                )}

                {pestanaCatalogo === 'ngc_ic' && (
                  <>
                    {resumenObservabilidadNgcIc && (
                      <BarraObservabilidadCatalogo
                        resumen={resumenObservabilidadNgcIc}
                        filtroActivo={filtroObservabilidad}
                        onCambiarFiltro={setFiltroObservabilidad}
                        tema={tema}
                        porcentajeCieloObstruido={resumenPerfilHorizonte.porcentajeCieloObstruido}
                        onIrAMaletinOptico={irASimuladorTelescopio}
                        cantidadLoteSeleccionable={loteIdsNgcIc.length}
                        totalObjetivosEnPlan={totalObjetivosSesion}
                        onEnviarLoteAlPlan={manejarEnviarLoteNgcIc}
                        onAbrirHojaCampo={() => manejarAbrirHojaCampoDesdeCatalogo('ngc_ic')}
                        mensajeEstadoPuente={mensajeEstadoPuente}
                      />
                    )}
                    <ResumenProgresoNgcIcPanel
                      resumen={resumenNgcIc}
                      tema={tema}
                      variante="barra"
                      filtroEstado={filtroEstadoNgcIc}
                      onCambiarFiltroEstado={setFiltroEstadoNgcIc}
                      filtroPrefijo={filtroPrefijoNgcIc}
                      onCambiarFiltroPrefijo={setFiltroPrefijoNgcIc}
                      filtroConstelacion={filtroConstelacionNgcIc}
                      onCambiarFiltroConstelacion={setFiltroConstelacionNgcIc}
                      textoBusqueda={textoBusquedaNgcIc}
                      onCambiarTextoBusqueda={setTextoBusquedaNgcIc}
                      onLimpiarFiltros={limpiarFiltrosNgcIc}
                      hayFiltrosActivos={hayFiltrosNgcIcActivos}
                    />
                  </>
                )}
              </div>

              <RejillaEscalonada
                key={pestanaCatalogo}
                como="ul"
                pasoMs={40}
                maximoMs={280}
                moduloIndice={12}
                inmediata
                className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1"
              >
                {pestanaCatalogo === 'messier' && messierConObservabilidad.length === 0 && (
                  <li
                    role="status"
                    aria-live="polite"
                    className="superficie-elevada borde-fino rounded-xl p-6 text-center space-y-3"
                  >
                    <p className="text-xs sm:text-sm text-[var(--texto-secundario)]">
                      No hay objetos Messier que coincidan con el filtro de observabilidad y los criterios actuales.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {filtroObservabilidad !== 'todos' && (
                        <button
                          type="button"
                          onClick={() => setFiltroObservabilidad('todos')}
                          className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Mostrar todos
                        </button>
                      )}
                    </div>
                  </li>
                )}

                {pestanaCatalogo === 'messier' &&
                  messierMostrados.map((obj) => {
                    const observado = estaObservado(obj.id);
                    const enPlan = idsEnSesion.has(`messier-${obj.id}`);
                    const sobreHorizonte = obj.altitud >= 0;
                    const evaluacionObs =
                      resumenObservabilidadMessier?.evaluacionesPorId[obj.id];
                    const titulo = obj.nombreComun
                      ? `${obj.id} · ${obj.nombreComun}`
                      : `${obj.id} · ${obj.nombreNGC}`;
                    return (
                      <li
                        key={obj.id}
                        className="superficie-elevada rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-semibold text-sm text-[var(--texto-principal)] truncate">
                              {titulo}
                            </span>
                            <span className="dato-tabular font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/70 text-[var(--texto-principal)]">
                              Mag {obj.magnitud.toFixed(1)}
                            </span>
                            <span
                              className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaHorizonte(sobreHorizonte)}`}
                            >
                              {sobreHorizonte
                                ? `Sobre horizonte · ${obj.altitud.toFixed(0)}°`
                                : `Bajo horizonte · ${obj.altitud.toFixed(0)}°`}
                            </span>
                            {evaluacionObs && (
                              <InsigniaObservabilidadObjeto
                                evaluacion={evaluacionObs}
                                tema={tema}
                              />
                            )}
                            {observado && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                                <Check className="w-3 h-3" aria-hidden="true" />
                                Observado
                              </span>
                            )}
                          </div>
                          <p className="dato-tabular text-[11px] font-mono text-[var(--texto-secundario)]">
                            {obj.tipo} · {obtenerNombreConstelacionIAU(obj.constelacionIAU)} · Alt{' '}
                            {obj.altitud.toFixed(0)}°
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => manejarPlanificarMessierIndividual(obj)}
                            aria-pressed={enPlan}
                            aria-label={
                              enPlan
                                ? `Planificar ${titulo} (ya en el plan)`
                                : `Planificar ${titulo}`
                            }
                            className={`inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)] ${obtenerClaseBotonPlanificarFila(
                              enPlan
                            )}`}
                          >
                            {enPlan ? (
                              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{enPlan ? 'En plan' : 'Planificar'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => seleccionarAstro(obj.id)}
                            aria-label={`Ver ficha técnica de ${titulo}`}
                            className="boton-hud inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium text-[var(--texto-principal)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                          >
                            <FileText className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                            Ficha
                          </button>
                          <button
                            type="button"
                            onClick={() => irACieloConAstro(obj.id)}
                            aria-label={`Ver ${titulo} en el mapa celeste`}
                            className="inline-flex items-center gap-1 min-h-11 sm:min-h-8 px-3 rounded-lg border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                          >
                            Ver en mapa
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}

                {pestanaCatalogo === 'ngc_ic' && ngcIcConObservabilidad.length === 0 && (
                  <li
                    role="status"
                    aria-live="polite"
                    className="superficie-elevada borde-fino rounded-xl p-6 text-center space-y-3"
                  >
                    <p className="text-xs sm:text-sm text-[var(--texto-secundario)]">
                      No hay objetos NGC/IC que coincidan con los filtros seleccionados.
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      {filtroObservabilidad !== 'todos' && (
                        <button
                          type="button"
                          onClick={() => setFiltroObservabilidad('todos')}
                          className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Mostrar todos
                        </button>
                      )}
                      {hayFiltrosNgcIcActivos && (
                        <button
                          type="button"
                          onClick={limpiarFiltrosNgcIc}
                          className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border border-[var(--borde-sutil)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)] text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          Limpiar filtros
                        </button>
                      )}
                    </div>
                  </li>
                )}

                {pestanaCatalogo === 'ngc_ic' &&
                  ngcIcMostrados.map((obj) => {
                    const idCanonico =
                      normalizarIdNgcIc(obj.designacion) ?? obj.designacion;
                    const observado = idsNgcIcObservados.has(idCanonico);
                    const enPlan = idsEnSesion.has(`ngc_ic-${obj.id}`);
                    const evaluacionObs =
                      resumenObservabilidadNgcIc?.evaluacionesPorId[obj.id];
                    const titulo = `${obj.designacion} · ${obj.nombreComun}`;
                    const nombreConstelacion = obtenerNombreConstelacionIAU(obj.constelacion);

                    return (
                      <li
                        key={obj.id}
                        className="superficie-elevada rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="font-display font-semibold text-sm text-[var(--texto-principal)] truncate">
                              {titulo}
                            </span>
                            <span className="dato-tabular font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/70 text-[var(--texto-principal)]">
                              Mag {obj.magnitud.toFixed(1)}
                            </span>
                            {obj.caldwell && (
                              <span className="dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] text-[var(--texto-secundario)]">
                                {obj.caldwell}
                              </span>
                            )}
                            {evaluacionObs && (
                              <InsigniaObservabilidadObjeto
                                evaluacion={evaluacionObs}
                                tema={tema}
                              />
                            )}
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseBadgeEstadoNgcIc(
                                observado
                              )}`}
                            >
                              {observado && <Check className="w-3 h-3" aria-hidden="true" />}
                              {observado ? 'Observado' : 'Pendiente'}
                            </span>
                          </div>
                          <p className="dato-tabular text-[11px] font-mono text-[var(--texto-secundario)]">
                            {formatearEtiquetaTipoNgcIc(obj.tipo)} · {nombreConstelacion} (
                            {obj.constelacion}) · {obj.tamanoArcmin}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => manejarPlanificarNgcIcIndividual(obj)}
                            aria-pressed={enPlan}
                            aria-label={
                              enPlan
                                ? `Planificar ${titulo} (ya en el plan)`
                                : `Planificar ${titulo}`
                            }
                            className={`inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)] ${obtenerClaseBotonPlanificarFila(
                              enPlan
                            )}`}
                          >
                            {enPlan ? (
                              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{enPlan ? 'En plan' : 'Planificar'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              abrirCuadernoConContexto({
                                astroId: obj.designacion,
                                nombreAstro: titulo,
                              })
                            }
                            aria-label={`Anotar observación de ${titulo} en el cuaderno`}
                            className="boton-hud inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium text-[var(--texto-principal)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                          >
                            <Plus className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                            Anotar
                          </button>

                          {observado && (
                            <button
                              type="button"
                              onClick={() =>
                                abrirCuadernoConContexto({
                                  filtroTextoInicial: obj.designacion,
                                })
                              }
                              aria-label={`Ver registros de ${titulo} en el cuaderno`}
                              className="inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 px-3 rounded-lg border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                            >
                              <BookText className="w-3.5 h-3.5" aria-hidden="true" />
                              Ver en Cuaderno
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => irACieloConAstro(obj.constelacion)}
                            aria-label={`Ver constelación de ${titulo} en el mapa celeste`}
                            className="inline-flex items-center gap-1 min-h-11 sm:min-h-8 px-3 rounded-lg border border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)] text-xs font-medium cursor-pointer transition-colors duration-200 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                          >
                            Ver en mapa
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}

                {pestanaCatalogo === 'estrellas' &&
                  estrellasMostradas.map((est) => {
                    const sobreHorizonte = est.altitud >= 0;
                    const titulo = est.nombre ? `${est.nombre} (${est.id})` : est.id;
                    return (
                      <li
                        key={est.id}
                        className="superficie-elevada rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-semibold text-sm text-[var(--texto-principal)] flex items-center gap-1.5 truncate">
                              <Star
                                className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]"
                                aria-hidden="true"
                              />
                              {titulo}
                            </span>
                            <span className="dato-tabular font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/70 text-[var(--texto-principal)]">
                              Mag {est.magnitud.toFixed(2)}
                            </span>
                            <span
                              className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaHorizonte(sobreHorizonte)}`}
                            >
                              {sobreHorizonte
                                ? `Sobre horizonte · ${est.altitud.toFixed(0)}°`
                                : `Bajo horizonte · ${est.altitud.toFixed(0)}°`}
                            </span>
                          </div>
                          <p className="dato-tabular text-[11px] font-mono text-[var(--texto-secundario)]">
                            Alt {est.altitud.toFixed(0)}° · Az {est.acimut.toFixed(0)}°
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => seleccionarAstro(est.id)}
                            aria-label={`Ver ficha técnica de ${titulo}`}
                            className="boton-hud inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium text-[var(--texto-principal)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                          >
                            <FileText className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                            Ficha
                          </button>
                          <button
                            type="button"
                            onClick={() => irACieloConAstro(est.id)}
                            aria-label={`Ver ${titulo} en el mapa celeste`}
                            className="inline-flex items-center gap-1 min-h-11 sm:min-h-8 px-3 rounded-lg border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                          >
                            Ver en mapa
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}

                {pestanaCatalogo === 'constelaciones' &&
                  constelacionesMostradas.map((constelacion) => {
                    const sobreHorizonte = constelacion.centroAltitud >= 0;
                    return (
                      <li
                        key={constelacion.codigo}
                        className="superficie-elevada rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display font-semibold text-sm text-[var(--texto-principal)] truncate">
                              {constelacion.nombreEs} ({constelacion.codigo})
                            </span>
                            <span
                              className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaHorizonte(sobreHorizonte)}`}
                            >
                              {sobreHorizonte
                                ? `Sobre horizonte · ${constelacion.centroAltitud.toFixed(0)}°`
                                : `Bajo horizonte · ${constelacion.centroAltitud.toFixed(0)}°`}
                            </span>
                          </div>
                          <p className="dato-tabular text-[11px] font-mono text-[var(--texto-secundario)]">
                            {constelacion.nombreLatin} · {constelacion.estacion} · Centro Alt{' '}
                            {constelacion.centroAltitud.toFixed(0)}°
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => seleccionarAstro(constelacion.codigo)}
                            aria-label={`Ver ficha técnica de ${constelacion.nombreEs}`}
                            className="boton-hud inline-flex items-center gap-1.5 min-h-11 sm:min-h-8 px-3 rounded-lg text-xs font-medium text-[var(--texto-principal)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                          >
                            <FileText className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                            Ficha
                          </button>
                          <button
                            type="button"
                            onClick={() => irACieloConAstro(constelacion.codigo)}
                            aria-label={`Ver ${constelacion.nombreEs} en el mapa celeste`}
                            className="inline-flex items-center gap-1 min-h-11 sm:min-h-8 px-3 rounded-lg border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                          >
                            Ver en mapa
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}

                {restantesCatalogo > 0 && (
                  <li className="pt-1 flex justify-center">
                    <button
                      type="button"
                      onClick={mostrarMasElementos}
                      aria-label={`Mostrar ${incrementoSiguiente} elementos más del catálogo`}
                      className="inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-9 px-4 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--borde-activo)]"
                    >
                      Mostrar más (+{incrementoSiguiente})
                    </button>
                  </li>
                )}
              </RejillaEscalonada>
            </div>
          )}

          {subpanelExplorar === 'planificador' && (
            <Suspense fallback={<CargadorDiferido etiqueta="Cargando Planificador Nocturno…" />}>
              <PlanificadorSesionModal embebido />
            </Suspense>
          )}
        </section>

        {/* Columna lateral (4 cols): Acceso integrado a Carta Astronómica y resumen rápido */}
        <aside
          aria-label="Accesos rápidos de exploración"
          className="lg:col-span-4 flex flex-col min-h-0 gap-3 lg:overflow-y-auto"
        >
          <section className="panel-observatorio borde-fino rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[var(--texto-principal)] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[var(--acento-texto)]" aria-hidden="true" />
                Carta Astronómica Cenital
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--acento-suave)] text-[var(--acento-texto)]">
                88 IAU
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--texto-secundario)]">
              Planisferio cenital interactivo sincronizado con {ubicacion.nombre} y zona{' '}
              <span className="font-mono">{coordinates.timezone}</span>, con ajuste de magnitud
              límite y cuadrícula Alt/Az.
            </p>
            <button
              type="button"
              onClick={() => setCartaAbierta(true)}
              className="w-full min-h-11 sm:min-h-9 inline-flex items-center justify-center gap-2 px-3 rounded-xl border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <IconoMapa className="w-4 h-4" aria-hidden="true" />
              Abrir Carta Astronómica
            </button>
          </section>

          <section className="panel-observatorio borde-fino rounded-2xl p-4 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[var(--texto-principal)]">
              Resumen de sesión y catálogos
            </h2>
            <RejillaEscalonada
              modo="radial"
              totalColumnas={2}
              pasoMs={40}
              maximoMs={280}
              inmediata
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <div className="superficie-elevada borde-fino rounded-xl p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[var(--texto-secundario)]">
                  Messier visibles
                </span>
                <span className="dato-tabular font-mono text-base font-bold text-[var(--texto-principal)]">
                  {messier.length}
                  <span className="text-xs font-normal text-[var(--texto-secundario)]">
                    /{totalMessierSobreHorizonte}
                  </span>
                </span>
              </div>
              <div className="superficie-elevada borde-fino rounded-xl p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[var(--texto-secundario)]">
                  Progreso Messier
                </span>
                <span className="dato-tabular font-mono text-base font-bold text-[var(--texto-principal)]">
                  {totalMessierObservados}
                  <span className="text-xs font-normal text-[var(--texto-secundario)]">/110</span>
                </span>
              </div>
              <div className="superficie-elevada borde-fino rounded-xl p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[var(--texto-secundario)]">
                  Progreso NGC/IC
                </span>
                <span className="dato-tabular font-mono text-base font-bold text-[var(--texto-principal)]">
                  {resumenNgcIc.observadosTotal}
                  <span className="text-xs font-normal text-[var(--texto-secundario)]">
                    /{resumenNgcIc.totalCatalogo}
                  </span>
                </span>
              </div>
              <div className="superficie-elevada borde-fino rounded-xl p-2.5">
                <span className="block text-[10px] uppercase tracking-wider text-[var(--texto-secundario)]">
                  Planificador
                </span>
                <span className="dato-tabular font-mono text-base font-bold text-[var(--texto-principal)]">
                  {totalObjetivosSesion}
                </span>
              </div>
            </RejillaEscalonada>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSubpanelExplorar('catalogo')}
                className="flex-1 min-h-11 sm:min-h-8 px-2.5 rounded-lg border border-[var(--borde-sutil)] hover:border-[var(--borde-activo)] text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none"
              >
                Explorar catálogos
              </button>
              <button
                type="button"
                onClick={() => setSubpanelExplorar('planificador')}
                className="flex-1 min-h-11 sm:min-h-8 px-2.5 rounded-lg border border-[var(--borde-sutil)] hover:border-[var(--borde-activo)] text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none"
              >
                Ver planificador
              </button>
            </div>
          </section>
        </aside>
      </div>

      {hojaCampoAbierta && (
        <Suspense
          fallback={<CargadorDiferido modal etiqueta="Preparando hoja de campo A4…" />}
        >
          <HojaCampoModal onCerrar={cerrarHojaCampo} />
        </Suspense>
      )}
    </div>
  );
}

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { flushSync } from 'react-dom';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Compass,
  Eye,
  FlipHorizontal2,
  Layers,
  MapPin,
  Mountain,
  Printer,
  RotateCcw,
  Sparkles,
  Telescope,
  X,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../../data/ngcIcCurado';
import {
  DEFAULT_CANVAS_PADDING,
  DEFAULT_STAR_CHART_LOCATION,
  MAX_MAGNITUDE_LIMIT,
  MIN_MAGNITUDE_LIMIT,
  useStarChart,
} from '../../hooks/useStarChart';
import type {
  FiltroObservabilidadCatalogo,
  TemaVisual,
  Ubicacion,
} from '../../types/astronomy';
import { NELM_BASE_POR_BORTLE } from '../../utils/astronomia/calidadCielo';
import {
  filtrarYEnriquecerObjetosCarta,
  generarClaveMemoCartaObservabilidad,
} from '../../utils/astronomia/cartaEstelarAvanzada';
import {
  ETIQUETA_FILTRO_OBSERVABILIDAD,
  construirContextoObservabilidadReal,
  evaluarObservabilidadCatalogo,
} from '../../utils/astronomia/observabilidadReal';
import { PRESETS_HORIZONTE_LOCAL } from '../../utils/astronomia/perfilHorizonte';
import {
  formatearFechaCortaEnZona,
  formatearFechaInputEnZona,
  formatearHoraEnZona,
  obtenerClaveDiaCivil,
  parsearFechaInputEnZona,
} from '../../utils/lunarCalculations';
import {
  azimuthToCardinal,
  getLocalSiderealTimeDeg,
  getSpectralColor,
  getSpectralLabel,
} from '../../utils/skyProjection';
import {
  StarChartCanvas,
  type HandleExportacionCartaEstelar,
} from './StarChartCanvas';

export interface MetadatosImpresionCartaA4 {
  readonly titulo: string;
  readonly subtituloUbicacion: string;
  readonly fechaHoraIana: string;
  readonly zonaHorariaIana: string;
  readonly textoEquipoActivo: string;
  readonly textoCieloBortle: string;
  readonly textoHorizonte: string;
  readonly textoFiltroObservabilidad: string;
  readonly conteoVisibles: string;
  readonly modoEspejo: boolean;
  readonly dataUrlImagenCarta: string | null;
}

export interface StarChartTabProps {
  tema?: TemaVisual;
  claseTarjeta?: string;
  ubicacion?: Ubicacion;
  fechaSeleccionada?: Date;
  initialLatitude?: number;
  initialLongitude?: number;
  initialLocationName?: string;
  initialTimezone?: string;
}

interface PresetObservatorio {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

const PRESETS_UBICACION: ReadonlyArray<PresetObservatorio> = [
  {
    id: 'madrid',
    name: DEFAULT_STAR_CHART_LOCATION.name,
    latitude: DEFAULT_STAR_CHART_LOCATION.latitude,
    longitude: DEFAULT_STAR_CHART_LOCATION.longitude,
    timezone: DEFAULT_STAR_CHART_LOCATION.timezone,
  },
  {
    id: 'canarias',
    name: 'Teide (Canarias)',
    latitude: 28.2724,
    longitude: -16.6425,
    timezone: 'Atlantic/Canary',
  },
  {
    id: 'buenos-aires',
    name: 'Buenos Aires',
    latitude: -34.6037,
    longitude: -58.3816,
    timezone: 'America/Argentina/Buenos_Aires',
  },
  {
    id: 'sidney',
    name: 'Sídney',
    latitude: -33.8688,
    longitude: 151.2093,
    timezone: 'Australia/Sydney',
  },
];

const FILTROS_OBSERVABILIDAD_CARTA: ReadonlyArray<FiltroObservabilidadCatalogo> = [
  'todos',
  'observables_noche',
  'facil_o_moderada',
  'reto_apertura',
  'bloqueados_horizonte',
];

function formatSiderealTime(lstDeg: number): string {
  const totalSeconds = Math.round((lstDeg / 15) * 3600) % 86_400;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

function getCardFallbackClass(tema: TemaVisual): string {
  if (tema === 'rojo') return 'hud-esquinas hud-rojo bg-[#000000] border-[#7f1d1d]';
  if (tema === 'claro') {
    return 'hud-esquinas hud-claro bg-slate-50/92 backdrop-blur-md border-slate-300 shadow-md shadow-slate-900/8';
  }
  return 'hud-esquinas hud-oscuro bg-slate-900/55 backdrop-blur-md border-cyan-400/15';
}

function getAccentButtonClass(tema: TemaVisual, active: boolean): string {
  if (tema === 'rojo') {
    return active
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] font-semibold'
      : 'border-[#7f1d1d] bg-[#000000] text-[#dc2626] hover:border-[#ef4444] hover:text-[#ef4444]';
  }
  if (!active) {
    return 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]/65 text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800 font-semibold';
  }
  return 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:brightness-110 font-semibold';
}

function getOptionClass(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'bg-slate-50 text-slate-900';
  return 'bg-slate-950 text-slate-100';
}

function getAlertClass(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444]';
  if (tema === 'claro') return 'border-amber-400 bg-amber-50 text-amber-950';
  return 'border-amber-400/40 bg-amber-500/10 text-amber-200';
}

function getErrorClass(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444]';
  if (tema === 'claro') return 'border-rose-400 bg-rose-50 text-rose-900';
  return 'border-rose-500/45 bg-rose-500/10 text-rose-200';
}

function getStatusBannerClass(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-300 bg-sky-50 text-sky-950';
  }
  return 'border-cyan-400/35 bg-cyan-500/10 text-cyan-100';
}

export function StarChartTab({
  tema: temaProp,
  claseTarjeta,
  ubicacion: ubicacionProp,
  fechaSeleccionada: fechaSeleccionadaProp,
  initialLatitude = DEFAULT_STAR_CHART_LOCATION.latitude,
  initialLongitude = DEFAULT_STAR_CHART_LOCATION.longitude,
  initialLocationName = DEFAULT_STAR_CHART_LOCATION.name,
  initialTimezone,
}: StarChartTabProps = {}) {
  const obs = useObservatorio();
  const tema = temaProp ?? obs.tema;
  const ubicacion = ubicacionProp ?? obs.ubicacion;
  const fechaSeleccionada = fechaSeleccionadaProp ?? obs.fechaSeleccionada;
  const idEncabezado = useId();
  const idDeslizadorMag = useId();
  const latitudGlobal = ubicacion?.latitud ?? initialLatitude;
  const longitudGlobal = ubicacion?.longitud ?? initialLongitude;
  const nombreGlobal = ubicacion?.nombre ?? initialLocationName;
  const zonaGlobal = ubicacion?.timezone ?? initialTimezone;

  const [canvasSize, setCanvasSize] = useState<number>(560);
  const [editingLocation, setEditingLocation] = useState<boolean>(false);
  const [borradorUbicacion, setBorradorUbicacion] = useState<{
    claveOrigen: string;
    nombre: string;
    latitud: string;
    longitud: string;
  } | null>(null);

  // Estado local de controles de Carta Estelar Imprimible (sin nuevas claves en localStorage)
  const [mostrarHorizonte, setMostrarHorizonte] = useState<boolean>(false);
  const [modoEspejo, setModoEspejo] = useState<boolean>(false);
  const [filtroObservabilidad, setFiltroObservabilidad] =
    useState<FiltroObservabilidadCatalogo>('todos');
  const [avisoEstadoImpresion, setAvisoEstadoImpresion] = useState<string | null>(null);
  const [metadatosImpresion, setMetadatosImpresion] =
    useState<MetadatosImpresionCartaA4 | null>(null);

  const refExportacionCanvas = useRef<HandleExportacionCartaEstelar | null>(null);
  const timeoutAvisoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const {
    observer,
    locationName,
    timezone,
    date,
    layers,
    projectedStars,
    projectedConstellations,
    visibleStars,
    visibleCount,
    aboveHorizonCount,
    selectedStar,
    hoveredStar,
    isReady,
    error,
    usaUbicacionLocal,
    shiftHours,
    resetToNow,
    setCustomDate,
    setLocation,
    restaurarUbicacionGlobal,
    resetAll,
    toggleLayer,
    setMaxMagnitude,
    setSelectedStar,
    selectStarById,
    setHoveredStar,
  } = useStarChart({
    initialLatitude: latitudGlobal,
    initialLongitude: longitudGlobal,
    initialLocationName: nombreGlobal,
    initialTimezone: zonaGlobal,
    initialDate: fechaSeleccionada,
    viewportSize: canvasSize,
    padding: DEFAULT_CANVAS_PADDING,
  });

  const limpiarEstadoImpresion = useCallback(() => {
    if (typeof document !== 'undefined' && document.body) {
      document.body.removeAttribute('data-imprimiendo-carta');
    }
    setMetadatosImpresion(null);
  }, []);

  const mostrarAvisoTemporal = useCallback((mensaje: string) => {
    setAvisoEstadoImpresion(mensaje);
    if (timeoutAvisoRef.current !== null) {
      globalThis.clearTimeout(timeoutAvisoRef.current);
    }
    timeoutAvisoRef.current = globalThis.setTimeout(() => {
      setAvisoEstadoImpresion(null);
      timeoutAvisoRef.current = null;
    }, 4000);
  }, []);

  useEffect(() => {
    const manejarAntesImprimir = () => {
      if (typeof document === 'undefined' || !document.body) return;
      if (document.body.getAttribute('data-imprimiendo-carta') === 'true') {
        return;
      }
    };

    const manejarDespuesImprimir = () => {
      limpiarEstadoImpresion();
    };

    window.addEventListener('beforeprint', manejarAntesImprimir);
    window.addEventListener('afterprint', manejarDespuesImprimir);

    return () => {
      window.removeEventListener('beforeprint', manejarAntesImprimir);
      window.removeEventListener('afterprint', manejarDespuesImprimir);
      if (typeof document !== 'undefined' && document.body) {
        document.body.removeAttribute('data-imprimiendo-carta');
      }
      if (timeoutAvisoRef.current !== null) {
        globalThis.clearTimeout(timeoutAvisoRef.current);
        timeoutAvisoRef.current = null;
      }
    };
  }, [limpiarEstadoImpresion]);

  // Datos de cielo, horizonte y maletín anclados al día civil IANA (aislados del reloj de Time-Lapse)
  const claveDiaCivilCarta = useMemo(() => {
    if (error !== null || Number.isNaN(date.getTime())) {
      return obs.claveDiaCivil;
    }
    return obtenerClaveDiaCivil(date, timezone);
  }, [error, date, timezone, obs.claveDiaCivil]);

  const iluminacionLunarDiaPct =
    obs.lunarData && Number.isFinite(obs.lunarData.illumination)
      ? Math.min(100, Math.max(0, obs.lunarData.illumination))
      : Math.min(1, Math.max(0, obs.datosLunares.iluminacion)) * 100;
  const iluminacionLunarPaso5 = Math.round(iluminacionLunarDiaPct / 5) * 5;

  const telescopioActivo = obs.resumenTrenOpticoActivo.telescopio;
  const aperturaActivaMm =
    telescopioActivo !== null &&
    Number.isFinite(telescopioActivo.aperturaMm) &&
    telescopioActivo.aperturaMm > 7
      ? Math.round(telescopioActivo.aperturaMm)
      : null;
  const nombreTelescopioActivo =
    aperturaActivaMm !== null && telescopioActivo ? telescopioActivo.nombre : null;

  const horizonteDespejado = obs.resumenPerfilHorizonte.esDespejado;
  const mostrarHorizonteEfectivo = mostrarHorizonte && !horizonteDespejado;

  const claveMemoObservabilidad = useMemo(
    () =>
      generarClaveMemoCartaObservabilidad({
        claveDiaCivil: claveDiaCivilCarta,
        zonaHorariaIana: timezone,
        latitud: observer.latitude,
        longitud: observer.longitude,
        escalaBortle: obs.bortleActual,
        iluminacionLunarPorcentaje: iluminacionLunarPaso5,
        aperturaMm: aperturaActivaMm,
        firmaPerfilHorizonte: obs.resumenPerfilHorizonte.firma,
      }),
    [
      claveDiaCivilCarta,
      timezone,
      observer.latitude,
      observer.longitude,
      obs.bortleActual,
      iluminacionLunarPaso5,
      aperturaActivaMm,
      obs.resumenPerfilHorizonte.firma,
    ]
  );

  // Evaluaciones de observabilidad real memoizadas por la clave aislada del Time-Lapse
  const evaluacionesCatalogoCarta = useMemo(() => {
    const contexto = construirContextoObservabilidadReal({
      claveDiaCivil: claveDiaCivilCarta,
      ubicacion: {
        latitud: observer.latitude,
        longitud: observer.longitude,
        altitud: ubicacion.altitud,
        nombre: locationName,
        timezone,
      },
      escalaBortle: obs.bortleActual,
      iluminacionLunarPorcentaje: iluminacionLunarPaso5,
      resumenTrenOpticoActivo:
        aperturaActivaMm !== null ? obs.resumenTrenOpticoActivo : null,
      perfilHorizonte: obs.perfilHorizonte,
    });

    const resumenMessier = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER,
      contexto,
      perfilHorizonte: obs.perfilHorizonte,
    });

    const resumenNgcIc = evaluarObservabilidadCatalogo({
      catalogo: 'ngc_ic',
      objetos: CATALOGO_NGC_IC_CURADO,
      contexto,
      perfilHorizonte: obs.perfilHorizonte,
    });

    return {
      clave: claveMemoObservabilidad,
      messier: resumenMessier,
      ngcIc: resumenNgcIc,
    };
  }, [
    claveMemoObservabilidad,
    claveDiaCivilCarta,
    observer.latitude,
    observer.longitude,
    ubicacion.altitud,
    locationName,
    timezone,
    obs.bortleActual,
    iluminacionLunarPaso5,
    aperturaActivaMm,
    obs.resumenTrenOpticoActivo,
    obs.perfilHorizonte,
  ]);

  const resultadoFiltroObjetos = useMemo(
    () =>
      filtrarYEnriquecerObjetosCarta({
        objetosMessier: CATALOGO_MESSIER,
        objetosNgcIc: CATALOGO_NGC_IC_CURADO,
        evaluacionesMessier: evaluacionesCatalogoCarta.messier.evaluacionesPorId,
        evaluacionesNgcIc: evaluacionesCatalogoCarta.ngcIc.evaluacionesPorId,
        filtro: filtroObservabilidad,
        aperturaMm: aperturaActivaMm,
      }),
    [evaluacionesCatalogoCarta, filtroObservabilidad, aperturaActivaMm]
  );

  const nelmEstimada = NELM_BASE_POR_BORTLE[obs.bortleActual];
  const textoEquipoResumen = resultadoFiltroObjetos.resumen.modoSimpleVista
    ? 'Evaluando a simple vista (sin telescopio activo)'
    : `${nombreTelescopioActivo ?? 'Telescopio'} (${aperturaActivaMm} mm)`;
  const textoEquipoImpresion = resultadoFiltroObjetos.resumen.modoSimpleVista
    ? 'Simple vista (sin telescopio activo)'
    : `${nombreTelescopioActivo ?? 'Telescopio'} ${aperturaActivaMm} mm`;
  const nombrePerfilHorizonte =
    PRESETS_HORIZONTE_LOCAL.find((p) => p.id === obs.perfilHorizonte.idPreset)?.nombre ??
    'Horizonte personalizado';
  const textoHorizonteResumen = horizonteDespejado
    ? 'Horizonte despejado (0°)'
    : `${nombrePerfilHorizonte} (máx. ${Math.round(
        obs.resumenPerfilHorizonte.altitudMaximaGrados
      )}°)`;

  const manejarImprimirA4 = () => {
    const dataUrl = refExportacionCanvas.current?.exportarDataUrlImpresionA4() ?? null;
    const fechaHoraTexto =
      error === null
        ? `${formatearFechaCortaEnZona(date, timezone)} · ${formatearHoraEnZona(
            date,
            timezone
          )}`
        : claveDiaCivilCarta;

    const nuevosMetadatos: MetadatosImpresionCartaA4 = {
      titulo: 'ConSidera Astro — Carta Estelar Imprimible',
      subtituloUbicacion: `${locationName} (${observer.latitude.toFixed(
        2
      )}°, ${observer.longitude.toFixed(2)}°)`,
      fechaHoraIana: fechaHoraTexto,
      zonaHorariaIana: timezone,
      textoEquipoActivo: textoEquipoImpresion,
      textoCieloBortle: `Bortle ${obs.bortleActual} · NELM ${nelmEstimada.toFixed(
        1
      )} mag · Luna ${iluminacionLunarPaso5}%`,
      textoHorizonte: mostrarHorizonteEfectivo
        ? textoHorizonteResumen
        : horizonteDespejado
          ? 'Horizonte despejado (0°)'
          : `${textoHorizonteResumen} (capa oculta)`,
      textoFiltroObservabilidad: ETIQUETA_FILTRO_OBSERVABILIDAD[filtroObservabilidad],
      conteoVisibles: `${resultadoFiltroObjetos.resumen.totalVisibles} / ${resultadoFiltroObjetos.resumen.totalCatalogo} objetos`,
      modoEspejo,
      dataUrlImagenCarta: dataUrl,
    };

    if (typeof document !== 'undefined' && document.body) {
      document.body.setAttribute('data-imprimiendo-carta', 'true');
    }

    flushSync(() => {
      setMetadatosImpresion(nuevosMetadatos);
    });

    let falloImpresion = false;
    try {
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
        mostrarAvisoTemporal(
          'Hoja A4 ahorro de tinta preparada para imprimir o guardar en PDF.'
        );
      } else {
        falloImpresion = true;
        mostrarAvisoTemporal('La impresión nativa no está disponible en este entorno.');
      }
    } catch {
      falloImpresion = true;
      mostrarAvisoTemporal('No se pudo abrir el diálogo de impresión A4.');
    } finally {
      if (falloImpresion) {
        limpiarEstadoImpresion();
      }
    }
  };

  const claveOrigenFormulario = `${observer.latitude}|${observer.longitude}|${locationName}|${timezone}`;
  const borradorActivo =
    borradorUbicacion !== null && borradorUbicacion.claveOrigen === claveOrigenFormulario
      ? borradorUbicacion
      : null;

  const nameInput = borradorActivo?.nombre ?? locationName;
  const latInput = borradorActivo?.latitud ?? String(observer.latitude);
  const lonInput = borradorActivo?.longitud ?? String(observer.longitude);

  const actualizarCampoBorrador = (
    campo: 'nombre' | 'latitud' | 'longitud',
    valor: string
  ) => {
    setBorradorUbicacion({
      claveOrigen: claveOrigenFormulario,
      nombre: campo === 'nombre' ? valor : nameInput,
      latitud: campo === 'latitud' ? valor : latInput,
      longitud: campo === 'longitud' ? valor : lonInput,
    });
  };

  const handleSizeChange = useCallback((nextSize: number) => {
    setCanvasSize(nextSize);
  }, []);

  const handleDateChange = (event: ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;
    if (!raw) {
      setCustomDate(new Date(Number.NaN));
      return;
    }
    const parsed = parsearFechaInputEnZona(raw, timezone);
    setCustomDate(parsed ?? new Date(Number.NaN));
  };

  const handleApplyLocation = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsedLat = latInput.trim() === '' ? Number.NaN : Number(latInput);
    const parsedLon = lonInput.trim() === '' ? Number.NaN : Number(lonInput);
    setBorradorUbicacion(null);
    setLocation({
      name: nameInput.trim() || 'Ubicación personalizada',
      latitude: parsedLat,
      longitude: parsedLon,
    });
  };

  const handleSelectPreset = (preset: PresetObservatorio) => {
    setBorradorUbicacion(null);
    setLocation({
      name: preset.name,
      latitude: preset.latitude,
      longitude: preset.longitude,
      timezone: preset.timezone,
    });
  };

  const handleUsarObservatorioGlobal = () => {
    setBorradorUbicacion(null);
    restaurarUbicacionGlobal();
  };

  const handleResetAll = () => {
    setBorradorUbicacion(null);
    resetAll();
  };

  const siderealLabel = useMemo(() => {
    if (error !== null) return '—';
    const lstDeg = getLocalSiderealTimeDeg(observer.date, observer.longitude);
    return formatSiderealTime(lstDeg);
  }, [error, observer.date, observer.longitude]);

  const cardClass = claseTarjeta ?? getCardFallbackClass(tema);
  const inputSchemeClass = tema !== 'claro' ? '[color-scheme:dark]' : '';
  const activeHoverOrSelected = selectedStar ?? hoveredStar;

  return (
    <section aria-labelledby={idEncabezado} className="space-y-6">
      {/* Cabecera de la pestaña */}
      <header
        className={`no-imprimir p-4 md:p-5 rounded-2xl border ${cardClass} flex flex-wrap items-center justify-between gap-4`}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 opacity-85 shrink-0" aria-hidden="true" />
            <h1
              id={idEncabezado}
              className="font-display text-xl md:text-2xl font-bold tracking-tight"
            >
              Carta Astronómica
            </h1>
          </div>
          <p className="text-xs md:text-sm opacity-75">
            Planisferio 2D estereográfico en tiempo real ·{' '}
            {modoEspejo
              ? 'Modo espejo E–O (Norte arriba, Oeste izquierda y Este derecha).'
              : 'Norte arriba, Este a la izquierda y Oeste a la derecha.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="capsula-telemetria inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[var(--texto-principal)]">
            <MapPin className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
            <span>{locationName}</span>
            {error === null && (
              <span className="dato-tabular text-[var(--texto-secundario)]">
                ({observer.latitude.toFixed(2)}°, {observer.longitude.toFixed(2)}°)
              </span>
            )}
          </span>
          <span
            className="capsula-telemetria dato-tabular inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[var(--texto-principal)]"
            title="Tiempo Sidéreo Local aproximado"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
            TSL {siderealLabel}
          </span>
          <span className="capsula-telemetria dato-tabular inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[var(--texto-principal)]">
            <Eye className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
            {visibleCount} visibles
          </span>
        </div>
      </header>

      {/* Barra compacta de Horizonte local, Observabilidad DSO e Impresión A4 */}
      <div
        data-barra-carta-imprimible="true"
        className={`no-imprimir p-3.5 md:p-4 rounded-2xl border ${cardClass} space-y-3 min-w-0`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              aria-pressed={mostrarHorizonteEfectivo}
              disabled={horizonteDespejado}
              onClick={() => setMostrarHorizonte((prev) => !prev)}
              title={
                horizonteDespejado
                  ? 'El perfil actual está despejado (0°). Configura obstáculos en Perfil de horizonte.'
                  : 'Superponer la silueta real del horizonte local sobre la carta'
              }
              className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current disabled:opacity-55 disabled:cursor-not-allowed ${getAccentButtonClass(
                tema,
                mostrarHorizonteEfectivo
              )}`}
            >
              <Mountain className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Horizonte local</span>
            </button>

            <button
              type="button"
              aria-pressed={modoEspejo}
              onClick={() => setModoEspejo((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current ${getAccentButtonClass(
                tema,
                modoEspejo
              )}`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Espejo E–O</span>
            </button>

            <span className="dato-tabular text-[11px] font-mono text-[var(--texto-secundario)] px-1.5">
              {textoHorizonteResumen}
            </span>
          </div>

          <button
            type="button"
            onClick={manejarImprimirA4}
            disabled={error !== null}
            className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current disabled:opacity-50 ${getAccentButtonClass(
              tema,
              true
            )}`}
          >
            <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Imprimir A4</span>
          </button>
        </div>

        {/* Selector de filtro de observabilidad real (Messier + NGC/IC) */}
        <div
          role="group"
          aria-label="Filtro de observabilidad de objetos en la carta"
          className="flex flex-wrap items-center gap-1.5 min-w-0"
        >
          {FILTROS_OBSERVABILIDAD_CARTA.map((opcion) => {
            const activo = filtroObservabilidad === opcion;
            return (
              <button
                key={opcion}
                type="button"
                aria-pressed={activo}
                onClick={() => setFiltroObservabilidad(opcion)}
                className={`px-3 min-h-11 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current ${getAccentButtonClass(
                  tema,
                  activo
                )}`}
              >
                {ETIQUETA_FILTRO_OBSERVABILIDAD[opcion]}
              </button>
            );
          })}
        </div>

        {/* Resumen de 1 línea: equipo/NELM/conteo visibles + estimación orientativa */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--borde-sutil)] text-xs min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-[var(--texto-principal)] min-w-0">
              <Telescope
                className="w-3.5 h-3.5 text-[var(--acento-texto)] shrink-0"
                aria-hidden="true"
              />
              <span className="truncate">{textoEquipoResumen}</span>
            </span>
            <span className="etiqueta-telemetria dato-tabular font-mono text-[11px] text-[var(--texto-secundario)]">
              Bortle {obs.bortleActual} · NELM {nelmEstimada.toFixed(1)} mag
            </span>
            <span
              data-conteo-objetos-carta="true"
              className="dato-tabular font-mono font-semibold text-[var(--texto-principal)]"
            >
              {resultadoFiltroObjetos.resumen.totalVisibles} /{' '}
              {resultadoFiltroObjetos.resumen.totalCatalogo} objetos
            </span>
          </div>
          <span className="text-[11px] text-[var(--texto-secundario)]">
            Estimación orientativa según cielo, equipo y horizonte.
          </span>
        </div>

        {/* Aviso inline de estado al preparar impresión A4 */}
        {avisoEstadoImpresion && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${getStatusBannerClass(
              tema
            )}`}
          >
            {avisoEstadoImpresion}
          </div>
        )}

        {/* Estado vacío cuando el filtro de observabilidad deja 0 objetos visibles */}
        {resultadoFiltroObjetos.resumen.totalVisibles === 0 && (
          <div
            role="status"
            aria-live="polite"
            className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${getAlertClass(
              tema
            )}`}
          >
            <p className="min-w-0">
              Ningún objeto del catálogo ({resultadoFiltroObjetos.resumen.totalCatalogo})
              coincide con el filtro{' '}
              <span className="font-semibold">
                {ETIQUETA_FILTRO_OBSERVABILIDAD[filtroObservabilidad]}
              </span>{' '}
              para esta noche y configuración.
            </p>
            <button
              type="button"
              onClick={() => setFiltroObservabilidad('todos')}
              className="px-3 min-h-11 rounded-xl border border-current/40 hover:bg-current/10 font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
            >
              Mostrar todos
            </button>
          </div>
        )}
      </div>

      {/* Layout principal: Planisferio protagonista + panel lateral de controles e inspección */}
      <div className="no-imprimir grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Columna principal del lienzo */}
        <div
          className={`lg:col-span-8 p-4 md:p-6 rounded-2xl border ${cardClass} space-y-4 min-w-0`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--borde-sutil)] text-xs">
            <span className="etiqueta-telemetria font-semibold text-[var(--texto-secundario)] flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[var(--acento-texto)]" aria-hidden="true" />
              Bóveda celeste cenital
            </span>
            <span className="dato-tabular font-mono text-[var(--texto-secundario)]">
              {error === null
                ? `${formatearFechaCortaEnZona(date, timezone)} · ${formatearHoraEnZona(
                    date,
                    timezone
                  )}`
                : 'Fecha no válida'}
            </span>
          </div>

          {error !== null ? (
            <div
              role="alert"
              className={`p-6 rounded-2xl border text-center space-y-4 ${getErrorClass(
                tema
              )}`}
            >
              <AlertTriangle className="w-8 h-8 mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <h2 className="font-display font-semibold text-base">
                  Parámetros de observación no válidos
                </h2>
                <p className="text-xs md:text-sm opacity-90">{error}</p>
              </div>
              <button
                type="button"
                onClick={handleResetAll}
                className={`inline-flex items-center gap-1.5 px-4 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${getAccentButtonClass(
                  tema,
                  true
                )}`}
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Restablecer a Madrid y hora actual
              </button>
            </div>
          ) : (
            <>
              <StarChartCanvas
                projectedStars={projectedStars}
                constellations={projectedConstellations}
                layers={layers}
                selectedStar={selectedStar}
                hoveredStar={hoveredStar}
                date={date}
                timezone={timezone}
                locationName={locationName}
                visibleCount={visibleCount}
                tema={tema}
                padding={DEFAULT_CANVAS_PADDING}
                observer={observer}
                modoEspejo={modoEspejo}
                perfilHorizonte={obs.perfilHorizonte}
                mostrarHorizonte={mostrarHorizonteEfectivo}
                marcadoresCatalogo={resultadoFiltroObjetos.visibles}
                refExportacion={refExportacionCanvas}
                onSizeChange={handleSizeChange}
                onSelectStar={setSelectedStar}
                onHoverStar={setHoveredStar}
              />

              {/* Estado vacío cuando el filtro de magnitud oculta todas las estrellas sobre el horizonte */}
              {isReady && visibleCount === 0 && (
                <div
                  role="status"
                  className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${getAlertClass(
                    tema
                  )}`}
                >
                  <p>
                    No hay estrellas visibles sobre el horizonte con magnitud ≤{' '}
                    <span className="font-mono font-semibold">
                      {layers.maxMagnitude.toFixed(1)}
                    </span>{' '}
                    ({aboveHorizonCount} disponibles en catálogo sobre el horizonte).
                  </p>
                  <button
                    type="button"
                    onClick={() => setMaxMagnitude(4.5)}
                    className="px-3 min-h-11 rounded-lg border border-current/40 hover:bg-current/10 font-semibold cursor-pointer transition-colors motion-reduce:transition-none"
                  >
                    Restaurar mag. 4.5
                  </button>
                </div>
              )}

              {/* Leyenda y telemetría discreta bajo el canvas */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--borde-sutil)] text-[11px] text-[var(--texto-secundario)]">
                <span>
                  Toca o haz clic sobre cualquier estrella para inspeccionar sus
                  coordenadas.
                </span>
                {activeHoverOrSelected && activeHoverOrSelected.visible ? (
                  <span className="dato-tabular font-mono text-[var(--texto-principal)] px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]">
                    {activeHoverOrSelected.star.name} · Alt{' '}
                    {activeHoverOrSelected.horizontal.altitudeDeg.toFixed(1)}° · Az{' '}
                    {activeHoverOrSelected.horizontal.azimuthDeg.toFixed(1)}°{' '}
                    {azimuthToCardinal(activeHoverOrSelected.horizontal.azimuthDeg)}
                  </span>
                ) : (
                  <span className="dato-tabular font-mono">
                    Cenit 90° · Horizonte 0° · {modoEspejo ? 'N↑ O← E→' : 'N↑ E← O→'}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Barra lateral: control temporal, capas, ubicación aislada e inspección */}
        <aside
          aria-label="Controles e inspección de la carta astronómica"
          className="lg:col-span-4 space-y-4 min-w-0"
        >
          {/* Control temporal */}
          <div className={`p-4 rounded-2xl border ${cardClass} space-y-3`}>
            <h2 className="etiqueta-telemetria font-semibold text-xs text-[var(--texto-secundario)] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
              Control temporal
            </h2>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => shiftHours(-1)}
                className="boton-hud dato-tabular min-h-11 rounded-xl text-xs font-mono font-semibold text-[var(--texto-principal)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
              >
                -1h
              </button>
              <button
                type="button"
                onClick={resetToNow}
                className={`min-h-11 rounded-xl border text-xs cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${getAccentButtonClass(
                  tema,
                  true
                )}`}
              >
                Ahora
              </button>
              <button
                type="button"
                onClick={() => shiftHours(1)}
                className="boton-hud dato-tabular min-h-11 rounded-xl text-xs font-mono font-semibold text-[var(--texto-principal)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
              >
                +1h
              </button>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--texto-secundario)]">Fecha y hora local</span>
              <input
                type="datetime-local"
                aria-label={`Fecha y hora de la carta astronómica (${timezone})`}
                value={
                  Number.isNaN(date.getTime())
                    ? ''
                    : formatearFechaInputEnZona(date, timezone)
                }
                onChange={handleDateChange}
                className={`dato-tabular w-full min-h-11 px-3 py-1.5 rounded-xl border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]/60 font-mono text-xs text-[var(--texto-principal)] ${inputSchemeClass}`}
              />
            </label>
          </div>

          {/* Control de capas y magnitud límite */}
          <div className={`p-4 rounded-2xl border ${cardClass} space-y-3.5`}>
            <h2 className="etiqueta-telemetria font-semibold text-xs text-[var(--texto-secundario)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
              Capas visibles
            </h2>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { clave: 'showConstellations' as const, etiqueta: 'Constelaciones' },
                  { clave: 'showConstellationLabels' as const, etiqueta: 'Nombres const.' },
                  { clave: 'showStarLabels' as const, etiqueta: 'Nombres estrellas' },
                  { clave: 'showAltAzGrid' as const, etiqueta: 'Cuadrícula Alt/Az' },
                ] as const
              ).map(({ clave, etiqueta }) => {
                const activa = layers[clave];
                return (
                  <button
                    key={clave}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => toggleLayer(clave)}
                    className={`min-h-11 px-2.5 py-1.5 rounded-xl border text-xs flex items-center justify-between gap-2 text-left cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${getAccentButtonClass(
                      tema,
                      activa
                    )}`}
                  >
                    <span className="truncate">{etiqueta}</span>
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 transition-opacity duration-200 motion-reduce:transition-none ${
                        activa
                          ? 'bg-current opacity-100'
                          : 'border border-current opacity-40'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            <div className="space-y-1 pt-2 border-t border-[var(--borde-sutil)]">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor={idDeslizadorMag} className="text-[var(--texto-secundario)]">
                  Magnitud límite
                </label>
                <span className="dato-tabular font-mono font-semibold text-[var(--texto-principal)]">
                  ≤ {layers.maxMagnitude.toFixed(1)}
                </span>
              </div>
              <input
                id={idDeslizadorMag}
                type="range"
                min={MIN_MAGNITUDE_LIMIT}
                max={MAX_MAGNITUDE_LIMIT}
                step={0.1}
                value={layers.maxMagnitude}
                onChange={(e) => setMaxMagnitude(Number(e.target.value))}
                className="rango-hud"
              />
              <div className="dato-tabular flex justify-between text-[10px] font-mono text-[var(--texto-secundario)]">
                <span>Más brillantes ({MIN_MAGNITUDE_LIMIT.toFixed(1)})</span>
                <span>Más tenues ({MAX_MAGNITUDE_LIMIT.toFixed(1)})</span>
              </div>
            </div>
          </div>

          {/* Panel de inspección de estrella */}
          <div className={`p-4 rounded-2xl border ${cardClass} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="etiqueta-telemetria font-semibold text-xs text-[var(--texto-secundario)] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                Inspección estelar
              </h2>
              {selectedStar && (
                <button
                  type="button"
                  onClick={() => setSelectedStar(null)}
                  aria-label="Cerrar inspección de estrella"
                  className="p-1.5 rounded-lg text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:bg-[var(--superficie-elevada)] cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-[var(--texto-secundario)]">
                Selector rápido de estrellas visibles
              </span>
              <select
                aria-label="Seleccionar una estrella visible en la carta"
                value={selectedStar?.star.id ?? ''}
                onChange={(e) => selectStarById(e.target.value || null)}
                disabled={visibleStars.length === 0 || error !== null}
                className={`w-full min-h-11 px-3 py-1.5 rounded-xl border border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]/60 text-xs text-[var(--texto-principal)] cursor-pointer disabled:opacity-50 ${inputSchemeClass}`}
              >
                <option value="" className={getOptionClass(tema)}>
                  {visibleStars.length > 0
                    ? `Elegir entre ${visibleStars.length} estrellas visibles...`
                    : 'Sin estrellas visibles con este filtro'}
                </option>
                {visibleStars.map((item) => (
                  <option
                    key={item.star.id}
                    value={item.star.id}
                    className={getOptionClass(tema)}
                  >
                    {item.star.name} ({item.star.constellation}) · mag{' '}
                    {item.star.magnitude.toFixed(2)}
                  </option>
                ))}
              </select>
            </label>

            {selectedStar ? (
              <div className="superficie-elevada borde-fino p-3.5 rounded-xl space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base leading-tight flex items-center gap-2 text-[var(--texto-principal)]">
                      <span
                        className="w-3 h-3 rounded-full inline-block shrink-0 border border-[var(--borde-sutil)]"
                        style={{
                          backgroundColor:
                            tema === 'rojo'
                              ? '#ef4444'
                              : getSpectralColor(selectedStar.star.spectralClass),
                        }}
                        aria-hidden="true"
                      />
                      {selectedStar.star.name}
                    </h3>
                    <p className="text-xs text-[var(--texto-secundario)] mt-0.5">
                      {obtenerNombreConstelacionIAU(selectedStar.star.constellation)} (
                      {selectedStar.star.constellation})
                    </p>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] shrink-0">
                    {selectedStar.horizontal.altitudeDeg < 0
                      ? 'Bajo horizonte'
                      : selectedStar.visible
                        ? 'Visible'
                        : 'Filtrada'}
                  </span>
                </div>

                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/60">
                    <dt className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                      Magnitud
                    </dt>
                    <dd className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] mt-0.5">
                      {selectedStar.star.magnitude.toFixed(2)}
                    </dd>
                  </div>
                  <div className="p-2.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/60">
                    <dt className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                      Clase espectral
                    </dt>
                    <dd className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] mt-0.5">
                      {getSpectralLabel(selectedStar.star.spectralClass)}
                    </dd>
                  </div>
                  <div className="p-2.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/60">
                    <dt className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                      Altitud
                    </dt>
                    <dd className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] mt-0.5">
                      {selectedStar.horizontal.altitudeDeg.toFixed(1)}°
                    </dd>
                  </div>
                  <div className="p-2.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/60">
                    <dt className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                      Azimut
                    </dt>
                    <dd className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] mt-0.5">
                      {selectedStar.horizontal.azimuthDeg.toFixed(1)}°{' '}
                      {azimuthToCardinal(selectedStar.horizontal.azimuthDeg)}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="text-xs text-[var(--texto-secundario)] leading-relaxed">
                Selecciona una estrella en el planisferio o desde la lista desplegable
                para ver su constelación, magnitud, tipo espectral y posición horizontal
                exacta.
              </p>
            )}
          </div>

          {/* Ubicación sincronizada con el observatorio global (presets Norte/Sur + coordenadas manuales) */}
          <div className={`p-4 rounded-2xl border ${cardClass} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold text-xs uppercase tracking-wider opacity-75 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                Ubicación del observador
              </h2>
              <div className="flex items-center gap-2">
                {usaUbicacionLocal && (
                  <button
                    type="button"
                    onClick={handleUsarObservatorioGlobal}
                    className="text-xs underline underline-offset-2 opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    Observatorio global
                  </button>
                )}
                <button
                  type="button"
                  aria-expanded={editingLocation}
                  onClick={() => setEditingLocation((prev) => !prev)}
                  className="text-xs underline underline-offset-2 opacity-80 hover:opacity-100 cursor-pointer"
                >
                  {editingLocation ? 'Ocultar' : 'Cambiar'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESETS_UBICACION.map((preset) => {
                const isActive =
                  Math.abs(observer.latitude - preset.latitude) < 0.01 &&
                  Math.abs(observer.longitude - preset.longitude) < 0.01;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => handleSelectPreset(preset)}
                    className={`px-2.5 min-h-11 sm:min-h-9 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors motion-reduce:transition-none ${getAccentButtonClass(
                      tema,
                      isActive
                    )}`}
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>

            {editingLocation && (
              <form
                onSubmit={handleApplyLocation}
                className="space-y-2.5 pt-2 border-t border-current/15"
                noValidate
              >
                <label className="block space-y-1 text-xs">
                  <span className="opacity-75">Nombre</span>
                  <input
                    type="text"
                    maxLength={48}
                    value={nameInput}
                    onChange={(e) => actualizarCampoBorrador('nombre', e.target.value)}
                    className={`w-full min-h-11 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent text-xs ${inputSchemeClass}`}
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1 text-xs">
                    <span className="opacity-75">Latitud (°)</span>
                    <input
                      type="number"
                      step="0.0001"
                      min={-90}
                      max={90}
                      value={latInput}
                      onChange={(e) => actualizarCampoBorrador('latitud', e.target.value)}
                      className={`w-full min-h-11 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent font-mono text-xs ${inputSchemeClass}`}
                    />
                  </label>
                  <label className="block space-y-1 text-xs">
                    <span className="opacity-75">Longitud (°)</span>
                    <input
                      type="number"
                      step="0.0001"
                      min={-180}
                      max={180}
                      value={lonInput}
                      onChange={(e) => actualizarCampoBorrador('longitud', e.target.value)}
                      className={`w-full min-h-11 px-2.5 py-1 rounded-lg border border-current/25 bg-transparent font-mono text-xs ${inputSchemeClass}`}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className={`w-full min-h-11 rounded-lg border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${getAccentButtonClass(
                    tema,
                    true
                  )}`}
                >
                  Aplicar coordenadas
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>

      {/* Hoja A4 ahorro de tinta aislada exclusivamente para @media print */}
      <article
        data-hoja-impresion-carta="true"
        aria-label="Hoja A4 imprimible de la Carta Estelar"
        className="hoja-impresion-carta hidden print:block"
      >
        {metadatosImpresion && (
          <div className="hoja-impresion-carta-contenido">
            <header className="hoja-impresion-carta-cabecera">
              <div>
                <h1>{metadatosImpresion.titulo}</h1>
                <p className="hoja-impresion-carta-subtitulo">
                  {metadatosImpresion.subtituloUbicacion}
                </p>
              </div>
              <div className="hoja-impresion-carta-fecha dato-tabular">
                <div>{metadatosImpresion.fechaHoraIana}</div>
                <div>Zona horaria: {metadatosImpresion.zonaHorariaIana}</div>
              </div>
            </header>

            <dl className="hoja-impresion-carta-metadatos dato-tabular">
              <div>
                <dt>Cielo y Luna</dt>
                <dd>{metadatosImpresion.textoCieloBortle}</dd>
              </div>
              <div>
                <dt>Equipo evaluado</dt>
                <dd>{metadatosImpresion.textoEquipoActivo}</dd>
              </div>
              <div>
                <dt>Horizonte local</dt>
                <dd>{metadatosImpresion.textoHorizonte}</dd>
              </div>
              <div>
                <dt>Filtro DSO ({metadatosImpresion.conteoVisibles})</dt>
                <dd>
                  {metadatosImpresion.textoFiltroObservabilidad} ·{' '}
                  {metadatosImpresion.modoEspejo ? 'Espejo E–O activo' : 'Orientación celeste'}
                </dd>
              </div>
            </dl>

            <div className="hoja-impresion-carta-figura">
              {metadatosImpresion.dataUrlImagenCarta ? (
                <img
                  src={metadatosImpresion.dataUrlImagenCarta}
                  alt={`Carta estelar imprimible A4 ahorro de tinta para ${metadatosImpresion.subtituloUbicacion} (${metadatosImpresion.fechaHoraIana}, ${metadatosImpresion.zonaHorariaIana})`}
                  className="hoja-impresion-carta-imagen"
                />
              ) : (
                <p className="hoja-impresion-carta-aviso">
                  No se pudo generar la imagen de la carta en este entorno.
                </p>
              )}
            </div>

            <footer className="hoja-impresion-carta-leyenda">
              <p>
                <strong>Leyenda:</strong> Círculo continuo = DSO cómodo (Fácil/Moderada) · Rombo
                discontinuo = Reto / parcial por horizonte · Franja sombreada = Obstrucción de
                horizonte local · {metadatosImpresion.modoEspejo ? 'N↑ O← E→ (Espejo E–O)' : 'N↑ E← O→'}.
              </p>
              <p>
                ConSidera Astro · Estimación orientativa basada en modelo astronómico offline,
                escala Bortle, apertura declarada y perfil de horizonte local.
              </p>
            </footer>
          </div>
        )}
      </article>
    </section>
  );
}

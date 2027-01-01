import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { calcularProximosEventos } from '../core/eventsCalculator';
import {
  calcularCielo,
  calcularEstadoSolar,
  calcularTransitoCuerpo,
  calcularTrayectoriaAstro,
} from '../core/skyCalculator';
import { obtenerCondicionesMeteo } from '../core/weatherService';
import { resolverColoresEstrellaBV } from '../data/celestialDetails';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import { obtenerObjetoNgcIcPorId } from '../data/ngcIcCurado';
import { useCelestialFocus } from '../hooks/useCelestialFocus';
import { useFavoritosUbicacion } from '../hooks/useFavoritosUbicacion';
import {
  FILTROS_CATALOGO_POR_DEFECTO,
  useFiltrosCatalogo,
} from '../hooks/useFiltrosCatalogo';
import { useLocation } from '../hooks/useLocation';
import { useLunarData } from '../hooks/useLunarData';
import { useMaletinOptico } from '../hooks/useMaletinOptico';
import { usePantallaActiva } from '../hooks/usePantallaActiva';
import { usePerfilHorizonte } from '../hooks/usePerfilHorizonte';
import {
  usePlanificadorSesion,
  type EntradaObjetivoSesion,
} from '../hooks/usePlanificadorSesion';
import { usePreferenciasMapa } from '../hooks/usePreferenciasMapa';
import { COLOR_TEMA_META, useTemaVisual } from '../hooks/useTemaVisual';
import { useTodayHighlights } from '../hooks/useTodayHighlights';
import type {
  ClaveDiaCivil,
  CondicionesMeteo,
  ConfiguracionEncuadreBoveda,
  ContextoRegistroCuaderno,
  CuerpoCeleste,
  DatosLunares,
  EfemeridesTransito,
  FiltrosCatalogo,
  MetadatosExportacionSesion,
  ObjetivoBrujula,
  ObjetivoPlanificado,
  SeccionActiva,
  SeccionHeredada,
  SubpanelCielo,
  SubpanelExplorar,
  SubpanelHerramientas,
  TemaVisual,
  Ubicacion,
} from '../types/astronomy';
import { normalizarSeccionActiva } from '../types/astronomy';
import type { OpcionesSeleccionAstro } from '../types/celestialDetails';
import type {
  ContextoSeleccionadoDetalle,
  ValorContextoObservatorio,
  VelocidadTimeLapse,
} from '../types/observatorio';
import type { WeatherAlertCoordinates } from '../types/weatherAlerts';
import {
  calcularCalidadCielo,
  normalizarEscalaBortle,
} from '../utils/astronomia/calidadCielo';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';
import {
  calcularInstanteHoraLocalObservatorio,
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
  obtenerFechaReferenciaDiaCivil,
} from '../utils/lunarCalculations';

const ObservatorioContext = createContext<ValorContextoObservatorio | null>(null);

function obtenerConstelacionEstrella(idEstrella: string): string {
  const partes = idEstrella.trim().split(/\s+/);
  const sufijo = partes[partes.length - 1] ?? '';
  if (sufijo.length === 3) {
    return obtenerNombreConstelacionIAU(sufijo.toUpperCase());
  }
  return '—';
}

function construirObjetivoPlaneta(cuerpo: CuerpoCeleste): EntradaObjetivoSesion | null {
  if (cuerpo.tipo !== 'planeta') return null;
  if (typeof cuerpo.raHoras !== 'number' || typeof cuerpo.decGrados !== 'number') {
    return null;
  }
  return {
    id: `planeta-${cuerpo.id}`,
    codigo: cuerpo.nombre,
    nombre: cuerpo.nombre,
    categoria: 'planeta',
    magnitud: cuerpo.magnitud,
    constelacion: cuerpo.constelacionIAU
      ? obtenerNombreConstelacionIAU(cuerpo.constelacionIAU)
      : 'Eclíptica',
    raHoras: cuerpo.raHoras,
    decGrados: cuerpo.decGrados,
  };
}

export interface ObservatoryProviderProps {
  children: ReactNode;
  fechaInicial?: Date;
}

export function ObservatoryProvider({
  children,
  fechaInicial,
}: ObservatoryProviderProps) {
  const {
    ubicacion: ubicacionCruda,
    coordinates,
    cargandoGPS,
    errorGPS,
    estadoPermisoUbicacion,
    actualizarUbicacion: actualizarUbicacionHook,
    detectarGPS: detectarGPSHook,
    limpiarErrorGPS,
    restablecerUbicacion,
  } = useLocation();

  const [fechaSeleccionada, setFechaSeleccionada] = useState<Date>(() =>
    fechaInicial && !Number.isNaN(fechaInicial.getTime())
      ? new Date(fechaInicial.getTime())
      : new Date()
  );
  const [timeLapseActivo, setTimeLapseActivo] = useState(false);
  const [velocidadTimeLapse, setVelocidadTimeLapse] = useState<VelocidadTimeLapse>(15);
  const [contadorFoco, setContadorFoco] = useState(0);

  const { tema, setTema, restablecerTema } = useTemaVisual();
  const {
    pantallaActiva,
    soportada: pantallaActivaSoportada,
    errorPantallaActiva,
    alternarPantallaActiva,
  } = usePantallaActiva();

  const [seccionActiva, setSeccionActivaEstado] = useState<SeccionActiva>('cielo');
  const [subpanelCielo, setSubpanelCielo] = useState<SubpanelCielo>('meteorologia');
  const [subpanelExplorar, setSubpanelExplorar] = useState<SubpanelExplorar>('destacados');
  const [subpanelHerramientas, setSubpanelHerramientas] =
    useState<SubpanelHerramientas>('telescopio');
  const [solicitudDesplazamiento, setSolicitudDesplazamiento] = useState<{
    idDestino: string;
  } | null>(null);
  const [brujulaAbierta, setBrujulaAbierta] = useState(false);
  const [objetivoBrujulaExterno, setObjetivoBrujulaExterno] = useState<ObjetivoBrujula | null>(
    null
  );
  const [planificadorAbierto, setPlanificadorAbierto] = useState(false);
  const [hojaCampoAbierta, setHojaCampoAbierta] = useState(false);
  const [cuadernoAbierto, setCuadernoAbierto] = useState(false);
  const [contextoInicialCuaderno, setContextoInicialCuaderno] =
    useState<ContextoRegistroCuaderno | null>(null);
  const [contadorMeteorosAbierto, setContadorMeteorosAbierto] = useState(false);
  const [lluviaPreseleccionadaId, setLluviaPreseleccionadaId] = useState<string | null>(null);
  const [encuadreBoveda, setEncuadreBoveda] = useState<ConfiguracionEncuadreBoveda | null>(null);
  const [filtrosCatalogo, setFiltrosCatalogo] = useState<FiltrosCatalogo>(
    FILTROS_CATALOGO_POR_DEFECTO
  );
  const [avisoReset, setAvisoReset] = useState<string | null>(null);
  const [avisoBortleGPS, setAvisoBortleGPS] = useState<string | null>(null);
  const hayModalAbierto =
    brujulaAbierta ||
    planificadorAbierto ||
    hojaCampoAbierta ||
    cuadernoAbierto ||
    contadorMeteorosAbierto;

  // Sincronización explícita de <meta name="theme-color"> (#020617, #dbeafe, #000000)
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const metaThemeColor = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]'
    );
    if (metaThemeColor) {
      metaThemeColor.content = COLOR_TEMA_META[tema];
    }
  }, [tema]);

  const bortleActual = normalizarEscalaBortle(ubicacionCruda.bortle);
  const zonaHorariaActiva = normalizarZonaHoraria(
    ubicacionCruda.timezone ?? coordinates.timezone,
    ubicacionCruda.latitud,
    ubicacionCruda.longitud
  );

  const ubicacion = useMemo<Ubicacion>(
    () => ({
      ...ubicacionCruda,
      bortle: bortleActual,
      timezone: zonaHorariaActiva,
    }),
    [ubicacionCruda, bortleActual, zonaHorariaActiva]
  );

  const actualizarUbicacion = useCallback(
    (nueva: Ubicacion) => {
      setAvisoReset(null);
      setAvisoBortleGPS(null);
      const bortle = normalizarEscalaBortle(nueva.bortle);
      const timezone = normalizarZonaHoraria(
        nueva.timezone,
        nueva.latitud,
        nueva.longitud
      );
      actualizarUbicacionHook({ ...nueva, bortle, timezone });
    },
    [actualizarUbicacionHook]
  );

  const {
    perfilHorizonte,
    resumenPerfilHorizonte,
    establecerPerfilHorizonte,
    aplicarPresetHorizonte,
    actualizarSectorHorizonte,
    rotarPerfilHorizonte,
    restablecerPerfilHorizonte,
  } = usePerfilHorizonte();

  const {
    maletinOptico,
    resumenTrenOpticoActivo,
    errorAlmacenamientoMaletin,
    limpiarErrorAlmacenamientoMaletin,
    agregarTelescopioMaletin,
    actualizarTelescopioMaletin,
    eliminarTelescopioMaletin,
    agregarOcularMaletin,
    actualizarOcularMaletin,
    eliminarOcularMaletin,
    agregarBarlowMaletin,
    actualizarBarlowMaletin,
    eliminarBarlowMaletin,
    agregarCamaraMaletin,
    actualizarCamaraMaletin,
    eliminarCamaraMaletin,
    seleccionarEquipoActivoMaletin,
    intercambiarOcularesActivosMaletin,
    restablecerMaletinOptico,
  } = useMaletinOptico();

  const {
    favoritos,
    avisoFavorito,
    limpiarAvisoFavorito,
    guardarFavorito: guardarFavoritoHook,
    eliminarFavorito,
    seleccionarFavorito: seleccionarFavoritoHook,
    restablecerFavoritos,
  } = useFavoritosUbicacion({
    onSeleccionarUbicacion: actualizarUbicacion,
    onSeleccionarPerfilHorizonte: establecerPerfilHorizonte,
  });

  const limpiarAvisosUbicacion = useCallback(() => {
    limpiarErrorGPS();
    limpiarAvisoFavorito();
    setAvisoReset(null);
    setAvisoBortleGPS(null);
  }, [limpiarErrorGPS, limpiarAvisoFavorito]);

  const guardarFavorito = useCallback(
    (candidata: Ubicacion | null): boolean => {
      setAvisoReset(null);
      return guardarFavoritoHook(
        candidata,
        resumenPerfilHorizonte.esDespejado ? undefined : perfilHorizonte
      );
    },
    [guardarFavoritoHook, resumenPerfilHorizonte.esDespejado, perfilHorizonte]
  );

  const seleccionarFavorito = useCallback(
    (favoritoOId: Parameters<typeof seleccionarFavoritoHook>[0]) => {
      limpiarAvisosUbicacion();
      return seleccionarFavoritoHook(favoritoOId);
    },
    [limpiarAvisosUbicacion, seleccionarFavoritoHook]
  );

  const detectarGPS = useCallback(
    (onUbicacionResuelta?: (nueva: Ubicacion) => void) => {
      limpiarAvisosUbicacion();
      detectarGPSHook({
        onResuelta: (nuevaUbicacion) => {
          setAvisoBortleGPS(
            'Ubicación fijada por GPS. Revisa la escala Bortle (1–9) si has cambiado de entorno lumínico.'
          );
          onUbicacionResuelta?.(nuevaUbicacion);
        },
      });
    },
    [detectarGPSHook, limpiarAvisosUbicacion]
  );

  const cerrarAvisoBortleGPS = useCallback(() => {
    setAvisoBortleGPS(null);
  }, []);

  const establecerFecha = useCallback((nuevaFecha: Date) => {
    if (!(nuevaFecha instanceof Date) || Number.isNaN(nuevaFecha.getTime())) return;
    setTimeLapseActivo(false);
    setFechaSeleccionada(new Date(nuevaFecha.getTime()));
  }, []);

  const alternarTimeLapse = useCallback(() => {
    setTimeLapseActivo((prev) => !prev);
  }, []);

  const cambiarVelocidadTimeLapse = useCallback((velocidad: VelocidadTimeLapse) => {
    if (velocidad !== 15 && velocidad !== 60) return;
    setVelocidadTimeLapse(velocidad);
  }, []);

  const ajustarTiempoRapido = useCallback(
    (modo: 'ahora' | 'noche' | 'mas1h') => {
      setTimeLapseActivo(false);
      if (modo === 'ahora') {
        setFechaSeleccionada(new Date());
        return;
      }
      if (modo === 'noche') {
        setFechaSeleccionada(
          calcularInstanteHoraLocalObservatorio(new Date(), 23, 30, zonaHorariaActiva)
        );
        return;
      }
      setFechaSeleccionada((prev) => {
        const baseMs = Number.isNaN(prev.getTime()) ? Date.now() : prev.getTime();
        return new Date(baseMs + 3_600_000);
      });
    },
    [zonaHorariaActiva]
  );

  useEffect(() => {
    if (!timeLapseActivo) return;
    const intervalo = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setFechaSeleccionada((prev) => {
        const baseMs = Number.isNaN(prev.getTime()) ? Date.now() : prev.getTime();
        return new Date(baseMs + velocidadTimeLapse * 60_000);
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalo);
    };
  }, [timeLapseActivo, velocidadTimeLapse]);

  const {
    selectedBodyId,
    isFocusActive,
    isSheetOpen,
    sheetStatus,
    sheetData,
    errorMessage,
    selectBody,
    toggleSheet,
    clearFocus,
  } = useCelestialFocus({
    disableEscapeKey: hayModalAbierto,
  });

  const seleccionarAstro = useCallback(
    (id: string | null, opciones?: OpcionesSeleccionAstro) => {
      if (id === null) {
        clearFocus();
        return;
      }
      selectBody(id, opciones);
      setContadorFoco((prev) => prev + 1);
    },
    [clearFocus, selectBody]
  );

  const { preferencias, toggleCapa, setModoMapa, resetearDatosLocales } =
    usePreferenciasMapa();

  const actualizarFiltrosCatalogo = useCallback(
    (actualizacion: Partial<FiltrosCatalogo>) => {
      setFiltrosCatalogo((prev) => ({ ...prev, ...actualizacion }));
    },
    []
  );

  const resetearFiltrosCatalogo = useCallback(() => {
    setFiltrosCatalogo(FILTROS_CATALOGO_POR_DEFECTO);
  }, []);

  const coordenadasEstables = useMemo<Ubicacion>(
    () => ({
      latitud: ubicacion.latitud,
      longitud: ubicacion.longitud,
      altitud: ubicacion.altitud,
      nombre: '',
      timezone: zonaHorariaActiva,
    }),
    [ubicacion.latitud, ubicacion.longitud, ubicacion.altitud, zonaHorariaActiva]
  );

  const coordenadasAvisosMeteo = useMemo<WeatherAlertCoordinates>(
    () => ({
      latitude: ubicacion.latitud,
      longitude: ubicacion.longitud,
      timezone: zonaHorariaActiva,
      locationName: coordinates.name || ubicacion.nombre,
    }),
    [ubicacion.latitud, ubicacion.longitud, zonaHorariaActiva, coordinates.name, ubicacion.nombre]
  );

  // Clave de día civil YYYY-MM-DD en zona horaria IANA para aislar cálculos pesados en Time-Lapse
  const claveDiaCivil = useMemo<ClaveDiaCivil>(
    () => obtenerClaveDiaCivil(fechaSeleccionada, zonaHorariaActiva),
    [fechaSeleccionada, zonaHorariaActiva]
  );

  const fechaInicioDiaCivil = useMemo(
    () => obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHorariaActiva, 0),
    [claveDiaCivil, zonaHorariaActiva]
  );

  const fechaMediodiaCivil = useMemo(
    () => obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHorariaActiva, 12),
    [claveDiaCivil, zonaHorariaActiva]
  );

  const claveHoraUTC = fechaSeleccionada.toISOString().slice(0, 13);
  const claveConsultaMeteo = `${claveHoraUTC}|${coordenadasEstables.latitud.toFixed(2)}|${coordenadasEstables.longitud.toFixed(2)}|${zonaHorariaActiva}`;
  const [estadoMeteo, setEstadoMeteo] = useState<{
    clave: string;
    datos: CondicionesMeteo | null;
    aviso: string | null;
  }>({
    clave: '',
    datos: null,
    aviso: null,
  });

  const cargandoMeteo = estadoMeteo.clave !== claveConsultaMeteo;

  useEffect(() => {
    const controller = new AbortController();
    const temporizador = window.setTimeout(() => {
      obtenerCondicionesMeteo(
        new Date(`${claveHoraUTC}:00:00Z`),
        coordenadasEstables,
        controller.signal
      )
        .then(({ datos, aviso }) => {
          if (controller.signal.aborted) return;
          setEstadoMeteo({ clave: claveConsultaMeteo, datos, aviso });
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          if (controller.signal.aborted) return;
          setEstadoMeteo({
            clave: claveConsultaMeteo,
            datos: null,
            aviso: 'No se pudo obtener la previsión meteorológica.',
          });
        });
    }, 400);

    return () => {
      window.clearTimeout(temporizador);
      controller.abort();
    };
  }, [claveConsultaMeteo, claveHoraUTC, coordenadasEstables]);

  const estadoSolar = useMemo(
    () => calcularEstadoSolar(fechaSeleccionada, coordenadasEstables),
    [fechaSeleccionada, coordenadasEstables]
  );

  const cuerpos = useMemo(
    () => calcularCielo(fechaSeleccionada, coordenadasEstables),
    [fechaSeleccionada, coordenadasEstables]
  );

  // Anclado al mediodía civil para no recalcular orto/ocaso/fases por segundo durante Time-Lapse
  const { lunarData } = useLunarData(coordinates, fechaMediodiaCivil, ubicacion.altitud);

  const {
    items: destacadosHoy,
    isLoading: cargandoDestacados,
    error: errorDestacados,
    lastUpdated: destacadosActualizadosEn,
    refetch: recargarDestacados,
  } = useTodayHighlights(coordinates, lunarData, {
    referenceDate: fechaInicioDiaCivil,
    claveDiaCivil,
    altitudeMeters: ubicacion.altitud,
    bortle: bortleActual,
    meteo: estadoMeteo.datos,
  });

  const datosLunares = useMemo<DatosLunares>(() => {
    const luna = cuerpos.find((c) => c.tipo === 'luna');
    if (!luna) {
      return {
        iluminacion: lunarData ? lunarData.illumination / 100 : 0,
        altitudGrados: -90,
        faseNombre: lunarData?.phaseName ?? 'Luna Nueva',
      };
    }
    return {
      iluminacion: (luna.iluminacion ?? (lunarData ? lunarData.illumination : 0)) / 100,
      altitudGrados: luna.altitud,
      faseNombre: luna.faseLunar ?? lunarData?.phaseName ?? 'Luna',
    };
  }, [cuerpos, lunarData]);

  const calidadCielo = useMemo(
    () => calcularCalidadCielo(estadoMeteo.datos?.nubesTotal ?? 0, bortleActual, datosLunares),
    [estadoMeteo.datos?.nubesTotal, bortleActual, datosLunares]
  );

  const {
    estrellas,
    messier,
    constelaciones,
    estrellasCompletas,
    messierCompletos,
    constelacionesCompletas,
    magnitudLimiteEfectiva,
    totalMessierSobreHorizonte,
  } = useFiltrosCatalogo({
    ubicacion: coordenadasEstables,
    fecha: fechaSeleccionada,
    magnitudLimiteVisible: calidadCielo.magnitudLimiteVisible,
    filtros: filtrosCatalogo,
  });

  const contextoSeleccionado = useMemo<ContextoSeleccionadoDetalle>(() => {
    if (!selectedBodyId) {
      return {
        astro: null,
        ephemeris: null,
        fallbackName: 'Objeto celeste',
        fallbackSubtitle: 'Catálogo astronómico',
      };
    }

    const cuerpo = cuerpos.find((c) => c.id === selectedBodyId);
    if (cuerpo) {
      return {
        astro: { id: cuerpo.id, nombre: cuerpo.nombre, categoria: 'cuerpo' },
        ephemeris: {
          azimuthDeg: cuerpo.acimut,
          altitudeDeg: cuerpo.altitud,
          isAboveHorizon: cuerpo.altitud > 0,
          magnitude: cuerpo.magnitud,
        },
        fallbackName: cuerpo.nombre,
        fallbackSubtitle: cuerpo.tipo === 'luna' ? 'Luna' : 'Planeta del Sistema Solar',
      };
    }

    const constelacion = constelacionesCompletas.find((c) => c.codigo === selectedBodyId);
    if (constelacion) {
      const tieneVisible = constelacion.segmentos.some(
        (s) => s.desde.altitud >= 0 && s.hasta.altitud >= 0
      );
      return {
        astro: {
          id: constelacion.codigo,
          nombre: constelacion.nombreEs,
          categoria: 'constelacion',
        },
        ephemeris: {
          azimuthDeg: constelacion.centroAcimut,
          altitudeDeg: constelacion.centroAltitud,
          isAboveHorizon: tieneVisible || constelacion.centroAltitud >= 0,
        },
        fallbackName: constelacion.nombreEs,
        fallbackSubtitle: `Constelación IAU · ${constelacion.nombreLatin} (${constelacion.codigo})`,
      };
    }

    const objMessier = messierCompletos.find((m) => m.id === selectedBodyId);
    if (objMessier) {
      const nombreMessier = objMessier.nombreComun
        ? `${objMessier.id} · ${objMessier.nombreComun}`
        : `${objMessier.id} · ${objMessier.nombreNGC}`;
      return {
        astro: { id: objMessier.id, nombre: nombreMessier, categoria: 'messier' },
        ephemeris: {
          azimuthDeg: objMessier.acimut,
          altitudeDeg: objMessier.altitud,
          isAboveHorizon: objMessier.altitud >= 0,
          magnitude: objMessier.magnitud,
        },
        fallbackName: nombreMessier,
        fallbackSubtitle: `${objMessier.tipo} (${objMessier.nombreNGC}) · ${obtenerNombreConstelacionIAU(
          objMessier.constelacionIAU
        )}`,
      };
    }

    const estrella = estrellasCompletas.find((e) => e.id === selectedBodyId);
    if (estrella) {
      const nombreEstrella = estrella.nombre ?? estrella.id;
      return {
        astro: { id: estrella.id, nombre: nombreEstrella, categoria: 'estrella' },
        ephemeris: {
          azimuthDeg: estrella.acimut,
          altitudeDeg: estrella.altitud,
          isAboveHorizon: estrella.altitud >= 0,
          magnitude: estrella.magnitud,
          indiceColorBV: estrella.indiceColorBV,
        },
        fallbackName: nombreEstrella,
        fallbackSubtitle: `Estrella (${estrella.id}) · ${obtenerConstelacionEstrella(estrella.id)}`,
      };
    }

    return {
      astro: null,
      ephemeris: null,
      fallbackName: selectedBodyId,
      fallbackSubtitle: 'Catálogo astronómico',
    };
  }, [selectedBodyId, cuerpos, constelacionesCompletas, messierCompletos, estrellasCompletas]);

  const astroSeleccionado = contextoSeleccionado.astro;

  const {
    objetivosPlanificados,
    idsEnSesion,
    totalObjetivos: totalObjetivosSesion,
    toggleObjetivo,
    anadirObjetivosSinDuplicar: anadirObjetivosAlPlan,
    marcarObservado,
    actualizarNota,
    limpiarSesion,
  } = usePlanificadorSesion({
    latitud: coordenadasEstables.latitud,
    longitud: coordenadasEstables.longitud,
    fechaReferencia: fechaMediodiaCivil,
    timezone: zonaHorariaActiva,
    claveDiaCivil,
  });

  // Anclado a fechaMediodiaCivil (claveDiaCivil IANA) para no recalcular metadatos por segundo en Time-Lapse
  const metadatosSesion = useMemo<MetadatosExportacionSesion>(
    () => ({
      ubicacionNombre: ubicacion.nombre || 'Observatorio sin nombre',
      bortle: bortleActual,
      faseLunar: datosLunares.faseNombre,
      fecha: fechaMediodiaCivil,
      timezone: zonaHorariaActiva,
    }),
    [ubicacion.nombre, bortleActual, datosLunares.faseNombre, fechaMediodiaCivil, zonaHorariaActiva]
  );

  const objetivoDetalleSeleccionado = useMemo<EntradaObjetivoSesion | null>(() => {
    if (!astroSeleccionado || astroSeleccionado.categoria === 'constelacion') return null;
    if (astroSeleccionado.categoria === 'messier') {
      const obj = messierCompletos.find((m) => m.id === astroSeleccionado.id);
      if (!obj) return null;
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
    if (astroSeleccionado.categoria === 'estrella') {
      const estrella = estrellasCompletas.find((e) => e.id === astroSeleccionado.id);
      if (!estrella) return null;
      return {
        id: `estrella-${estrella.id}`,
        codigo: estrella.nombre ?? estrella.id,
        nombre: estrella.nombre ? `${estrella.nombre} (${estrella.id})` : estrella.id,
        categoria: 'estrella',
        magnitud: estrella.magnitud,
        constelacion: obtenerConstelacionEstrella(estrella.id),
        raHoras: estrella.raHoras,
        decGrados: estrella.decGrados,
      };
    }
    const cuerpo = cuerpos.find((c) => c.id === astroSeleccionado.id);
    if (!cuerpo) return null;
    return construirObjetivoPlaneta(cuerpo);
  }, [astroSeleccionado, messierCompletos, estrellasCompletas, cuerpos]);

  const trayectoriaAstro = useMemo(
    () =>
      astroSeleccionado
        ? calcularTrayectoriaAstro(astroSeleccionado, fechaSeleccionada, coordenadasEstables)
        : [],
    [astroSeleccionado, fechaSeleccionada, coordenadasEstables]
  );

  const idCuerpoSeleccionado =
    astroSeleccionado?.categoria === 'cuerpo' ? astroSeleccionado.id : null;

  const transitoSeleccionado = useMemo<EfemeridesTransito | null>(() => {
    if (!idCuerpoSeleccionado) return null;
    return calcularTransitoCuerpo(
      idCuerpoSeleccionado,
      fechaMediodiaCivil,
      coordenadasEstables
    );
  }, [idCuerpoSeleccionado, fechaMediodiaCivil, coordenadasEstables]);

  const eventos = useMemo(
    () => calcularProximosEventos(fechaInicioDiaCivil, coordenadasEstables),
    [fechaInicioDiaCivil, coordenadasEstables]
  );

  const objetivoBrujula = useMemo<ObjetivoBrujula | null>(() => {
    if (objetivoBrujulaExterno) {
      return objetivoBrujulaExterno;
    }
    if (!astroSeleccionado) return null;
    if (astroSeleccionado.categoria === 'cuerpo') {
      const cuerpo = cuerpos.find((c) => c.id === astroSeleccionado.id);
      if (!cuerpo || cuerpo.altitud <= 0 || !Number.isFinite(cuerpo.acimut)) return null;
      return {
        id: cuerpo.id,
        nombre: cuerpo.nombre,
        acimut: cuerpo.acimut,
        altitud: cuerpo.altitud,
        color: cuerpo.color,
      };
    }
    if (astroSeleccionado.categoria === 'estrella') {
      const estrella = estrellasCompletas.find((e) => e.id === astroSeleccionado.id);
      if (!estrella || estrella.altitud <= 0 || !Number.isFinite(estrella.acimut)) {
        return null;
      }
      return {
        id: `estrella-${estrella.id}`,
        nombre: estrella.nombre ?? estrella.id,
        acimut: estrella.acimut,
        altitud: estrella.altitud,
        color: resolverColoresEstrellaBV(estrella.indiceColorBV, 'oscuro').colorPrimario,
      };
    }
    if (astroSeleccionado.categoria === 'constelacion') {
      const constelacion = constelacionesCompletas.find(
        (c) => c.codigo === astroSeleccionado.id
      );
      if (
        !constelacion ||
        constelacion.centroAltitud <= 0 ||
        !Number.isFinite(constelacion.centroAcimut)
      ) {
        return null;
      }
      return {
        id: `constelacion-${constelacion.codigo}`,
        nombre: constelacion.nombreEs,
        acimut: constelacion.centroAcimut,
        altitud: constelacion.centroAltitud,
        color: '#38bdf8',
      };
    }
    const objMessier = messierCompletos.find((m) => m.id === astroSeleccionado.id);
    if (!objMessier || objMessier.altitud <= 0 || !Number.isFinite(objMessier.acimut)) {
      return null;
    }
    const nombreMessier = objMessier.nombreComun
      ? `${objMessier.id} · ${objMessier.nombreComun}`
      : `${objMessier.id} · ${objMessier.nombreNGC}`;
    return {
      id: `messier-${objMessier.id}`,
      nombre: nombreMessier,
      acimut: objMessier.acimut,
      altitud: objMessier.altitud,
      color: '#34d399',
    };
  }, [
    objetivoBrujulaExterno,
    astroSeleccionado,
    cuerpos,
    constelacionesCompletas,
    estrellasCompletas,
    messierCompletos,
  ]);

  const setSeccionActiva = useCallback((seccion: SeccionActiva | SeccionHeredada) => {
    // Migra identificadores heredados de v1.3.0 ('observatorio' → 'cielo', 'carta' → 'explorar')
    const normalizada = normalizarSeccionActiva(seccion);
    if (normalizada === null) return;
    setSeccionActivaEstado(normalizada);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({
        top: 0,
        behavior: detectarMovimientoReducido() ? 'auto' : 'smooth',
      });
    }
  }, []);

  // Desplaza a un destino tras el commit en que se monta la sección que lo contiene.
  // Cada solicitud es un objeto nuevo, por lo que el efecto se ejecuta una sola vez por petición.
  useEffect(() => {
    if (solicitudDesplazamiento === null || typeof document === 'undefined') return;
    const destino = document.getElementById(solicitudDesplazamiento.idDestino);
    if (!destino || typeof destino.scrollIntoView !== 'function') return;
    destino.scrollIntoView({
      behavior: detectarMovimientoReducido() ? 'auto' : 'smooth',
      block: 'start',
    });
  }, [solicitudDesplazamiento]);

  const abrirBrujula = useCallback(() => {
    setObjetivoBrujulaExterno(null);
    setBrujulaAbierta(true);
  }, []);
  const cerrarBrujula = useCallback(() => {
    setBrujulaAbierta(false);
    setObjetivoBrujulaExterno(null);
  }, []);

  const apuntarEnBrujulaDesdeFicha = useCallback(() => {
    setObjetivoBrujulaExterno(null);
    toggleSheet(false);
    setBrujulaAbierta(true);
  }, [toggleSheet]);

  const apuntarObjetivoEnBrujula = useCallback((objetivo: ObjetivoBrujula) => {
    if (!Number.isFinite(objetivo.acimut) || !Number.isFinite(objetivo.altitud)) return;
    setObjetivoBrujulaExterno(objetivo);
    setBrujulaAbierta(true);
  }, []);

  const abrirPlanificador = useCallback(() => setPlanificadorAbierto(true), []);
  const cerrarPlanificador = useCallback(() => setPlanificadorAbierto(false), []);
  const abrirHojaCampo = useCallback(() => setHojaCampoAbierta(true), []);
  const cerrarHojaCampo = useCallback(() => setHojaCampoAbierta(false), []);

  const abrirCuaderno = useCallback(() => {
    setContextoInicialCuaderno(null);
    setCuadernoAbierto(true);
  }, []);
  const abrirCuadernoConContexto = useCallback((contexto: ContextoRegistroCuaderno) => {
    setContextoInicialCuaderno(contexto);
    setCuadernoAbierto(true);
  }, []);
  const cerrarCuaderno = useCallback(() => {
    setCuadernoAbierto(false);
    setContextoInicialCuaderno(null);
  }, []);

  const abrirCuadernoDesdeFicha = useCallback(() => {
    toggleSheet(false);
    setContextoInicialCuaderno(null);
    setCuadernoAbierto(true);
  }, [toggleSheet]);

  const abrirContadorMeteoros = useCallback((lluviaId?: string) => {
    setLluviaPreseleccionadaId(lluviaId ?? null);
    setContadorMeteorosAbierto(true);
  }, []);

  const cerrarContadorMeteoros = useCallback(() => {
    setContadorMeteorosAbierto(false);
  }, []);

  const irASimuladorTelescopio = useCallback(() => {
    toggleSheet(false);
    setSeccionActivaEstado('herramientas');
    setSubpanelHerramientas('telescopio');
    setSolicitudDesplazamiento({ idDestino: 'simulador-telescopio' });
  }, [toggleSheet]);

  const irAEstudioAstrofoto = useCallback(
    (astroId?: string) => {
      toggleSheet(false);
      if (astroId && astroId.trim().length > 0) {
        seleccionarAstro(astroId.trim(), { abrirFicha: false });
      }
      setSeccionActivaEstado('herramientas');
      setSubpanelHerramientas('astrofoto');
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({
          top: 0,
          behavior: detectarMovimientoReducido() ? 'auto' : 'smooth',
        });
      }
    },
    [toggleSheet, seleccionarAstro]
  );

  const limpiarEncuadreBoveda = useCallback(() => {
    setEncuadreBoveda(null);
  }, []);

  const irASesionGuiada = useCallback(() => {
    toggleSheet(false);
    setSeccionActivaEstado('herramientas');
    setSubpanelHerramientas('sesion_guiada');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({
        top: 0,
        behavior: detectarMovimientoReducido() ? 'auto' : 'smooth',
      });
    }
  }, [toggleSheet]);

  const irACieloConAstro = useCallback(
    (astroId?: string, fecha?: Date, opciones?: OpcionesSeleccionAstro) => {
      setSeccionActivaEstado('cielo');
      if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) {
        establecerFecha(fecha);
      }
      if (astroId) {
        const idLimpio = astroId.trim();
        if (idLimpio) {
          if (messierCompletos.some((m) => m.id === idLimpio)) {
            if (!preferencias.capas.messier) {
              toggleCapa('messier', true);
            }
            setFiltrosCatalogo(FILTROS_CATALOGO_POR_DEFECTO);
          } else if (estrellasCompletas.some((e) => e.id === idLimpio)) {
            if (!preferencias.capas.estrellas) {
              toggleCapa('estrellas', true);
            }
          } else if (constelacionesCompletas.some((c) => c.codigo === idLimpio)) {
            if (!preferencias.capas.constelaciones) {
              toggleCapa('constelaciones', true);
            }
          }
          seleccionarAstro(idLimpio, opciones);
        }
      }
    },
    [
      establecerFecha,
      messierCompletos,
      estrellasCompletas,
      constelacionesCompletas,
      preferencias.capas.messier,
      preferencias.capas.estrellas,
      preferencias.capas.constelaciones,
      toggleCapa,
      seleccionarAstro,
    ]
  );

  const localizarObjetivoEnMapa = useCallback(
    (objetivo: ObjetivoPlanificado) => {
      setPlanificadorAbierto(false);
      if (objetivo.categoria === 'messier') {
        irACieloConAstro(objetivo.id.replace(/^messier-/, ''));
      } else if (objetivo.categoria === 'estrella') {
        irACieloConAstro(objetivo.id.replace(/^estrella-/, ''));
      } else if (objetivo.categoria === 'ngc_ic') {
        const objetoNgc = obtenerObjetoNgcIcPorId(objetivo.id);
        irACieloConAstro(objetoNgc?.constelacion);
      } else {
        irACieloConAstro(objetivo.id.replace(/^planeta-/, ''));
      }
    },
    [irACieloConAstro]
  );

  const restablecerDatosObservatorio = useCallback((): Ubicacion => {
    resetearDatosLocales();
    limpiarSesion();
    restablecerFavoritos();
    restablecerPerfilHorizonte();
    restablecerMaletinOptico();
    setAvisoBortleGPS(null);
    setFiltrosCatalogo(FILTROS_CATALOGO_POR_DEFECTO);
    const defecto = restablecerUbicacion();
    restablecerTema();
    setAvisoReset('Datos locales restablecidos a los valores iniciales.');
    return defecto;
  }, [
    resetearDatosLocales,
    limpiarSesion,
    restablecerFavoritos,
    restablecerPerfilHorizonte,
    restablecerMaletinOptico,
    restablecerUbicacion,
    restablecerTema,
  ]);

  const cambiarTema = useCallback(
    (nuevoTema: TemaVisual) => {
      setTema(nuevoTema);
    },
    [setTema]
  );

  const valor = useMemo<ValorContextoObservatorio>(
    () => ({
      ubicacion,
      actualizarUbicacion,
      fechaSeleccionada,
      establecerFecha,
      timeLapseActivo,
      alternarTimeLapse,
      tema,
      cambiarTema,
      astroSeleccionadoId: selectedBodyId,
      seleccionarAstro,
      claveDiaCivil,
      coordinates,
      coordenadasEstables,
      coordenadasAvisosMeteo,
      bortleActual,
      fechaInicioDiaCivil,
      fechaMediodiaCivil,
      velocidadTimeLapse,
      cambiarVelocidadTimeLapse,
      ajustarTiempoRapido,
      seccionActiva,
      setSeccionActiva,
      subpanelCielo,
      setSubpanelCielo,
      subpanelExplorar,
      setSubpanelExplorar,
      subpanelHerramientas,
      setSubpanelHerramientas,
      irACieloConAstro,
      hayModalAbierto,
      brujulaAbierta,
      abrirBrujula,
      cerrarBrujula,
      apuntarEnBrujulaDesdeFicha,
      apuntarObjetivoEnBrujula,
      planificadorAbierto,
      abrirPlanificador,
      cerrarPlanificador,
      hojaCampoAbierta,
      abrirHojaCampo,
      cerrarHojaCampo,
      cuadernoAbierto,
      contextoInicialCuaderno,
      abrirCuaderno,
      abrirCuadernoConContexto,
      cerrarCuaderno,
      abrirCuadernoDesdeFicha,
      contadorMeteorosAbierto,
      lluviaPreseleccionadaId,
      abrirContadorMeteoros,
      cerrarContadorMeteoros,
      irASimuladorTelescopio,
      irAEstudioAstrofoto,
      irASesionGuiada,
      encuadreBoveda,
      setEncuadreBoveda,
      limpiarEncuadreBoveda,
      perfilHorizonte,
      resumenPerfilHorizonte,
      aplicarPresetHorizonte,
      actualizarSectorHorizonte,
      rotarPerfilHorizonte,
      restablecerPerfilHorizonte,
      maletinOptico,
      resumenTrenOpticoActivo,
      errorAlmacenamientoMaletin,
      limpiarErrorAlmacenamientoMaletin,
      agregarTelescopioMaletin,
      actualizarTelescopioMaletin,
      eliminarTelescopioMaletin,
      agregarOcularMaletin,
      actualizarOcularMaletin,
      eliminarOcularMaletin,
      agregarBarlowMaletin,
      actualizarBarlowMaletin,
      eliminarBarlowMaletin,
      agregarCamaraMaletin,
      actualizarCamaraMaletin,
      eliminarCamaraMaletin,
      seleccionarEquipoActivoMaletin,
      intercambiarOcularesActivosMaletin,
      restablecerMaletinOptico,
      pantallaActiva,
      pantallaActivaSoportada,
      errorPantallaActiva,
      alternarPantallaActiva,
      cargandoGPS,
      errorGPS,
      estadoPermisoUbicacion,
      detectarGPS,
      limpiarErrorGPS,
      avisoBortleGPS,
      cerrarAvisoBortleGPS,
      avisoReset,
      limpiarAvisosUbicacion,
      restablecerDatosObservatorio,
      favoritos,
      avisoFavorito,
      guardarFavorito,
      eliminarFavorito,
      seleccionarFavorito,
      restablecerFavoritos,
      preferencias,
      toggleCapa,
      setModoMapa,
      filtrosCatalogo,
      actualizarFiltrosCatalogo,
      resetearFiltrosCatalogo,
      estadoSolar,
      cuerpos,
      lunarData,
      datosLunares,
      calidadCielo,
      meteo: estadoMeteo.datos,
      avisoMeteo: estadoMeteo.aviso,
      cargandoMeteo,
      destacadosHoy,
      cargandoDestacados,
      errorDestacados,
      destacadosActualizadosEn,
      recargarDestacados,
      estrellas,
      messier,
      constelaciones,
      estrellasCompletas,
      messierCompletos,
      constelacionesCompletas,
      magnitudLimiteEfectiva,
      totalMessierSobreHorizonte,
      astroSeleccionado,
      contextoSeleccionado,
      contadorFoco,
      isFocusActive,
      isSheetOpen,
      sheetStatus,
      sheetData,
      errorMessage,
      toggleSheet,
      clearFocus,
      trayectoriaAstro,
      transitoSeleccionado,
      eventos,
      objetivoBrujula,
      objetivoDetalleSeleccionado,
      objetivosPlanificados,
      idsEnSesion,
      totalObjetivosSesion,
      metadatosSesion,
      toggleObjetivo,
      anadirObjetivosAlPlan,
      marcarObservado,
      actualizarNota,
      limpiarSesion,
      localizarObjetivoEnMapa,
    }),
    [
      ubicacion,
      actualizarUbicacion,
      fechaSeleccionada,
      establecerFecha,
      timeLapseActivo,
      alternarTimeLapse,
      tema,
      cambiarTema,
      selectedBodyId,
      seleccionarAstro,
      claveDiaCivil,
      coordinates,
      coordenadasEstables,
      coordenadasAvisosMeteo,
      bortleActual,
      fechaInicioDiaCivil,
      fechaMediodiaCivil,
      velocidadTimeLapse,
      cambiarVelocidadTimeLapse,
      ajustarTiempoRapido,
      seccionActiva,
      setSeccionActiva,
      subpanelCielo,
      setSubpanelCielo,
      subpanelExplorar,
      setSubpanelExplorar,
      subpanelHerramientas,
      setSubpanelHerramientas,
      irACieloConAstro,
      hayModalAbierto,
      brujulaAbierta,
      abrirBrujula,
      cerrarBrujula,
      apuntarEnBrujulaDesdeFicha,
      apuntarObjetivoEnBrujula,
      planificadorAbierto,
      abrirPlanificador,
      cerrarPlanificador,
      hojaCampoAbierta,
      abrirHojaCampo,
      cerrarHojaCampo,
      cuadernoAbierto,
      contextoInicialCuaderno,
      abrirCuaderno,
      abrirCuadernoConContexto,
      cerrarCuaderno,
      abrirCuadernoDesdeFicha,
      contadorMeteorosAbierto,
      lluviaPreseleccionadaId,
      abrirContadorMeteoros,
      cerrarContadorMeteoros,
      irASimuladorTelescopio,
      irAEstudioAstrofoto,
      irASesionGuiada,
      encuadreBoveda,
      limpiarEncuadreBoveda,
      perfilHorizonte,
      resumenPerfilHorizonte,
      aplicarPresetHorizonte,
      actualizarSectorHorizonte,
      rotarPerfilHorizonte,
      restablecerPerfilHorizonte,
      maletinOptico,
      resumenTrenOpticoActivo,
      errorAlmacenamientoMaletin,
      limpiarErrorAlmacenamientoMaletin,
      agregarTelescopioMaletin,
      actualizarTelescopioMaletin,
      eliminarTelescopioMaletin,
      agregarOcularMaletin,
      actualizarOcularMaletin,
      eliminarOcularMaletin,
      agregarBarlowMaletin,
      actualizarBarlowMaletin,
      eliminarBarlowMaletin,
      agregarCamaraMaletin,
      actualizarCamaraMaletin,
      eliminarCamaraMaletin,
      seleccionarEquipoActivoMaletin,
      intercambiarOcularesActivosMaletin,
      restablecerMaletinOptico,
      pantallaActiva,
      pantallaActivaSoportada,
      errorPantallaActiva,
      alternarPantallaActiva,
      cargandoGPS,
      errorGPS,
      estadoPermisoUbicacion,
      detectarGPS,
      limpiarErrorGPS,
      avisoBortleGPS,
      cerrarAvisoBortleGPS,
      avisoReset,
      limpiarAvisosUbicacion,
      restablecerDatosObservatorio,
      favoritos,
      avisoFavorito,
      guardarFavorito,
      eliminarFavorito,
      seleccionarFavorito,
      restablecerFavoritos,
      preferencias,
      toggleCapa,
      setModoMapa,
      filtrosCatalogo,
      actualizarFiltrosCatalogo,
      resetearFiltrosCatalogo,
      estadoSolar,
      cuerpos,
      lunarData,
      datosLunares,
      calidadCielo,
      estadoMeteo.datos,
      estadoMeteo.aviso,
      cargandoMeteo,
      destacadosHoy,
      cargandoDestacados,
      errorDestacados,
      destacadosActualizadosEn,
      recargarDestacados,
      estrellas,
      messier,
      constelaciones,
      estrellasCompletas,
      messierCompletos,
      constelacionesCompletas,
      magnitudLimiteEfectiva,
      totalMessierSobreHorizonte,
      astroSeleccionado,
      contextoSeleccionado,
      contadorFoco,
      isFocusActive,
      isSheetOpen,
      sheetStatus,
      sheetData,
      errorMessage,
      toggleSheet,
      clearFocus,
      trayectoriaAstro,
      transitoSeleccionado,
      eventos,
      objetivoBrujula,
      objetivoDetalleSeleccionado,
      objetivosPlanificados,
      idsEnSesion,
      totalObjetivosSesion,
      metadatosSesion,
      toggleObjetivo,
      anadirObjetivosAlPlan,
      marcarObservado,
      actualizarNota,
      limpiarSesion,
      localizarObjetivoEnMapa,
    ]
  );

  return (
    <ObservatorioContext.Provider value={valor}>
      {children}
    </ObservatorioContext.Provider>
  );
}

export function useObservatorio(): ValorContextoObservatorio {
  const contexto = useContext(ObservatorioContext);
  if (contexto === null) {
    throw new Error(
      'useObservatorio debe utilizarse dentro de un árbol envuelto por ObservatoryProvider.'
    );
  }
  return contexto;
}

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  Cloud,
  CloudSun,
  Eye,
  MoonStar,
  Mountain,
  Orbit,
  Sparkles,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { precargarFotografiasPlanetarias } from '../../data/celestialDetails';
import { IDENTIDAD_MARCA } from '../../data/marca';
import type {
  CalidadCieloCalculada,
  EfemerideAnual,
  SubpanelCielo,
  TemaVisual,
} from '../../types/astronomy';
import { calcularIndiceObservacionNocturna } from '../../utils/astronomia/calidadCielo';
import { obtenerResumenProximosHitos } from '../../utils/astronomia/proximosHitos';
import {
  analizarVentanasOptimasOffline,
  extraerMuestrasNubosidadDesdeMeteo,
} from '../../utils/astronomia/ventanaOptimaOffline';
import {
  calcularEfemeridesSolaresDia,
  formatearHoraEnZona,
} from '../../utils/lunarCalculations';
import { detectarMovimientoReducido } from '../../utils/movimientoCinetico';
import { CONFIGURACION_NAVEGACION } from '../../utils/navegacion';
import { BarraControlTiempoCapas } from '../BarraControlTiempoCapas';
import { AlertaVentanaOptima } from '../cielo/AlertaVentanaOptima';
import { ResumenProximosHitos } from '../cielo/ResumenProximosHitos';
import { EventsPanel } from '../EventsPanel';
import { PanelSistemaSolar } from '../PanelSistemaSolar';
import { SkyMap } from '../SkyMap';
import { DialTelemetriaHero } from '../ui/DialTelemetriaHero';
import { NumeroAnimado } from '../ui/NumeroAnimado';
import { RejillaEscalonada } from '../ui/RejillaEscalonada';
import { TarjetaSpotlight } from '../ui/TarjetaSpotlight';
import { TodayHighlightsWidget } from '../widgets/TodayHighlightsWidget';
import { WeatherAlertsPanel } from '../weather/WeatherAlertsPanel';
import { WeatherPanel } from '../WeatherPanel';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

const MS_POR_DIA = 86_400_000;
const SECCION_HERRAMIENTAS_ID =
  CONFIGURACION_NAVEGACION.find((item) => item.id === 'herramientas')?.id ?? 'herramientas';
/** Clave versionada de persistencia del onboarding contextual de primera visita. */
const CLAVE_ONBOARDING_CIELO = 'skyproject_onboarding_cielo_v1';

interface EstadoOnboardingCieloPersistido {
  version: 1;
  completado: true;
  motivo: 'descartado' | 'sesion_guiada';
}

/** Type guard defensivo: solo acepta el esquema v1 completo; cualquier otro dato se trata como corrupto. */
function esEstadoOnboardingCieloValido(valor: unknown): valor is EstadoOnboardingCieloPersistido {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return false;
  const candidato = valor as Record<string, unknown>;
  return (
    candidato.version === 1 &&
    candidato.completado === true &&
    (candidato.motivo === 'descartado' || candidato.motivo === 'sesion_guiada')
  );
}

/** Lee si el onboarding ya fue completado; ante datos corruptos o almacenamiento inaccesible lo muestra de nuevo. */
function leerOnboardingCieloCompletado(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const bruto = window.localStorage.getItem(CLAVE_ONBOARDING_CIELO);
    if (bruto === null) return false;
    if (bruto.length > 512) {
      window.localStorage.removeItem(CLAVE_ONBOARDING_CIELO);
      return false;
    }
    const analizado: unknown = JSON.parse(bruto);
    if (esEstadoOnboardingCieloValido(analizado)) return true;
    window.localStorage.removeItem(CLAVE_ONBOARDING_CIELO);
    return false;
  } catch {
    try {
      window.localStorage.removeItem(CLAVE_ONBOARDING_CIELO);
    } catch {
      // Almacenamiento no disponible (modo privado o cuota): se ignora sin romper la vista
    }
    return false;
  }
}

function guardarOnboardingCieloCompletado(
  motivo: EstadoOnboardingCieloPersistido['motivo']
): void {
  try {
    const estado: EstadoOnboardingCieloPersistido = { version: 1, completado: true, motivo };
    window.localStorage.setItem(CLAVE_ONBOARDING_CIELO, JSON.stringify(estado));
  } catch {
    // Si no se puede persistir, el banner se oculta igualmente durante esta sesión
  }
}
const TAMANO_ANILLO_PX = 48;
const RADIO_ANILLO_SVG = 19;
const CIRCUNFERENCIA_ANILLO_SVG = 2 * Math.PI * RADIO_ANILLO_SVG;

interface ColoresAnilloNocturno {
  colorArco: string;
  colorPista: string;
  colorFondoInterior: string;
  claseEtiqueta: string;
  claseValor: string;
  claseFactorLimitante: string;
  claseResumen: string;
}

function obtenerColoresAnilloNocturno(
  tema: TemaVisual,
  puntuacion: number
): ColoresAnilloNocturno {
  if (tema === 'rojo') {
    return {
      colorArco: puntuacion >= 45 ? '#ef4444' : '#dc2626',
      colorPista: '#991b1b',
      colorFondoInterior: '#000000',
      claseEtiqueta: 'text-[#ef4444]',
      claseValor: 'text-[#ef4444]',
      claseFactorLimitante: 'text-[#ef4444]',
      claseResumen: 'text-[#dc2626]',
    };
  }
  if (tema === 'claro') {
    if (puntuacion >= 75) {
      return {
        colorArco: '#059669',
        colorPista: 'rgba(15, 23, 42, 0.14)',
        colorFondoInterior: 'transparent',
        claseEtiqueta: 'text-emerald-800',
        claseValor: 'text-emerald-950',
        claseFactorLimitante: 'text-slate-800',
        claseResumen: 'text-slate-600',
      };
    }
    if (puntuacion >= 45) {
      return {
        colorArco: '#d97706',
        colorPista: 'rgba(15, 23, 42, 0.14)',
        colorFondoInterior: 'transparent',
        claseEtiqueta: 'text-amber-800',
        claseValor: 'text-amber-950',
        claseFactorLimitante: 'text-slate-800',
        claseResumen: 'text-slate-600',
      };
    }
    return {
      colorArco: '#e11d48',
      colorPista: 'rgba(15, 23, 42, 0.14)',
      colorFondoInterior: 'transparent',
      claseEtiqueta: 'text-rose-800',
      claseValor: 'text-rose-950',
      claseFactorLimitante: 'text-slate-800',
      claseResumen: 'text-slate-600',
    };
  }
  if (puntuacion >= 75) {
    return {
      colorArco: '#2dd4bf',
      colorPista: 'rgba(148, 163, 184, 0.22)',
      colorFondoInterior: 'transparent',
      claseEtiqueta: 'text-teal-300',
      claseValor: 'text-slate-100',
      claseFactorLimitante: 'text-slate-200',
      claseResumen: 'text-slate-400',
    };
  }
  if (puntuacion >= 45) {
    return {
      colorArco: '#fbbf24',
      colorPista: 'rgba(148, 163, 184, 0.22)',
      colorFondoInterior: 'transparent',
      claseEtiqueta: 'text-amber-300',
      claseValor: 'text-slate-100',
      claseFactorLimitante: 'text-slate-200',
      claseResumen: 'text-slate-400',
    };
  }
  return {
    colorArco: '#fb7185',
    colorPista: 'rgba(148, 163, 184, 0.22)',
    colorFondoInterior: 'transparent',
    claseEtiqueta: 'text-rose-300',
    claseValor: 'text-slate-100',
    claseFactorLimitante: 'text-slate-200',
    claseResumen: 'text-slate-400',
  };
}

function obtenerClaseVeredicto(
  tema: TemaVisual,
  veredicto: CalidadCieloCalculada['veredicto']
): string {
  if (tema === 'rojo') {
    if (veredicto === 'Excelente') {
      return 'border-red-500 bg-red-950/75 text-red-500';
    }
    if (veredicto === 'Bueno') {
      return 'border-red-600 bg-red-950/55 text-red-500';
    }
    return 'border-red-800 bg-black text-red-600';
  }
  if (tema === 'claro') {
    if (veredicto === 'Excelente') return 'border-emerald-700/50 bg-emerald-50 text-emerald-800';
    if (veredicto === 'Bueno') return 'border-sky-700/50 bg-sky-50 text-sky-800';
    if (veredicto === 'Regular') return 'border-amber-700/50 bg-amber-50 text-amber-800';
    return 'border-rose-700/50 bg-rose-50 text-rose-800';
  }
  if (veredicto === 'Excelente') {
    return 'border-emerald-400/55 bg-emerald-500/15 text-emerald-300';
  }
  if (veredicto === 'Bueno') {
    return 'border-sky-400/55 bg-sky-500/15 text-sky-300';
  }
  if (veredicto === 'Regular') {
    return 'border-amber-400/55 bg-amber-500/15 text-amber-300';
  }
  return 'border-rose-400/55 bg-rose-500/15 text-rose-300';
}

function describirEstadoNubosidad(porcentajeNubes: number): string {
  if (porcentajeNubes <= 20) return 'Despejado';
  if (porcentajeNubes <= 50) return 'Intervalos';
  if (porcentajeNubes <= 75) return 'Nuboso';
  return 'Cubierto';
}

/**
 * Estación de Observación en Vivo (`seccionActiva === 'cielo'`).
 * Da protagonismo a la Bóveda Celeste, acompañada de una franja compacta de telemetría
 * accionable de la noche y los subpaneles laterales.
 */
export function SeccionCielo() {
  const {
    ubicacion,
    coordinates,
    coordenadasEstables,
    coordenadasAvisosMeteo,
    bortleActual,
    claveDiaCivil,
    fechaMediodiaCivil,
    tema,
    cambiarTema,
    establecerFecha,
    irACieloConAstro,
    irASesionGuiada,
    setSeccionActiva,
    setSubpanelHerramientas,
    subpanelCielo,
    setSubpanelCielo,
    lunarData,
    calidadCielo,
    meteo,
    avisoMeteo,
    cargandoMeteo,
    destacadosHoy,
    cargandoDestacados,
    errorDestacados,
    destacadosActualizadosEn,
    recargarDestacados,
    eventos,
    objetivosPlanificados,
    perfilHorizonte,
    resumenPerfilHorizonte,
    abrirPlanificador,
    abrirContadorMeteoros,
  } = useObservatorio();

  const idPanelLateral = useId();
  const idTituloOnboarding = useId();
  const mapaContainerRef = useRef<HTMLDivElement | null>(null);

  // Visibilidad del onboarding desacoplada del reloj de Time-Lapse: solo se lee una vez al montar
  const [onboardingVisible, setOnboardingVisible] = useState<boolean>(
    () => !leerOnboardingCieloCompletado()
  );

  const descartarOnboarding = useCallback(() => {
    guardarOnboardingCieloCompletado('descartado');
    setOnboardingVisible(false);
  }, []);

  const empezarSesionDesdeOnboarding = useCallback(() => {
    guardarOnboardingCieloCompletado('sesion_guiada');
    setOnboardingVisible(false);
    irASesionGuiada();
  }, [irASesionGuiada]);

  useEffect(() => {
    precargarFotografiasPlanetarias();
  }, []);

  const desplazarAlMapaEnMovil = useCallback(() => {
    const contenedor = mapaContainerRef.current;
    if (!contenedor || typeof contenedor.scrollIntoView !== 'function') return;
    const reducido = detectarMovimientoReducido();
    contenedor.scrollIntoView({
      behavior: reducido ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  const zonaHorariaActiva = coordenadasEstables.timezone ?? coordinates.timezone;

  // Resumen proactivo de próximos hitos memoizado por día civil IANA y coordenadas (aislado del Time-Lapse)
  const resumenProximosHitos = useMemo(
    () =>
      obtenerResumenProximosHitos({
        claveDiaCivilInicio: claveDiaCivil,
        latitud: coordenadasEstables.latitud,
        longitud: coordenadasEstables.longitud,
        elevacionMetros: coordenadasEstables.altitud,
        zonaHorariaIana: zonaHorariaActiva,
        mesesVentana: 3,
      }),
    [
      claveDiaCivil,
      coordenadasEstables.latitud,
      coordenadasEstables.longitud,
      coordenadasEstables.altitud,
      zonaHorariaActiva,
    ]
  );

  // Análisis offline de ventanas óptimas a 7 noches (aislado del reloj por segundo del Time-Lapse)
  const muestrasNubosidad48h = useMemo(
    () => extraerMuestrasNubosidadDesdeMeteo(meteo),
    [meteo]
  );
  const objetivosIdsPlan = useMemo(
    () => objetivosPlanificados.map((obj) => obj.id),
    [objetivosPlanificados]
  );
  const resumenVentanasOptimas = useMemo(
    () =>
      analizarVentanasOptimasOffline({
        claveDiaCivilInicio: claveDiaCivil,
        diasHorizonte: 7,
        latitud: coordenadasEstables.latitud,
        longitud: coordenadasEstables.longitud,
        zonaHorariaIANA: zonaHorariaActiva,
        escalaBortle: bortleActual,
        horariosNubosidad48h: muestrasNubosidad48h,
        objetivosIds: objetivosIdsPlan,
        perfilHorizonte,
      }),
    [
      claveDiaCivil,
      coordenadasEstables.latitud,
      coordenadasEstables.longitud,
      zonaHorariaActiva,
      bortleActual,
      muestrasNubosidad48h,
      objetivosIdsPlan,
      perfilHorizonte,
    ]
  );

  const abrirEfemeridesDesdeResumen = useCallback(() => {
    setSubpanelHerramientas('efemerides');
    setSeccionActiva(SECCION_HERRAMIENTAS_ID);
  }, [setSubpanelHerramientas, setSeccionActiva]);

  const verHitoEnBoveda = useCallback(
    (efemeride: EfemerideAnual) => {
      if (!efemeride.astroIdBoveda) return;
      const fechaEvento = new Date(efemeride.instantePicoIsoUtc);
      irACieloConAstro(
        efemeride.astroIdBoveda,
        Number.isNaN(fechaEvento.getTime()) ? undefined : fechaEvento,
        { abrirFicha: false }
      );
      desplazarAlMapaEnMovil();
    },
    [irACieloConAstro, desplazarAlMapaEnMovil]
  );

  const opcionesSubpanel = useMemo<readonly OpcionSubpanel<SubpanelCielo>[]>(
    () => [
      { id: 'meteorologia', etiqueta: 'Meteo 48 h', Icono: CloudSun },
      { id: 'sistema-solar', etiqueta: 'Sistema Solar', Icono: Orbit },
      {
        id: 'eventos',
        etiqueta: 'Eventos',
        Icono: CalendarClock,
        insignia: eventos.length > 0 ? eventos.length : null,
      },
    ],
    [eventos.length]
  );

  // Ventana de oscuridad astronómica memoizada por día civil (zona IANA), nunca por el reloj por segundo
  const ventanaObservacion = useMemo(() => {
    if (!claveDiaCivil) {
      return {
        valor: '—',
        detalle: 'Sin efemérides',
        tieneVentanaAstronomica: false,
      };
    }
    const hoy = calcularEfemeridesSolaresDia(
      fechaMediodiaCivil,
      coordinates,
      ubicacion.altitud
    );
    if (!hoy) {
      return {
        valor: '—',
        detalle: 'Sin efemérides',
        tieneVentanaAstronomica: false,
      };
    }
    if (hoy.esNochePolar) {
      return {
        valor: 'Noche polar',
        detalle: 'Oscuridad 24 h',
        tieneVentanaAstronomica: true,
      };
    }

    const fechaDiaSiguiente = new Date(fechaMediodiaCivil.getTime() + MS_POR_DIA);
    const manana = calcularEfemeridesSolaresDia(
      fechaDiaSiguiente,
      coordinates,
      ubicacion.altitud
    );

    const inicioNoche = hoy.crepusculoAstronomicoInicio;
    const finNoche = manana?.crepusculoAstronomicoFin ?? hoy.crepusculoAstronomicoFin;

    if (hoy.esDiaPolar || !inicioNoche || !finNoche) {
      return {
        valor: 'Crepúsculo continuo',
        detalle: 'Sin noche astronómica',
        tieneVentanaAstronomica: false,
      };
    }

    const horaInicio = formatearHoraEnZona(inicioNoche, coordinates.timezone);
    const horaFin = formatearHoraEnZona(finNoche, coordinates.timezone);
    return {
      valor: `${horaInicio} – ${horaFin}`,
      detalle: 'Noche astronómica',
      tieneVentanaAstronomica: true,
    };
  }, [claveDiaCivil, fechaMediodiaCivil, coordinates, ubicacion.altitud]);

  const iluminacionLunarDiaria = lunarData ? Math.round(lunarData.illumination) : 0;

  const resumenNubosidad = useMemo(() => {
    if (meteo) {
      const nubesNocturnas = meteo.proximasHoras.filter((franja) => franja.esNoche);
      const porcentaje =
        nubesNocturnas.length > 0
          ? Math.round(
              nubesNocturnas.slice(0, 6).reduce((acc, f) => acc + f.nubesTotal, 0) /
                Math.min(6, nubesNocturnas.length)
            )
          : meteo.nubesTotal;
      return {
        valor: `${porcentaje}%`,
        detalle: describirEstadoNubosidad(porcentaje),
        porcentajeNumerico: porcentaje,
      };
    }
    if (cargandoMeteo) {
      return { valor: '…', detalle: 'Actualizando', porcentajeNumerico: null };
    }
    return { valor: '—', detalle: 'Sin conexión', porcentajeNumerico: null };
  }, [meteo, cargandoMeteo]);

  // Índice compuesto (0–100) memoizado por día civil (vía ventanaObservacion y lunarData) + Bortle + nubes, sin depender del reloj en Time-Lapse
  const indiceNocturno = useMemo(
    () =>
      calcularIndiceObservacionNocturna({
        escalaBortle: bortleActual,
        nubosidadPorcentaje: resumenNubosidad.porcentajeNumerico,
        iluminacionLunarPorcentaje: iluminacionLunarDiaria,
        tieneVentanaAstronomica: ventanaObservacion.tieneVentanaAstronomica,
      }),
    [
      bortleActual,
      resumenNubosidad.porcentajeNumerico,
      iluminacionLunarDiaria,
      ventanaObservacion.tieneVentanaAstronomica,
    ]
  );

  const coloresAnillo = obtenerColoresAnilloNocturno(tema, indiceNocturno.puntuacion);
  const desplazamientoAnillo =
    CIRCUNFERENCIA_ANILLO_SVG * (1 - indiceNocturno.puntuacion / 100);

  return (
    <div className="flex flex-col gap-5 lg:h-full lg:min-h-0 lg:overflow-y-auto pb-5">
      <h1 className="sr-only">{IDENTIDAD_MARCA.nombreVisible} · Cielo en Vivo</h1>

      {/* Onboarding contextual de primera visita: plano elevado sereno, descartable y no bloqueante */}
      {onboardingVisible && (
        <section
          aria-labelledby={idTituloOnboarding}
          className="onboarding-cielo no-imprimir print:hidden superficie-editorial superficie-elevada rounded-2xl px-4 py-3 shrink-0"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <Sparkles
                className="w-4 h-4 mt-0.5 shrink-0 text-[var(--acento-texto)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex flex-col gap-0.5">
                <h2
                  id={idTituloOnboarding}
                  className="font-display text-sm font-semibold leading-tight text-[var(--texto-principal)]"
                >
                  Tu cielo esta noche
                </h2>
                <p className="text-xs leading-snug break-words text-[var(--texto-secundario)]">
                  <span>Revisa el índice nocturno</span>
                  <span aria-hidden="true"> → </span>
                  <span className="sr-only">y después </span>
                  <span>lanza la Sesión Guiada</span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={empezarSesionDesdeOnboarding}
                className="foco-editorial min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] hover:border-[var(--borde-luminoso)]"
              >
                <span>Empezar Sesión Guiada</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={descartarOnboarding}
                aria-label="Ocultar guía de inicio rápido"
                className="foco-editorial borde-editorial min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border bg-transparent text-xs font-medium cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]"
              >
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Entendido</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Bloque principal: consola de mando unificada en 2 columnas desde xl (>= 1280 px) */}
      <div className="consola-cielo-grid grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)] gap-5 items-start shrink-0">
        {/* Columna principal (izquierda): Bóveda Celeste protagonista + controles de tiempo */}
        <div data-consola-boveda="true" className="min-w-0 flex flex-col gap-3">
          <section
            ref={mapaContainerRef}
            aria-label="Bóveda Celeste en Tiempo Real"
            className={`boveda-marco hud-esquinas hud-${tema} borde-fino scroll-mt-20 p-2.5 md:p-3.5 rounded-2xl min-h-[470px] xl:min-h-[540px] flex flex-col justify-between gap-1.5 overflow-hidden`}
          >
            <SkyMap />
          </section>

          <div className="shrink-0">
            <BarraControlTiempoCapas claseTarjeta="superficie-elevada" compacto />
          </div>
        </div>

        {/* Columna de decisión nocturna (derecha): resumen hero único + ventana óptima */}
        <div data-consola-decision="true" className="min-w-0 flex flex-col gap-4">
          {/* Franja hero única con haz perimetral y telemetría accionable de la noche */}
          <TarjetaSpotlight
            como="section"
            conHazBorde
            aria-label="Resumen accionable de la noche"
            className={`superficie-hud rounded-2xl px-4 py-4 shrink-0 ${
              tema === 'rojo' ? 'bg-[#000000] border-[#991b1b]' : ''
            }`}
          >
            <DialTelemetriaHero tema={tema} />
            <div className="relative z-10 flex flex-col gap-4">
              {/* Fila 1: Cabecera de diagnóstico nocturno + Acciones */}
              <div className="flex flex-col gap-3.5">
                {/* Anillo radial SVG (0–100) + diagnóstico completo sin truncados */}
                <div
                  role="meter"
                  aria-label={`Índice de observación nocturna: ${indiceNocturno.puntuacion} de 100, ${indiceNocturno.etiqueta}`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={indiceNocturno.puntuacion}
                  aria-valuetext={`${indiceNocturno.puntuacion} de 100 · ${indiceNocturno.etiqueta} · ${indiceNocturno.factorLimitanteTexto}`}
                  title={`${indiceNocturno.factorLimitanteTexto} · ${indiceNocturno.resumenBreve}`}
                  data-indice-nocturno={indiceNocturno.puntuacion}
                  className="flex items-start sm:items-center gap-3.5 min-w-0"
                >
                  <div
                    className="relative w-12 h-12 shrink-0 flex items-center justify-center rounded-full"
                    style={{ backgroundColor: coloresAnillo.colorFondoInterior }}
                  >
                    <svg
                      width={TAMANO_ANILLO_PX}
                      height={TAMANO_ANILLO_PX}
                      viewBox="0 0 48 48"
                      aria-hidden="true"
                      data-anillo-indice-nocturno="svg"
                      className="w-12 h-12 -rotate-90"
                    >
                      <circle
                        cx="24"
                        cy="24"
                        r={RADIO_ANILLO_SVG}
                        fill="none"
                        stroke={coloresAnillo.colorPista}
                        strokeOpacity={tema === 'rojo' ? 0.5 : 1}
                        strokeWidth="3.5"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r={RADIO_ANILLO_SVG}
                        fill="none"
                        stroke={coloresAnillo.colorArco}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={CIRCUNFERENCIA_ANILLO_SVG}
                        strokeDashoffset={desplazamientoAnillo}
                        data-arco-indice-nocturno="activo"
                        className="transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none"
                      />
                    </svg>
                    <NumeroAnimado
                      valor={indiceNocturno.puntuacion}
                      className={`absolute dato-telemetria-xl text-sm leading-none ${coloresAnillo.claseValor}`}
                    />
                  </div>

                  <div className="min-w-0 flex-1 flex flex-col justify-center">
                    <span
                      className={`etiqueta-telemetria text-[10px] leading-tight ${
                        tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                      }`}
                    >
                      Índice de noche ·{' '}
                      <span className={`font-semibold ${coloresAnillo.claseEtiqueta}`}>
                        {indiceNocturno.etiqueta}
                      </span>
                    </span>
                    <span
                      data-contexto-nocturno="true"
                      className={`mt-0.5 font-mono text-[10px] leading-tight ${
                        tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                      }`}
                    >
                      Esta noche ({zonaHorariaActiva})
                    </span>
                    <span
                      data-factor-limitante="true"
                      className={`dato-tabular mt-1 text-sm font-medium leading-snug break-words ${coloresAnillo.claseFactorLimitante}`}
                    >
                      {indiceNocturno.factorLimitanteTexto}
                    </span>
                    <span
                      className={`mt-0.5 text-xs leading-snug break-words ${coloresAnillo.claseResumen}`}
                    >
                      {indiceNocturno.resumenBreve}
                    </span>
                  </div>
                </div>

                {/* Acciones principales */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={irASesionGuiada}
                    aria-label="Iniciar sesión nocturna guiada paso a paso"
                    className={`min-h-11 min-w-11 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${
                      tema === 'rojo'
                        ? 'border-[#ef4444] bg-[#450a0a]/70 text-[#ef4444] hover:bg-[#450a0a] focus-visible:ring-[#ef4444]'
                        : tema === 'claro'
                          ? 'border-sky-800/60 bg-sky-50 text-sky-950 hover:bg-sky-100 hover:border-sky-800 focus-visible:ring-sky-700'
                          : 'border-cyan-400/50 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60 hover:border-cyan-300 focus-visible:ring-cyan-400'
                    }`}
                  >
                    <MoonStar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Iniciar sesión guiada</span>
                  </button>

                  {tema !== 'rojo' && (
                    <button
                      type="button"
                      onClick={() => cambiarTema('rojo')}
                      aria-label="Activar Filtro Rojo de visión nocturna en un toque"
                      className={`min-h-11 min-w-11 shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${
                        tema === 'claro'
                          ? 'border-red-800/55 bg-red-50 text-red-950 hover:bg-red-100 hover:border-red-800 focus-visible:ring-red-700'
                          : 'border-red-500/50 bg-red-950/45 text-red-300 hover:bg-red-950/75 hover:border-red-400 focus-visible:ring-red-400'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Activar Filtro Rojo</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Fila 2: Métricas nocturnas sin cajas ni bordes anidados */}
              <RejillaEscalonada
                pasoMs={45}
                maximoMs={180}
                inmediata
                className={`border-t pt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-3 xl:grid-cols-2 ${
                  tema === 'rojo'
                    ? 'border-[#7f1d1d]'
                    : tema === 'claro'
                      ? 'border-slate-300/80'
                      : 'border-slate-800/80'
                }`}
              >
                {/* Celda 1: Calidad nocturna (NELM) */}
                <div className="flex items-start gap-2.5 min-w-0">
                  <Eye
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 flex flex-col">
                    <span
                      className={`etiqueta-telemetria text-[10px] leading-snug ${
                        tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                      }`}
                    >
                      Calidad nocturna (NELM)
                    </span>
                    <div className="mt-1 flex flex-wrap items-baseline gap-1.5 min-w-0">
                      <span
                        className={`dato-telemetria-xl text-base whitespace-nowrap ${
                          tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                        }`}
                      >
                        B{bortleActual}
                      </span>
                      <span
                        className={`dato-tabular font-mono text-xs whitespace-nowrap ${
                          tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                        }`}
                      >
                        ·{' '}
                        <NumeroAnimado
                          valor={calidadCielo.magnitudLimiteVisible}
                          decimales={1}
                          sufijo=" mag"
                        />
                      </span>
                      <span
                        className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${obtenerClaseVeredicto(
                          tema,
                          calidadCielo.veredicto
                        )}`}
                      >
                        {calidadCielo.veredicto}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Celda 2: Nubosidad esta noche */}
                <div className="flex items-start gap-2.5 min-w-0">
                  <Cloud
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 flex flex-col">
                    <span
                      className={`etiqueta-telemetria text-[10px] leading-snug ${
                        tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                      }`}
                    >
                      Nubosidad esta noche
                    </span>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 min-w-0">
                      {resumenNubosidad.porcentajeNumerico !== null ? (
                        <NumeroAnimado
                          valor={resumenNubosidad.porcentajeNumerico}
                          sufijo="%"
                          className={`dato-telemetria-xl text-base whitespace-nowrap ${
                            tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                          }`}
                        />
                      ) : (
                        <span
                          className={`dato-telemetria-xl text-base whitespace-nowrap ${
                            tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                          }`}
                        >
                          {resumenNubosidad.valor}
                        </span>
                      )}
                      <span
                        className={`text-xs break-words ${
                          tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                        }`}
                      >
                        · {resumenNubosidad.detalle}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Celda 3: Ventana astronómica esta noche (zona IANA explícita) */}
                <div className="flex items-start gap-2.5 min-w-0 xl:col-span-2">
                  <CalendarClock
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 flex flex-col">
                    <span
                      className={`etiqueta-telemetria text-[10px] leading-snug ${
                        tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                      }`}
                    >
                      Ventana astronómica · Esta noche ({zonaHorariaActiva})
                    </span>
                    <span
                      className={`mt-1 dato-telemetria-xl text-sm sm:text-base leading-snug break-words ${
                        tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                      }`}
                      title={ventanaObservacion.detalle}
                    >
                      {ventanaObservacion.valor}
                    </span>
                  </div>
                </div>
              </RejillaEscalonada>

              {!resumenPerfilHorizonte.esDespejado && (
                <div
                  data-indicador-horizonte-cielo="activo"
                  className={`flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs min-w-0 ${
                    tema === 'rojo'
                      ? 'border-[#7f1d1d] text-[#ef4444]'
                      : tema === 'claro'
                        ? 'border-slate-300/80 text-slate-800'
                        : 'border-slate-800/80 text-slate-300'
                  }`}
                >
                  <span className="dato-tabular inline-flex items-center gap-1.5 font-mono text-[11px] min-w-0 break-words">
                    <Mountain
                      className={`w-3.5 h-3.5 shrink-0 ${
                        tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      Horizonte local activo · máx.{' '}
                      <strong>{resumenPerfilHorizonte.altitudMaximaGrados.toFixed(0)}°</strong> (
                      {resumenPerfilHorizonte.porcentajeCieloObstruido.toFixed(1)}% obstruido)
                    </span>
                  </span>
                </div>
              )}
            </div>
          </TarjetaSpotlight>

          {/* Alerta compacta de ventana óptima a 7 noches con recordatorio .ics offline (sin conHazBorde) */}
          <AlertaVentanaOptima
            resumen={resumenVentanasOptimas}
            tema={tema}
            nombreObservatorio={ubicacion.nombre}
            modo="resumen"
            onVerSieteNoches={abrirPlanificador}
          />
        </div>
      </div>

      {/* Fila secundaria: Próximos hitos + subpaneles de meteorología, destacados y efemérides sin cajas anidadas */}
      <div className="consola-cielo-secundaria flex flex-col gap-5 min-w-0 shrink-0">
        {/* Resumen proactivo de hasta 3 próximos hitos (sin conHazBorde ni acoplamiento al Time-Lapse) */}
        <ResumenProximosHitos
          resumen={resumenProximosHitos}
          tema={tema}
          zonaHorariaIana={zonaHorariaActiva}
          nombreObservatorio={ubicacion.nombre}
          onAbrirEfemerides={abrirEfemeridesDesdeResumen}
          onVerEnBoveda={verHitoEnBoveda}
        />

        <section
          aria-label="Paneles de condiciones y efemérides"
          className="flex flex-col min-w-0 gap-3.5"
        >
          {/* Selector segmentado de los 3 subpaneles de Cielo en Vivo */}
          <div className="max-w-lg">
            <SelectorSubpanel
              etiquetaAria="Subpaneles de Cielo en Vivo"
              opciones={opcionesSubpanel}
              activo={subpanelCielo}
              onCambiar={setSubpanelCielo}
              idPanelDestino={idPanelLateral}
            />
          </div>

          {/* Contenedor del subpanel activo sin marco redundante alrededor de tarjetas propias */}
          <div
            id={idPanelLateral}
            role="tabpanel"
            aria-label={
              subpanelCielo === 'meteorologia'
                ? 'Previsión meteorológica 48 horas'
                : subpanelCielo === 'sistema-solar'
                  ? 'Sistema Solar y Luna'
                  : 'Próximos eventos celestes'
            }
            className="consola-cielo-subpanel min-w-0"
          >
            {subpanelCielo === 'meteorologia' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start min-w-0">
                <div className="min-w-0 flex flex-col gap-4">
                  <WeatherPanel
                    meteo={meteo}
                    cargando={cargandoMeteo}
                    aviso={avisoMeteo}
                    tema={tema}
                    claseTarjeta="superficie-elevada"
                    calidadCielo={calidadCielo}
                    bortle={bortleActual}
                    onSeleccionarHora={establecerFecha}
                  />
                  <WeatherAlertsPanel
                    coordinates={coordenadasAvisosMeteo}
                    tema={tema}
                    claseTarjeta="superficie-elevada"
                  />
                </div>

                <div className="min-w-0">
                  <TodayHighlightsWidget
                    items={destacadosHoy}
                    isLoading={cargandoDestacados}
                    error={errorDestacados}
                    lastUpdated={destacadosActualizadosEn}
                    timezone={zonaHorariaActiva}
                    locationName={ubicacion.nombre}
                    tema={tema}
                    claseTarjeta="superficie-elevada"
                    onRetry={recargarDestacados}
                    onSelectTimestamp={(fechaDestacado) => {
                      establecerFecha(fechaDestacado);
                      desplazarAlMapaEnMovil();
                    }}
                    compacto
                  />
                </div>
              </div>
            )}

            {subpanelCielo === 'sistema-solar' && (
              <PanelSistemaSolar
                claseTarjeta="superficie-elevada"
                claseHoverTarjeta="hover:border-[var(--borde-activo)]"
              />
            )}

            {subpanelCielo === 'eventos' && (
              <div className="superficie-elevada rounded-2xl p-4 min-w-0">
                <EventsPanel
                  eventos={eventos}
                  tema={tema}
                  claseTarjeta="superficie-elevada"
                  timezone={coordinates.timezone}
                  sinMarco
                  onSeleccionarFecha={(fechaEvento) => {
                    irACieloConAstro(undefined, fechaEvento);
                    desplazarAlMapaEnMovil();
                  }}
                  onContarMeteoros={(lluviaId) => abrirContadorMeteoros(lluviaId)}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

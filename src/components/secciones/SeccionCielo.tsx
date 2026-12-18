import { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import { CalendarClock, Cloud, CloudSun, Eye, Moon, MoonStar, Orbit } from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { precargarFotografiasPlanetarias } from '../../data/celestialDetails';
import type { CalidadCieloCalculada, SubpanelCielo, TemaVisual } from '../../types/astronomy';
import { calcularIndiceObservacionNocturna } from '../../utils/astronomia/calidadCielo';
import {
  calcularEfemeridesSolaresDia,
  formatearHoraEnZona,
} from '../../utils/lunarCalculations';
import { BarraControlTiempoCapas } from '../BarraControlTiempoCapas';
import { EventsPanel } from '../EventsPanel';
import { PanelSistemaSolar } from '../PanelSistemaSolar';
import { SkyMap } from '../SkyMap';
import { NumeroAnimado } from '../ui/NumeroAnimado';
import { TarjetaSpotlight } from '../ui/TarjetaSpotlight';
import { WeatherAlertsPanel } from '../weather/WeatherAlertsPanel';
import { WeatherPanel } from '../WeatherPanel';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

const MS_POR_DIA = 86_400_000;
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
    coordenadasAvisosMeteo,
    bortleActual,
    claveDiaCivil,
    fechaMediodiaCivil,
    tema,
    cambiarTema,
    establecerFecha,
    irACieloConAstro,
    irASesionGuiada,
    subpanelCielo,
    setSubpanelCielo,
    lunarData,
    datosLunares,
    calidadCielo,
    meteo,
    avisoMeteo,
    cargandoMeteo,
    eventos,
    abrirContadorMeteoros,
  } = useObservatorio();

  const idPanelLateral = useId();
  const mapaContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    precargarFotografiasPlanetarias();
  }, []);

  const desplazarAlMapaEnMovil = useCallback(() => {
    const contenedor = mapaContainerRef.current;
    if (!contenedor || typeof contenedor.scrollIntoView !== 'function') return;
    const reducido =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    contenedor.scrollIntoView({
      behavior: reducido ? 'auto' : 'smooth',
      block: 'start',
    });
  }, []);

  const opcionesSubpanel = useMemo<readonly OpcionSubpanel<SubpanelCielo>[]>(
    () => [
      { id: 'meteorologia', etiqueta: 'Meteo 48h', Icono: CloudSun },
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

  const porcentajeLuna = Math.round(datosLunares.iluminacion * 100);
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:h-full lg:min-h-0 lg:overflow-y-auto pb-4">
      <h1 className="sr-only">SkyProject · Cielo en Vivo</h1>

      {/* Columna principal: Bóveda celeste protagonista + franja nocturna accionable + controles de tiempo */}
      <div className="lg:col-span-8 flex flex-col gap-3.5 min-h-0">
        <section
          ref={mapaContainerRef}
          aria-label="Bóveda Celeste en Tiempo Real"
          className={`boveda-marco hud-esquinas hud-${tema} borde-fino scroll-mt-20 p-2.5 md:p-3.5 rounded-2xl flex-1 min-h-[470px] xl:min-h-[540px] flex flex-col justify-between gap-1.5 overflow-hidden`}
        >
          <SkyMap />
        </section>

        {/* Franja única compacta de resumen accionable de la noche */}
        <TarjetaSpotlight
          como="section"
          aria-label="Resumen accionable de la noche"
          className="panel-observatorio rounded-2xl px-3.5 py-3 shrink-0"
        >
          <div className="flex flex-col xl:flex-row xl:items-center gap-3.5">
            {/* Anillo radial SVG de Índice de Observación Nocturna (0–100) */}
            <div
              role="meter"
              aria-label={`Índice de observación nocturna: ${indiceNocturno.puntuacion} de 100, ${indiceNocturno.etiqueta}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={indiceNocturno.puntuacion}
              aria-valuetext={`${indiceNocturno.puntuacion} de 100 · ${indiceNocturno.etiqueta} · ${indiceNocturno.factorLimitanteTexto}`}
              title={`${indiceNocturno.factorLimitanteTexto} · ${indiceNocturno.resumenBreve}`}
              data-indice-nocturno={indiceNocturno.puntuacion}
              className="flex items-center gap-2.5 shrink-0 pb-2.5 border-b border-[var(--borde-sutil)] xl:pb-0 xl:border-b-0 xl:pr-3 xl:border-r"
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
                  className={`absolute font-mono text-xs font-bold leading-none ${coloresAnillo.claseValor}`}
                />
              </div>

              <div className="min-w-0 flex flex-col justify-center">
                <span className="etiqueta-telemetria text-[10px] leading-tight text-[var(--texto-secundario)] truncate">
                  Índice de noche ·{' '}
                  <span className={`font-semibold ${coloresAnillo.claseEtiqueta}`}>
                    {indiceNocturno.etiqueta}
                  </span>
                </span>
                <span
                  data-factor-limitante="true"
                  title={indiceNocturno.factorLimitanteTexto}
                  className={`dato-tabular mt-0.5 text-[11px] font-medium leading-snug truncate max-w-[230px] xl:max-w-[175px] ${coloresAnillo.claseFactorLimitante}`}
                >
                  {indiceNocturno.factorLimitanteTexto}
                </span>
                <span
                  className={`text-[10px] leading-snug truncate max-w-[230px] xl:max-w-[175px] ${coloresAnillo.claseResumen}`}
                >
                  {indiceNocturno.resumenBreve}
                </span>
              </div>
            </div>

            <div className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-3 divide-y-0 sm:divide-x sm:divide-[var(--borde-sutil)]">
            <div className="min-w-0 flex flex-col justify-center">
              <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] text-[var(--texto-secundario)]">
                <Eye className="w-3 h-3 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                Calidad de cielo
              </span>
              <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                <span className="dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)] truncate">
                  B{bortleActual} · {calidadCielo.magnitudLimiteVisible.toFixed(1)}m
                </span>
                <span
                  className={`font-mono text-[10px] font-semibold px-1.5 py-0.2 rounded-full border shrink-0 ${obtenerClaseVeredicto(
                    tema,
                    calidadCielo.veredicto
                  )}`}
                >
                  {calidadCielo.veredicto}
                </span>
              </div>
            </div>

            <div className="min-w-0 sm:pl-3 flex flex-col justify-center">
              <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] text-[var(--texto-secundario)]">
                <Cloud className="w-3 h-3 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                Nubosidad
              </span>
              <span className="mt-0.5 dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)] truncate">
                {resumenNubosidad.valor}{' '}
                <span className="font-sans font-normal text-[11px] text-[var(--texto-secundario)]">
                  · {resumenNubosidad.detalle}
                </span>
              </span>
            </div>

            <div className="min-w-0 sm:pl-3 flex flex-col justify-center">
              <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] text-[var(--texto-secundario)]">
                <Moon className="w-3 h-3 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                Luna
              </span>
              <span className="mt-0.5 dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)] truncate">
                {porcentajeLuna}%{' '}
                <span className="font-sans font-normal text-[11px] text-[var(--texto-secundario)]">
                  · {datosLunares.faseNombre}
                </span>
              </span>
            </div>

            <div className="min-w-0 sm:pl-3 flex flex-col justify-center">
              <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] text-[var(--texto-secundario)]">
                <CalendarClock
                  className="w-3 h-3 shrink-0 text-[var(--acento-texto)]"
                  aria-hidden="true"
                />
                Mejor ventana
              </span>
              <span
                className="mt-0.5 dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)] truncate"
                title={ventanaObservacion.detalle}
              >
                {ventanaObservacion.valor}
              </span>
            </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <TarjetaSpotlight
                como="div"
                conHazBorde
                desactivarSpotlight
                className="inline-flex rounded-xl border-transparent"
              >
                <button
                  type="button"
                  onClick={irASesionGuiada}
                  aria-label="Iniciar sesión nocturna guiada paso a paso"
                  className={`min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${
                    tema === 'rojo'
                      ? 'border-red-500 bg-red-950/70 text-red-400 hover:bg-red-950'
                      : tema === 'claro'
                        ? 'border-sky-700/50 bg-sky-50 text-sky-900 hover:bg-sky-100 hover:border-sky-700'
                        : 'border-cyan-400/50 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60 hover:border-cyan-300'
                  }`}
                >
                  <MoonStar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Iniciar sesión guiada</span>
                </button>
              </TarjetaSpotlight>

              {tema !== 'rojo' && (
                <button
                  type="button"
                  onClick={() => cambiarTema('rojo')}
                  aria-label="Activar Filtro Rojo de visión nocturna en un toque"
                  className={`min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${
                    tema === 'claro'
                      ? 'border-red-700/45 bg-red-50 text-red-900 hover:bg-red-100 hover:border-red-700/75'
                      : 'border-red-500/50 bg-red-950/45 text-red-300 hover:bg-red-950/75 hover:border-red-400'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Activar Filtro Rojo</span>
                </button>
              )}
            </div>
          </div>
        </TarjetaSpotlight>

        <div className="shrink-0">
          <BarraControlTiempoCapas claseTarjeta="panel-observatorio borde-fino" compacto />
        </div>
      </div>

      {/* Columna lateral: Subpaneles con scroll interno independiente */}
      <aside
        aria-label="Paneles de condiciones y efemérides"
        className="lg:col-span-4 flex flex-col min-h-0 gap-3"
      >
        {/* Selector segmentado de los 3 subpaneles laterales */}
        <SelectorSubpanel
          etiquetaAria="Subpaneles de Cielo en Vivo"
          opciones={opcionesSubpanel}
          activo={subpanelCielo}
          onCambiar={setSubpanelCielo}
          idPanelDestino={idPanelLateral}
        />

        {/* Contenedor de subpanel activo con scroll interno independiente */}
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
          className="panel-observatorio borde-fino rounded-2xl p-3.5 flex-1 min-h-0 lg:overflow-y-auto space-y-3"
        >
          {subpanelCielo === 'meteorologia' && (
            <>
              <WeatherPanel
                meteo={meteo}
                cargando={cargandoMeteo}
                aviso={avisoMeteo}
                tema={tema}
                claseTarjeta="superficie-elevada borde-fino"
                calidadCielo={calidadCielo}
                bortle={bortleActual}
                onSeleccionarHora={establecerFecha}
              />
              <WeatherAlertsPanel
                coordinates={coordenadasAvisosMeteo}
                tema={tema}
                claseTarjeta="superficie-elevada borde-fino"
              />
            </>
          )}

          {subpanelCielo === 'sistema-solar' && (
            <PanelSistemaSolar
              claseTarjeta="superficie-elevada borde-fino"
              claseHoverTarjeta="hover:border-[var(--borde-activo)]"
            />
          )}

          {subpanelCielo === 'eventos' && (
            <EventsPanel
              eventos={eventos}
              tema={tema}
              claseTarjeta="superficie-elevada borde-fino"
              timezone={coordinates.timezone}
              sinMarco
              onSeleccionarFecha={(fechaEvento) => {
                irACieloConAstro(undefined, fechaEvento);
                desplazarAlMapaEnMovil();
              }}
              onContarMeteoros={(lluviaId) => abrirContadorMeteoros(lluviaId)}
            />
          )}
        </div>
      </aside>
    </div>
  );
}

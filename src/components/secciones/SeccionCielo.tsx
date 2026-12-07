import { useCallback, useId, useMemo, useRef } from 'react';
import { CalendarClock, CloudSun, Eye, Moon, Orbit, Sun } from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import type { CalidadCieloCalculada, SubpanelCielo, TemaVisual } from '../../types/astronomy';
import { BarraControlTiempoCapas } from '../BarraControlTiempoCapas';
import { EventsPanel } from '../EventsPanel';
import { PanelSistemaSolar } from '../PanelSistemaSolar';
import { SkyMap } from '../SkyMap';
import { WeatherAlertsPanel } from '../weather/WeatherAlertsPanel';
import { WeatherPanel } from '../WeatherPanel';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

function obtenerClaseVeredicto(
  tema: TemaVisual,
  veredicto: CalidadCieloCalculada['veredicto']
): string {
  if (tema === 'rojo') {
    if (veredicto === 'Excelente') {
      return 'border-red-500 bg-red-950/75 text-red-400 shadow-[0_0_12px_-4px_rgb(239_68_68/0.6)]';
    }
    if (veredicto === 'Bueno') {
      return 'border-red-600 bg-red-950/55 text-red-400 shadow-[0_0_10px_-5px_rgb(220_38_38/0.5)]';
    }
    return 'border-red-800 bg-black text-red-500';
  }
  if (tema === 'claro') {
    if (veredicto === 'Excelente') return 'border-emerald-700/50 bg-emerald-50 text-emerald-800';
    if (veredicto === 'Bueno') return 'border-sky-700/50 bg-sky-50 text-sky-800';
    if (veredicto === 'Regular') return 'border-amber-700/50 bg-amber-50 text-amber-800';
    return 'border-rose-700/50 bg-rose-50 text-rose-800';
  }
  if (veredicto === 'Excelente') {
    return 'border-emerald-400/55 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_-4px_rgb(52_211_153/0.55)]';
  }
  if (veredicto === 'Bueno') {
    return 'border-sky-400/55 bg-sky-500/15 text-sky-300 shadow-[0_0_14px_-4px_rgb(56_189_248/0.55)]';
  }
  if (veredicto === 'Regular') {
    return 'border-amber-400/55 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_-4px_rgb(251_191_36/0.45)]';
  }
  return 'border-rose-400/55 bg-rose-500/15 text-rose-300 shadow-[0_0_14px_-4px_rgb(251_113_133/0.45)]';
}

function obtenerClaseRellenoCalidad(veredicto: CalidadCieloCalculada['veredicto']): string {
  if (veredicto === 'Excelente') return 'barra-telemetria-relleno-optimo';
  if (veredicto === 'Regular') return 'barra-telemetria-relleno-alerta';
  if (veredicto === 'Malo') return 'barra-telemetria-relleno-critico';
  return '';
}

/**
 * Estación de Observación en Vivo (`seccionActiva === 'cielo'`).
 * En escritorio distribuye 8/4 columnas ajustadas al alto del viewport sin scroll general;
 * en móvil fluye en columna limpia con selector táctil de subpaneles.
 */
export function SeccionCielo() {
  const {
    coordinates,
    coordenadasAvisosMeteo,
    bortleActual,
    tema,
    establecerFecha,
    irACieloConAstro,
    subpanelCielo,
    setSubpanelCielo,
    estadoSolar,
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

  const porcentajeLuna = Math.round(datosLunares.iluminacion * 100);
  const porcentajeCalidad = Math.min(
    100,
    Math.max(0, Math.round((calidadCielo.magnitudLimiteVisible / 7.2) * 100))
  );
  const claseRellenoCalidad = obtenerClaseRellenoCalidad(calidadCielo.veredicto);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-full lg:min-h-0 lg:overflow-y-auto pb-4">
      <h1 className="sr-only">SkyProject · Cielo en Vivo</h1>

      {/* Columna principal: Bóveda celeste + barra compacta de tiempo/capas */}
      <div className="lg:col-span-8 flex flex-col gap-3 min-h-0">
        <section
          ref={mapaContainerRef}
          aria-label="Bóveda Celeste en Tiempo Real"
          className={`boveda-marco hud-esquinas hud-${tema} borde-fino scroll-mt-20 p-2.5 md:p-3 rounded-2xl flex-1 min-h-[460px] xl:min-h-[530px] flex flex-col justify-between gap-1.5 overflow-hidden`}
        >
          <SkyMap />
        </section>

        <div className="shrink-0">
          <BarraControlTiempoCapas claseTarjeta="panel-observatorio borde-fino" compacto />
        </div>
      </div>

      {/* Columna lateral: Cabecera fija de calidad de cielo + subpaneles con scroll interno */}
      <aside
        aria-label="Paneles de condiciones y efemérides"
        className="lg:col-span-4 flex flex-col min-h-0 gap-3"
      >
        {/* Cabecera fija de calidad de cielo (Bortle / Luna / Crepúsculo) */}
        <section
          aria-label="Resumen de calidad del cielo"
          className={`panel-observatorio hud-esquinas hud-${tema} borde-fino rounded-2xl p-3 shrink-0 space-y-2.5`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="etiqueta-telemetria inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--texto-secundario)]">
              <Eye className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
              Calidad del cielo
            </span>
            <span
              className={`font-mono text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${obtenerClaseVeredicto(
                tema,
                calidadCielo.veredicto
              )}`}
            >
              {calidadCielo.veredicto}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <div className="superficie-elevada borde-fino rounded-lg px-2 py-1.5 min-w-0 space-y-1">
              <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                Bortle · NELM
              </span>
              <span className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] truncate block">
                B{bortleActual} · {calidadCielo.magnitudLimiteVisible.toFixed(1)}m
              </span>
              <div
                role="progressbar"
                aria-label="Índice visual de calidad del cielo"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={porcentajeCalidad}
                className="barra-telemetria w-full h-1.5"
              >
                <div
                  className={`barra-telemetria-relleno ${claseRellenoCalidad}`}
                  style={{ width: `${porcentajeCalidad}%` }}
                />
              </div>
            </div>

            <div className="superficie-elevada borde-fino rounded-lg px-2 py-1.5 min-w-0 space-y-1">
              <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                Luna
              </span>
              <span className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] truncate flex items-center gap-1">
                <Moon className="w-3 h-3 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                <span className="truncate">{porcentajeLuna}%</span>
              </span>
              <div
                role="progressbar"
                aria-label="Iluminación lunar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={porcentajeLuna}
                className="barra-telemetria w-full h-1.5"
              >
                <div
                  className="barra-telemetria-relleno"
                  style={{ width: `${porcentajeLuna}%` }}
                />
              </div>
            </div>

            <div className="superficie-elevada borde-fino rounded-lg px-2 py-1.5 min-w-0 space-y-1">
              <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                Crepúsculo
              </span>
              <span className="dato-tabular font-mono font-semibold text-[var(--texto-principal)] truncate flex items-center gap-1">
                {estadoSolar && estadoSolar.altitudSol >= 0 ? (
                  <Sun className="w-3 h-3 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                ) : (
                  <Moon className="w-3 h-3 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                )}
                <span className="truncate">
                  {estadoSolar ? estadoSolar.fase.replace('Crepúsculo ', 'Crep. ') : '—'}
                </span>
              </span>
              <span className="dato-tabular block font-mono text-[10px] text-[var(--texto-secundario)] truncate">
                {estadoSolar ? `Sol ${estadoSolar.altitudSol}°` : '—'}
              </span>
            </div>
          </div>
        </section>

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
          className={`panel-observatorio hud-esquinas hud-${tema} borde-fino rounded-2xl p-3 flex-1 min-h-0 lg:overflow-y-auto space-y-3`}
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

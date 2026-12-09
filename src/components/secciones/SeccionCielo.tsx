import { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import { CalendarClock, Cloud, CloudSun, Eye, Moon, Orbit } from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { precargarFotografiasPlanetarias } from '../../data/celestialDetails';
import type { CalidadCieloCalculada, SubpanelCielo, TemaVisual } from '../../types/astronomy';
import {
  calcularEfemeridesSolaresDia,
  formatearHoraEnZona,
} from '../../utils/lunarCalculations';
import { BarraControlTiempoCapas } from '../BarraControlTiempoCapas';
import { EventsPanel } from '../EventsPanel';
import { PanelSistemaSolar } from '../PanelSistemaSolar';
import { SkyMap } from '../SkyMap';
import { WeatherAlertsPanel } from '../weather/WeatherAlertsPanel';
import { WeatherPanel } from '../WeatherPanel';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

const MS_POR_DIA = 86_400_000;

function obtenerClaseVeredicto(
  tema: TemaVisual,
  veredicto: CalidadCieloCalculada['veredicto']
): string {
  if (tema === 'rojo') {
    if (veredicto === 'Excelente') {
      return 'border-red-500 bg-red-950/75 text-red-400';
    }
    if (veredicto === 'Bueno') {
      return 'border-red-600 bg-red-950/55 text-red-400';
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
    establecerFecha,
    irACieloConAstro,
    subpanelCielo,
    setSubpanelCielo,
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
      return { valor: '—', detalle: 'Sin efemérides' };
    }
    const hoy = calcularEfemeridesSolaresDia(
      fechaMediodiaCivil,
      coordinates,
      ubicacion.altitud
    );
    if (!hoy) {
      return { valor: '—', detalle: 'Sin efemérides' };
    }
    if (hoy.esNochePolar) {
      return { valor: 'Noche polar', detalle: 'Oscuridad 24 h' };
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
      };
    }

    const horaInicio = formatearHoraEnZona(inicioNoche, coordinates.timezone);
    const horaFin = formatearHoraEnZona(finNoche, coordinates.timezone);
    return {
      valor: `${horaInicio} – ${horaFin}`,
      detalle: 'Noche astronómica',
    };
  }, [claveDiaCivil, fechaMediodiaCivil, coordinates, ubicacion.altitud]);

  const porcentajeLuna = Math.round(datosLunares.iluminacion * 100);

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
      };
    }
    if (cargandoMeteo) {
      return { valor: '…', detalle: 'Actualizando' };
    }
    return { valor: '—', detalle: 'Sin conexión' };
  }, [meteo, cargandoMeteo]);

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
        <section
          aria-label="Resumen accionable de la noche"
          className="panel-observatorio borde-fino rounded-2xl px-3 py-2.5 shrink-0"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 divide-y-0 sm:divide-x sm:divide-[var(--borde-sutil)]">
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
        </section>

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

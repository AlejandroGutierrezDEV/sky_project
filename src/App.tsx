import { useCallback, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AstronomyGuide } from './components/AstronomyGuide';
import { BarraControlTiempoCapas } from './components/BarraControlTiempoCapas';
import { BarraFiltrosCatalogo } from './components/BarraFiltrosCatalogo';
import { BuscadorAstrosCombobox } from './components/BuscadorAstrosCombobox';
import { CelestialDetailSheet } from './components/CelestialDetailSheet';
import { Compass3DModal } from './components/Compass3DModal';
import { ContadorMeteorosModal } from './components/ContadorMeteorosModal';
import { CuadernoObservacionModal } from './components/CuadernoObservacionModal';
import { EventsPanel } from './components/EventsPanel';
import { Navbar } from './components/Navbar';
import { PanelConfiguracionUbicacion } from './components/PanelConfiguracionUbicacion';
import { PanelHerramientas } from './components/PanelHerramientas';
import { PanelSistemaSolar } from './components/PanelSistemaSolar';
import {
  HojaImpresionSesion,
  PlanificadorSesionModal,
} from './components/PlanificadorSesionModal';
import { SimuladorTelescopio } from './components/SimuladorTelescopio';
import { SkyMap } from './components/SkyMap';
import { StarfieldBackground } from './components/StarfieldBackground';
import { StarChartTab } from './components/star-chart/StarChartTab';
import { WeatherAlertsPanel } from './components/weather/WeatherAlertsPanel';
import { WeatherPanel } from './components/WeatherPanel';
import { TodayHighlightsWidget } from './components/widgets/TodayHighlightsWidget';
import { useObservatorio } from './context/ObservatoryContext';
import { useContadorMeteoros } from './hooks/useContadorMeteoros';
import { useCuadernoObservacion } from './hooks/useCuadernoObservacion';
import type { TemaVisual } from './types/astronomy';
import { ID_PANEL_SECCION, PREFIJO_ID_PESTANA } from './utils/navegacion';

/** Superficie de tarjeta basada en los tokens visuales de precisión (index.css). */
const CLASE_TARJETA = 'panel-observatorio';
const CLASE_HOVER_TARJETA = 'hover:border-[var(--borde-activo)]';

function obtenerClaseErrorInline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/40 text-red-400';
  if (tema === 'claro') return 'border-rose-400 bg-rose-50 text-rose-800';
  return 'border-rose-500/40 bg-rose-500/10 text-rose-300';
}

function obtenerClaseAvisoInformativo(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-700 bg-red-950/50 text-red-400';
  if (tema === 'claro') return 'border-sky-300 bg-sky-50 text-sky-900';
  return 'border-sky-500/40 bg-sky-500/10 text-sky-200';
}

export function App() {
  const {
    coordinates,
    coordenadasAvisosMeteo,
    bortleActual,
    tema,
    establecerFecha,
    seccionActiva,
    setSeccionActiva,
    brujulaAbierta,
    abrirBrujula,
    apuntarEnBrujulaDesdeFicha,
    planificadorAbierto,
    cuadernoAbierto,
    abrirCuadernoDesdeFicha,
    contadorMeteorosAbierto,
    abrirContadorMeteoros,
    irASimuladorTelescopio,
    errorPantallaActiva,
    errorGPS,
    avisoBortleGPS,
    cerrarAvisoBortleGPS,
    preferencias,
    filtrosCatalogo,
    actualizarFiltrosCatalogo,
    resetearFiltrosCatalogo,
    messier,
    totalMessierSobreHorizonte,
    magnitudLimiteEfectiva,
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
    astroSeleccionado,
    astroSeleccionadoId,
    seleccionarAstro,
    contextoSeleccionado,
    isSheetOpen,
    sheetStatus,
    sheetData,
    errorMessage,
    toggleSheet,
    clearFocus,
    objetivoDetalleSeleccionado,
    idsEnSesion,
    toggleObjetivo,
  } = useObservatorio();

  const { registros: registrosCuaderno, estaObservado } = useCuadernoObservacion();
  const { activo: sesionMeteorosActiva, totalAvistamientos: totalMeteorosSesion } =
    useContadorMeteoros();
  const [editandoUbicacion, setEditandoUbicacion] = useState(false);
  const mapaContainerRef = useRef<HTMLDivElement | null>(null);

  const desplazarAlMapa = useCallback(() => {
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

  const clasesTarjeta = CLASE_TARJETA;
  const claseHoverTarjeta = CLASE_HOVER_TARJETA;

  return (
    <>
      <div
        data-tema={tema}
        className="no-imprimir relative min-h-screen text-[var(--texto-principal)] transition-colors duration-300 motion-reduce:transition-none pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-[max(1rem,env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <StarfieldBackground tema={tema} />
        <Navbar
          panelUbicacionAbierto={editandoUbicacion}
          onAlternarUbicacion={() => setEditandoUbicacion((prev) => !prev)}
          sesionMeteorosActiva={sesionMeteorosActiva}
          totalMeteorosSesion={totalMeteorosSesion}
        />

        <div className="max-w-7xl mx-auto space-y-6 p-4 md:p-6">
          {errorGPS && !editandoUbicacion && (
            <p
              role="alert"
              className={`text-xs px-3 py-2 rounded-lg border ${obtenerClaseErrorInline(
                tema
              )}`}
            >
              {errorGPS}
            </p>
          )}

          {errorPantallaActiva && (
            <p
              role="alert"
              className={`text-xs px-3 py-2 rounded-lg border ${obtenerClaseErrorInline(
                tema
              )}`}
            >
              {errorPantallaActiva}
            </p>
          )}

          {avisoBortleGPS && !editandoUbicacion && (
            <div
              role="status"
              className={`text-xs px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${obtenerClaseAvisoInformativo(
                tema
              )}`}
            >
              <span>{avisoBortleGPS}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditandoUbicacion(true)}
                  className="min-h-11 sm:min-h-7 px-1 underline underline-offset-2 font-medium cursor-pointer"
                >
                  Ajustar Bortle
                </button>
                <button
                  type="button"
                  onClick={cerrarAvisoBortleGPS}
                  aria-label="Cerrar aviso de escala Bortle"
                  className="grid place-items-center min-w-11 min-h-11 sm:min-w-7 sm:min-h-7 rounded opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {editandoUbicacion && (
            <PanelConfiguracionUbicacion claseTarjeta={clasesTarjeta} />
          )}

          <main
            id={ID_PANEL_SECCION}
            role="tabpanel"
            aria-labelledby={`${PREFIJO_ID_PESTANA}${seccionActiva}`}
            className="space-y-6"
          >
            {seccionActiva === 'guia' && (
              <AstronomyGuide
                tema={tema}
                claseTarjeta={clasesTarjeta}
                onVolver={() => setSeccionActiva('cielo')}
                onAbrirBrujula={abrirBrujula}
              />
            )}

            {seccionActiva === 'explorar' && (
              <>
                <StarChartTab claseTarjeta={clasesTarjeta} />
                <PanelSistemaSolar
                  claseTarjeta={clasesTarjeta}
                  claseHoverTarjeta={claseHoverTarjeta}
                />
              </>
            )}

            {seccionActiva === 'herramientas' && (
              <>
                <h1 className="sr-only">SkyProject · Herramientas de campo</h1>
                <PanelHerramientas
                  claseTarjeta={clasesTarjeta}
                  totalRegistrosCuaderno={registrosCuaderno.length}
                  sesionMeteorosActiva={sesionMeteorosActiva}
                  totalMeteorosSesion={totalMeteorosSesion}
                />
                <SimuladorTelescopio
                  claseTarjeta={clasesTarjeta}
                  idSeccion="simulador-telescopio"
                />
              </>
            )}

            {seccionActiva === 'cielo' && (
              <>
                <h1 className="sr-only">SkyProject · Cielo en Vivo</h1>

                <BarraControlTiempoCapas claseTarjeta={clasesTarjeta} />

                <TodayHighlightsWidget
                  items={destacadosHoy}
                  isLoading={cargandoDestacados}
                  error={errorDestacados}
                  lastUpdated={destacadosActualizadosEn}
                  timezone={coordinates.timezone}
                  locationName={coordinates.name}
                  tema={tema}
                  claseTarjeta={clasesTarjeta}
                  onRetry={recargarDestacados}
                  onSelectTimestamp={(fechaObjetivo) => {
                    establecerFecha(fechaObjetivo);
                    desplazarAlMapa();
                  }}
                />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-7 space-y-6">
                    <div
                      ref={mapaContainerRef}
                      className={`scroll-mt-20 p-4 md:p-6 rounded-2xl border ${clasesTarjeta}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <h2 className="font-semibold text-sm uppercase tracking-wider text-[var(--texto-secundario)]">
                          Bóveda Celeste en Tiempo Real
                        </h2>
                        <BuscadorAstrosCombobox />
                      </div>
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
                      <SkyMap />
                    </div>

                    <EventsPanel
                      eventos={eventos}
                      tema={tema}
                      claseTarjeta={clasesTarjeta}
                      timezone={coordinates.timezone}
                      onSeleccionarFecha={(fechaEvento) => {
                        establecerFecha(fechaEvento);
                        desplazarAlMapa();
                      }}
                      onContarMeteoros={(lluviaId) => abrirContadorMeteoros(lluviaId)}
                    />
                  </div>

                  <div className="lg:col-span-5 space-y-4">
                    <WeatherPanel
                      meteo={meteo}
                      cargando={cargandoMeteo}
                      aviso={avisoMeteo}
                      tema={tema}
                      claseTarjeta={clasesTarjeta}
                      calidadCielo={calidadCielo}
                      bortle={bortleActual}
                      onSeleccionarHora={establecerFecha}
                    />

                    <WeatherAlertsPanel
                      coordinates={coordenadasAvisosMeteo}
                      tema={tema}
                      claseTarjeta={clasesTarjeta}
                    />
                  </div>
                </div>
              </>
            )}
          </main>
        </div>

        {(seccionActiva === 'cielo' || seccionActiva === 'explorar') && (
          <CelestialDetailSheet
            isOpen={isSheetOpen}
            status={sheetStatus}
            sheet={sheetData}
            fallbackName={contextoSeleccionado.fallbackName}
            fallbackSubtitle={contextoSeleccionado.fallbackSubtitle}
            ephemeris={contextoSeleccionado.ephemeris}
            errorMessage={errorMessage}
            tema={tema}
            onMinimize={() => toggleSheet(false)}
            onCloseAll={clearFocus}
            onRetry={
              astroSeleccionadoId
                ? () => seleccionarAstro(astroSeleccionadoId)
                : undefined
            }
            onApuntarEnBrujula={
              astroSeleccionado ? apuntarEnBrujulaDesdeFicha : undefined
            }
            onSimularEnTelescopio={
              astroSeleccionado && astroSeleccionado.categoria !== 'constelacion'
                ? irASimuladorTelescopio
                : undefined
            }
            objetivoSesion={objetivoDetalleSeleccionado}
            esObjetivoEnSesion={
              objetivoDetalleSeleccionado
                ? idsEnSesion.has(objetivoDetalleSeleccionado.id)
                : false
            }
            onToggleObjetivo={toggleObjetivo}
            observadoEnCuaderno={
              astroSeleccionadoId ? estaObservado(astroSeleccionadoId) : false
            }
            onRegistrarEnCuaderno={
              astroSeleccionado ? abrirCuadernoDesdeFicha : undefined
            }
          />
        )}

        {brujulaAbierta && <Compass3DModal />}
        {planificadorAbierto && <PlanificadorSesionModal />}
        {cuadernoAbierto && <CuadernoObservacionModal />}
        {contadorMeteorosAbierto && <ContadorMeteorosModal />}
      </div>

      <HojaImpresionSesion />
    </>
  );
}

export default App;

import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { CelestialDetailSheet } from './components/CelestialDetailSheet';
import { Navbar } from './components/Navbar';
import { PanelConfiguracionUbicacion } from './components/PanelConfiguracionUbicacion';
import { SeccionCielo } from './components/secciones/SeccionCielo';
import { SeccionExplorar } from './components/secciones/SeccionExplorar';
import { SeccionHerramientas } from './components/secciones/SeccionHerramientas';
import { StarfieldBackground } from './components/StarfieldBackground';
import { CargadorDiferido } from './components/ui/CargadorDiferido';
import { useObservatorio } from './context/ObservatoryContext';
import {
  PRIORIDAD_ATRAS_MODAL_SUPERIOR,
  resolverPrioridadCierreCapa,
  useBotonAtrasAndroid,
} from './hooks/useBotonAtrasAndroid';
import { useContadorMeteoros } from './hooks/useContadorMeteoros';
import { useCuadernoObservacion } from './hooks/useCuadernoObservacion';
import type { TemaVisual } from './types/astronomy';
import { calcularCurvaAltitudNocturna } from './utils/astronomia/curvaAltitud';
import { ID_PANEL_SECCION, PREFIJO_ID_PESTANA } from './utils/navegacion';

const AstronomyGuide = lazy(() => import('./components/AstronomyGuide').then((m) => ({ default: m.AstronomyGuide })));
const Compass3DModal = lazy(() => import('./components/Compass3DModal').then((m) => ({ default: m.Compass3DModal })));
const ContadorMeteorosModal = lazy(() => import('./components/ContadorMeteorosModal').then((m) => ({ default: m.ContadorMeteorosModal })));
const CuadernoObservacionModal = lazy(() => import('./components/CuadernoObservacionModal').then((m) => ({ default: m.CuadernoObservacionModal })));
const PlanificadorSesionModal = lazy(() => import('./components/PlanificadorSesionModal').then((m) => ({ default: m.PlanificadorSesionModal })));
const HojaImpresionSesion = lazy(() => import('./components/PlanificadorSesionModal').then((m) => ({ default: m.HojaImpresionSesion })));

/** Superficie de tarjeta basada en los tokens visuales de precisión (index.css). */
const CLASE_TARJETA = 'panel-observatorio borde-fino';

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

function obtenerClaseAvisoSalida(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#991b1b] bg-[#000000] text-[#ef4444] shadow-[0_0_0_1px_#450a0a]';
  if (tema === 'claro') return 'border-slate-300 bg-white/95 text-slate-900 shadow-lg';
  return 'border-sky-500/40 bg-slate-950/95 text-slate-100 shadow-xl';
}

export function App() {
  const {
    tema,
    seccionActiva,
    setSeccionActiva,
    subpanelCielo,
    setSubpanelCielo,
    subpanelExplorar,
    setSubpanelExplorar,
    subpanelHerramientas,
    setSubpanelHerramientas,
    brujulaAbierta,
    abrirBrujula,
    cerrarBrujula,
    apuntarEnBrujulaDesdeFicha,
    planificadorAbierto,
    cerrarPlanificador,
    cuadernoAbierto,
    cerrarCuaderno,
    contextoInicialCuaderno,
    abrirCuadernoDesdeFicha,
    contadorMeteorosAbierto,
    cerrarContadorMeteoros,
    irASimuladorTelescopio,
    irAEstudioAstrofoto,
    errorPantallaActiva,
    errorGPS,
    limpiarErrorGPS,
    avisoBortleGPS,
    cerrarAvisoBortleGPS,
    astroSeleccionado,
    astroSeleccionadoId,
    claveDiaCivil,
    coordenadasEstables,
    perfilHorizonte,
    fechaSeleccionada,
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
    totalObjetivosSesion,
    toggleObjetivo,
  } = useObservatorio();

  const { registros: registrosCuaderno, estaObservado } = useCuadernoObservacion();
  const { activo: sesionMeteorosActiva, totalAvistamientos: totalMeteorosSesion } =
    useContadorMeteoros();
  const [editandoUbicacion, setEditandoUbicacion] = useState(false);

  const capaSuperiorApp = resolverPrioridadCierreCapa({
    modalUbicacionAbierto: editandoUbicacion,
    planificadorAbierto,
    cuadernoAbierto,
    contadorMeteorosAbierto,
    brujulaAbierta,
    fichaDetalleAbierta: isSheetOpen,
  });

  const enSubpanelSecundario =
    (seccionActiva === 'cielo' && subpanelCielo !== 'meteorologia') ||
    (seccionActiva === 'explorar' && subpanelExplorar !== 'destacados') ||
    (seccionActiva === 'herramientas' && subpanelHerramientas !== 'telescopio');

  const { mostrarAvisoSalida, mensajeAvisoSalida } = useBotonAtrasAndroid({
    capaActiva: capaSuperiorApp,
    prioridad: PRIORIDAD_ATRAS_MODAL_SUPERIOR,
    cerrarCapaSuperior: () => {
      const cierres = {
        modal_ubicacion: () => setEditandoUbicacion(false),
        modal_planificador: cerrarPlanificador,
        modal_cuaderno: cerrarCuaderno,
        modal_meteoros: cerrarContadorMeteoros,
        modal_brujula: cerrarBrujula,
        ficha_detalle: () => toggleSheet(false),
      } as const;
      if (capaSuperiorApp && capaSuperiorApp in cierres) {
        cierres[capaSuperiorApp as keyof typeof cierres]();
        return true;
      }
      return false;
    },
    navegacionRaiz: {
      seccionActiva,
      enSubpanelSecundario,
      cerrarSubpanel: () => {
        if (seccionActiva === 'cielo') setSubpanelCielo('meteorologia');
        else if (seccionActiva === 'explorar') setSubpanelExplorar('destacados');
        else if (seccionActiva === 'herramientas') setSubpanelHerramientas('telescopio');
      },
      volverACielo: () => setSeccionActiva('cielo'),
    },
  });

  const astroFichaId = astroSeleccionado?.id ?? null;
  const astroFichaNombre = astroSeleccionado?.nombre ?? '';
  const astroFichaCategoria = astroSeleccionado?.categoria;

  // Curva nocturna memoizada estrictamente por claveDiaCivil + ubicación + astro + horizonte (nunca por Time-Lapse)
  const datosCurvaAstroFicha = useMemo(() => {
    if (!isSheetOpen || !astroFichaId || !astroFichaCategoria) return null;
    return calcularCurvaAltitudNocturna({
      astroId: astroFichaId,
      nombreAstro: astroFichaNombre,
      categoria: astroFichaCategoria,
      ubicacion: coordenadasEstables,
      claveDiaCivil,
      perfilHorizonte,
    });
  }, [
    isSheetOpen,
    astroFichaId,
    astroFichaNombre,
    astroFichaCategoria,
    coordenadasEstables,
    claveDiaCivil,
    perfilHorizonte,
  ]);

  useEffect(() => {
    if (!editandoUbicacion) return;
    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') {
        setEditandoUbicacion(false);
      }
    };
    document.addEventListener('keydown', manejarTecla);
    return () => document.removeEventListener('keydown', manejarTecla);
  }, [editandoUbicacion]);

  const hayAvisos =
    (Boolean(errorGPS) && !editandoUbicacion) ||
    Boolean(errorPantallaActiva) ||
    (Boolean(avisoBortleGPS) && !editandoUbicacion);

  return (
    <>
      <div
        data-tema={tema}
        className="no-imprimir relative min-h-dvh lg:h-dvh lg:overflow-hidden flex flex-col text-[var(--texto-principal)] transition-colors duration-300 motion-reduce:transition-none pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <StarfieldBackground tema={tema} />

        <Navbar
          panelUbicacionAbierto={editandoUbicacion}
          onAlternarUbicacion={() => setEditandoUbicacion((prev) => !prev)}
          sesionMeteorosActiva={sesionMeteorosActiva}
          totalMeteorosSesion={totalMeteorosSesion}
        />

        <div className="w-full max-w-7xl mx-auto flex-1 min-h-0 flex flex-col gap-3 p-3 sm:p-4 lg:overflow-hidden">
          {hayAvisos && (
            <div className="shrink-0 space-y-2">
              {errorGPS && !editandoUbicacion && (
                <div
                  role="alert"
                  className={`text-xs px-3 py-2 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${obtenerClaseErrorInline(
                    tema
                  )}`}
                >
                  <span>{errorGPS}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditandoUbicacion(true)}
                      className="min-h-11 sm:min-h-7 px-1 underline underline-offset-2 font-medium cursor-pointer"
                    >
                      Ubicación manual / favoritos
                    </button>
                    <button
                      type="button"
                      onClick={limpiarErrorGPS}
                      aria-label="Cerrar aviso de geolocalización"
                      className="grid place-items-center min-w-11 min-h-11 sm:min-w-7 sm:min-h-7 rounded opacity-75 hover:opacity-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {errorPantallaActiva && (
                <p
                  role="alert"
                  className={`text-xs px-3 py-2 rounded-lg border ${obtenerClaseErrorInline(tema)}`}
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
            </div>
          )}

          <main
            key={seccionActiva}
            id={ID_PANEL_SECCION}
            role="tabpanel"
            aria-labelledby={`${PREFIJO_ID_PESTANA}${seccionActiva}`}
            className="vista-observatorio-activa flex-1 min-h-0 flex flex-col"
          >
            {seccionActiva === 'cielo' && <SeccionCielo />}

            {seccionActiva === 'explorar' && <SeccionExplorar />}

            {seccionActiva === 'herramientas' && (
              <SeccionHerramientas
                totalRegistrosCuaderno={registrosCuaderno.length}
                sesionMeteorosActiva={sesionMeteorosActiva}
                totalMeteorosSesion={totalMeteorosSesion}
              />
            )}

            {seccionActiva === 'guia' && (
              <div className="flex-1 min-h-0 lg:overflow-y-auto pr-0.5">
                <Suspense fallback={<CargadorDiferido etiqueta="Cargando Guía del Observatorio…" />}>
                  <AstronomyGuide
                    tema={tema}
                    claseTarjeta={CLASE_TARJETA}
                    onVolver={() => setSeccionActiva('cielo')}
                    onAbrirBrujula={abrirBrujula}
                  />
                </Suspense>
              </div>
            )}
          </main>
        </div>

        {/* Modales y hojas transversales disponibles desde cualquier sección */}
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
            astroSeleccionadoId ? () => seleccionarAstro(astroSeleccionadoId) : undefined
          }
          onApuntarEnBrujula={astroSeleccionado ? apuntarEnBrujulaDesdeFicha : undefined}
          onSimularEnTelescopio={
            astroSeleccionado && astroSeleccionado.categoria !== 'constelacion'
              ? irASimuladorTelescopio
              : undefined
          }
          onEncuadrarEnAstrofoto={
            astroSeleccionado && astroSeleccionado.categoria !== 'constelacion'
              ? () => irAEstudioAstrofoto(astroSeleccionado.id)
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
          onRegistrarEnCuaderno={astroSeleccionado ? abrirCuadernoDesdeFicha : undefined}
          datosCurvaAltitud={datosCurvaAstroFicha}
          instanteActualMs={fechaSeleccionada.getTime()}
        />

        {editandoUbicacion && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Configuración de punto de observación y favoritos"
            data-modal-superior="true"
            className="fixed inset-0 z-[60] flex items-start sm:items-center justify-center p-3 sm:p-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] bg-black/70 backdrop-blur-sm"
            onPointerDown={(evento) => {
              if (evento.target === evento.currentTarget) {
                setEditandoUbicacion(false);
              }
            }}
          >
            <div className="relative w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-2xl">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => setEditandoUbicacion(false)}
                  aria-label="Cerrar configuración de ubicación"
                  className="panel-observatorio borde-fino inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3 rounded-xl text-xs font-medium text-[var(--texto-principal)] hover:border-[var(--borde-activo)] cursor-pointer transition-colors motion-reduce:transition-none"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                  <span>Cerrar</span>
                </button>
              </div>
              <PanelConfiguracionUbicacion claseTarjeta={CLASE_TARJETA} />
            </div>
          </div>
        )}

        {brujulaAbierta && (
          <Suspense fallback={<CargadorDiferido modal etiqueta="Cargando Brújula 3D…" />}>
            <Compass3DModal />
          </Suspense>
        )}
        {planificadorAbierto && (
          <Suspense fallback={<CargadorDiferido modal etiqueta="Cargando Planificador…" />}>
            <PlanificadorSesionModal />
          </Suspense>
        )}
        {cuadernoAbierto && (
          <Suspense fallback={<CargadorDiferido modal etiqueta="Cargando Cuaderno de Campo…" />}>
            <CuadernoObservacionModal contextoInicial={contextoInicialCuaderno ?? undefined} />
          </Suspense>
        )}
        {contadorMeteorosAbierto && (
          <Suspense fallback={<CargadorDiferido modal etiqueta="Cargando Contador de Meteoros…" />}>
            <ContadorMeteorosModal />
          </Suspense>
        )}

        {mostrarAvisoSalida && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-x-0 z-[70] flex justify-center px-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <span
              className={`px-4 py-2.5 rounded-full border text-xs font-medium tracking-wide ${obtenerClaseAvisoSalida(
                tema
              )}`}
            >
              {mensajeAvisoSalida}
            </span>
          </div>
        )}
      </div>

      {(planificadorAbierto || totalObjetivosSesion > 0) && (
        <Suspense fallback={null}>
          <HojaImpresionSesion />
        </Suspense>
      )}
    </>
  );
}

export default App;

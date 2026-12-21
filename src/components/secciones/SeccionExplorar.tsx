import { lazy, Suspense, useId, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ClipboardList,
  Compass,
  FileText,
  Layers,
  Map as IconoMapa,
  Sparkles,
  Star,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { useCuadernoObservacion } from '../../hooks/useCuadernoObservacion';
import type { SubpanelExplorar } from '../../types/astronomy';
import { BarraFiltrosCatalogo } from '../BarraFiltrosCatalogo';
import { BuscadorAstrosCombobox } from '../BuscadorAstrosCombobox';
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
const StarChartTab = lazy(() =>
  import('../star-chart/StarChartTab').then((modulo) => ({ default: modulo.StarChartTab }))
);

type PestanaCatalogo = 'messier' | 'estrellas' | 'constelaciones';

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
    tema,
    subpanelExplorar,
    setSubpanelExplorar,
    irACieloConAstro,
    seleccionarAstro,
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
    totalObjetivosSesion,
  } = useObservatorio();

  const { estaObservado, registros } = useCuadernoObservacion();
  const [pestanaCatalogo, setPestanaCatalogo] = useState<PestanaCatalogo>('messier');
  const [cartaAbierta, setCartaAbierta] = useState(false);
  const idPanelExplorar = useId();

  const totalMessierObservados = useMemo(() => {
    const unicos = new Set<string>();
    for (const registro of registros) {
      if (registro.categoriaAstro === 'messier') {
        unicos.add(registro.astroId.trim().toUpperCase());
      }
    }
    return unicos.size;
  }, [registros]);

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

  const clavePaginacionCatalogo = `${pestanaCatalogo}|${filtrosCatalogo.tipo}|${filtrosCatalogo.instrumento}|${String(filtrosCatalogo.soloPorEncimaHorizonte)}`;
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

  const constelacionesOrdenadas = useMemo(
    () => [...constelaciones].sort((a, b) => b.centroAltitud - a.centroAltitud),
    [constelaciones]
  );

  const estrellasMostradas = useMemo(
    () => estrellasOrdenadas.slice(0, limiteVisible),
    [estrellasOrdenadas, limiteVisible]
  );

  const messierMostrados = useMemo(
    () => messierOrdenados.slice(0, limiteVisible),
    [messierOrdenados, limiteVisible]
  );

  const constelacionesMostradas = useMemo(
    () => constelacionesOrdenadas.slice(0, limiteVisible),
    [constelacionesOrdenadas, limiteVisible]
  );

  const totalOrdenados =
    pestanaCatalogo === 'messier'
      ? messierOrdenados.length
      : pestanaCatalogo === 'estrellas'
        ? estrellasOrdenadas.length
        : constelacionesOrdenadas.length;

  const cantidadMostrada =
    pestanaCatalogo === 'messier'
      ? messierMostrados.length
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

  if (cartaAbierta) {
    return (
      <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
        <h1 className="sr-only">SkyProject · Carta Astronómica</h1>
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
            Carta cenital sincronizada con {ubicacion.nombre}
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
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      <h1 className="sr-only">SkyProject · Explorar catálogos, carta y planificador</h1>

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
                          etiqueta: `Messier (${messier.length}/110)`,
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
                      Observados: {totalMessierObservados}/110 Messier
                    </span>
                  </div>
                </div>

                {pestanaCatalogo === 'messier' && (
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
                {pestanaCatalogo === 'messier' &&
                  messierMostrados.map((obj) => {
                    const observado = estaObservado(obj.id);
                    const sobreHorizonte = obj.altitud >= 0;
                    const titulo = obj.nombreComun
                      ? `${obj.id} · ${obj.nombreComun}`
                      : `${obj.id} · ${obj.nombreNGC}`;
                    return (
                      <li
                        key={obj.id}
                        className="superficie-elevada borde-fino rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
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
                        <div className="flex items-center gap-2 shrink-0">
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

                {pestanaCatalogo === 'estrellas' &&
                  estrellasMostradas.map((est) => {
                    const sobreHorizonte = est.altitud >= 0;
                    const titulo = est.nombre ? `${est.nombre} (${est.id})` : est.id;
                    return (
                      <li
                        key={est.id}
                        className="superficie-elevada borde-fino rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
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
                        className="superficie-elevada borde-fino rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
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
                  Estrellas activas
                </span>
                <span className="dato-tabular font-mono text-base font-bold text-[var(--texto-principal)]">
                  {estrellas.length}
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
    </div>
  );
}

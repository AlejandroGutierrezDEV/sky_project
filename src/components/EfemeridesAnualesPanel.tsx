import { lazy, Suspense, useCallback, useId, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Compass,
  Eclipse,
  Eye,
  Filter,
  Globe,
  Moon,
  Play,
  Sparkles,
  Sun,
} from 'lucide-react';
import { IDENTIDAD_MARCA } from '../data/marca';
import { useObservatorio } from '../context/ObservatoryContext';
import type {
  CategoriaEfemeride,
  EfemerideAnual,
  EstadoVisibilidadLocal,
  TemaVisual,
} from '../types/astronomy';
import {
  calcularEfemeridesAnuales,
  formatearEtiquetaMesIana,
  formatearFechaCortaIana,
} from '../utils/astronomia/efemeridesAnuales';
import {
  construirNombreArchivoIcs,
  descargarArchivoIcs,
  generarContenidoIcsEvento,
  generarContenidoIcsLista,
} from '../utils/exportarCalendarioIcs';
import { normalizarZonaHoraria } from '../utils/lunarCalculations';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';
import { CONFIGURACION_NAVEGACION } from '../utils/navegacion';
import { CargadorDiferido } from './ui/CargadorDiferido';
import { NumeroAnimado } from './ui/NumeroAnimado';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from './ui/PestanaDeslizante';
import { RejillaEscalonada } from './ui/RejillaEscalonada';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';

const SimuladorEclipses = lazy(() =>
  import('./SimuladorEclipses').then((modulo) => ({ default: modulo.SimuladorEclipses }))
);

export type FiltroGrupoEfemeride =
  | 'todas'
  | 'eclipses'
  | 'planetas'
  | 'luna'
  | 'lluvias'
  | 'estaciones';

const OPCIONES_FILTRO_CATEGORIA: ReadonlyArray<OpcionPestanaDeslizante<FiltroGrupoEfemeride>> = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'eclipses', etiqueta: 'Eclipses' },
  { id: 'planetas', etiqueta: 'Planetas' },
  { id: 'luna', etiqueta: 'Luna' },
  { id: 'lluvias', etiqueta: 'Lluvias' },
  { id: 'estaciones', etiqueta: 'Estaciones' },
];

const ETIQUETA_CATEGORIA_CORTA: Readonly<Record<CategoriaEfemeride, string>> = {
  eclipse_lunar: 'Eclipse lunar',
  eclipse_solar: 'Eclipse solar',
  oposicion: 'Oposición',
  elongacion: 'Elongación',
  fase_lunar: 'Fase lunar',
  apside_lunar: 'Ápside lunar',
  estacion: 'Estación',
  lluvia_meteoros: 'Lluvia de meteoros',
};

const SECCION_CIELO_ID = CONFIGURACION_NAVEGACION[0]?.id ?? 'cielo';

function coincideGrupoCategoria(
  categoria: CategoriaEfemeride,
  grupo: FiltroGrupoEfemeride
): boolean {
  switch (grupo) {
    case 'todas':
      return true;
    case 'eclipses':
      return categoria === 'eclipse_lunar' || categoria === 'eclipse_solar';
    case 'planetas':
      return categoria === 'oposicion' || categoria === 'elongacion';
    case 'luna':
      return categoria === 'fase_lunar' || categoria === 'apside_lunar';
    case 'lluvias':
      return categoria === 'lluvia_meteoros';
    case 'estaciones':
      return categoria === 'estacion';
  }
}

function obtenerClaseInsigniaVisibilidad(
  tema: TemaVisual,
  visibilidad: EstadoVisibilidadLocal
): string {
  if (tema === 'rojo') {
    if (visibilidad === 'optima') {
      return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    }
    if (visibilidad === 'parcial_horizonte') {
      return 'border-[#dc2626] bg-[#450a0a]/55 text-[#dc2626]';
    }
    return 'border-[#991b1b] bg-[#000000] text-[#991b1b]';
  }

  if (tema === 'claro') {
    if (visibilidad === 'optima') {
      return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    }
    if (visibilidad === 'parcial_horizonte') {
      return 'border-amber-300 bg-amber-50 text-amber-900';
    }
    return 'border-slate-300 bg-slate-100 text-slate-600';
  }

  if (visibilidad === 'optima') {
    return 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200';
  }
  if (visibilidad === 'parcial_horizonte') {
    return 'border-amber-400/40 bg-amber-500/15 text-amber-200';
  }
  return 'border-slate-700 bg-slate-900/75 text-slate-400';
}

function obtenerEtiquetaVisibilidad(visibilidad: EstadoVisibilidadLocal): string {
  switch (visibilidad) {
    case 'optima':
      return 'Óptima aquí';
    case 'parcial_horizonte':
      return 'Parcial / Horizonte';
    case 'no_visible':
      return 'No visible aquí';
  }
}

function obtenerClaseCategoriaChip(tema: TemaVisual, categoria: CategoriaEfemeride): string {
  if (tema === 'rojo') {
    return categoria === 'eclipse_solar' || categoria === 'eclipse_lunar'
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (categoria === 'eclipse_solar' || categoria === 'eclipse_lunar') {
    return tema === 'claro'
      ? 'border-sky-300 bg-sky-50 text-sky-900'
      : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200';
  }
  return tema === 'claro'
    ? 'border-slate-300 bg-slate-100 text-slate-700'
    : 'border-slate-700 bg-slate-800/80 text-slate-300';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444] hover:bg-[#7f1d1d]/60';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-cyan-400/60 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonSecundario(tema: TemaVisual, activo = false): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] font-semibold'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]';
  }
  if (tema === 'claro') {
    return activo
      ? 'border-sky-600 bg-sky-50 text-sky-900 font-semibold'
      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  }
  return activo
    ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200 font-semibold'
    : 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseSelect(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900';
  }
  return 'border-slate-700 bg-slate-900/85 text-slate-100 [color-scheme:dark]';
}

function obtenerClaseOption(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'bg-white text-slate-900';
  return 'bg-slate-900 text-slate-100';
}

function obtenerClaseAvisoStatus(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a]/75 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-300 bg-sky-50 text-sky-950';
  }
  return 'border-cyan-400/40 bg-cyan-950/45 text-cyan-100';
}

function IconoCategoriaEfemeride({
  categoria,
}: Readonly<{ categoria: CategoriaEfemeride }>) {
  switch (categoria) {
    case 'eclipse_lunar':
    case 'eclipse_solar':
      return <Eclipse className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'oposicion':
    case 'elongacion':
      return <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'fase_lunar':
    case 'apside_lunar':
      return <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'lluvia_meteoros':
      return <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'estacion':
      return <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

/**
 * Panel principal del Motor Anual de Efemérides, Simulador Interactivo de Eclipses
 * y Exportador de Calendario `.ics` Offline (12 meses).
 * Memoizado estrictamente por `claveDiaCivil` + coordenadas del observatorio.
 */
export function EfemeridesAnualesPanel() {
  const {
    tema,
    ubicacion,
    coordenadasEstables,
    claveDiaCivil,
    irACieloConAstro,
    establecerFecha,
    setSeccionActiva,
    clearFocus,
  } = useObservatorio();

  const idSelectMes = useId();
  const contenedorSimuladorRef = useRef<HTMLDivElement | null>(null);

  const [grupoCategoria, setGrupoCategoria] = useState<FiltroGrupoEfemeride>('todas');
  const [soloVisibles, setSoloVisibles] = useState(false);
  const [mesSeleccionado, setMesSeleccionado] = useState<string>('todos');
  const [eclipseSimuladoId, setEclipseSimuladoId] = useState<string | null>(null);
  const [avisoIcs, setAvisoIcs] = useState<string | null>(null);

  const zonaHorariaActiva = useMemo(
    () =>
      normalizarZonaHoraria(
        coordenadasEstables.timezone ?? ubicacion.timezone,
        coordenadasEstables.latitud,
        coordenadasEstables.longitud
      ),
    [
      coordenadasEstables.timezone,
      ubicacion.timezone,
      coordenadasEstables.latitud,
      coordenadasEstables.longitud,
    ]
  );

  // Catálogo anual desacoplado del reloj de Time-Lapse (solo depende de claveDiaCivil y ubicación)
  const efemeridesAnuales = useMemo(
    () =>
      calcularEfemeridesAnuales({
        claveDiaCivilInicio: claveDiaCivil,
        latitud: coordenadasEstables.latitud,
        longitud: coordenadasEstables.longitud,
        elevacionMetros: coordenadasEstables.altitud,
        zonaHorariaIana: zonaHorariaActiva,
        mesesVentana: 12,
      }),
    [
      claveDiaCivil,
      coordenadasEstables.latitud,
      coordenadasEstables.longitud,
      coordenadasEstables.altitud,
      zonaHorariaActiva,
    ]
  );

  const eclipsesDelAnio = useMemo(
    () => efemeridesAnuales.filter((ev) => Boolean(ev.eclipse)),
    [efemeridesAnuales]
  );

  const estadisticasAnuales = useMemo(() => {
    let eclipsesVisibles = 0;
    let lluviasLunaFavorable = 0;

    for (const ev of efemeridesAnuales) {
      if (
        (ev.categoria === 'eclipse_lunar' || ev.categoria === 'eclipse_solar') &&
        ev.visibilidadLocal !== 'no_visible'
      ) {
        eclipsesVisibles += 1;
      }
      if (
        ev.categoria === 'lluvia_meteoros' &&
        ev.visibilidadLocal !== 'no_visible' &&
        ev.subtitulo.toLowerCase().includes('luna favorable')
      ) {
        lluviasLunaFavorable += 1;
      }
    }

    // Selección del próximo hito destacado (prioriza eclipses visibles, oposiciones, superlunas o lluvias óptimas)
    const proximoHito =
      efemeridesAnuales.find(
        (ev) =>
          ev.visibilidadLocal !== 'no_visible' &&
          (ev.categoria === 'eclipse_solar' ||
            ev.categoria === 'eclipse_lunar' ||
            ev.categoria === 'oposicion' ||
            ev.categoria === 'lluvia_meteoros' ||
            ev.titulo.includes('Superluna'))
      ) ??
      efemeridesAnuales.find((ev) => ev.visibilidadLocal !== 'no_visible') ??
      efemeridesAnuales[0] ??
      null;

    return {
      totalEventos: efemeridesAnuales.length,
      eclipsesVisibles,
      lluviasLunaFavorable,
      proximoHito,
    };
  }, [efemeridesAnuales]);

  const mesesDisponibles = useMemo(() => {
    const vistos = new Set<string>();
    const lista: Array<{ clave: string; etiqueta: string }> = [];
    for (const ev of efemeridesAnuales) {
      if (!vistos.has(ev.claveMes)) {
        vistos.add(ev.claveMes);
        lista.push({
          clave: ev.claveMes,
          etiqueta: formatearEtiquetaMesIana(ev.claveMes, zonaHorariaActiva),
        });
      }
    }
    return lista;
  }, [efemeridesAnuales, zonaHorariaActiva]);

  const mesEfectivo =
    mesSeleccionado === 'todos' || mesesDisponibles.some((m) => m.clave === mesSeleccionado)
      ? mesSeleccionado
      : 'todos';

  const eventosFiltrados = useMemo(
    () =>
      efemeridesAnuales.filter((ev) => {
        if (!coincideGrupoCategoria(ev.categoria, grupoCategoria)) return false;
        if (soloVisibles && ev.visibilidadLocal === 'no_visible') return false;
        if (mesEfectivo !== 'todos' && ev.claveMes !== mesEfectivo) return false;
        return true;
      }),
    [efemeridesAnuales, grupoCategoria, soloVisibles, mesEfectivo]
  );

  const gruposMensuales = useMemo(() => {
    const mapa = new Map<string, EfemerideAnual[]>();
    for (const ev of eventosFiltrados) {
      const lista = mapa.get(ev.claveMes);
      if (lista) {
        lista.push(ev);
      } else {
        mapa.set(ev.claveMes, [ev]);
      }
    }
    return Array.from(mapa.entries()).map(([claveMes, eventos]) => ({
      claveMes,
      etiquetaMes: formatearEtiquetaMesIana(claveMes, zonaHorariaActiva),
      eventos,
    }));
  }, [eventosFiltrados, zonaHorariaActiva]);

  const eclipseSimuladoActivo = useMemo(() => {
    if (!eclipseSimuladoId) return null;
    return eclipsesDelAnio.find((ev) => ev.id === eclipseSimuladoId) ?? null;
  }, [eclipseSimuladoId, eclipsesDelAnio]);

  const abrirSimuladorParaEclipse = useCallback((evento: EfemerideAnual) => {
    if (!evento.eclipse) return;
    setEclipseSimuladoId(evento.id);
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        const nodo = contenedorSimuladorRef.current;
        if (nodo && typeof nodo.scrollIntoView === 'function') {
          nodo.scrollIntoView({
            behavior: detectarMovimientoReducido() ? 'auto' : 'smooth',
            block: 'nearest',
          });
        }
      });
    }
  }, []);

  const manejarViajarABoveda = useCallback(
    (fechaEvento: Date, astroIdBoveda: string | null) => {
      if (Number.isNaN(fechaEvento.getTime())) return;
      if (astroIdBoveda) {
        irACieloConAstro(astroIdBoveda, fechaEvento);
      } else {
        clearFocus();
        establecerFecha(fechaEvento);
        setSeccionActiva(SECCION_CIELO_ID);
      }
    },
    [irACieloConAstro, clearFocus, establecerFecha, setSeccionActiva]
  );

  const manejarExportarEventoIndividualIcs = useCallback(
    (evento: EfemerideAnual) => {
      const contenido = generarContenidoIcsEvento(evento, {
        nombreObservatorio: ubicacion.nombre,
        zonaHorariaIana: zonaHorariaActiva,
        incluirAlarma: true,
      });
      const nombreArchivo = construirNombreArchivoIcs(evento.titulo, evento.claveDiaCivil);
      const ok = descargarArchivoIcs(contenido, nombreArchivo);
      setAvisoIcs(
        ok
          ? `Evento «${evento.titulo}» exportado a calendario (${nombreArchivo}).`
          : 'No fue posible generar el archivo .ics en este entorno.'
      );
    },
    [ubicacion.nombre, zonaHorariaActiva]
  );

  const manejarExportarVistaFiltradaIcs = useCallback(() => {
    if (eventosFiltrados.length === 0) {
      setAvisoIcs(
        'No hay efemérides que coincidan con los filtros actuales para exportar un calendario .ics.'
      );
      return;
    }

    const contenido = generarContenidoIcsLista(eventosFiltrados, {
      nombreObservatorio: ubicacion.nombre,
      zonaHorariaIana: zonaHorariaActiva,
      incluirAlarma: true,
      nombreCalendario: `${IDENTIDAD_MARCA.nombreVisible} · Efemérides (${ubicacion.nombre || zonaHorariaActiva})`,
    });
    const sufijo = mesEfectivo !== 'todos' ? mesEfectivo : claveDiaCivil;
    const nombreArchivo = construirNombreArchivoIcs(
      `skyproject-efemerides-${grupoCategoria}`,
      sufijo
    );
    const ok = descargarArchivoIcs(contenido, nombreArchivo);
    setAvisoIcs(
      ok
        ? `Calendario .ics exportado con ${eventosFiltrados.length} ${
            eventosFiltrados.length === 1 ? 'efeméride' : 'efemérides'
          } (${nombreArchivo}).`
        : 'No fue posible descargar el calendario .ics en este dispositivo.'
    );
  }, [
    eventosFiltrados,
    ubicacion.nombre,
    zonaHorariaActiva,
    mesEfectivo,
    claveDiaCivil,
    grupoCategoria,
  ]);

  return (
    <div className="panel-observatorio borde-fino rounded-2xl p-3.5 sm:p-4 flex-1 min-h-0 lg:overflow-y-auto space-y-4">
      {/* Cabecera descriptiva de estación y ventana anual */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="etiqueta-telemetria text-[10px] text-[var(--acento-texto)]">
            Motor astronómico offline · Próximos 12 meses ({zonaHorariaActiva})
          </p>
          <h2 className="font-display text-lg font-semibold text-[var(--texto-principal)]">
            Efemérides Anuales, Eclipses y Calendario .ics
          </h2>
        </div>

        {eclipsesDelAnio.length > 0 && !eclipseSimuladoActivo && (
          <button
            type="button"
            onClick={() => abrirSimuladorParaEclipse(eclipsesDelAnio[0])}
            className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
              tema
            )}`}
          >
            <Eclipse className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Abrir simulador de eclipses ({eclipsesDelAnio.length})</span>
          </button>
        )}
      </header>

      {/* Franja resumen con contadores animados y tarjeta de Próximo hito destacado */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <TarjetaSpotlight className="superficie-editorial p-3 flex flex-col justify-between gap-1">
            <span className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
              Eventos (12 meses)
            </span>
            <p className="font-display text-2xl font-bold text-[var(--texto-principal)]">
              <NumeroAnimado valor={estadisticasAnuales.totalEventos} />
            </p>
            <span className="text-[11px] text-[var(--texto-secundario)]">
              8 categorías astronómicas
            </span>
          </TarjetaSpotlight>

          <TarjetaSpotlight className="superficie-editorial p-3 flex flex-col justify-between gap-1">
            <span className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
              Eclipses visibles aquí
            </span>
            <p className="font-display text-2xl font-bold text-[var(--acento-texto)]">
              <NumeroAnimado valor={estadisticasAnuales.eclipsesVisibles} />
            </p>
            <span className="text-[11px] text-[var(--texto-secundario)]">
              De {eclipsesDelAnio.length} eclipses globales
            </span>
          </TarjetaSpotlight>

          <TarjetaSpotlight className="superficie-editorial p-3 flex flex-col justify-between gap-1">
            <span className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
              Lluvias luna favorable
            </span>
            <p className="font-display text-2xl font-bold text-[var(--texto-principal)]">
              <NumeroAnimado valor={estadisticasAnuales.lluviasLunaFavorable} />
            </p>
            <span className="text-[11px] text-[var(--texto-secundario)]">
              Cielo oscuro en el máximo
            </span>
          </TarjetaSpotlight>
        </div>

        {/* Único elemento con haz perimetral activo en esta vista */}
        {estadisticasAnuales.proximoHito && (
          <TarjetaSpotlight
            conHazBorde
            aria-label="Próximo hito astronómico destacado"
            className="lg:col-span-5 superficie-editorial p-3.5 flex flex-col justify-between gap-2.5"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="etiqueta-telemetria text-[10px] text-[var(--acento-texto)]">
                  Próximo hito destacado
                </span>
                <span className="dato-tabular font-mono text-[11px] text-[var(--texto-secundario)]">
                  {formatearFechaCortaIana(
                    new Date(estadisticasAnuales.proximoHito.instantePicoIsoUtc),
                    zonaHorariaActiva
                  )}
                </span>
              </div>
              <p className="font-display text-sm font-semibold text-[var(--texto-principal)]">
                {estadisticasAnuales.proximoHito.titulo}
              </p>
              <p className="text-xs text-[var(--texto-secundario)] line-clamp-2">
                {estadisticasAnuales.proximoHito.resumenVisibilidad}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {estadisticasAnuales.proximoHito.eclipse && (
                <button
                  type="button"
                  onClick={() => {
                    if (estadisticasAnuales.proximoHito) {
                      abrirSimuladorParaEclipse(estadisticasAnuales.proximoHito);
                    }
                  }}
                  className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                    tema
                  )}`}
                >
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Simular eclipse</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const hito = estadisticasAnuales.proximoHito;
                  if (hito) {
                    manejarViajarABoveda(new Date(hito.instantePicoIsoUtc), hito.astroIdBoveda);
                  }
                }}
                className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )}`}
              >
                <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ver en Bóveda</span>
              </button>
            </div>
          </TarjetaSpotlight>
        )}
      </div>

      {/* Barra compacta de filtros y exportación .ics */}
      <div className="superficie-editorial p-2.5 sm:p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="w-full xl:w-auto min-w-0 max-w-full">
            <PestanaDeslizante
              opciones={OPCIONES_FILTRO_CATEGORIA}
              valorActivo={grupoCategoria}
              onChange={(nuevo) => {
                setGrupoCategoria(nuevo);
                setAvisoIcs(null);
              }}
              ariaLabel="Filtrar efemérides por categoría"
              alturaTactilCompleta
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto justify-between xl:justify-end">
            <button
              type="button"
              aria-pressed={soloVisibles}
              onClick={() => {
                setSoloVisibles((prev) => !prev);
                setAvisoIcs(null);
              }}
              className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema,
                soloVisibles
              )}`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Solo visibles aquí</span>
            </button>

            <div className="inline-flex items-center gap-1.5">
              <label htmlFor={idSelectMes} className="sr-only">
                Filtrar por mes
              </label>
              <Filter className="w-3.5 h-3.5 text-[var(--texto-secundario)] shrink-0" aria-hidden="true" />
              <select
                id={idSelectMes}
                aria-label="Filtrar por mes"
                value={mesEfectivo}
                onChange={(ev) => {
                  setMesSeleccionado(ev.target.value);
                  setAvisoIcs(null);
                }}
                className={`foco-editorial min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer ${obtenerClaseSelect(
                  tema
                )}`}
              >
                <option value="todos" className={obtenerClaseOption(tema)}>
                  Todos los meses ({efemeridesAnuales.length})
                </option>
                {mesesDisponibles.map((m) => (
                  <option key={m.clave} value={m.clave} className={obtenerClaseOption(tema)}>
                    {m.etiqueta}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={manejarExportarVistaFiltradaIcs}
              className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                tema
              )}`}
            >
              <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Exportar vista (.ics)</span>
            </button>
          </div>
        </div>

        {avisoIcs && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${obtenerClaseAvisoStatus(
              tema
            )}`}
          >
            <span>{avisoIcs}</span>
            <button
              type="button"
              onClick={() => setAvisoIcs(null)}
              className="foco-editorial min-h-11 sm:min-h-8 px-2 font-mono text-[11px] underline cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}
      </div>

      {/* Simulador interactivo de eclipses diferido (React.lazy + Suspense) */}
      {eclipseSimuladoActivo && (
        <div ref={contenedorSimuladorRef}>
          <Suspense fallback={<CargadorDiferido etiqueta="Cargando simulador de eclipses…" />}>
            <SimuladorEclipses
              evento={eclipseSimuladoActivo}
              eclipsesDisponibles={eclipsesDelAnio}
              tema={tema}
              latitud={coordenadasEstables.latitud}
              longitud={coordenadasEstables.longitud}
              elevacionMetros={coordenadasEstables.altitud}
              zonaHorariaIana={zonaHorariaActiva}
              onSeleccionarEclipse={(nuevoEclipse) => setEclipseSimuladoId(nuevoEclipse.id)}
              onViajarABoveda={manejarViajarABoveda}
              onExportarIcs={manejarExportarEventoIndividualIcs}
              onCerrar={() => setEclipseSimuladoId(null)}
            />
          </Suspense>
        </div>
      )}

      {/* Listado cronológico agrupado por claveMes IANA */}
      {gruposMensuales.length === 0 ? (
        <div
          role="status"
          className="superficie-editorial p-6 text-center space-y-2"
        >
          <p className="font-display text-sm font-semibold text-[var(--texto-principal)]">
            Sin efemérides con los filtros seleccionados
          </p>
          <p className="text-xs text-[var(--texto-secundario)]">
            Prueba a mostrar todas las categorías, desactivar «Solo visibles aquí» o seleccionar «Todos los meses».
          </p>
          <button
            type="button"
            onClick={() => {
              setGrupoCategoria('todas');
              setSoloVisibles(false);
              setMesSeleccionado('todos');
              setAvisoIcs(null);
            }}
            className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-xl border text-xs font-medium cursor-pointer ${obtenerClaseBotonSecundario(
              tema
            )}`}
          >
            Restablecer filtros
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {gruposMensuales.map((grupo) => (
            <section
              key={grupo.claveMes}
              aria-label={`Efemérides de ${grupo.etiquetaMes}`}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--borde-separador)]">
                <h3 className="font-display text-sm font-semibold text-[var(--texto-principal)] inline-flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[var(--acento-texto)]" aria-hidden="true" />
                  <span>{grupo.etiquetaMes}</span>
                </h3>
                <span className="dato-tabular font-mono text-[11px] text-[var(--texto-secundario)]">
                  {grupo.eventos.length} {grupo.eventos.length === 1 ? 'evento' : 'eventos'}
                </span>
              </div>

              <RejillaEscalonada
                pasoMs={35}
                maximoMs={245}
                moduloIndice={10}
                inmediata
                className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
              >
                {grupo.eventos.map((ev) => {
                  const fechaPico = new Date(ev.instantePicoIsoUtc);
                  const esEclipseEnSimulador = eclipseSimuladoActivo?.id === ev.id;

                  return (
                    <article
                      key={ev.id}
                      className={`superficie-editorial tarjeta-interactiva-escritorio p-3.5 flex flex-col justify-between gap-3 ${
                        esEclipseEnSimulador ? 'border-[var(--borde-activo)]' : ''
                      }`}
                    >
                      <div className="space-y-2">
                        {/* Metadatos superiores: categoría, fecha civil y visibilidad */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${obtenerClaseCategoriaChip(
                              tema,
                              ev.categoria
                            )}`}
                          >
                            <IconoCategoriaEfemeride categoria={ev.categoria} />
                            <span>{ETIQUETA_CATEGORIA_CORTA[ev.categoria]}</span>
                          </span>

                          <span
                            className={`px-2 py-0.5 rounded-full border text-[11px] font-medium ${obtenerClaseInsigniaVisibilidad(
                              tema,
                              ev.visibilidadLocal
                            )}`}
                          >
                            {obtenerEtiquetaVisibilidad(ev.visibilidadLocal)}
                          </span>
                        </div>

                        {/* Título, fecha/hora local IANA y métrica principal */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="font-display text-sm font-semibold text-[var(--texto-principal)]">
                              {ev.titulo}
                            </h4>
                            <p className="text-xs text-[var(--texto-secundario)] mt-0.5">
                              {ev.subtitulo}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)]">
                              {formatearFechaCortaIana(fechaPico, zonaHorariaActiva)}
                            </p>
                            <p className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)]">
                              {ev.horarioLocalTexto}
                            </p>
                          </div>
                        </div>

                        {/* Métrica tabular + resumen de visibilidad local */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                          <span className="dato-tabular font-mono font-semibold px-2 py-0.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/65 text-[var(--texto-principal)]">
                            {ev.metricaResumen}
                          </span>
                          <span className="text-[var(--texto-secundario)]">
                            {ev.resumenVisibilidad}
                          </span>
                        </div>
                      </div>

                      {/* Botonera táctil (min-h-11 = 44 px) */}
                      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--borde-separador)]">
                        {ev.eclipse && (
                          <button
                            type="button"
                            onClick={() => abrirSimuladorParaEclipse(ev)}
                            aria-pressed={esEclipseEnSimulador}
                            className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                              tema
                            )}`}
                          >
                            <Eclipse className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {esEclipseEnSimulador ? 'Simulando' : 'Simular eclipse'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => manejarViajarABoveda(fechaPico, ev.astroIdBoveda)}
                          className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                            tema
                          )}`}
                        >
                          <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ver en Bóveda</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => manejarExportarEventoIndividualIcs(ev)}
                          aria-label={`Exportar ${ev.titulo} en formato .ics`}
                          className={`foco-editorial inline-flex items-center gap-1.5 min-h-11 px-2.5 rounded-xl border text-xs font-mono cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                            tema
                          )}`}
                        >
                          <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>.ics</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </RejillaEscalonada>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent as EventoTecladoReact } from 'react';
import {
  Camera,
  Clock,
  Compass,
  Crosshair,
  Globe,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Route,
  Ruler,
  Satellite,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { calcularResumenBadgeCapasDock } from '../../hooks/boveda/useOverlaysBoveda';
import type {
  AccionesDockBovedaProps,
  ConfiguracionGuiasCelestesBoveda,
  DensidadBoveda,
  EstadoCapasActivasDock,
  ModoReticulaVisualBoveda,
  ResumenBadgeCapasDock,
  TemaVisual,
} from '../../types/astronomy';
import { MODO_RETICULA_VISUAL_INICIAL } from '../../utils/astronomia/guiasCelestesBoveda';
import { DENSIDAD_BOVEDA_POR_DEFECTO } from '../../utils/astronomia/lodBoveda';
import { calcularIndicePestanaDestino } from '../../utils/navegacion';

export type { EstadoCapasActivasDock, ResumenBadgeCapasDock };

export interface DockBovedaMinimalistaProps extends AccionesDockBovedaProps {
  tema: TemaVisual;
  /** Cierre explícito de la hoja (si no se aporta, reutiliza onAlternarPanelCapas) */
  onCerrarPanelCapas?: () => void;
  /** Toggles opcionales de capas celestes dentro de la hoja */
  mostrarConstelaciones?: boolean;
  onToggleConstelaciones?: (activa: boolean) => void;
  mostrarEstrellas?: boolean;
  onToggleEstrellas?: (activa: boolean) => void;
  mostrarMessier?: boolean;
  onToggleMessier?: (activa: boolean) => void;
  /** Nivel de densidad progresiva (LOD) de la bóveda celeste */
  densidadBoveda?: DensidadBoveda;
  onCambiarDensidadBoveda?: (densidad: DensidadBoveda) => void;
  /** Guías celestes opcionales de planetario (meridiano, ecuador, eclíptica) */
  guiasCelestes?: ConfiguracionGuiasCelestesBoveda;
  onAlternarGuiaCeleste?: (guia: keyof ConfiguracionGuiasCelestesBoveda) => void;
  /** Retícula óptica visual opcional (Telrad y/o ocular del maletín) */
  modoReticulaVisual?: ModoReticulaVisualBoveda;
  onCambiarModoReticulaVisual?: (modo: ModoReticulaVisualBoveda) => void;
  ocularMaletinDisponible?: boolean;
  etiquetaOcularMaletin?: string | null;
  onConfigurarMaletin?: () => void;
  /** Metadatos y acciones secundarias opcionales para la hoja */
  totalPasosSatelites?: number;
  tourDeshabilitado?: boolean;
  onCentrarVista?: () => void;
  onAbrirBrujula?: () => void;
  /** Estado opcional de la retícula de encuadre astrofotográfico proyectada sobre la bóveda */
  encuadreActivo?: boolean;
  encuadreVisibleEnCielo?: boolean;
  etiquetaEncuadre?: string;
  onDesactivarEncuadre?: () => void;
  /** Posición de despliegue de la hoja respecto al dock */
  posicionHoja?: 'arriba' | 'abajo';
  /** Clases adicionales para el contenedor raíz del dock */
  className?: string;
}

/** Opciones ordenadas del selector de densidad progresiva (LOD) de la bóveda. */
const OPCIONES_DENSIDAD_BOVEDA: ReadonlyArray<{
  readonly valor: DensidadBoveda;
  readonly etiqueta: string;
  readonly descripcion: string;
}> = [
  {
    valor: 'limpia',
    etiqueta: 'Limpia',
    descripcion: 'Planetario despejado con guías mínimas',
  },
  {
    valor: 'estandar',
    etiqueta: 'Estándar',
    descripcion: 'Equilibrio entre constelaciones, etiquetas y cielo profundo',
  },
  {
    valor: 'completa',
    etiqueta: 'Completa',
    descripcion: 'Máximo detalle técnico, rejillas y etiquetas',
  },
];

const OPCIONES_GUIAS_CELESTES: ReadonlyArray<{
  readonly clave: keyof ConfiguracionGuiasCelestesBoveda;
  readonly etiqueta: string;
  readonly ariaLabel: string;
  readonly ocuparFilaCompleta?: boolean;
}> = [
  {
    clave: 'mostrarMeridianoLocal',
    etiqueta: 'Meridiano local',
    ariaLabel: 'Alternar guía del meridiano local',
  },
  {
    clave: 'mostrarEcuadorCeleste',
    etiqueta: 'Ecuador celeste',
    ariaLabel: 'Alternar guía del ecuador celeste',
  },
  {
    clave: 'mostrarEcliptica',
    etiqueta: 'Eclíptica',
    ariaLabel: 'Alternar guía de la eclíptica',
    ocuparFilaCompleta: true,
  },
];

const OPCIONES_RETICULA_VISUAL: ReadonlyArray<{
  readonly valor: ModoReticulaVisualBoveda;
  readonly etiqueta: string;
  readonly descripcion: string;
  readonly requiereOcular: boolean;
}> = [
  {
    valor: 'ninguna',
    etiqueta: 'Ninguna',
    descripcion: 'Cielo despejado sin retículas visuales',
    requiereOcular: false,
  },
  {
    valor: 'telrad',
    etiqueta: 'Telrad',
    descripcion: 'Anillos concéntricos de 0,5° · 2° · 4° a escala real',
    requiereOcular: false,
  },
  {
    valor: 'ocular_maletin',
    etiqueta: 'Ocular maletín',
    descripcion: 'Campo real circular del ocular activo en tu maletín',
    requiereOcular: true,
  },
  {
    valor: 'ambas',
    etiqueta: 'Ambas',
    descripcion: 'Buscador Telrad y campo real del ocular combinados',
    requiereOcular: true,
  },
];

/** Micro-etiquetas de descubrimiento de una línea para la hoja de capas y herramientas. */
const MICRO_ETIQUETAS_DOCK = {
  proyeccion: 'Proyección cenital o perspectiva del horizonte',
  tour: 'Ruta guiada de constelaciones visibles hoy',
  satelites: 'Pasos visibles de la EEI y objetos brillantes',
  timeLapse: 'Simula el avance del cielo por hora',
  reglaAngular: 'Mide la separación angular entre dos astros o puntos',
} as const;

/** Foco visible unificado por tokens (`--anillo-foco` / `--anillo-foco-halo`), rojo legible en Filtro Rojo. */
const CLASE_FOCO_DOCK = 'foco-editorial';
const CLASE_FOCO_CHECKBOX_DOCK = 'foco-editorial-contenedor';

function obtenerClaseBotonDock(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    if (activo) {
      return `border-[#ef4444] bg-[#450a0a] text-[#ef4444] shadow-[0_0_12px_-4px_rgb(239_68_68/0.6)] ${CLASE_FOCO_DOCK}`;
    }
    return `border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a] hover:border-[#dc2626] ${CLASE_FOCO_DOCK}`;
  }
  if (activo) {
    if (tema === 'claro') {
      return `border-sky-700 bg-sky-700 text-white shadow-sm ${CLASE_FOCO_DOCK}`;
    }
    return `border-sky-400/75 bg-sky-500/20 text-sky-100 shadow-[0_0_14px_-4px_rgb(56_189_248/0.65)] ${CLASE_FOCO_DOCK}`;
  }
  if (tema === 'claro') {
    return `border-slate-300/90 bg-white/85 text-slate-900 hover:bg-sky-50 hover:border-sky-400/70 ${CLASE_FOCO_DOCK}`;
  }
  return `border-slate-700/80 bg-slate-900/70 text-slate-100 hover:bg-slate-800/85 hover:border-sky-400/45 ${CLASE_FOCO_DOCK}`;
}

function obtenerClaseContenedorHoja(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'dock-boveda-flotante bg-[#000000] border-[#991b1b] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'dock-boveda-flotante text-slate-900';
  }
  return 'dock-boveda-flotante text-slate-100';
}

function obtenerClaseSegmentoGrupo(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000] border-[#991b1b]';
  }
  return 'bg-[var(--superficie-secundaria)] borde-editorial';
}

function obtenerClaseSeparadorSeccion(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-t border-[#450a0a] pt-3';
  }
  return 'border-t borde-separador-editorial pt-3';
}

function obtenerClaseInsignia(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-700/30 bg-sky-50 text-sky-900';
  }
  return 'border-sky-400/35 bg-sky-500/15 text-sky-200';
}

function obtenerClaseBadgeCapas(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white shadow-xs';
  }
  return 'border-sky-400/80 bg-sky-950 text-sky-200 shadow-[0_0_10px_-2px_rgb(56_189_248/0.6)]';
}

function obtenerClaseCheckboxCapa(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'accent-[#dc2626]';
  }
  return 'accent-[var(--acento-principal)]';
}

function obtenerClaseAvisoMaletinVacio(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-slate-300/90 bg-slate-50/95 text-slate-800';
  }
  return 'border-slate-700/80 bg-slate-900/75 text-slate-200';
}

function resolverModoReticulaEfectivoDock(
  modo: ModoReticulaVisualBoveda,
  ocularDisponible: boolean
): ModoReticulaVisualBoveda {
  if (ocularDisponible) return modo;
  if (modo === 'ambas') return 'telrad';
  if (modo === 'ocular_maletin') return 'ninguna';
  return modo;
}

/**
 * Dock flotante minimalista con exactamente 3 controles principales
 * (`Expandir`, `Apuntar AR` y `Capas / Herramientas`) y hoja desplegable translúcida
 * para agrupar proyección 2D/3D, tour nocturno, satélites, Time-Lapse y capas celestes.
 */
export function DockBovedaMinimalista({
  bovedaExpandida,
  onAlternarExpansion,
  modoARActivo,
  onAlternarModoAR,
  panelCapasAbierto,
  onAlternarPanelCapas,
  onCerrarPanelCapas,
  modoProyeccion,
  onCambiarModoProyeccion,
  tourActivo,
  onAlternarTour,
  satelitesVisibles,
  onAlternarSatelites,
  mostrarTimeLapse,
  onAlternarTimeLapse,
  reglaAngularActiva = false,
  onAlternarReglaAngular,
  tema,
  mostrarConstelaciones,
  onToggleConstelaciones,
  mostrarEstrellas,
  onToggleEstrellas,
  mostrarMessier,
  onToggleMessier,
  densidadBoveda = DENSIDAD_BOVEDA_POR_DEFECTO,
  onCambiarDensidadBoveda,
  guiasCelestes,
  onAlternarGuiaCeleste,
  modoReticulaVisual = MODO_RETICULA_VISUAL_INICIAL,
  onCambiarModoReticulaVisual,
  ocularMaletinDisponible = false,
  etiquetaOcularMaletin = null,
  onConfigurarMaletin,
  totalPasosSatelites = 0,
  tourDeshabilitado = false,
  onCentrarVista,
  onAbrirBrujula,
  encuadreActivo = false,
  encuadreVisibleEnCielo = true,
  etiquetaEncuadre,
  onDesactivarEncuadre,
  posicionHoja = 'arriba',
  className = '',
}: Readonly<DockBovedaMinimalistaProps>) {
  const idHojaCapas = useId();
  const idTituloHoja = useId();
  const idMicroProyeccion = useId();
  const idMicroTour = useId();
  const idMicroSatelites = useId();
  const idMicroTimeLapse = useId();
  const idMicroReglaAngular = useId();
  const idDescDensidad = useId();
  const idDescReticula = useId();
  const refsRadiosDensidad = useRef<Array<HTMLButtonElement | null>>([]);
  const refsRadiosReticula = useRef<Array<HTMLButtonElement | null>>([]);
  const raizDockRef = useRef<HTMLDivElement | null>(null);
  const claseSeparadorSeccion = obtenerClaseSeparadorSeccion(tema);
  const modoReticulaEfectivo = resolverModoReticulaEfectivoDock(
    modoReticulaVisual,
    ocularMaletinDisponible
  );

  const manejarTecladoDensidad = (
    evento: EventoTecladoReact<HTMLButtonElement>,
    indiceActual: number
  ) => {
    if (!onCambiarDensidadBoveda) return;
    const indiceDestino = calcularIndicePestanaDestino(
      evento.key,
      indiceActual,
      OPCIONES_DENSIDAD_BOVEDA.length
    );
    if (indiceDestino === null) return;
    evento.preventDefault();
    const opcionDestino = OPCIONES_DENSIDAD_BOVEDA[indiceDestino];
    if (!opcionDestino) return;
    onCambiarDensidadBoveda(opcionDestino.valor);
    refsRadiosDensidad.current[indiceDestino]?.focus();
  };

  const manejarTecladoReticula = (
    evento: EventoTecladoReact<HTMLButtonElement>,
    valorActual: ModoReticulaVisualBoveda
  ) => {
    if (!onCambiarModoReticulaVisual) return;
    const indicesHabilitados = OPCIONES_RETICULA_VISUAL.map((opcion, idx) => ({
      opcion,
      idx,
    })).filter(({ opcion }) => !opcion.requiereOcular || ocularMaletinDisponible);
    if (indicesHabilitados.length === 0) return;

    const posicionActual = Math.max(
      0,
      indicesHabilitados.findIndex(({ opcion }) => opcion.valor === valorActual)
    );
    const posicionDestino = calcularIndicePestanaDestino(
      evento.key,
      posicionActual,
      indicesHabilitados.length
    );
    if (posicionDestino === null) return;
    evento.preventDefault();
    const destino = indicesHabilitados[posicionDestino];
    if (!destino) return;
    onCambiarModoReticulaVisual(destino.opcion.valor);
    refsRadiosReticula.current[destino.idx]?.focus();
  };

  useEffect(() => {
    if (!panelCapasAbierto) return;

    const manejarEscape = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      if (
        typeof document !== 'undefined' &&
        document.querySelector('[data-modal-superior="true"]')
      ) {
        return;
      }
      evento.preventDefault();
      evento.stopPropagation();
      if (onCerrarPanelCapas) {
        onCerrarPanelCapas();
      } else {
        onAlternarPanelCapas();
      }
    };

    window.addEventListener('keydown', manejarEscape);
    return () => {
      window.removeEventListener('keydown', manejarEscape);
    };
  }, [panelCapasAbierto, onCerrarPanelCapas, onAlternarPanelCapas]);

  // Acota la altura de la hoja al espacio libre dentro del contenedor recortado más cercano
  // (`overflow` distinto de `visible`), para que ningún botón quede fuera de la vista.
  useLayoutEffect(() => {
    const raiz = raizDockRef.current;
    if (!raiz || !panelCapasAbierto) return;

    const buscarAncestroRecortado = (): HTMLElement | null => {
      let ancestro = raiz.parentElement;
      while (ancestro) {
        const estilo = window.getComputedStyle(ancestro);
        if (estilo.overflowX !== 'visible' || estilo.overflowY !== 'visible') {
          return ancestro;
        }
        ancestro = ancestro.parentElement;
      }
      return null;
    };

    let observador: ResizeObserver | null = null;
    let ancestroObservado: HTMLElement | null = null;

    const recalcular = () => {
      const ancestro = buscarAncestroRecortado();
      if (!ancestro) {
        raiz.style.removeProperty('--alto-max-hoja');
        raiz.style.removeProperty('--ancho-max-hoja');
        return;
      }
      if (observador && ancestroObservado !== ancestro) {
        if (ancestroObservado) observador.unobserve(ancestroObservado);
        observador.observe(ancestro);
        ancestroObservado = ancestro;
      }
      const rectRaiz = raiz.getBoundingClientRect();
      const rectAncestro = ancestro.getBoundingClientRect();
      const MARGEN_HOJA_PX = 16;
      const MARGEN_ANCHO_HOJA_PX = 8;
      const disponible =
        posicionHoja === 'abajo'
          ? rectAncestro.bottom - rectRaiz.bottom - MARGEN_HOJA_PX
          : rectRaiz.top - rectAncestro.top - MARGEN_HOJA_PX;
      const anchoDisponible = Math.max(240, Math.floor(rectAncestro.width - MARGEN_ANCHO_HOJA_PX));
      raiz.style.setProperty('--alto-max-hoja', `${Math.max(160, Math.floor(disponible))}px`);
      raiz.style.setProperty('--ancho-max-hoja', `${anchoDisponible}px`);
    };

    if (typeof ResizeObserver !== 'undefined') {
      observador = new ResizeObserver(recalcular);
      observador.observe(raiz);
    }

    recalcular();
    window.addEventListener('resize', recalcular);
    const viewportVisual = window.visualViewport;
    viewportVisual?.addEventListener('resize', recalcular);
    return () => {
      window.removeEventListener('resize', recalcular);
      viewportVisual?.removeEventListener('resize', recalcular);
      observador?.disconnect();
      raiz.style.removeProperty('--alto-max-hoja');
      raiz.style.removeProperty('--ancho-max-hoja');
    };
  }, [panelCapasAbierto, posicionHoja]);

  const tieneTogglesCapas =
    typeof mostrarConstelaciones === 'boolean' &&
    typeof onToggleConstelaciones === 'function' &&
    typeof mostrarEstrellas === 'boolean' &&
    typeof onToggleEstrellas === 'function' &&
    typeof mostrarMessier === 'boolean' &&
    typeof onToggleMessier === 'function';

  const cerrarHoja = () => {
    if (onCerrarPanelCapas) {
      onCerrarPanelCapas();
    } else if (panelCapasAbierto) {
      onAlternarPanelCapas();
    }
  };

  const clasePosicionHoja =
    posicionHoja === 'abajo' ? 'top-full mt-2' : 'bottom-full mb-2';

  const resumenCapasActivas = calcularResumenBadgeCapasDock({
    tourActivo,
    satelitesActivos: satelitesVisibles,
    timeLapseActivo: mostrarTimeLapse,
    reglaAngularActiva,
    encuadreAstrofotoActivo: encuadreActivo,
    guiasCelestes,
    modoReticulaVisual: modoReticulaEfectivo,
  });
  const mostrarBadgeCapas = resumenCapasActivas.totalActivas > 0 && !panelCapasAbierto;

  return (
    <div
      ref={raizDockRef}
      data-dock-boveda="minimalista"
      data-tema-dock={tema}
      className={`relative inline-flex flex-col items-center max-w-full select-none ${className}`.trim()}
    >
      {/* Hoja desplegable translúcida de capas y herramientas */}
      {panelCapasAbierto && (
        <div
          id={idHojaCapas}
          role="dialog"
          aria-modal="false"
          aria-labelledby={idTituloHoja}
          data-hoja-capas="abierta"
          className={`modal-desplazable-movil absolute left-1/2 -translate-x-1/2 ${clasePosicionHoja} z-30 w-[min(22rem,var(--ancho-max-hoja,100vw),calc(100vw-1.5rem-env(safe-area-inset-left)-env(safe-area-inset-right)))] max-h-[min(var(--alto-max-hoja,100dvh),calc(100dvh-7.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)),calc(var(--alto-viewport-visible,100dvh)-7.5rem))] overflow-x-hidden overflow-y-auto overscroll-contain p-3.5 rounded-2xl text-xs space-y-3 pointer-events-auto motion-reduce:transition-none ${obtenerClaseContenedorHoja(
            tema
          )}`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <h3
                id={idTituloHoja}
                className="font-display font-bold text-xs sm:text-sm tracking-tight truncate"
              >
                Capas y herramientas
              </h3>
            </div>
            <button
              type="button"
              onClick={cerrarHoja}
              aria-label="Cerrar hoja de capas y herramientas"
              className={`min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                tema,
                false
              )}`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Proyección 2D / 3D */}
          <div className="space-y-1.5">
            <div className="min-w-0">
              <span className="etiqueta-telemetria block text-[10px] opacity-80">
                Proyección celeste
              </span>
              <span
                id={idMicroProyeccion}
                data-micro-etiqueta="proyeccion"
                className="micro-etiqueta-editorial"
                title={MICRO_ETIQUETAS_DOCK.proyeccion}
              >
                {MICRO_ETIQUETAS_DOCK.proyeccion}
              </span>
            </div>
            <div
              role="group"
              aria-label="Selector de proyección 2D o 3D"
              aria-describedby={idMicroProyeccion}
              className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${obtenerClaseSegmentoGrupo(
                tema
              )}`}
            >
              <button
                type="button"
                aria-pressed={modoProyeccion === '2d'}
                aria-label="Proyección 2D Planisferio"
                aria-describedby={idMicroProyeccion}
                onClick={() => onCambiarModoProyeccion('2d')}
                className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                  tema,
                  modoProyeccion === '2d'
                )}`}
              >
                <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">2D Planisferio</span>
              </button>
              <button
                type="button"
                aria-pressed={modoProyeccion === '3d'}
                aria-label="Proyección 3D Bóveda"
                aria-describedby={idMicroProyeccion}
                onClick={() => onCambiarModoProyeccion('3d')}
                className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                  tema,
                  modoProyeccion === '3d'
                )}`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">3D Bóveda</span>
              </button>
            </div>
          </div>

          {/* Nivel de detalle / densidad progresiva (LOD) */}
          {onCambiarDensidadBoveda && (
            <div className={`space-y-1.5 ${claseSeparadorSeccion}`}>
              <div className="min-w-0">
                <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] opacity-80">
                  <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Densidad del cielo</span>
                </span>
                <span
                  id={idDescDensidad}
                  data-descripcion-densidad={densidadBoveda}
                  className="micro-etiqueta-editorial"
                >
                  {OPCIONES_DENSIDAD_BOVEDA.find((o) => o.valor === densidadBoveda)?.descripcion ??
                    OPCIONES_DENSIDAD_BOVEDA[0].descripcion}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Densidad de detalle de la bóveda"
                aria-describedby={idDescDensidad}
                className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${obtenerClaseSegmentoGrupo(
                  tema
                )}`}
              >
                {OPCIONES_DENSIDAD_BOVEDA.map((opcion, indice) => {
                  const seleccionado = densidadBoveda === opcion.valor;
                  return (
                    <button
                      key={opcion.valor}
                      ref={(el) => {
                        refsRadiosDensidad.current[indice] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={seleccionado}
                      aria-label={`Densidad ${opcion.etiqueta}: ${opcion.descripcion}`}
                      tabIndex={seleccionado ? 0 : -1}
                      onClick={() => onCambiarDensidadBoveda(opcion.valor)}
                      onKeyDown={(e) => manejarTecladoDensidad(e, indice)}
                      className={`min-h-11 min-w-0 inline-flex items-center justify-center px-2 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                        tema,
                        seleccionado
                      )}`}
                    >
                      <span className="truncate">{opcion.etiqueta}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Herramientas nocturnas: Tour, Satélites, Time-Lapse */}
          <div className={`space-y-1.5 ${claseSeparadorSeccion}`}>
            <span className="etiqueta-telemetria block text-[10px] opacity-80">
              Herramientas de cielo
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                aria-pressed={tourActivo}
                disabled={tourDeshabilitado}
                onClick={onAlternarTour}
                aria-label={
                  tourActivo
                    ? 'Salir del tour nocturno de constelaciones'
                    : 'Activar tour nocturno de constelaciones'
                }
                aria-describedby={idMicroTour}
                className={`min-h-11 min-w-11 inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border font-medium text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                  tema,
                  tourActivo
                )}`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Route className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="flex flex-col min-w-0">
                    <span className="truncate">Tour nocturno</span>
                    <span
                      id={idMicroTour}
                      data-micro-etiqueta="tour"
                      className="micro-etiqueta-editorial"
                    >
                      {MICRO_ETIQUETAS_DOCK.tour}
                    </span>
                  </span>
                </span>
                <span className="font-mono text-[10px] opacity-85 shrink-0 whitespace-nowrap">
                  {tourActivo ? 'Activo' : 'Inactivo'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={satelitesVisibles}
                onClick={onAlternarSatelites}
                aria-label="Alternar pasos visibles de satélites y EEI"
                aria-describedby={idMicroSatelites}
                className={`min-h-11 min-w-11 inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border font-medium text-left cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                  tema,
                  satelitesVisibles
                )}`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Satellite className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="flex flex-col min-w-0">
                    <span className="truncate">Satélites / EEI</span>
                    <span
                      id={idMicroSatelites}
                      data-micro-etiqueta="satelites"
                      className="micro-etiqueta-editorial"
                    >
                      {MICRO_ETIQUETAS_DOCK.satelites}
                    </span>
                  </span>
                </span>
                {totalPasosSatelites > 0 && (
                  <span
                    className={`dato-tabular shrink-0 px-1.5 py-0.25 rounded-md border font-mono text-[10px] font-bold ${obtenerClaseInsignia(
                      tema
                    )}`}
                  >
                    {totalPasosSatelites}
                  </span>
                )}
              </button>

              <button
                type="button"
                aria-pressed={mostrarTimeLapse}
                onClick={onAlternarTimeLapse}
                aria-label={
                  mostrarTimeLapse
                    ? 'Pausar simulación Time-Lapse'
                    : 'Activar simulación Time-Lapse'
                }
                aria-describedby={idMicroTimeLapse}
                className={`min-h-11 min-w-11 inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border font-medium text-left cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                  tema,
                  mostrarTimeLapse
                )}`}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  {mostrarTimeLapse ? (
                    <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="flex flex-col min-w-0">
                    <span className="truncate">Time-Lapse</span>
                    <span
                      id={idMicroTimeLapse}
                      data-micro-etiqueta="time-lapse"
                      className="micro-etiqueta-editorial"
                    >
                      {MICRO_ETIQUETAS_DOCK.timeLapse}
                    </span>
                  </span>
                </span>
                <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
              </button>

              {onAlternarReglaAngular && (
                <button
                  type="button"
                  aria-pressed={reglaAngularActiva}
                  onClick={onAlternarReglaAngular}
                  aria-label={
                    reglaAngularActiva
                      ? 'Desactivar regla de medición angular'
                      : 'Activar regla de medición angular'
                  }
                  aria-describedby={idMicroReglaAngular}
                  className={`min-h-11 min-w-11 inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border font-medium text-left cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                    tema,
                    reglaAngularActiva
                  )}`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Ruler className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="flex flex-col min-w-0">
                      <span className="truncate">Regla angular</span>
                      <span
                        id={idMicroReglaAngular}
                        data-micro-etiqueta="regla-angular"
                        className="micro-etiqueta-editorial"
                      >
                        {MICRO_ETIQUETAS_DOCK.reglaAngular}
                      </span>
                    </span>
                  </span>
                  <span className="font-mono text-[10px] opacity-85 shrink-0 whitespace-nowrap">
                    {reglaAngularActiva ? 'Activa' : 'Inactiva'}
                  </span>
                </button>
              )}

              {onCentrarVista && (
                <button
                  type="button"
                  onClick={onCentrarVista}
                  aria-label="Restablecer orientación y centrado de la bóveda"
                  className={`min-h-11 min-w-11 inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                    tema,
                    false
                  )}`}
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">Centrar cielo</span>
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Toggles opcionales de capas celestes */}
          {tieneTogglesCapas && (
            <div className={`space-y-1.5 ${claseSeparadorSeccion}`}>
              <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] opacity-80">
                <Layers className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Capas visibles</span>
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <label
                  className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                    tema,
                    mostrarConstelaciones
                  )} ${CLASE_FOCO_CHECKBOX_DOCK}`}
                >
                  <input
                    type="checkbox"
                    className={`shrink-0 ${obtenerClaseCheckboxCapa(tema)}`}
                    checked={mostrarConstelaciones}
                    onChange={(e) => onToggleConstelaciones(e.target.checked)}
                  />
                  <span className="truncate">Constel.</span>
                </label>
                <label
                  className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                    tema,
                    mostrarEstrellas
                  )} ${CLASE_FOCO_CHECKBOX_DOCK}`}
                >
                  <input
                    type="checkbox"
                    className={`shrink-0 ${obtenerClaseCheckboxCapa(tema)}`}
                    checked={mostrarEstrellas}
                    onChange={(e) => onToggleEstrellas(e.target.checked)}
                  />
                  <span className="truncate">Estrellas</span>
                </label>
                <label
                  className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                    tema,
                    mostrarMessier
                  )} ${CLASE_FOCO_CHECKBOX_DOCK}`}
                >
                  <input
                    type="checkbox"
                    className={`shrink-0 ${obtenerClaseCheckboxCapa(tema)}`}
                    checked={mostrarMessier}
                    onChange={(e) => onToggleMessier(e.target.checked)}
                  />
                  <span className="truncate">Messier</span>
                </label>
              </div>
            </div>
          )}

          {/* Guías celestes de planetario: Meridiano local, Ecuador celeste y Eclíptica */}
          {guiasCelestes && onAlternarGuiaCeleste && (
            <div
              data-seccion-guias-celestes="true"
              className={`space-y-1.5 ${claseSeparadorSeccion}`}
            >
              <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] opacity-80">
                <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Guías celestes</span>
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {OPCIONES_GUIAS_CELESTES.map((guia) => {
                  const activa = guiasCelestes[guia.clave];
                  return (
                    <button
                      key={guia.clave}
                      type="button"
                      aria-pressed={activa}
                      aria-label={guia.ariaLabel}
                      onClick={() => onAlternarGuiaCeleste(guia.clave)}
                      className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
                        guia.ocuparFilaCompleta ? 'col-span-2' : ''
                      } ${obtenerClaseBotonDock(tema, activa)}`}
                    >
                      <span className="truncate">{guia.etiqueta}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Retícula óptica visual: Ninguna / Telrad / Ocular maletín / Ambas */}
          {onCambiarModoReticulaVisual && (
            <div
              data-seccion-reticula-visual="true"
              className={`space-y-1.5 ${claseSeparadorSeccion}`}
            >
              <div className="min-w-0">
                <span className="etiqueta-telemetria inline-flex items-center gap-1 text-[10px] opacity-80">
                  <Crosshair className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Retícula visual</span>
                </span>
                <span
                  id={idDescReticula}
                  data-descripcion-reticula={modoReticulaEfectivo}
                  className="micro-etiqueta-editorial dato-tabular"
                >
                  {ocularMaletinDisponible &&
                  etiquetaOcularMaletin &&
                  (modoReticulaEfectivo === 'ocular_maletin' ||
                    modoReticulaEfectivo === 'ambas')
                    ? etiquetaOcularMaletin
                    : (OPCIONES_RETICULA_VISUAL.find((o) => o.valor === modoReticulaEfectivo)
                        ?.descripcion ?? OPCIONES_RETICULA_VISUAL[0].descripcion)}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="Retícula visual óptica"
                aria-describedby={idDescReticula}
                className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${obtenerClaseSegmentoGrupo(
                  tema
                )}`}
              >
                {OPCIONES_RETICULA_VISUAL.map((opcion, indice) => {
                  const deshabilitada = opcion.requiereOcular && !ocularMaletinDisponible;
                  const seleccionado = !deshabilitada && modoReticulaEfectivo === opcion.valor;
                  return (
                    <button
                      key={opcion.valor}
                      ref={(el) => {
                        refsRadiosReticula.current[indice] = el;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={seleccionado}
                      aria-disabled={deshabilitada}
                      disabled={deshabilitada}
                      aria-label={`Retícula ${opcion.etiqueta}: ${opcion.descripcion}`}
                      tabIndex={seleccionado ? 0 : -1}
                      onClick={() => {
                        if (!deshabilitada) {
                          onCambiarModoReticulaVisual(opcion.valor);
                        }
                      }}
                      onKeyDown={(e) => manejarTecladoReticula(e, modoReticulaEfectivo)}
                      className={`min-h-11 min-w-0 inline-flex items-center justify-center px-2 py-1.5 rounded-lg border font-medium whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                        tema,
                        seleccionado
                      )}`}
                    >
                      <span className="truncate">{opcion.etiqueta}</span>
                    </button>
                  );
                })}
              </div>

              {!ocularMaletinDisponible && (
                <div
                  role="status"
                  data-aviso-maletin-vacio="true"
                  className={`p-2.5 rounded-xl border space-y-2 ${obtenerClaseAvisoMaletinVacio(
                    tema
                  )}`}
                >
                  <p className="text-[11px] leading-snug">
                    Sin telescopio y ocular activos en tu maletín para proyectar el campo del ocular.
                  </p>
                  {onConfigurarMaletin && (
                    <button
                      type="button"
                      onClick={() => {
                        cerrarHoja();
                        onConfigurarMaletin();
                      }}
                      aria-label="Configurar maletín óptico en Herramientas"
                      className={`w-full min-h-11 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                        tema,
                        false
                      )}`}
                    >
                      <span>Configurar maletín</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {onAbrirBrujula && (
            <button
              type="button"
              onClick={() => {
                cerrarHoja();
                onAbrirBrujula();
              }}
              aria-label="Abrir brújula 3D de apuntado"
              className={`w-full min-h-11 min-w-11 inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
                tema,
                false
              )}`}
            >
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Abrir Brújula 3D</span>
            </button>
          )}
        </div>
      )}

      {/* Cápsula flotante minimalista con los 3 controles principales y toggle de retícula cuando está activa */}
      <div
        role="toolbar"
        aria-label="Controles principales de la bóveda celeste"
        className={`dock-boveda-flotante pointer-events-auto inline-flex flex-wrap justify-center items-center gap-1.5 p-1.5 rounded-2xl text-xs max-w-[calc(100vw-1rem-env(safe-area-inset-left)-env(safe-area-inset-right))] ${
          tema === 'rojo' ? 'bg-[#000000] border-[#991b1b] text-[#ef4444]' : ''
        }`}
      >
        {encuadreActivo && onDesactivarEncuadre && (
          <button
            type="button"
            onClick={onDesactivarEncuadre}
            aria-pressed={true}
            aria-label={
              encuadreVisibleEnCielo
                ? `Desactivar retícula de encuadre ${etiquetaEncuadre ?? ''}`.trim()
                : `Desactivar retícula de encuadre (objetivo bajo el horizonte)`
            }
            className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
              tema,
              true
            )}`}
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-36 sm:max-w-44">
              {encuadreVisibleEnCielo
                ? `Retícula${etiquetaEncuadre ? ` · ${etiquetaEncuadre}` : ''}`
                : 'Retícula · Bajo horiz.'}
            </span>
            <X className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onAlternarExpansion}
          aria-pressed={bovedaExpandida}
          aria-label={
            bovedaExpandida
              ? 'Contraer vista inmersiva'
              : 'Expandir vista inmersiva'
          }
          className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
            tema,
            bovedaExpandida
          )}`}
        >
          {bovedaExpandida ? (
            <Minimize2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{bovedaExpandida ? 'Contraer' : 'Expandir'}</span>
        </button>

        <button
          type="button"
          onClick={onAlternarModoAR}
          aria-pressed={modoARActivo}
          aria-label={
            modoARActivo
              ? 'Salir de Apuntar al cielo con sensores'
              : 'Apuntar al cielo con sensores de orientación'
          }
          className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
            tema,
            modoARActivo
          )}`}
        >
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{modoARActivo ? 'Salir AR' : 'Apuntar AR'}</span>
        </button>

        <button
          type="button"
          onClick={onAlternarPanelCapas}
          aria-expanded={panelCapasAbierto}
          aria-controls={idHojaCapas}
          aria-label={resumenCapasActivas.ariaLabelBotonCapas}
          className={`relative min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonDock(
            tema,
            panelCapasAbierto
          )}`}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Capas</span>
          {mostrarBadgeCapas && (
            <span
              aria-hidden="true"
              data-badge-capas-activas={resumenCapasActivas.totalActivas}
              className={`dato-tabular pointer-events-none absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full border font-mono text-[10px] font-bold leading-none inline-flex items-center justify-center ${obtenerClaseBadgeCapas(
                tema
              )}`}
            >
              {resumenCapasActivas.totalActivas}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}

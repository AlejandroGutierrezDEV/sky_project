import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as EventoTecladoReact,
} from 'react';
import {
  BookOpen,
  Compass,
  CornerDownLeft,
  Orbit,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import {
  GLOSARIO_ASTRONOMICO,
  obtenerTerminoGlosario,
} from '../../data/glosarioAstronomico';
import {
  buscarObjetosNgcIc,
  obtenerObjetoNgcIcPorId,
} from '../../data/ngcIcCurado';
import {
  PRIORIDAD_ATRAS_MODAL_SUPERIOR,
  useBotonAtrasAndroid,
} from '../../hooks/useBotonAtrasAndroid';
import { useBuscadorAstros } from '../../hooks/useBuscadorAstros';
import type {
  CategoriaComandoPaleta,
  ComandoPaleta,
  SeccionActiva,
  SubpanelExplorar,
  SubpanelHerramientas,
  TemaVisual,
} from '../../types/astronomy';
import {
  MAX_COMANDOS_ASTROS,
  calcularIndiceActivoPaleta,
  construirComandosBasePaleta,
  filtrarYAgruparComandosPaleta,
} from '../../utils/paletaComandos';

export type MotivoCierrePaleta = 'escape' | 'ctrl_k' | 'backdrop' | 'ejecucion';

export interface RestauracionFocoPaleta {
  readonly origenPrevio: HTMLElement | null;
  readonly motivoCierre: MotivoCierrePaleta;
}

export interface PaletaComandosModalProps {
  abierta: boolean;
  onCerrar: (motivo?: MotivoCierrePaleta) => void;
  elementoRetornoFoco?: HTMLElement | null;
  restaurarFocoInternamente?: boolean;
  onEjecutarComando?: (comando: ComandoPaleta) => void;
}

const ORDEN_CICLO_TEMA_PALETA: readonly TemaVisual[] = ['oscuro', 'rojo', 'claro'];
const TECLAS_BLOQUEADAS_PROPAGACION: ReadonlySet<string> = new Set([
  '1',
  '2',
  '3',
  '4',
  '+',
  '-',
  '0',
]);

const COMANDOS_BASE_SSOT = construirComandosBasePaleta();

function obtenerSiguienteTemaPaleta(temaActual: TemaVisual): TemaVisual {
  const indice = ORDEN_CICLO_TEMA_PALETA.indexOf(temaActual);
  return ORDEN_CICLO_TEMA_PALETA[(indice + 1) % ORDEN_CICLO_TEMA_PALETA.length];
}

function IconoCategoriaPaleta({
  categoria,
  activa,
  tema,
}: Readonly<{
  categoria: CategoriaComandoPaleta;
  activa: boolean;
  tema: TemaVisual;
}>) {
  const claseColor =
    tema === 'rojo'
      ? activa
        ? 'text-[#ef4444]'
        : 'text-[#dc2626]'
      : activa
        ? 'text-[var(--acento-texto)]'
        : 'text-[var(--texto-secundario)]';
  const clase = `w-4 h-4 shrink-0 ${claseColor}`;

  switch (categoria) {
    case 'vista':
      return <Compass className={clase} aria-hidden="true" />;
    case 'accion':
      return <Zap className={clase} aria-hidden="true" />;
    case 'astro':
      return <Sparkles className={clase} aria-hidden="true" />;
    case 'glosario':
      return <BookOpen className={clase} aria-hidden="true" />;
  }
}

/**
 * Paleta global de comandos y búsqueda rápida (`Ctrl+K` / `Cmd+K`).
 * 100 % offline, desacoplada del reloj por segundo del *Time-Lapse*,
 * con soporte completo de teclado, lector de pantalla, Android Atrás y los 3 temas.
 */
export function PaletaComandosModal({
  abierta,
  onCerrar,
  elementoRetornoFoco = null,
  restaurarFocoInternamente = true,
  onEjecutarComando,
}: Readonly<PaletaComandosModalProps>) {
  const {
    tema,
    cambiarTema,
    setSeccionActiva,
    setSubpanelExplorar,
    setSubpanelHerramientas,
    irACieloConAstro,
    irASesionGuiada,
    abrirBrujula,
    abrirPlanificador,
    abrirHojaCampo,
    abrirCuaderno,
    abrirContadorMeteoros,
    fechaMediodiaCivil,
    coordenadasEstables,
  } = useObservatorio();

  const idTitulo = useId();
  const idLista = useId();
  const prefijoOpcion = useId();

  const [consulta, setConsulta] = useState('');
  const [indiceActivo, setIndiceActivo] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const refsOpciones = useRef<Array<HTMLButtonElement | null>>([]);
  const elementoPrevioRef = useRef<HTMLElement | null>(null);

  const consultaRecortada = consulta.trim();

  // Reutiliza el buscador SSOT aislado del Time-Lapse (anclado a fechaMediodiaCivil IANA)
  const { resultados: resultadosAstros } = useBuscadorAstros(consultaRecortada, {
    fecha: fechaMediodiaCivil,
    ubicacion: coordenadasEstables,
    limite: MAX_COMANDOS_ASTROS,
  });

  const resultadosNgcIc = useMemo(
    () =>
      consultaRecortada.length > 0
        ? buscarObjetosNgcIc(consultaRecortada).slice(0, MAX_COMANDOS_ASTROS)
        : [],
    [consultaRecortada]
  );

  const resultado = useMemo(
    () =>
      filtrarYAgruparComandosPaleta(
        consulta,
        COMANDOS_BASE_SSOT,
        resultadosAstros,
        GLOSARIO_ASTRONOMICO,
        resultadosNgcIc
      ),
    [consulta, resultadosAstros, resultadosNgcIc]
  );

  const indiceActivoEfectivo =
    resultado.total > 0 ? Math.min(Math.max(indiceActivo, 0), resultado.total - 1) : -1;

  const comandoActivo =
    indiceActivoEfectivo >= 0 ? resultado.listaPlana[indiceActivoEfectivo] ?? null : null;

  const terminoGlosarioActivo = useMemo(() => {
    if (!comandoActivo || comandoActivo.destinoTipo !== 'glosario') return null;
    return obtenerTerminoGlosario(comandoActivo.destinoId) ?? null;
  }, [comandoActivo]);

  const restaurarFocoPrevio = useCallback((motivoCierre: MotivoCierrePaleta) => {
    if (!restaurarFocoInternamente || motivoCierre === 'ejecucion') return;
    const destino = elementoPrevioRef.current;
    if (destino && destino.isConnected && destino !== document.body) {
      destino.focus();
    }
  }, [restaurarFocoInternamente]);

  const cerrarConMotivo = useCallback(
    (motivoCierre: MotivoCierrePaleta) => {
      onCerrar(motivoCierre);
      restaurarFocoPrevio(motivoCierre);
    },
    [onCerrar, restaurarFocoPrevio]
  );

  // Captura el foco previo y lleva el foco al campo de búsqueda al abrirse
  useEffect(() => {
    if (!abierta) return;
    if (elementoRetornoFoco && elementoRetornoFoco.isConnected) {
      elementoPrevioRef.current = elementoRetornoFoco;
    } else if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== inputRef.current
    ) {
      elementoPrevioRef.current = document.activeElement;
    }
    inputRef.current?.focus();
  }, [abierta, elementoRetornoFoco]);

  // Registro en el gestor único del botón físico Atrás (prioridad modal superior = 100)
  useBotonAtrasAndroid({
    capaActiva: abierta ? 'modal_paleta' : null,
    prioridad: PRIORIDAD_ATRAS_MODAL_SUPERIOR,
    cerrarCapaSuperior: () => {
      if (!abierta) return false;
      cerrarConMotivo('escape');
      return true;
    },
  });

  // Garantiza cierre con Escape incluso si el foco sale temporalmente del diálogo
  useEffect(() => {
    if (!abierta) return;
    const manejarEscapeGlobal = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        evento.stopPropagation();
        cerrarConMotivo('escape');
      }
    };
    document.addEventListener('keydown', manejarEscapeGlobal);
    return () => document.removeEventListener('keydown', manejarEscapeGlobal);
  }, [abierta, cerrarConMotivo]);

  const desplazarOpcionVisible = useCallback((indice: number) => {
    const boton = refsOpciones.current[indice];
    if (boton && typeof boton.scrollIntoView === 'function') {
      boton.scrollIntoView({ block: 'nearest' });
    }
  }, []);

  const ejecutarComando = useCallback(
    (comando: ComandoPaleta) => {
      onEjecutarComando?.(comando);

      switch (comando.destinoTipo) {
        case 'seccion':
          setSeccionActiva(comando.destinoId as SeccionActiva);
          break;
        case 'subpanel_explorar':
          setSubpanelExplorar(comando.destinoId as SubpanelExplorar);
          setSeccionActiva('explorar');
          break;
        case 'subpanel_herramientas':
          if (comando.destinoId === 'sesion_guiada') {
            irASesionGuiada();
          } else {
            setSubpanelHerramientas(comando.destinoId as SubpanelHerramientas);
            setSeccionActiva('herramientas');
          }
          break;
        case 'modal':
          if (comando.destinoId === 'brujula') {
            abrirBrujula();
          } else if (comando.destinoId === 'planificador') {
            abrirPlanificador();
          } else if (comando.destinoId === 'cuaderno') {
            abrirCuaderno();
          } else if (comando.destinoId === 'hoja_campo') {
            setSeccionActiva('explorar');
            abrirHojaCampo();
          } else if (comando.destinoId === 'meteoros') {
            abrirContadorMeteoros();
          }
          break;
        case 'filtro_rojo':
          cambiarTema(tema === 'rojo' ? 'oscuro' : 'rojo');
          break;
        case 'tema_ciclo':
          cambiarTema(obtenerSiguienteTemaPaleta(tema));
          break;
        case 'astro':
          if (comando.destinoId.startsWith('ngc_ic:')) {
            const objetoNgc = obtenerObjetoNgcIcPorId(comando.destinoId);
            irACieloConAstro(objetoNgc?.constelacion);
          } else {
            irACieloConAstro(comando.destinoId);
          }
          break;
        case 'glosario':
          setSeccionActiva('guia');
          break;
      }

      cerrarConMotivo('ejecucion');
    },
    [
      onEjecutarComando,
      setSeccionActiva,
      setSubpanelExplorar,
      setSubpanelHerramientas,
      irASesionGuiada,
      abrirBrujula,
      abrirPlanificador,
      abrirCuaderno,
      abrirHojaCampo,
      abrirContadorMeteoros,
      cambiarTema,
      tema,
      irACieloConAstro,
      cerrarConMotivo,
    ]
  );

  const manejarTeclaDialogo = (evento: EventoTecladoReact<HTMLDivElement>) => {
    if (evento.nativeEvent.isComposing) return;

    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      cerrarConMotivo('escape');
      return;
    }

    const siguienteIndice = calcularIndiceActivoPaleta(
      indiceActivoEfectivo,
      resultado.total,
      evento.key
    );
    if (siguienteIndice !== null) {
      evento.preventDefault();
      evento.stopPropagation();
      setIndiceActivo(siguienteIndice);
      desplazarOpcionVisible(siguienteIndice);
      return;
    }

    if (evento.key === 'Enter' && comandoActivo) {
      evento.preventDefault();
      evento.stopPropagation();
      ejecutarComando(comandoActivo);
      return;
    }

    // Evita que atajos de una sola tecla (1-4, +, -, 0) se propaguen a Navbar o SkyMap
    if (
      !evento.ctrlKey &&
      !evento.metaKey &&
      !evento.altKey &&
      TECLAS_BLOQUEADAS_PROPAGACION.has(evento.key)
    ) {
      evento.stopPropagation();
    }
  };

  const limpiarBusqueda = () => {
    setConsulta('');
    setIndiceActivo(0);
    inputRef.current?.focus();
  };

  if (!abierta) return null;

  const opcionActivaId =
    indiceActivoEfectivo >= 0 ? `${prefijoOpcion}-${indiceActivoEfectivo}` : undefined;

  let indiceGlobal = 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={idTitulo}
      data-modal-superior="true"
      data-paleta-comandos="abierta"
      onKeyDown={manejarTeclaDialogo}
      onPointerDown={(evento) => {
        if (evento.target === evento.currentTarget) {
          cerrarConMotivo('backdrop');
        }
      }}
      className={`paleta-comandos-backdrop no-imprimir print:hidden fixed inset-0 z-[65] flex items-start justify-center p-3 sm:p-6 pt-[max(1rem,min(10dvh,5.5rem))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] ${
        tema === 'rojo' ? 'bg-[#000000]/92' : ''
      }`}
    >
      <div
        className={`paleta-comandos-panel modal-desplazable-movil w-full max-w-2xl max-h-[min(80dvh,calc(var(--alto-viewport-visible,100dvh)-2rem))] flex flex-col overflow-hidden rounded-2xl min-w-0 ${
          tema === 'rojo' ? 'bg-[#000000] border-[#991b1b] text-[#ef4444]' : ''
        }`}
      >
        <h2 id={idTitulo} className="sr-only">
          Paleta de comandos y búsqueda rápida
        </h2>

        {/* Barra de búsqueda combobox */}
        <div
          className={`paleta-comandos-cabecera flex items-center gap-2.5 px-3.5 py-2.5 shrink-0 min-w-0 ${
            tema === 'rojo' ? 'border-[#7f1d1d] bg-[#000000]' : ''
          }`}
        >
          <Search
            className={`w-4 h-4 shrink-0 ${
              tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
            }`}
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={resultado.total > 0}
            aria-controls={idLista}
            aria-activedescendant={opcionActivaId}
            aria-label="Buscar vistas, acciones, astros o términos del glosario"
            placeholder="Buscar vistas, acciones, M31, NGC, Júpiter o glosario…"
            value={consulta}
            onChange={(evento) => {
              setConsulta(evento.target.value);
              setIndiceActivo(0);
            }}
            className={`paleta-comandos-input flex-1 min-w-0 min-h-11 bg-transparent text-sm outline-none ${
              tema === 'rojo'
                ? 'text-[#ef4444] placeholder:text-[#991b1b]'
                : 'text-[var(--texto-principal)] placeholder:text-[var(--texto-secundario)]'
            }`}
          />
          {consulta.length > 0 && (
            <button
              type="button"
              onClick={limpiarBusqueda}
              aria-label="Borrar texto de búsqueda"
              className={`min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl shrink-0 cursor-pointer transition-colors motion-reduce:transition-none ${
                tema === 'rojo'
                  ? 'text-[#dc2626] hover:bg-[#450a0a] hover:text-[#ef4444]'
                  : 'text-[var(--texto-secundario)] hover:bg-[var(--acento-suave)] hover:text-[var(--texto-principal)]'
              }`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={() => cerrarConMotivo('escape')}
            aria-label="Cerrar paleta de comandos"
            className={`min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-2.5 rounded-xl border text-xs font-medium shrink-0 cursor-pointer transition-colors motion-reduce:transition-none ${
              tema === 'rojo'
                ? 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]'
                : 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)]'
            }`}
          >
            <kbd className="paleta-comandos-kbd hidden sm:inline-flex font-mono text-[10px]">
              Esc
            </kbd>
            <X className="w-4 h-4 sm:hidden" aria-hidden="true" />
          </button>
        </div>

        {/* Lista de resultados agrupados */}
        <div
          id={idLista}
          role="listbox"
          aria-label="Resultados de la paleta de comandos"
          className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-3"
        >
          {resultado.total === 0 ? (
            <div className="px-4 py-8 text-center flex flex-col items-center gap-3 min-w-0">
              <Orbit
                className={`w-6 h-6 ${
                  tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                }`}
                aria-hidden="true"
              />
              <p
                className={`text-sm font-medium break-words max-w-full ${
                  tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                }`}
              >
                {`Sin resultados para «${consultaRecortada}»`}
              </p>
              <p
                className={`text-xs max-w-md ${
                  tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                }`}
              >
                Prueba con un objeto Messier (M31, M42), un planeta (Saturno), una herramienta o un término del glosario (Bortle, NELM).
              </p>
              <button
                type="button"
                onClick={limpiarBusqueda}
                className={`min-h-11 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${
                  tema === 'rojo'
                    ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] hover:bg-[#7f1d1d]'
                    : 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                }`}
              >
                Limpiar búsqueda
              </button>
            </div>
          ) : (
            resultado.grupos.map((grupo) => (
              <div key={grupo.categoria} className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-2 px-2.5 pt-1">
                  <span
                    className={`etiqueta-telemetria text-[10px] font-semibold ${
                      tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                    }`}
                  >
                    {grupo.etiqueta}
                  </span>
                  <span
                    className={`dato-tabular font-mono text-[10px] ${
                      tema === 'rojo' ? 'text-[#991b1b]' : 'text-[var(--texto-secundario)]'
                    }`}
                  >
                    {grupo.comandos.length}
                  </span>
                </div>

                <div className="space-y-1">
                  {grupo.comandos.map((comando) => {
                    const indiceActual = indiceGlobal;
                    indiceGlobal += 1;
                    const esActiva = indiceActual === indiceActivoEfectivo;
                    const idOpcion = `${prefijoOpcion}-${indiceActual}`;

                    return (
                      <button
                        key={comando.id}
                        id={idOpcion}
                        ref={(nodo) => {
                          refsOpciones.current[indiceActual] = nodo;
                        }}
                        type="button"
                        role="option"
                        aria-selected={esActiva}
                        onMouseEnter={() => setIndiceActivo(indiceActual)}
                        onClick={() => ejecutarComando(comando)}
                        className={`paleta-comandos-opcion w-full min-h-11 min-w-0 px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left cursor-pointer transition-colors motion-reduce:transition-none ${
                          esActiva ? 'paleta-comandos-opcion-activa' : ''
                        } ${
                          tema === 'rojo'
                            ? esActiva
                              ? 'bg-[#450a0a] border border-[#ef4444] text-[#ef4444]'
                              : 'bg-[#000000] border border-transparent text-[#ef4444] hover:bg-[#450a0a]/60'
                            : ''
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0 flex-1">
                          <IconoCategoriaPaleta
                            categoria={comando.categoria}
                            activa={esActiva}
                            tema={tema}
                          />
                          <span className="min-w-0 flex-1 flex flex-col">
                            <span className="text-sm font-medium leading-tight truncate">
                              {comando.titulo}
                            </span>
                            <span
                              className={`text-xs leading-snug truncate mt-0.5 ${
                                tema === 'rojo'
                                  ? 'text-[#dc2626]'
                                  : 'text-[var(--texto-secundario)]'
                              }`}
                            >
                              {comando.subtitulo}
                            </span>
                          </span>
                        </span>

                        <span className="flex items-center gap-1.5 shrink-0">
                          {comando.atajo && (
                            <kbd
                              aria-hidden="true"
                              className="paleta-comandos-kbd dato-tabular font-mono text-[10px]"
                            >
                              {comando.atajo}
                            </kbd>
                          )}
                          {esActiva && (
                            <CornerDownLeft
                              className={`w-3.5 h-3.5 shrink-0 ${
                                tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                              }`}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Vista previa contextual cuando el resultado seleccionado es un término del glosario */}
        {terminoGlosarioActivo && (
          <div
            data-glosario-vista-previa="true"
            className={`paleta-comandos-glosario-pie px-4 py-3 shrink-0 space-y-1 min-w-0 ${
              tema === 'rojo' ? 'bg-[#000000] border-t border-[#7f1d1d]' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span
                className={`etiqueta-telemetria text-[10px] font-semibold truncate ${
                  tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                }`}
              >
                Definición rápida · {terminoGlosarioActivo.termino}
              </span>
              <span
                className={`text-[11px] font-mono shrink-0 ${
                  tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                }`}
              >
                Enter · Abrir en Guía
              </span>
            </div>
            <p
              className={`text-xs leading-relaxed break-words ${
                tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
              }`}
            >
              {terminoGlosarioActivo.resumenSimple}
            </p>
          </div>
        )}

        {/* Pie de ayuda de teclado */}
        <div
          className={`paleta-comandos-pie px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0 ${
            tema === 'rojo' ? 'bg-[#000000] border-t border-[#7f1d1d] text-[#dc2626]' : ''
          }`}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="paleta-comandos-kbd font-mono text-[10px]">↑↓</kbd>
              <span>Navegar</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="paleta-comandos-kbd font-mono text-[10px]">Enter</kbd>
              <span>Abrir</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="paleta-comandos-kbd font-mono text-[10px]">Esc</kbd>
              <span>Cerrar</span>
            </span>
          </div>
          <span className="dato-tabular font-mono text-[10px]">
            {resultado.total} {resultado.total === 1 ? 'resultado' : 'resultados'}
          </span>
        </div>
      </div>
    </div>
  );
}

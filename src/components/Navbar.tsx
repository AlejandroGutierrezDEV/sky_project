import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as EventoTecladoReact } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Compass,
  Crosshair,
  Eye,
  Lightbulb,
  MapPin,
  Menu,
  Moon,
  Orbit,
  Sun,
  Telescope,
  Wrench,
  X,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { useViewportMovil } from '../hooks/useViewportMovil';
import type { SeccionActiva, TemaVisual } from '../types/astronomy';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';
import {
  CONFIGURACION_NAVEGACION,
  ID_PANEL_SECCION,
  PREFIJO_ID_PESTANA,
  calcularIndicePestanaDestino,
  resolverAtajoSeccion,
} from '../utils/navegacion';

interface NavbarProps {
  panelUbicacionAbierto: boolean;
  onAlternarUbicacion: () => void;
  sesionMeteorosActiva: boolean;
  totalMeteorosSesion: number;
}

type VarianteListaPestanas = 'escritorio' | 'movil';

const ICONOS_SECCION: Readonly<Record<SeccionActiva, LucideIcon>> = {
  cielo: Telescope,
  explorar: Orbit,
  herramientas: Wrench,
  guia: BookOpen,
};

const OPCIONES_TEMA: readonly {
  tema: TemaVisual;
  etiqueta: string;
  etiquetaCorta: string;
  Icono: LucideIcon;
  descripcion: string;
}[] = [
  {
    tema: 'oscuro',
    etiqueta: 'Oscuro',
    etiquetaCorta: 'Oscuro',
    Icono: Moon,
    descripcion: 'tema oscuro',
  },
  {
    tema: 'claro',
    etiqueta: 'Claro',
    etiquetaCorta: 'Claro',
    Icono: Sun,
    descripcion: 'tema claro',
  },
  {
    tema: 'rojo',
    etiqueta: 'Filtro Rojo',
    etiquetaCorta: 'Rojo',
    Icono: Eye,
    descripcion: 'filtro rojo de visión nocturna',
  },
];

/** Orden seguro sin deslumbramiento: desde Oscuro pasa primero a Filtro Rojo antes que a Claro. */
const ORDEN_CICLO_TEMA: readonly TemaVisual[] = ['oscuro', 'rojo', 'claro'];

function obtenerSiguienteTema(temaActual: TemaVisual): TemaVisual {
  const indice = ORDEN_CICLO_TEMA.indexOf(temaActual);
  return ORDEN_CICLO_TEMA[(indice + 1) % ORDEN_CICLO_TEMA.length];
}

/** Clases compartidas de botón de utilidad HUD (acabado definido en `.boton-hud` de `src/index.css`, solo tokens del tema). */
const CLASE_BOTON_UTILIDAD =
  'boton-hud inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none disabled:opacity-50';

const CLASE_SEGMENTO_ACTIVO = 'segmento-hud-activo';

const CLASE_SEGMENTO_INACTIVO =
  'segmento-hud-inactivo text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]';

function Insignia({ valor }: { valor: number }) {
  return (
    <span
      aria-hidden="true"
      className="dato-tabular inline-flex items-center justify-center min-w-4 h-4 px-1 rounded text-[10px] font-semibold leading-none bg-[var(--acento-suave)] text-[var(--acento-texto)]"
    >
      {valor > 99 ? '99+' : valor}
    </span>
  );
}

export function Navbar({
  panelUbicacionAbierto,
  onAlternarUbicacion,
  sesionMeteorosActiva,
  totalMeteorosSesion,
}: NavbarProps) {
  const {
    tema,
    cambiarTema,
    seccionActiva,
    setSeccionActiva,
    hayModalAbierto,
    abrirBrujula,
    ubicacion,
    bortleActual,
    totalObjetivosSesion,
    detectarGPS,
    cargandoGPS,
    pantallaActiva,
    pantallaActivaSoportada,
    alternarPantallaActiva,
  } = useObservatorio();

  const [menuAbierto, setMenuAbierto] = useState(false);
  const { tecladoVirtualAbierto } = useViewportMovil();
  const idMenu = useId();
  const contenedorTabsEscritorioRef = useRef<HTMLDivElement | null>(null);
  const refsPestanas = useRef<Record<VarianteListaPestanas, (HTMLButtonElement | null)[]>>({
    escritorio: [],
    movil: [],
  });
  const [pildoraEscritorio, setPildoraEscritorio] = useState<{
    x: number;
    ancho: number;
    visible: boolean;
  }>({ x: 0, ancho: 0, visible: false });

  const medirPildoraEscritorio = useCallback(() => {
    const contenedor = contenedorTabsEscritorioRef.current;
    const indiceActivo = CONFIGURACION_NAVEGACION.findIndex((item) => item.id === seccionActiva);
    const botonActivo = indiceActivo >= 0 ? refsPestanas.current.escritorio[indiceActivo] : null;
    if (!contenedor || !botonActivo) {
      setPildoraEscritorio((previo) =>
        previo.visible ? { x: 0, ancho: 0, visible: false } : previo
      );
      return;
    }
    const rectContenedor = contenedor.getBoundingClientRect();
    const rectBoton = botonActivo.getBoundingClientRect();
    if (rectBoton.width <= 0) {
      setPildoraEscritorio((previo) =>
        previo.visible ? { x: 0, ancho: 0, visible: false } : previo
      );
      return;
    }
    const x = rectBoton.left - rectContenedor.left;
    const ancho = rectBoton.width;
    setPildoraEscritorio((previo) => {
      if (
        previo.visible &&
        Math.abs(previo.x - x) < 0.5 &&
        Math.abs(previo.ancho - ancho) < 0.5
      ) {
        return previo;
      }
      return { x, ancho, visible: true };
    });
  }, [seccionActiva]);

  useLayoutEffect(() => {
    medirPildoraEscritorio();
  }, [medirPildoraEscritorio, totalObjetivosSesion, sesionMeteorosActiva, totalMeteorosSesion]);

  useEffect(() => {
    const contenedor = contenedorTabsEscritorioRef.current;
    if (!contenedor) return undefined;
    if (typeof ResizeObserver !== 'undefined') {
      const observador = new ResizeObserver(() => {
        medirPildoraEscritorio();
      });
      observador.observe(contenedor);
      refsPestanas.current.escritorio.forEach((boton) => {
        if (boton) observador.observe(boton);
      });
      return () => observador.disconnect();
    }
    window.addEventListener('resize', medirPildoraEscritorio);
    return () => window.removeEventListener('resize', medirPildoraEscritorio);
  }, [medirPildoraEscritorio]);

  // Cierra el menú móvil con Escape
  useEffect(() => {
    if (!menuAbierto) return;
    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') setMenuAbierto(false);
    };
    document.addEventListener('keydown', manejarTecla);
    return () => document.removeEventListener('keydown', manejarTecla);
  }, [menuAbierto]);

  // Atajos 1–4 para cambiar de sección (ignorados en campos de texto o con modales abiertos)
  useEffect(() => {
    const manejarAtajo = (evento: globalThis.KeyboardEvent) => {
      if (evento.defaultPrevented || evento.repeat) return;
      const objetivo = evento.target instanceof HTMLElement ? evento.target : null;
      const seccion = resolverAtajoSeccion({
        tecla: evento.key,
        conModificador: evento.ctrlKey || evento.metaKey || evento.altKey,
        etiquetaObjetivo: objetivo ? objetivo.tagName : null,
        objetivoEditable: objetivo ? objetivo.isContentEditable : false,
        hayModalAbierto,
      });
      if (seccion === null) return;
      evento.preventDefault();
      setMenuAbierto(false);
      setSeccionActiva(seccion);
    };
    document.addEventListener('keydown', manejarAtajo);
    return () => document.removeEventListener('keydown', manejarAtajo);
  }, [hayModalAbierto, setSeccionActiva]);

  const irASeccion = (seccion: SeccionActiva) => {
    setMenuAbierto(false);
    if (seccion !== seccionActiva) setSeccionActiva(seccion);
  };

  const manejarClickMarca = () => {
    setMenuAbierto(false);
    if (seccionActiva !== 'cielo') {
      setSeccionActiva('cielo');
      return;
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      const reducido = detectarMovimientoReducido();
      window.scrollTo({ top: 0, behavior: reducido ? 'auto' : 'smooth' });
    }
  };

  const siguienteTema = obtenerSiguienteTema(tema);
  const infoTemaActual =
    OPCIONES_TEMA.find((opcion) => opcion.tema === tema) ?? OPCIONES_TEMA[0];
  const infoTemaSiguiente =
    OPCIONES_TEMA.find((opcion) => opcion.tema === siguienteTema) ?? OPCIONES_TEMA[2];
  const IconoTemaActual = infoTemaActual.Icono;

  const alternarCicloTema = () => {
    cambiarTema(siguienteTema);
  };

  const manejarTeclaPestanas = (
    evento: EventoTecladoReact<HTMLButtonElement>,
    indice: number,
    variante: VarianteListaPestanas
  ) => {
    const destino = calcularIndicePestanaDestino(
      evento.key,
      indice,
      CONFIGURACION_NAVEGACION.length
    );
    if (destino === null) return;
    evento.preventDefault();
    const configuracion = CONFIGURACION_NAVEGACION[destino];
    if (!configuracion) return;
    irASeccion(configuracion.id);
    refsPestanas.current[variante][destino]?.focus();
  };

  const totalInsigniaHerramientas = totalObjetivosSesion;

  const describirPestana = (id: SeccionActiva, etiqueta: string): string => {
    if (id !== 'herramientas') return etiqueta;
    const detalles: string[] = [];
    if (totalObjetivosSesion > 0) detalles.push(`${totalObjetivosSesion} objetivos planificados`);
    if (sesionMeteorosActiva) detalles.push(`${totalMeteorosSesion} meteoros contados`);
    return detalles.length > 0 ? `${etiqueta} (${detalles.join(', ')})` : etiqueta;
  };

  const renderizarPestanas = (variante: VarianteListaPestanas) =>
    CONFIGURACION_NAVEGACION.map(({ id, etiqueta, etiquetaCorta, atajoTeclado }, indice) => {
      const activa = seccionActiva === id;
      const Icono = ICONOS_SECCION[id];
      const esHerramientas = id === 'herramientas';
      const comun = {
        type: 'button' as const,
        role: 'tab',
        'aria-selected': activa,
        'aria-controls': ID_PANEL_SECCION,
        'aria-label': describirPestana(id, etiqueta),
        'aria-keyshortcuts': atajoTeclado,
        tabIndex: activa ? 0 : -1,
        title: `${etiqueta} (tecla ${atajoTeclado})`,
        onClick: () => irASeccion(id),
        onKeyDown: (evento: EventoTecladoReact<HTMLButtonElement>) =>
          manejarTeclaPestanas(evento, indice, variante),
        ref: (nodo: HTMLButtonElement | null) => {
          refsPestanas.current[variante][indice] = nodo;
        },
      };

      if (variante === 'movil') {
        return (
          <button
            key={id}
            {...comun}
            className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[11px] font-medium cursor-pointer transition-colors duration-150 motion-reduce:transition-none ${
              activa
                ? 'bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                : 'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:bg-[var(--superficie-elevada)]'
            }`}
          >
            {activa && (
              <span
                aria-hidden="true"
                className="indicador-hud top-0 left-1/2 -translate-x-1/2 w-10"
              />
            )}
            <span className="relative">
              <Icono className="w-5 h-5" aria-hidden="true" />
              {esHerramientas && (totalInsigniaHerramientas > 0 || sesionMeteorosActiva) && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[var(--acento-principal)] ring-2 ring-[var(--superficie-lienzo)]"
                />
              )}
            </span>
            <span className="max-w-full truncate">{etiquetaCorta}</span>
          </button>
        );
      }

      return (
        <button
          key={id}
          id={`${PREFIJO_ID_PESTANA}${id}`}
          {...comun}
          className={`relative z-10 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 xl:px-3 text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors duration-150 motion-reduce:transition-none ${
            activa
              ? 'text-[var(--texto-principal)] font-semibold'
              : 'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]'
          }`}
        >
          <Icono
            className={`w-3.5 h-3.5 shrink-0 ${activa ? 'text-[var(--acento-texto)]' : ''}`}
            aria-hidden="true"
          />
          <span className="xl:hidden">{etiquetaCorta}</span>
          <span className="hidden xl:inline">{etiqueta}</span>
          {esHerramientas && totalInsigniaHerramientas > 0 && (
            <Insignia valor={totalInsigniaHerramientas} />
          )}
          {esHerramientas && sesionMeteorosActiva && (
            <span
              aria-hidden="true"
              className="dato-tabular inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--acento-texto)]"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--acento-principal)]" />
              {totalMeteorosSesion}
            </span>
          )}
        </button>
      );
    });

  const selectorTemaMovil = (
    <div
      role="group"
      aria-label="Tema visual"
      className="control-segmentado-hud flex w-full items-center gap-0.5 p-0.5 rounded-lg"
    >
      {OPCIONES_TEMA.map(({ tema: opcion, etiqueta, Icono, descripcion }) => {
        const activo = tema === opcion;
        return (
          <button
            key={opcion}
            type="button"
            onClick={() => cambiarTema(opcion)}
            aria-label={`Cambiar a ${descripcion.toLowerCase()}`}
            aria-pressed={activo}
            title={descripcion}
            className={`inline-flex flex-1 min-h-11 min-w-11 px-2 items-center justify-center gap-1.5 rounded-md text-xs font-medium cursor-pointer transition-[color,background-color,box-shadow] duration-150 motion-reduce:transition-none ${
              activo ? CLASE_SEGMENTO_ACTIVO : CLASE_SEGMENTO_INACTIVO
            }`}
          >
            <Icono
              className={`w-3.5 h-3.5 shrink-0 ${activo ? 'text-[var(--acento-texto)]' : ''}`}
              aria-hidden="true"
            />
            <span>{etiqueta}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <nav
        aria-label="Navegación principal"
        className="barra-mando sticky top-0 z-30 pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] border-b border-[var(--borde-sutil)] bg-[var(--superficie-lienzo)]/85 backdrop-blur-2xl text-[var(--texto-principal)] shadow-[0_6px_28px_-14px_var(--brillo-hud)] transition-colors duration-300 motion-reduce:transition-none"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 h-14 flex items-center justify-between gap-2 lg:gap-4">
          {/* Elemento 1: Emblema y marca SkyProject */}
          <div className="flex min-w-0 items-center gap-2 lg:gap-0">
            <button
              type="button"
              onClick={manejarClickMarca}
              className="group flex shrink-0 items-center justify-center sm:justify-start gap-2.5 min-w-11 lg:min-w-0 min-h-11 lg:min-h-8 cursor-pointer rounded-md"
              aria-label={
                seccionActiva === 'cielo'
                  ? 'SkyProject, volver al inicio de Cielo en Vivo'
                  : 'SkyProject, ir a Cielo en Vivo'
              }
            >
              {/* Emblema orbital con núcleo luminoso y pulso de estado en vivo */}
              <span
                className="boton-hud relative grid place-items-center w-8 h-8 shrink-0 rounded-lg border-[var(--borde-activo)] text-[var(--acento-texto)] shadow-[0_0_16px_-5px_var(--brillo-hud)]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none" stroke="currentColor">
                  <circle cx="16" cy="16" r="10.5" strokeWidth="0.9" strokeOpacity="0.28" />
                  <ellipse
                    cx="16"
                    cy="16"
                    rx="12.5"
                    ry="5"
                    strokeWidth="1.6"
                    strokeOpacity="0.72"
                    transform="rotate(-28 16 16)"
                  />
                  <path
                    d="M16 2.5v3.5M16 26v3.5M2.5 16h3.5M26 16h3.5"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeOpacity="0.65"
                  />
                  <circle cx="16" cy="16" r="5" fill="currentColor" fillOpacity="0.22" stroke="none" />
                  <circle cx="16" cy="16" r="2.9" fill="currentColor" stroke="none" />
                  <circle cx="26.8" cy="10.2" r="2" fill="currentColor" stroke="none" />
                </svg>
                <span className="hud-pulso-vivo absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--superficie-lienzo)] bg-[var(--acento-principal)]" />
              </span>
              <span className="hidden sm:inline font-display text-[15px] font-semibold tracking-tight leading-none whitespace-nowrap">
                SkyProject
              </span>
            </button>
          </div>

          {/* Elemento 2: Selector segmentado de las 4 secciones (escritorio) con indicador deslizante */}
          <div
            ref={contenedorTabsEscritorioRef}
            role="tablist"
            aria-label="Secciones de SkyProject"
            className="control-segmentado-hud relative hidden lg:flex items-center gap-0.5 p-0.5 rounded-lg shrink-0"
          >
            <span
              aria-hidden="true"
              data-pildora-navbar="true"
              className="pildora-deslizante !top-0.5 !bottom-0.5 !rounded-md"
              style={{
                transform: `translateX(${pildoraEscritorio.x}px)`,
                width: `${pildoraEscritorio.ancho}px`,
                opacity: pildoraEscritorio.visible ? 1 : 0,
              }}
            />
            {renderizarPestanas('escritorio')}
          </div>

          {/* Elementos 3 y 4: Píldora compacta de estación + utilidades compactas */}
          <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setMenuAbierto(false);
                onAlternarUbicacion();
              }}
              aria-expanded={panelUbicacionAbierto}
              aria-controls="panel-ubicacion"
              aria-label={`Punto de observación: ${ubicacion.nombre}, Bortle ${bortleActual}. Editar ubicación y favoritos`}
              title="Configurar punto de observación, GPS y favoritos"
              className="capsula-telemetria inline-flex min-w-0 max-w-[175px] sm:max-w-[220px] xl:max-w-[250px] items-center gap-1.5 min-h-11 lg:min-h-8 lg:h-8 px-2.5 rounded-full border-[var(--borde-activo)] text-[11px] cursor-pointer motion-reduce:transition-none"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
              <span className="truncate font-medium text-[var(--texto-principal)]">
                {ubicacion.nombre}
              </span>
              <span aria-hidden="true" className="text-[var(--texto-secundario)] shrink-0">
                ·
              </span>
              <span className="shrink-0 whitespace-nowrap font-semibold text-[var(--acento-texto)] dato-tabular">
                Bortle {bortleActual}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMenuAbierto(false);
                abrirBrujula();
              }}
              aria-haspopup="dialog"
              aria-label="Abrir la Brújula Astronómica 3D"
              title="Brújula Astronómica 3D"
              className={`${CLASE_BOTON_UTILIDAD} min-w-11 min-h-11 lg:min-w-8 lg:min-h-8 lg:h-8 lg:px-2 xl:px-2.5 text-[13px] font-medium`}
            >
              <Compass className="w-4 h-4 brujula-icono-animada" aria-hidden="true" />
              <span className="hidden xl:inline">Brújula 3D</span>
            </button>

            <button
              type="button"
              onClick={alternarCicloTema}
              aria-label={`Tema visual: ${infoTemaActual.etiqueta}. Siguiente: ${infoTemaSiguiente.etiqueta} (${infoTemaSiguiente.descripcion})`}
              title={`Tema ${infoTemaActual.etiqueta} · Siguiente: ${infoTemaSiguiente.etiqueta}`}
              className={`${CLASE_BOTON_UTILIDAD} hidden lg:inline-flex min-h-8 h-8 px-2.5 text-[12px] font-medium`}
            >
              <IconoTemaActual
                className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]"
                aria-hidden="true"
              />
              <span>{infoTemaActual.etiquetaCorta}</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuAbierto((previo) => !previo)}
              aria-expanded={menuAbierto}
              aria-controls={idMenu}
              aria-label={menuAbierto ? 'Cerrar menú de ajustes' : 'Abrir menú de ajustes y tema'}
              className={`${CLASE_BOTON_UTILIDAD} lg:hidden min-w-11 min-h-11`}
            >
              {menuAbierto ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Menú desplegable móvil: tema, GPS y pantalla activa */}
        <div
          id={idMenu}
          hidden={!menuAbierto}
          className="lg:hidden border-t border-[var(--borde-sutil)] bg-[var(--superficie-panel)]"
        >
          <div className="max-w-7xl mx-auto px-4 py-4 space-y-4">
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--texto-secundario)]">
                Tema visual
              </p>
              {selectorTemaMovil}
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => detectarGPS()}
                disabled={cargandoGPS}
                aria-label={cargandoGPS ? 'Obteniendo ubicación GPS' : 'Usar ubicación GPS actual'}
                className={`${CLASE_BOTON_UTILIDAD} w-full justify-start min-h-11 px-3 text-sm`}
              >
                <Crosshair
                  className={`w-4 h-4 shrink-0 text-[var(--acento-texto)] ${
                    cargandoGPS ? 'motion-safe:animate-spin' : ''
                  }`}
                  aria-hidden="true"
                />
                <span>{cargandoGPS ? 'Obteniendo GPS…' : 'Usar mi ubicación GPS'}</span>
              </button>
              {pantallaActivaSoportada && (
                <button
                  type="button"
                  onClick={() => {
                    void alternarPantallaActiva();
                  }}
                  aria-pressed={pantallaActiva}
                  className={`${CLASE_BOTON_UTILIDAD} w-full justify-between min-h-11 px-3 text-sm`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Lightbulb className="w-4 h-4 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                    <span>Mantener pantalla activa</span>
                  </span>
                  <span className="text-xs text-[var(--texto-secundario)]">
                    {pantallaActiva ? 'Activa' : 'Inactiva'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Barra de navegación inferior fija (móvil y tableta); se repliega con teclado virtual abierto */}
      <nav
        aria-label="Secciones"
        aria-hidden={tecladoVirtualAbierto || undefined}
        data-teclado-virtual={tecladoVirtualAbierto ? 'abierto' : 'cerrado'}
        className={`barra-movil-hud no-imprimir ${
          tecladoVirtualAbierto ? 'hidden' : 'lg:hidden'
        } fixed left-[max(0.5rem,env(safe-area-inset-left))] right-[max(0.5rem,env(safe-area-inset-right))] bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 max-w-xl mx-auto rounded-2xl select-none`}
      >
        <div role="tablist" aria-label="Secciones de SkyProject" className="grid grid-cols-4 gap-1 p-1">
          {renderizarPestanas('movil')}
        </div>
      </nav>
    </>
  );
}

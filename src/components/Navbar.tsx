import { useEffect, useId, useRef, useState } from 'react';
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
import type { SeccionActiva, TemaVisual } from '../types/astronomy';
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
  Icono: LucideIcon;
  descripcion: string;
}[] = [
  { tema: 'oscuro', etiqueta: 'Oscuro', Icono: Moon, descripcion: 'Tema oscuro' },
  { tema: 'claro', etiqueta: 'Claro', Icono: Sun, descripcion: 'Tema claro' },
  {
    tema: 'rojo',
    etiqueta: 'Filtro Rojo',
    Icono: Eye,
    descripcion: 'Filtro rojo de visión nocturna',
  },
];

/** Clases compartidas de botón de utilidad con borde fino (sin colores fijos: usan tokens del tema). */
const CLASE_BOTON_UTILIDAD =
  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-panel)] text-[var(--texto-principal)] hover:border-[var(--borde-activo)] hover:bg-[var(--superficie-elevada)] cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-50';

const CLASE_SEGMENTO_ACTIVO =
  'bg-[var(--superficie-elevada)] text-[var(--texto-principal)] shadow-[inset_0_0_0_1px_var(--borde-activo)]';

const CLASE_SEGMENTO_INACTIVO =
  'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:bg-[var(--superficie-elevada)]';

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
  const idMenu = useId();
  const refsPestanas = useRef<Record<VarianteListaPestanas, (HTMLButtonElement | null)[]>>({
    escritorio: [],
    movil: [],
  });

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
            className={`relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
              activa
                ? 'text-[var(--acento-texto)]'
                : 'text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]'
            }`}
          >
            {activa && (
              <span
                aria-hidden="true"
                className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-[var(--acento-principal)]"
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
          className={`relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 xl:px-3 text-[13px] font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${
            activa ? CLASE_SEGMENTO_ACTIVO : CLASE_SEGMENTO_INACTIVO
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

  const selectorTema = (amplio: boolean) => (
    <div
      role="group"
      aria-label="Tema visual"
      className={`flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)] ${
        amplio ? 'w-full' : ''
      }`}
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
            className={`inline-flex items-center justify-center gap-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${
              amplio ? 'flex-1 min-h-11 px-2' : 'w-11 h-11 lg:w-7 lg:h-7'
            } ${activo ? CLASE_SEGMENTO_ACTIVO : CLASE_SEGMENTO_INACTIVO}`}
          >
            <Icono
              className={`w-3.5 h-3.5 shrink-0 ${activo ? 'text-[var(--acento-texto)]' : ''}`}
              aria-hidden="true"
            />
            {amplio && <span>{etiqueta}</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <>
      <nav
        aria-label="Navegación principal"
        className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-[var(--borde-sutil)] bg-[var(--superficie-lienzo)]/85 backdrop-blur-xl text-[var(--texto-principal)] transition-colors duration-300 motion-reduce:transition-none"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-6 h-14 flex items-center gap-2 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-4">
          {/* Bloque izquierdo: marca + ubicación */}
          <div className="flex min-w-0 flex-1 items-center gap-2 lg:gap-3">
            <button
              type="button"
              onClick={() => irASeccion('cielo')}
              className="flex shrink-0 items-center gap-2 min-h-11 lg:min-h-8 cursor-pointer rounded-md"
              aria-label="SkyProject, ir a Cielo en Vivo"
            >
              <span
                className="grid place-items-center w-7 h-7 rounded-md border border-[var(--borde-sutil)] bg-[var(--superficie-panel)] text-[var(--acento-texto)]"
                aria-hidden="true"
              >
                <svg viewBox="0 0 32 32" className="w-4.5 h-4.5" fill="none" stroke="currentColor">
                  <circle cx="16" cy="16" r="11" strokeWidth="2" strokeOpacity="0.55" />
                  <path d="M16 3v5M16 24v5M3 16h5M24 16h5" strokeWidth="2" strokeLinecap="round" />
                  <circle cx="16" cy="16" r="3" fill="currentColor" stroke="none" />
                </svg>
              </span>
              <span className="hidden sm:inline font-display text-[15px] font-semibold tracking-tight">
                SkyProject
              </span>
            </button>

            <span aria-hidden="true" className="hidden sm:block h-4 w-px bg-[var(--borde-sutil)]" />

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
              className={`inline-flex min-w-0 max-w-[200px] items-center gap-1.5 min-h-11 lg:min-h-8 lg:h-8 px-2.5 rounded-full border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${
                panelUbicacionAbierto
                  ? 'border-[var(--borde-activo)] bg-[var(--superficie-elevada)]'
                  : 'border-[var(--borde-sutil)] bg-[var(--superficie-panel)] hover:border-[var(--borde-activo)]'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
              <span className="truncate text-[var(--texto-principal)]">{ubicacion.nombre}</span>
              <span className="shrink-0 text-[var(--texto-secundario)] dato-tabular">
                · Bortle {bortleActual}
              </span>
            </button>
          </div>

          {/* Bloque central: control segmentado (escritorio) */}
          <div
            role="tablist"
            aria-label="Secciones de SkyProject"
            className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--borde-sutil)] bg-[var(--superficie-panel)]"
          >
            {renderizarPestanas('escritorio')}
          </div>

          {/* Bloque derecho: utilidades globales */}
          <div className="flex shrink-0 items-center justify-end gap-1.5">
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

            <div className="hidden lg:block">{selectorTema(false)}</div>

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
              {selectorTema(true)}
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

      {/* Barra de navegación inferior fija (móvil y tableta) */}
      <nav
        aria-label="Secciones"
        className="no-imprimir lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-[var(--borde-sutil)] bg-[var(--superficie-lienzo)]/95 backdrop-blur-xl pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <div role="tablist" aria-label="Secciones de SkyProject" className="grid grid-cols-4 max-w-xl mx-auto">
          {renderizarPestanas('movil')}
        </div>
      </nav>
    </>
  );
}

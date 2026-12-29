import { lazy, Suspense, useId, useMemo, useState } from 'react';
import {
  BookText,
  CalendarRange,
  Camera,
  ClipboardList,
  Compass,
  Download,
  Lightbulb,
  MoonStar,
  Sparkles,
  Telescope,
  type LucideIcon,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import type { SubpanelHerramientas } from '../../types/astronomy';
import { exportarCopiaSeguridadJson } from '../../utils/backupObservatorio';
import { obtenerConfiguracionSeccion } from '../../utils/navegacion';
import { CargadorDiferido } from '../ui/CargadorDiferido';
import { RejillaEscalonada } from '../ui/RejillaEscalonada';
import { SelectorSubpanel, type OpcionSubpanel } from './SelectorSubpanel';

const ContadorMeteorosModal = lazy(() =>
  import('../ContadorMeteorosModal').then((modulo) => ({
    default: modulo.ContadorMeteorosModal,
  }))
);
const CuadernoObservacionModal = lazy(() =>
  import('../CuadernoObservacionModal').then((modulo) => ({
    default: modulo.CuadernoObservacionModal,
  }))
);
const SesionGuiadaPanel = lazy(() =>
  import('../SesionGuiadaPanel').then((modulo) => ({ default: modulo.SesionGuiadaPanel }))
);
const SimuladorTelescopio = lazy(() =>
  import('../SimuladorTelescopio').then((modulo) => ({ default: modulo.SimuladorTelescopio }))
);
const EstudioAstrofotografia = lazy(() =>
  import('../EstudioAstrofotografia').then((modulo) => ({
    default: modulo.EstudioAstrofotografia,
  }))
);
const EfemeridesAnualesPanel = lazy(() =>
  import('../EfemeridesAnualesPanel').then((modulo) => ({
    default: modulo.EfemeridesAnualesPanel,
  }))
);

export interface SeccionHerramientasProps {
  totalRegistrosCuaderno: number;
  sesionMeteorosActiva: boolean;
  totalMeteorosSesion: number;
}

interface TarjetaAccesoHerramienta {
  id: string;
  titulo: string;
  descripcion: string;
  Icono: LucideIcon;
  activa: boolean;
  estadoEtiqueta: string;
  onAccion: () => void;
}

/**
 * Sección Herramientas de Equipo y Campo (`seccionActiva === 'herramientas'`):
 * Navegación rápida mediante subpaneles integrados y tarjetas de campo entre el
 * Simulador de Telescopio y Oculares, el Planificador Nocturno, el Cuaderno de Campo,
 * el Contador de Meteoros en Vivo y la Copia de Seguridad (.json), con accesos
 * directos a Brújula 3D y Pantalla Activa.
 */
export function SeccionHerramientas({
  totalRegistrosCuaderno,
  sesionMeteorosActiva,
  totalMeteorosSesion,
}: Readonly<SeccionHerramientasProps>) {
  const {
    ubicacion,
    claveDiaCivil,
    subpanelHerramientas,
    setSubpanelHerramientas,
    abrirBrujula,
    abrirPlanificador,
    planificadorAbierto,
    totalObjetivosSesion,
    pantallaActiva,
    pantallaActivaSoportada,
    alternarPantallaActiva,
  } = useObservatorio();

  const idPanelHerramienta = useId();
  const [avisoBackup, setAvisoBackup] = useState<string | null>(null);

  const manejarExportarBackup = () => {
    try {
      exportarCopiaSeguridadJson(claveDiaCivil, ubicacion.timezone);
      setAvisoBackup('Copia de seguridad (.json) descargada correctamente.');
    } catch {
      setAvisoBackup('No se pudo exportar la copia de seguridad en este dispositivo.');
    }
  };

  const opcionesSubpanel = useMemo<readonly OpcionSubpanel<SubpanelHerramientas>[]>(
    () => [
      { id: 'sesion_guiada', etiqueta: 'Sesión guiada', Icono: MoonStar },
      { id: 'telescopio', etiqueta: 'Telescopio', Icono: Telescope },
      { id: 'astrofoto', etiqueta: 'Astrofoto', Icono: Camera },
      { id: 'efemerides', etiqueta: 'Efemérides', Icono: CalendarRange },
      {
        id: 'meteoros',
        etiqueta: 'Meteoros',
        Icono: Sparkles,
        insignia: sesionMeteorosActiva ? totalMeteorosSesion : null,
      },
      {
        id: 'cuaderno',
        etiqueta: 'Cuaderno',
        Icono: BookText,
        insignia: totalRegistrosCuaderno > 0 ? totalRegistrosCuaderno : null,
      },
    ],
    [sesionMeteorosActiva, totalMeteorosSesion, totalRegistrosCuaderno]
  );

  const tarjetasHerramientas: readonly TarjetaAccesoHerramienta[] = [
    {
      id: 'sesion_guiada',
      titulo: 'Sesión Nocturna Guiada',
      descripcion: 'Ruta paso a paso en 4 fases adaptada a tu cielo',
      Icono: MoonStar,
      activa: subpanelHerramientas === 'sesion_guiada',
      estadoEtiqueta: subpanelHerramientas === 'sesion_guiada' ? 'Abierto' : 'Iniciar',
      onAccion: () => setSubpanelHerramientas('sesion_guiada'),
    },
    {
      id: 'telescopio',
      titulo: 'Simulador de Telescopio',
      descripcion: 'Campo visual real, oculares y ~119 objetivos',
      Icono: Telescope,
      activa: subpanelHerramientas === 'telescopio',
      estadoEtiqueta: subpanelHerramientas === 'telescopio' ? 'Abierto' : 'Abrir',
      onAccion: () => setSubpanelHerramientas('telescopio'),
    },
    {
      id: 'astrofoto',
      titulo: 'Estudio de Astrofotografía',
      descripcion: 'NPF, mosaicos, integración y encuadre en Bóveda',
      Icono: Camera,
      activa: subpanelHerramientas === 'astrofoto',
      estadoEtiqueta: subpanelHerramientas === 'astrofoto' ? 'Abierto' : 'Abrir',
      onAccion: () => setSubpanelHerramientas('astrofoto'),
    },
    {
      id: 'efemerides',
      titulo: 'Efemérides y Eclipses',
      descripcion: 'Calendario 12 meses, simulador y exportación .ics',
      Icono: CalendarRange,
      activa: subpanelHerramientas === 'efemerides',
      estadoEtiqueta: subpanelHerramientas === 'efemerides' ? 'Abierto' : 'Abrir',
      onAccion: () => setSubpanelHerramientas('efemerides'),
    },
    {
      id: 'planificador',
      titulo: 'Planificador Nocturno',
      descripcion: 'Objetivos ordenados por culminación meridiana',
      Icono: ClipboardList,
      activa: planificadorAbierto,
      estadoEtiqueta:
        totalObjetivosSesion > 0 ? `${totalObjetivosSesion} en lista` : 'Abrir',
      onAccion: abrirPlanificador,
    },
    {
      id: 'cuaderno',
      titulo: 'Cuaderno de Campo',
      descripcion: 'Bitácora offline, seeing y progreso Messier',
      Icono: BookText,
      activa: subpanelHerramientas === 'cuaderno',
      estadoEtiqueta:
        subpanelHerramientas === 'cuaderno'
          ? 'Abierto'
          : totalRegistrosCuaderno > 0
            ? `${totalRegistrosCuaderno} notas`
            : 'Abrir',
      onAccion: () => setSubpanelHerramientas('cuaderno'),
    },
    {
      id: 'meteoros',
      titulo: 'Contador de Meteoros',
      descripcion: 'Conteo táctil y adaptación ocular de 20 min',
      Icono: Sparkles,
      activa: subpanelHerramientas === 'meteoros',
      estadoEtiqueta: sesionMeteorosActiva
        ? `En vivo · ${totalMeteorosSesion}`
        : subpanelHerramientas === 'meteoros'
          ? 'Abierto'
          : 'Abrir',
      onAccion: () => setSubpanelHerramientas('meteoros'),
    },
    {
      id: 'backup',
      titulo: 'Copia de Seguridad',
      descripcion: 'Respaldo local (.json) de favoritos y cuaderno',
      Icono: Download,
      activa: false,
      estadoEtiqueta: 'Exportar .json',
      onAccion: manejarExportarBackup,
    },
  ];

  const infoSeccion = obtenerConfiguracionSeccion('herramientas');

  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <header className="cabecera-seccion-limpia shrink-0">
        <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--texto-principal)]">
          {infoSeccion.etiqueta}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--texto-secundario)]">
          {infoSeccion.descripcionCorta}
        </p>
      </header>

      {/* Cabecera fija con selector de herramienta y utilidades de campo */}
      <div className="panel-observatorio borde-fino rounded-2xl p-2.5 sm:p-3 shrink-0 flex flex-wrap items-center justify-between gap-3">
        <div className="w-full xl:w-auto min-w-0 max-w-full">
          <SelectorSubpanel
            etiquetaAria="Herramientas de equipo y campo"
            opciones={opcionesSubpanel}
            activo={subpanelHerramientas}
            onCambiar={setSubpanelHerramientas}
            idPanelDestino={idPanelHerramienta}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={abrirBrujula}
            aria-haspopup="dialog"
            className="boton-hud inline-flex items-center gap-1.5 min-h-11 lg:min-h-9 px-3 rounded-xl text-[var(--texto-principal)] text-xs font-medium cursor-pointer transition-colors duration-200 motion-reduce:transition-none"
          >
            <Compass className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
            <span>Brújula 3D</span>
          </button>

          {pantallaActivaSoportada && (
            <button
              type="button"
              onClick={() => {
                void alternarPantallaActiva();
              }}
              aria-pressed={pantallaActiva}
              className={`inline-flex items-center gap-1.5 min-h-11 lg:min-h-9 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${
                pantallaActiva
                  ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)] font-semibold'
                  : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)] hover:text-[var(--texto-principal)] hover:border-[var(--borde-activo)]'
              }`}
            >
              <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Pantalla activa: {pantallaActiva ? 'sí' : 'no'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tarjetas de acceso directo a herramientas de campo */}
      <RejillaEscalonada
        pasoMs={40}
        maximoMs={280}
        inmediata
        aria-label="Accesos rápidos de herramientas de campo"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0"
      >
        {tarjetasHerramientas.map(({ id, titulo, descripcion, Icono, activa, estadoEtiqueta, onAccion }) => (
          <button
            key={id}
            type="button"
            onClick={onAccion}
            aria-pressed={id !== 'backup' ? activa : undefined}
            className={`group text-left rounded-2xl p-3.5 min-h-11 flex flex-col justify-between gap-2 cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${
              activa
                ? 'panel-observatorio border border-[var(--borde-activo)] shadow-[inset_0_0_0_1px_var(--borde-activo)]'
                : 'superficie-elevada hover:border-[var(--borde-activo)]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span
                className={`grid place-items-center w-8 h-8 rounded-xl border shrink-0 transition-colors duration-200 motion-reduce:transition-none ${
                  activa
                    ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                    : 'border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/70 text-[var(--acento-texto)] group-hover:border-[var(--borde-activo)]'
                }`}
                aria-hidden="true"
              >
                <Icono className="w-4 h-4" />
              </span>
              <span
                className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${
                  activa
                    ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                    : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)]'
                }`}
              >
                {estadoEtiqueta}
              </span>
            </div>
            <div className="space-y-0.5 min-w-0">
              <p className="font-display text-xs font-semibold text-[var(--texto-principal)] truncate">
                {titulo}
              </p>
              <p className="text-[11px] leading-snug text-[var(--texto-secundario)] line-clamp-2">
                {descripcion}
              </p>
            </div>
          </button>
        ))}
      </RejillaEscalonada>

      {avisoBackup && (
        <div
          role="status"
          aria-live="polite"
          className="panel-observatorio borde-fino rounded-xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-[var(--texto-principal)] shrink-0"
        >
          <span>{avisoBackup}</span>
          <button
            type="button"
            onClick={() => setAvisoBackup(null)}
            className="min-h-11 sm:min-h-7 px-2 text-[11px] font-mono text-[var(--acento-texto)] hover:underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Panel de herramienta activa (solo se monta la vista seleccionada) */}
      <div
        id={idPanelHerramienta}
        role="tabpanel"
        aria-label={
          subpanelHerramientas === 'sesion_guiada'
            ? 'Sesión nocturna guiada paso a paso'
            : subpanelHerramientas === 'telescopio'
              ? 'Simulador de telescopio y oculares'
              : subpanelHerramientas === 'astrofoto'
                ? 'Estudio de astrofotografía, NPF, mosaicos y retícula en bóveda'
                : subpanelHerramientas === 'efemerides'
                  ? 'Motor anual de efemérides, simulador de eclipses y calendario .ics'
                  : subpanelHerramientas === 'meteoros'
                    ? 'Contador de meteoros en vivo y adaptación ocular'
                    : 'Cuaderno de campo astronómico'
        }
        className="flex-1 min-h-0 flex flex-col"
      >
        <Suspense fallback={<CargadorDiferido etiqueta="Cargando herramienta de campo…" />}>
          {subpanelHerramientas === 'sesion_guiada' && <SesionGuiadaPanel />}

          {subpanelHerramientas === 'telescopio' && (
            <div className="flex-1 min-h-0 lg:overflow-y-auto pr-0.5">
              <SimuladorTelescopio
                claseTarjeta="panel-observatorio borde-fino"
                idSeccion="simulador-telescopio"
              />
            </div>
          )}

          {subpanelHerramientas === 'astrofoto' && <EstudioAstrofotografia />}

          {subpanelHerramientas === 'efemerides' && <EfemeridesAnualesPanel />}

          {subpanelHerramientas === 'meteoros' && <ContadorMeteorosModal embebido />}

          {subpanelHerramientas === 'cuaderno' && <CuadernoObservacionModal embebido />}
        </Suspense>
      </div>
    </div>
  );
}

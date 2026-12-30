import { useCallback, useId, useState } from 'react';
import {
  ArrowUpRight,
  CalendarPlus,
  CalendarRange,
  Compass,
  Eclipse,
  Globe,
  Moon,
  Play,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  CategoriaEfemeride,
  EfemerideAnual,
  EstadoVisibilidadLocal,
  ResumenProximosHitos as DatosResumenProximosHitos,
  TemaVisual,
} from '../../types/astronomy';
import { formatearFechaCortaIana } from '../../utils/astronomia/efemeridesAnuales';
import {
  construirNombreArchivoIcs,
  descargarArchivoIcs,
  generarContenidoIcsEvento,
} from '../../utils/exportarCalendarioIcs';
import { NumeroAnimado } from '../ui/NumeroAnimado';
import { RejillaEscalonada } from '../ui/RejillaEscalonada';
import { TarjetaSpotlight } from '../ui/TarjetaSpotlight';

export interface ResumenProximosHitosProps {
  resumen: DatosResumenProximosHitos;
  tema: TemaVisual;
  zonaHorariaIana: string;
  nombreObservatorio?: string;
  onAbrirEfemerides: (efemeride?: EfemerideAnual) => void;
  onVerEnBoveda: (efemeride: EfemerideAnual) => void;
}

export type OpcionesAccionHito = {
  tieneEfemerides: boolean;
  tieneBoveda: boolean;
  tieneIcs: boolean;
};

const ETIQUETA_CATEGORIA_CORTA: Readonly<Record<CategoriaEfemeride, string>> = {
  eclipse_lunar: 'Eclipse lunar',
  eclipse_solar: 'Eclipse solar',
  oposicion: 'Oposición',
  elongacion: 'Elongación',
  fase_lunar: 'Fase lunar',
  apside_lunar: 'Ápside lunar',
  estacion: 'Estación',
  lluvia_meteoros: 'Meteoros',
};

const ETIQUETA_CATEGORIA_COMPLETA: Readonly<Record<CategoriaEfemeride, string>> = {
  eclipse_lunar: 'Eclipse lunar',
  eclipse_solar: 'Eclipse solar',
  oposicion: 'Oposición',
  elongacion: 'Elongación',
  fase_lunar: 'Fase lunar',
  apside_lunar: 'Ápside lunar',
  estacion: 'Estación',
  lluvia_meteoros: 'Lluvia de meteoros',
};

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

function obtenerClaseInsigniaVisibilidad(
  tema: TemaVisual,
  visibilidad: EstadoVisibilidadLocal
): string {
  if (tema === 'rojo') {
    if (visibilidad === 'optima') {
      return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    }
    if (visibilidad === 'parcial_horizonte') {
      return 'border-[#dc2626] bg-[#450a0a]/60 text-[#dc2626]';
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

function obtenerClaseCuentaAtras(tema: TemaVisual, diasHastaHito: number): string {
  const inminente = diasHastaHito <= 1;
  if (tema === 'rojo') {
    return inminente
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return inminente
      ? 'border-sky-600 bg-sky-100 text-sky-950'
      : 'border-sky-300 bg-sky-50 text-sky-900';
  }
  return inminente
    ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
    : 'border-cyan-400/35 bg-cyan-950/45 text-cyan-200';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a]/80 text-[#ef4444] hover:bg-[#7f1d1d]/60 focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-700/50 bg-sky-50 text-sky-900 hover:bg-sky-100 hover:border-sky-700 focus-visible:ring-sky-600';
  }
  return 'border-cyan-400/50 bg-cyan-950/50 text-cyan-200 hover:bg-cyan-900/60 hover:border-cyan-300 focus-visible:ring-cyan-400';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a] hover:border-[#dc2626] focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:border-slate-400 focus-visible:ring-sky-600';
  }
  return 'border-slate-700/90 bg-slate-900/75 text-slate-200 hover:bg-slate-800 hover:border-slate-600 focus-visible:ring-cyan-400';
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

function IconoCategoriaHito({
  categoria,
  tema,
}: Readonly<{ categoria: CategoriaEfemeride; tema: TemaVisual }>) {
  const claseIcono =
    tema === 'rojo' ? 'w-3.5 h-3.5 shrink-0 text-[#ef4444]' : 'w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]';

  switch (categoria) {
    case 'eclipse_lunar':
    case 'eclipse_solar':
      return <Eclipse className={claseIcono} aria-hidden="true" />;
    case 'oposicion':
    case 'elongacion':
      return <Globe className={claseIcono} aria-hidden="true" />;
    case 'fase_lunar':
    case 'apside_lunar':
      return <Moon className={claseIcono} aria-hidden="true" />;
    case 'lluvia_meteoros':
      return <Sparkles className={claseIcono} aria-hidden="true" />;
    case 'estacion':
      return <Sun className={claseIcono} aria-hidden="true" />;
  }
}

/**
 * Resumen proactivo de hasta 3 próximos hitos astronómicos para `SeccionCielo`.
 * Desacoplado del reloj de Time-Lapse y sellado en negro puro + rojo en Filtro Rojo.
 */
export function ResumenProximosHitos({
  resumen,
  tema,
  zonaHorariaIana,
  nombreObservatorio,
  onAbrirEfemerides,
  onVerEnBoveda,
}: Readonly<ResumenProximosHitosProps>) {
  const idTituloSeccion = useId();
  const [avisoIcs, setAvisoIcs] = useState<string | null>(null);

  const manejarExportarIcs = useCallback(
    (efemeride: EfemerideAnual) => {
      const contenido = generarContenidoIcsEvento(efemeride, {
        nombreObservatorio,
        zonaHorariaIana,
        incluirAlarma: true,
      });
      const nombreArchivo = construirNombreArchivoIcs(
        efemeride.titulo,
        efemeride.claveDiaCivil
      );
      const exportado = descargarArchivoIcs(contenido, nombreArchivo);
      setAvisoIcs(
        exportado
          ? `Hito «${efemeride.titulo}» exportado a calendario (${nombreArchivo}).`
          : 'No se pudo generar el archivo .ics en este entorno.'
      );
    },
    [nombreObservatorio, zonaHorariaIana]
  );

  if (resumen.hitos.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby={idTituloSeccion}
      data-resumen-proximos-hitos="true"
      className={`superficie-elevada hud-esquinas hud-${tema} rounded-2xl px-4 py-3.5 shrink-0 flex flex-col gap-3 ${
        tema === 'rojo' ? 'bg-[#000000] border-[#991b1b]' : ''
      }`}
    >
      {/* Cabecera compacta de telemetría */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <CalendarRange
            className={`w-4 h-4 shrink-0 ${
              tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
            }`}
            aria-hidden="true"
          />
          <h2
            id={idTituloSeccion}
            className={`etiqueta-telemetria text-[11px] font-semibold leading-tight ${
              tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
            }`}
          >
            Próximos hitos celestes
          </h2>
          {resumen.totalEclipsesVisiblesProximos > 0 && (
            <span
              className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                tema === 'rojo'
                  ? 'border-[#dc2626] bg-[#450a0a]/75 text-[#ef4444]'
                  : tema === 'claro'
                    ? 'border-sky-300 bg-sky-50 text-sky-900'
                    : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
              }`}
            >
              <NumeroAnimado
                valor={resumen.totalEclipsesVisiblesProximos}
                className="dato-tabular"
              />{' '}
              {resumen.totalEclipsesVisiblesProximos === 1
                ? 'eclipse visible'
                : 'eclipses visibles'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onAbrirEfemerides()}
          className={`print:hidden min-h-11 min-w-11 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${obtenerClaseBotonSecundario(
            tema
          )}`}
        >
          <span>Calendario anual</span>
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </button>
      </div>

      {/* Confirmación inline accesible al exportar .ics */}
      {avisoIcs && (
        <div
          role="status"
          aria-live="polite"
          className={`print:hidden rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs ${obtenerClaseAvisoStatus(
            tema
          )}`}
        >
          <span className="min-w-0 break-words">{avisoIcs}</span>
          <button
            type="button"
            onClick={() => setAvisoIcs(null)}
            className={`min-h-11 px-3 rounded-lg text-[11px] font-mono font-semibold shrink-0 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 ${
              tema === 'rojo'
                ? 'text-[#ef4444] hover:underline focus-visible:ring-[#ef4444]'
                : tema === 'claro'
                  ? 'text-sky-900 hover:underline focus-visible:ring-sky-600'
                  : 'text-cyan-200 hover:underline focus-visible:ring-cyan-400'
            }`}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Rejilla responsiva de hasta 3 hitos sin haz perimetral duplicado */}
      <RejillaEscalonada
        pasoMs={45}
        maximoMs={180}
        inmediata
        aria-label="Lista de próximos hitos astronómicos"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
      >
        {resumen.hitos.map((hito) => {
          const { efemeride, diasHastaHito, etiquetaCuentaAtras, esSimulable } = hito;
          const fechaPico = new Date(efemeride.instantePicoIsoUtc);
          const fechaCorta = formatearFechaCortaIana(fechaPico, zonaHorariaIana);
          const opcionesAccion: OpcionesAccionHito = {
            tieneEfemerides: true,
            tieneBoveda: Boolean(efemeride.astroIdBoveda),
            tieneIcs: true,
          };
          const etiquetaCategoriaVisual = ETIQUETA_CATEGORIA_CORTA[efemeride.categoria];
          const etiquetaCategoriaCompleta = ETIQUETA_CATEGORIA_COMPLETA[efemeride.categoria];

          return (
            <TarjetaSpotlight
              key={efemeride.id}
              como="article"
              className={`rounded-xl border p-3.5 flex h-full min-w-0 flex-col transition-colors motion-reduce:transition-none ${
                tema === 'rojo'
                  ? 'bg-[#000000] border-[#7f1d1d] hover:border-[#dc2626]'
                  : tema === 'claro'
                    ? 'bg-white/90 border-slate-200 hover:border-sky-400'
                    : 'bg-slate-950/60 border-slate-800/90 hover:border-cyan-400/45'
              }`}
            >
              <div className="flex flex-col gap-2 min-w-0">
                {/* Fila superior: categoría breve y cuenta atrás en días civiles IANA */}
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <span
                    title={etiquetaCategoriaCompleta}
                    aria-label={etiquetaCategoriaCompleta}
                    className={`min-w-0 inline-flex items-center gap-1.5 etiqueta-telemetria text-[10px] leading-tight ${
                      tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                    }`}
                  >
                    <IconoCategoriaHito categoria={efemeride.categoria} tema={tema} />
                    <span className="min-w-0 break-words">{etiquetaCategoriaVisual}</span>
                  </span>

                  <span
                    data-cuenta-atras={diasHastaHito}
                    className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${obtenerClaseCuentaAtras(
                      tema,
                      diasHastaHito
                    )}`}
                  >
                    {etiquetaCuentaAtras}
                  </span>
                </div>

                {/* Título del hito */}
                <h3
                  className={`font-display text-sm font-semibold leading-snug break-words ${
                    tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                  }`}
                >
                  {efemeride.titulo}
                </h3>

                {/* Fecha y horario local en zona horaria IANA */}
                <p
                  className={`dato-tabular font-mono text-[11px] leading-snug break-words min-w-0 ${
                    tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                  }`}
                >
                  <span>{fechaCorta}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{efemeride.horarioLocalTexto}</span>
                </p>

                {/* Insignia de visibilidad local + métrica compacta */}
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span
                    className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${obtenerClaseInsigniaVisibilidad(
                      tema,
                      efemeride.visibilidadLocal
                    )}`}
                  >
                    {obtenerEtiquetaVisibilidad(efemeride.visibilidadLocal)}
                  </span>

                  <span
                    className={`min-w-0 max-w-full dato-tabular font-mono text-[10px] break-words ${
                      tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                    }`}
                    title={efemeride.metricaResumen}
                  >
                    {efemeride.metricaResumen}
                  </span>
                </div>
              </div>

              {/* Acciones directas en 2 filas alineadas con área táctil mínima 44x44 px */}
              <div className="print:hidden mt-auto flex w-full min-w-0 flex-col gap-2 pt-3">
                {opcionesAccion.tieneEfemerides && (
                  <button
                    type="button"
                    onClick={() => onAbrirEfemerides(efemeride)}
                    className={`w-full min-w-0 min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${obtenerClaseBotonPrimario(
                      tema
                    )}`}
                  >
                    {esSimulable ? (
                      <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <CalendarRange className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">
                      {esSimulable ? 'Simular eclipse' : 'Ver en Efemérides'}
                    </span>
                  </button>
                )}

                <div className="flex w-full min-w-0 items-stretch gap-2">
                  {opcionesAccion.tieneBoveda && (
                    <button
                      type="button"
                      onClick={() => onVerEnBoveda(efemeride)}
                      aria-label={`Ver ${efemeride.titulo} en la Bóveda Celeste`}
                      className={`flex-1 min-w-0 min-h-11 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${obtenerClaseBotonSecundario(
                        tema
                      )}`}
                    >
                      <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Ver en Bóveda</span>
                    </button>
                  )}

                  {opcionesAccion.tieneIcs && (
                    <button
                      type="button"
                      onClick={() => manejarExportarIcs(efemeride)}
                      aria-label={`Exportar ${efemeride.titulo} a calendario .ics`}
                      className={`${
                        opcionesAccion.tieneBoveda ? 'shrink-0 px-3' : 'w-full px-3'
                      } min-h-11 min-w-11 inline-flex items-center justify-center gap-1 py-2 rounded-xl border text-xs font-mono font-medium cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${obtenerClaseBotonSecundario(
                        tema
                      )}`}
                    >
                      <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>.ics</span>
                    </button>
                  )}
                </div>
              </div>
            </TarjetaSpotlight>
          );
        })}
      </RejillaEscalonada>
    </section>
  );
}

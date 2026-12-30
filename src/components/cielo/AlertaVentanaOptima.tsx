import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  Cloud,
  Moon,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type {
  CandidatoVentanaNocturna,
  NivelRecomendacionVentana,
  ResumenVentanasOptimas,
  TemaVisual,
} from '../../types/astronomy';
import { formatearDuracionVentana } from '../../utils/astronomia/curvaAltitud';
import { formatearFechaCortaIana } from '../../utils/astronomia/efemeridesAnuales';
import {
  calcularDiasCivilesEntre,
  formatearCuentaAtrasHito,
} from '../../utils/astronomia/proximosHitos';
import {
  construirEventoIcsVentanaOptima,
  formatearFranjaVentanaIana,
} from '../../utils/astronomia/ventanaOptimaOffline';
import {
  construirNombreArchivoIcs,
  descargarArchivoIcs,
  generarContenidoIcsEvento,
} from '../../utils/exportarCalendarioIcs';
import { construirSubtituloVentanaSinDuplicados } from '../../utils/formatoCieloUi';
import { obtenerFechaReferenciaDiaCivil } from '../../utils/lunarCalculations';

export interface AlertaVentanaOptimaProps {
  resumen: ResumenVentanasOptimas;
  tema: TemaVisual;
  nombreObservatorio?: string;
  modo: 'resumen' | 'lista';
  onVerSieteNoches?: () => void;
}

const AVISO_OFFLINE_ASTRONOMICO = 'Cálculo astronómico offline (sin previsión de nubes)';

const ETIQUETA_NIVEL: Readonly<Record<NivelRecomendacionVentana, string>> = {
  optima: 'Óptima',
  favorable: 'Favorable',
  aceptable: 'Aceptable',
  limitada: 'Limitada',
};

function obtenerClaseNivel(tema: TemaVisual, nivel: NivelRecomendacionVentana): string {
  if (tema === 'rojo') {
    if (nivel === 'optima') return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    if (nivel === 'favorable') return 'border-[#dc2626] bg-[#450a0a]/70 text-[#ef4444]';
    if (nivel === 'aceptable') return 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
    return 'border-[#7f1d1d] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    if (nivel === 'optima') return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    if (nivel === 'favorable') return 'border-sky-300 bg-sky-50 text-sky-900';
    if (nivel === 'aceptable') return 'border-amber-300 bg-amber-50 text-amber-900';
    return 'border-rose-300 bg-rose-50 text-rose-900';
  }
  if (nivel === 'optima') return 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
  if (nivel === 'favorable') return 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200';
  if (nivel === 'aceptable') return 'border-amber-400/45 bg-amber-500/15 text-amber-200';
  return 'border-rose-400/45 bg-rose-500/15 text-rose-200';
}

function obtenerClaseBarraCalidad(tema: TemaVisual, nivel: NivelRecomendacionVentana): string {
  if (tema === 'rojo') {
    if (nivel === 'optima' || nivel === 'favorable') return 'bg-[#ef4444]';
    if (nivel === 'aceptable') return 'bg-[#dc2626]';
    return 'bg-[#991b1b]';
  }
  if (tema === 'claro') {
    if (nivel === 'optima') return 'bg-emerald-600';
    if (nivel === 'favorable') return 'bg-sky-600';
    if (nivel === 'aceptable') return 'bg-amber-500';
    return 'bg-rose-600';
  }
  if (nivel === 'optima') return 'bg-emerald-400';
  if (nivel === 'favorable') return 'bg-cyan-400';
  if (nivel === 'aceptable') return 'bg-amber-400';
  return 'bg-rose-400';
}

function obtenerClaseFuente(tema: TemaVisual, esOpenMeteo: boolean): string {
  if (tema === 'rojo') {
    return esOpenMeteo
      ? 'border-[#dc2626] bg-[#450a0a]/60 text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    return esOpenMeteo
      ? 'border-sky-300 bg-sky-50 text-sky-900'
      : 'border-slate-300 bg-slate-100 text-slate-700';
  }
  return esOpenMeteo
    ? 'border-cyan-400/35 bg-cyan-950/50 text-cyan-200'
    : 'border-slate-700 bg-slate-900/75 text-slate-300';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a]/80 text-[#ef4444] hover:bg-[#7f1d1d]/60 focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-700/50 bg-sky-50 text-sky-900 hover:bg-sky-100 hover:border-sky-700 focus-visible:ring-sky-600';
  }
  return 'border-cyan-400/50 bg-cyan-950/55 text-cyan-200 hover:bg-cyan-900/65 hover:border-cyan-300 focus-visible:ring-cyan-400';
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

function obtenerEtiquetaFechaNoche(claveDiaCivil: string, zonaHorariaIANA: string): string {
  const fechaMediodia = obtenerFechaReferenciaDiaCivil(claveDiaCivil, zonaHorariaIANA, 12);
  return formatearFechaCortaIana(fechaMediodia, zonaHorariaIANA);
}

/**
 * Componente compacto y reutilizable de Alertas de Ventana Óptima Offline (7 noches)
 * y exportación de recordatorios `.ics` (RFC 5545).
 *
 * - `modo="resumen"`: tarjeta compacta para `SeccionCielo.tsx` (sin `conHazBorde`).
 * - `modo="lista"`: desglose vertical adaptable de 7 noches para `PlanificadorSesionModal.tsx`.
 */
export function AlertaVentanaOptima({
  resumen,
  tema,
  nombreObservatorio,
  modo,
  onVerSieteNoches,
}: Readonly<AlertaVentanaOptimaProps>) {
  const idTitulo = useId();
  const [avisoIcs, setAvisoIcs] = useState<string | null>(null);
  const timeoutAvisoRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutAvisoRef.current !== null) {
        window.clearTimeout(timeoutAvisoRef.current);
      }
    };
  }, []);

  const exportarRecordatorioVentana = useCallback(
    (ventana: CandidatoVentanaNocturna) => {
      const evento = construirEventoIcsVentanaOptima(
        ventana,
        resumen.zonaHorariaIANA,
        nombreObservatorio
      );
      const contenido = generarContenidoIcsEvento(evento, {
        nombreObservatorio,
        zonaHorariaIana: resumen.zonaHorariaIANA,
        incluirAlarma: true,
      });
      const nombreArchivo = construirNombreArchivoIcs(
        'ventana-optima-observacion',
        ventana.claveDiaCivil
      );
      const exportado = descargarArchivoIcs(contenido, nombreArchivo);

      setAvisoIcs(
        exportado
          ? `Recordatorio de la noche ${ventana.claveDiaCivil} guardado (${nombreArchivo}).`
          : 'No se pudo generar el archivo .ics en este entorno.'
      );

      if (timeoutAvisoRef.current !== null) {
        window.clearTimeout(timeoutAvisoRef.current);
      }
      timeoutAvisoRef.current = window.setTimeout(() => {
        setAvisoIcs(null);
        timeoutAvisoRef.current = null;
      }, 6000);
    },
    [nombreObservatorio, resumen.zonaHorariaIANA]
  );

  const cerrarAviso = useCallback(() => {
    if (timeoutAvisoRef.current !== null) {
      window.clearTimeout(timeoutAvisoRef.current);
      timeoutAvisoRef.current = null;
    }
    setAvisoIcs(null);
  }, []);

  if (modo === 'resumen') {
    const mejor = resumen.mejorVentana;
    if (!mejor) return null;

    const diasHastaMejor = calcularDiasCivilesEntre(
      resumen.claveDiaCivilBase,
      mejor.claveDiaCivil
    );
    const cuentaAtras = formatearCuentaAtrasHito(diasHastaMejor);
    const franjaHoraria =
      mejor.duracionMinutos > 0
        ? formatearFranjaVentanaIana(mejor.inicioIso, mejor.finIso, resumen.zonaHorariaIANA)
        : 'Sin oscuridad';
    const fechaLegible = obtenerEtiquetaFechaNoche(
      mejor.claveDiaCivil,
      resumen.zonaHorariaIANA
    );
    const esOpenMeteo = mejor.fuenteNubes === 'open_meteo_48h';
    const subtituloInformativo =
      !resumen.alertaRecomendada && resumen.motivoSinAlerta
        ? construirSubtituloVentanaSinDuplicados([resumen.motivoSinAlerta])
        : esOpenMeteo
          ? construirSubtituloVentanaSinDuplicados([mejor.factorLimitanteTexto])
          : construirSubtituloVentanaSinDuplicados([
              AVISO_OFFLINE_ASTRONOMICO,
              mejor.factorLimitanteTexto,
            ]);

    return (
      <section
        aria-labelledby={idTitulo}
        data-alerta-ventana-optima="resumen"
        className={`superficie-elevada hud-esquinas hud-${tema} rounded-2xl px-4 py-3.5 shrink-0 flex flex-col gap-3 min-w-0 ${
          tema === 'rojo' ? 'bg-[#000000] border-[#991b1b]' : ''
        }`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
          <div className="min-w-0 flex-1 flex flex-col gap-1.5">
            {/* Fila cabecera: título + cuenta atrás + fuente */}
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <BellRing
                className={`w-4 h-4 shrink-0 ${
                  tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
                }`}
                aria-hidden="true"
              />
              <h2
                id={idTitulo}
                className={`etiqueta-telemetria text-[11px] font-semibold leading-tight ${
                  tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                }`}
              >
                {resumen.alertaRecomendada
                  ? `Mejor ventana (${resumen.diasEvaluados} noches)`
                  : `Previsión ${resumen.diasEvaluados} noches`}
              </h2>

              <span
                data-cuenta-atras-ventana={diasHastaMejor}
                className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                  tema === 'rojo'
                    ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
                    : tema === 'claro'
                      ? 'border-sky-400 bg-sky-100 text-sky-950'
                      : 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                }`}
              >
                {cuentaAtras}
              </span>

              <span
                className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap inline-flex items-center gap-1 ${obtenerClaseFuente(
                  tema,
                  esOpenMeteo
                )}`}
              >
                {esOpenMeteo ? (
                  <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                ) : (
                  <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {esOpenMeteo && mejor.nubosidadMediaPorcentaje !== null
                    ? `Nubes 48 h · ${mejor.nubosidadMediaPorcentaje}%`
                    : 'Offline astronómico'}
                </span>
              </span>
            </div>

            {/* Datos principales: fecha, franja y puntuación */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <span
                className={`dato-tabular font-mono text-sm font-semibold ${
                  tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--texto-principal)]'
                }`}
              >
                {fechaLegible} · {franjaHoraria}
              </span>

              <span
                className={`dato-tabular font-mono text-xs font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${obtenerClaseNivel(
                  tema,
                  mejor.nivel
                )}`}
              >
                {mejor.puntuacionTotal}/100 · {ETIQUETA_NIVEL[mejor.nivel]}
              </span>

              <span
                className={`dato-tabular font-mono text-[11px] inline-flex items-center gap-1 whitespace-nowrap ${
                  tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                }`}
              >
                <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>Luna {mejor.iluminacionLunarPorcentaje}%</span>
              </span>
            </div>

            {/* Explicación o motivo cuando no hay alerta recomendada / nota offline */}
            {subtituloInformativo && (
              <p
                className={`text-xs leading-snug break-words ${
                  tema === 'rojo' ? 'text-[#dc2626]' : 'text-[var(--texto-secundario)]'
                }`}
              >
                {subtituloInformativo}
              </p>
            )}
          </div>

          {/* Acciones compactas min-h-11 */}
          <div className="print:hidden flex flex-wrap items-center gap-2 shrink-0 min-w-0 max-w-full">
            <button
              type="button"
              onClick={() => exportarRecordatorioVentana(mejor)}
              aria-label={`Agendar aviso .ics para la noche ${mejor.claveDiaCivil}`}
              className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${obtenerClaseBotonPrimario(
                tema
              )}`}
            >
              <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Agendar aviso .ics</span>
            </button>

            {onVerSieteNoches && (
              <button
                type="button"
                onClick={onVerSieteNoches}
                className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${obtenerClaseBotonSecundario(
                  tema
                )}`}
              >
                <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ver 7 noches</span>
              </button>
            )}
          </div>
        </div>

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
              onClick={cerrarAviso}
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
      </section>
    );
  }

  // Modo 'lista': desglose adaptable de 7 noches para PlanificadorSesionModal
  return (
    <section
      aria-labelledby={idTitulo}
      data-alerta-ventana-optima="lista"
      className="space-y-3 min-w-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1 space-y-1">
          <h3
            id={idTitulo}
            className={`font-display text-sm sm:text-base font-bold flex items-center gap-2 ${
              tema === 'rojo' ? 'text-[#ef4444]' : ''
            }`}
          >
            <CalendarDays
              className={`w-4 h-4 shrink-0 ${
                tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-texto)]'
              }`}
              aria-hidden="true"
            />
            <span>Ventanas óptimas ({resumen.diasEvaluados} noches)</span>
          </h3>
          <p
            className={`text-xs leading-snug break-words ${
              tema === 'rojo' ? 'text-[#dc2626]' : 'opacity-75'
            }`}
          >
            {resumen.tienePrevisionNubes
              ? 'Primeras noches combinadas con nubosidad Open-Meteo 48 h; noches posteriores evaluadas en modo astronómico offline sin extrapolar nubes.'
              : 'Cálculo astronómico offline (sin previsión de nubes): oscuridad astronómica, fase/altura lunar y escala Bortle.'}
          </p>
        </div>

        <span
          className={`dato-tabular font-mono text-[10px] px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 ${obtenerClaseFuente(
            tema,
            resumen.tienePrevisionNubes
          )}`}
        >
          {resumen.zonaHorariaIANA}
        </span>
      </div>

      {!resumen.alertaRecomendada && resumen.motivoSinAlerta && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed break-words ${
            tema === 'rojo'
              ? 'border-[#991b1b] bg-[#450a0a]/45 text-[#ef4444]'
              : tema === 'claro'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-amber-400/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          {resumen.motivoSinAlerta}
        </div>
      )}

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
            onClick={cerrarAviso}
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

      <ol className="space-y-2.5 min-w-0">
        {resumen.ventanas.map((ventana) => {
          const dias = calcularDiasCivilesEntre(
            resumen.claveDiaCivilBase,
            ventana.claveDiaCivil
          );
          const cuentaAtras = formatearCuentaAtrasHito(dias);
          const fechaCorta = obtenerEtiquetaFechaNoche(
            ventana.claveDiaCivil,
            resumen.zonaHorariaIANA
          );
          const franja =
            ventana.duracionMinutos > 0
              ? formatearFranjaVentanaIana(
                  ventana.inicioIso,
                  ventana.finIso,
                  resumen.zonaHorariaIANA
                )
              : 'Sin oscuridad';
          const esOpenMeteo = ventana.fuenteNubes === 'open_meteo_48h';

          return (
            <li
              key={ventana.claveDiaCivil}
              data-mejor-ventana={ventana.esMejorVentana ? 'true' : 'false'}
              className={`rounded-2xl border p-3.5 flex flex-col gap-2.5 min-w-0 transition-colors motion-reduce:transition-none ${
                ventana.esMejorVentana
                  ? tema === 'rojo'
                    ? 'bg-[#450a0a]/40 border-[#ef4444]'
                    : tema === 'claro'
                      ? 'bg-sky-50/70 border-sky-400'
                      : 'bg-cyan-950/35 border-cyan-400/55'
                  : tema === 'rojo'
                    ? 'bg-[#000000] border-[#7f1d1d]'
                    : tema === 'claro'
                      ? 'bg-white border-slate-200'
                      : 'bg-slate-900/50 border-slate-800'
              }`}
            >
              {/* Fila 1: Fecha, cuenta atrás, mejor noche y puntuación */}
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`font-display text-sm font-bold ${
                      tema === 'rojo' ? 'text-[#ef4444]' : ''
                    }`}
                  >
                    {fechaCorta}
                  </span>
                  <span
                    className={`dato-tabular font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                      tema === 'rojo'
                        ? 'border-[#991b1b] bg-[#000000] text-[#ef4444]'
                        : tema === 'claro'
                          ? 'border-slate-300 bg-slate-100 text-slate-800'
                          : 'border-slate-700 bg-slate-900 text-slate-200'
                    }`}
                  >
                    {cuentaAtras}
                  </span>
                  {ventana.esMejorVentana && (
                    <span
                      className={`font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap inline-flex items-center gap-1 ${
                        tema === 'rojo'
                          ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
                          : tema === 'claro'
                            ? 'border-emerald-400 bg-emerald-50 text-emerald-900'
                            : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                      }`}
                    >
                      <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Mejor noche</span>
                    </span>
                  )}
                </div>

                <span
                  className={`dato-tabular font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${obtenerClaseNivel(
                    tema,
                    ventana.nivel
                  )}`}
                >
                  {ventana.puntuacionTotal}/100 · {ETIQUETA_NIVEL[ventana.nivel]}
                </span>
              </div>

              {/* Barra de calidad sellada en rojo para [data-tema="rojo"] */}
              <div
                aria-hidden="true"
                className={`h-1.5 w-full rounded-full overflow-hidden border ${
                  tema === 'rojo'
                    ? 'bg-[#000000] border-[#7f1d1d]'
                    : tema === 'claro'
                      ? 'bg-slate-200 border-slate-300/70'
                      : 'bg-slate-900 border-slate-800'
                }`}
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 motion-reduce:transition-none ${obtenerClaseBarraCalidad(
                    tema,
                    ventana.nivel
                  )}`}
                  style={{ width: `${ventana.puntuacionTotal}%` }}
                />
              </div>

              {/* Fila 2: Franja horaria, duración, Luna y fuente */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-mono dato-tabular min-w-0">
                <span className={tema === 'rojo' ? 'text-[#ef4444]' : ''}>
                  {franja}
                  {ventana.duracionMinutos > 0
                    ? ` (${formatearDuracionVentana(ventana.duracionMinutos)})`
                    : ''}
                </span>
                <span
                  className={`inline-flex items-center gap-1 ${
                    tema === 'rojo' ? 'text-[#dc2626]' : 'opacity-80'
                  }`}
                >
                  <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>
                    Luna {ventana.iluminacionLunarPorcentaje}% ({ventana.lunaBajoHorizontePorcentaje}% oculta)
                  </span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] whitespace-nowrap ${obtenerClaseFuente(
                    tema,
                    esOpenMeteo
                  )}`}
                >
                  {esOpenMeteo ? (
                    <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <WifiOff className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {esOpenMeteo && ventana.nubosidadMediaPorcentaje !== null
                      ? `Nubes 48 h · ${ventana.nubosidadMediaPorcentaje}%`
                      : 'Offline astronómico'}
                  </span>
                </span>
              </div>

              {/* Fila 3: Factor limitante y acción .ics */}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between min-w-0 pt-0.5">
                <p
                  className={`text-xs leading-snug break-words min-w-0 flex-1 ${
                    tema === 'rojo' ? 'text-[#dc2626]' : 'opacity-80'
                  }`}
                >
                  {construirSubtituloVentanaSinDuplicados([ventana.factorLimitanteTexto])}
                </p>

                <button
                  type="button"
                  onClick={() => exportarRecordatorioVentana(ventana)}
                  aria-label={`Exportar recordatorio .ics para la noche ${ventana.claveDiaCivil}`}
                  className={`print:hidden min-h-11 min-w-11 shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 ${
                    ventana.esMejorVentana
                      ? obtenerClaseBotonPrimario(tema)
                      : obtenerClaseBotonSecundario(tema)
                  }`}
                >
                  <CalendarPlus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Agendar .ics</span>
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

import { Cloud, Droplets, Eye, Moon, Sun, Thermometer, Wind } from 'lucide-react';
import type {
  CalidadCieloCalculada,
  CondicionesMeteo,
  EscalaBortle,
  TemaVisual,
} from '../types/astronomy';
import { formatearEtiquetaHoraCompacta } from '../utils/formatoCieloUi';

interface WeatherPanelProps {
  meteo: CondicionesMeteo | null;
  cargando: boolean;
  aviso: string | null;
  tema: TemaVisual;
  claseTarjeta: string;
  onSeleccionarHora: (fecha: Date) => void;
  calidadCielo?: CalidadCieloCalculada;
  bortle?: EscalaBortle;
}

const ESTILOS_VEREDICTO_OSCURO: Record<CondicionesMeteo['veredicto'], string> = {
  Excelente:
    'border-emerald-400/55 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_-4px_rgb(52_211_153/0.55)]',
  Aceptable:
    'border-amber-400/55 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_-4px_rgb(251_191_36/0.45)]',
  Desfavorable:
    'border-rose-400/55 bg-rose-500/15 text-rose-300 shadow-[0_0_14px_-4px_rgb(251_113_133/0.45)]',
};

const ESTILOS_VEREDICTO_CLARO: Record<CondicionesMeteo['veredicto'], string> = {
  Excelente: 'border-emerald-700/50 bg-emerald-50 text-emerald-800',
  Aceptable: 'border-amber-700/50 bg-amber-50 text-amber-800',
  Desfavorable: 'border-rose-700/50 bg-rose-50 text-rose-800',
};

const ESTILOS_CALIDAD_OSCURO: Record<CalidadCieloCalculada['veredicto'], string> = {
  Excelente:
    'border-emerald-400/55 bg-emerald-500/15 text-emerald-300 shadow-[0_0_14px_-4px_rgb(52_211_153/0.55)]',
  Bueno:
    'border-sky-400/55 bg-sky-500/15 text-sky-300 shadow-[0_0_14px_-4px_rgb(56_189_248/0.55)]',
  Regular:
    'border-amber-400/55 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_-4px_rgb(251_191_36/0.45)]',
  Malo: 'border-rose-400/55 bg-rose-500/15 text-rose-300 shadow-[0_0_14px_-4px_rgb(251_113_133/0.45)]',
};

const ESTILOS_CALIDAD_CLARO: Record<CalidadCieloCalculada['veredicto'], string> = {
  Excelente: 'border-emerald-700/50 bg-emerald-50 text-emerald-800',
  Bueno: 'border-sky-700/50 bg-sky-50 text-sky-800',
  Regular: 'border-amber-700/50 bg-amber-50 text-amber-800',
  Malo: 'border-rose-700/50 bg-rose-50 text-rose-800',
};

const ESTILOS_CALIDAD_ROJO: Record<CalidadCieloCalculada['veredicto'], string> = {
  Excelente:
    'border-red-500 bg-red-950/75 text-red-400 shadow-[0_0_12px_-4px_rgb(239_68_68/0.6)]',
  Bueno: 'border-red-600 bg-red-950/55 text-red-400 shadow-[0_0_10px_-5px_rgb(220_38_38/0.5)]',
  Regular: 'border-red-800 bg-black text-red-500',
  Malo: 'border-red-900 bg-black text-red-600',
};

const COLORES_BARRA_OSCURO: Record<CondicionesMeteo['veredicto'], string> = {
  Excelente: 'bg-emerald-400',
  Aceptable: 'bg-amber-400',
  Desfavorable: 'bg-rose-400',
};

const COLORES_BARRA_CLARO: Record<CondicionesMeteo['veredicto'], string> = {
  Excelente: 'bg-emerald-600',
  Aceptable: 'bg-amber-500',
  Desfavorable: 'bg-rose-600',
};

const COLORES_BARRA_ROJO: Record<CondicionesMeteo['veredicto'], string> = {
  Excelente: 'bg-red-500',
  Aceptable: 'bg-red-700',
  Desfavorable: 'bg-red-900',
};

function obtenerEstiloVeredicto(tema: TemaVisual, veredicto: CondicionesMeteo['veredicto']): string {
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/65 text-red-400 shadow-[0_0_12px_-4px_rgb(239_68_68/0.55)]';
  }
  if (tema === 'claro') return ESTILOS_VEREDICTO_CLARO[veredicto];
  return ESTILOS_VEREDICTO_OSCURO[veredicto];
}

/** Devuelve la variante semántica del relleno HUD según umbral ascendente de impacto negativo. */
function obtenerClaseRellenoUmbral(valor: number, umbralAlerta: number, umbralCritico: number): string {
  if (valor >= umbralCritico) return 'barra-telemetria-relleno-critico';
  if (valor >= umbralAlerta) return 'barra-telemetria-relleno-alerta';
  return 'barra-telemetria-relleno-optimo';
}

function obtenerEstiloCalidad(
  tema: TemaVisual,
  veredicto: CalidadCieloCalculada['veredicto']
): string {
  if (tema === 'rojo') return ESTILOS_CALIDAD_ROJO[veredicto];
  if (tema === 'claro') return ESTILOS_CALIDAD_CLARO[veredicto];
  return ESTILOS_CALIDAD_OSCURO[veredicto];
}

function obtenerClaseFocoFranja(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';
}

function obtenerColorBarraFranja(
  tema: TemaVisual,
  veredicto: CondicionesMeteo['veredicto']
): string {
  if (tema === 'rojo') return COLORES_BARRA_ROJO[veredicto];
  if (tema === 'claro') return COLORES_BARRA_CLARO[veredicto];
  return COLORES_BARRA_OSCURO[veredicto];
}

export function WeatherPanel({
  meteo,
  cargando,
  aviso,
  tema,
  claseTarjeta,
  onSeleccionarHora,
  calidadCielo,
  bortle,
}: Readonly<WeatherPanelProps>) {
  const porcentajeViento = meteo ? Math.min(100, Math.max(0, Math.round((meteo.vientoKmh / 60) * 100))) : 0;

  return (
    <section className={`p-4 rounded-2xl border space-y-3 ${claseTarjeta}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="etiqueta-telemetria font-semibold text-xs text-[var(--texto-secundario)] flex items-center gap-2">
          <Cloud className="w-4 h-4 text-[var(--acento-texto)]" aria-hidden="true" /> Condiciones del Cielo
        </h2>

        {calidadCielo ? (
          <span
            className={`font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full border ${obtenerEstiloCalidad(
              tema,
              calidadCielo.veredicto
            )}`}
          >
            {calidadCielo.veredicto}
          </span>
        ) : (
          meteo && (
            <span
              className={`font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full border ${obtenerEstiloVeredicto(
                tema,
                meteo.veredicto
              )}`}
            >
              {meteo.veredicto}
            </span>
          )
        )}
      </div>

      {calidadCielo && (
        <div className="p-2.5 rounded-xl border border-[var(--borde-sutil)] bg-[var(--acento-suave)]/40 space-y-1.5 text-xs">
          <p className="flex items-start gap-1.5 leading-snug text-[var(--texto-principal)]">
            <Eye className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
            <span>{calidadCielo.motivoPrincipal}</span>
          </p>
          <div className="dato-tabular flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--texto-secundario)]">
            <span>NELM: {calidadCielo.magnitudLimiteVisible.toFixed(1)} mag</span>
            {bortle !== undefined && <span>Bortle {bortle}</span>}
            <span>
              Luna:{' '}
              {calidadCielo.penalizacionLunar > 0
                ? `-${calidadCielo.penalizacionLunar.toFixed(1)} mag`
                : 'sin penalización'}
            </span>
          </div>
        </div>
      )}

      {cargando && (
        <p role="status" aria-live="polite" className="text-xs opacity-70 font-mono">
          Consultando Open-Meteo...
        </p>
      )}

      {!cargando && meteo && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--texto-secundario)]">
            <span className="dato-tabular">Pronóstico: {meteo.horaPronostico}</span>
            {meteo.esCache && (
              <span className="px-2 py-0.5 rounded-full border border-[var(--borde-activo)] text-[var(--acento-texto)]">
                Desde caché
              </span>
            )}
          </div>

          {/* Medidores HUD principales: nubosidad total, viento, humedad y temperatura */}
          <div className="grid grid-cols-2 gap-2.5 font-mono text-xs pt-0.5">
            <div className="superficie-elevada borde-fino p-3 rounded-xl space-y-2 transition-colors duration-200 motion-reduce:transition-none">
              <div className="flex items-center justify-between gap-1.5">
                <span className="etiqueta-telemetria inline-flex items-center gap-1.5 text-[10px] text-[var(--texto-secundario)]">
                  <Cloud className="w-3.5 h-3.5 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
                  Nubes
                </span>
                <span className="dato-tabular font-bold text-sm text-[var(--texto-principal)]">
                  {meteo.nubesTotal}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Nubosidad total"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={meteo.nubesTotal}
                className="barra-telemetria w-full h-2"
              >
                <div
                  className={`barra-telemetria-relleno ${obtenerClaseRellenoUmbral(
                    meteo.nubesTotal,
                    30,
                    65
                  )}`}
                  style={{ width: `${Math.min(100, Math.max(0, meteo.nubesTotal))}%` }}
                />
              </div>
            </div>

            <div className="superficie-elevada borde-fino p-3 rounded-xl space-y-2 transition-colors duration-200 motion-reduce:transition-none">
              <div className="flex items-center justify-between gap-1.5">
                <span className="etiqueta-telemetria inline-flex items-center gap-1.5 text-[10px] text-[var(--texto-secundario)]">
                  <Droplets className="w-3.5 h-3.5 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
                  Humedad
                </span>
                <span className="dato-tabular font-bold text-sm text-[var(--texto-principal)]">
                  {meteo.humedad}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Humedad relativa"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={meteo.humedad}
                className="barra-telemetria w-full h-2"
              >
                <div
                  className={`barra-telemetria-relleno ${obtenerClaseRellenoUmbral(
                    meteo.humedad,
                    70,
                    85
                  )}`}
                  style={{ width: `${Math.min(100, Math.max(0, meteo.humedad))}%` }}
                />
              </div>
            </div>

            <div className="superficie-elevada borde-fino p-3 rounded-xl space-y-2 transition-colors duration-200 motion-reduce:transition-none">
              <div className="flex items-center justify-between gap-1.5">
                <span className="etiqueta-telemetria inline-flex items-center gap-1.5 text-[10px] text-[var(--texto-secundario)]">
                  <Wind className="w-3.5 h-3.5 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
                  Viento
                </span>
                <span className="dato-tabular font-bold text-sm text-[var(--texto-principal)]">
                  {meteo.vientoKmh} <span className="text-[10px] font-normal text-[var(--texto-secundario)]">km/h</span>
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Velocidad del viento"
                aria-valuemin={0}
                aria-valuemax={60}
                aria-valuenow={Math.min(60, Math.max(0, meteo.vientoKmh))}
                className="barra-telemetria w-full h-2"
              >
                <div
                  className={`barra-telemetria-relleno ${obtenerClaseRellenoUmbral(
                    meteo.vientoKmh,
                    20,
                    35
                  )}`}
                  style={{ width: `${porcentajeViento}%` }}
                />
              </div>
            </div>

            <div className="superficie-elevada borde-fino p-3 rounded-xl flex flex-col justify-between transition-colors duration-200 motion-reduce:transition-none">
              <span className="etiqueta-telemetria inline-flex items-center gap-1.5 text-[10px] text-[var(--texto-secundario)]">
                <Thermometer className="w-3.5 h-3.5 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
                Temp.
              </span>
              <div className="flex items-baseline justify-between gap-1 mt-1.5">
                <span className="dato-tabular font-bold text-base leading-none text-[var(--texto-principal)]">
                  {meteo.temperatura}°C
                </span>
                <span className="text-[10px] text-[var(--texto-secundario)]">Aire</span>
              </div>
            </div>
          </div>

          {/* Capas nubosas por altitud con barras segmentadas de telemetría */}
          <div className="space-y-2.5 text-xs font-mono pt-2.5 border-t border-[var(--borde-sutil)]">
            {[
              { etiqueta: 'Nubes bajas (< 3 km)', valor: meteo.nubesBajas },
              { etiqueta: 'Nubes medias (3-8 km)', valor: meteo.nubesMedias },
              { etiqueta: 'Nubes altas (> 8 km)', valor: meteo.nubesAltas },
            ].map((capa) => (
              <div key={capa.etiqueta} className="space-y-1.5">
                <div className="flex justify-between items-baseline text-[11px]">
                  <span className="text-[var(--texto-secundario)]">{capa.etiqueta}</span>
                  <span className="dato-tabular font-semibold text-[var(--texto-principal)]">
                    {capa.valor}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={capa.etiqueta}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={capa.valor}
                  className="barra-telemetria w-full h-2"
                >
                  <div
                    className={`barra-telemetria-relleno ${obtenerClaseRellenoUmbral(
                      capa.valor,
                      35,
                      70
                    )}`}
                    style={{ width: `${Math.min(100, Math.max(0, capa.valor))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {meteo.proximasHoras.length > 0 && (
            <div className="pt-3 border-t border-[var(--borde-sutil)] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                <span className="etiqueta-telemetria font-semibold text-[var(--texto-secundario)]">
                  Ventana de las próximas 12 h
                </span>
                <span className="text-[var(--texto-secundario)] opacity-80">Claridad · clic para saltar</span>
              </div>

              <div className="overflow-x-auto scroll-horizontal-tactil py-1.5 px-1 -mx-1">
                <div className="flex items-stretch gap-1.5 min-w-full w-max">
                  {meteo.proximasHoras.map((franja, indice) => {
                    const claridad = Math.min(100, Math.max(0, 100 - franja.nubesTotal));
                    const colorBarraFranja = obtenerColorBarraFranja(tema, franja.veredicto);
                    const etiquetaHoraCompacta = formatearEtiquetaHoraCompacta(franja.horaLocal);
                    const esHoraActual = indice === 0;
                    const claseFranjaActiva = esHoraActual
                      ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)]'
                      : 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]/65 hover:border-[var(--borde-activo)] hover:bg-[var(--superficie-elevada)]';

                    return (
                      <button
                        key={franja.fechaISO}
                        type="button"
                        onClick={() => {
                          const fecha = new Date(franja.fechaISO);
                          if (!Number.isNaN(fecha.getTime())) {
                            onSeleccionarHora(fecha);
                          }
                        }}
                        title={`${franja.horaLocal} · Claridad ${claridad}% (Nubes ${franja.nubesTotal}%) · Viento ${franja.vientoKmh} km/h · ${franja.veredicto} · ${franja.esNoche ? 'Noche' : 'Día'}`}
                        aria-label={`Ver cielo a las ${franja.horaLocal}, claridad ${claridad}%, ${franja.veredicto}, ${franja.esNoche ? 'noche' : 'día'}`}
                        className={`min-w-[44px] min-h-11 shrink-0 flex-1 flex flex-col items-center justify-center gap-1.5 py-2 px-1.5 rounded-xl border cursor-pointer transition-colors duration-200 motion-reduce:transition-none ${obtenerClaseFocoFranja(
                          tema
                        )} ${claseFranjaActiva}`}
                      >
                        <div className="w-2.5 h-11 rounded-full bg-[var(--barra-pista)] flex items-end overflow-hidden border border-[var(--borde-sutil)]">
                          <div
                            className={`w-full rounded-full transition-all duration-200 motion-reduce:transition-none ${colorBarraFranja}`}
                            style={{ height: `${claridad}%` }}
                          />
                        </div>
                        {franja.esNoche ? (
                          <Moon className="w-2.5 h-2.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                        ) : (
                          <Sun className="w-2.5 h-2.5 shrink-0 text-[var(--texto-secundario)] opacity-70" aria-hidden="true" />
                        )}
                        <span className="dato-tabular text-[11px] font-mono tabular-nums tracking-tight whitespace-nowrap leading-none text-[var(--texto-principal)]">
                          {etiquetaHoraCompacta}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {!cargando && aviso && (
        <p role="status" aria-live="polite" className="text-xs opacity-70 font-mono">
          {aviso}
        </p>
      )}
    </section>
  );
}

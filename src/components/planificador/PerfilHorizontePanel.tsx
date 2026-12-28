import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Mountain, RotateCcw, RotateCw } from 'lucide-react';
import type {
  IdPresetHorizonte,
  PerfilHorizonteLocal,
  ResumenPerfilHorizonte,
  TemaVisual,
} from '../../types/astronomy';
import {
  ALTITUD_MAXIMA_HORIZONTE_GRADOS,
  PRESETS_HORIZONTE_LOCAL,
  SECTORES_HORIZONTE_CARDINALES,
  interpolarAltitudHorizonte,
  obtenerMuestrasHorizonte,
} from '../../utils/astronomia/perfilHorizonte';

export interface PerfilHorizontePanelProps {
  perfilHorizonte: PerfilHorizonteLocal;
  resumenPerfilHorizonte: ResumenPerfilHorizonte;
  tema: TemaVisual;
  onAplicarPreset: (idPreset: Exclude<IdPresetHorizonte, 'personalizado'>) => void;
  onActualizarSector: (acimutGrados: number, altitudGrados: number) => void;
  onRotarPerfil: (desplazamientoGrados: number) => void;
  onRestablecer: () => void;
}

interface PaletaPolarSvg {
  fondo: string;
  discoCielo: string;
  anilloRejilla: string;
  ejesCardinales: string;
  obstruccionRelleno: string;
  obstruccionTrazo: string;
  bordeHorizonte: string;
  etiquetaCardinal: string;
  etiquetaAnillo: string;
  puntoCenit: string;
}

const PALETA_POLAR_POR_TEMA: Readonly<Record<TemaVisual, PaletaPolarSvg>> = {
  oscuro: {
    fondo: '#020617',
    discoCielo: '#081226',
    anilloRejilla: 'rgba(148, 163, 184, 0.24)',
    ejesCardinales: 'rgba(148, 163, 184, 0.18)',
    obstruccionRelleno: 'rgba(100, 116, 139, 0.44)',
    obstruccionTrazo: '#38bdf8',
    bordeHorizonte: 'rgba(56, 189, 248, 0.55)',
    etiquetaCardinal: '#cbd5e1',
    etiquetaAnillo: '#94a3b8',
    puntoCenit: '#38bdf8',
  },
  claro: {
    fondo: '#f8fafc',
    discoCielo: '#eff6ff',
    anilloRejilla: 'rgba(15, 23, 42, 0.16)',
    ejesCardinales: 'rgba(15, 23, 42, 0.12)',
    obstruccionRelleno: 'rgba(51, 65, 85, 0.26)',
    obstruccionTrazo: '#0284c7',
    bordeHorizonte: 'rgba(2, 132, 199, 0.55)',
    etiquetaCardinal: '#0f172a',
    etiquetaAnillo: '#475569',
    puntoCenit: '#0284c7',
  },
  // Blindaje estricto de visión nocturna: negro puro y únicamente espectro rojo
  rojo: {
    fondo: '#000000',
    discoCielo: '#000000',
    anilloRejilla: 'rgba(153, 27, 27, 0.55)',
    ejesCardinales: 'rgba(127, 29, 29, 0.45)',
    obstruccionRelleno: 'rgba(69, 10, 10, 0.82)',
    obstruccionTrazo: '#ef4444',
    bordeHorizonte: '#991b1b',
    etiquetaCardinal: '#ef4444',
    etiquetaAnillo: '#dc2626',
    puntoCenit: '#ef4444',
  },
};

const TAMANO_POLAR = 220;
const CENTRO_POLAR = TAMANO_POLAR / 2;
const RADIO_HORIZONTE_POLAR = 84;
const DEG_A_RAD = Math.PI / 180;

function obtenerClaseFoco(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';
}

function obtenerClaseChipPreset(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626] hover:border-[#dc2626] hover:text-[#ef4444]';
  }
  if (tema === 'claro') {
    return activo
      ? 'border-sky-600 bg-sky-600 text-white'
      : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100 hover:border-slate-400';
  }
  return activo
    ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-100'
    : 'border-slate-700 bg-slate-900/75 text-slate-300 hover:bg-slate-800 hover:border-slate-600';
}

function obtenerClaseBotonAccion(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a] hover:border-[#dc2626]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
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

function obtenerClaseAcento(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-[#ef4444]';
  if (tema === 'claro') return 'text-sky-700';
  return 'text-cyan-300';
}

function obtenerClaseTextoSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-[#dc2626]';
  if (tema === 'claro') return 'text-slate-600';
  return 'text-slate-400';
}

function obtenerClaseSlider(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-[#ef4444]';
  if (tema === 'claro') return 'text-sky-700';
  return 'text-cyan-400';
}

function proyectarPuntoPolar(acimutGrados: number, altitudGrados: number): { x: number; y: number } {
  const radio = RADIO_HORIZONTE_POLAR * ((90 - altitudGrados) / 90);
  const rad = acimutGrados * DEG_A_RAD;
  // Convención brújula/mapa polar: N arriba (0°), E derecha (90°), S abajo (180°), O izquierda (270°)
  return {
    x: CENTRO_POLAR + radio * Math.sin(rad),
    y: CENTRO_POLAR - radio * Math.cos(rad),
  };
}

/**
 * Panel interactivo de calibración del Perfil de Horizonte Local y ocultación real.
 * Ofrece presets curados, vista previa polar SVG en vivo, rotación circular ±45°,
 * ajuste fino por los 8 sectores cardinales (0°–75°) y avisos accesibles inline.
 */
export function PerfilHorizontePanel({
  perfilHorizonte,
  resumenPerfilHorizonte,
  tema,
  onAplicarPreset,
  onActualizarSector,
  onRotarPerfil,
  onRestablecer,
}: Readonly<PerfilHorizontePanelProps>) {
  const idBase = useId();
  const idTitulo = `${idBase}-titulo`;
  const [avisoInline, setAvisoInline] = useState<string | null>(null);
  const timeoutAvisoRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutAvisoRef.current !== null) {
        window.clearTimeout(timeoutAvisoRef.current);
      }
    };
  }, []);

  const mostrarAviso = useCallback((mensaje: string) => {
    setAvisoInline(mensaje);
    if (timeoutAvisoRef.current !== null) {
      window.clearTimeout(timeoutAvisoRef.current);
    }
    timeoutAvisoRef.current = window.setTimeout(() => {
      setAvisoInline(null);
      timeoutAvisoRef.current = null;
    }, 4500);
  }, []);

  const paleta = PALETA_POLAR_POR_TEMA[tema];
  const claseFoco = obtenerClaseFoco(tema);
  const claseAcento = obtenerClaseAcento(tema);
  const claseSecundario = obtenerClaseTextoSecundario(tema);

  const geometriaPolar = useMemo(() => {
    const muestras = obtenerMuestrasHorizonte(perfilHorizonte);
    const contornoInterior = muestras
      .map((m, idx) => {
        const pt = proyectarPuntoPolar(m.acimutGrados, m.altitudGrados);
        return `${idx === 0 ? 'M' : 'L'}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');
    const rutaContorno = contornoInterior ? `${contornoInterior} Z` : '';

    // Banda obstruida entre el círculo exterior (alt = 0°) y el perfil interior usando fillRule="evenodd"
    const r = RADIO_HORIZONTE_POLAR;
    const circuloExterior = `M ${CENTRO_POLAR - r},${CENTRO_POLAR} A ${r},${r} 0 1,0 ${
      CENTRO_POLAR + r
    },${CENTRO_POLAR} A ${r},${r} 0 1,0 ${CENTRO_POLAR - r},${CENTRO_POLAR} Z`;
    const rutaBandaObstruida =
      !resumenPerfilHorizonte.esDespejado && rutaContorno
        ? `${circuloExterior} ${rutaContorno}`
        : '';

    return { rutaContorno, rutaBandaObstruida };
  }, [perfilHorizonte, resumenPerfilHorizonte.esDespejado]);

  const descripcionAccesibleSvg = useMemo(() => {
    if (resumenPerfilHorizonte.esDespejado) {
      return 'Vista polar del horizonte local: despejado a 0° en todas las direcciones (0% del cielo obstruido).';
    }
    return `Vista polar del horizonte local: altura máxima ${resumenPerfilHorizonte.altitudMaximaGrados.toFixed(
      0
    )}°, media ${resumenPerfilHorizonte.altitudMediaGrados.toFixed(
      1
    )}°, ${resumenPerfilHorizonte.porcentajeCieloObstruido.toFixed(1)}% del cielo obstruido.`;
  }, [resumenPerfilHorizonte]);

  const manejarSeleccionPreset = (
    id: Exclude<IdPresetHorizonte, 'personalizado'>,
    nombre: string
  ) => {
    onAplicarPreset(id);
    mostrarAviso(`Perfil «${nombre}» aplicado al horizonte local.`);
  };

  const manejarRotar = (deltaGrados: number) => {
    onRotarPerfil(deltaGrados);
    const etiqueta = deltaGrados > 0 ? `+${deltaGrados}°` : `−${Math.abs(deltaGrados)}°`;
    mostrarAviso(`Perfil de horizonte rotado ${etiqueta}.`);
  };

  const manejarRestablecer = () => {
    onRestablecer();
    mostrarAviso('Horizonte local restablecido a 0° (despejado).');
  };

  return (
    <section
      aria-labelledby={idTitulo}
      data-panel-perfil-horizonte="true"
      className="space-y-4 min-w-0"
    >
      {/* Cabecera y resumen tabular */}
      <div
        className={`superficie-elevada rounded-2xl p-4 space-y-4 min-w-0 ${
          tema === 'rojo' ? 'bg-[#000000] border-[#991b1b] text-[#ef4444]' : ''
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 min-w-0">
          <div className="min-w-0 flex-1 space-y-1">
            <p className={`etiqueta-telemetria text-[10px] ${claseAcento}`}>
              Ocultación real · 8 sectores cardinales
            </p>
            <h3
              id={idTitulo}
              className="text-sm sm:text-base font-display font-bold tracking-tight flex items-center gap-2"
            >
              <Mountain className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Perfil de horizonte local</span>
            </h3>
            <p className={`text-xs leading-relaxed break-words ${claseSecundario}`}>
              Define edificios, balcones o montañas alrededor de tu punto de observación. Las curvas
              de altitud, el optimizador, las alertas de 7 noches y la Bóveda Celeste se adaptan al
              instante.
            </p>
          </div>
        </div>

        {/* Selector de presets */}
        <div className="space-y-1.5 min-w-0">
          <span className={`block etiqueta-telemetria text-[10px] ${claseSecundario}`}>
            Entorno predefinido
          </span>
          <div
            role="group"
            aria-label="Presets de perfil de horizonte local"
            className="flex flex-wrap items-center gap-2 min-w-0"
          >
            {PRESETS_HORIZONTE_LOCAL.map((preset) => {
              const activo = perfilHorizonte.idPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={activo}
                  title={preset.descripcion}
                  onClick={() => manejarSeleccionPreset(preset.id, preset.nombre)}
                  className={`min-h-11 min-w-0 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipPreset(
                    tema,
                    activo
                  )} ${claseFoco}`}
                >
                  {preset.nombre}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bloque central: vista polar SVG + telemetría + controles de orientación */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center min-w-0">
          <div className="sm:col-span-5 flex justify-center min-w-0">
            <svg
              viewBox={`0 0 ${TAMANO_POLAR} ${TAMANO_POLAR}`}
              role="img"
              aria-label={descripcionAccesibleSvg}
              data-vista-polar-horizonte="svg"
              className="w-48 h-48 sm:w-52 sm:h-52 max-w-full rounded-2xl border select-none"
              style={{
                backgroundColor: paleta.fondo,
                borderColor: paleta.bordeHorizonte,
              }}
            >
              {/* Fondo del cielo */}
              <circle
                cx={CENTRO_POLAR}
                cy={CENTRO_POLAR}
                r={RADIO_HORIZONTE_POLAR}
                fill={paleta.discoCielo}
              />

              {/* Banda obstruida por el horizonte local */}
              {geometriaPolar.rutaBandaObstruida && (
                <path
                  d={geometriaPolar.rutaBandaObstruida}
                  fill={paleta.obstruccionRelleno}
                  fillRule="evenodd"
                  data-banda-obstruccion-polar="true"
                />
              )}

              {/* Anillos de altitud 30° y 60° */}
              {[30, 60].map((altDeg) => {
                const rAnillo = RADIO_HORIZONTE_POLAR * ((90 - altDeg) / 90);
                return (
                  <g key={altDeg}>
                    <circle
                      cx={CENTRO_POLAR}
                      cy={CENTRO_POLAR}
                      r={rAnillo}
                      fill="none"
                      stroke={paleta.anilloRejilla}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <text
                      x={CENTRO_POLAR + 4}
                      y={CENTRO_POLAR - rAnillo + 10}
                      fontSize="9"
                      fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      fill={paleta.etiquetaAnillo}
                    >
                      {altDeg}°
                    </text>
                  </g>
                );
              })}

              {/* Ejes cardinales N–S y E–O */}
              <line
                x1={CENTRO_POLAR}
                y1={CENTRO_POLAR - RADIO_HORIZONTE_POLAR}
                x2={CENTRO_POLAR}
                y2={CENTRO_POLAR + RADIO_HORIZONTE_POLAR}
                stroke={paleta.ejesCardinales}
                strokeWidth={1}
              />
              <line
                x1={CENTRO_POLAR - RADIO_HORIZONTE_POLAR}
                y1={CENTRO_POLAR}
                x2={CENTRO_POLAR + RADIO_HORIZONTE_POLAR}
                y2={CENTRO_POLAR}
                stroke={paleta.ejesCardinales}
                strokeWidth={1}
              />

              {/* Anillo del horizonte astronómico 0° */}
              <circle
                cx={CENTRO_POLAR}
                cy={CENTRO_POLAR}
                r={RADIO_HORIZONTE_POLAR}
                fill="none"
                stroke={paleta.bordeHorizonte}
                strokeWidth={1.25}
              />

              {/* Contorno real del perfil local */}
              {!resumenPerfilHorizonte.esDespejado && geometriaPolar.rutaContorno && (
                <path
                  d={geometriaPolar.rutaContorno}
                  fill="none"
                  stroke={paleta.obstruccionTrazo}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  data-contorno-polar="true"
                />
              )}

              {/* Punto cenital (90°) */}
              <circle cx={CENTRO_POLAR} cy={CENTRO_POLAR} r={2} fill={paleta.puntoCenit} />

              {/* Etiquetas cardinales N 0°, E 90°, S 180°, O 270° */}
              <text
                x={CENTRO_POLAR}
                y={16}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={paleta.etiquetaCardinal}
              >
                N 0°
              </text>
              <text
                x={TAMANO_POLAR - 6}
                y={CENTRO_POLAR + 3.5}
                textAnchor="end"
                fontSize="10"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={paleta.etiquetaCardinal}
              >
                E
              </text>
              <text
                x={CENTRO_POLAR}
                y={TAMANO_POLAR - 8}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={paleta.etiquetaCardinal}
              >
                S 180°
              </text>
              <text
                x={6}
                y={CENTRO_POLAR + 3.5}
                textAnchor="start"
                fontSize="10"
                fontWeight="700"
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={paleta.etiquetaCardinal}
              >
                O
              </text>
            </svg>
          </div>

          <div className="sm:col-span-7 space-y-3 min-w-0">
            {/* Telemetría compacta tabular */}
            <div className="grid grid-cols-3 gap-2 min-w-0">
              <div
                className={`superficie-elevada rounded-xl p-2.5 min-w-0 ${
                  tema === 'rojo' ? 'bg-[#000000] border-[#7f1d1d]' : ''
                }`}
              >
                <span className={`block etiqueta-telemetria text-[9px] truncate ${claseSecundario}`}>
                  Alt. máx.
                </span>
                <span className="dato-tabular font-mono text-sm sm:text-base font-bold block mt-0.5">
                  {resumenPerfilHorizonte.altitudMaximaGrados.toFixed(0)}°
                </span>
              </div>

              <div
                className={`superficie-elevada rounded-xl p-2.5 min-w-0 ${
                  tema === 'rojo' ? 'bg-[#000000] border-[#7f1d1d]' : ''
                }`}
              >
                <span className={`block etiqueta-telemetria text-[9px] truncate ${claseSecundario}`}>
                  Media
                </span>
                <span className="dato-tabular font-mono text-sm sm:text-base font-bold block mt-0.5">
                  {resumenPerfilHorizonte.altitudMediaGrados.toFixed(1)}°
                </span>
              </div>

              <div
                className={`superficie-elevada rounded-xl p-2.5 min-w-0 ${
                  tema === 'rojo' ? 'bg-[#000000] border-[#7f1d1d]' : ''
                }`}
              >
                <span className={`block etiqueta-telemetria text-[9px] truncate ${claseSecundario}`}>
                  Obstruido
                </span>
                <span className="dato-tabular font-mono text-sm sm:text-base font-bold block mt-0.5">
                  {resumenPerfilHorizonte.porcentajeCieloObstruido.toFixed(1)}%
                </span>
              </div>
            </div>

            {/* Acciones rápidas de rotación y reinicio */}
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => manejarRotar(-45)}
                className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccion(
                  tema
                )} ${claseFoco}`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Girar −45°</span>
              </button>

              <button
                type="button"
                onClick={() => manejarRotar(45)}
                className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccion(
                  tema
                )} ${claseFoco}`}
              >
                <RotateCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Girar +45°</span>
              </button>

              <button
                type="button"
                onClick={manejarRestablecer}
                className={`min-h-11 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccion(
                  tema
                )} ${claseFoco}`}
              >
                <span>Restablecer 0°</span>
              </button>
            </div>

            {avisoInline && (
              <p
                role="status"
                aria-live="polite"
                className={`text-xs px-3 py-2 rounded-xl border break-words ${obtenerClaseAvisoStatus(
                  tema
                )}`}
              >
                {avisoInline}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 8 deslizadores de calibración por sector (0°–75°, paso 5°) */}
      <div
        className={`superficie-elevada rounded-2xl p-4 space-y-3 min-w-0 ${
          tema === 'rojo' ? 'bg-[#000000] border-[#991b1b] text-[#ef4444]' : ''
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <span className={`etiqueta-telemetria text-[10px] ${claseSecundario}`}>
            Ajuste fino por dirección (0°–{ALTITUD_MAXIMA_HORIZONTE_GRADOS}°)
          </span>
          <span className={`dato-tabular font-mono text-[11px] ${claseSecundario}`}>
            Paso 5° · Interpolación circular
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 min-w-0">
          {SECTORES_HORIZONTE_CARDINALES.map((sector) => {
            const idControl = `${idBase}-sector-${sector.acimutGrados}`;
            const valorActual = Math.round(
              interpolarAltitudHorizonte(sector.acimutGrados, perfilHorizonte)
            );
            return (
              <div key={sector.acimutGrados} className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                  <label
                    htmlFor={idControl}
                    className="font-medium truncate min-w-0 cursor-pointer"
                  >
                    <span className="font-mono font-bold">{sector.etiqueta}</span>{' '}
                    <span className={claseSecundario}>
                      ({sector.nombreCompleto} · {sector.acimutGrados}°)
                    </span>
                  </label>
                  <span className="dato-tabular font-mono font-bold shrink-0">
                    {valorActual}°
                  </span>
                </div>
                <input
                  id={idControl}
                  type="range"
                  min={0}
                  max={ALTITUD_MAXIMA_HORIZONTE_GRADOS}
                  step={5}
                  value={valorActual}
                  aria-valuetext={`${valorActual}°`}
                  onChange={(evento) =>
                    onActualizarSector(sector.acimutGrados, Number(evento.target.value))
                  }
                  className={`rango-hud min-h-11 w-full min-w-0 ${obtenerClaseSlider(tema)} ${claseFoco}`}
                />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

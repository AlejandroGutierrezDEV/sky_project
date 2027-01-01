import { useEffect, useId, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookText,
  Briefcase,
  Camera,
  Check,
  Columns2,
  Compass,
  Download,
  FileJson,
  FileText,
  Grid2x2,
  RotateCw,
  Search,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { obtenerUrlFotografiaAstro } from '../data/celestialDetails';
import { IDENTIDAD_MARCA } from '../data/marca';
import { obtenerCatalogoObjetivosTelescopio } from '../data/presetsTelescopio';
import {
  CATALOGO_SENSORES_ASTROFOTO,
  CONFIGURACION_OPTICA_A_DEFECTO,
  CONFIGURACION_OPTICA_B_DEFECTO,
  ETIQUETA_CATEGORIA_SENSOR,
  OPCIONES_FACTOR_FOCAL_ASTROFOTO,
  OPCIONES_OPTICA_ASTROFOTO,
  obtenerOpcionOpticaPorId,
  obtenerSensorAstrofotoPorId,
} from '../data/sensoresAstrofoto';
import { normalizarTextoBusqueda } from '../hooks/useBuscadorAstros';
import type {
  CategoriaObjetivoTelescopio,
  ConfiguracionEncuadreBoveda,
  ConfiguracionOpticaAstrofoto,
  EstadoViabilidadHorizonteAstrofoto,
  EvaluacionMuestreoSeeing,
  FactorToleranciaNPF,
  ModoSeguimientoAstrofoto,
  ObjetivoReferenciaTelescopio,
  ParametrosMosaicoAstrofoto,
  ResultadoCalculoAstrofoto,
  SensorAstrofotoPreset,
  TemaVisual,
} from '../types/astronomy';
import {
  PARAMETROS_MOSAICO_POR_DEFECTO,
  RANGOS_ASTROFOTO,
  calcularAstrofotografia,
  calcularPlanIntegracion,
  construirEtiquetaEquipoAstrofoto,
  descargarArchivoAstrofoto,
  evaluarObstruccionHorizonteAstrofoto,
  extraerVentanaUtilDeCurva,
  formatearEspacioDisco,
  formatearEtiquetaEstadoHorizonteAstrofoto,
  formatearEtiquetaMuestreo,
  generarResumenMarkdownAstrofoto,
  guardarEstadoAstrofoto,
  leerEstadoAstrofotoGuardado,
  normalizarRotacionGrados,
  obtenerDeclinacionObjetivoAstrofoto,
  obtenerTamanoAngularObjetivoArcmin,
} from '../utils/astronomia/astrofotografia';
import { calcularCurvaAltitudNocturna } from '../utils/astronomia/curvaAltitud';
import { construirSensorPresetDesdeCamaraMaletin } from '../utils/astronomia/maletinOptico';
import { sanitizarSegmentoNombreArchivo } from '../utils/descargaArchivo';
import { CONFIGURACION_NAVEGACION } from '../utils/navegacion';
import { ID_FILTRO_ROJO_ASTRONOMICO, MATRIZ_FILTRO_ROJO } from './CelestialPreview';
import { AyudaGlosario } from './ui/AyudaGlosario';
import { NumeroAnimado } from './ui/NumeroAnimado';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from './ui/PestanaDeslizante';
import { RejillaEscalonada } from './ui/RejillaEscalonada';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';

type ModoVistaAstrofoto = 'encuadre' | 'comparar';

const OPCIONES_MODO_VISTA: ReadonlyArray<OpcionPestanaDeslizante<ModoVistaAstrofoto>> = [
  { id: 'encuadre', etiqueta: 'Encuadre y mosaico', icono: <Square className="w-3.5 h-3.5" aria-hidden="true" /> },
  { id: 'comparar', etiqueta: 'Comparar A vs. B', icono: <Columns2 className="w-3.5 h-3.5" aria-hidden="true" /> },
];

const OPCIONES_SEGUIMIENTO: ReadonlyArray<OpcionPestanaDeslizante<ModoSeguimientoAstrofoto>> = [
  { id: 'montura_ecuatorial', etiqueta: 'Montura ecuatorial' },
  { id: 'tripode_sin_seguimiento', etiqueta: 'Trípode (NPF)' },
];

const CATEGORIAS_OBJETIVO: ReadonlyArray<{
  id: CategoriaObjetivoTelescopio;
  etiqueta: string;
}> = [
  { id: 'todos', etiqueta: 'Todos' },
  { id: 'galaxias', etiqueta: 'Galaxias' },
  { id: 'nebulosas', etiqueta: 'Nebulosas' },
  { id: 'cumulos', etiqueta: 'Cúmulos' },
  { id: 'sistema_solar', etiqueta: 'Sist. Solar' },
];

const SUBEXPOSICIONES_ECUATORIALES: readonly (number | null)[] = [null, 30, 60, 120, 180, 300];
const CONTADORES_PANEL: readonly (1 | 2 | 3)[] = [1, 2, 3];
const SECCION_CIELO_ID = CONFIGURACION_NAVEGACION[0]?.id ?? 'cielo';
const SECCION_GUIA_ID =
  CONFIGURACION_NAVEGACION.find((seccion) => seccion.id === 'guia')?.id ?? 'guia';

function obtenerClaseOptionSelect(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#000000] text-[#ef4444]';
  if (tema === 'claro') return 'bg-slate-50 text-slate-900';
  return 'bg-slate-950 text-slate-100';
}

function obtenerClaseBotonPildora(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    if (activo) {
      return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] font-semibold';
    }
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]/70';
  }
  if (activo) {
    if (tema === 'claro') {
      return 'border-sky-700 bg-sky-700 text-white font-semibold';
    }
    return 'border-cyan-400/75 bg-cyan-500/20 text-cyan-100 font-semibold';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100';
  }
  return 'border-slate-700/80 bg-slate-900/60 text-slate-300 hover:bg-slate-800/80 hover:text-slate-100';
}

function obtenerClaseBotonAccionPrimaria(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] hover:bg-[#7f1d1d]/60';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-sky-400/70 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30';
}

function obtenerClaseBotonAccionSecundaria(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700/90 bg-slate-900/70 text-slate-100 hover:bg-slate-800/85 hover:border-sky-400/50';
}

function obtenerClaseInsigniaMuestreo(
  tema: TemaVisual,
  evaluacion: EvaluacionMuestreoSeeing
): string {
  if (tema === 'rojo') {
    if (evaluacion === 'optimo') {
      return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    }
    return 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (evaluacion === 'optimo') {
    return tema === 'claro'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
  }
  return tema === 'claro'
    ? 'border-amber-300 bg-amber-50 text-amber-900'
    : 'border-amber-400/45 bg-amber-500/15 text-amber-200';
}

function obtenerClaseInsigniaHorizonte(
  tema: TemaVisual,
  estado: EstadoViabilidadHorizonteAstrofoto
): string {
  if (tema === 'rojo') {
    if (estado === 'despejado') {
      return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
    }
    if (estado === 'parcial_horizonte') {
      return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    }
    return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] font-semibold';
  }
  if (estado === 'despejado') {
    return tema === 'claro'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200';
  }
  if (estado === 'parcial_horizonte') {
    return tema === 'claro'
      ? 'border-amber-300 bg-amber-50 text-amber-950'
      : 'border-amber-400/45 bg-amber-500/15 text-amber-200';
  }
  return tema === 'claro'
    ? 'border-rose-300 bg-rose-50 text-rose-900'
    : 'border-rose-400/45 bg-rose-500/15 text-rose-200';
}

function obtenerClaseAvisoInline(tema: TemaVisual, esAlerta = false): string {
  if (tema === 'rojo') {
    return esAlerta
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (esAlerta) {
    return tema === 'claro'
      ? 'border-amber-300 bg-amber-50 text-amber-950'
      : 'border-amber-400/45 bg-amber-500/12 text-amber-200';
  }
  return tema === 'claro'
    ? 'border-sky-300 bg-sky-50 text-sky-900'
    : 'border-sky-400/40 bg-sky-500/12 text-sky-100';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] placeholder:text-[#991b1b]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400';
  }
  return 'border-slate-700/80 bg-slate-950/80 text-slate-100 placeholder:text-slate-500';
}

interface PaletaVisorAstrofoto {
  fondo: string;
  rejilla: string;
  ejes: string;
  astroHalo: string;
  astroNucleo: string;
  panelRelleno: string;
  panelBorde: string;
  panelEsquina: string;
  etiqueta: string;
  etiquetaSecundaria: string;
}

function obtenerPaletaVisorAstrofoto(tema: TemaVisual): PaletaVisorAstrofoto {
  if (tema === 'rojo') {
    return {
      fondo: '#000000',
      rejilla: '#450a0a',
      ejes: '#7f1d1d',
      astroHalo: '#7f1d1d',
      astroNucleo: '#ef4444',
      panelRelleno: 'rgba(153, 27, 27, 0.16)',
      panelBorde: '#ef4444',
      panelEsquina: '#ef4444',
      etiqueta: '#ef4444',
      etiquetaSecundaria: '#dc2626',
    };
  }
  if (tema === 'claro') {
    return {
      fondo: '#0f172a',
      rejilla: 'rgba(148, 163, 184, 0.18)',
      ejes: 'rgba(56, 189, 248, 0.35)',
      astroHalo: 'rgba(125, 211, 252, 0.35)',
      astroNucleo: '#e0f2fe',
      panelRelleno: 'rgba(56, 189, 248, 0.14)',
      panelBorde: '#38bdf8',
      panelEsquina: '#bae6fd',
      etiqueta: '#e0f2fe',
      etiquetaSecundaria: '#94a3b8',
    };
  }
  return {
    fondo: '#020617',
    rejilla: 'rgba(148, 163, 184, 0.16)',
    ejes: 'rgba(56, 189, 248, 0.3)',
    astroHalo: 'rgba(56, 189, 248, 0.3)',
    astroNucleo: '#f8fafc',
    panelRelleno: 'rgba(56, 189, 248, 0.13)',
    panelBorde: '#38bdf8',
    panelEsquina: '#e0f2fe',
    etiqueta: '#bae6fd',
    etiquetaSecundaria: '#94a3b8',
  };
}

interface VisorEncuadreAstrofotoProps {
  titulo: string;
  objetivo: ObjetivoReferenciaTelescopio;
  resultado: ResultadoCalculoAstrofoto;
  mosaico: ParametrosMosaicoAstrofoto;
  tema: TemaVisual;
  ejeMayorArcmin: number;
  ejeMenorArcmin: number;
  urlFoto: string | null;
  etiquetaEquipo: string;
}

const TAMANO_SVG_VISOR = 320;
const CENTRO_SVG_VISOR = TAMANO_SVG_VISOR / 2;

function formatearCampoCompacto(grados: number): string {
  if (!Number.isFinite(grados) || grados <= 0) return '0°';
  if (grados < 1) {
    return `${(grados * 60).toFixed(1)}'`;
  }
  return `${grados.toFixed(2)}°`;
}

function VisorEncuadreAstrofoto({
  titulo,
  objetivo,
  resultado,
  mosaico,
  tema,
  ejeMayorArcmin,
  ejeMenorArcmin,
  urlFoto,
  etiquetaEquipo,
}: Readonly<VisorEncuadreAstrofotoProps>) {
  const [urlFotoConError, setUrlFotoConError] = useState<string | null>(null);
  const paleta = obtenerPaletaVisorAstrofoto(tema);

  const ejeMayorDeg = Math.max(0.01, ejeMayorArcmin / 60);
  const ejeMenorDeg = Math.max(0.01, ejeMenorArcmin / 60);
  const campoVisorDeg = Math.max(
    resultado.fovTotalAnchoDeg * 1.38,
    resultado.fovTotalAltoDeg * 1.38,
    Math.min(ejeMayorDeg * 1.25, Math.max(resultado.fovTotalAnchoDeg, resultado.fovTotalAltoDeg) * 2.4),
    0.15
  );
  const pxPorGrado = (TAMANO_SVG_VISOR * 0.86) / campoVisorDeg;

  const anchoAstroPx = Math.max(12, Math.min(TAMANO_SVG_VISOR * 0.92, ejeMayorDeg * pxPorGrado));
  const altoAstroPx = Math.max(12, Math.min(TAMANO_SVG_VISOR * 0.92, ejeMenorDeg * pxPorGrado));
  const tamanoFotoPx = Math.max(26, Math.min(TAMANO_SVG_VISOR * 0.92, ejeMayorDeg * pxPorGrado));
  const fotoDisponible = Boolean(urlFoto) && urlFotoConError !== urlFoto;

  const barraEscalaDeg = campoVisorDeg * 0.25;
  const barraEscalaPx = barraEscalaDeg * pxPorGrado;
  const esMosaico = mosaico.panelesX > 1 || mosaico.panelesY > 1;
  const esTemaRojo = tema === 'rojo';
  const claseHudTema =
    tema === 'rojo' ? 'hud-rojo' : tema === 'claro' ? 'hud-claro' : 'hud-oscuro';

  // Escala angular graduada para los bordes superior (horizontal) e izquierdo (vertical)
  const pasoAngularDeg = campoVisorDeg * 0.25;
  const pasoAngularPx = pasoAngularDeg * pxPorGrado;
  const fraccionesEscala = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5];

  return (
    <div
      className={`lienzo-encuadre-astrofoto superficie-hud hud-esquinas ${claseHudTema} p-3 flex flex-col gap-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[9px] text-[var(--acento-texto)]">
            Visor de encuadre · Escala angular
          </p>
          <p className="font-display font-semibold text-[var(--texto-principal)] truncate">
            {titulo}
          </p>
          <p className="text-[11px] text-[var(--texto-secundario)] truncate">
            {etiquetaEquipo}
          </p>
        </div>
        <span className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)] shrink-0 whitespace-nowrap">
          FOV {formatearCampoCompacto(resultado.fovTotalAnchoDeg)} ×{' '}
          {formatearCampoCompacto(resultado.fovTotalAltoDeg)}
        </span>
      </div>

      <div
        className="relative w-full aspect-square max-w-[360px] mx-auto rounded-xl overflow-hidden border"
        style={{
          backgroundColor: paleta.fondo,
          borderColor: esTemaRojo ? '#991b1b' : 'var(--borde-hud)',
        }}
      >
        {/* Fotografía local real offline escalada al tamaño angular del astro */}
        {fotoDisponible && urlFoto && (
          <img
            src={urlFoto}
            alt={`Referencia fotográfica de ${objetivo.nombre}`}
            draggable={false}
            onError={() => setUrlFotoConError(urlFoto)}
            style={{
              width: `${(tamanoFotoPx / TAMANO_SVG_VISOR) * 100}%`,
              height: `${(tamanoFotoPx / TAMANO_SVG_VISOR) * 100}%`,
              filter: esTemaRojo ? `url(#${ID_FILTRO_ROJO_ASTRONOMICO})` : undefined,
            }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 object-contain pointer-events-none select-none opacity-90"
          />
        )}

        <svg
          viewBox={`0 0 ${TAMANO_SVG_VISOR} ${TAMANO_SVG_VISOR}`}
          role="img"
          aria-label={`Previsualización de encuadre ${mosaico.panelesX} por ${mosaico.panelesY} sobre ${objetivo.nombre} con rotación ${Math.round(
            mosaico.rotacionGrados
          )} grados`}
          className="relative z-10 w-full h-full block"
        >
          {/* Cuadrícula angular de referencia y reglas graduadas 1px en los bordes */}
          <g aria-hidden="true" data-escala-angular-visor="true">
            <g stroke={paleta.rejilla} strokeWidth="0.8">
              <line
                x1={CENTRO_SVG_VISOR}
                y1={18}
                x2={CENTRO_SVG_VISOR}
                y2={TAMANO_SVG_VISOR - 22}
                strokeDasharray="3 4"
              />
              <line
                x1={18}
                y1={CENTRO_SVG_VISOR}
                x2={TAMANO_SVG_VISOR - 14}
                y2={CENTRO_SVG_VISOR}
                strokeDasharray="3 4"
              />
              <circle cx={CENTRO_SVG_VISOR} cy={CENTRO_SVG_VISOR} r={TAMANO_SVG_VISOR * 0.22} fill="none" />
              <circle cx={CENTRO_SVG_VISOR} cy={CENTRO_SVG_VISOR} r={TAMANO_SVG_VISOR * 0.42} fill="none" />
            </g>

            {/* Regla angular superior (eje horizontal en arcmin / °) */}
            <line
              x1={18}
              y1={6}
              x2={TAMANO_SVG_VISOR - 14}
              y2={6}
              stroke={paleta.rejilla}
              strokeWidth="1"
            />
            {fraccionesEscala.map((fraccion) => {
              const xMarca = CENTRO_SVG_VISOR + fraccion * pasoAngularPx;
              if (xMarca < 20 || xMarca > TAMANO_SVG_VISOR - 16) return null;
              const esMayor = Number.isInteger(fraccion);
              const valorAbsDeg = Math.abs(fraccion * pasoAngularDeg);
              const textoMarca =
                fraccion === 0
                  ? '0'
                  : `${fraccion > 0 ? '+' : '−'}${formatearCampoCompacto(valorAbsDeg)}`;
              return (
                <g key={`escala-h-${fraccion}`}>
                  <line
                    x1={xMarca}
                    y1={6}
                    x2={xMarca}
                    y2={esMayor ? 12 : 9.5}
                    stroke={esMayor ? paleta.ejes : paleta.rejilla}
                    strokeWidth="1"
                  />
                  {esMayor && (
                    <text
                      x={xMarca}
                      y={21}
                      textAnchor="middle"
                      fill={paleta.etiquetaSecundaria}
                      fontSize="7.5"
                      fontFamily="var(--font-mono)"
                    >
                      {textoMarca}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Regla angular lateral izquierda (eje vertical en arcmin / °) */}
            <line
              x1={6}
              y1={18}
              x2={6}
              y2={TAMANO_SVG_VISOR - 26}
              stroke={paleta.rejilla}
              strokeWidth="1"
            />
            {fraccionesEscala.map((fraccion) => {
              const yMarca = CENTRO_SVG_VISOR + fraccion * pasoAngularPx;
              if (yMarca < 22 || yMarca > TAMANO_SVG_VISOR - 30) return null;
              const esMayor = Number.isInteger(fraccion);
              const valorAbsDeg = Math.abs(fraccion * pasoAngularDeg);
              const textoMarca =
                fraccion === 0
                  ? '0'
                  : `${fraccion < 0 ? '+' : '−'}${formatearCampoCompacto(valorAbsDeg)}`;
              return (
                <g key={`escala-v-${fraccion}`}>
                  <line
                    x1={6}
                    y1={yMarca}
                    x2={esMayor ? 12 : 9.5}
                    y2={yMarca}
                    stroke={esMayor ? paleta.ejes : paleta.rejilla}
                    strokeWidth="1"
                  />
                  {esMayor && fraccion !== 0 && (
                    <text
                      x={14}
                      y={yMarca + 2.5}
                      textAnchor="start"
                      fill={paleta.etiquetaSecundaria}
                      fontSize="7.5"
                      fontFamily="var(--font-mono)"
                    >
                      {textoMarca}
                    </text>
                  )}
                </g>
              );
            })}
          </g>

          {/* Respaldo vectorial angular calibrado cuando el objeto carece de foto o falla carga */}
          {!fotoDisponible && (
            <g data-fallback-astrofoto="true">
              {objetivo.categoria === 'galaxias' ? (
                <g transform={`rotate(-28 ${CENTRO_SVG_VISOR} ${CENTRO_SVG_VISOR})`}>
                  <ellipse
                    cx={CENTRO_SVG_VISOR}
                    cy={CENTRO_SVG_VISOR}
                    rx={anchoAstroPx / 2}
                    ry={Math.max(6, altoAstroPx / 2)}
                    fill={paleta.astroHalo}
                    opacity="0.45"
                  />
                  <ellipse
                    cx={CENTRO_SVG_VISOR}
                    cy={CENTRO_SVG_VISOR}
                    rx={Math.max(4, anchoAstroPx * 0.18)}
                    ry={Math.max(3, altoAstroPx * 0.2)}
                    fill={paleta.astroNucleo}
                    opacity="0.85"
                  />
                </g>
              ) : objetivo.categoria === 'nebulosas' ? (
                <g>
                  <ellipse
                    cx={CENTRO_SVG_VISOR}
                    cy={CENTRO_SVG_VISOR}
                    rx={anchoAstroPx / 2}
                    ry={altoAstroPx / 2}
                    fill={paleta.astroHalo}
                    opacity="0.4"
                  />
                  <circle
                    cx={CENTRO_SVG_VISOR - anchoAstroPx * 0.12}
                    cy={CENTRO_SVG_VISOR + altoAstroPx * 0.08}
                    r={Math.max(5, altoAstroPx * 0.24)}
                    fill={paleta.astroNucleo}
                    opacity="0.55"
                  />
                </g>
              ) : (
                <g>
                  <circle
                    cx={CENTRO_SVG_VISOR}
                    cy={CENTRO_SVG_VISOR}
                    r={Math.max(6, anchoAstroPx / 2)}
                    fill={paleta.astroHalo}
                    opacity="0.38"
                    stroke={paleta.astroNucleo}
                    strokeWidth="0.9"
                    strokeDasharray={objetivo.categoria === 'cumulos' ? '2 2' : undefined}
                  />
                  <circle
                    cx={CENTRO_SVG_VISOR}
                    cy={CENTRO_SVG_VISOR}
                    r={2.4}
                    fill={paleta.astroNucleo}
                  />
                </g>
              )}
            </g>
          )}

          {/* Retícula de sensor / mosaico rotada alrededor del centro */}
          <g
            data-mosaico-paneles={resultado.paneles.length}
            transform={`rotate(${mosaico.rotacionGrados.toFixed(1)} ${CENTRO_SVG_VISOR} ${CENTRO_SVG_VISOR})`}
          >
            {resultado.paneles.map((panel) => {
              const w = Math.max(8, panel.anchoDeg * pxPorGrado);
              const h = Math.max(8, panel.altoDeg * pxPorGrado);
              const x = CENTRO_SVG_VISOR + panel.desplazamientoXDeg * pxPorGrado - w / 2;
              const y = CENTRO_SVG_VISOR + panel.desplazamientoYDeg * pxPorGrado - h / 2;
              const esquina = Math.min(8, w * 0.2, h * 0.2);

              return (
                <g key={panel.idPanel}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={paleta.panelRelleno}
                    stroke={paleta.panelBorde}
                    strokeWidth={esMosaico ? 1.15 : 1.5}
                  />
                  {/* Marcas de esquina para precisión editorial */}
                  <path
                    d={`M ${x} ${y + esquina} L ${x} ${y} L ${x + esquina} ${y} M ${x + w - esquina} ${y} L ${x + w} ${y} L ${x + w} ${y + esquina} M ${x + w} ${y + h - esquina} L ${x + w} ${y + h} L ${x + w - esquina} ${y + h} M ${x + esquina} ${y + h} L ${x} ${y + h} L ${x} ${y + h - esquina}`}
                    fill="none"
                    stroke={paleta.panelEsquina}
                    strokeWidth={1.7}
                  />
                  {esMosaico && w >= 28 && h >= 18 && (
                    <text
                      x={x + w / 2}
                      y={y + h / 2 + 3.5}
                      textAnchor="middle"
                      fill={paleta.etiqueta}
                      fontSize="9"
                      fontFamily="ui-monospace, SFMono-Regular, monospace"
                      fontWeight="600"
                    >
                      {panel.idPanel}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Marca de centro y orientación superior del sensor */}
            <line
              x1={CENTRO_SVG_VISOR - 5}
              y1={CENTRO_SVG_VISOR}
              x2={CENTRO_SVG_VISOR + 5}
              y2={CENTRO_SVG_VISOR}
              stroke={paleta.panelEsquina}
              strokeWidth="1.2"
            />
            <line
              x1={CENTRO_SVG_VISOR}
              y1={CENTRO_SVG_VISOR - 5}
              x2={CENTRO_SVG_VISOR}
              y2={CENTRO_SVG_VISOR + 5}
              stroke={paleta.panelEsquina}
              strokeWidth="1.2"
            />
          </g>

          {/* Barra de escala angular calibrada */}
          <g>
            <line
              x1={16}
              y1={TAMANO_SVG_VISOR - 16}
              x2={16 + barraEscalaPx}
              y2={TAMANO_SVG_VISOR - 16}
              stroke={paleta.etiqueta}
              strokeWidth="1.5"
            />
            <line x1={16} y1={TAMANO_SVG_VISOR - 20} x2={16} y2={TAMANO_SVG_VISOR - 12} stroke={paleta.etiqueta} strokeWidth="1.5" />
            <line
              x1={16 + barraEscalaPx}
              y1={TAMANO_SVG_VISOR - 20}
              x2={16 + barraEscalaPx}
              y2={TAMANO_SVG_VISOR - 12}
              stroke={paleta.etiqueta}
              strokeWidth="1.5"
            />
            <text
              x={16}
              y={TAMANO_SVG_VISOR - 24}
              fill={paleta.etiqueta}
              fontSize="10"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
              fontWeight="600"
            >
              {formatearCampoCompacto(barraEscalaDeg)}
            </text>
            <text
              x={TAMANO_SVG_VISOR - 14}
              y={TAMANO_SVG_VISOR - 14}
              textAnchor="end"
              fill={paleta.etiquetaSecundaria}
              fontSize="9.5"
              fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
              PA {Math.round(mosaico.rotacionGrados)}° · {mosaico.panelesX}×{mosaico.panelesY}
            </text>
          </g>
        </svg>
      </div>
    </div>
  );
}

interface SelectorTrenOpticoProps {
  prefijoId: string;
  titulo: string;
  config: ConfiguracionOpticaAstrofoto;
  onChange: (nueva: ConfiguracionOpticaAstrofoto) => void;
  tema: TemaVisual;
  compacto?: boolean;
}

function SelectorTrenOptico({
  prefijoId,
  titulo,
  config,
  onChange,
  tema,
  compacto = false,
}: Readonly<SelectorTrenOpticoProps>) {
  const sensorActual = obtenerSensorAstrofotoPorId(config.sensorId);
  const claseInput = obtenerClaseInput(tema);
  const claseOption = obtenerClaseOptionSelect(tema);

  const manejarCambioTubo = (nuevoTuboId: string) => {
    const opcion = obtenerOpcionOpticaPorId(nuevoTuboId);
    if (!opcion) return;
    onChange({
      ...config,
      tuboId: opcion.id,
      distanciaFocalMm: opcion.distanciaFocalMm,
      aperturaMm: opcion.aperturaMm,
      numeroFManual: opcion.numeroFManual,
    });
  };

  const manejarNumero = (
    campo: 'distanciaFocalMm' | 'aperturaMm',
    valorTexto: string
  ) => {
    const numero = Number(valorTexto);
    if (!Number.isFinite(numero)) return;
    onChange({
      ...config,
      tuboId: 'personalizado',
      [campo]: numero,
      numeroFManual: undefined,
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-xs font-semibold uppercase tracking-wider text-[var(--texto-secundario)]">
          {titulo}
        </h3>
        <span className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)]">
          {Math.round(config.distanciaFocalMm * config.factorFocal)} mm ·{' '}
          {ETIQUETA_CATEGORIA_SENSOR[sensorActual.categoria]}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label htmlFor={`${prefijoId}-tubo`} className="block space-y-1 text-xs min-w-0">
          <span className="text-[11px] text-[var(--texto-secundario)]">Tubo / Objetivo</span>
          <select
            id={`${prefijoId}-tubo`}
            value={
              OPCIONES_OPTICA_ASTROFOTO.some((o) => o.id === config.tuboId)
                ? config.tuboId
                : 'personalizado'
            }
            onChange={(e) => manejarCambioTubo(e.target.value)}
            className={`foco-editorial w-full min-w-0 min-h-11 px-2.5 rounded-xl border text-xs ${claseInput}`}
          >
            <optgroup label="Telescopios (SSOT)">
              {OPCIONES_OPTICA_ASTROFOTO.filter((o) => o.categoria === 'telescopio').map((o) => (
                <option key={o.id} value={o.id} className={claseOption}>
                  {o.nombre} ({o.distanciaFocalMm} mm)
                </option>
              ))}
            </optgroup>
            <optgroup label="Objetivos fotográficos">
              {OPCIONES_OPTICA_ASTROFOTO.filter((o) => o.categoria === 'objetivo').map((o) => (
                <option key={o.id} value={o.id} className={claseOption}>
                  {o.nombre}
                </option>
              ))}
            </optgroup>
            {config.tuboId === 'personalizado' && (
              <option value="personalizado" className={claseOption}>
                Personalizado ({Math.round(config.distanciaFocalMm)} mm)
              </option>
            )}
          </select>
        </label>

        <label htmlFor={`${prefijoId}-sensor`} className="block space-y-1 text-xs min-w-0">
          <span className="text-[11px] text-[var(--texto-secundario)]">Cámara / Sensor</span>
          <select
            id={`${prefijoId}-sensor`}
            value={config.sensorId}
            onChange={(e) => onChange({ ...config, sensorId: e.target.value })}
            className={`foco-editorial w-full min-w-0 min-h-11 px-2.5 rounded-xl border text-xs ${claseInput}`}
          >
            {CATALOGO_SENSORES_ASTROFOTO.map((s) => (
              <option key={s.id} value={s.id} className={claseOption}>
                {s.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!compacto && (
        <div className="grid grid-cols-2 gap-2.5">
          <label htmlFor={`${prefijoId}-focal`} className="block space-y-1 text-xs">
            <span className="text-[11px] text-[var(--texto-secundario)]">Focal nativa (mm)</span>
            <input
              id={`${prefijoId}-focal`}
              type="number"
              min={RANGOS_ASTROFOTO.distanciaFocalMm.min}
              max={RANGOS_ASTROFOTO.distanciaFocalMm.max}
              step={1}
              value={Math.round(config.distanciaFocalMm)}
              onChange={(e) => manejarNumero('distanciaFocalMm', e.target.value)}
              className={`foco-editorial dato-tabular w-full min-h-11 px-2.5 rounded-xl border font-mono text-xs ${claseInput}`}
            />
          </label>

          <label htmlFor={`${prefijoId}-apertura`} className="block space-y-1 text-xs">
            <span className="text-[11px] text-[var(--texto-secundario)]">Apertura (mm)</span>
            <input
              id={`${prefijoId}-apertura`}
              type="number"
              min={RANGOS_ASTROFOTO.aperturaMm.min}
              max={RANGOS_ASTROFOTO.aperturaMm.max}
              step={1}
              value={Number(config.aperturaMm.toFixed(1))}
              onChange={(e) => manejarNumero('aperturaMm', e.target.value)}
              className={`foco-editorial dato-tabular w-full min-h-11 px-2.5 rounded-xl border font-mono text-xs ${claseInput}`}
            />
          </label>
        </div>
      )}

      <div className="space-y-1.5">
        <span className="block text-[11px] text-[var(--texto-secundario)]">
          Reductor / Multiplicador focal
        </span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Factor focal de ${titulo}`}>
          {OPCIONES_FACTOR_FOCAL_ASTROFOTO.map((opcion) => {
            const activo = Math.abs(config.factorFocal - opcion.valor) < 0.015;
            return (
              <button
                key={opcion.valor}
                type="button"
                aria-pressed={activo}
                title={opcion.descripcion}
                onClick={() => onChange({ ...config, factorFocal: opcion.valor })}
                className={`foco-editorial dato-tabular min-h-11 px-2.5 rounded-xl border font-mono text-xs whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                  tema,
                  activo
                )}`}
              >
                {opcion.etiqueta}
              </button>
            );
          })}
        </div>
      </div>

      <p className="dato-tabular text-[11px] text-[var(--texto-secundario)] leading-snug">
        {sensorActual.anchoMm}×{sensorActual.altoMm} mm · {sensorActual.resolucionX}×
        {sensorActual.resolucionY} px · {sensorActual.tamanoPixelUm} µm ·{' '}
        {sensorActual.esMonocromo ? 'Monocromo' : 'Color'} ({sensorActual.bitsProfundidad} bits)
      </p>
    </div>
  );
}

/**
 * Estudio de Astrofotografía (Regla NPF, Mosaicos, Plan de Integración Nocturna,
 * Comparativa A vs. B y Proyección en Vivo de Retícula sobre la Bóveda Celeste).
 */
export function EstudioAstrofotografia() {
  const {
    tema,
    ubicacion,
    coordenadasEstables,
    bortleActual,
    claveDiaCivil,
    fechaMediodiaCivil,
    lunarData,
    datosLunares,
    astroSeleccionado,
    encuadreBoveda,
    setEncuadreBoveda,
    limpiarEncuadreBoveda,
    perfilHorizonte,
    resumenPerfilHorizonte,
    resumenTrenOpticoActivo,
    irACieloConAstro,
    irASimuladorTelescopio,
    setSeccionActiva,
    abrirCuadernoConContexto,
  } = useObservatorio();

  const prefijoId = useId();
  const catalogoObjetivos = useMemo(() => obtenerCatalogoObjetivosTelescopio(), []);

  const estadoInicial = useMemo(() => leerEstadoAstrofotoGuardado(), []);

  const [configA, setConfigA] = useState<ConfiguracionOpticaAstrofoto>(
    () => estadoInicial?.configA ?? CONFIGURACION_OPTICA_A_DEFECTO
  );
  const [configB, setConfigB] = useState<ConfiguracionOpticaAstrofoto>(
    CONFIGURACION_OPTICA_B_DEFECTO
  );
  const [mosaico, setMosaico] = useState<ParametrosMosaicoAstrofoto>(
    () => estadoInicial?.mosaico ?? PARAMETROS_MOSAICO_POR_DEFECTO
  );
  const [seeingArcsec, setSeeingArcsec] = useState<number>(
    () => estadoInicial?.seeingArcsec ?? 2.5
  );
  const [factorToleranciaNpf, setFactorToleranciaNpf] = useState<FactorToleranciaNPF>(
    () => estadoInicial?.factorToleranciaNpf ?? 1
  );
  const [modoSeguimiento, setModoSeguimiento] = useState<ModoSeguimientoAstrofoto>(
    () => estadoInicial?.modoSeguimiento ?? 'montura_ecuatorial'
  );
  const [altitudMinimaDeg, setAltitudMinimaDeg] = useState<20 | 30>(
    () => estadoInicial?.altitudMinimaDeg ?? 20
  );
  const [subexposicionManualSeg, setSubexposicionManualSeg] = useState<number | null>(null);
  const [modoVista, setModoVista] = useState<ModoVistaAstrofoto>('encuadre');
  const [categoriaFiltro, setCategoriaFiltro] = useState<CategoriaObjetivoTelescopio>('todos');
  const [busquedaObjetivo, setBusquedaObjetivo] = useState('');
  const [avisoInline, setAvisoInline] = useState<string | null>(null);
  const [sensorMaletinOverride, setSensorMaletinOverride] =
    useState<SensorAstrofotoPreset | null>(null);

  const objetivoInicialId = useMemo(() => {
    if (
      astroSeleccionado &&
      astroSeleccionado.categoria !== 'constelacion' &&
      catalogoObjetivos.some(
        (o) => o.id.toLowerCase() === astroSeleccionado.id.toLowerCase()
      )
    ) {
      return (
        catalogoObjetivos.find(
          (o) => o.id.toLowerCase() === astroSeleccionado.id.toLowerCase()
        )?.id ?? 'M31'
      );
    }
    return 'M31';
  }, [astroSeleccionado, catalogoObjetivos]);

  const [objetivoManualId, setObjetivoManualId] = useState<string | null>(null);
  const objetivoActivoId = objetivoManualId ?? objetivoInicialId;

  const objetivoActivo = useMemo(
    () =>
      catalogoObjetivos.find((o) => o.id === objetivoActivoId) ??
      catalogoObjetivos.find((o) => o.id === 'M31') ??
      catalogoObjetivos[0],
    [catalogoObjetivos, objetivoActivoId]
  );

  const objetivosFiltrados = useMemo(() => {
    const consulta = normalizarTextoBusqueda(busquedaObjetivo);
    return catalogoObjetivos.filter((item) => {
      if (categoriaFiltro !== 'todos' && item.categoria !== categoriaFiltro) {
        return false;
      }
      if (!consulta) return true;
      const texto = normalizarTextoBusqueda(`${item.id} ${item.nombre} ${item.subtitulo}`);
      return texto.includes(consulta);
    });
  }, [catalogoObjetivos, categoriaFiltro, busquedaObjetivo]);

  // Persistencia defensiva en localStorage (`skyproject_astrofoto_v1`)
  useEffect(() => {
    guardarEstadoAstrofoto({
      configA,
      mosaico,
      seeingArcsec,
      factorToleranciaNpf,
      modoSeguimiento,
      altitudMinimaDeg,
    });
  }, [configA, mosaico, seeingArcsec, factorToleranciaNpf, modoSeguimiento, altitudMinimaDeg]);

  const sensorA: SensorAstrofotoPreset = useMemo(
    () => sensorMaletinOverride ?? obtenerSensorAstrofotoPorId(configA.sensorId),
    [sensorMaletinOverride, configA.sensorId]
  );
  const sensorB: SensorAstrofotoPreset = useMemo(
    () => obtenerSensorAstrofotoPorId(configB.sensorId),
    [configB.sensorId]
  );

  // Declinación y curva nocturna memoizadas estrictamente por día civil + ubicación + objetivo (nunca por reloj Time-Lapse)
  const declinacionDeg = useMemo(
    () =>
      obtenerDeclinacionObjetivoAstrofoto(
        objetivoActivo.id,
        fechaMediodiaCivil,
        coordenadasEstables
      ),
    [objetivoActivo.id, fechaMediodiaCivil, coordenadasEstables]
  );

  const curvaNocturnaDespejada = useMemo(
    () =>
      calcularCurvaAltitudNocturna({
        astroId: objetivoActivo.id,
        nombreAstro: objetivoActivo.nombre,
        categoria: objetivoActivo.categoria === 'sistema_solar' ? 'cuerpo' : 'messier',
        ubicacion: coordenadasEstables,
        claveDiaCivil,
      }),
    [
      objetivoActivo.id,
      objetivoActivo.nombre,
      objetivoActivo.categoria,
      coordenadasEstables,
      claveDiaCivil,
    ]
  );

  const curvaNocturnaObjetivo = useMemo(
    () =>
      resumenPerfilHorizonte.esDespejado
        ? curvaNocturnaDespejada
        : calcularCurvaAltitudNocturna({
            astroId: objetivoActivo.id,
            nombreAstro: objetivoActivo.nombre,
            categoria: objetivoActivo.categoria === 'sistema_solar' ? 'cuerpo' : 'messier',
            ubicacion: coordenadasEstables,
            claveDiaCivil,
            perfilHorizonte,
          }),
    [
      resumenPerfilHorizonte.esDespejado,
      curvaNocturnaDespejada,
      objetivoActivo.id,
      objetivoActivo.nombre,
      objetivoActivo.categoria,
      coordenadasEstables,
      claveDiaCivil,
      perfilHorizonte,
    ]
  );

  const ventanaUtil = useMemo(
    () => extraerVentanaUtilDeCurva(curvaNocturnaObjetivo, altitudMinimaDeg, perfilHorizonte),
    [curvaNocturnaObjetivo, altitudMinimaDeg, perfilHorizonte]
  );

  const resultadoA = useMemo(
    () =>
      calcularAstrofotografia(
        configA,
        mosaico,
        declinacionDeg,
        seeingArcsec,
        factorToleranciaNpf,
        sensorA
      ),
    [configA, mosaico, declinacionDeg, seeingArcsec, factorToleranciaNpf, sensorA]
  );

  const resumenHorizonte = useMemo(
    () =>
      evaluarObstruccionHorizonteAstrofoto(
        curvaNocturnaDespejada,
        curvaNocturnaObjetivo,
        perfilHorizonte,
        resultadoA.paneles.length,
        altitudMinimaDeg
      ),
    [
      curvaNocturnaDespejada,
      curvaNocturnaObjetivo,
      perfilHorizonte,
      resultadoA.paneles.length,
      altitudMinimaDeg,
    ]
  );

  const resultadoB = useMemo(
    () =>
      calcularAstrofotografia(
        configB,
        mosaico,
        declinacionDeg,
        seeingArcsec,
        factorToleranciaNpf,
        sensorB
      ),
    [configB, mosaico, declinacionDeg, seeingArcsec, factorToleranciaNpf, sensorB]
  );

  // Anclada a lunarData (fechaMediodiaCivil / claveDiaCivil) para no recalcular el plan cada segundo en Time-Lapse
  const iluminacionLunarPct = Math.round(
    lunarData && Number.isFinite(lunarData.illumination)
      ? Math.min(100, Math.max(0, lunarData.illumination))
      : (datosLunares.iluminacion ?? 0) * 100
  );

  const planIntegracion = useMemo(
    () =>
      calcularPlanIntegracion(resultadoA, {
        modoSeguimiento,
        altitudMinimaDeg,
        ventanaUtilMinutos: ventanaUtil.duracionMinutos,
        ventanaInicioLocalTexto: ventanaUtil.inicioLocalTexto,
        ventanaFinLocalTexto: ventanaUtil.finLocalTexto,
        bortle: bortleActual,
        iluminacionLunarPct,
        sensor: sensorA,
        subexposicionEcuatorialSeg:
          modoSeguimiento === 'montura_ecuatorial' && subexposicionManualSeg !== null
            ? subexposicionManualSeg
            : undefined,
        perfilHorizonte,
        resumenHorizonte,
      }),
    [
      resultadoA,
      modoSeguimiento,
      altitudMinimaDeg,
      ventanaUtil.duracionMinutos,
      ventanaUtil.inicioLocalTexto,
      ventanaUtil.finLocalTexto,
      bortleActual,
      iluminacionLunarPct,
      sensorA,
      subexposicionManualSeg,
      perfilHorizonte,
      resumenHorizonte,
    ]
  );

  const tamanoAngular = useMemo(
    () => obtenerTamanoAngularObjetivoArcmin(objetivoActivo.id),
    [objetivoActivo.id]
  );
  const urlFotoObjetivo = useMemo(
    () => obtenerUrlFotografiaAstro(objetivoActivo.id) ?? null,
    [objetivoActivo.id]
  );

  const etiquetaEquipoA = useMemo(
    () => construirEtiquetaEquipoAstrofoto(configA, sensorA),
    [configA, sensorA]
  );
  const etiquetaEquipoB = useMemo(
    () => construirEtiquetaEquipoAstrofoto(configB, sensorB),
    [configB, sensorB]
  );

  const timezoneActiva = ubicacion.timezone ?? 'UTC';
  const estaProyectadoEsteObjetivo =
    Boolean(encuadreBoveda?.activa) && encuadreBoveda?.astroId === objetivoActivo.id;

  const hayEquipoAstroEnMaletin = Boolean(
    resumenTrenOpticoActivo.telescopio || resumenTrenOpticoActivo.camara
  );

  const manejarCargarDesdeMaletin = () => {
    const tubo = resumenTrenOpticoActivo.telescopio;
    const camara = resumenTrenOpticoActivo.camara;
    const barlow = resumenTrenOpticoActivo.barlow;
    if (!tubo && !camara) return;

    const siguienteConfig: ConfiguracionOpticaAstrofoto = {
      ...configA,
      ...(tubo
        ? {
            tuboId: tubo.idPresetOrigen ?? 'personalizado',
            distanciaFocalMm: tubo.focalMm,
            aperturaMm: tubo.aperturaMm,
            numeroFManual: undefined,
          }
        : {}),
      ...(barlow ? { factorFocal: barlow.factor } : {}),
    };

    if (camara) {
      const sensorPreset = construirSensorPresetDesdeCamaraMaletin(camara);
      siguienteConfig.sensorId = camara.idSensorOrigen ?? configA.sensorId;
      setSensorMaletinOverride(sensorPreset);
    }

    setConfigA(siguienteConfig);
    const notaSinCamara = !camara ? ' (sin cámara en maletín; se conserva el sensor actual)' : '';
    setAvisoInline(
      `Equipo cargado desde tu maletín: ${
        resumenTrenOpticoActivo.etiquetaAstrofotoCuaderno ??
        tubo?.nombre ??
        camara?.nombre ??
        'tren activo'
      }${notaSinCamara}.`
    );
  };

  const manejarProyectarEnBoveda = () => {
    const nuevaConfig: ConfiguracionEncuadreBoveda = {
      activa: true,
      astroId: objetivoActivo.id,
      nombreObjetivo: objetivoActivo.nombre,
      etiquetaOptica: `${Math.round(resultadoA.distanciaFocalEfectivaMm)} mm · ${
        ETIQUETA_CATEGORIA_SENSOR[sensorA.categoria]
      }`,
      fovPanelAnchoDeg: resultadoA.fovPanelAnchoDeg,
      fovPanelAltoDeg: resultadoA.fovPanelAltoDeg,
      panelesX: mosaico.panelesX,
      panelesY: mosaico.panelesY,
      solapamientoPct: mosaico.solapamientoPct,
      rotacionGrados: mosaico.rotacionGrados,
    };
    setEncuadreBoveda(nuevaConfig);
    setSeccionActiva(SECCION_CIELO_ID);
    irACieloConAstro(objetivoActivo.id, undefined, { abrirFicha: false });
  };

  const manejarAnotarEnCuaderno = () => {
    const ventanaTexto =
      planIntegracion.ventanaUtilMinutos > 0 &&
      planIntegracion.ventanaInicioLocalTexto &&
      planIntegracion.ventanaFinLocalTexto
        ? `Ventana ${planIntegracion.ventanaInicioLocalTexto}–${planIntegracion.ventanaFinLocalTexto} (${timezoneActiva})`
        : `Sin ventana > ${altitudMinimaDeg}°`;
    abrirCuadernoConContexto({
      astroId: objetivoActivo.id,
      nombreAstro: objetivoActivo.nombre,
      equipoOptico: etiquetaEquipoA,
      notasIniciales: `Plan astrofoto: mosaico ${mosaico.panelesX}×${mosaico.panelesY} (PA ${Math.round(
        mosaico.rotacionGrados
      )}°), FOV ${resultadoA.fovTotalAnchoDeg.toFixed(2)}°×${resultadoA.fovTotalAltoDeg.toFixed(
        2
      )}°, ${resultadoA.escalaPlacaArcsecPx.toFixed(2)}"/px, NPF ${resultadoA.exposicionNpfSeg.toFixed(
        1
      )} s · ${planIntegracion.tomasLightTotales}×${planIntegracion.subexposicionSeg} s (${planIntegracion.integracionTotalMinutos} min). ${ventanaTexto}.`,
    });
  };

  const manejarExportarMarkdown = () => {
    const contenido = generarResumenMarkdownAstrofoto({
      nombreObjetivo: objetivoActivo.nombre,
      astroId: objetivoActivo.id,
      ubicacionNombre: ubicacion.nombre,
      claveDiaCivil,
      timezone: timezoneActiva,
      bortle: bortleActual,
      declinacionDeg,
      seeingArcsec,
      factorToleranciaNpf,
      etiquetaEquipo: etiquetaEquipoA,
      sensor: sensorA,
      mosaico,
      resultado: resultadoA,
      plan: planIntegracion,
      perfilHorizonte,
      resumenHorizonte,
    });
    const idArchivo = sanitizarSegmentoNombreArchivo(objetivoActivo.id, 'objetivo');
    const ok = descargarArchivoAstrofoto(
      contenido,
      `plan-astrofoto-${idArchivo}-${claveDiaCivil}.md`,
      'text/markdown;charset=utf-8'
    );
    setAvisoInline(
      ok
        ? `Plan de captura (.md) exportado para ${objetivoActivo.nombre}.`
        : 'No se pudo generar la descarga Markdown en este entorno.'
    );
  };

  const manejarExportarJson = () => {
    const carga = {
      version: 1,
      aplicacion: IDENTIDAD_MARCA.nombreVisible,
      claveDiaCivil,
      zonaHorariaIana: timezoneActiva,
      observatorio: ubicacion.nombre,
      bortle: bortleActual,
      objetivo: {
        id: objetivoActivo.id,
        nombre: objetivoActivo.nombre,
        declinacionDeg: Number(declinacionDeg.toFixed(2)),
        ejeMayorArcmin: tamanoAngular.ejeMayorArcmin,
        ejeMenorArcmin: tamanoAngular.ejeMenorArcmin,
      },
      equipo: {
        etiqueta: etiquetaEquipoA,
        configuracion: configA,
        sensor: sensorA,
      },
      mosaico,
      telemetriaOptica: resultadoA,
      planIntegracion,
      resumenHorizonte,
      nota: 'Estimaciones orientativas de captura y almacenamiento sin compresión.',
    };
    const idArchivo = sanitizarSegmentoNombreArchivo(objetivoActivo.id, 'objetivo');
    const ok = descargarArchivoAstrofoto(
      JSON.stringify(carga, null, 2),
      `plan-astrofoto-${idArchivo}-${claveDiaCivil}.json`,
      'application/json;charset=utf-8'
    );
    setAvisoInline(
      ok
        ? `Configuración y plan (.json) exportados para ${objetivoActivo.nombre}.`
        : 'No se pudo generar la descarga JSON en este entorno.'
    );
  };

  const claseInput = obtenerClaseInput(tema);
  const claseOption = obtenerClaseOptionSelect(tema);
  const claseHudTema =
    tema === 'rojo' ? 'hud-rojo' : tema === 'claro' ? 'hud-claro' : 'hud-oscuro';

  return (
    <section
      aria-label="Estudio de Astrofotografía y Encuadre"
      className="flex-1 min-h-0 lg:overflow-y-auto pr-0.5 space-y-4 pb-2"
    >
      {/* Filtro SVG de matriz roja astronómica para blindar fotografías reales en tema === 'rojo' */}
      <svg aria-hidden="true" width="0" height="0" className="absolute pointer-events-none">
        <defs>
          <filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
          </filter>
        </defs>
      </svg>

      {/* Cabecera instrumental NASA/JPL y acciones rápidas alineadas en móvil (360–390 px) */}
      <div className="superficie-hud rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className="etiqueta-telemetria text-[9px] text-[var(--acento-texto)]">
              Instrumentación óptica · Encuadre y NPF
            </p>
            <div className="inline-flex items-center gap-2">
              <Camera className="w-4 h-4 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
              <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--texto-principal)]">
                Estudio de Astrofotografía
              </h2>
            </div>
            <p className="text-xs text-[var(--texto-secundario)] leading-relaxed">
              Calcula encuadre real, mosaicos, Regla NPF, plan de integración ({timezoneActiva}) y
              proyecta la retícula en vivo sobre la Bóveda Celeste.
            </p>
          </div>

          <div className="w-full sm:w-auto">
            <PestanaDeslizante
              opciones={OPCIONES_MODO_VISTA}
              valorActivo={modoVista}
              onChange={setModoVista}
              ariaLabel="Modo del Estudio de Astrofotografía"
              alturaTactilCompleta
            />
          </div>
        </div>

        {/* Barra de acciones principales con objetivos táctiles min-h-11 alineados en móvil */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={manejarProyectarEnBoveda}
            className={`foco-editorial min-h-11 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionPrimaria(
              tema
            )}`}
          >
            <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {estaProyectadoEsteObjetivo
                ? 'Actualizar encuadre en Bóveda'
                : 'Proyectar encuadre en Bóveda'}
            </span>
          </button>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2">
            {hayEquipoAstroEnMaletin ? (
              <button
                type="button"
                onClick={manejarCargarDesdeMaletin}
                className={`foco-editorial min-h-11 col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionSecundaria(
                  tema
                )}`}
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Cargar desde mi maletín</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={irASimuladorTelescopio}
                className={`foco-editorial min-h-11 col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionSecundaria(
                  tema
                )}`}
              >
                <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Configurar mi maletín</span>
              </button>
            )}

            {encuadreBoveda?.activa && (
              <button
                type="button"
                onClick={limpiarEncuadreBoveda}
                className={`foco-editorial min-h-11 col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionSecundaria(
                  tema
                )}`}
              >
                <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Quitar retícula activa</span>
              </button>
            )}

            <button
              type="button"
              onClick={manejarAnotarEnCuaderno}
              aria-haspopup="dialog"
              className={`foco-editorial min-h-11 col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionSecundaria(
                tema
              )}`}
            >
              <BookText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Anotar en Cuaderno</span>
            </button>

            <button
              type="button"
              onClick={manejarExportarMarkdown}
              className={`foco-editorial min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionSecundaria(
                tema
              )}`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Exportar .md</span>
            </button>

            <button
              type="button"
              onClick={manejarExportarJson}
              className={`foco-editorial min-h-11 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonAccionSecundaria(
                tema
              )}`}
            >
              <FileJson className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Exportar .json</span>
            </button>
          </div>
        </div>

        {avisoInline && (
          <div
            role="status"
            aria-live="polite"
            className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${obtenerClaseAvisoInline(
              tema
            )}`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{avisoInline}</span>
            </span>
            <button
              type="button"
              onClick={() => setAvisoInline(null)}
              aria-label="Cerrar confirmación de exportación"
              className="foco-editorial min-h-11 px-3 text-[11px] font-mono underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}
      </div>

      {/* Selector de objetivo unificado (SSOT ~119 astros) + configuración óptica */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        <div className="xl:col-span-5 space-y-3.5">
          {/* Bloque objetivo */}
          <div className="superficie-elevada rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="etiqueta-telemetria text-[10px] font-semibold text-[var(--texto-secundario)]">
                Objetivo astronómico
              </h3>
              <span className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)]">
                Dec {declinacionDeg >= 0 ? '+' : ''}
                {declinacionDeg.toFixed(1)}° · {tamanoAngular.ejeMayorArcmin.toFixed(1)}&apos;
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar objetivos por categoría">
              {CATEGORIAS_OBJETIVO.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={categoriaFiltro === cat.id}
                  onClick={() => setCategoriaFiltro(cat.id)}
                  className={`foco-editorial min-h-11 px-2.5 rounded-xl border text-[11px] whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                    tema,
                    categoriaFiltro === cat.id
                  )}`}
                >
                  {cat.etiqueta}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label htmlFor={`${prefijoId}-buscar-astro`} className="relative block min-w-0">
                <span className="sr-only">Buscar objetivo astronómico</span>
                <Search
                  className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--texto-secundario)] pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={`${prefijoId}-buscar-astro`}
                  type="search"
                  value={busquedaObjetivo}
                  onChange={(e) => setBusquedaObjetivo(e.target.value)}
                  placeholder="Filtrar (M31, M42, Luna…)"
                  className={`foco-editorial w-full min-w-0 min-h-11 pl-8 pr-2.5 rounded-xl border text-xs ${claseInput}`}
                />
              </label>

              <label htmlFor={`${prefijoId}-select-astro`} className="block min-w-0">
                <span className="sr-only">Seleccionar objetivo del catálogo</span>
                <select
                  id={`${prefijoId}-select-astro`}
                  value={objetivoActivo.id}
                  onChange={(e) => setObjetivoManualId(e.target.value)}
                  className={`foco-editorial w-full min-w-0 min-h-11 px-2.5 rounded-xl border text-xs ${claseInput}`}
                >
                  {!objetivosFiltrados.some((o) => o.id === objetivoActivo.id) && (
                    <option value={objetivoActivo.id} className={claseOption}>
                      {objetivoActivo.nombre}
                    </option>
                  )}
                  {objetivosFiltrados.map((item) => (
                    <option key={item.id} value={item.id} className={claseOption}>
                      {item.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="text-[11px] text-[var(--texto-secundario)]">{objetivoActivo.subtitulo}</p>
          </div>

          {/* Tren óptico A */}
          <div className="superficie-elevada rounded-2xl p-3.5 space-y-3.5">
            <SelectorTrenOptico
              prefijoId={`${prefijoId}-equipo-a`}
              titulo="Tren óptico principal (Equipo A)"
              config={configA}
              onChange={(nueva) => {
                if (nueva.sensorId !== configA.sensorId) {
                  setSensorMaletinOverride(null);
                }
                setConfigA(nueva);
              }}
              tema={tema}
            />

            {/* Seeing y Tolerancia NPF */}
            <div className="pt-3 border-t borde-separador-editorial grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label htmlFor={`${prefijoId}-seeing`} className="block space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--texto-secundario)]">Seeing local</span>
                  <span className="dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)]">
                    {seeingArcsec.toFixed(1)}&quot;
                  </span>
                </div>
                <input
                  id={`${prefijoId}-seeing`}
                  type="range"
                  min={RANGOS_ASTROFOTO.seeingArcsec.min}
                  max={RANGOS_ASTROFOTO.seeingArcsec.max}
                  step={0.1}
                  value={seeingArcsec}
                  aria-valuetext={`${seeingArcsec.toFixed(1)} segundos de arco`}
                  onChange={(e) => setSeeingArcsec(Number(e.target.value))}
                  className="rango-hud w-full min-h-11 cursor-pointer"
                />
              </label>

              <div className="space-y-1.5 text-xs">
                <span className="block text-[11px] text-[var(--texto-secundario)]">
                  Tolerancia Regla NPF
                </span>
                <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Tolerancia de la Regla NPF">
                  {([1, 2] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={factorToleranciaNpf === k}
                      onClick={() => setFactorToleranciaNpf(k)}
                      className={`foco-editorial min-h-11 px-2 rounded-xl border text-xs whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                        tema,
                        factorToleranciaNpf === k
                      )}`}
                    >
                      {k === 1 ? 'k = 1 Estricto' : 'k = 2 Tolerante'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Controles de Mosaico y Rotación */}
          <div className="superficie-elevada rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5">
                <Grid2x2 className="w-4 h-4 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
                <h3 className="etiqueta-telemetria text-[10px] font-semibold text-[var(--texto-secundario)]">
                  Mosaico y rotación de cámara
                </h3>
                <AyudaGlosario
                  terminoId="mosaico-solapamiento"
                  alineacion="inicio"
                  onAbrirDiccionario={() => setSeccionActiva(SECCION_GUIA_ID)}
                />
              </div>
              <span className="dato-tabular font-mono text-[11px] text-[var(--acento-texto)]">
                {mosaico.panelesX}×{mosaico.panelesY} ({resultadoA.paneles.length}{' '}
                {resultadoA.paneles.length === 1 ? 'panel' : 'paneles'})
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-[11px] text-[var(--texto-secundario)]">
                  Columnas (X)
                </span>
                <div className="grid grid-cols-3 gap-1" role="group" aria-label="Paneles horizontales del mosaico">
                  {CONTADORES_PANEL.map((n) => (
                    <button
                      key={`x-${n}`}
                      type="button"
                      aria-pressed={mosaico.panelesX === n}
                      onClick={() => setMosaico((prev) => ({ ...prev, panelesX: n }))}
                      className={`foco-editorial dato-tabular min-h-11 rounded-xl border font-mono text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                        tema,
                        mosaico.panelesX === n
                      )}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-[11px] text-[var(--texto-secundario)]">Filas (Y)</span>
                <div className="grid grid-cols-3 gap-1" role="group" aria-label="Paneles verticales del mosaico">
                  {CONTADORES_PANEL.map((n) => (
                    <button
                      key={`y-${n}`}
                      type="button"
                      aria-pressed={mosaico.panelesY === n}
                      onClick={() => setMosaico((prev) => ({ ...prev, panelesY: n }))}
                      className={`foco-editorial dato-tabular min-h-11 rounded-xl border font-mono text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                        tema,
                        mosaico.panelesY === n
                      )}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label htmlFor={`${prefijoId}-rotacion`} className="block space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--texto-secundario)]">
                    <RotateCw className="w-3 h-3" aria-hidden="true" />
                    Rotación (PA)
                  </span>
                  <span className="dato-tabular font-mono font-semibold text-[var(--texto-principal)]">
                    {Math.round(mosaico.rotacionGrados)}°
                  </span>
                </div>
                <input
                  id={`${prefijoId}-rotacion`}
                  type="range"
                  min={0}
                  max={360}
                  step={1}
                  value={Math.round(mosaico.rotacionGrados)}
                  aria-label="Rotación de cámara en grados"
                  aria-valuetext={`${Math.round(mosaico.rotacionGrados)} grados`}
                  onChange={(e) =>
                    setMosaico((prev) => ({
                      ...prev,
                      rotacionGrados: normalizarRotacionGrados(Number(e.target.value)),
                    }))
                  }
                  className="rango-hud w-full min-h-11 cursor-pointer"
                />
              </label>

              <label htmlFor={`${prefijoId}-solapamiento`} className="block space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--texto-secundario)]">Solapamiento</span>
                  <span className="dato-tabular font-mono font-semibold text-[var(--texto-principal)]">
                    {mosaico.solapamientoPct}%
                  </span>
                </div>
                <input
                  id={`${prefijoId}-solapamiento`}
                  type="range"
                  min={RANGOS_ASTROFOTO.solapamientoPct.min}
                  max={RANGOS_ASTROFOTO.solapamientoPct.max}
                  step={5}
                  value={mosaico.solapamientoPct}
                  aria-label="Solapamiento entre paneles del mosaico"
                  aria-valuetext={`${mosaico.solapamientoPct} por ciento`}
                  onChange={(e) =>
                    setMosaico((prev) => ({
                      ...prev,
                      solapamientoPct: Number(e.target.value),
                    }))
                  }
                  className="rango-hud w-full min-h-11 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Columna derecha: Visor(es) de encuadre + Telemetría NPF + Plan de Integración */}
        <div className="xl:col-span-7 space-y-3.5">
          {modoVista === 'encuadre' ? (
            <VisorEncuadreAstrofoto
              titulo={`Encuadre sobre ${objetivoActivo.nombre}`}
              objetivo={objetivoActivo}
              resultado={resultadoA}
              mosaico={mosaico}
              tema={tema}
              ejeMayorArcmin={tamanoAngular.ejeMayorArcmin}
              ejeMenorArcmin={tamanoAngular.ejeMenorArcmin}
              urlFoto={urlFotoObjetivo}
              etiquetaEquipo={etiquetaEquipoA}
            />
          ) : (
            <div className="space-y-3.5">
              <div className="superficie-elevada rounded-2xl p-3.5">
                <SelectorTrenOptico
                  prefijoId={`${prefijoId}-equipo-b`}
                  titulo="Equipo B (Comparativa lado a lado)"
                  config={configB}
                  onChange={setConfigB}
                  tema={tema}
                  compacto
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <VisorEncuadreAstrofoto
                  titulo="Equipo A"
                  objetivo={objetivoActivo}
                  resultado={resultadoA}
                  mosaico={mosaico}
                  tema={tema}
                  ejeMayorArcmin={tamanoAngular.ejeMayorArcmin}
                  ejeMenorArcmin={tamanoAngular.ejeMenorArcmin}
                  urlFoto={urlFotoObjetivo}
                  etiquetaEquipo={etiquetaEquipoA}
                />
                <VisorEncuadreAstrofoto
                  titulo="Equipo B"
                  objetivo={objetivoActivo}
                  resultado={resultadoB}
                  mosaico={mosaico}
                  tema={tema}
                  ejeMayorArcmin={tamanoAngular.ejeMayorArcmin}
                  ejeMenorArcmin={tamanoAngular.ejeMenorArcmin}
                  urlFoto={urlFotoObjetivo}
                  etiquetaEquipo={etiquetaEquipoB}
                />
              </div>

              {/* Tabla comparativa A vs. B */}
              <div className="superficie-elevada rounded-2xl p-3.5 overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <caption className="text-left font-display text-xs font-semibold uppercase tracking-wider text-[var(--texto-secundario)] pb-2">
                    Comparativa óptica A vs. B
                  </caption>
                  <thead>
                    <tr className="border-b borde-separador-editorial text-[11px] text-[var(--texto-secundario)]">
                      <th scope="col" className="py-1.5 pr-2 text-left font-medium">
                        Métrica
                      </th>
                      <th scope="col" className="py-1.5 px-2 text-right font-medium">
                        Equipo A
                      </th>
                      <th scope="col" className="py-1.5 pl-2 text-right font-medium">
                        Equipo B
                      </th>
                    </tr>
                  </thead>
                  <tbody className="dato-tabular font-mono divide-y divide-current/10">
                    <tr>
                      <th scope="row" className="py-1.5 pr-2 text-left font-sans font-normal text-[var(--texto-secundario)]">
                        Focal efectiva / f
                      </th>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        {Math.round(resultadoA.distanciaFocalEfectivaMm)} mm · f/
                        {resultadoA.relacionFocal.toFixed(1)}
                      </td>
                      <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                        {Math.round(resultadoB.distanciaFocalEfectivaMm)} mm · f/
                        {resultadoB.relacionFocal.toFixed(1)}
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1.5 pr-2 text-left font-sans font-normal text-[var(--texto-secundario)]">
                        FOV total mosaico
                      </th>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        {resultadoA.fovTotalAnchoDeg.toFixed(2)}° × {resultadoA.fovTotalAltoDeg.toFixed(2)}°
                      </td>
                      <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                        {resultadoB.fovTotalAnchoDeg.toFixed(2)}° × {resultadoB.fovTotalAltoDeg.toFixed(2)}°
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1.5 pr-2 text-left font-sans font-normal text-[var(--texto-secundario)]">
                        Escala de placa
                      </th>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        {resultadoA.escalaPlacaArcsecPx.toFixed(2)}&quot;/px
                      </td>
                      <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                        {resultadoB.escalaPlacaArcsecPx.toFixed(2)}&quot;/px
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1.5 pr-2 text-left font-sans font-normal text-[var(--texto-secundario)]">
                        Regla NPF (k={factorToleranciaNpf})
                      </th>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        {resultadoA.exposicionNpfSeg.toFixed(1)} s
                      </td>
                      <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                        {resultadoB.exposicionNpfSeg.toFixed(1)} s
                      </td>
                    </tr>
                    <tr>
                      <th scope="row" className="py-1.5 pr-2 text-left font-sans font-normal text-[var(--texto-secundario)]">
                        Regla del 500
                      </th>
                      <td className="py-1.5 px-2 text-right whitespace-nowrap">
                        {resultadoA.exposicionRegla500Seg.toFixed(1)} s
                      </td>
                      <td className="py-1.5 pl-2 text-right whitespace-nowrap">
                        {resultadoB.exposicionRegla500Seg.toFixed(1)} s
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Telemetría óptica principal (Regla NPF protagonista vs. Regla 500 de referencia) */}
          <RejillaEscalonada
            pasoMs={45}
            maximoMs={220}
            inmediata
            aria-label="Telemetría óptica y exposición NPF"
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            <TarjetaSpotlight
              conHazBorde
              className={`superficie-hud hud-esquinas ${claseHudTema} rounded-2xl p-3.5 space-y-2`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="etiqueta-telemetria text-[9px] text-[var(--acento-texto)]">
                  Regla NPF (k = {factorToleranciaNpf})
                </span>
                <AyudaGlosario
                  terminoId="regla-npf-500"
                  alineacion="inicio"
                  onAbrirDiccionario={() => setSeccionActiva(SECCION_GUIA_ID)}
                />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <p className="dato-telemetria-xl text-2xl sm:text-[1.7rem] text-[var(--texto-principal)]">
                  <NumeroAnimado valor={resultadoA.exposicionNpfSeg} decimales={1} sufijo=" s" />
                </p>
                <span className="etiqueta-telemetria text-[9px] text-[var(--acento-texto)]">
                  Precisión NPF
                </span>
              </div>
              <div className="pt-1.5 border-t border-[var(--borde-separador)] flex flex-wrap items-baseline justify-between gap-1.5 dato-tabular font-mono text-[11px] text-[var(--texto-secundario)]">
                <span>Regla 500: {resultadoA.exposicionRegla500Seg.toFixed(1)} s</span>
                <span className="text-[10px]">
                  {resultadoA.cercaPoloCeleste ? 'Polo celeste (acotado)' : 'Ref. clásica'}
                </span>
              </div>
            </TarjetaSpotlight>

            <TarjetaSpotlight className="superficie-elevada rounded-2xl p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
                  Escala de placa y Dawes
                </span>
                <AyudaGlosario
                  terminoId="escala-de-placa"
                  alineacion="centro"
                  onAbrirDiccionario={() => setSeccionActiva(SECCION_GUIA_ID)}
                />
              </div>
              <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)]">
                <NumeroAnimado valor={resultadoA.escalaPlacaArcsecPx} decimales={2} sufijo='"/px' />
              </p>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold ${obtenerClaseInsigniaMuestreo(
                    tema,
                    resultadoA.evaluacionMuestreo
                  )}`}
                >
                  {formatearEtiquetaMuestreo(resultadoA.evaluacionMuestreo)}
                </span>
                <span className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)]">
                  Dawes {resultadoA.resolucionDawesArcsec.toFixed(2)}&quot;
                </span>
              </div>
            </TarjetaSpotlight>

            <TarjetaSpotlight className="superficie-elevada rounded-2xl p-3.5 space-y-1.5">
              <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                Campo visual (panel / total)
              </span>
              <p className="dato-telemetria-xl text-lg sm:text-xl text-[var(--texto-principal)]">
                {resultadoA.fovPanelAnchoDeg.toFixed(2)}° × {resultadoA.fovPanelAltoDeg.toFixed(2)}°
              </p>
              <p className="dato-tabular font-mono text-[11px] text-[var(--texto-secundario)]">
                {resultadoA.fovPanelAnchoArcmin.toFixed(1)}&apos; ×{' '}
                {resultadoA.fovPanelAltoArcmin.toFixed(1)}&apos; · f/
                {resultadoA.relacionFocal.toFixed(1)}
              </p>
            </TarjetaSpotlight>
          </RejillaEscalonada>

          {/* Plan de Integración Nocturna */}
          <div className="superficie-elevada rounded-2xl p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--acento-texto)] shrink-0" aria-hidden="true" />
                <h3 className="font-display text-sm font-bold text-[var(--texto-principal)]">
                  Plan de integración nocturna ({claveDiaCivil})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <PestanaDeslizante
                  opciones={OPCIONES_SEGUIMIENTO}
                  valorActivo={modoSeguimiento}
                  onChange={setModoSeguimiento}
                  ariaLabel="Modo de seguimiento de la sesión"
                />
                <div className="flex items-center gap-1" role="group" aria-label="Altitud mínima útil">
                  {([20, 30] as const).map((alt) => (
                    <button
                      key={alt}
                      type="button"
                      aria-pressed={altitudMinimaDeg === alt}
                      onClick={() => setAltitudMinimaDeg(alt)}
                      className={`foco-editorial dato-tabular min-h-11 px-2.5 rounded-xl border font-mono text-xs whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                        tema,
                        altitudMinimaDeg === alt
                      )}`}
                    >
                      ≥ {alt}°
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {modoSeguimiento === 'montura_ecuatorial' && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[11px] text-[var(--texto-secundario)] mr-1">
                  Subexposición:
                </span>
                {SUBEXPOSICIONES_ECUATORIALES.map((valor) => {
                  const activo = subexposicionManualSeg === valor;
                  return (
                    <button
                      key={valor === null ? 'auto' : valor}
                      type="button"
                      aria-pressed={activo}
                      onClick={() => setSubexposicionManualSeg(valor)}
                      className={`foco-editorial dato-tabular min-h-11 px-2.5 rounded-xl border font-mono text-[11px] whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPildora(
                        tema,
                        activo
                      )}`}
                    >
                      {valor === null ? 'Auto' : `${valor} s`}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Resumen compacto de horizonte local y cobertura por panel */}
            <div
              data-resumen-horizonte-astrofoto={resumenHorizonte.estado}
              className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--borde-separador)] text-xs"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-medium whitespace-nowrap ${obtenerClaseInsigniaHorizonte(
                    tema,
                    resumenHorizonte.estado
                  )}`}
                >
                  {formatearEtiquetaEstadoHorizonteAstrofoto(resumenHorizonte.estado)}
                </span>
                <span className="dato-tabular font-mono text-[11px] text-[var(--texto-secundario)]">
                  {resumenHorizonte.minutosUtilesEfectivos} min útiles ·{' '}
                  {resumenHorizonte.minutosPorPanelEfectivos} min/panel
                  {resumenHorizonte.minutosPerdidosPorHorizonte > 0
                    ? ` · −${resumenHorizonte.minutosPerdidosPorHorizonte} min por horizonte`
                    : ''}
                </span>
              </div>
              {!resumenPerfilHorizonte.esDespejado && (
                <span className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] whitespace-nowrap">
                  Horizonte culminación: {Math.round(resumenHorizonte.altitudHorizonteCulminacionGrados)}°
                </span>
              )}
            </div>

            {planIntegracion.ventanaUtilMinutos === 0 ? (
              <div
                role="status"
                aria-live="polite"
                className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${obtenerClaseAvisoInline(
                  tema,
                  true
                )}`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-0.5 min-w-0">
                  <p className="font-semibold">
                    {resumenHorizonte.estado === 'bloqueado_horizonte'
                      ? `Bloqueado por el horizonte local esta noche (${timezoneActiva})`
                      : `Sin ventana útil sobre ${altitudMinimaDeg}° esta noche (${timezoneActiva})`}
                  </p>
                  <p className="opacity-90">
                    {resumenHorizonte.estado === 'bloqueado_horizonte' &&
                    resumenHorizonte.avisoCobertura
                      ? resumenHorizonte.avisoCobertura
                      : planIntegracion.notaCielo}
                  </p>
                </div>
              </div>
            ) : (
              <>
                {resumenHorizonte.avisoCobertura && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`p-2.5 rounded-xl border text-xs flex items-start gap-2 ${obtenerClaseAvisoInline(
                      tema,
                      true
                    )}`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="min-w-0 leading-relaxed">{resumenHorizonte.avisoCobertura}</p>
                  </div>
                )}
                <div className="pt-3 border-t border-[var(--borde-separador)] grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 text-xs">
                  <div className="min-w-0">
                    <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                      Ventana útil ({timezoneActiva})
                    </span>
                    <p className="dato-telemetria-xl text-base sm:text-lg text-[var(--texto-principal)] mt-1">
                      {planIntegracion.ventanaInicioLocalTexto}–{planIntegracion.ventanaFinLocalTexto}
                    </p>
                    <span className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)]">
                      {planIntegracion.ventanaUtilMinutos} min (≥ {altitudMinimaDeg}°)
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                      Tomas Light
                    </span>
                    <p className="dato-telemetria-xl text-base sm:text-lg text-[var(--texto-principal)] mt-1">
                      {planIntegracion.tomasLightTotales} × {planIntegracion.subexposicionSeg} s
                    </p>
                    <span className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)]">
                      {planIntegracion.tomasLightPorPanel} por panel
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                      Integración total
                    </span>
                    <p className="dato-telemetria-xl text-base sm:text-lg text-[var(--texto-principal)] mt-1">
                      <NumeroAnimado
                        valor={planIntegracion.integracionTotalMinutos}
                        decimales={1}
                        sufijo=" min"
                      />
                    </p>
                    <span className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)]">
                      {planIntegracion.tomasDark}D · {planIntegracion.tomasFlat}F ·{' '}
                      {planIntegracion.tomasBias}B
                    </span>
                  </div>

                  <div className="min-w-0">
                    <span className="etiqueta-telemetria block text-[9px] text-[var(--texto-secundario)]">
                      Disco orientativo
                    </span>
                    <p className="dato-telemetria-xl text-base sm:text-lg text-[var(--texto-principal)] mt-1">
                      {formatearEspacioDisco(planIntegracion.espacioEstimadoMb)}
                    </p>
                    <span className="text-[10px] text-[var(--texto-secundario)]">
                      Estimación orientativa RAW/FITS
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-[var(--texto-secundario)] leading-relaxed flex items-start gap-1.5">
                  <Download className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--acento-texto)]" aria-hidden="true" />
                  <span>
                    {planIntegracion.notaCielo} (Valores de integración y almacenamiento
                    orientativos según sensor de {sensorA.bitsProfundidad} bits).
                  </span>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

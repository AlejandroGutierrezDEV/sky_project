import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Compass,
  Crosshair,
  Disc3,
  FileText,
  List,
  Minus,
  Orbit,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { obtenerUrlFotografiaAstro } from '../data/celestialDetails';
import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import { useSecuenciaCinetica } from '../hooks/useSecuenciaCinetica';
import type {
  CuerpoCeleste,
  EscalaOrrery,
  EstadoCamaraOrrery,
  TemaVisual,
  VelocidadOrreryDiasSeg,
} from '../types/astronomy';
import {
  CAMARA_ORRERY_INICIAL,
  DIAS_MAX_SCRUBBER_ORRERY,
  IDS_PLANETAS_OBSERVABLES_BOVEDA,
  ZOOM_MAX_ORRERY,
  ZOOM_MIN_ORRERY,
  acotarOffsetDiasOrrery,
  calcularEstadoOrrery,
  calcularFechaConOffsetOrrery,
  calcularTrayectoriasOrbitales,
  escalarVectorUaAEscena,
  formatearEtiquetaAlineacion,
  obtenerColorCuerpoOrrery,
} from '../utils/astronomia/orrerySistemaSolar';
import {
  TEXTO_SIN_OCASO,
  TEXTO_SIN_ORTO,
  formatearFechaCortaEnZona,
  formatearHoraEnZona,
} from '../utils/lunarCalculations';
import {
  calcularRetrasoEscalonado,
  detectarMovimientoReducido,
} from '../utils/movimientoCinetico';
import { ID_FILTRO_ROJO_ASTRONOMICO, MATRIZ_FILTRO_ROJO } from './CelestialPreview';
import { MoonPhase3D } from './MoonPhase3D';
import { CargadorDiferido } from './ui/CargadorDiferido';
import { NumeroAnimado } from './ui/NumeroAnimado';
import { PestanaDeslizante, type OpcionPestanaDeslizante } from './ui/PestanaDeslizante';
import { RejillaEscalonada } from './ui/RejillaEscalonada';
import { TarjetaSpotlight } from './ui/TarjetaSpotlight';

const Orrery3DCanvas = lazy(() =>
  import('./sistema-solar/Orrery3DCanvas').then((modulo) => ({
    default: modulo.Orrery3DCanvas,
  }))
);

const PanelFenomenosPlanetarios = lazy(() =>
  import('./PanelFenomenosPlanetarios').then((modulo) => ({
    default: modulo.PanelFenomenosPlanetarios,
  }))
);

type ModoPanelSistemaSolar = 'actual' | 'orrery' | 'fenomenos';

const VELOCIDADES_ORRERY: ReadonlyArray<VelocidadOrreryDiasSeg> = [1, 7, 30, 180];

const OPCIONES_MODO_SISTEMA_SOLAR: ReadonlyArray<OpcionPestanaDeslizante<ModoPanelSistemaSolar>> = [
  {
    id: 'actual',
    etiqueta: 'Vista actual',
    icono: <List className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'orrery',
    etiqueta: 'Orrery 3D',
    icono: <Orbit className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'fenomenos',
    etiqueta: 'Fenómenos',
    icono: <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />,
  },
];

const OPCIONES_ESCALA_ORRERY: ReadonlyArray<OpcionPestanaDeslizante<EscalaOrrery>> = [
  { id: 'comprimida', etiqueta: 'Comprimida' },
  { id: 'proporcional', etiqueta: 'Proporcional' },
];

function formatearDesfaseDias(offsetDias: number): string {
  const redondeado = Math.round(offsetDias);
  if (redondeado === 0) return 'Hoy';
  return redondeado > 0 ? `+${redondeado} d` : `−${Math.abs(redondeado)} d`;
}

function obtenerClaseChipOrrery(tema: TemaVisual, activo: boolean): string {
  if (!activo) {
    if (tema === 'rojo') {
      return 'border-red-900/80 bg-[#000000] text-[#dc2626] hover:border-red-600';
    }
    return 'boton-hud text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]';
  }
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/85 text-[#ef4444] shadow-[0_0_12px_-4px_rgb(239_68_68/0.55)]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-slate-50';
  }
  return 'border-sky-400/75 bg-sky-500/20 text-sky-200 shadow-[0_0_12px_-4px_rgb(56_189_248/0.5)]';
}

function obtenerClaseBadgeAlineacion(
  tema: TemaVisual,
  etiqueta: 'oposicion' | 'conjuncion' | 'cuadratura' | 'ninguna'
): string {
  if (tema === 'rojo') {
    return etiqueta === 'ninguna'
      ? 'border-red-900 bg-[#000000] text-[#dc2626]'
      : 'border-red-500 bg-red-950/75 text-[#ef4444]';
  }
  if (etiqueta === 'oposicion') {
    return tema === 'claro'
      ? 'border-emerald-700/45 bg-emerald-50 text-emerald-800'
      : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300';
  }
  if (etiqueta === 'conjuncion') {
    return tema === 'claro'
      ? 'border-amber-700/45 bg-amber-50 text-amber-800'
      : 'border-amber-400/50 bg-amber-500/15 text-amber-300';
  }
  if (etiqueta === 'cuadratura') {
    return tema === 'claro'
      ? 'border-sky-700/45 bg-sky-50 text-sky-800'
      : 'border-sky-400/50 bg-sky-500/15 text-sky-300';
  }
  return 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-secundario)]';
}

function obtenerEstadoVisibilidadCuerpo(cuerpo: CuerpoCeleste): {
  etiqueta: string;
  opacidad: string;
} {
  if (cuerpo.altitud > 5) {
    return { etiqueta: 'Sobre el horizonte', opacidad: 'opacity-100' };
  }
  if (cuerpo.altitud > 0) {
    return { etiqueta: 'Muy bajo en el horizonte', opacidad: 'opacity-85' };
  }
  return { etiqueta: 'Bajo el horizonte', opacidad: 'opacity-65' };
}

function obtenerClaseTarjetaSeleccionada(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-500 ring-1 ring-red-500/60 shadow-[0_0_20px_-6px_rgb(239_68_68/0.6)]';
  }
  if (tema === 'claro') {
    return 'border-sky-600 ring-1 ring-sky-600/40 shadow-[0_0_16px_-6px_rgb(2_132_199/0.35)]';
  }
  return 'border-sky-400/85 ring-1 ring-sky-400/50 shadow-[0_0_22px_-6px_rgb(56_189_248/0.6)]';
}

function obtenerClaseBotonObjetivoPlaneta(tema: TemaVisual, activo: boolean): string {
  if (!activo) return 'boton-hud text-[var(--texto-principal)]';
  if (tema === 'rojo') {
    return 'border-red-500 bg-red-950/85 text-[#ef4444] shadow-[0_0_12px_-4px_rgb(239_68_68/0.55)]';
  }
  if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-slate-50 hover:bg-sky-800';
  return 'border-sky-400/75 bg-sky-500/20 text-sky-200 hover:bg-sky-500/30 shadow-[0_0_12px_-4px_rgb(56_189_248/0.55)]';
}

function calcularPorcentajeElevacion(altitud: number): number {
  if (!Number.isFinite(altitud) || altitud <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((altitud / 90) * 100)));
}

function describirBandaElevacion(altitud: number): string {
  if (!Number.isFinite(altitud) || altitud <= 0) return 'Bajo horizonte';
  if (altitud >= 45) return 'Alto';
  if (altitud >= 20) return 'Favorable';
  if (altitud > 5) return 'Bajo';
  return 'Rozando horizonte';
}

function obtenerClaseRellenoElevacion(altitud: number, tema: TemaVisual): string {
  if (tema === 'rojo') return '';
  if (altitud >= 30) return 'barra-telemetria-relleno-optimo';
  if (altitud > 10) return '';
  if (altitud > 0) return 'barra-telemetria-relleno-alerta';
  return '';
}

function obtenerColoresArcoElevacion(
  altitud: number,
  tema: TemaVisual
): { pista: string; arco: string } {
  if (tema === 'rojo') {
    return {
      pista: '#450a0a',
      arco: altitud >= 20 ? '#ef4444' : '#dc2626',
    };
  }
  if (tema === 'claro') {
    if (altitud >= 30) return { pista: 'rgba(15, 23, 42, 0.16)', arco: '#059669' };
    if (altitud > 10) return { pista: 'rgba(15, 23, 42, 0.16)', arco: '#0284c7' };
    return { pista: 'rgba(15, 23, 42, 0.16)', arco: '#d97706' };
  }
  if (altitud >= 30) return { pista: 'rgba(148, 163, 184, 0.24)', arco: '#34d399' };
  if (altitud > 10) return { pista: 'rgba(148, 163, 184, 0.24)', arco: '#38bdf8' };
  return { pista: 'rgba(148, 163, 184, 0.24)', arco: '#fbbf24' };
}

function obtenerDecimalesNumero(valor: number): number {
  return Number.isInteger(valor) ? 0 : 1;
}

function construirObjetivoPlaneta(cuerpo: CuerpoCeleste): EntradaObjetivoSesion | null {
  if (cuerpo.tipo !== 'planeta') return null;
  if (typeof cuerpo.raHoras !== 'number' || typeof cuerpo.decGrados !== 'number') {
    return null;
  }
  return {
    id: `planeta-${cuerpo.id}`,
    codigo: cuerpo.nombre,
    nombre: cuerpo.nombre,
    categoria: 'planeta',
    magnitud: cuerpo.magnitud,
    constelacion: cuerpo.constelacionIAU
      ? obtenerNombreConstelacionIAU(cuerpo.constelacionIAU)
      : 'Eclíptica',
    raHoras: cuerpo.raHoras,
    decGrados: cuerpo.decGrados,
  };
}

interface MiniaturaPlanetaProps {
  id: string;
  nombre: string;
  color: string;
  tema: TemaVisual;
}

const RGB_AURA_PLANETA_OSCURO: Readonly<Record<string, string>> = {
  Sun: '251, 191, 36',
  Moon: '203, 213, 225',
  Mercury: '203, 213, 225',
  Venus: '254, 240, 138',
  Mars: '248, 113, 113',
  Jupiter: '251, 146, 60',
  Saturn: '253, 224, 71',
  Uranus: '103, 232, 249',
  Neptune: '96, 165, 250',
};

const RGB_AURA_PLANETA_CLARO: Readonly<Record<string, string>> = {
  Sun: '217, 119, 6',
  Moon: '100, 116, 139',
  Mercury: '100, 116, 139',
  Venus: '202, 138, 4',
  Mars: '220, 38, 38',
  Jupiter: '217, 119, 6',
  Saturn: '202, 138, 4',
  Uranus: '8, 145, 178',
  Neptune: '37, 99, 235',
};

/**
 * Calcula el estilo radial ambiental sutil alrededor de cada cuerpo planetario o lunar.
 * En Filtro Rojo (`tema === 'rojo'`) emplea estrictamente rojo tenue `rgba(220, 38, 38, 0.22)`.
 */
function obtenerEstiloAuraPlaneta(id: string, tema: TemaVisual): CSSProperties {
  if (tema === 'rojo') {
    return {
      backgroundImage:
        'radial-gradient(circle, rgba(220, 38, 38, 0.22) 0%, rgba(153, 27, 27, 0.1) 56%, transparent 76%)',
      boxShadow: '0 0 18px -2px rgba(220, 38, 38, 0.22)',
    };
  }

  const esClaro = tema === 'claro';
  const rgb = esClaro
    ? (RGB_AURA_PLANETA_CLARO[id] ?? '2, 132, 199')
    : (RGB_AURA_PLANETA_OSCURO[id] ?? '148, 163, 184');
  const alfaCentro = esClaro ? 0.22 : 0.34;
  const alfaMedio = esClaro ? 0.09 : 0.14;
  const alfaSombra = esClaro ? 0.24 : 0.32;

  return {
    backgroundImage: `radial-gradient(circle, rgba(${rgb}, ${alfaCentro}) 0%, rgba(${rgb}, ${alfaMedio}) 58%, transparent 78%)`,
    boxShadow: `0 0 18px -3px rgba(${rgb}, ${alfaSombra})`,
  };
}

function MiniaturaPlaneta({ id, nombre, color, tema }: Readonly<MiniaturaPlanetaProps>) {
  const urlFoto = obtenerUrlFotografiaAstro(id);
  const [urlCargada, setUrlCargada] = useState<string | null>(null);
  const [urlConError, setUrlConError] = useState<string | null>(null);
  const imagenRef = useRef<HTMLImageElement | null>(null);

  const imagenCargada = Boolean(urlFoto) && urlCargada === urlFoto;
  const mostrarFoto = Boolean(urlFoto) && urlConError !== urlFoto;
  const estiloAura = obtenerEstiloAuraPlaneta(id, tema);

  useEffect(() => {
    if (!urlFoto || imagenCargada || !mostrarFoto) return;
    const img = imagenRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      const frameId = window.requestAnimationFrame(() => {
        setUrlCargada(urlFoto);
      });
      return () => {
        window.cancelAnimationFrame(frameId);
      };
    }
    return undefined;
  }, [urlFoto, imagenCargada, mostrarFoto]);

  return (
    <div
      data-aura-planeta={id}
      style={estiloAura}
      className="relative w-15 h-15 rounded-full p-[3px] shrink-0 flex items-center justify-center transition-shadow duration-200 motion-reduce:transition-none"
    >
      <div className="w-full h-full rounded-full overflow-hidden bg-black flex items-center justify-center">
        {mostrarFoto && urlFoto ? (
          <img
            ref={imagenRef}
            src={urlFoto}
            alt={`Fotografía real de ${nombre}`}
            draggable={false}
            decoding="async"
            onLoad={() => setUrlCargada(urlFoto)}
            onError={() => setUrlConError(urlFoto)}
            style={
              tema === 'rojo'
                ? { filter: `url(#${ID_FILTRO_ROJO_ASTRONOMICO})` }
                : undefined
            }
            className={`w-full h-full object-contain bg-black select-none transition-opacity duration-150 motion-reduce:transition-none ${
              imagenCargada ? 'opacity-100' : 'opacity-0'
            } ${id === 'Saturn' ? 'p-0.5' : ''}`}
          />
        ) : (
          <span
            aria-hidden="true"
            className="w-5 h-5 rounded-full inline-block"
            style={{ backgroundColor: tema === 'rojo' ? '#ef4444' : color }}
          />
        )}
      </div>
    </div>
  );
}

export interface PanelSistemaSolarProps {
  claseTarjeta: string;
  claseHoverTarjeta: string;
}

export function PanelSistemaSolar({
  claseTarjeta,
  claseHoverTarjeta,
}: PanelSistemaSolarProps) {
  const {
    tema,
    cuerpos,
    ubicacion,
    coordinates,
    fechaMediodiaCivil,
    lunarData,
    astroSeleccionado,
    seleccionarAstro,
    irACieloConAstro,
    transitoSeleccionado,
    idsEnSesion,
    toggleObjetivo,
    abrirBrujula,
  } = useObservatorio();

  const idPanelModo = useId();
  const idSliderOrrery = useId();
  const listaPlanetasRef = useRef<HTMLDivElement | null>(null);
  const { activa: secuenciaActiva, movimientoReducido } = useSecuenciaCinetica(listaPlanetasRef);

  // Conmutador entre Vista actual y Orrery 3D
  const [modoPanel, setModoPanel] = useState<ModoPanelSistemaSolar>('actual');

  // Estado temporal y de cámara del Orrery completamente aislado del Time-Lapse de la Bóveda
  const [offsetDiasOrrery, setOffsetDiasOrrery] = useState<number>(0);
  const [reproduciendoOrrery, setReproduciendoOrrery] = useState<boolean>(false);
  const [velocidadDiasSeg, setVelocidadDiasSeg] = useState<VelocidadOrreryDiasSeg>(30);
  const [escalaOrrery, setEscalaOrrery] = useState<EscalaOrrery>('comprimida');
  const [planetaOrreryId, setPlanetaOrreryId] = useState<string>('Saturn');
  const [camaraOrrery, setCamaraOrrery] = useState<EstadoCamaraOrrery>(CAMARA_ORRERY_INICIAL);

  const rafVueloCamaraRef = useRef<number | null>(null);

  const cancelarVueloCamara = useCallback(() => {
    if (rafVueloCamaraRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafVueloCamaraRef.current);
      rafVueloCamaraRef.current = null;
    }
  }, []);

  // Limpieza estricta del rAF de vuelo de cámara al desmontar, salir del modo Orrery o ir a segundo plano
  useEffect(() => {
    if (modoPanel !== 'orrery') {
      cancelarVueloCamara();
    }
    const manejarVisibilidad = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        cancelarVueloCamara();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', manejarVisibilidad);
    }
    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', manejarVisibilidad);
      }
      cancelarVueloCamara();
    };
  }, [modoPanel, cancelarVueloCamara]);

  // Bucle de reproducción temporal del Orrery con requestAnimationFrame (pausa real en segundo plano)
  useEffect(() => {
    if (modoPanel !== 'orrery' || !reproduciendoOrrery) return undefined;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      return undefined;
    }

    let idFrame = 0;
    let tiempoPrevioMs: number | null = null;

    const avanzar = (marcaMs: number) => {
      if (typeof document !== 'undefined' && document.hidden) {
        idFrame = 0;
        tiempoPrevioMs = null;
        return;
      }
      if (tiempoPrevioMs !== null) {
        const dtSeg = Math.min(0.1, Math.max(0, (marcaMs - tiempoPrevioMs) / 1000));
        setOffsetDiasOrrery((prev) => {
          const siguiente = prev + dtSeg * velocidadDiasSeg;
          if (siguiente >= DIAS_MAX_SCRUBBER_ORRERY) {
            setReproduciendoOrrery(false);
            return DIAS_MAX_SCRUBBER_ORRERY;
          }
          return acotarOffsetDiasOrrery(siguiente);
        });
      }
      tiempoPrevioMs = marcaMs;
      idFrame = window.requestAnimationFrame(avanzar);
    };

    const sincronizarVisibilidad = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        if (idFrame !== 0) {
          window.cancelAnimationFrame(idFrame);
          idFrame = 0;
        }
        tiempoPrevioMs = null;
        return;
      }
      if (idFrame === 0) {
        tiempoPrevioMs = null;
        idFrame = window.requestAnimationFrame(avanzar);
      }
    };

    sincronizarVisibilidad();

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', sincronizarVisibilidad);
    }

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', sincronizarVisibilidad);
      }
      if (idFrame !== 0) {
        window.cancelAnimationFrame(idFrame);
        idFrame = 0;
      }
    };
  }, [modoPanel, reproduciendoOrrery, velocidadDiasSeg]);

  // Fecha simulada del Orrery anclada a fechaMediodiaCivil (día civil IANA, aislada del Time-Lapse)
  const fechaOrrery = useMemo(
    () => calcularFechaConOffsetOrrery(fechaMediodiaCivil, offsetDiasOrrery),
    [fechaMediodiaCivil, offsetDiasOrrery]
  );

  const estadoOrrery = useMemo(
    () =>
      modoPanel === 'orrery' ? calcularEstadoOrrery(fechaOrrery, escalaOrrery) : null,
    [modoPanel, fechaOrrery, escalaOrrery]
  );

  const anioOrreryUtc = fechaOrrery.getUTCFullYear();
  const trayectoriasOrrery = useMemo(
    () =>
      modoPanel === 'orrery'
        ? calcularTrayectoriasOrbitales(new Date(Date.UTC(anioOrreryUtc, 6, 1)))
        : [],
    [modoPanel, anioOrreryUtc]
  );

  const cuerpoOrrerySeleccionado = useMemo(() => {
    if (!estadoOrrery) return null;
    return (
      estadoOrrery.cuerpos.find((c) => c.id === planetaOrreryId) ??
      estadoOrrery.cuerpos[0] ??
      null
    );
  }, [estadoOrrery, planetaOrreryId]);

  const alineacionSeleccionada = useMemo(() => {
    if (!estadoOrrery || !cuerpoOrrerySeleccionado) return null;
    return estadoOrrery.alineaciones[cuerpoOrrerySeleccionado.id] ?? null;
  }, [estadoOrrery, cuerpoOrrerySeleccionado]);

  const volarCamaraHaciaObjetivo = useCallback(
    (destino: { x: number; y: number; z: number; zoomObjetivo?: number }) => {
      cancelarVueloCamara();
      const reducir = movimientoReducido || detectarMovimientoReducido();

      if (
        reducir ||
        typeof window === 'undefined' ||
        typeof window.requestAnimationFrame !== 'function'
      ) {
        setCamaraOrrery((prev) => ({
          ...prev,
          objetivoX: destino.x,
          objetivoY: destino.y,
          objetivoZ: destino.z,
          zoom: destino.zoomObjetivo ?? prev.zoom,
        }));
        return;
      }

      const duracionMs = 460;
      let inicioMs: number | null = null;
      let origen: EstadoCamaraOrrery | null = null;

      const animar = (marcaMs: number) => {
        if (inicioMs === null) inicioMs = marcaMs;
        const progreso = Math.min(1, (marcaMs - inicioMs) / duracionMs);
        const factor = 1 - Math.pow(1 - progreso, 3);

        setCamaraOrrery((prev) => {
          if (origen === null) origen = prev;
          const base = origen;
          const zoomFinal = destino.zoomObjetivo ?? base.zoom;
          return {
            ...prev,
            objetivoX: base.objetivoX + (destino.x - base.objetivoX) * factor,
            objetivoY: base.objetivoY + (destino.y - base.objetivoY) * factor,
            objetivoZ: base.objetivoZ + (destino.z - base.objetivoZ) * factor,
            zoom: base.zoom + (zoomFinal - base.zoom) * factor,
          };
        });

        if (progreso < 1) {
          rafVueloCamaraRef.current = window.requestAnimationFrame(animar);
        } else {
          rafVueloCamaraRef.current = null;
        }
      };

      rafVueloCamaraRef.current = window.requestAnimationFrame(animar);
    },
    [cancelarVueloCamara, movimientoReducido]
  );

  const seleccionarPlanetaOrrery = useCallback(
    (idCuerpo: string, escalaActiva: EscalaOrrery = escalaOrrery) => {
      setPlanetaOrreryId(idCuerpo);
      if (!estadoOrrery) return;
      const cuerpo = estadoOrrery.cuerpos.find((c) => c.id === idCuerpo);
      if (!cuerpo) return;

      if (cuerpo.id === 'Sun') {
        volarCamaraHaciaObjetivo({ x: 0, y: 0, z: 0, zoomObjetivo: 1.0 });
        return;
      }

      const posEscena = escalarVectorUaAEscena(cuerpo.xUa, cuerpo.yUa, cuerpo.zUa, escalaActiva);
      volarCamaraHaciaObjetivo({
        x: posEscena.x,
        y: posEscena.y,
        z: posEscena.z,
      });
    },
    [estadoOrrery, escalaOrrery, volarCamaraHaciaObjetivo]
  );

  const cambiarEscalaOrrery = useCallback(
    (nuevaEscala: EscalaOrrery) => {
      setEscalaOrrery(nuevaEscala);
      if (!estadoOrrery) return;
      const cuerpo = estadoOrrery.cuerpos.find((c) => c.id === planetaOrreryId);
      if (!cuerpo || cuerpo.id === 'Sun') {
        volarCamaraHaciaObjetivo({ x: 0, y: 0, z: 0 });
        return;
      }
      const posEscena = escalarVectorUaAEscena(cuerpo.xUa, cuerpo.yUa, cuerpo.zUa, nuevaEscala);
      volarCamaraHaciaObjetivo({ x: posEscena.x, y: posEscena.y, z: posEscena.z });
    },
    [estadoOrrery, planetaOrreryId, volarCamaraHaciaObjetivo]
  );

  const centrarSolOrrery = useCallback(() => {
    cancelarVueloCamara();
    setPlanetaOrreryId('Sun');
    setCamaraOrrery({ ...CAMARA_ORRERY_INICIAL });
  }, [cancelarVueloCamara]);

  const ajustarZoomOrrery = useCallback(
    (factor: number) => {
      cancelarVueloCamara();
      setCamaraOrrery((prev) => ({
        ...prev,
        zoom: Math.max(
          ZOOM_MIN_ORRERY,
          Math.min(ZOOM_MAX_ORRERY, Number((prev.zoom * factor).toFixed(3)))
        ),
      }));
    },
    [cancelarVueloCamara]
  );

  const volverAHoyOrrery = useCallback(() => {
    setReproduciendoOrrery(false);
    setOffsetDiasOrrery(0);
  }, []);

  const alternarModoPanel = useCallback((nuevoModo: ModoPanelSistemaSolar) => {
    if (nuevoModo !== 'orrery') {
      setReproduciendoOrrery(false);
    }
    setModoPanel(nuevoModo);
  }, []);

  const fechaOrreryFormateada = useMemo(
    () => formatearFechaCortaEnZona(fechaOrrery, coordinates.timezone),
    [fechaOrrery, coordinates.timezone]
  );

  const puedeAbrirFichaYMapa =
    cuerpoOrrerySeleccionado !== null &&
    IDS_PLANETAS_OBSERVABLES_BOVEDA.has(cuerpoOrrerySeleccionado.id);

  return (
    <div ref={listaPlanetasRef} className="space-y-2.5">
      {tema === 'rojo' && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="absolute w-0 h-0 overflow-hidden pointer-events-none"
        >
          <defs>
            <filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
            </filter>
          </defs>
        </svg>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="etiqueta-telemetria font-semibold text-xs text-[var(--texto-secundario)]">
          Sistema Solar y Luna
        </h2>
        <button
          type="button"
          onClick={abrirBrujula}
          aria-haspopup="dialog"
          className="foco-editorial boton-hud inline-flex items-center gap-1.5 px-3 min-h-11 sm:min-h-10 rounded-lg text-xs font-medium text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none"
        >
          <Compass className="w-3.5 h-3.5 brujula-icono-animada text-[var(--acento-texto)]" aria-hidden="true" />
          Apuntar con la brújula
        </button>
      </div>

      <PestanaDeslizante
        opciones={OPCIONES_MODO_SISTEMA_SOLAR}
        valorActivo={modoPanel}
        onChange={alternarModoPanel}
        ariaLabel="Modo de visualización del Sistema Solar"
        idPanelDestino={idPanelModo}
        alturaTactilCompleta
        className="w-full"
      />

      {modoPanel === 'actual' ? (
        <div id={idPanelModo} role="tabpanel" aria-label="Vista actual del Sistema Solar y Luna">
          <RejillaEscalonada pasoMs={40} maximoMs={280} className="space-y-2.5">
        {cuerpos.map((obj, indice) => {
          const visibilidad = obtenerEstadoVisibilidadCuerpo(obj);
          const esLunaConFase =
            obj.tipo === 'luna' &&
            obj.faseLunar !== undefined &&
            obj.iluminacion !== undefined;
          const estaSeleccionado =
            astroSeleccionado?.categoria === 'cuerpo' && astroSeleccionado.id === obj.id;
          const claseSeleccion = estaSeleccionado
            ? obtenerClaseTarjetaSeleccionada(tema)
            : '';
          const objetivoPlaneta = construirObjetivoPlaneta(obj);
          const estaEnPlanificador =
            objetivoPlaneta !== null && idsEnSesion.has(objetivoPlaneta.id);
          const porcentajeElevacion = calcularPorcentajeElevacion(obj.altitud);
          const fraccionElevacion = porcentajeElevacion / 100;
          const claseRellenoElevacion = obtenerClaseRellenoElevacion(obj.altitud, tema);
          const coloresArco = obtenerColoresArcoElevacion(obj.altitud, tema);
          const bandaElevacion = describirBandaElevacion(obj.altitud);
          const altitudAcotada = Math.max(0, Math.min(90, Math.round(obj.altitud)));
          const retrasoIndicadorMs = movimientoReducido
            ? 0
            : calcularRetrasoEscalonado({ indice, pasoMs: 35, maximoMs: 240 });
          const mostrarProgreso = secuenciaActiva || movimientoReducido;

          return (
            <TarjetaSpotlight
              key={obj.id}
              className={`w-full rounded-2xl tarjeta-interactiva-escritorio ${claseTarjeta} ${claseHoverTarjeta} ${claseSeleccion} ${
                estaSeleccionado ? 'opacity-100' : visibilidad.opacidad
              }`}
            >
              <button
                type="button"
                aria-pressed={estaSeleccionado}
                onClick={() => seleccionarAstro(estaSeleccionado ? null : obj.id)}
                className="w-full text-left cursor-pointer p-4"
              >
                <div className="flex items-center gap-3.5">
                  {esLunaConFase ? (
                    <div
                      data-aura-planeta="Moon"
                      style={obtenerEstiloAuraPlaneta('Moon', tema)}
                      className="relative rounded-full p-[3px] shrink-0 flex items-center justify-center transition-shadow duration-200 motion-reduce:transition-none"
                    >
                      <MoonPhase3D
                        iluminacion={obj.iluminacion ?? 0}
                        faseLunar={obj.faseLunar ?? ''}
                        anguloFase={obj.anguloFase}
                        latitud={ubicacion.latitud}
                        tema={tema}
                      />
                    </div>
                  ) : (
                    obj.tipo === 'planeta' && (
                      <MiniaturaPlaneta
                        id={obj.id}
                        nombre={obj.nombre}
                        color={obj.color}
                        tema={tema}
                      />
                    )
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
                      <span className="font-display font-semibold tracking-tight flex items-center gap-2 text-[var(--texto-principal)] min-w-0 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                          style={{
                            backgroundColor: tema === 'rojo' ? '#ef4444' : obj.color,
                          }}
                        />
                        <span className="truncate">{obj.nombre}</span>
                      </span>
                      <span
                        className={`font-mono text-[10px] px-2 py-0.5 rounded-full border shrink-0 whitespace-nowrap ${
                          obj.altitud > 5
                            ? 'border-[var(--borde-activo)] bg-[var(--acento-suave)] text-[var(--acento-texto)]'
                            : 'border-[var(--borde-sutil)] text-[var(--texto-secundario)]'
                        }`}
                      >
                        {visibilidad.etiqueta}
                      </span>
                    </div>

                    <div className="dato-tabular text-xs flex flex-wrap items-center justify-between gap-2 text-[var(--texto-secundario)] font-mono">
                      <span className="flex items-center gap-1 text-[var(--texto-principal)]">
                        <Compass className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                        {obj.direccion} (
                        <NumeroAnimado
                          valor={obj.acimut}
                          decimales={obtenerDecimalesNumero(obj.acimut)}
                          sufijo="°"
                        />
                        )
                      </span>
                      <span>
                        Alt:{' '}
                        <NumeroAnimado
                          valor={obj.altitud}
                          decimales={obtenerDecimalesNumero(obj.altitud)}
                          sufijo="°"
                        />
                      </span>
                      <span>
                        Mag: <NumeroAnimado valor={obj.magnitud} decimales={1} />
                      </span>
                      {obj.faseLunar && obj.iluminacion !== undefined && (
                        <span>
                          {obj.faseLunar} (
                          <NumeroAnimado valor={obj.iluminacion} decimales={0} sufijo="%" />)
                        </span>
                      )}
                    </div>

                    {/* Arco SVG y barra visual HUD de elevación sobre el horizonte (0° a 90°) */}
                    <div className="mt-2 space-y-1" data-elevacion-planeta={obj.id}>
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--texto-secundario)]">
                        <span className="inline-flex items-center gap-1.5">
                          <svg
                            width="22"
                            height="13"
                            viewBox="0 0 22 13"
                            aria-hidden="true"
                            focusable="false"
                            data-arco-elevacion={obj.id}
                            className="shrink-0 overflow-visible"
                          >
                            <path
                              d="M 2 11 A 9 9 0 0 1 20 11"
                              fill="none"
                              stroke={coloresArco.pista}
                              strokeWidth={2}
                              strokeLinecap="round"
                            />
                            {porcentajeElevacion > 0 && (
                              <path
                                d="M 2 11 A 9 9 0 0 1 20 11"
                                fill="none"
                                stroke={coloresArco.arco}
                                strokeWidth={2}
                                strokeLinecap="round"
                                pathLength={1}
                                strokeDasharray="1"
                                strokeDashoffset={
                                  mostrarProgreso ? Number((1 - fraccionElevacion).toFixed(3)) : 1
                                }
                                data-movimiento-reducido={movimientoReducido ? 'true' : undefined}
                                style={
                                  movimientoReducido
                                    ? undefined
                                    : {
                                        transition: `stroke-dashoffset 520ms var(--curva-desaceleracion-orbital) ${retrasoIndicadorMs}ms`,
                                      }
                                }
                              />
                            )}
                          </svg>
                          <span className="etiqueta-telemetria text-[9px]">Elevación 0°–90°</span>
                        </span>
                        <span className="dato-tabular text-[var(--texto-principal)] truncate">
                          {obj.altitud > 0 ? (
                            <>
                              <NumeroAnimado
                                valor={obj.altitud}
                                decimales={obtenerDecimalesNumero(obj.altitud)}
                                sufijo="°"
                              />
                              {' · '}
                              {bandaElevacion}
                            </>
                          ) : (
                            bandaElevacion
                          )}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`Elevación de ${obj.nombre} sobre el horizonte`}
                        aria-valuemin={0}
                        aria-valuemax={90}
                        aria-valuenow={altitudAcotada}
                        className={`barra-telemetria w-full h-1.5 ${
                          tema === 'rojo' ? 'bg-[#450a0a]/75 border-[#991b1b]' : ''
                        }`}
                      >
                        <div
                          className={`barra-telemetria-relleno ${claseRellenoElevacion}`}
                          style={{
                            width: mostrarProgreso ? `${porcentajeElevacion}%` : '0%',
                            ...(movimientoReducido
                              ? { transition: 'none' }
                              : {
                                  transitionDelay: `${retrasoIndicadorMs}ms`,
                                }),
                            ...(tema === 'rojo'
                              ? {
                                  backgroundImage:
                                    'linear-gradient(90deg, #991b1b 0%, #dc2626 55%, #ef4444 100%)',
                                }
                              : {}),
                          }}
                        />
                      </div>
                    </div>

                    {obj.tipo === 'luna' && lunarData && (
                      <div className="dato-tabular mt-1.5 text-[11px] font-mono opacity-75 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>
                          Edad: <NumeroAnimado valor={lunarData.ageDays} decimales={1} sufijo=" d" />
                        </span>
                        <span>
                          Orto:{' '}
                          {formatearHoraEnZona(
                            lunarData.moonrise,
                            coordinates.timezone,
                            TEXTO_SIN_ORTO
                          )}
                        </span>
                        <span>
                          Ocaso:{' '}
                          {formatearHoraEnZona(
                            lunarData.moonset,
                            coordinates.timezone,
                            TEXTO_SIN_OCASO
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {estaSeleccionado && transitoSeleccionado && (
                  <div className="dato-tabular mt-2.5 pt-2 border-t border-current/15 text-xs font-mono flex flex-wrap items-center justify-between gap-2 opacity-90">
                    <span>
                      Salida:{' '}
                      {formatearHoraEnZona(
                        transitoSeleccionado.salida,
                        coordinates.timezone,
                        TEXTO_SIN_ORTO
                      )}
                    </span>
                    <span>
                      Culminación:{' '}
                      {formatearHoraEnZona(
                        transitoSeleccionado.culminacion,
                        coordinates.timezone,
                        '—'
                      )}
                      {transitoSeleccionado.alturaMaxima !== null
                        ? ` (${transitoSeleccionado.alturaMaxima}°)`
                        : ''}
                    </span>
                    <span>
                      Puesta:{' '}
                      {formatearHoraEnZona(
                        transitoSeleccionado.puesta,
                        coordinates.timezone,
                        TEXTO_SIN_OCASO
                      )}
                    </span>
                  </div>
                )}
              </button>

              {objetivoPlaneta && (
                <div className="px-4 pb-3.5 pt-0 flex justify-end">
                  <button
                    type="button"
                    aria-pressed={estaEnPlanificador}
                    onClick={() => toggleObjetivo(objetivoPlaneta)}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonObjetivoPlaneta(
                      tema,
                      estaEnPlanificador
                    )}`}
                  >
                    {estaEnPlanificador ? (
                      <BookmarkCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>Objetivo esta noche</span>
                  </button>
                </div>
              )}
            </TarjetaSpotlight>
          );
        })}
          </RejillaEscalonada>
        </div>
      ) : modoPanel === 'fenomenos' ? (
        <div
          id={idPanelModo}
          role="tabpanel"
          aria-label="Fenómenos planetarios de Júpiter y Saturno"
        >
          <Suspense fallback={<CargadorDiferido etiqueta="Cargando fenómenos planetarios…" />}>
            <PanelFenomenosPlanetarios />
          </Suspense>
        </div>
      ) : (
        <div
          id={idPanelModo}
          role="tabpanel"
          aria-label="Planetario Orrery 3D del Sistema Solar"
          className="space-y-3"
        >
          {/* Barra superior de escena: escala radial y controles de cámara */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PestanaDeslizante
              opciones={OPCIONES_ESCALA_ORRERY}
              valorActivo={escalaOrrery}
              onChange={cambiarEscalaOrrery}
              ariaLabel="Escala radial del Orrery 3D"
              alturaTactilCompleta
              className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px]"
            />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={centrarSolOrrery}
                aria-label="Centrar cámara en el Sol"
                className={`foco-editorial inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipOrrery(
                  tema,
                  planetaOrreryId === 'Sun'
                )}`}
              >
                <Sun className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Centrar Sol</span>
              </button>
              <button
                type="button"
                onClick={() => ajustarZoomOrrery(1 / 1.25)}
                aria-label="Alejar zoom del Orrery 3D"
                className="foco-editorial boton-hud grid place-items-center min-w-11 min-h-11 rounded-xl text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => ajustarZoomOrrery(1.25)}
                aria-label="Acercar zoom del Orrery 3D"
                className="foco-editorial boton-hud grid place-items-center min-w-11 min-h-11 rounded-xl text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Lienzo 3D diferido (chunk independiente) */}
          {estadoOrrery && (
            <Suspense fallback={<CargadorDiferido etiqueta="Cargando Orrery 3D…" />}>
              <Orrery3DCanvas
                tema={tema}
                cuerpos={estadoOrrery.cuerpos}
                trayectorias={trayectoriasOrrery}
                escala={escalaOrrery}
                planetaSeleccionadoId={planetaOrreryId}
                onSeleccionarPlaneta={(id) => seleccionarPlanetaOrrery(id)}
                camara={camaraOrrery}
                onCambiarCamara={setCamaraOrrery}
                onInteraccionManual={cancelarVueloCamara}
              />
            </Suspense>
          )}

          {/* Tira rápida de selección de astros con vuelo suave de cámara */}
          {estadoOrrery && (
            <div
              role="group"
              aria-label="Selección rápida de planetas en el Orrery"
              className="flex flex-wrap gap-1.5"
            >
              {estadoOrrery.cuerpos.map((cuerpo) => {
                const activo = cuerpo.id === planetaOrreryId;
                return (
                  <button
                    key={cuerpo.id}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => seleccionarPlanetaOrrery(cuerpo.id)}
                    className={`foco-editorial inline-flex items-center gap-1.5 px-2.5 min-h-11 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipOrrery(
                      tema,
                      activo
                    )}`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: obtenerColorCuerpoOrrery(cuerpo, tema) }}
                    />
                    <span>{cuerpo.nombre}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Scrubber temporal cinemático aislado del Time-Lapse de la Bóveda */}
          <TarjetaSpotlight
            desactivarSpotlight
            className={`rounded-2xl p-3.5 space-y-3 ${claseTarjeta}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                  Época simulada ({coordinates.timezone})
                </p>
                <p
                  data-orrery-fecha="true"
                  className="dato-tabular font-mono text-sm font-semibold text-[var(--texto-principal)]"
                >
                  {fechaOrreryFormateada}{' '}
                  <span className="text-xs font-normal text-[var(--texto-secundario)]">
                    ({formatearDesfaseDias(offsetDiasOrrery)})
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setReproduciendoOrrery((prev) => !prev)}
                  aria-pressed={reproduciendoOrrery}
                  className={`foco-editorial inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipOrrery(
                    tema,
                    reproduciendoOrrery
                  )}`}
                >
                  {reproduciendoOrrery ? (
                    <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{reproduciendoOrrery ? 'Pausar' : 'Reproducir'}</span>
                </button>

                <button
                  type="button"
                  onClick={volverAHoyOrrery}
                  className="foco-editorial boton-hud inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl text-xs font-medium text-[var(--texto-principal)] cursor-pointer motion-reduce:transition-none"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Hoy</span>
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={idSliderOrrery}
                className="sr-only"
              >
                Desplazamiento temporal del Orrery en días (±10 años)
              </label>
              <input
                id={idSliderOrrery}
                type="range"
                min={-DIAS_MAX_SCRUBBER_ORRERY}
                max={DIAS_MAX_SCRUBBER_ORRERY}
                step={1}
                value={Math.round(offsetDiasOrrery)}
                onChange={(evento) => {
                  setReproduciendoOrrery(false);
                  setOffsetDiasOrrery(acotarOffsetDiasOrrery(Number(evento.target.value)));
                }}
                aria-label="Desplazamiento temporal del Orrery en días"
                className={`rango-hud foco-editorial w-full min-h-11 ${
                  tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-principal)]'
                }`}
              />
              <div className="dato-tabular flex items-center justify-between font-mono text-[10px] text-[var(--texto-secundario)]">
                <span>−10 años</span>
                <span>Hoy</span>
                <span>+10 años</span>
              </div>
            </div>

            <div
              role="group"
              aria-label="Velocidad de simulación orbital"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)] mr-1">
                Velocidad
              </span>
              {VELOCIDADES_ORRERY.map((vel) => {
                const activa = velocidadDiasSeg === vel;
                return (
                  <button
                    key={vel}
                    type="button"
                    aria-pressed={activa}
                    onClick={() => setVelocidadDiasSeg(vel)}
                    className={`foco-editorial dato-tabular font-mono px-2.5 min-h-11 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipOrrery(
                      tema,
                      activa
                    )}`}
                  >
                    {vel}d/s
                  </button>
                );
              })}
            </div>
          </TarjetaSpotlight>

          {/* Panel de telemetría sincronizada estilo consola JPL y saltos directos */}
          {cuerpoOrrerySeleccionado && (
            <section
              aria-label={`Telemetría orbital de ${cuerpoOrrerySeleccionado.nombre}`}
              className={`superficie-hud hud-esquinas ${
                tema === 'rojo' ? 'hud-rojo' : tema === 'claro' ? 'hud-claro' : 'hud-oscuro'
              } rounded-2xl p-4 space-y-3.5`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="etiqueta-telemetria text-[9px] text-[var(--acento-texto)]">
                    Telemetría orbital · JPL
                  </p>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: obtenerColorCuerpoOrrery(cuerpoOrrerySeleccionado, tema),
                      }}
                    />
                    <h3 className="font-display font-semibold text-base text-[var(--texto-principal)] truncate">
                      {cuerpoOrrerySeleccionado.nombre}
                    </h3>
                  </div>
                </div>

                {alineacionSeleccionada &&
                  cuerpoOrrerySeleccionado.id !== 'Sun' &&
                  cuerpoOrrerySeleccionado.id !== 'Earth' && (
                    <span
                      className={`dato-tabular font-mono text-[10px] px-2.5 py-0.5 rounded-full border shrink-0 ${obtenerClaseBadgeAlineacion(
                        tema,
                        alineacionSeleccionada.etiqueta
                      )}`}
                    >
                      {formatearEtiquetaAlineacion(alineacionSeleccionada.etiqueta)} ·{' '}
                      {alineacionSeleccionada.elongacionDeg.toFixed(1)}°
                    </span>
                  )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 pt-3 border-t border-[var(--borde-separador)]">
                <div className="min-w-0">
                  <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
                    Distancia al Sol
                  </p>
                  <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                    <NumeroAnimado
                      valor={cuerpoOrrerySeleccionado.distanciaSolUa}
                      decimales={2}
                    />
                    <span className="font-mono text-[11px] font-medium text-[var(--texto-secundario)] ml-1">
                      UA
                    </span>
                  </p>
                  <p className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate">
                    Tierra {cuerpoOrrerySeleccionado.distanciaTierraUa.toFixed(2)} UA
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
                    Elongación
                  </p>
                  <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                    {alineacionSeleccionada &&
                    cuerpoOrrerySeleccionado.id !== 'Sun' &&
                    cuerpoOrrerySeleccionado.id !== 'Earth' ? (
                      <NumeroAnimado
                        valor={alineacionSeleccionada.elongacionDeg}
                        decimales={1}
                        sufijo="°"
                      />
                    ) : (
                      '—'
                    )}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate">
                    {alineacionSeleccionada &&
                    cuerpoOrrerySeleccionado.id !== 'Sun' &&
                    cuerpoOrrerySeleccionado.id !== 'Earth'
                      ? formatearEtiquetaAlineacion(alineacionSeleccionada.etiqueta)
                      : cuerpoOrrerySeleccionado.id === 'Sun'
                        ? 'Origen heliocéntrico'
                        : 'Punto de observación'}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
                    Fase / Brillo
                  </p>
                  <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                    {cuerpoOrrerySeleccionado.faseIluminada !== null ? (
                      <NumeroAnimado
                        valor={cuerpoOrrerySeleccionado.faseIluminada * 100}
                        decimales={0}
                        sufijo="%"
                      />
                    ) : (
                      '—'
                    )}
                  </p>
                  <p className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate">
                    {cuerpoOrrerySeleccionado.magnitudAparente !== null
                      ? `Mag ${cuerpoOrrerySeleccionado.magnitudAparente.toFixed(1)}`
                      : 'Sin mag. aparente'}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)]">
                    Ritmo / Época
                  </p>
                  <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                    {velocidadDiasSeg}
                    <span className="font-mono text-[11px] font-medium text-[var(--texto-secundario)] ml-1">
                      d/s
                    </span>
                  </p>
                  <p className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)] mt-0.5 truncate">
                    {fechaOrreryFormateada} · {coordinates.timezone}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--borde-separador)]">
                <button
                  type="button"
                  disabled={!puedeAbrirFichaYMapa}
                  onClick={() => {
                    if (!puedeAbrirFichaYMapa) return;
                    seleccionarAstro(cuerpoOrrerySeleccionado.id, { abrirFicha: true });
                  }}
                  className="foco-editorial boton-hud flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 min-h-11 rounded-xl text-xs font-medium whitespace-nowrap text-[var(--texto-principal)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed motion-reduce:transition-none"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0 text-[var(--acento-texto)]" aria-hidden="true" />
                  <span>Ver ficha</span>
                </button>

                <button
                  type="button"
                  disabled={!puedeAbrirFichaYMapa}
                  onClick={() => {
                    if (!puedeAbrirFichaYMapa) return;
                    irACieloConAstro(cuerpoOrrerySeleccionado.id, undefined, {
                      abrirFicha: false,
                    });
                  }}
                  className={`foco-editorial flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseChipOrrery(
                    tema,
                    puedeAbrirFichaYMapa
                  )}`}
                >
                  <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Ubicar en Bóveda</span>
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

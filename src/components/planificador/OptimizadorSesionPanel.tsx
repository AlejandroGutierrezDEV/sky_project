import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Clock,
  Compass,
  Download,
  Moon,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { obtenerObjetoNgcIcPorId } from '../../data/ngcIcCurado';
import type { EntradaObjetivoSesion } from '../../hooks/usePlanificadorSesion';
import type {
  BloqueHorarioIcsSesion,
  ClaveDiaCivil,
  ObjetivoSecuenciaOptimizada,
  PerfilHorizonteLocal,
  PerfilSesionAuto,
  ResultadoOptimizacionSesion,
  TemaVisual,
  Ubicacion,
} from '../../types/astronomy';
import { exportarSecuenciaNocturnaIcs } from '../../utils/exportarCalendarioIcs';
import { normalizarEscalaBortle } from '../../utils/astronomia/calidadCielo';
import {
  ETIQUETAS_PERFIL_SESION,
  descargarSecuenciaOptimizadaMarkdown,
  optimizarSecuenciaNocturna,
} from '../../utils/astronomia/optimizadorSesion';
import { generarFirmaPerfilHorizonte } from '../../utils/astronomia/perfilHorizonte';
import { normalizarZonaHoraria } from '../../utils/lunarCalculations';
import { NumeroAnimado } from '../ui/NumeroAnimado';

export interface OptimizadorSesionPanelProps {
  tema: TemaVisual;
  ubicacion: Ubicacion;
  claveDiaCivil: ClaveDiaCivil;
  idsEnSesion: ReadonlySet<string>;
  perfilHorizonte?: PerfilHorizonteLocal;
  onCargarEnPlanificador: (entradas: readonly EntradaObjetivoSesion[]) => number;
  onIrAHojaObservacion?: () => void;
}

const OPCIONES_PERFIL: ReadonlyArray<{ valor: PerfilSesionAuto; etiqueta: string }> = [
  { valor: 'visual_principiante', etiqueta: ETIQUETAS_PERFIL_SESION.visual_principiante },
  { valor: 'cielo_profundo', etiqueta: ETIQUETAS_PERFIL_SESION.cielo_profundo },
  {
    valor: 'astrofoto_banda_estrecha',
    etiqueta: ETIQUETAS_PERFIL_SESION.astrofoto_banda_estrecha,
  },
];

const OPCIONES_DURACION: ReadonlyArray<{ minutos: number; etiqueta: string }> = [
  { minutos: 60, etiqueta: '60 min (1 h)' },
  { minutos: 120, etiqueta: '120 min (2 h)' },
  { minutos: 180, etiqueta: '180 min (3 h)' },
  { minutos: 240, etiqueta: '240 min (4 h)' },
  { minutos: 300, etiqueta: '300 min (5 h)' },
  { minutos: 360, etiqueta: '360 min (6 h)' },
];

const OPCIONES_ALTITUD: readonly number[] = [15, 20, 25, 30, 40];
const OPCIONES_MAX_OBJETIVOS: readonly number[] = [3, 4, 5, 6, 8, 10, 12];

function obtenerClaseFoco(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] [color-scheme:dark] focus:border-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 focus:border-sky-600';
  }
  return 'border-slate-700 bg-slate-900/90 text-slate-100 [color-scheme:dark] focus:border-cyan-400';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a] text-[#ef4444] hover:bg-[#7f1d1d]/70';
  }
  if (tema === 'claro') {
    return 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700';
  }
  return 'border-cyan-400/50 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]/70';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseAcento(tema: TemaVisual): string {
  if (tema === 'rojo') return 'text-[#ef4444]';
  if (tema === 'claro') return 'text-sky-700';
  return 'text-cyan-300';
}

function obtenerClaseTarjetaObjetivo(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900';
  }
  return 'border-slate-700/80 bg-slate-900/65 text-slate-100';
}

function obtenerClaseInsigniaCatalogo(
  tema: TemaVisual,
  catalogo: 'messier' | 'ngc_ic'
): string {
  if (tema === 'rojo') {
    return catalogo === 'ngc_ic'
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    return catalogo === 'ngc_ic'
      ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
      : 'border-sky-300 bg-sky-50 text-sky-900';
  }
  return catalogo === 'ngc_ic'
    ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200'
    : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200';
}

function obtenerClaseInsigniaPuntuacion(tema: TemaVisual, puntuacion: number): string {
  if (tema === 'rojo') {
    return puntuacion >= 70
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    if (puntuacion >= 75) return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    if (puntuacion >= 50) return 'border-amber-300 bg-amber-50 text-amber-900';
    return 'border-rose-300 bg-rose-50 text-rose-900';
  }
  if (puntuacion >= 75) return 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
  if (puntuacion >= 50) return 'border-amber-500/45 bg-amber-500/15 text-amber-200';
  return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
}

function obtenerClaseAviso(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a]/55 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-amber-300 bg-amber-50 text-amber-950';
  }
  return 'border-amber-500/40 bg-amber-500/10 text-amber-100';
}

function obtenerClaseAvisoExito(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a]/60 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-emerald-300 bg-emerald-50 text-emerald-950';
  }
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
}

function obtenerClasePistaTimeline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-[#7f1d1d] bg-[#000000]';
  if (tema === 'claro') return 'border-slate-300 bg-slate-200';
  return 'border-slate-700/80 bg-slate-950/90';
}

function obtenerClaseBarraTimeline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-[#dc2626] border border-[#ef4444]';
  if (tema === 'claro') return 'bg-sky-600';
  return 'bg-cyan-400';
}

function obtenerClaseSwitchPista(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#7f1d1d]'
      : 'border-[#991b1b] bg-[#000000]';
  }
  if (tema === 'claro') {
    return activo
      ? 'border-sky-600 bg-sky-600'
      : 'border-slate-300 bg-slate-200';
  }
  return activo
    ? 'border-cyan-400 bg-cyan-500'
    : 'border-slate-600 bg-slate-800';
}

function obtenerClaseSwitchPulgar(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo ? 'bg-[#ef4444] translate-x-5' : 'bg-[#991b1b] translate-x-0.5';
  }
  return activo ? 'bg-white translate-x-5' : 'bg-white translate-x-0.5';
}

function parsearMinutosNocturnos(horaTexto: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(horaTexto.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return null;
  const horasPivote = h < 12 ? h + 24 : h;
  return horasPivote * 60 + min;
}

function calcularPosicionBarraTemporal(
  inicioVentanaLocal: string,
  finVentanaLocal: string,
  horaInicioLocal: string,
  horaFinLocal: string
): { inicioPct: number; anchoPct: number } {
  const vIni = parsearMinutosNocturnos(inicioVentanaLocal);
  const vFin = parsearMinutosNocturnos(finVentanaLocal);
  const oIni = parsearMinutosNocturnos(horaInicioLocal);
  const oFin = parsearMinutosNocturnos(horaFinLocal);

  if (vIni === null || vFin === null || oIni === null || oFin === null || vFin <= vIni) {
    return { inicioPct: 0, anchoPct: 100 };
  }

  const total = vFin - vIni;
  const inicioPct = Math.max(0, Math.min(100, ((oIni - vIni) / total) * 100));
  const finPct = Math.max(inicioPct, Math.min(100, ((oFin - vIni) / total) * 100));
  const anchoPct = Math.max(3, Math.min(100 - inicioPct, finPct - inicioPct));

  return {
    inicioPct: Number(inicioPct.toFixed(1)),
    anchoPct: Number(anchoPct.toFixed(1)),
  };
}

function construirEntradasPlanificador(
  objetivos: readonly ObjetivoSecuenciaOptimizada[]
): EntradaObjetivoSesion[] {
  const entradas: EntradaObjetivoSesion[] = [];

  for (const obj of objetivos) {
    if (obj.catalogo === 'messier') {
      const messier = CATALOGO_MESSIER.find((m) => m.id === obj.id);
      if (!messier) continue;
      entradas.push({
        id: `messier-${messier.id}`,
        codigo: messier.id,
        nombre: messier.nombreComun ?? messier.nombreNGC,
        categoria: 'messier',
        magnitud: messier.magnitud,
        constelacion: obtenerNombreConstelacionIAU(messier.constelacionIAU),
        raHoras: messier.raHoras,
        decGrados: messier.decGrados,
        notas: `Ventana sugerida ${obj.horaInicioLocal}–${obj.horaFinLocal} (${obj.minutosAsignados} min). ${obj.razonSeleccion}`,
      });
    } else {
      const ngc = obtenerObjetoNgcIcPorId(obj.id);
      if (!ngc) continue;
      entradas.push({
        id: `ngc_ic-${ngc.id}`,
        codigo: ngc.designacion,
        nombre: ngc.nombreComun,
        categoria: 'ngc_ic',
        magnitud: ngc.magnitud,
        constelacion: obtenerNombreConstelacionIAU(ngc.constelacion),
        raHoras: ngc.raHoras,
        decGrados: ngc.decGrados,
        notas: `Ventana sugerida ${obj.horaInicioLocal}–${obj.horaFinLocal} (${obj.minutosAsignados} min). ${obj.razonSeleccion}`,
      });
    }
  }

  return entradas;
}

export function OptimizadorSesionPanel({
  tema,
  ubicacion,
  claveDiaCivil,
  idsEnSesion,
  perfilHorizonte,
  onCargarEnPlanificador,
  onIrAHojaObservacion,
}: Readonly<OptimizadorSesionPanelProps>) {
  const idPerfil = useId();
  const idDuracion = useId();
  const idAltitud = useId();
  const idMaxObjetivos = useId();
  const idSwitchNgc = useId();

  const [perfil, setPerfil] = useState<PerfilSesionAuto>('cielo_profundo');
  const [duracionMinutos, setDuracionMinutos] = useState<number>(180);
  const [altitudMinimaDeg, setAltitudMinimaDeg] = useState<number>(25);
  const [maxObjetivos, setMaxObjetivos] = useState<number>(6);
  const [incluirNgcIc, setIncluirNgcIc] = useState<boolean>(true);
  const [resultado, setResultado] = useState<ResultadoOptimizacionSesion | null>(null);
  const [firmaResultadoGenerado, setFirmaResultadoGenerado] = useState<string | null>(null);
  const [incluyoNgcEnResultado, setIncluyoNgcEnResultado] = useState<boolean>(true);
  const [avisoAccion, setAvisoAccion] = useState<string | null>(null);
  const timeoutAvisoRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timeoutAvisoRef.current !== null) {
        globalThis.clearTimeout(timeoutAvisoRef.current);
        timeoutAvisoRef.current = null;
      }
    },
    []
  );

  const mostrarAvisoConExpiracion = (mensaje: string) => {
    setAvisoAccion(mensaje);
    if (timeoutAvisoRef.current !== null) {
      globalThis.clearTimeout(timeoutAvisoRef.current);
    }
    timeoutAvisoRef.current = globalThis.setTimeout(() => {
      setAvisoAccion(null);
      timeoutAvisoRef.current = null;
    }, 4500);
  };

  const zonaHorariaIana = normalizarZonaHoraria(
    ubicacion.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );
  const bortle = normalizarEscalaBortle(ubicacion.bortle);

  const firmaHorizonte = useMemo(
    () => generarFirmaPerfilHorizonte(perfilHorizonte),
    [perfilHorizonte]
  );

  // Firma estable por día civil + ubicación/zona IANA + parámetros + horizonte (nunca atada al reloj por segundo)
  const firmaParametrosActual = useMemo(
    () =>
      [
        claveDiaCivil,
        zonaHorariaIana,
        ubicacion.latitud.toFixed(4),
        ubicacion.longitud.toFixed(4),
        String(bortle),
        perfil,
        String(duracionMinutos),
        String(altitudMinimaDeg),
        String(maxObjetivos),
        incluirNgcIc ? '1' : '0',
        firmaHorizonte,
      ].join('|'),
    [
      claveDiaCivil,
      zonaHorariaIana,
      ubicacion.latitud,
      ubicacion.longitud,
      bortle,
      perfil,
      duracionMinutos,
      altitudMinimaDeg,
      maxObjetivos,
      incluirNgcIc,
      firmaHorizonte,
    ]
  );

  const parametrosDesactualizados =
    resultado !== null && firmaResultadoGenerado !== firmaParametrosActual;

  const claseFoco = obtenerClaseFoco(tema);
  const claseInput = obtenerClaseInput(tema);
  const claseAcento = obtenerClaseAcento(tema);

  const totalMinutosAsignados = useMemo(() => {
    if (!resultado) return 0;
    return resultado.objetivos.reduce((acc, o) => acc + o.minutosAsignados, 0);
  }, [resultado]);

  const nuevosPendientesDeCargar = useMemo(() => {
    if (!resultado) return 0;
    return resultado.objetivos.filter((obj) => {
      const prefijo = obj.catalogo === 'messier' ? 'messier-' : 'ngc_ic-';
      return !idsEnSesion.has(`${prefijo}${obj.id}`);
    }).length;
  }, [resultado, idsEnSesion]);

  const manejarGenerarSecuencia = () => {
    const calculado = optimizarSecuenciaNocturna({
      claveDiaCivil,
      latitud: ubicacion.latitud,
      longitud: ubicacion.longitud,
      zonaHorariaIana,
      bortle,
      duracionMinutos,
      altitudMinimaDeg,
      perfil,
      maxObjetivos,
      incluirNgcIc,
      perfilHorizonte,
    });
    setResultado(calculado);
    setFirmaResultadoGenerado(firmaParametrosActual);
    setIncluyoNgcEnResultado(incluirNgcIc);
    setAvisoAccion(null);
  };

  const manejarCargarEnPlanificador = () => {
    if (!resultado || resultado.objetivos.length === 0) return;
    const entradas = construirEntradasPlanificador(resultado.objetivos);
    const agregados = onCargarEnPlanificador(entradas);
    const omitidos = entradas.length - agregados;

    if (agregados > 0 && omitidos > 0) {
      setAvisoAccion(
        `Se cargaron ${agregados} objetivos nuevos en la Hoja de observación (${omitidos} ya estaban en tu plan).`
      );
    } else if (agregados > 0) {
      setAvisoAccion(
        `Se cargaron ${agregados} objetivos optimizados en la Hoja de observación.`
      );
    } else {
      setAvisoAccion('Todos los objetivos de esta secuencia ya estaban cargados en tu plan.');
    }
  };

  const bloquesIcsOptimizados = useMemo<BloqueHorarioIcsSesion[]>(() => {
    if (!resultado) return [];
    return resultado.objetivos.map((obj) => ({
      idObjetivo: `${obj.catalogo}-${obj.id}`,
      nombreObjetivo: obj.nombre,
      inicioMs: typeof obj.inicioMs === 'number' ? obj.inicioMs : Number.NaN,
      finMs: typeof obj.finMs === 'number' ? obj.finMs : Number.NaN,
      altitudMaximaGrados: obj.altitudMediaDeg,
      notas: obj.razonSeleccion,
    }));
  }, [resultado]);

  const bloquesIcsValidosCount = useMemo(
    () =>
      bloquesIcsOptimizados.filter(
        (b) =>
          Number.isFinite(b.inicioMs) &&
          Number.isFinite(b.finMs) &&
          b.finMs - b.inicioMs >= 10 * 60_000
      ).length,
    [bloquesIcsOptimizados]
  );

  const manejarExportarIcs = () => {
    if (!resultado) return;
    const exportado = exportarSecuenciaNocturnaIcs({
      origen: 'secuencia_optimizada',
      claveDiaCivil: resultado.claveDiaCivil,
      zonaHorariaIana: resultado.zonaHorariaIana,
      nombreObservatorio: ubicacion.nombre,
      latitud: ubicacion.latitud,
      longitud: ubicacion.longitud,
      bloques: bloquesIcsOptimizados,
      incluirAlarmaInicio: true,
    });
    mostrarAvisoConExpiracion(exportado.mensajeEstado);
  };

  const manejarExportarMarkdown = () => {
    if (!resultado || resultado.objetivos.length === 0) return;
    const ok = descargarSecuenciaOptimizadaMarkdown(resultado, {
      ubicacionNombre: ubicacion.nombre,
      perfil,
      bortle,
    });
    mostrarAvisoConExpiracion(
      ok
        ? 'Plan optimizado exportado en formato Markdown (.md).'
        : 'No se pudo iniciar la descarga local del archivo Markdown.'
    );
  };

  const marcarCambioParametro = () => {
    setAvisoAccion(null);
  };

  return (
    <section
      aria-label="Optimizador automático de sesión nocturna"
      className="space-y-4 min-w-0"
    >
      {/* Cabecera HUD + controles compactos */}
      <div
        className={`superficie-hud hud-esquinas hud-${tema} rounded-2xl p-4 space-y-4`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <p className={`etiqueta-telemetria text-[10px] ${claseAcento}`}>
              Generador secuencial · Messier + NGC/IC
            </p>
            <h3 className="text-sm sm:text-base font-display font-bold tracking-tight flex items-center gap-2">
              <Wand2 className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
              <span>Optimizador automático de sesiones</span>
            </h3>
            <p className="text-xs opacity-80 leading-relaxed">
              Ordena objetivos sin solapamientos para <strong>{claveDiaCivil}</strong> (
              <span className="font-mono">{zonaHorariaIana}</span> · Bortle {bortle}),
              priorizando astros que se ponen antes y penalizando brillo lunar cercano.
            </p>
          </div>
        </div>

        {/* Formulario de parámetros */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1 min-w-0">
            <label
              htmlFor={idPerfil}
              className="block etiqueta-telemetria text-[10px] opacity-80"
            >
              Perfil
            </label>
            <select
              id={idPerfil}
              value={perfil}
              onChange={(e) => {
                setPerfil(e.target.value as PerfilSesionAuto);
                marcarCambioParametro();
              }}
              className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
            >
              {OPCIONES_PERFIL.map((opcion) => (
                <option key={opcion.valor} value={opcion.valor}>
                  {opcion.etiqueta}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor={idDuracion}
              className="block etiqueta-telemetria text-[10px] opacity-80"
            >
              Duración
            </label>
            <select
              id={idDuracion}
              value={duracionMinutos}
              onChange={(e) => {
                setDuracionMinutos(Number(e.target.value));
                marcarCambioParametro();
              }}
              className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs font-mono dato-tabular ${claseInput} ${claseFoco}`}
            >
              {OPCIONES_DURACION.map((opcion) => (
                <option key={opcion.minutos} value={opcion.minutos}>
                  {opcion.etiqueta}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor={idAltitud}
              className="block etiqueta-telemetria text-[10px] opacity-80"
            >
              Altitud mínima
            </label>
            <select
              id={idAltitud}
              value={altitudMinimaDeg}
              onChange={(e) => {
                setAltitudMinimaDeg(Number(e.target.value));
                marcarCambioParametro();
              }}
              className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs font-mono dato-tabular ${claseInput} ${claseFoco}`}
            >
              {OPCIONES_ALTITUD.map((alt) => (
                <option key={alt} value={alt}>
                  {alt}° sobre el horizonte
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 min-w-0">
            <label
              htmlFor={idMaxObjetivos}
              className="block etiqueta-telemetria text-[10px] opacity-80"
            >
              Máx. objetivos
            </label>
            <select
              id={idMaxObjetivos}
              value={maxObjetivos}
              onChange={(e) => {
                setMaxObjetivos(Number(e.target.value));
                marcarCambioParametro();
              }}
              className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs font-mono dato-tabular ${claseInput} ${claseFoco}`}
            >
              {OPCIONES_MAX_OBJETIVOS.map((num) => (
                <option key={num} value={num}>
                  Hasta {num} objetivos
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Toggle NGC/IC + botón principal Generar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            id={idSwitchNgc}
            type="button"
            role="switch"
            aria-checked={incluirNgcIc}
            onClick={() => {
              setIncluirNgcIc((prev) => !prev);
              marcarCambioParametro();
            }}
            className={`inline-flex items-center gap-3 px-3 min-h-11 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
              tema
            )} ${claseFoco}`}
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors motion-reduce:transition-none ${obtenerClaseSwitchPista(
                tema,
                incluirNgcIc
              )}`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full transition-transform motion-reduce:transition-none ${obtenerClaseSwitchPulgar(
                  tema,
                  incluirNgcIc
                )}`}
              />
            </span>
            <span>Incluir catálogo NGC/IC curado</span>
          </button>

          <button
            type="button"
            onClick={manejarGenerarSecuencia}
            className={`inline-flex items-center gap-2 px-4 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
              tema
            )} ${claseFoco}`}
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {parametrosDesactualizados
                ? 'Regenerar secuencia óptima'
                : 'Generar secuencia óptima'}
            </span>
          </button>
        </div>
      </div>

      {/* Estado inicial antes de generar */}
      {resultado === null && (
        <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-current/25 bg-current/[0.03] space-y-2">
          <Compass className={`w-7 h-7 mx-auto opacity-80 ${claseAcento}`} aria-hidden="true" />
          <p className="font-display font-semibold text-sm">
            Listo para generar tu secuencia nocturna
          </p>
          <p className="text-xs opacity-75 max-w-md mx-auto leading-relaxed">
            Ajusta el perfil, duración y altitud mínima y pulsa{' '}
            <strong>«Generar secuencia óptima»</strong> para obtener un plan horario sin
            solapamientos adaptado a tu cielo Bortle {bortle}.
          </p>
        </div>
      )}

      {/* Aviso inline accesible (noches sin ventana útil, recorte horario o falta de astros) */}
      {resultado?.aviso && (
        <div
          role="status"
          className={`rounded-2xl border p-3.5 flex items-start gap-2.5 text-xs leading-relaxed ${obtenerClaseAviso(
            tema
          )}`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{resultado.aviso}</span>
        </div>
      )}

      {/* Resultados generados */}
      {resultado && resultado.objetivos.length > 0 && (
        <div className="space-y-4">
          {/* Cinta de telemetría resumen */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="superficie-elevada rounded-xl p-3 space-y-0.5 min-w-0">
              <span className="block etiqueta-telemetria text-[10px] opacity-70 truncate">
                Ventana IANA
              </span>
              <span className="dato-telemetria-xl text-base sm:text-lg block whitespace-nowrap">
                {resultado.inicioVentanaLocal}–{resultado.finVentanaLocal}
              </span>
              <span className="block text-[10px] font-mono opacity-65 truncate">
                {resultado.zonaHorariaIana}
              </span>
            </div>

            <div className="superficie-elevada rounded-xl p-3 space-y-0.5 min-w-0">
              <span className="block etiqueta-telemetria text-[10px] opacity-70 truncate">
                Objetivos
              </span>
              <span className="dato-telemetria-xl text-base sm:text-lg block">
                <NumeroAnimado valor={resultado.objetivos.length} />
              </span>
              <span className="block text-[10px] font-mono opacity-65 truncate">
                {incluyoNgcEnResultado ? 'Messier + NGC/IC' : 'Solo Messier'}
              </span>
            </div>

            <div className="superficie-elevada rounded-xl p-3 space-y-0.5 min-w-0">
              <span className="block etiqueta-telemetria text-[10px] opacity-70 truncate">
                Tiempo asignado
              </span>
              <span className="dato-telemetria-xl text-base sm:text-lg block">
                <NumeroAnimado valor={totalMinutosAsignados} sufijo=" min" />
              </span>
              <span className="block text-[10px] font-mono opacity-65 truncate">
                Sin solapamientos
              </span>
            </div>

            <div className="superficie-elevada rounded-xl p-3 space-y-0.5 min-w-0">
              <span className="block etiqueta-telemetria text-[10px] opacity-70 truncate">
                Cielo activo
              </span>
              <span className="dato-telemetria-xl text-base sm:text-lg block">
                Bortle {bortle}
              </span>
              <span className="block text-[10px] font-mono opacity-65 truncate">
                {ETIQUETAS_PERFIL_SESION[perfil]}
              </span>
            </div>
          </div>

          {/* Barra de acciones: Cargar en Planificador, Exportar .ics y Exportar plan (.md) */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={manejarCargarEnPlanificador}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                tema
              )} ${claseFoco}`}
            >
              <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                Cargar en Planificador
                {nuevosPendientesDeCargar > 0 ? ` (${nuevosPendientesDeCargar})` : ''}
              </span>
            </button>

            <button
              type="button"
              disabled={bloquesIcsValidosCount === 0}
              onClick={manejarExportarIcs}
              title={
                bloquesIcsValidosCount === 0
                  ? 'No hay franjas horarias válidas (>= 10 min) para exportar a calendario'
                  : 'Exportar secuencia optimizada a calendario (.ics)'
              }
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-40 disabled:cursor-not-allowed ${obtenerClaseBotonSecundario(
                tema
              )} ${claseFoco}`}
            >
              <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Exportar .ics</span>
            </button>

            <button
              type="button"
              onClick={manejarExportarMarkdown}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-11 min-w-0 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema
              )} ${claseFoco}`}
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Exportar plan (.md)</span>
            </button>

            {onIrAHojaObservacion && avisoAccion && (
              <button
                type="button"
                onClick={onIrAHojaObservacion}
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 min-w-0 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <span>Ver Hoja de observación</span>
              </button>
            )}
          </div>

          {avisoAccion && (
            <p
              role="status"
              aria-live="polite"
              className={`text-xs px-3.5 py-2.5 rounded-xl border ${obtenerClaseAvisoExito(
                tema
              )}`}
            >
              {avisoAccion}
            </p>
          )}

          {/* Lista secuencial ordenada de objetivos */}
          <ol className="space-y-3">
            {resultado.objetivos.map((obj) => {
              const barra = calcularPosicionBarraTemporal(
                resultado.inicioVentanaLocal,
                resultado.finVentanaLocal,
                obj.horaInicioLocal,
                obj.horaFinLocal
              );

              return (
                <li
                  key={`${obj.catalogo}-${obj.id}`}
                  className={`rounded-2xl border p-3.5 sm:p-4 space-y-2.5 ${obtenerClaseTarjetaObjetivo(
                    tema
                  )}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`inline-grid place-items-center min-w-7 h-7 px-1.5 rounded-lg border text-xs font-mono font-bold dato-tabular shrink-0 ${obtenerClaseInsigniaCatalogo(
                          tema,
                          obj.catalogo
                        )}`}
                      >
                        #{obj.orden}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h4 className="font-display font-bold text-sm sm:text-base break-words min-w-0">
                            {obj.nombre}
                          </h4>
                          <span
                            className={`text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${obtenerClaseInsigniaCatalogo(
                              tema,
                              obj.catalogo
                            )}`}
                          >
                            {obj.catalogo === 'messier' ? 'Messier' : 'NGC/IC'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] font-mono dato-tabular opacity-85">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <strong>
                              {obj.horaInicioLocal}–{obj.horaFinLocal}
                            </strong>
                            <span className="opacity-75">({obj.minutosAsignados} min)</span>
                          </span>
                          <span>Alt. media {obj.altitudMediaDeg.toFixed(1)}°</span>
                          <span className="inline-flex items-center gap-1">
                            <Moon className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Luna a {obj.separacionLunarDeg.toFixed(0)}°</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-mono font-bold dato-tabular shrink-0 ${obtenerClaseInsigniaPuntuacion(
                        tema,
                        obj.puntuacion
                      )}`}
                    >
                      {obj.puntuacion}/100
                    </span>
                  </div>

                  {/* Barra visual de ocupación temporal dentro de la ventana */}
                  <div
                    className="space-y-1"
                    aria-label={`Franja horaria asignada para ${obj.nombre}: ${obj.horaInicioLocal} a ${obj.horaFinLocal}`}
                  >
                    <div
                      className={`relative h-2 w-full rounded-full border overflow-hidden ${obtenerClasePistaTimeline(
                        tema
                      )}`}
                    >
                      <div
                        className={`absolute top-0 bottom-0 rounded-full ${obtenerClaseBarraTimeline(
                          tema
                        )}`}
                        style={{
                          left: `${barra.inicioPct}%`,
                          width: `${barra.anchoPct}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono dato-tabular opacity-65">
                      <span>{resultado.inicioVentanaLocal}</span>
                      <span>
                        {obj.horaInicioLocal}–{obj.horaFinLocal}
                      </span>
                      <span>{resultado.finVentanaLocal}</span>
                    </div>
                  </div>

                  <p className="text-xs opacity-85 leading-relaxed">{obj.razonSeleccion}</p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

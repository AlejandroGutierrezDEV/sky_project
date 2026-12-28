import { useId, useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Download,
  MapPin,
  Moon,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  ClaveDiaCivil,
  EscenarioComparacionInput,
  ModoComparacionPlan,
  NivelRiesgoLunarPlan,
  ObjetivoPlanificado,
  PerfilHorizonteLocal,
  TemaVisual,
  Ubicacion,
  UbicacionFavorita,
} from '../../types/astronomy';
import {
  compararEscenariosPlan,
  descargarComparativaMarkdown,
  desplazarClaveDiaCivil,
  formatearDeltaAltitud,
  obtenerSiglaZonaHorariaIANA,
} from '../../utils/astronomia/comparadorNoches';
import { normalizarEscalaBortle } from '../../utils/astronomia/calidadCielo';
import { formatearEtiquetaRiesgoLunar } from '../../utils/exportarSesion';
import { normalizarZonaHoraria } from '../../utils/lunarCalculations';
import { NumeroAnimado } from '../ui/NumeroAnimado';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from '../ui/PestanaDeslizante';

export interface EscenarioAplicadoPlan {
  modo: ModoComparacionPlan;
  claveDiaCivil: ClaveDiaCivil;
  zonaHorariaIana: string;
  ubicacion?: Ubicacion;
}

export interface ComparadorNochesPanelProps {
  tema: TemaVisual;
  objetivos: readonly ObjetivoPlanificado[];
  ubicacionActual: Ubicacion;
  claveDiaCivilActual: ClaveDiaCivil;
  favoritos: readonly UbicacionFavorita[];
  tieneMeteoActual?: boolean;
  perfilHorizonteActual?: PerfilHorizonteLocal;
  onAplicarEscenario?: (escenario: EscenarioAplicadoPlan) => void;
}

const OPCIONES_MODO: ReadonlyArray<OpcionPestanaDeslizante<ModoComparacionPlan>> = [
  {
    id: 'dos_noches',
    etiqueta: 'Dos noches',
    icono: <Calendar className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'dos_observatorios',
    etiqueta: 'Dos observatorios',
    icono: <MapPin className="w-3.5 h-3.5" aria-hidden="true" />,
  },
];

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

function obtenerClaseTarjetaEscenario(tema: TemaVisual, esRecomendado: boolean): string {
  if (tema === 'rojo') {
    return esRecomendado
      ? 'border-[#ef4444] bg-[#450a0a]/45 text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return esRecomendado
      ? 'border-sky-600 bg-sky-50/80 text-slate-900'
      : 'border-slate-300 bg-white text-slate-900';
  }
  return esRecomendado
    ? 'border-cyan-400/65 bg-cyan-950/35 text-slate-100'
    : 'border-slate-700/80 bg-slate-900/60 text-slate-100';
}

function obtenerClaseInsigniaRecomendado(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white';
  }
  return 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200';
}

function obtenerClaseEtiquetaLetra(tema: TemaVisual, letra: 'A' | 'B'): string {
  if (tema === 'rojo') {
    return letra === 'A'
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    return letra === 'A'
      ? 'border-sky-300 bg-sky-100 text-sky-900'
      : 'border-indigo-300 bg-indigo-100 text-indigo-900';
  }
  return letra === 'A'
    ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
    : 'border-indigo-400/45 bg-indigo-500/15 text-indigo-200';
}

function obtenerClaseBarraVentana(tema: TemaVisual, letra: 'A' | 'B'): string {
  if (tema === 'rojo') {
    return letra === 'A'
      ? 'bg-[#ef4444] border border-[#ef4444]'
      : 'bg-[#991b1b] border border-[#ef4444]';
  }
  if (tema === 'claro') {
    return letra === 'A' ? 'bg-sky-600' : 'bg-indigo-600';
  }
  return letra === 'A' ? 'bg-cyan-400' : 'bg-indigo-400';
}

function obtenerClasePistaBarra(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-[#000000] border-[#7f1d1d]';
  }
  if (tema === 'claro') {
    return 'bg-slate-200 border-slate-300';
  }
  return 'bg-slate-950/90 border-slate-700/80';
}

function obtenerClaseInsigniaRiesgo(
  tema: TemaVisual,
  riesgo: NivelRiesgoLunarPlan
): string {
  if (tema === 'rojo') {
    if (riesgo === 'alto') return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
    if (riesgo === 'moderado') return 'border-[#dc2626] bg-[#450a0a]/55 text-[#ef4444]';
    return 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (tema === 'claro') {
    if (riesgo === 'alto') return 'border-rose-300 bg-rose-50 text-rose-900';
    if (riesgo === 'moderado') return 'border-amber-300 bg-amber-50 text-amber-900';
    return 'border-emerald-300 bg-emerald-50 text-emerald-900';
  }
  if (riesgo === 'alto') return 'border-rose-500/45 bg-rose-500/15 text-rose-300';
  if (riesgo === 'moderado') return 'border-amber-500/45 bg-amber-500/15 text-amber-200';
  return 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300';
}

function obtenerClaseDelta(tema: TemaVisual, delta: number): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#450a0a]/45 text-[#ef4444]';
  }
  if (Math.abs(delta) < 0.05) {
    return tema === 'claro'
      ? 'border-slate-300 bg-slate-100 text-slate-700'
      : 'border-slate-700 bg-slate-800/70 text-slate-300';
  }
  if (delta > 0) {
    return tema === 'claro'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
  }
  return tema === 'claro'
    ? 'border-rose-300 bg-rose-50 text-rose-900'
    : 'border-rose-500/40 bg-rose-500/15 text-rose-300';
}

function obtenerClaseVeredicto(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a]/55 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-300 bg-sky-50 text-slate-900';
  }
  return 'border-cyan-400/35 bg-cyan-950/35 text-slate-100';
}

function obtenerClaseAvisoInfo(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-amber-300 bg-amber-50 text-amber-950';
  }
  return 'border-amber-500/35 bg-amber-500/10 text-amber-100';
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

function encontrarFavoritoInicialA(
  favoritos: readonly UbicacionFavorita[],
  ubicacionActual: Ubicacion
): string {
  if (favoritos.length === 0) return '';
  const coincidente = favoritos.find(
    (fav) =>
      Math.abs(fav.latitud - ubicacionActual.latitud) < 0.01 &&
      Math.abs(fav.longitud - ubicacionActual.longitud) < 0.01
  );
  return coincidente ? coincidente.id : favoritos[0].id;
}

export function ComparadorNochesPanel({
  tema,
  objetivos,
  ubicacionActual,
  claveDiaCivilActual,
  favoritos,
  tieneMeteoActual = false,
  perfilHorizonteActual,
  onAplicarEscenario,
}: Readonly<ComparadorNochesPanelProps>) {
  const idPanel = useId();
  const idFechaA = useId();
  const idFechaB = useId();
  const idObsA = useId();
  const idObsB = useId();
  const idFechaObs = useId();

  const [modo, setModo] = useState<ModoComparacionPlan>('dos_noches');
  const [fechaA, setFechaA] = useState<string>(claveDiaCivilActual);
  const [fechaB, setFechaB] = useState<string>(() =>
    desplazarClaveDiaCivil(claveDiaCivilActual, 7)
  );
  const [fechaObservatorios, setFechaObservatorios] =
    useState<string>(claveDiaCivilActual);
  const [favoritoAId, setFavoritoAId] = useState<string>(() =>
    encontrarFavoritoInicialA(favoritos, ubicacionActual)
  );
  const [favoritoBId, setFavoritoBId] = useState<string>(() => {
    const idInicialA = encontrarFavoritoInicialA(favoritos, ubicacionActual);
    const distinto = favoritos.find((fav) => fav.id !== idInicialA);
    return distinto ? distinto.id : idInicialA;
  });
  const [avisoAccion, setAvisoAccion] = useState<string | null>(null);

  // Ancla fija para evaluar la ventana meteorológica de 48h sin recalcular durante Time-Lapse
  const fechaReferencia48h = useMemo(() => new Date(), []);

  const zonaActual = normalizarZonaHoraria(
    ubicacionActual.timezone,
    ubicacionActual.latitud,
    ubicacionActual.longitud
  );
  const bortleActual = normalizarEscalaBortle(ubicacionActual.bortle);

  const favA = useMemo(() => {
    if (favoritos.length === 0) return null;
    return favoritos.find((f) => f.id === favoritoAId) ?? favoritos[0];
  }, [favoritos, favoritoAId]);

  const favB = useMemo(() => {
    if (favoritos.length < 2) return null;
    const encontrado = favoritos.find((f) => f.id === favoritoBId);
    if (encontrado) return encontrado;
    return favoritos.find((f) => f.id !== favA?.id) ?? favoritos[1];
  }, [favoritos, favoritoBId, favA]);

  const faltanFavoritos = modo === 'dos_observatorios' && favoritos.length < 2;

  const escenarioAInput = useMemo<EscenarioComparacionInput>(() => {
    if (modo === 'dos_observatorios' && favA) {
      return {
        id: 'A',
        etiqueta: favA.nombre,
        claveDiaCivil: fechaObservatorios,
        latitud: favA.latitud,
        longitud: favA.longitud,
        zonaHorariaIana: normalizarZonaHoraria(favA.timezone, favA.latitud, favA.longitud),
        altitudMetros: favA.altitud,
        escalaBortle: normalizarEscalaBortle(favA.bortle),
        perfilHorizonte: favA.perfilHorizonte,
      };
    }
    return {
      id: 'A',
      etiqueta: `${ubicacionActual.nombre || 'Observatorio activo'} (${fechaA})`,
      claveDiaCivil: fechaA,
      latitud: ubicacionActual.latitud,
      longitud: ubicacionActual.longitud,
      zonaHorariaIana: zonaActual,
      altitudMetros: ubicacionActual.altitud,
      escalaBortle: bortleActual,
      perfilHorizonte: perfilHorizonteActual,
    };
  }, [
    modo,
    favA,
    fechaObservatorios,
    ubicacionActual.nombre,
    ubicacionActual.latitud,
    ubicacionActual.longitud,
    ubicacionActual.altitud,
    fechaA,
    zonaActual,
    bortleActual,
    perfilHorizonteActual,
  ]);

  const escenarioBInput = useMemo<EscenarioComparacionInput>(() => {
    if (modo === 'dos_observatorios' && favB) {
      return {
        id: 'B',
        etiqueta: favB.nombre,
        claveDiaCivil: fechaObservatorios,
        latitud: favB.latitud,
        longitud: favB.longitud,
        zonaHorariaIana: normalizarZonaHoraria(favB.timezone, favB.latitud, favB.longitud),
        altitudMetros: favB.altitud,
        escalaBortle: normalizarEscalaBortle(favB.bortle),
        perfilHorizonte: favB.perfilHorizonte,
      };
    }
    return {
      id: 'B',
      etiqueta: `${ubicacionActual.nombre || 'Observatorio activo'} (${fechaB})`,
      claveDiaCivil: fechaB,
      latitud: ubicacionActual.latitud,
      longitud: ubicacionActual.longitud,
      zonaHorariaIana: zonaActual,
      altitudMetros: ubicacionActual.altitud,
      escalaBortle: bortleActual,
      perfilHorizonte: perfilHorizonteActual,
    };
  }, [
    modo,
    favB,
    fechaObservatorios,
    ubicacionActual.nombre,
    ubicacionActual.latitud,
    ubicacionActual.longitud,
    ubicacionActual.altitud,
    fechaB,
    zonaActual,
    bortleActual,
    perfilHorizonteActual,
  ]);

  const tieneMeteoA =
    tieneMeteoActual &&
    escenarioAInput.claveDiaCivil === claveDiaCivilActual &&
    Math.abs(escenarioAInput.latitud - ubicacionActual.latitud) < 0.01 &&
    Math.abs(escenarioAInput.longitud - ubicacionActual.longitud) < 0.01;

  const tieneMeteoB =
    tieneMeteoActual &&
    escenarioBInput.claveDiaCivil === claveDiaCivilActual &&
    Math.abs(escenarioBInput.latitud - ubicacionActual.latitud) < 0.01 &&
    Math.abs(escenarioBInput.longitud - ubicacionActual.longitud) < 0.01;

  // Cálculo memoizado exclusivamente por (modo, escenarioA, escenarioB, objetivos)
  const resultado = useMemo(() => {
    if (faltanFavoritos) return null;
    return compararEscenariosPlan(modo, escenarioAInput, escenarioBInput, objetivos, {
      fechaReferenciaActual: fechaReferencia48h,
      tieneMeteoLocalA: tieneMeteoA,
      tieneMeteoLocalB: tieneMeteoB,
    });
  }, [
    faltanFavoritos,
    modo,
    escenarioAInput,
    escenarioBInput,
    objetivos,
    fechaReferencia48h,
    tieneMeteoA,
    tieneMeteoB,
  ]);

  const siglaA = useMemo(
    () =>
      obtenerSiglaZonaHorariaIANA(
        escenarioAInput.claveDiaCivil,
        escenarioAInput.zonaHorariaIana
      ),
    [escenarioAInput.claveDiaCivil, escenarioAInput.zonaHorariaIana]
  );

  const siglaB = useMemo(
    () =>
      obtenerSiglaZonaHorariaIANA(
        escenarioBInput.claveDiaCivil,
        escenarioBInput.zonaHorariaIana
      ),
    [escenarioBInput.claveDiaCivil, escenarioBInput.zonaHorariaIana]
  );

  const claseFoco = obtenerClaseFoco(tema);
  const claseInput = obtenerClaseInput(tema);

  const manejarExportarMarkdown = () => {
    if (!resultado) return;
    const ok = descargarComparativaMarkdown(resultado);
    setAvisoAccion(
      ok
        ? 'Comparativa exportada en formato Markdown (.md).'
        : 'No se pudo generar la descarga local de la comparativa.'
    );
  };

  const manejarAplicarRecomendado = () => {
    if (!resultado || !onAplicarEscenario || resultado.recomendado === 'empate') return;
    const esA = resultado.recomendado === 'A';
    const ganador = esA ? resultado.escenarioA : resultado.escenarioB;
    const favGanador = modo === 'dos_observatorios' ? (esA ? favA : favB) : null;

    const ubicacionGanadora: Ubicacion | undefined = favGanador
      ? {
          nombre: favGanador.nombre,
          latitud: favGanador.latitud,
          longitud: favGanador.longitud,
          altitud: favGanador.altitud,
          bortle: normalizarEscalaBortle(favGanador.bortle),
          timezone: normalizarZonaHoraria(
            favGanador.timezone,
            favGanador.latitud,
            favGanador.longitud
          ),
        }
      : undefined;

    onAplicarEscenario({
      modo,
      claveDiaCivil: ganador.claveDiaCivil,
      zonaHorariaIana: ganador.zonaHorariaIana,
      ubicacion: ubicacionGanadora,
    });

    setAvisoAccion(
      `Escenario ${resultado.recomendado} aplicado al plan (${ganador.etiqueta} · ${ganador.claveDiaCivil}).`
    );
  };

  return (
    <section
      id={idPanel}
      aria-label="Comparador de noches y observatorios"
      className="space-y-4 min-w-0"
    >
      {/* Selector de modo + controles de escenarios */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <ArrowRightLeft
              className={`w-4 h-4 shrink-0 ${
                tema === 'rojo'
                  ? 'text-[#ef4444]'
                  : tema === 'claro'
                    ? 'text-sky-700'
                    : 'text-cyan-300'
              }`}
              aria-hidden="true"
            />
            <h3 className="text-sm font-display font-bold tracking-tight">
              Comparador de escenarios
            </h3>
          </div>

          <PestanaDeslizante
            opciones={OPCIONES_MODO}
            valorActivo={modo}
            onChange={(nuevoModo) => {
              setModo(nuevoModo);
              setAvisoAccion(null);
            }}
            ariaLabel="Modo de comparación del planificador"
            idPanelDestino={idPanel}
            alturaTactilCompleta
          />
        </div>

        {modo === 'dos_noches' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1 min-w-0">
              <label
                htmlFor={idFechaA}
                className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider opacity-85"
              >
                <span>Escenario A · Fecha civil</span>
                <span className="dato-tabular opacity-75">{siglaA}</span>
              </label>
              <input
                id={idFechaA}
                type="date"
                value={fechaA}
                onChange={(e) => {
                  if (e.target.value) {
                    setFechaA(e.target.value);
                    setAvisoAccion(null);
                  }
                }}
                className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs font-mono dato-tabular ${claseInput} ${claseFoco}`}
              />
            </div>

            <div className="space-y-1 min-w-0">
              <label
                htmlFor={idFechaB}
                className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider opacity-85"
              >
                <span>Escenario B · Fecha civil</span>
                <span className="dato-tabular opacity-75">{siglaB}</span>
              </label>
              <input
                id={idFechaB}
                type="date"
                value={fechaB}
                onChange={(e) => {
                  if (e.target.value) {
                    setFechaB(e.target.value);
                    setAvisoAccion(null);
                  }
                }}
                className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs font-mono dato-tabular ${claseInput} ${claseFoco}`}
              />
            </div>
          </div>
        ) : faltanFavoritos ? (
          <div
            role="status"
            className={`rounded-2xl border p-4 space-y-3 ${obtenerClaseAvisoInfo(tema)}`}
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold">
                Necesitas al menos dos observatorios guardados en favoritos
              </p>
              <p className="text-xs opacity-85 leading-relaxed">
                Actualmente tienes{' '}
                <strong className="dato-tabular">{favoritos.length}</strong>{' '}
                {favoritos.length === 1 ? 'ubicación guardada' : 'ubicaciones guardadas'}. Abre la
                configuración de estación para guardar al menos una segunda ubicación en favoritos,
                o compara dos fechas desde tu observatorio actual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setModo('dos_noches');
                setAvisoAccion(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema
              )} ${claseFoco}`}
            >
              <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Comparar dos noches</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1 min-w-0">
              <label
                htmlFor={idObsA}
                className="block text-[11px] font-mono uppercase tracking-wider opacity-85"
              >
                Observatorio A
              </label>
              <select
                id={idObsA}
                value={favA?.id ?? ''}
                onChange={(e) => {
                  setFavoritoAId(e.target.value);
                  setAvisoAccion(null);
                }}
                className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
              >
                {favoritos.map((fav) => (
                  <option key={fav.id} value={fav.id}>
                    {fav.nombre} (Bortle {fav.bortle})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 min-w-0">
              <label
                htmlFor={idObsB}
                className="block text-[11px] font-mono uppercase tracking-wider opacity-85"
              >
                Observatorio B
              </label>
              <select
                id={idObsB}
                value={favB?.id ?? ''}
                onChange={(e) => {
                  setFavoritoBId(e.target.value);
                  setAvisoAccion(null);
                }}
                className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
              >
                {favoritos.map((fav) => (
                  <option key={fav.id} value={fav.id}>
                    {fav.nombre} (Bortle {fav.bortle})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 min-w-0">
              <label
                htmlFor={idFechaObs}
                className="block text-[11px] font-mono uppercase tracking-wider opacity-85"
              >
                Noche común
              </label>
              <input
                id={idFechaObs}
                type="date"
                value={fechaObservatorios}
                onChange={(e) => {
                  if (e.target.value) {
                    setFechaObservatorios(e.target.value);
                    setAvisoAccion(null);
                  }
                }}
                className={`w-full min-w-0 min-h-11 px-3 py-2 rounded-xl border text-xs font-mono dato-tabular ${claseInput} ${claseFoco}`}
              />
            </div>
          </div>
        )}
      </div>

      {/* Resultados cuando hay escenarios válidos */}
      {resultado && (
        <>
          {/* Tarjetas resumen A vs B */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[
              { datos: resultado.escenarioA, sigla: siglaA },
              { datos: resultado.escenarioB, sigla: siglaB },
            ].map(({ datos, sigla }) => {
              const esRecomendado = resultado.recomendado === datos.id;
              return (
                <article
                  key={datos.id}
                  aria-label={`Resumen Escenario ${datos.id}`}
                  className={`rounded-2xl border p-3.5 space-y-3 min-w-0 ${obtenerClaseTarjetaEscenario(
                    tema,
                    esRecomendado
                  )}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold ${obtenerClaseEtiquetaLetra(
                            tema,
                            datos.id
                          )}`}
                        >
                          Escenario {datos.id}
                        </span>
                        {esRecomendado && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-semibold ${obtenerClaseInsigniaRecomendado(
                              tema
                            )}`}
                          >
                            <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Recomendado</span>
                          </span>
                        )}
                      </div>
                      <p className="font-display font-bold text-sm mt-1 truncate">
                        {datos.etiqueta}
                      </p>
                      <p className="text-[11px] font-mono dato-tabular opacity-75 break-words">
                        {datos.claveDiaCivil} · {sigla} ({datos.zonaHorariaIana})
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="block text-[10px] font-mono uppercase tracking-wider opacity-70">
                        Puntuación
                      </span>
                      <span className="dato-tabular text-xl font-bold font-mono whitespace-nowrap">
                        <NumeroAnimado valor={datos.puntuacionPlan} />
                        <span className="text-xs font-normal opacity-70">/100</span>
                      </span>
                    </div>
                  </div>

                  <dl className="grid grid-cols-3 gap-2 pt-2 border-t border-current/15 text-xs">
                    <div className="min-w-0">
                      <dt className="text-[10px] font-mono uppercase opacity-70 truncate">Luna</dt>
                      <dd className="dato-tabular font-mono font-semibold mt-0.5">
                        <NumeroAnimado valor={datos.iluminacionLunarPct} sufijo="%" />
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-mono uppercase opacity-70 truncate">Con ventana</dt>
                      <dd className="font-mono font-semibold dato-tabular mt-0.5">
                        <NumeroAnimado valor={datos.objetivosConVentanaOptima} />
                        <span className="opacity-70">/{datos.totalObjetivos}</span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[10px] font-mono uppercase opacity-70 truncate">Alt. media</dt>
                      <dd className="dato-tabular font-mono font-semibold mt-0.5">
                        <NumeroAnimado
                          valor={datos.altitudMediaMaximaGrados}
                          decimales={1}
                          sufijo="°"
                        />
                      </dd>
                    </div>
                  </dl>

                  {datos.notaMeteorologia && (
                    <p className="text-[11px] opacity-80 leading-snug border-t border-current/15 pt-2">
                      {datos.notaMeteorologia}
                    </p>
                  )}
                </article>
              );
            })}
          </div>

          {/* Veredicto accesible + acciones */}
          <div
            role="status"
            aria-live="polite"
            className={`rounded-2xl border p-3.5 space-y-3 ${obtenerClaseVeredicto(tema)}`}
          >
            <p className="text-xs leading-relaxed font-medium">
              {resultado.motivoRecomendacion}
            </p>

            <div className="flex flex-wrap items-center gap-2">
              {onAplicarEscenario && resultado.recomendado !== 'empate' && (
                <button
                  type="button"
                  onClick={manejarAplicarRecomendado}
                  className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                    tema
                  )} ${claseFoco}`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Aplicar escenario recomendado al plan</span>
                </button>
              )}

              <button
                type="button"
                onClick={manejarExportarMarkdown}
                className={`inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                  tema
                )} ${claseFoco}`}
              >
                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Exportar comparativa (.md)</span>
              </button>
            </div>
          </div>

          {avisoAccion && (
            <p
              role="status"
              className={`text-xs px-3 py-2 rounded-xl border ${obtenerClaseAvisoInfo(tema)}`}
            >
              {avisoAccion}
            </p>
          )}

          {/* Lista comparativa por objetivo o estado vacío */}
          {resultado.objetivos.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-2xl border border-dashed border-current/25 bg-current/5 space-y-2">
              <Sparkles className="w-6 h-6 mx-auto opacity-80" aria-hidden="true" />
              <p className="text-sm font-display font-semibold">
                Añade objetivos al plan para comparar ventanas óptimas
              </p>
              <p className="text-xs opacity-75 max-w-md mx-auto leading-relaxed">
                Selecciona objetos Messier, estrellas o planetas con{' '}
                <strong>«Objetivo esta noche»</strong> para ver su ganancia de altitud y ventanas
                paralelas entre ambos escenarios.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="dato-tabular flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono opacity-80">
                <span>Comparativa por objetivo ({resultado.objetivos.length})</span>
                <span>Escala nocturna local 18:00 – 08:00</span>
              </div>

              <ul className="space-y-2.5">
                {resultado.objetivos.map((obj) => (
                  <li
                    key={obj.id}
                    className={`rounded-2xl border p-3 space-y-2.5 min-w-0 ${
                      tema === 'rojo'
                        ? 'border-[#991b1b] bg-[#000000]'
                        : tema === 'claro'
                          ? 'border-slate-300 bg-white'
                          : 'border-slate-700/80 bg-slate-900/50'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                        <span className="font-display font-bold text-xs sm:text-sm break-words min-w-0">
                          {obj.nombre}
                        </span>
                        {obj.ganador !== 'empate' && (
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border whitespace-nowrap shrink-0 ${obtenerClaseEtiquetaLetra(
                              tema,
                              obj.ganador
                            )}`}
                          >
                            Mejor {obj.ganador}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono dato-tabular">
                        <span
                          className={`px-2 py-0.5 rounded-md border font-semibold ${obtenerClaseDelta(
                            tema,
                            obj.deltaAltitudGrados
                          )}`}
                          title="Diferencia de altitud máxima (Escenario B − Escenario A)"
                        >
                          Δ {formatearDeltaAltitud(obj.deltaAltitudGrados)}
                        </span>
                        <span className="opacity-80">
                          A {Math.round(obj.altitudMaximaA)}° · B {Math.round(obj.altitudMaximaB)}°
                        </span>
                      </div>
                    </div>

                    {/* Doble barra horizontal CSS de ventana óptima (A vs B) */}
                    <div className="space-y-1.5">
                      {(
                        [
                          {
                            letra: 'A' as const,
                            ventana: obj.ventanaOptimaA,
                            inicio: obj.inicioBarraPctA,
                            ancho: obj.anchoBarraPctA,
                            riesgo: obj.riesgoLunarA,
                          },
                          {
                            letra: 'B' as const,
                            ventana: obj.ventanaOptimaB,
                            inicio: obj.inicioBarraPctB,
                            ancho: obj.anchoBarraPctB,
                            riesgo: obj.riesgoLunarB,
                          },
                        ] as const
                      ).map((fila) => (
                        <div
                          key={fila.letra}
                          className="grid grid-cols-[1.5rem_minmax(0,1fr)] sm:grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2"
                        >
                          <span
                            className={`inline-grid place-items-center w-6 h-5 rounded border text-[10px] font-mono font-bold ${obtenerClaseEtiquetaLetra(
                              tema,
                              fila.letra
                            )}`}
                          >
                            {fila.letra}
                          </span>

                          <div className="min-w-0 space-y-1">
                            <div
                              className={`relative h-2 w-full rounded-full border overflow-hidden ${obtenerClasePistaBarra(
                                tema
                              )}`}
                              aria-label={`Ventana óptima Escenario ${fila.letra} para ${obj.nombre}: ${
                                fila.ventana ?? 'Sin ventana óptima'
                              }`}
                            >
                              {fila.inicio !== null && fila.ancho !== null && (
                                <div
                                  className={`absolute top-0 bottom-0 rounded-full ${obtenerClaseBarraVentana(
                                    tema,
                                    fila.letra
                                  )}`}
                                  style={{
                                    left: `${fila.inicio}%`,
                                    width: `${Math.max(2, fila.ancho)}%`,
                                  }}
                                />
                              )}
                            </div>
                          </div>

                          <div className="col-span-2 sm:col-span-1 flex flex-wrap items-center justify-between sm:justify-end gap-1.5 text-[10px] font-mono dato-tabular">
                            <span className="opacity-85">
                              {fila.ventana ?? 'Sin ventana óptima'}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border ${obtenerClaseInsigniaRiesgo(
                                tema,
                                fila.riesgo
                              )}`}
                            >
                              <Moon className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                              <span>{formatearEtiquetaRiesgoLunar(fila.riesgo)}</span>
                            </span>
                          </div>
                        </div>
                      ))}

                      <div className="flex items-center justify-between text-[10px] font-mono dato-tabular opacity-60 pl-8">
                        <span>18:00</span>
                        <span>01:00</span>
                        <span>08:00</span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}

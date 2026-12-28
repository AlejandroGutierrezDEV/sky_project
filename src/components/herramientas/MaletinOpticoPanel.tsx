import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Briefcase,
  Camera,
  Check,
  Eye,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Telescope,
  Trash2,
  X,
} from 'lucide-react';
import { useObservatorio } from '../../context/ObservatoryContext';
import { OCULARES_COMUNES, PRESETS_TELESCOPIOS } from '../../data/presetsTelescopio';
import { CATALOGO_SENSORES_ASTROFOTO } from '../../data/sensoresAstrofoto';
import type {
  BarlowMaletin,
  CamaraMaletin,
  OcularMaletin,
  TelescopioMaletin,
  TemaVisual,
  TipoElementoMaletinOptico,
} from '../../types/astronomy';
import {
  MAX_BARLOWS_MALETIN,
  MAX_CAMARAS_MALETIN,
  MAX_LONGITUD_NOMBRE_EQUIPO,
  MAX_LONGITUD_NOTAS_EQUIPO,
  MAX_OCULARES_MALETIN,
  MAX_TELESCOPIOS_MALETIN,
  RANGOS_MALETIN_OPTICO,
  crearCamaraDesdeSensor,
  crearOcularDesdePreset,
  crearTelescopioDesdePreset,
  esMaletinVacio,
  evaluarOcularDesdeMaletin,
} from '../../utils/astronomia/maletinOptico';

export interface MaletinOpticoPanelProps {
  tema?: TemaVisual;
  /** Callback opcional cuando el usuario activa o actualiza el tren óptico desde el maletín */
  onEquipoActivado?: () => void;
  /** Permite mostrar un botón de cierre si se embebe de forma plegable */
  onCerrar?: () => void;
}

function obtenerClaseSuperficiePanel(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-slate-50/95 text-slate-900';
  }
  return 'border-cyan-400/20 bg-slate-950/75 text-slate-100';
}

function obtenerClaseTarjetaItem(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#450a0a]/45 text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return activo
      ? 'border-sky-600 bg-sky-50/70 text-slate-900'
      : 'border-slate-200 bg-white text-slate-900';
  }
  return activo
    ? 'border-cyan-400/60 bg-cyan-500/10 text-slate-100'
    : 'border-slate-800 bg-slate-900/60 text-slate-100';
}

function obtenerClasePildora(tema: TemaVisual, activa: boolean): string {
  if (tema === 'rojo') {
    return activa
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444] font-semibold'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444] hover:bg-[#450a0a]/60';
  }
  if (activa) {
    if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-white font-semibold';
    return 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200 font-semibold';
  }
  if (tema === 'claro') return 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100';
  return 'border-slate-700 bg-slate-900/70 text-slate-200 hover:bg-slate-800';
}

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#7f1d1d] text-[#ef4444] hover:bg-[#991b1b]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-white hover:bg-sky-800';
  }
  return 'border-cyan-400/60 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonPeligro(tema: TemaVisual, confirmando: boolean): string {
  if (tema === 'rojo') {
    return confirmando
      ? 'border-[#ef4444] bg-[#7f1d1d] text-[#ef4444] hover:bg-[#991b1b]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626] hover:bg-[#450a0a]';
  }
  if (confirmando) {
    if (tema === 'claro') return 'border-rose-700 bg-rose-700 text-white hover:bg-rose-800';
    return 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500';
  }
  if (tema === 'claro') return 'border-rose-300 bg-white text-rose-700 hover:bg-rose-50';
  return 'border-rose-500/40 bg-slate-900/60 text-rose-300 hover:bg-rose-500/15';
}

function obtenerClaseInsigniaActivo(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-sky-300 bg-sky-100 text-sky-900';
  }
  return 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200';
}

function obtenerClaseAvisoEstado(tema: TemaVisual, esError = false): string {
  if (tema === 'rojo') {
    return esError
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#ef4444]';
  }
  if (esError) {
    return tema === 'claro'
      ? 'border-rose-300 bg-rose-50 text-rose-900'
      : 'border-rose-500/50 bg-rose-500/15 text-rose-200';
  }
  return tema === 'claro'
    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
    : 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200';
}

function obtenerClaseAlertaOptica(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#dc2626] bg-[#450a0a]/60 text-[#ef4444]';
  }
  if (tema === 'claro') {
    return 'border-amber-300 bg-amber-50 text-amber-900';
  }
  return 'border-amber-400/50 bg-amber-500/15 text-amber-200';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-[#991b1b] bg-[#000000] text-[#ef4444] placeholder:text-[#991b1b] [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 [color-scheme:light]';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-400 [color-scheme:dark]';
}

function obtenerClaseFoco(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444] focus-visible:ring-offset-1 focus-visible:ring-offset-black';
  }
  if (tema === 'claro') {
    return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-1 focus-visible:ring-offset-white';
  }
  return 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:ring-offset-1 focus-visible:ring-offset-slate-950';
}

function parsearNumeroInput(texto: string): number {
  const limpio = texto.trim().replace(',', '.');
  if (!limpio) return Number.NaN;
  return Number(limpio);
}

/**
 * Panel SSOT de gestión del Maletín Óptico propio del usuario:
 * telescopios, oculares (Ocular A/B con intercambio), lentes Barlow y cámaras/sensores.
 */
export function MaletinOpticoPanel({
  tema: temaProp,
  onEquipoActivado,
  onCerrar,
}: Readonly<MaletinOpticoPanelProps>) {
  const obs = useObservatorio();
  const tema = temaProp ?? obs.tema;
  const {
    maletinOptico,
    resumenTrenOpticoActivo,
    errorAlmacenamientoMaletin,
    limpiarErrorAlmacenamientoMaletin,
    agregarTelescopioMaletin,
    actualizarTelescopioMaletin,
    eliminarTelescopioMaletin,
    agregarOcularMaletin,
    actualizarOcularMaletin,
    eliminarOcularMaletin,
    agregarBarlowMaletin,
    actualizarBarlowMaletin,
    eliminarBarlowMaletin,
    agregarCamaraMaletin,
    actualizarCamaraMaletin,
    eliminarCamaraMaletin,
    seleccionarEquipoActivoMaletin,
    intercambiarOcularesActivosMaletin,
  } = obs;

  const prefijoId = useId();
  const [pestanaActiva, setPestanaActiva] =
    useState<TipoElementoMaletinOptico>('telescopio');
  const [erroresFormulario, setErroresFormulario] = useState<readonly string[]>([]);
  const [mensajeEstado, setMensajeEstado] = useState<string | null>(null);
  const [idConfirmandoEliminar, setIdConfirmandoEliminar] = useState<string | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);

  // Campos de formulario compartidos por pestaña
  const [nombre, setNombre] = useState('');
  const [notas, setNotas] = useState('');
  const [aperturaMm, setAperturaMm] = useState('150');
  const [focalTuboMm, setFocalTuboMm] = useState('750');
  const [focalOcularMm, setFocalOcularMm] = useState('10');
  const [campoAparenteGrados, setCampoAparenteGrados] = useState('68');
  const [barriletePulgadas, setBarriletePulgadas] = useState<'1.25' | '2'>('1.25');
  const [factorBarlow, setFactorBarlow] = useState('2');
  const [anchoSensorMm, setAnchoSensorMm] = useState('11.31');
  const [altoSensorMm, setAltoSensorMm] = useState('11.31');
  const [tamanoPixelUm, setTamanoPixelUm] = useState('3.76');

  const timeoutEstadoRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutEstadoRef.current !== null) {
        window.clearTimeout(timeoutEstadoRef.current);
      }
    };
  }, []);

  const notificarEstado = (texto: string) => {
    setMensajeEstado(texto);
    if (timeoutEstadoRef.current !== null) {
      window.clearTimeout(timeoutEstadoRef.current);
    }
    timeoutEstadoRef.current = window.setTimeout(() => {
      setMensajeEstado(null);
      timeoutEstadoRef.current = null;
    }, 3500);
  };

  const limpiarFormulario = () => {
    setEditandoId(null);
    setErroresFormulario([]);
    setNombre('');
    setNotas('');
    setAperturaMm('150');
    setFocalTuboMm('750');
    setFocalOcularMm('10');
    setCampoAparenteGrados('68');
    setBarriletePulgadas('1.25');
    setFactorBarlow('2');
    setAnchoSensorMm('11.31');
    setAltoSensorMm('11.31');
    setTamanoPixelUm('3.76');
  };

  const cambiarPestana = (nueva: TipoElementoMaletinOptico) => {
    setPestanaActiva(nueva);
    setIdConfirmandoEliminar(null);
    limpiarFormulario();
  };

  const iniciarEdicionTelescopio = (item: TelescopioMaletin) => {
    setPestanaActiva('telescopio');
    setEditandoId(item.id);
    setNombre(item.nombre);
    setAperturaMm(String(item.aperturaMm));
    setFocalTuboMm(String(item.focalMm));
    setNotas(item.notas ?? '');
    setErroresFormulario([]);
  };

  const iniciarEdicionOcular = (item: OcularMaletin) => {
    setPestanaActiva('ocular');
    setEditandoId(item.id);
    setNombre(item.nombre);
    setFocalOcularMm(String(item.focalMm));
    setCampoAparenteGrados(String(item.campoAparenteGrados));
    setBarriletePulgadas(item.barriletePulgadas === 2 ? '2' : '1.25');
    setNotas(item.notas ?? '');
    setErroresFormulario([]);
  };

  const iniciarEdicionBarlow = (item: BarlowMaletin) => {
    setPestanaActiva('barlow');
    setEditandoId(item.id);
    setNombre(item.nombre);
    setFactorBarlow(String(item.factor));
    setNotas(item.notas ?? '');
    setErroresFormulario([]);
  };

  const iniciarEdicionCamara = (item: CamaraMaletin) => {
    setPestanaActiva('camara');
    setEditandoId(item.id);
    setNombre(item.nombre);
    setAnchoSensorMm(String(item.anchoSensorMm));
    setAltoSensorMm(String(item.altoSensorMm));
    setTamanoPixelUm(String(item.tamanoPixelUm));
    setNotas(item.notas ?? '');
    setErroresFormulario([]);
  };

  const manejarGuardarFormulario = (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setErroresFormulario([]);

    if (pestanaActiva === 'telescopio') {
      const datos = {
        nombre,
        aperturaMm: parsearNumeroInput(aperturaMm),
        focalMm: parsearNumeroInput(focalTuboMm),
        notas: notas.trim() || undefined,
      };
      const res = editandoId
        ? actualizarTelescopioMaletin({ id: editandoId, ...datos })
        : agregarTelescopioMaletin(datos);
      if (!res.valido) {
        setErroresFormulario(res.errores);
        return;
      }
      notificarEstado(
        editandoId
          ? `Telescopio «${nombre.trim()}» actualizado.`
          : `Telescopio «${nombre.trim()}» añadido al maletín.`
      );
      limpiarFormulario();
      onEquipoActivado?.();
      return;
    }

    if (pestanaActiva === 'ocular') {
      const datos = {
        nombre,
        focalMm: parsearNumeroInput(focalOcularMm),
        campoAparenteGrados: parsearNumeroInput(campoAparenteGrados),
        barriletePulgadas: (barriletePulgadas === '2' ? 2 : 1.25) as 1.25 | 2,
        notas: notas.trim() || undefined,
      };
      const res = editandoId
        ? actualizarOcularMaletin({ id: editandoId, ...datos })
        : agregarOcularMaletin(datos);
      if (!res.valido) {
        setErroresFormulario(res.errores);
        return;
      }
      notificarEstado(
        editandoId
          ? `Ocular «${nombre.trim()}» actualizado.`
          : `Ocular «${nombre.trim()}» añadido al maletín.`
      );
      limpiarFormulario();
      onEquipoActivado?.();
      return;
    }

    if (pestanaActiva === 'barlow') {
      const datos = {
        nombre,
        factor: parsearNumeroInput(factorBarlow),
        notas: notas.trim() || undefined,
      };
      const res = editandoId
        ? actualizarBarlowMaletin({ id: editandoId, ...datos })
        : agregarBarlowMaletin(datos);
      if (!res.valido) {
        setErroresFormulario(res.errores);
        return;
      }
      notificarEstado(
        editandoId
          ? `Lente Barlow «${nombre.trim()}» actualizada.`
          : `Lente Barlow «${nombre.trim()}» añadida al maletín.`
      );
      limpiarFormulario();
      return;
    }

    const datosCamara = {
      nombre,
      anchoSensorMm: parsearNumeroInput(anchoSensorMm),
      altoSensorMm: parsearNumeroInput(altoSensorMm),
      tamanoPixelUm: parsearNumeroInput(tamanoPixelUm),
      notas: notas.trim() || undefined,
    };
    const res = editandoId
      ? actualizarCamaraMaletin({ id: editandoId, ...datosCamara })
      : agregarCamaraMaletin(datosCamara);
    if (!res.valido) {
      setErroresFormulario(res.errores);
      return;
    }
    notificarEstado(
      editandoId
        ? `Cámara «${nombre.trim()}» actualizada.`
        : `Cámara «${nombre.trim()}» añadida al maletín.`
    );
    limpiarFormulario();
    onEquipoActivado?.();
  };

  const manejarImportarPresetTelescopio = (idPreset: string) => {
    const plantilla = crearTelescopioDesdePreset(idPreset);
    if (!plantilla) return;
    const res = agregarTelescopioMaletin(plantilla);
    if (!res.valido) {
      setErroresFormulario(res.errores);
      return;
    }
    setErroresFormulario([]);
    notificarEstado(`Añadido ${plantilla.nombre} desde los presets del observatorio.`);
    onEquipoActivado?.();
  };

  const manejarImportarPresetOcular = (focalMm: number) => {
    const plantilla = crearOcularDesdePreset(focalMm);
    if (!plantilla) return;
    const res = agregarOcularMaletin(plantilla);
    if (!res.valido) {
      setErroresFormulario(res.errores);
      return;
    }
    setErroresFormulario([]);
    notificarEstado(`Añadido ${plantilla.nombre} al maletín.`);
    onEquipoActivado?.();
  };

  const manejarImportarPresetCamara = (idSensor: string) => {
    const plantilla = crearCamaraDesdeSensor(idSensor);
    if (!plantilla) return;
    const res = agregarCamaraMaletin(plantilla);
    if (!res.valido) {
      setErroresFormulario(res.errores);
      return;
    }
    setErroresFormulario([]);
    notificarEstado(`Añadida cámara ${plantilla.nombre} al maletín.`);
    onEquipoActivado?.();
  };

  const manejarConfirmarEliminacion = (
    tipo: TipoElementoMaletinOptico,
    id: string,
    etiqueta: string
  ) => {
    if (tipo === 'telescopio') eliminarTelescopioMaletin(id);
    else if (tipo === 'ocular') eliminarOcularMaletin(id);
    else if (tipo === 'barlow') eliminarBarlowMaletin(id);
    else eliminarCamaraMaletin(id);

    setIdConfirmandoEliminar(null);
    if (editandoId === id) limpiarFormulario();
    notificarEstado(`Eliminado «${etiqueta}» del maletín.`);
    onEquipoActivado?.();
  };

  // Métricas rápidas del tren óptico activo delegadas en opticaTelescopio.ts
  const evaluacionActivaA = useMemo(() => {
    if (!resumenTrenOpticoActivo.telescopio || !resumenTrenOpticoActivo.ocularA) {
      return null;
    }
    return evaluarOcularDesdeMaletin(
      resumenTrenOpticoActivo.telescopio,
      resumenTrenOpticoActivo.ocularA,
      resumenTrenOpticoActivo.barlow
    );
  }, [
    resumenTrenOpticoActivo.telescopio,
    resumenTrenOpticoActivo.ocularA,
    resumenTrenOpticoActivo.barlow,
  ]);

  const maletinVacio = esMaletinVacio(maletinOptico);
  const claseFoco = obtenerClaseFoco(tema);
  const claseInput = obtenerClaseInput(tema);

  const pestanas: ReadonlyArray<{
    id: TipoElementoMaletinOptico;
    etiqueta: string;
    actual: number;
    maximo: number;
    icono: React.ReactNode;
  }> = [
    {
      id: 'telescopio',
      etiqueta: 'Telescopios',
      actual: maletinOptico.telescopios.length,
      maximo: MAX_TELESCOPIOS_MALETIN,
      icono: <Telescope className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'ocular',
      etiqueta: 'Oculares',
      actual: maletinOptico.oculares.length,
      maximo: MAX_OCULARES_MALETIN,
      icono: <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'barlow',
      etiqueta: 'Barlows',
      actual: maletinOptico.barlows.length,
      maximo: MAX_BARLOWS_MALETIN,
      icono: <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
    {
      id: 'camara',
      etiqueta: 'Cámaras',
      actual: maletinOptico.camaras.length,
      maximo: MAX_CAMARAS_MALETIN,
      icono: <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
    },
  ];

  const sensoresDestacados = CATALOGO_SENSORES_ASTROFOTO.slice(0, 6);

  return (
    <section
      aria-labelledby={`${prefijoId}-titulo`}
      className={`rounded-2xl border p-3.5 sm:p-4 space-y-4 min-w-0 ${obtenerClaseSuperficiePanel(
        tema
      )}`}
    >
      {/* Cabecera */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="etiqueta-telemetria text-[9px] opacity-75">
            Inventario óptico personal · SSOT offline
          </p>
          <h3
            id={`${prefijoId}-titulo`}
            className="text-sm sm:text-base font-bold tracking-tight flex items-center gap-2 mt-0.5"
          >
            <Briefcase className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Mi Maletín Óptico</span>
          </h3>
          <p className="text-xs opacity-75 mt-0.5">
            Guarda tus tubos, oculares, lentes Barlow y cámaras para usarlos en el Simulador,
            Astrofotografía, Cuaderno y Planificador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {maletinOptico.oculares.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                intercambiarOcularesActivosMaletin();
                notificarEstado('Intercambiados Ocular A y Ocular B.');
                onEquipoActivado?.();
              }}
              className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                tema,
                false
              )} ${claseFoco}`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Intercambiar A ↔ B</span>
            </button>
          )}
          {onCerrar && (
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar panel del maletín óptico"
              className={`min-w-11 min-h-11 grid place-items-center rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                tema,
                false
              )} ${claseFoco}`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Aviso de cuota/error de almacenamiento */}
      {errorAlmacenamientoMaletin && (
        <div
          role="alert"
          className={`px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${obtenerClaseAvisoEstado(
            tema,
            true
          )}`}
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{errorAlmacenamientoMaletin}</span>
          </span>
          <button
            type="button"
            onClick={limpiarErrorAlmacenamientoMaletin}
            className={`min-h-11 px-2.5 text-xs underline cursor-pointer ${claseFoco}`}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Feedback de estado accesible */}
      {mensajeEstado && (
        <p
          role="status"
          aria-live="polite"
          className={`px-3 py-2 rounded-xl border text-xs flex items-center gap-1.5 ${obtenerClaseAvisoEstado(
            tema,
            false
          )}`}
        >
          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{mensajeEstado}</span>
        </p>
      )}

      {/* Resumen compacto del tren óptico activo + telemetría óptica */}
      {!maletinVacio && (
        <div
          className={`p-3 rounded-xl border space-y-2 ${obtenerClaseTarjetaItem(tema, false)}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-[10px] opacity-80">
              Tren óptico activo
            </span>
            {resumenTrenOpticoActivo.focalEfectivaMm !== null &&
              resumenTrenOpticoActivo.relacionFocalEfectiva !== null && (
                <span className="dato-tabular font-mono text-[11px]">
                  Focal efectiva {resumenTrenOpticoActivo.focalEfectivaMm} mm · f/
                  {resumenTrenOpticoActivo.relacionFocalEfectiva.toFixed(1)}
                </span>
              )}
          </div>

          <div className="space-y-1 text-xs">
            {resumenTrenOpticoActivo.etiquetaVisualCuaderno && (
              <p className="dato-tabular">
                <span className="opacity-70">Visual:</span>{' '}
                <strong>{resumenTrenOpticoActivo.etiquetaVisualCuaderno}</strong>
              </p>
            )}
            {resumenTrenOpticoActivo.etiquetaAstrofotoCuaderno && (
              <p className="dato-tabular">
                <span className="opacity-70">Astrofoto:</span>{' '}
                <strong>{resumenTrenOpticoActivo.etiquetaAstrofotoCuaderno}</strong>
              </p>
            )}
          </div>

          {evaluacionActivaA && (
            <div className="pt-1.5 space-y-1.5">
              <div className="flex flex-wrap gap-2 text-[11px] font-mono dato-tabular">
                <span
                  className={`px-2 py-0.5 rounded-lg border ${obtenerClaseInsigniaActivo(tema)}`}
                >
                  Ocular A: {evaluacionActivaA.metricas.aumentos.toFixed(0)}×
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border ${obtenerClaseInsigniaActivo(tema)}`}
                >
                  FOV {evaluacionActivaA.metricas.campoRealGrados.toFixed(2)}° (
                  {evaluacionActivaA.metricas.campoRealArcmin.toFixed(0)}&apos;)
                </span>
                <span
                  className={`px-2 py-0.5 rounded-lg border ${obtenerClaseInsigniaActivo(tema)}`}
                >
                  Pupila {evaluacionActivaA.metricas.pupilaSalidaMm.toFixed(1)} mm
                </span>
              </div>

              {evaluacionActivaA.alertas.map((alerta) => (
                <p
                  key={alerta.codigo}
                  role="status"
                  className={`flex items-start gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg border leading-snug ${obtenerClaseAlertaOptica(
                    tema
                  )}`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{alerta.mensaje}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pestañas de 4 categorías con contadores N/máx */}
      <div
        role="tablist"
        aria-label="Categorías del maletín óptico"
        className="flex flex-wrap gap-1.5"
      >
        {pestanas.map((p) => {
          const activa = pestanaActiva === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={activa}
              onClick={() => cambiarPestana(p.id)}
              className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                tema,
                activa
              )} ${claseFoco}`}
            >
              {p.icono}
              <span>{p.etiqueta}</span>
              <span className="dato-tabular font-mono text-[10px] opacity-80">
                {p.actual}/{p.maximo}
              </span>
            </button>
          );
        })}
      </div>

      {/* Carga rápida desde presets reales SSOT */}
      {(pestanaActiva === 'telescopio' ||
        pestanaActiva === 'ocular' ||
        pestanaActiva === 'camara') && (
        <div className="space-y-1.5">
          <p className="text-[11px] opacity-75 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {maletinVacio
                ? 'Tu maletín está vacío. Añade rápidamente desde los presets reales o introduce tus datos:'
                : 'Añadir rápido desde presets reales:'}
            </span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {pestanaActiva === 'telescopio' &&
              PRESETS_TELESCOPIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => manejarImportarPresetTelescopio(preset.id)}
                  className={`min-h-11 px-2.5 py-1 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                    tema,
                    false
                  )} ${claseFoco}`}
                >
                  + {preset.nombre}
                </button>
              ))}

            {pestanaActiva === 'ocular' &&
              OCULARES_COMUNES.map((ocular) => (
                <button
                  key={ocular.focalOcularMm}
                  type="button"
                  onClick={() => manejarImportarPresetOcular(ocular.focalOcularMm)}
                  className={`min-h-11 px-2.5 py-1 rounded-xl border text-xs font-mono dato-tabular cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                    tema,
                    false
                  )} ${claseFoco}`}
                >
                  + {ocular.etiqueta} ({ocular.fovAparenteGrados}°)
                </button>
              ))}

            {pestanaActiva === 'camara' &&
              sensoresDestacados.map((sensor) => (
                <button
                  key={sensor.id}
                  type="button"
                  onClick={() => manejarImportarPresetCamara(sensor.id)}
                  className={`min-h-11 px-2.5 py-1 rounded-xl border text-xs cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClasePildora(
                    tema,
                    false
                  )} ${claseFoco}`}
                >
                  + {sensor.nombre.split('(')[0]?.trim() || sensor.nombre}
                </button>
              ))}
          </div>
        </div>
      )}

      {/* Lista de elementos de la pestaña activa */}
      <div className="space-y-2" role="tabpanel" aria-label={`Lista de ${pestanaActiva}`}>
        {pestanaActiva === 'telescopio' &&
          (maletinOptico.telescopios.length === 0 ? (
            <p className="text-xs opacity-70 py-2">
              Aún no has guardado ningún telescopio o tubo óptico.
            </p>
          ) : (
            <ul className="space-y-2">
              {maletinOptico.telescopios.map((item) => {
                const esActivo = maletinOptico.telescopioActivoId === item.id;
                const confirmando = idConfirmandoEliminar === item.id;
                const fRel = item.focalMm / item.aperturaMm;
                return (
                  <li
                    key={item.id}
                    className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 min-w-0 ${obtenerClaseTarjetaItem(
                      tema,
                      esActivo
                    )}`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{item.nombre}</span>
                        {esActivo && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${obtenerClaseInsigniaActivo(
                              tema
                            )}`}
                          >
                            Activo
                          </span>
                        )}
                      </div>
                      <p className="dato-tabular font-mono text-[11px] opacity-80">
                        {item.aperturaMm} mm / {item.focalMm} mm · f/{fRel.toFixed(1)}
                      </p>
                      {item.notas && <p className="text-[11px] opacity-70">{item.notas}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!esActivo && (
                        <button
                          type="button"
                          onClick={() => {
                            seleccionarEquipoActivoMaletin('telescopio', item.id);
                            notificarEstado(`Telescopio activo: ${item.nombre}.`);
                            onEquipoActivado?.();
                          }}
                          className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                            tema,
                            false
                          )} ${claseFoco}`}
                        >
                          Activar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => iniciarEdicionTelescopio(item)}
                        aria-label={`Editar ${item.nombre}`}
                        className={`min-w-11 min-h-11 grid place-items-center rounded-xl border cursor-pointer ${obtenerClasePildora(
                          tema,
                          false
                        )} ${claseFoco}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      {confirmando ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              manejarConfirmarEliminacion('telescopio', item.id, item.nombre)
                            }
                            className={`min-h-11 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${obtenerClaseBotonPeligro(
                              tema,
                              true
                            )} ${claseFoco}`}
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdConfirmandoEliminar(null)}
                            className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                              tema,
                              false
                            )} ${claseFoco}`}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIdConfirmandoEliminar(item.id)}
                          aria-label={`Eliminar ${item.nombre}`}
                          className={`min-h-11 px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs cursor-pointer ${obtenerClaseBotonPeligro(
                            tema,
                            false
                          )} ${claseFoco}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ))}

        {pestanaActiva === 'ocular' &&
          (maletinOptico.oculares.length === 0 ? (
            <p className="text-xs opacity-70 py-2">
              Aún no has guardado ningún ocular en tu maletín.
            </p>
          ) : (
            <ul className="space-y-2">
              {maletinOptico.oculares.map((item) => {
                const esA = maletinOptico.ocularAId === item.id;
                const esB = maletinOptico.ocularBId === item.id;
                const confirmando = idConfirmandoEliminar === item.id;
                return (
                  <li
                    key={item.id}
                    className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 min-w-0 ${obtenerClaseTarjetaItem(
                      tema,
                      esA || esB
                    )}`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{item.nombre}</span>
                        {esA && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${obtenerClaseInsigniaActivo(
                              tema
                            )}`}
                          >
                            Ocular A
                          </span>
                        )}
                        {esB && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${obtenerClaseInsigniaActivo(
                              tema
                            )}`}
                          >
                            Ocular B
                          </span>
                        )}
                      </div>
                      <p className="dato-tabular font-mono text-[11px] opacity-80">
                        {item.focalMm} mm · {item.campoAparenteGrados}°
                        {item.barriletePulgadas ? ` · ${item.barriletePulgadas}"` : ''}
                      </p>
                      {item.notas && <p className="text-[11px] opacity-70">{item.notas}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={esA}
                        onClick={() => {
                          seleccionarEquipoActivoMaletin('ocularA', item.id);
                          notificarEstado(`Ocular A fijado en ${item.nombre}.`);
                          onEquipoActivado?.();
                        }}
                        className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                          tema,
                          esA
                        )} ${claseFoco}`}
                      >
                        Ocular A
                      </button>
                      <button
                        type="button"
                        aria-pressed={esB}
                        onClick={() => {
                          seleccionarEquipoActivoMaletin('ocularB', item.id);
                          notificarEstado(`Ocular B fijado en ${item.nombre}.`);
                          onEquipoActivado?.();
                        }}
                        className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                          tema,
                          esB
                        )} ${claseFoco}`}
                      >
                        Ocular B
                      </button>
                      <button
                        type="button"
                        onClick={() => iniciarEdicionOcular(item)}
                        aria-label={`Editar ${item.nombre}`}
                        className={`min-w-11 min-h-11 grid place-items-center rounded-xl border cursor-pointer ${obtenerClasePildora(
                          tema,
                          false
                        )} ${claseFoco}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      {confirmando ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              manejarConfirmarEliminacion('ocular', item.id, item.nombre)
                            }
                            className={`min-h-11 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${obtenerClaseBotonPeligro(
                              tema,
                              true
                            )} ${claseFoco}`}
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdConfirmandoEliminar(null)}
                            className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                              tema,
                              false
                            )} ${claseFoco}`}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIdConfirmandoEliminar(item.id)}
                          aria-label={`Eliminar ${item.nombre}`}
                          className={`min-h-11 px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs cursor-pointer ${obtenerClaseBotonPeligro(
                            tema,
                            false
                          )} ${claseFoco}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ))}

        {pestanaActiva === 'barlow' &&
          (maletinOptico.barlows.length === 0 ? (
            <p className="text-xs opacity-70 py-2">
              Aún no has guardado ninguna lente Barlow (ej. 2× o 3×).
            </p>
          ) : (
            <ul className="space-y-2">
              {maletinOptico.barlows.map((item) => {
                const esActiva = maletinOptico.barlowActivoId === item.id;
                const confirmando = idConfirmandoEliminar === item.id;
                return (
                  <li
                    key={item.id}
                    className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 min-w-0 ${obtenerClaseTarjetaItem(
                      tema,
                      esActiva
                    )}`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{item.nombre}</span>
                        {esActiva && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${obtenerClaseInsigniaActivo(
                              tema
                            )}`}
                          >
                            Activa
                          </span>
                        )}
                      </div>
                      <p className="dato-tabular font-mono text-[11px] opacity-80">
                        Factor {item.factor}×
                      </p>
                      {item.notas && <p className="text-[11px] opacity-70">{item.notas}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={esActiva}
                        onClick={() => {
                          seleccionarEquipoActivoMaletin('barlow', esActiva ? null : item.id);
                          notificarEstado(
                            esActiva
                              ? 'Lente Barlow desactivada (1×).'
                              : `Lente Barlow activa: ${item.nombre} (${item.factor}×).`
                          );
                          onEquipoActivado?.();
                        }}
                        className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                          tema,
                          esActiva
                        )} ${claseFoco}`}
                      >
                        {esActiva ? 'Quitar Barlow' : 'Activar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => iniciarEdicionBarlow(item)}
                        aria-label={`Editar ${item.nombre}`}
                        className={`min-w-11 min-h-11 grid place-items-center rounded-xl border cursor-pointer ${obtenerClasePildora(
                          tema,
                          false
                        )} ${claseFoco}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      {confirmando ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              manejarConfirmarEliminacion('barlow', item.id, item.nombre)
                            }
                            className={`min-h-11 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${obtenerClaseBotonPeligro(
                              tema,
                              true
                            )} ${claseFoco}`}
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdConfirmandoEliminar(null)}
                            className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                              tema,
                              false
                            )} ${claseFoco}`}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIdConfirmandoEliminar(item.id)}
                          aria-label={`Eliminar ${item.nombre}`}
                          className={`min-h-11 px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs cursor-pointer ${obtenerClaseBotonPeligro(
                            tema,
                            false
                          )} ${claseFoco}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ))}

        {pestanaActiva === 'camara' &&
          (maletinOptico.camaras.length === 0 ? (
            <p className="text-xs opacity-70 py-2">
              Aún no has guardado ninguna cámara o sensor astronómico.
            </p>
          ) : (
            <ul className="space-y-2">
              {maletinOptico.camaras.map((item) => {
                const esActiva = maletinOptico.camaraActivaId === item.id;
                const confirmando = idConfirmandoEliminar === item.id;
                return (
                  <li
                    key={item.id}
                    className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 min-w-0 ${obtenerClaseTarjetaItem(
                      tema,
                      esActiva
                    )}`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{item.nombre}</span>
                        {esActiva && (
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold ${obtenerClaseInsigniaActivo(
                              tema
                            )}`}
                          >
                            Activa
                          </span>
                        )}
                      </div>
                      <p className="dato-tabular font-mono text-[11px] opacity-80">
                        {item.anchoSensorMm}×{item.altoSensorMm} mm · {item.tamanoPixelUm} µm
                      </p>
                      {item.notas && <p className="text-[11px] opacity-70">{item.notas}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!esActiva && (
                        <button
                          type="button"
                          onClick={() => {
                            seleccionarEquipoActivoMaletin('camara', item.id);
                            notificarEstado(`Cámara activa: ${item.nombre}.`);
                            onEquipoActivado?.();
                          }}
                          className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                            tema,
                            false
                          )} ${claseFoco}`}
                        >
                          Activar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => iniciarEdicionCamara(item)}
                        aria-label={`Editar ${item.nombre}`}
                        className={`min-w-11 min-h-11 grid place-items-center rounded-xl border cursor-pointer ${obtenerClasePildora(
                          tema,
                          false
                        )} ${claseFoco}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      {confirmando ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              manejarConfirmarEliminacion('camara', item.id, item.nombre)
                            }
                            className={`min-h-11 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${obtenerClaseBotonPeligro(
                              tema,
                              true
                            )} ${claseFoco}`}
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setIdConfirmandoEliminar(null)}
                            className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                              tema,
                              false
                            )} ${claseFoco}`}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIdConfirmandoEliminar(item.id)}
                          aria-label={`Eliminar ${item.nombre}`}
                          className={`min-h-11 px-2.5 inline-flex items-center gap-1 rounded-xl border text-xs cursor-pointer ${obtenerClaseBotonPeligro(
                            tema,
                            false
                          )} ${claseFoco}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ))}
      </div>

      {/* Formulario accesible para añadir o editar elemento */}
      <form
        onSubmit={manejarGuardarFormulario}
        noValidate
        className={`p-3.5 rounded-xl border space-y-3 ${obtenerClaseTarjetaItem(tema, false)}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider opacity-85 flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {editandoId ? 'Editar pieza seleccionada' : `Añadir ${pestanaActiva}`}
            </span>
          </h4>
          {editandoId && (
            <button
              type="button"
              onClick={limpiarFormulario}
              className={`min-h-11 px-2.5 rounded-xl border text-xs cursor-pointer ${obtenerClasePildora(
                tema,
                false
              )} ${claseFoco}`}
            >
              Cancelar edición
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor={`${prefijoId}-nombre`} className="block text-[11px] opacity-80">
              Nombre del equipo
            </label>
            <input
              id={`${prefijoId}-nombre`}
              type="text"
              maxLength={MAX_LONGITUD_NOMBRE_EQUIPO}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder={
                pestanaActiva === 'telescopio'
                  ? 'Ej. Newton 200/1000'
                  : pestanaActiva === 'ocular'
                    ? 'Ej. Ocular 10 mm 68°'
                    : pestanaActiva === 'barlow'
                      ? 'Ej. Barlow Apocromática 2×'
                      : 'Ej. IMX533 Color'
              }
              className={`w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
            />
          </div>

          {pestanaActiva === 'telescopio' && (
            <>
              <div className="space-y-1">
                <label htmlFor={`${prefijoId}-apertura`} className="block text-[11px] opacity-80">
                  Apertura (mm)
                </label>
                <input
                  id={`${prefijoId}-apertura`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.telescopio.aperturaMm.min}
                  max={RANGOS_MALETIN_OPTICO.telescopio.aperturaMm.max}
                  step="1"
                  value={aperturaMm}
                  onChange={(e) => setAperturaMm(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${prefijoId}-focal-tubo`} className="block text-[11px] opacity-80">
                  Focal (mm)
                </label>
                <input
                  id={`${prefijoId}-focal-tubo`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.telescopio.focalMm.min}
                  max={RANGOS_MALETIN_OPTICO.telescopio.focalMm.max}
                  step="10"
                  value={focalTuboMm}
                  onChange={(e) => setFocalTuboMm(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
            </>
          )}

          {pestanaActiva === 'ocular' && (
            <>
              <div className="space-y-1">
                <label htmlFor={`${prefijoId}-focal-ocular`} className="block text-[11px] opacity-80">
                  Focal ocular (mm)
                </label>
                <input
                  id={`${prefijoId}-focal-ocular`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.ocular.focalMm.min}
                  max={RANGOS_MALETIN_OPTICO.ocular.focalMm.max}
                  step="0.5"
                  value={focalOcularMm}
                  onChange={(e) => setFocalOcularMm(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${prefijoId}-campo-aparente`} className="block text-[11px] opacity-80">
                  Campo aparente (°)
                </label>
                <input
                  id={`${prefijoId}-campo-aparente`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.ocular.campoAparenteGrados.min}
                  max={RANGOS_MALETIN_OPTICO.ocular.campoAparenteGrados.max}
                  step="1"
                  value={campoAparenteGrados}
                  onChange={(e) => setCampoAparenteGrados(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor={`${prefijoId}-barrilete`} className="block text-[11px] opacity-80">
                  Barrilete
                </label>
                <select
                  id={`${prefijoId}-barrilete`}
                  value={barriletePulgadas}
                  onChange={(e) => setBarriletePulgadas(e.target.value === '2' ? '2' : '1.25')}
                  className={`w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                >
                  <option value="1.25">1,25&quot;</option>
                  <option value="2">2&quot;</option>
                </select>
              </div>
            </>
          )}

          {pestanaActiva === 'barlow' && (
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor={`${prefijoId}-factor`} className="block text-[11px] opacity-80">
                Factor multiplicador (×)
              </label>
              <input
                id={`${prefijoId}-factor`}
                type="number"
                inputMode="decimal"
                min={RANGOS_MALETIN_OPTICO.barlow.factor.min}
                max={RANGOS_MALETIN_OPTICO.barlow.factor.max}
                step="0.1"
                value={factorBarlow}
                onChange={(e) => setFactorBarlow(e.target.value)}
                className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
              />
            </div>
          )}

          {pestanaActiva === 'camara' && (
            <>
              <div className="space-y-1">
                <label htmlFor={`${prefijoId}-ancho-sensor`} className="block text-[11px] opacity-80">
                  Ancho sensor (mm)
                </label>
                <input
                  id={`${prefijoId}-ancho-sensor`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.camara.anchoSensorMm.min}
                  max={RANGOS_MALETIN_OPTICO.camara.anchoSensorMm.max}
                  step="0.1"
                  value={anchoSensorMm}
                  onChange={(e) => setAnchoSensorMm(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor={`${prefijoId}-alto-sensor`} className="block text-[11px] opacity-80">
                  Alto sensor (mm)
                </label>
                <input
                  id={`${prefijoId}-alto-sensor`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.camara.altoSensorMm.min}
                  max={RANGOS_MALETIN_OPTICO.camara.altoSensorMm.max}
                  step="0.1"
                  value={altoSensorMm}
                  onChange={(e) => setAltoSensorMm(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label htmlFor={`${prefijoId}-pixel`} className="block text-[11px] opacity-80">
                  Tamaño de píxel (µm)
                </label>
                <input
                  id={`${prefijoId}-pixel`}
                  type="number"
                  inputMode="decimal"
                  min={RANGOS_MALETIN_OPTICO.camara.tamanoPixelUm.min}
                  max={RANGOS_MALETIN_OPTICO.camara.tamanoPixelUm.max}
                  step="0.01"
                  value={tamanoPixelUm}
                  onChange={(e) => setTamanoPixelUm(e.target.value)}
                  className={`dato-tabular font-mono w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
                />
              </div>
            </>
          )}

          <div className="space-y-1 sm:col-span-2">
            <label htmlFor={`${prefijoId}-notas`} className="block text-[11px] opacity-80">
              Notas (opcional)
            </label>
            <input
              id={`${prefijoId}-notas`}
              type="text"
              maxLength={MAX_LONGITUD_NOTAS_EQUIPO}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej. Con reductor 0,8×, filtro UHC..."
              className={`w-full min-h-11 px-3 rounded-xl border text-xs ${claseInput} ${claseFoco}`}
            />
          </div>
        </div>

        {erroresFormulario.length > 0 && (
          <div
            role="alert"
            className={`p-2.5 rounded-xl border text-xs space-y-1 ${obtenerClaseAvisoEstado(
              tema,
              true
            )}`}
          >
            {erroresFormulario.map((err) => (
              <p key={err}>{err}</p>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="submit"
            className={`min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
              tema
            )} ${claseFoco}`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{editandoId ? 'Guardar cambios' : 'Guardar en maletín'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}

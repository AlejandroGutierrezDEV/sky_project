import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { Crosshair, Download, MapPin, Star, Trash2, Upload, X } from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { MAX_FAVORITOS } from '../hooks/useFavoritosUbicacion';
import { MAX_NOMBRE_UBICACION } from '../hooks/useLocation';
import type { EscalaBortle, TemaVisual, Ubicacion } from '../types/astronomy';
import {
  DESCRIPCIONES_BORTLE,
  NIVELES_BORTLE,
  esEscalaBortleValida,
  normalizarEscalaBortle,
} from '../utils/astronomia/calidadCielo';
import {
  MAX_BYTES_BACKUP_OBSERVATORIO,
  exportarCopiaSeguridadJson,
  obtenerNombreArchivoBackup,
  restaurarCopiaSeguridadJson,
} from '../utils/backupObservatorio';
import {
  esZonaHorariaIANAValida,
  inferirZonaHorariaPorCoordenadas,
  normalizarZonaHoraria,
} from '../utils/lunarCalculations';

const ZONAS_HORARIAS_COMUNES: readonly { id: string; etiqueta: string }[] = [
  { id: 'auto', etiqueta: 'Automática (según coordenadas)' },
  { id: 'Europe/Madrid', etiqueta: 'Europe/Madrid (Península)' },
  { id: 'Atlantic/Canary', etiqueta: 'Atlantic/Canary (Canarias)' },
  { id: 'Europe/London', etiqueta: 'Europe/London (UTC/BST)' },
  { id: 'Europe/Berlin', etiqueta: 'Europe/Berlin (Europa Central)' },
  { id: 'Arctic/Longyearbyen', etiqueta: 'Arctic/Longyearbyen (Ártico)' },
  { id: 'America/New_York', etiqueta: 'America/New_York (Este EE. UU.)' },
  { id: 'America/Los_Angeles', etiqueta: 'America/Los_Angeles (Pacífico)' },
  { id: 'America/Santiago', etiqueta: 'America/Santiago (Chile / Andes)' },
  { id: 'Asia/Tokyo', etiqueta: 'Asia/Tokyo (Japón)' },
  { id: 'Australia/Sydney', etiqueta: 'Australia/Sydney (Australia)' },
  { id: 'UTC', etiqueta: 'UTC (Tiempo Universal)' },
];

interface BorradorFormularioUbicacion {
  claveOrigen: string;
  nombre: string;
  latitud: string;
  longitud: string;
  altitud: string;
  bortle: EscalaBortle;
  timezone: string;
}

interface ErroresUbicacion {
  latitud?: string;
  longitud?: string;
  altitud?: string;
}

function parsearNumeroEstricto(texto: string): number {
  const limpio = texto.trim();
  if (limpio === '') return Number.NaN;
  return Number(limpio);
}

async function leerArchivoComoTexto(archivo: File): Promise<string> {
  if (typeof archivo.text === 'function') {
    return archivo.text();
  }
  return new Promise<string>((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => {
      resolve(typeof lector.result === 'string' ? lector.result : '');
    };
    lector.onerror = () => {
      reject(new Error('No se pudo leer el archivo seleccionado.'));
    };
    lector.readAsText(archivo);
  });
}

function validarFormularioUbicacion(form: Omit<BorradorFormularioUbicacion, 'claveOrigen'>): {
  errores: ErroresUbicacion;
  ubicacionValida: Ubicacion | null;
} {
  const errores: ErroresUbicacion = {};
  const lat = parsearNumeroEstricto(form.latitud);
  const lon = parsearNumeroEstricto(form.longitud);
  const alt = parsearNumeroEstricto(form.altitud);

  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    errores.latitud = 'Debe estar entre -90 y 90.';
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    errores.longitud = 'Debe estar entre -180 y 180.';
  }
  if (!Number.isFinite(alt) || alt < -500 || alt > 9000) {
    errores.altitud = 'Debe estar entre -500 y 9000 m.';
  }

  if (Object.keys(errores).length > 0) {
    return { errores, ubicacionValida: null };
  }

  const timezoneResuelta =
    form.timezone === 'auto' || !esZonaHorariaIANAValida(form.timezone)
      ? inferirZonaHorariaPorCoordenadas(lat, lon)
      : form.timezone;

  return {
    errores,
    ubicacionValida: {
      nombre: form.nombre.slice(0, MAX_NOMBRE_UBICACION),
      latitud: lat,
      longitud: lon,
      altitud: alt,
      bortle: normalizarEscalaBortle(form.bortle),
      timezone: timezoneResuelta,
    },
  };
}

function obtenerClaseOptionSelect(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-black text-red-500';
  if (tema === 'claro') return 'bg-slate-50 text-slate-900';
  return 'bg-slate-950 text-slate-100';
}

function obtenerClaseBotonAplicar(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/70 text-red-400 hover:bg-red-950';
  if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-slate-50 hover:bg-sky-800';
  return 'border-sky-500/60 bg-sky-600 text-slate-50 hover:bg-sky-500';
}

function obtenerClaseErrorInline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/40 text-red-400';
  if (tema === 'claro') return 'border-rose-400 bg-rose-50 text-rose-800';
  return 'border-rose-500/40 bg-rose-500/10 text-rose-300';
}

function obtenerClaseAvisoExito(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/40 text-red-400';
  if (tema === 'claro') return 'border-emerald-300 bg-emerald-50 text-emerald-700';
  return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300';
}

function obtenerClaseAvisoInformativo(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-700 bg-red-950/50 text-red-400';
  if (tema === 'claro') return 'border-sky-300 bg-sky-50 text-sky-900';
  return 'border-sky-500/40 bg-sky-500/10 text-sky-200';
}

function obtenerClaseChipFavorito(tema: TemaVisual, activo: boolean): string {
  if (!activo) return 'border-current/25 hover:border-current/45';
  if (tema === 'rojo') return 'border-red-500 bg-red-950/60 text-red-400';
  if (tema === 'claro') return 'border-sky-600 bg-sky-50 text-sky-900';
  return 'border-sky-400/70 bg-sky-500/15 text-sky-200';
}

function obtenerClaseBotonRestablecer(tema: TemaVisual, confirmando: boolean): string {
  if (confirmando) {
    if (tema === 'rojo') return 'border-red-500 bg-red-950 text-red-300 hover:bg-red-900/80';
    if (tema === 'claro') return 'border-rose-600 bg-rose-600 text-slate-50 hover:bg-rose-700';
    return 'border-rose-500 bg-rose-600/90 text-slate-50 hover:bg-rose-500';
  }
  if (tema === 'rojo') return 'border-red-800/80 text-red-400 hover:bg-red-950/60';
  if (tema === 'claro') return 'border-rose-300 text-rose-700 hover:bg-rose-50';
  return 'border-rose-500/40 text-rose-300 hover:bg-rose-500/15';
}

export interface PanelConfiguracionUbicacionProps {
  claseTarjeta: string;
}

export function PanelConfiguracionUbicacion({
  claseTarjeta,
}: PanelConfiguracionUbicacionProps) {
  const {
    ubicacion,
    coordinates,
    claveDiaCivil,
    bortleActual,
    tema,
    actualizarUbicacion,
    cargandoGPS,
    errorGPS,
    limpiarErrorGPS,
    detectarGPS,
    avisoBortleGPS,
    cerrarAvisoBortleGPS,
    avisoReset,
    limpiarAvisosUbicacion,
    restablecerDatosObservatorio,
    favoritos,
    avisoFavorito,
    guardarFavorito,
    eliminarFavorito,
    seleccionarFavorito,
  } = useObservatorio();

  const idErrorLat = useId();
  const idErrorLon = useId();
  const idErrorAlt = useId();

  const [borrador, setBorrador] = useState<BorradorFormularioUbicacion | null>(null);
  const [confirmandoReset, setConfirmandoReset] = useState(false);
  const [avisoBackup, setAvisoBackup] = useState<{
    tipo: 'exito' | 'error';
    mensaje: string;
  } | null>(null);
  const timeoutResetRef = useRef<number | null>(null);
  const inputBackupRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutResetRef.current !== null) {
        window.clearTimeout(timeoutResetRef.current);
      }
    };
  }, []);

  const zonaBase = normalizarZonaHoraria(
    ubicacion.timezone ?? coordinates.timezone,
    ubicacion.latitud,
    ubicacion.longitud
  );
  const claveOrigenActual = `${ubicacion.nombre}|${ubicacion.latitud}|${ubicacion.longitud}|${ubicacion.altitud}|${bortleActual}|${zonaBase}`;

  const formularioActivo = useMemo(
    () =>
      borrador !== null && borrador.claveOrigen === claveOrigenActual
        ? borrador
        : {
            claveOrigen: claveOrigenActual,
            nombre: ubicacion.nombre,
            latitud: String(ubicacion.latitud),
            longitud: String(ubicacion.longitud),
            altitud: String(ubicacion.altitud),
            bortle: bortleActual,
            timezone: zonaBase,
          },
    [borrador, claveOrigenActual, ubicacion, bortleActual, zonaBase]
  );

  const { errores, ubicacionValida } = useMemo(
    () => validarFormularioUbicacion(formularioActivo),
    [formularioActivo]
  );

  const hayErroresUbicacion = Object.keys(errores).length > 0;
  const ubicacionSinCambios =
    ubicacionValida !== null &&
    ubicacionValida.nombre === ubicacion.nombre &&
    ubicacionValida.latitud === ubicacion.latitud &&
    ubicacionValida.longitud === ubicacion.longitud &&
    ubicacionValida.altitud === ubicacion.altitud &&
    normalizarEscalaBortle(ubicacionValida.bortle) === bortleActual &&
    (ubicacionValida.timezone ?? zonaBase) === zonaBase;

  const cancelarConfirmacionReset = () => {
    if (timeoutResetRef.current !== null) {
      window.clearTimeout(timeoutResetRef.current);
      timeoutResetRef.current = null;
    }
    setConfirmandoReset(false);
  };

  const actualizarCampoTexto = (
    campo: 'nombre' | 'latitud' | 'longitud' | 'altitud' | 'timezone',
    valor: string
  ) => {
    cancelarConfirmacionReset();
    const sanitizado = campo === 'nombre' ? valor.slice(0, MAX_NOMBRE_UBICACION) : valor;
    setBorrador({
      ...formularioActivo,
      claveOrigen: claveOrigenActual,
      [campo]: sanitizado,
    });
    limpiarAvisosUbicacion();
  };

  const actualizarCampoBortle = (valor: string) => {
    cancelarConfirmacionReset();
    const numero = Number(valor);
    if (!esEscalaBortleValida(numero)) return;
    setBorrador({
      ...formularioActivo,
      claveOrigen: claveOrigenActual,
      bortle: numero,
    });
    limpiarAvisosUbicacion();
  };

  const manejarAplicarUbicacion = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    limpiarAvisosUbicacion();
    if (!ubicacionValida) return;
    setBorrador(null);
    actualizarUbicacion(ubicacionValida);
  };

  const manejarGuardarFavorito = () => {
    guardarFavorito(ubicacionValida);
  };

  const manejarDetectarGPS = () => {
    setBorrador(null);
    detectarGPS();
  };

  const manejarRestablecer = () => {
    if (!confirmandoReset) {
      limpiarAvisosUbicacion();
      setConfirmandoReset(true);
      if (timeoutResetRef.current !== null) {
        window.clearTimeout(timeoutResetRef.current);
      }
      timeoutResetRef.current = window.setTimeout(() => {
        setConfirmandoReset(false);
        timeoutResetRef.current = null;
      }, 3000);
      return;
    }

    if (timeoutResetRef.current !== null) {
      window.clearTimeout(timeoutResetRef.current);
      timeoutResetRef.current = null;
    }
    setConfirmandoReset(false);
    setBorrador(null);
    setAvisoBackup(null);
    restablecerDatosObservatorio();
  };

  const manejarExportarBackup = () => {
    cancelarConfirmacionReset();
    limpiarAvisosUbicacion();
    try {
      const nombreArchivo = obtenerNombreArchivoBackup(claveDiaCivil, coordinates.timezone);
      exportarCopiaSeguridadJson(claveDiaCivil, coordinates.timezone);
      setAvisoBackup({
        tipo: 'exito',
        mensaje: `Copia de seguridad exportada (${nombreArchivo}).`,
      });
    } catch {
      setAvisoBackup({
        tipo: 'error',
        mensaje: 'No se pudo generar el archivo de copia de seguridad en este dispositivo.',
      });
    }
  };

  const manejarAbrirSelectorBackup = () => {
    cancelarConfirmacionReset();
    limpiarAvisosUbicacion();
    inputBackupRef.current?.click();
  };

  const manejarImportarBackup = async (evento: ChangeEvent<HTMLInputElement>) => {
    const archivo = evento.target.files?.[0];
    evento.target.value = '';
    if (!archivo) return;

    if (archivo.size > MAX_BYTES_BACKUP_OBSERVATORIO) {
      setAvisoBackup({
        tipo: 'error',
        mensaje: 'El archivo supera el tamaño máximo permitido (2 MB).',
      });
      return;
    }

    try {
      const contenido = await leerArchivoComoTexto(archivo);
      const resultado = restaurarCopiaSeguridadJson(contenido);
      setAvisoBackup({
        tipo: resultado.ok ? 'exito' : 'error',
        mensaje: resultado.mensaje,
      });
    } catch {
      setAvisoBackup({
        tipo: 'error',
        mensaje: 'No se pudo leer el archivo seleccionado. Comprueba que sea un JSON válido.',
      });
    }
  };

  const claseEsquemaInput = tema !== 'claro' ? '[color-scheme:dark]' : '';

  return (
    <section
      id="panel-ubicacion"
      className={`p-4 rounded-2xl border ${claseTarjeta} space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <MapPin className="w-4 h-4" aria-hidden="true" /> Configurar punto de observación
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={manejarGuardarFavorito}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-11 sm:min-h-8 rounded-lg text-xs font-medium border border-current/30 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
          >
            <Star className="w-3.5 h-3.5" aria-hidden="true" />
            Guardar en favoritos
          </button>
          <button
            type="button"
            onClick={manejarDetectarGPS}
            disabled={cargandoGPS}
            className="flex items-center gap-1.5 px-3 py-1.5 min-h-11 sm:min-h-8 rounded-lg text-xs font-medium border border-current/30 hover:bg-current/10 cursor-pointer disabled:opacity-50 transition-colors motion-reduce:transition-none"
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            {cargandoGPS ? 'Obteniendo GPS...' : 'Usar GPS del dispositivo'}
          </button>
        </div>
      </div>

      {errorGPS && (
        <div
          role="alert"
          className={`text-xs px-3 py-2 rounded-lg border flex items-start justify-between gap-2 ${obtenerClaseErrorInline(
            tema
          )}`}
        >
          <div className="space-y-0.5">
            <p className="font-medium">{errorGPS}</p>
            <p className="opacity-85">
              Puedes introducir las coordenadas manualmente o elegir un observatorio favorito más abajo.
            </p>
          </div>
          <button
            type="button"
            onClick={limpiarErrorGPS}
            aria-label="Cerrar aviso de geolocalización"
            className="grid place-items-center min-w-11 min-h-11 sm:min-w-7 sm:min-h-7 rounded opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {avisoFavorito && (
        <p
          role="status"
          className={`text-xs px-3 py-2 rounded-lg border ${obtenerClaseErrorInline(tema)}`}
        >
          {avisoFavorito}
        </p>
      )}

      {avisoBortleGPS && (
        <div
          role="status"
          className={`text-xs px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${obtenerClaseAvisoInformativo(
            tema
          )}`}
        >
          <span>{avisoBortleGPS}</span>
          <button
            type="button"
            onClick={cerrarAvisoBortleGPS}
            aria-label="Cerrar aviso de escala Bortle"
            className="grid place-items-center min-w-11 min-h-11 sm:min-w-7 sm:min-h-7 rounded opacity-75 hover:opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <form onSubmit={manejarAplicarUbicacion} className="space-y-3" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-sm">
          <label className="space-y-1">
            <span className="text-xs opacity-70">Nombre del lugar</span>
            <input
              type="text"
              maxLength={MAX_NOMBRE_UBICACION}
              value={formularioActivo.nombre}
              onChange={(e) => actualizarCampoTexto('nombre', e.target.value)}
              className={`w-full min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent ${claseEsquemaInput}`}
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs opacity-70">Latitud (°N)</span>
            <input
              type="number"
              inputMode="decimal"
              min={-90}
              max={90}
              step="0.0001"
              aria-invalid={Boolean(errores.latitud)}
              aria-describedby={errores.latitud ? idErrorLat : undefined}
              value={formularioActivo.latitud}
              onChange={(e) => actualizarCampoTexto('latitud', e.target.value)}
              className={`w-full min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput}`}
            />
            {errores.latitud && (
              <span id={idErrorLat} className="block text-[11px] opacity-90">
                {errores.latitud}
              </span>
            )}
          </label>
          <label className="space-y-1">
            <span className="text-xs opacity-70">Longitud (°E)</span>
            <input
              type="number"
              inputMode="decimal"
              min={-180}
              max={180}
              step="0.0001"
              aria-invalid={Boolean(errores.longitud)}
              aria-describedby={errores.longitud ? idErrorLon : undefined}
              value={formularioActivo.longitud}
              onChange={(e) => actualizarCampoTexto('longitud', e.target.value)}
              className={`w-full min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput}`}
            />
            {errores.longitud && (
              <span id={idErrorLon} className="block text-[11px] opacity-90">
                {errores.longitud}
              </span>
            )}
          </label>
          <label className="space-y-1">
            <span className="text-xs opacity-70">Altitud (metros)</span>
            <input
              type="number"
              inputMode="decimal"
              min={-500}
              max={9000}
              aria-invalid={Boolean(errores.altitud)}
              aria-describedby={errores.altitud ? idErrorAlt : undefined}
              value={formularioActivo.altitud}
              onChange={(e) => actualizarCampoTexto('altitud', e.target.value)}
              className={`w-full min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent font-mono ${claseEsquemaInput}`}
            />
            {errores.altitud && (
              <span id={idErrorAlt} className="block text-[11px] opacity-90">
                {errores.altitud}
              </span>
            )}
          </label>
          <label className="space-y-1">
            <span className="text-xs opacity-70">Escala Bortle (1–9)</span>
            <select
              aria-label="Escala Bortle de contaminación lumínica (1 a 9)"
              value={formularioActivo.bortle}
              onChange={(e) => actualizarCampoBortle(e.target.value)}
              className={`w-full min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent text-xs cursor-pointer ${claseEsquemaInput}`}
            >
              {NIVELES_BORTLE.map((nivel) => (
                <option
                  key={nivel}
                  value={nivel}
                  className={obtenerClaseOptionSelect(tema)}
                >
                  {DESCRIPCIONES_BORTLE[nivel]}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-xs opacity-70">Zona horaria (IANA)</span>
            <select
              aria-label="Zona horaria IANA del observatorio"
              value={formularioActivo.timezone}
              onChange={(e) => actualizarCampoTexto('timezone', e.target.value)}
              className={`w-full min-h-11 sm:min-h-10 px-3 py-1.5 rounded-lg border border-current/25 bg-transparent text-xs font-mono cursor-pointer ${claseEsquemaInput}`}
            >
              {ZONAS_HORARIAS_COMUNES.map((zona) => (
                <option
                  key={zona.id}
                  value={zona.id}
                  className={obtenerClaseOptionSelect(tema)}
                >
                  {zona.etiqueta}
                </option>
              ))}
              {formularioActivo.timezone !== 'auto' &&
                !ZONAS_HORARIAS_COMUNES.some((z) => z.id === formularioActivo.timezone) && (
                  <option
                    value={formularioActivo.timezone}
                    className={obtenerClaseOptionSelect(tema)}
                  >
                    {formularioActivo.timezone} (Actual)
                  </option>
                )}
            </select>
          </label>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={hayErroresUbicacion || ubicacionSinCambios}
            className={`min-h-11 sm:min-h-8 px-3.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed ${obtenerClaseBotonAplicar(
              tema
            )}`}
          >
            Aplicar ubicación
          </button>
        </div>
      </form>

      {favoritos.length > 0 && (
        <div className="pt-2 border-t border-current/15 space-y-2">
          <div className="flex items-center justify-between text-xs opacity-75">
            <span className="flex items-center gap-1.5 font-medium">
              <Star className="w-3.5 h-3.5" aria-hidden="true" /> Observatorios favoritos
            </span>
            <span className="font-mono">
              {favoritos.length}/{MAX_FAVORITOS}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {favoritos.map((fav) => {
              const esActual =
                Math.abs(fav.latitud - ubicacion.latitud) < 0.0005 &&
                Math.abs(fav.longitud - ubicacion.longitud) < 0.0005 &&
                fav.nombre === ubicacion.nombre;
              return (
                <div
                  key={fav.id}
                  className={`inline-flex items-center rounded-full border text-xs transition-colors motion-reduce:transition-none ${obtenerClaseChipFavorito(
                    tema,
                    esActual
                  )}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setBorrador(null);
                      seleccionarFavorito(fav);
                    }}
                    title={`${fav.nombre} (${fav.latitud}°, ${fav.longitud}° · ${fav.altitud}m · Bortle ${fav.bortle})`}
                    className="pl-3 pr-2 min-h-11 sm:min-h-8 cursor-pointer flex items-center gap-1.5 font-medium"
                  >
                    <MapPin className="w-3 h-3 opacity-75 shrink-0" aria-hidden="true" />
                    <span>{fav.nombre}</span>
                    <span className="font-mono text-[10px] opacity-70">B{fav.bortle}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => eliminarFavorito(fav.id)}
                    aria-label={`Eliminar ${fav.nombre} de favoritos`}
                    title="Eliminar favorito"
                    className="pr-2.5 pl-1.5 min-h-11 sm:min-h-8 opacity-60 hover:opacity-100 cursor-pointer flex items-center"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="pt-3 border-t border-current/15 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <p className="font-medium">Copia de seguridad local (.json)</p>
            <p className="opacity-70">
              Exporta o restaura tus observatorios favoritos, el cuaderno de campo y tu configuración óptica.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputBackupRef}
              type="file"
              accept="application/json,.json"
              onChange={(evento) => {
                void manejarImportarBackup(evento);
              }}
              aria-label="Seleccionar archivo JSON de copia de seguridad"
              className="hidden"
            />
            <button
              type="button"
              onClick={manejarExportarBackup}
              className="min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-current/30 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Exportar copia (.json)
            </button>
            <button
              type="button"
              onClick={manejarAbrirSelectorBackup}
              className="min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-current/30 hover:bg-current/10 cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Importar copia (.json)
            </button>
          </div>
        </div>

        {avisoBackup && (
          <p
            role={avisoBackup.tipo === 'error' ? 'alert' : 'status'}
            className={`text-xs px-3 py-2 rounded-lg border ${
              avisoBackup.tipo === 'error'
                ? obtenerClaseErrorInline(tema)
                : obtenerClaseAvisoExito(tema)
            }`}
          >
            {avisoBackup.mensaje}
          </p>
        )}

        <div className="pt-3 border-t border-current/15 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 text-xs">
            <p className="font-medium">Restablecer datos locales</p>
            <p className="opacity-70">
              Borra ubicación, favoritos, tema y preferencias del mapa guardadas en este navegador.
            </p>
          </div>
          <button
            type="button"
            onClick={manejarRestablecer}
            aria-label={
              confirmandoReset
                ? 'Confirmar borrado de ubicación, favoritos y preferencias guardadas'
                : 'Restablecer ubicación, favoritos y preferencias guardadas'
            }
            className={`min-h-11 sm:min-h-8 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonRestablecer(
              tema,
              confirmandoReset
            )}`}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            {confirmandoReset ? '¿Confirmar borrado?' : 'Restablecer datos'}
          </button>
        </div>
      </div>

      {avisoReset && (
        <p
          role="status"
          className={`text-xs px-3 py-2 rounded-lg border ${obtenerClaseAvisoExito(tema)}`}
        >
          {avisoReset}
        </p>
      )}
    </section>
  );
}

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookText,
  Check,
  Download,
  FileSpreadsheet,
  Filter,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Star,
  Telescope,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { CONSTELACIONES_IAU, obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import { CATALOGO_ESTRELLAS } from '../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../data/messier110';
import { CATALOGO_NGC_IC_CURADO, obtenerObjetoNgcIcPorId } from '../data/ngcIcCurado';
import { CLAVE_CONFIGURACION_TELESCOPIO } from '../data/presetsTelescopio';
import {
  MAX_LONGITUD_EQUIPO_CUADERNO,
  MAX_LONGITUD_NOTAS_CUADERNO,
  useCuadernoObservacion,
} from '../hooks/useCuadernoObservacion';
import { useViewportMovil } from '../hooks/useViewportMovil';
import type {
  ContextoRegistroCuaderno,
  CuerpoCeleste,
  ObjetivoMaratonMessier,
  RegistroObservacion,
  ResultadoImportacionCsv,
  TemaVisual,
  ValoracionSeeing,
} from '../types/astronomy';
import { extraerIdsMessierObservados } from '../utils/astronomia/maratonMessier';
import {
  calcularResumenProgresoNgcIc,
  formatearEtiquetaTipoNgcIc,
} from '../utils/astronomia/progresoNgcIc';
import {
  esConfiguracionTelescopioValida,
  formatearResumenEquipoOptico,
  normalizarConfiguracionTelescopio,
} from '../utils/astronomia/opticaTelescopio';
import { calcularEstadisticasCuaderno } from '../utils/estadisticasCuaderno';
import {
  ETIQUETA_CATEGORIA_CUADERNO,
  exportarCuadernoCsv,
  exportarCuadernoMarkdown,
  formatearFechaHoraRegistroIANA,
} from '../utils/exportarSesion';
import {
  FILTROS_CUADERNO_INICIALES,
  esRangoFechasInvertido,
  filtrarRegistrosCuaderno,
  normalizarTextoBusqueda,
  type CategoriaFiltroCuaderno,
  type CriteriosFiltroCuaderno,
} from '../utils/filtrosCuaderno';
import { MAX_BYTES_CSV_IMPORTACION } from '../utils/importarCuadernoCsv';
import { MaratonMessierPanel } from './MaratonMessierPanel';
import { PanelAnaliticaCuaderno } from './cuaderno/PanelAnaliticaCuaderno';
import { ResumenProgresoNgcIcPanel } from './cuaderno/ResumenProgresoNgcIcPanel';
import { NumeroAnimado } from './ui/NumeroAnimado';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from './ui/PestanaDeslizante';

type CategoriaRegistro = RegistroObservacion['categoriaAstro'];
type VistaCuaderno = 'bitacora' | 'maraton' | 'analitica';
type AmbitoEstadisticas = 'total' | 'filtrados';

interface AvisoImportacionCsv {
  tipo: 'exito' | 'aviso' | 'error';
  resumen: string;
  detalles: ReadonlyArray<string>;
}

interface OpcionAstroCuaderno {
  id: string;
  nombre: string;
  categoria: CategoriaRegistro;
  subtitulo: string;
}

const FILTROS_CATEGORIA: readonly { id: CategoriaFiltroCuaderno; etiqueta: string }[] = [
  { id: 'todas', etiqueta: 'Todas' },
  { id: 'messier', etiqueta: 'Messier' },
  { id: 'planeta', etiqueta: 'Planetas' },
  { id: 'luna', etiqueta: 'Luna' },
  { id: 'estrella', etiqueta: 'Estrellas' },
  { id: 'constelacion', etiqueta: 'Constelaciones' },
];

const OPCIONES_SEEING_MINIMO: readonly { valor: string; etiqueta: string }[] = [
  { valor: '', etiqueta: 'Cualquiera' },
  { valor: '2', etiqueta: '≥ 2/5 (Malo o mejor)' },
  { valor: '3', etiqueta: '≥ 3/5 (Aceptable o mejor)' },
  { valor: '4', etiqueta: '≥ 4/5 (Bueno o excelente)' },
  { valor: '5', etiqueta: '5/5 (Solo excelente)' },
];

const VALORES_SEEING: readonly { valor: ValoracionSeeing; etiqueta: string }[] = [
  { valor: 1, etiqueta: 'Muy malo' },
  { valor: 2, etiqueta: 'Malo' },
  { valor: 3, etiqueta: 'Aceptable' },
  { valor: 4, etiqueta: 'Bueno' },
  { valor: 5, etiqueta: 'Excelente' },
];

const MAX_SUGERENCIAS_CATALOGO = 12;

const CLASE_PANEL_MODAL: Record<TemaVisual, string> = {
  oscuro: 'bg-slate-950/95 border-cyan-400/25 text-slate-100 shadow-2xl shadow-black/80',
  claro: 'bg-slate-50 border-slate-300 text-slate-900 shadow-2xl shadow-slate-900/20',
  rojo: 'bg-black border-red-800 text-red-500 shadow-2xl shadow-black',
};

const CLASE_ACENTO: Record<TemaVisual, string> = {
  oscuro: 'text-cyan-300',
  claro: 'text-sky-700',
  rojo: 'text-red-500',
};

const CLASE_FOCO: Record<TemaVisual, string> = {
  oscuro: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400',
  claro: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600',
  rojo: 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500',
};

function obtenerClaseBotonPrimario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-600 bg-red-950/80 text-red-400 hover:bg-red-950';
  }
  if (tema === 'claro') {
    return 'border-sky-600 bg-sky-600 text-white hover:bg-sky-700';
  }
  return 'border-cyan-400/50 bg-cyan-600/90 text-white hover:bg-cyan-500';
}

function obtenerClaseBotonSecundario(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800 bg-black text-red-400 hover:bg-red-950/60';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 hover:bg-slate-800';
}

function obtenerClaseBotonPeligro(tema: TemaVisual, confirmando: boolean): string {
  if (confirmando) {
    if (tema === 'rojo') return 'border-red-500 bg-red-950 text-red-400 hover:bg-red-900/80';
    if (tema === 'claro') return 'border-rose-600 bg-rose-600 text-white hover:bg-rose-700';
    return 'border-rose-500 bg-rose-600 text-white hover:bg-rose-500';
  }
  if (tema === 'rojo') return 'border-red-800/80 text-red-400 hover:bg-red-950/60';
  if (tema === 'claro') return 'border-rose-300 text-rose-700 hover:bg-rose-50';
  return 'border-rose-500/40 text-rose-300 hover:bg-rose-500/15';
}

function obtenerClaseFiltroChip(tema: TemaVisual, activo: boolean): string {
  if (!activo) {
    if (tema === 'rojo') return 'border-red-900/80 bg-black text-red-500/80 hover:bg-red-950/40';
    if (tema === 'claro') return 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100';
    return 'border-slate-700 bg-slate-900/60 text-slate-300 hover:bg-slate-800';
  }
  if (tema === 'rojo') return 'border-red-500 bg-red-950/80 text-red-400';
  if (tema === 'claro') return 'border-sky-700 bg-sky-700 text-slate-50';
  return 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200';
}

function obtenerClaseBotonSeeing(tema: TemaVisual, seleccionado: boolean): string {
  if (!seleccionado) {
    if (tema === 'rojo') return 'border-red-900/80 bg-black text-red-500/80 hover:bg-red-950/40';
    if (tema === 'claro') return 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100';
    return 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800';
  }
  if (tema === 'rojo') return 'border-red-500 bg-red-950/90 text-red-400';
  if (tema === 'claro') return 'border-amber-500 bg-amber-100 text-amber-900';
  return 'border-amber-400/70 bg-amber-500/20 text-amber-200';
}

function obtenerClaseEstrellaSeeing(tema: TemaVisual, activa: boolean): string {
  if (!activa) {
    if (tema === 'rojo') return 'text-red-950';
    return 'opacity-25';
  }
  if (tema === 'rojo') return 'text-red-500 fill-red-500';
  if (tema === 'claro') return 'text-amber-600 fill-amber-500';
  return 'text-amber-400 fill-amber-400';
}

function obtenerClaseTarjetaInterna(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-900/80 bg-red-950/15';
  if (tema === 'claro') return 'border-slate-200 bg-white';
  return 'border-slate-800 bg-slate-900/55';
}

function obtenerClaseInput(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'border-red-800/80 bg-black text-red-400 placeholder:text-red-700 [color-scheme:dark]';
  }
  if (tema === 'claro') {
    return 'border-slate-300 bg-white text-slate-900 placeholder:text-slate-400';
  }
  return 'border-slate-700 bg-slate-900/80 text-slate-100 placeholder:text-slate-400 [color-scheme:dark]';
}

function obtenerClaseInsigniaCategoria(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-700/80 bg-red-950/60 text-red-400';
  if (tema === 'claro') return 'border-sky-300 bg-sky-50 text-sky-900';
  return 'border-cyan-400/35 bg-cyan-500/15 text-cyan-200';
}

function obtenerClaseConfirmacionExito(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/70 text-red-400';
  if (tema === 'claro') return 'border-emerald-300 bg-emerald-50 text-emerald-900';
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200';
}

function obtenerClaseAvisoAlerta(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-600 bg-red-950/60 text-red-400';
  if (tema === 'claro') return 'border-amber-300 bg-amber-50 text-amber-900';
  return 'border-amber-500/40 bg-amber-500/15 text-amber-200';
}

function obtenerClaseErrorInline(tema: TemaVisual): string {
  if (tema === 'rojo') return 'border-red-500 bg-red-950/80 text-red-400';
  if (tema === 'claro') return 'border-rose-300 bg-rose-50 text-rose-900';
  return 'border-rose-500/40 bg-rose-500/15 text-rose-200';
}

function obtenerClasePistaBarraCategoria(tema: TemaVisual): string {
  if (tema === 'rojo') return 'bg-red-950/60 border-red-900/70';
  if (tema === 'claro') return 'bg-slate-200/80 border-slate-300/70';
  return 'bg-slate-800/80 border-slate-700/70';
}

function obtenerClaseRellenoBarraCategoria(tema: TemaVisual, categoria: string): string {
  if (tema === 'rojo') {
    switch (categoria) {
      case 'messier':
        return 'bg-red-500';
      case 'planeta':
        return 'bg-red-600';
      case 'luna':
        return 'bg-red-700';
      case 'estrella':
        return 'bg-red-600/85';
      case 'constelacion':
        return 'bg-red-800';
      default:
        return 'bg-red-600';
    }
  }
  if (tema === 'claro') {
    switch (categoria) {
      case 'messier':
        return 'bg-sky-600';
      case 'planeta':
        return 'bg-indigo-600';
      case 'luna':
        return 'bg-amber-500';
      case 'estrella':
        return 'bg-emerald-600';
      case 'constelacion':
        return 'bg-violet-600';
      default:
        return 'bg-sky-600';
    }
  }
  switch (categoria) {
    case 'messier':
      return 'bg-cyan-400';
    case 'planeta':
      return 'bg-indigo-400';
    case 'luna':
      return 'bg-amber-400';
    case 'estrella':
      return 'bg-emerald-400';
    case 'constelacion':
      return 'bg-violet-400';
    default:
      return 'bg-cyan-400';
  }
}

async function leerArchivoTextoCsv(archivo: File): Promise<string> {
  if (typeof archivo.text === 'function') {
    return archivo.text();
  }
  return new Promise<string>((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(typeof lector.result === 'string' ? lector.result : '');
    lector.onerror = () => rechazar(new Error('No se pudo leer el archivo seleccionado.'));
    lector.readAsText(archivo, 'utf-8');
  });
}

function construirAvisoImportacionCsv(
  resultado: ResultadoImportacionCsv<RegistroObservacion>
): AvisoImportacionCsv {
  const importados = resultado.validos.length;
  const partes: string[] = [];

  if (importados > 0) {
    partes.push(
      `Importados ${importados} ${importados === 1 ? 'registro' : 'registros'}`
    );
  } else {
    partes.push('No se importaron nuevos registros');
  }

  if (resultado.duplicadosOmitidos > 0) {
    partes.push(
      `${resultado.duplicadosOmitidos} ${
        resultado.duplicadosOmitidos === 1 ? 'duplicado omitido' : 'duplicados omitidos'
      }`
    );
  }
  if (resultado.filasInvalidas > 0) {
    partes.push(
      `${resultado.filasInvalidas} ${
        resultado.filasInvalidas === 1 ? 'fila inválida' : 'filas inválidas'
      }`
    );
  }
  if (resultado.recortadosPorLimite > 0) {
    partes.push(
      `${resultado.recortadosPorLimite} ${
        resultado.recortadosPorLimite === 1
          ? 'recortado por límite de 250'
          : 'recortados por límite de 250'
      }`
    );
  }

  const hayIncidencias =
    resultado.duplicadosOmitidos > 0 ||
    resultado.filasInvalidas > 0 ||
    resultado.recortadosPorLimite > 0 ||
    resultado.erroresDetalle.length > 0;

  const tipo: AvisoImportacionCsv['tipo'] =
    importados > 0
      ? hayIncidencias
        ? 'aviso'
        : 'exito'
      : resultado.erroresDetalle.length > 0 && resultado.duplicadosOmitidos === 0
        ? 'error'
        : 'aviso';

  return {
    tipo,
    resumen: `${partes.join(' · ')}.`,
    detalles: resultado.erroresDetalle,
  };
}

function leerEquipoTelescopioGuardado(): string {
  try {
    const raw = localStorage.getItem(CLAVE_CONFIGURACION_TELESCOPIO);
    if (!raw) return '';
    const parsed: unknown = JSON.parse(raw);
    const config = esConfiguracionTelescopioValida(parsed)
      ? parsed
      : normalizarConfiguracionTelescopio(parsed);
    return formatearResumenEquipoOptico(config, MAX_LONGITUD_EQUIPO_CUADERNO);
  } catch {
    return '';
  }
}

function resolverOpcionDesdeContextoInicial(
  contexto: ContextoRegistroCuaderno | undefined,
  cuerpos: readonly CuerpoCeleste[]
): OpcionAstroCuaderno | null {
  if (!contexto) return null;
  const idLimpio = contexto.astroId?.trim() ?? '';
  const nombreLimpio = contexto.nombreAstro?.trim() ?? '';
  if (!idLimpio && !nombreLimpio) return null;

  if (idLimpio) {
    const enCatalogo = resolverOpcionDesdeCatalogos(idLimpio, cuerpos);
    if (enCatalogo) {
      return nombreLimpio ? { ...enCatalogo, nombre: nombreLimpio } : enCatalogo;
    }
    if (idLimpio === 'Sun') {
      return {
        id: 'Sun',
        nombre: nombreLimpio || 'Sol',
        categoria: 'estrella',
        subtitulo: 'Estrella · Sistema Solar (requiere filtro solar)',
      };
    }
    return {
      id: idLimpio,
      nombre: nombreLimpio || idLimpio,
      categoria: idLimpio.toUpperCase().startsWith('M') ? 'messier' : 'estrella',
      subtitulo: 'Objeto pre-cargado',
    };
  }

  const busqueda = buscarOpcionesCatalogoSSOT(nombreLimpio, cuerpos);
  if (busqueda.length > 0) {
    return busqueda[0];
  }
  return {
    id: nombreLimpio.toLowerCase().replace(/\s+/g, '-').slice(0, 60),
    nombre: nombreLimpio,
    categoria: 'estrella',
    subtitulo: 'Objeto pre-cargado',
  };
}

function resolverOpcionDesdeCatalogos(
  id: string | null,
  cuerpos: readonly CuerpoCeleste[]
): OpcionAstroCuaderno | null {
  if (!id) return null;

  const cuerpo = cuerpos.find((c) => c.id === id);
  if (cuerpo) {
    return {
      id: cuerpo.id,
      nombre: cuerpo.nombre,
      categoria: cuerpo.tipo === 'luna' ? 'luna' : 'planeta',
      subtitulo: cuerpo.tipo === 'luna' ? 'Luna · Sistema Solar' : 'Planeta · Sistema Solar',
    };
  }

  const objMessier = CATALOGO_MESSIER.find((m) => m.id === id);
  if (objMessier) {
    const nombre = objMessier.nombreComun
      ? `${objMessier.id} · ${objMessier.nombreComun}`
      : `${objMessier.id} · ${objMessier.nombreNGC}`;
    return {
      id: objMessier.id,
      nombre,
      categoria: 'messier',
      subtitulo: `${objMessier.tipo} · ${obtenerNombreConstelacionIAU(objMessier.constelacionIAU)}`,
    };
  }

  const estrella = CATALOGO_ESTRELLAS.find((e) => e.id === id);
  if (estrella) {
    return {
      id: estrella.id,
      nombre: estrella.nombre ?? estrella.id,
      categoria: 'estrella',
      subtitulo: estrella.nombre
        ? `Estrella (${estrella.id}) · Mag ${estrella.magnitud}`
        : `Estrella · Mag ${estrella.magnitud}`,
    };
  }

  const constelacion = CONSTELACIONES_IAU.find((c) => c.codigo === id);
  if (constelacion) {
    return {
      id: constelacion.codigo,
      nombre: constelacion.nombreEs,
      categoria: 'constelacion',
      subtitulo: `Constelación (${constelacion.codigo}) · ${constelacion.nombreLatin}`,
    };
  }

  const objNgc = obtenerObjetoNgcIcPorId(id);
  if (objNgc) {
    return {
      id: objNgc.designacion,
      nombre: `${objNgc.designacion} · ${objNgc.nombreComun}`,
      categoria: 'estrella',
      subtitulo: `${formatearEtiquetaTipoNgcIc(objNgc.tipo)} · ${obtenerNombreConstelacionIAU(
        objNgc.constelacion
      )}`,
    };
  }

  return null;
}

function buscarOpcionesCatalogoSSOT(
  consultaCruda: string,
  cuerpos: readonly CuerpoCeleste[]
): OpcionAstroCuaderno[] {
  const consulta = normalizarTextoBusqueda(consultaCruda);
  const resultados: OpcionAstroCuaderno[] = [];

  for (const cuerpo of cuerpos) {
    const texto = normalizarTextoBusqueda(`${cuerpo.nombre} ${cuerpo.id}`);
    if (!consulta || texto.includes(consulta)) {
      resultados.push({
        id: cuerpo.id,
        nombre: cuerpo.nombre,
        categoria: cuerpo.tipo === 'luna' ? 'luna' : 'planeta',
        subtitulo: cuerpo.tipo === 'luna' ? 'Luna · Sistema Solar' : 'Planeta · Sistema Solar',
      });
      if (resultados.length >= MAX_SUGERENCIAS_CATALOGO) return resultados;
    }
  }

  for (const obj of CATALOGO_MESSIER) {
    const nombre = obj.nombreComun
      ? `${obj.id} · ${obj.nombreComun}`
      : `${obj.id} · ${obj.nombreNGC}`;
    const constEs = obtenerNombreConstelacionIAU(obj.constelacionIAU);
    const texto = normalizarTextoBusqueda(`${obj.id} ${obj.nombreNGC} ${obj.nombreComun ?? ''} ${constEs}`);
    if (!consulta || texto.includes(consulta)) {
      resultados.push({
        id: obj.id,
        nombre,
        categoria: 'messier',
        subtitulo: `${obj.tipo} (${obj.nombreNGC}) · ${constEs}`,
      });
      if (resultados.length >= MAX_SUGERENCIAS_CATALOGO) return resultados;
    }
  }

  for (const obj of CATALOGO_NGC_IC_CURADO) {
    const constEs = obtenerNombreConstelacionIAU(obj.constelacion);
    const tipoEs = formatearEtiquetaTipoNgcIc(obj.tipo);
    const texto = normalizarTextoBusqueda(
      `${obj.designacion} ${obj.id} ${obj.nombreComun} ${obj.caldwell ?? ''} ${constEs} ${tipoEs}`
    );
    if (!consulta || texto.includes(consulta)) {
      resultados.push({
        id: obj.designacion,
        nombre: `${obj.designacion} · ${obj.nombreComun}`,
        categoria: 'estrella',
        subtitulo: `${tipoEs} (${obj.designacion}) · ${constEs}`,
      });
      if (resultados.length >= MAX_SUGERENCIAS_CATALOGO) return resultados;
    }
  }

  for (const estrella of CATALOGO_ESTRELLAS) {
    const nombre = estrella.nombre ?? estrella.id;
    const texto = normalizarTextoBusqueda(`${nombre} ${estrella.id}`);
    if (!consulta || texto.includes(consulta)) {
      resultados.push({
        id: estrella.id,
        nombre,
        categoria: 'estrella',
        subtitulo: estrella.nombre
          ? `Estrella (${estrella.id}) · Mag ${estrella.magnitud}`
          : `Estrella · Mag ${estrella.magnitud}`,
      });
      if (resultados.length >= MAX_SUGERENCIAS_CATALOGO) return resultados;
    }
  }

  for (const constelacion of CONSTELACIONES_IAU) {
    const texto = normalizarTextoBusqueda(
      `${constelacion.nombreEs} ${constelacion.nombreLatin} ${constelacion.codigo}`
    );
    if (!consulta || texto.includes(consulta)) {
      resultados.push({
        id: constelacion.codigo,
        nombre: constelacion.nombreEs,
        categoria: 'constelacion',
        subtitulo: `Constelación (${constelacion.codigo}) · ${constelacion.nombreLatin}`,
      });
      if (resultados.length >= MAX_SUGERENCIAS_CATALOGO) return resultados;
    }
  }

  return resultados;
}

export interface CuadernoObservacionModalProps {
  onCerrar?: () => void;
  /** Cuando es `true`, se renderiza integrado dentro de una sección sin backdrop modal. */
  embebido?: boolean;
  /** Contexto opcional para pre-rellenar astro, equipo óptico y notas al abrir el formulario. */
  contextoInicial?: ContextoRegistroCuaderno;
}

export function CuadernoObservacionModal({
  onCerrar: onCerrarProp,
  embebido = false,
  contextoInicial,
}: Readonly<CuadernoObservacionModalProps> = {}) {
  const {
    tema,
    ubicacion,
    bortleActual,
    claveDiaCivil,
    cuerpos,
    astroSeleccionadoId,
    resumenTrenOpticoActivo,
    cerrarCuaderno,
    irACieloConAstro,
  } = useObservatorio();

  const onCerrar = onCerrarProp ?? cerrarCuaderno;

  const {
    registros,
    registrarObservacion,
    importarDesdeCsv,
    eliminarRegistro,
    limpiarCuaderno,
    totalObservadosUnicos,
  } = useCuadernoObservacion();

  const idTitulo = useId();
  const idDescripcion = useId();
  const idInputCatalogo = useId();
  const idInputEquipo = useId();
  const idInputNotas = useId();
  const idInputBusquedaHistorial = useId();
  const idSelectSeeingMinimo = useId();
  const idInputFechaDesde = useId();
  const idInputFechaHasta = useId();
  const idPanelVistaCuaderno = useId();

  const botonCerrarRef = useRef<HTMLButtonElement | null>(null);
  const inputImportarCsvRef = useRef<HTMLInputElement | null>(null);
  const timeoutLimpiarRef = useRef<number | null>(null);
  const timeoutEliminarRegistroRef = useRef<number | null>(null);
  const timeoutAvisoGuardadoRef = useRef<number | null>(null);
  const timeoutAvisoExportacionRef = useRef<number | null>(null);

  const astroInicial = useMemo(
    () => resolverOpcionDesdeCatalogos(astroSeleccionadoId, cuerpos),
    [astroSeleccionadoId, cuerpos]
  );

  const astroDesdeContexto = useMemo(
    () => resolverOpcionDesdeContextoInicial(contextoInicial, cuerpos),
    [contextoInicial, cuerpos]
  );

  const astroPreseleccionado = astroDesdeContexto ?? astroInicial;

  const [astroElegido, setAstroElegido] = useState<OpcionAstroCuaderno | null>(
    astroPreseleccionado
  );
  const [consultaCatalogo, setConsultaCatalogo] = useState('');
  const [selectorCatalogoAbierto, setSelectorCatalogoAbierto] = useState(
    astroPreseleccionado === null
  );
  const [seeing, setSeeing] = useState<ValoracionSeeing>(3);
  const [equipoUsado, setEquipoUsado] = useState<string>(() => {
    const equipoContexto = contextoInicial?.equipoOptico?.trim();
    if (equipoContexto) {
      return equipoContexto.slice(0, MAX_LONGITUD_EQUIPO_CUADERNO);
    }
    return leerEquipoTelescopioGuardado();
  });
  const [notas, setNotas] = useState<string>(() => {
    const notasContexto = contextoInicial?.notasIniciales;
    return typeof notasContexto === 'string'
      ? notasContexto.slice(0, MAX_LONGITUD_NOTAS_CUADERNO)
      : '';
  });
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const [avisoGuardado, setAvisoGuardado] = useState<string | null>(null);

  const [vistaActiva, setVistaActiva] = useState<VistaCuaderno>('bitacora');
  const [ultimoContextoAplicado, setUltimoContextoAplicado] = useState<
    ContextoRegistroCuaderno | undefined
  >(contextoInicial);

  const [criteriosFiltro, setCriteriosFiltro] = useState<CriteriosFiltroCuaderno>(() => ({
    ...FILTROS_CUADERNO_INICIALES,
    texto: contextoInicial?.filtroTextoInicial?.trim() ?? '',
  }));

  if (contextoInicial !== ultimoContextoAplicado) {
    setUltimoContextoAplicado(contextoInicial);
    if (contextoInicial) {
      if (astroDesdeContexto) {
        setAstroElegido(astroDesdeContexto);
        setSelectorCatalogoAbierto(false);
      }
      if (typeof contextoInicial.equipoOptico === 'string' && contextoInicial.equipoOptico.trim()) {
        setEquipoUsado(contextoInicial.equipoOptico.trim().slice(0, MAX_LONGITUD_EQUIPO_CUADERNO));
      }
      if (typeof contextoInicial.notasIniciales === 'string') {
        setNotas(contextoInicial.notasIniciales.slice(0, MAX_LONGITUD_NOTAS_CUADERNO));
      }
      if (typeof contextoInicial.filtroTextoInicial === 'string') {
        setCriteriosFiltro({
          ...FILTROS_CUADERNO_INICIALES,
          texto: contextoInicial.filtroTextoInicial.trim(),
        });
      }
      setVistaActiva('bitacora');
    } else if (ultimoContextoAplicado?.filtroTextoInicial) {
      setCriteriosFiltro(FILTROS_CUADERNO_INICIALES);
    }
  }
  const [ambitoEstadisticas, setAmbitoEstadisticas] = useState<AmbitoEstadisticas>('total');
  const [avisoExportacion, setAvisoExportacion] = useState<string | null>(null);
  const [avisoImportacion, setAvisoImportacion] = useState<AvisoImportacionCsv | null>(null);

  const [confirmandoLimpiar, setConfirmandoLimpiar] = useState(false);
  const [idConfirmandoEliminar, setIdConfirmandoEliminar] = useState<string | null>(null);
  const { tecladoVirtualAbierto } = useViewportMovil();

  useEffect(() => {
    const limpiarTemporizadores = () => {
      if (timeoutLimpiarRef.current !== null) {
        window.clearTimeout(timeoutLimpiarRef.current);
      }
      if (timeoutEliminarRegistroRef.current !== null) {
        window.clearTimeout(timeoutEliminarRegistroRef.current);
      }
      if (timeoutAvisoGuardadoRef.current !== null) {
        window.clearTimeout(timeoutAvisoGuardadoRef.current);
      }
      if (timeoutAvisoExportacionRef.current !== null) {
        window.clearTimeout(timeoutAvisoExportacionRef.current);
      }
    };

    if (embebido) {
      return limpiarTemporizadores;
    }

    botonCerrarRef.current?.focus();
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const manejarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') {
        onCerrar();
      }
    };

    document.addEventListener('keydown', manejarTecla);
    return () => {
      document.body.style.overflow = overflowPrevio;
      document.removeEventListener('keydown', manejarTecla);
      limpiarTemporizadores();
    };
  }, [embebido, onCerrar]);

  const sugerenciasCatalogo = useMemo(
    () => buscarOpcionesCatalogoSSOT(consultaCatalogo, cuerpos),
    [consultaCatalogo, cuerpos]
  );

  const totalMessierUnicos = useMemo(
    () => extraerIdsMessierObservados(registros).size,
    [registros]
  );

  const resumenNgcIc = useMemo(
    () => calcularResumenProgresoNgcIc(registros, claveDiaCivil),
    [registros, claveDiaCivil]
  );

  const opcionesVistaCuaderno = useMemo<ReadonlyArray<OpcionPestanaDeslizante<VistaCuaderno>>>(
    () => [
      {
        id: 'bitacora',
        etiqueta: 'Bitácora',
        icono: <BookText className="w-3.5 h-3.5" aria-hidden="true" />,
        insignia: registros.length > 0 ? registros.length : null,
      },
      {
        id: 'maraton',
        etiqueta: 'Maratón Messier',
        icono: <Trophy className="w-3.5 h-3.5" aria-hidden="true" />,
        insignia: `${totalMessierUnicos}/110`,
      },
      {
        id: 'analitica',
        etiqueta: 'Analítica',
        icono: <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />,
        insignia: null,
      },
    ],
    [registros.length, totalMessierUnicos]
  );

  const manejarCerrarDesdeAnalitica = useCallback(() => {
    if (!embebido) {
      onCerrar();
    }
  }, [embebido, onCerrar]);

  const manejarFiltrarBitacoraDesdeAnalitica = useCallback((texto: string) => {
    setCriteriosFiltro({
      ...FILTROS_CUADERNO_INICIALES,
      texto: texto.trim(),
    });
    setVistaActiva('bitacora');
  }, []);

  const manejarPrepararRegistroDesdeAnalitica = useCallback(
    (objetoId: string, nombre: string) => {
      const opcion = resolverOpcionDesdeCatalogos(objetoId, cuerpos) ?? {
        id: objetoId,
        nombre,
        categoria: objetoId.toUpperCase().startsWith('M')
          ? ('messier' as const)
          : ('estrella' as const),
        subtitulo: nombre,
      };
      setAstroElegido(opcion);
      setConsultaCatalogo('');
      setSelectorCatalogoAbierto(false);
      setErrorFormulario(null);
      setVistaActiva('bitacora');
    },
    [cuerpos]
  );

  const manejarVerMessierEnBoveda = useCallback(
    (objetivo: ObjetivoMaratonMessier) => {
      if (!embebido) {
        onCerrar();
      }
      irACieloConAstro(objetivo.id, undefined, { abrirFicha: false });
    },
    [embebido, onCerrar, irACieloConAstro]
  );

  const manejarAnotarMessierDesdeMaraton = useCallback(
    (objetivo: ObjetivoMaratonMessier) => {
      const opcion = resolverOpcionDesdeCatalogos(objetivo.id, cuerpos) ?? {
        id: objetivo.id,
        nombre: objetivo.nombre,
        categoria: 'messier' as const,
        subtitulo: `${objetivo.tipo} · ${objetivo.nombreConstelacion}`,
      };
      setAstroElegido(opcion);
      setConsultaCatalogo('');
      setSelectorCatalogoAbierto(false);
      setErrorFormulario(null);
      setVistaActiva('bitacora');
    },
    [cuerpos]
  );

  const resultadoFiltro = useMemo(
    () => filtrarRegistrosCuaderno(registros, criteriosFiltro, ubicacion.timezone),
    [registros, criteriosFiltro, ubicacion.timezone]
  );

  const registrosFiltrados = resultadoFiltro.registros;
  const rangoFechasInvertido = useMemo(
    () => esRangoFechasInvertido(criteriosFiltro),
    [criteriosFiltro]
  );

  const ambitoEstadisticasEfectivo: AmbitoEstadisticas =
    resultadoFiltro.filtrosActivos > 0 ? ambitoEstadisticas : 'total';

  const estadisticasCuaderno = useMemo(
    () =>
      calcularEstadisticasCuaderno(
        ambitoEstadisticasEfectivo === 'filtrados' ? registrosFiltrados : registros,
        ubicacion.timezone
      ),
    [ambitoEstadisticasEfectivo, registrosFiltrados, registros, ubicacion.timezone]
  );

  const manejarSeleccionArchivoCsv = useCallback(
    async (evento: React.ChangeEvent<HTMLInputElement>) => {
      const archivo = evento.target.files?.[0];
      evento.target.value = '';
      if (!archivo) return;

      if (archivo.size > MAX_BYTES_CSV_IMPORTACION) {
        setAvisoImportacion({
          tipo: 'error',
          resumen: 'No se pudo importar el archivo CSV.',
          detalles: ['El archivo supera el tamaño máximo permitido (2 MB).'],
        });
        return;
      }

      try {
        const contenido = await leerArchivoTextoCsv(archivo);
        const resultado = importarDesdeCsv(contenido);
        setAvisoImportacion(construirAvisoImportacionCsv(resultado));
      } catch {
        setAvisoImportacion({
          tipo: 'error',
          resumen: 'No se pudo leer el archivo CSV seleccionado.',
          detalles: ['Comprueba que el archivo tiene codificación UTF-8 y vuelve a intentarlo.'],
        });
      }
    },
    [importarDesdeCsv]
  );

  const limpiarFiltrosHistorial = useCallback(() => {
    setCriteriosFiltro(FILTROS_CUADERNO_INICIALES);
  }, []);

  const mostrarAvisoExportacion = useCallback((mensaje: string) => {
    setAvisoExportacion(mensaje);
    if (timeoutAvisoExportacionRef.current !== null) {
      window.clearTimeout(timeoutAvisoExportacionRef.current);
    }
    timeoutAvisoExportacionRef.current = window.setTimeout(() => {
      setAvisoExportacion(null);
      timeoutAvisoExportacionRef.current = null;
    }, 3500);
  }, []);

  const manejarExportarSeleccion = useCallback(
    (formato: 'md' | 'csv') => {
      if (registrosFiltrados.length === 0) {
        mostrarAvisoExportacion('No hay registros visibles para exportar con el filtro actual.');
        return;
      }

      const esSeleccionFiltrada = resultadoFiltro.filtrosActivos > 0;
      const opciones = {
        esSeleccionFiltrada,
        totalSinFiltro: resultadoFiltro.totalOriginal,
        zonaHorariaIana: ubicacion.timezone,
      };

      const exito =
        formato === 'csv'
          ? exportarCuadernoCsv(registrosFiltrados, opciones)
          : exportarCuadernoMarkdown(registrosFiltrados, opciones);

      if (exito) {
        const etiquetaFormato = formato === 'csv' ? 'CSV (.csv)' : 'Markdown (.md)';
        const esUno = registrosFiltrados.length === 1;
        const verbo = esUno ? 'Exportado' : 'Exportados';
        const sustantivo = esUno ? 'registro' : 'registros';
        const sufijoSeleccion = esSeleccionFiltrada
          ? esUno
            ? ' filtrado'
            : ' filtrados'
          : '';
        mostrarAvisoExportacion(
          `${verbo} ${registrosFiltrados.length} ${sustantivo}${sufijoSeleccion} en formato ${etiquetaFormato}.`
        );
      }
    },
    [
      registrosFiltrados,
      resultadoFiltro.filtrosActivos,
      resultadoFiltro.totalOriginal,
      ubicacion.timezone,
      mostrarAvisoExportacion,
    ]
  );

  const manejarSeleccionarAstroCatalogo = useCallback((opcion: OpcionAstroCuaderno) => {
    setAstroElegido(opcion);
    setConsultaCatalogo('');
    setSelectorCatalogoAbierto(false);
    setErrorFormulario(null);
  }, []);

  const manejarGuardarObservacion = useCallback(
    (evento: React.FormEvent<HTMLFormElement>) => {
      evento.preventDefault();
      if (!astroElegido) {
        setErrorFormulario('Selecciona un astro del catálogo antes de guardar la observación.');
        return;
      }

      const creado = registrarObservacion({
        astroId: astroElegido.id,
        nombreAstro: astroElegido.nombre,
        categoriaAstro: astroElegido.categoria,
        seeing,
        equipoUsado,
        notas,
      });

      if (!creado) {
        setErrorFormulario('No se pudo registrar la observación. Revisa los datos introducidos.');
        return;
      }

      setErrorFormulario(null);
      setNotas('');
      setAvisoGuardado(`Observación de ${creado.nombreAstro} guardada en el cuaderno.`);
      if (timeoutAvisoGuardadoRef.current !== null) {
        window.clearTimeout(timeoutAvisoGuardadoRef.current);
      }
      timeoutAvisoGuardadoRef.current = window.setTimeout(() => {
        setAvisoGuardado(null);
        timeoutAvisoGuardadoRef.current = null;
      }, 3000);
    },
    [astroElegido, registrarObservacion, seeing, equipoUsado, notas]
  );

  const manejarClickEliminarRegistro = useCallback(
    (id: string) => {
      if (idConfirmandoEliminar !== id) {
        setIdConfirmandoEliminar(id);
        if (timeoutEliminarRegistroRef.current !== null) {
          window.clearTimeout(timeoutEliminarRegistroRef.current);
        }
        timeoutEliminarRegistroRef.current = window.setTimeout(() => {
          setIdConfirmandoEliminar(null);
          timeoutEliminarRegistroRef.current = null;
        }, 3000);
        return;
      }

      if (timeoutEliminarRegistroRef.current !== null) {
        window.clearTimeout(timeoutEliminarRegistroRef.current);
        timeoutEliminarRegistroRef.current = null;
      }
      setIdConfirmandoEliminar(null);
      eliminarRegistro(id);
    },
    [idConfirmandoEliminar, eliminarRegistro]
  );

  const manejarClickLimpiar = useCallback(() => {
    if (!confirmandoLimpiar) {
      setConfirmandoLimpiar(true);
      if (timeoutLimpiarRef.current !== null) {
        window.clearTimeout(timeoutLimpiarRef.current);
      }
      timeoutLimpiarRef.current = window.setTimeout(() => {
        setConfirmandoLimpiar(false);
        timeoutLimpiarRef.current = null;
      }, 3000);
      return;
    }

    if (timeoutLimpiarRef.current !== null) {
      window.clearTimeout(timeoutLimpiarRef.current);
      timeoutLimpiarRef.current = null;
    }
    setConfirmandoLimpiar(false);
    limpiarCuaderno();
  }, [confirmandoLimpiar, limpiarCuaderno]);

  const manejarTeclaSeeing = useCallback(
    (evento: React.KeyboardEvent<HTMLButtonElement>, indiceActual: number) => {
      if (evento.key === 'ArrowRight' || evento.key === 'ArrowDown') {
        evento.preventDefault();
        const siguiente = VALORES_SEEING[(indiceActual + 1) % VALORES_SEEING.length];
        if (siguiente) setSeeing(siguiente.valor);
      } else if (evento.key === 'ArrowLeft' || evento.key === 'ArrowUp') {
        evento.preventDefault();
        const anterior =
          VALORES_SEEING[(indiceActual - 1 + VALORES_SEEING.length) % VALORES_SEEING.length];
        if (anterior) setSeeing(anterior.valor);
      }
    },
    []
  );

  const claseAcento = CLASE_ACENTO[tema];
  const claseFoco = CLASE_FOCO[tema];

  const contenidoCuaderno = (
    <div
      role={embebido ? undefined : 'dialog'}
      aria-modal={embebido ? undefined : 'true'}
      aria-labelledby={idTitulo}
      aria-describedby={idDescripcion}
      className={
        embebido
          ? 'panel-observatorio borde-fino relative w-full flex flex-col min-h-0 lg:h-full rounded-2xl overflow-hidden transition-colors motion-reduce:transition-none'
          : `hud-esquinas hud-${tema} relative w-full max-w-4xl ${
              tecladoVirtualAbierto
                ? 'max-h-[calc(var(--alto-viewport-visible,100dvh)-1rem)]'
                : 'max-h-[min(92dvh,calc(var(--alto-viewport-visible,100dvh)-1.5rem))]'
            } flex flex-col rounded-3xl border overflow-hidden transition-colors motion-reduce:transition-none ${CLASE_PANEL_MODAL[tema]}`
      }
    >
      {/* Cabecera */}
      <header className="p-4 sm:p-5 pb-4 border-b border-current/15 shrink-0 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-[10px] uppercase tracking-[0.25em] font-mono ${claseAcento}`}>
              Bitácora astronómica offline
            </p>
            <h2
              id={idTitulo}
              className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2 mt-0.5"
            >
              <BookText className={`w-5 h-5 shrink-0 ${claseAcento}`} aria-hidden="true" />
              Cuaderno de Campo Astronómico
            </h2>
            <p id={idDescripcion} className="text-xs opacity-75 mt-1">
              Registra observaciones con coordenadas, escala Bortle ({bortleActual}) y hora IANA
              explícita de {ubicacion.nombre}.
            </p>
          </div>

          {!embebido && (
            <button
              ref={botonCerrarRef}
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar cuaderno de campo astronómico"
              className={`grid place-items-center min-w-11 min-h-11 rounded-xl border cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                tema
              )} ${claseFoco}`}
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          )}
        </div>

          {/* Resumen de contadores y acciones globales */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 flex-1 min-w-0 w-full sm:w-auto sm:min-w-[260px]">
              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Observaciones
                </span>
                <span className="dato-tabular font-mono text-base sm:text-lg font-bold">
                  {registros.length}
                </span>
              </div>
              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Astros únicos
                </span>
                <span className="dato-tabular font-mono text-base sm:text-lg font-bold">
                  {totalObservadosUnicos}
                </span>
              </div>
              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Messier
                </span>
                <span className="dato-tabular font-mono text-base sm:text-lg font-bold whitespace-nowrap">
                  {totalMessierUnicos}{' '}
                  <span className="text-xs font-normal opacity-70">/ 110</span>
                </span>
              </div>
              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  NGC/IC
                </span>
                <span className="dato-tabular font-mono text-base sm:text-lg font-bold whitespace-nowrap">
                  {resumenNgcIc.observadosTotal}{' '}
                  <span className="text-xs font-normal opacity-70">
                    / {resumenNgcIc.totalCatalogo}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {registros.length > 0 && (
                <button
                  type="button"
                  onClick={manejarClickLimpiar}
                  className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPeligro(
                    tema,
                    confirmandoLimpiar
                  )} ${claseFoco}`}
                >
                  <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{confirmandoLimpiar ? '¿Confirmar borrado?' : 'Vaciar cuaderno'}</span>
                </button>
              )}
            </div>
          </div>

          <PestanaDeslizante<VistaCuaderno>
            opciones={opcionesVistaCuaderno}
            valorActivo={vistaActiva}
            onChange={setVistaActiva}
            ariaLabel="Vistas del cuaderno de campo"
            idPanelDestino={idPanelVistaCuaderno}
            className="w-full sm:w-auto sm:max-w-xl"
          />
        </header>

        {/* Cuerpo con scroll interno */}
        <div
          id={idPanelVistaCuaderno}
          role="tabpanel"
          aria-label={
            vistaActiva === 'maraton'
              ? 'Desafío Maratón Messier'
              : vistaActiva === 'analitica'
                ? 'Analítica histórica, atlas de constelaciones y sugerencias'
                : 'Bitácora de observaciones'
          }
          className="modal-desplazable-movil flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6"
        >
          {vistaActiva === 'maraton' ? (
            <MaratonMessierPanel
              onVerEnBoveda={manejarVerMessierEnBoveda}
              onAnotarEnCuaderno={manejarAnotarMessierDesdeMaraton}
            />
          ) : vistaActiva === 'analitica' ? (
            <PanelAnaliticaCuaderno
              registros={registros}
              alCerrarModal={manejarCerrarDesdeAnalitica}
              alFiltrarBitacora={manejarFiltrarBitacoraDesdeAnalitica}
              alPrepararRegistro={manejarPrepararRegistroDesdeAnalitica}
            />
          ) : (
            <>
          {/* Panel compacto de estadísticas visuales */}
          <section
            aria-label="Estadísticas del cuaderno"
            className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${obtenerClaseTarjetaInterna(
              tema
            )}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-sm font-semibold uppercase tracking-wider opacity-85 flex items-center gap-1.5">
                  <BarChart3 className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
                  <span>Estadísticas</span>
                </h3>
                <span className="text-[11px] opacity-75">
                  {ambitoEstadisticasEfectivo === 'filtrados'
                    ? 'Vista filtrada'
                    : 'Total en bitácora'}
                </span>
              </div>

              {resultadoFiltro.filtrosActivos > 0 && (
                <div
                  role="group"
                  aria-label="Ámbito de las estadísticas"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  <button
                    type="button"
                    aria-pressed={ambitoEstadisticasEfectivo === 'total'}
                    onClick={() => setAmbitoEstadisticas('total')}
                    className={`dato-tabular min-h-11 px-3 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseFiltroChip(
                      tema,
                      ambitoEstadisticasEfectivo === 'total'
                    )} ${claseFoco}`}
                  >
                    Total ({registros.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={ambitoEstadisticasEfectivo === 'filtrados'}
                    onClick={() => setAmbitoEstadisticas('filtrados')}
                    className={`dato-tabular min-h-11 px-3 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseFiltroChip(
                      tema,
                      ambitoEstadisticasEfectivo === 'filtrados'
                    )} ${claseFoco}`}
                  >
                    Filtrados ({registrosFiltrados.length})
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Registros
                </span>
                <NumeroAnimado
                  valor={estadisticasCuaderno.totalRegistros}
                  className="dato-tabular font-mono text-base sm:text-lg font-bold"
                />
              </div>

              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Noches
                </span>
                <NumeroAnimado
                  valor={estadisticasCuaderno.nochesRegistradas}
                  className="dato-tabular font-mono text-base sm:text-lg font-bold"
                />
              </div>

              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Astros únicos
                </span>
                <NumeroAnimado
                  valor={estadisticasCuaderno.astrosUnicos}
                  className="dato-tabular font-mono text-base sm:text-lg font-bold"
                />
              </div>

              <div className={`min-w-0 px-3 py-2 rounded-xl border ${obtenerClaseTarjetaInterna(tema)}`}>
                <span className="block text-[10px] uppercase tracking-wider opacity-70 truncate">
                  Seeing medio
                </span>
                {estadisticasCuaderno.seeingMedio !== null ? (
                  <NumeroAnimado
                    valor={estadisticasCuaderno.seeingMedio}
                    decimales={1}
                    sufijo="/5"
                    className="dato-tabular font-mono text-base sm:text-lg font-bold"
                  />
                ) : (
                  <span className="dato-tabular font-mono text-base sm:text-lg font-bold opacity-60">
                    —
                  </span>
                )}
              </div>
            </div>

            {estadisticasCuaderno.distribucionCategorias.length > 0 ? (
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-medium opacity-75">
                  Distribución por categoría
                </p>
                <ul className="space-y-1.5" aria-label="Distribución de observaciones por categoría">
                  {estadisticasCuaderno.distribucionCategorias.map((item) => {
                    const anchoPct = Math.max(4, Math.min(100, item.porcentaje));
                    return (
                      <li key={item.categoria} className="space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                          <span className="font-medium truncate min-w-0">{item.etiqueta}</span>
                          <span className="dato-tabular font-mono text-[11px] opacity-80 shrink-0">
                            {item.cantidad} · {item.porcentaje.toFixed(1)}%
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          className={`h-2 w-full rounded-full border overflow-hidden ${obtenerClasePistaBarraCategoria(
                            tema
                          )}`}
                        >
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${obtenerClaseRellenoBarraCategoria(
                              tema,
                              item.categoria
                            )}`}
                            style={{ width: `${anchoPct}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="text-xs opacity-70">
                Registra o importa observaciones para ver la distribución por categoría.
              </p>
            )}
          </section>

          {/* Progreso completo del catálogo curado NGC/IC (/78) */}
          <ResumenProgresoNgcIcPanel
            resumen={resumenNgcIc}
            tema={tema}
            variante="detalle"
          />

          {/* Formulario de nueva observación */}
          <form
            onSubmit={manejarGuardarObservacion}
            className={`p-4 rounded-2xl border space-y-4 ${obtenerClaseTarjetaInterna(tema)}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold uppercase tracking-wider opacity-85 flex items-center gap-1.5">
                <Plus className={`w-4 h-4 ${claseAcento}`} aria-hidden="true" />
                Nueva observación
              </h3>
              {astroInicial && astroElegido?.id !== astroInicial.id && (
                <button
                  type="button"
                  onClick={() => manejarSeleccionarAstroCatalogo(astroInicial)}
                  className={`min-h-11 max-w-full px-3 rounded-xl border text-xs font-medium truncate cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                    tema
                  )} ${claseFoco}`}
                >
                  Usar astro activo: {astroInicial.nombre}
                </button>
              )}
            </div>

            {/* Selector de astro */}
            <div className="space-y-2">
              <label htmlFor={idInputCatalogo} className="block text-xs font-medium opacity-80">
                Astro observado
              </label>

              {astroElegido && !selectorCatalogoAbierto ? (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-current/20">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold truncate">{astroElegido.nombre}</span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full border ${obtenerClaseInsigniaCategoria(
                          tema
                        )}`}
                      >
                        {ETIQUETA_CATEGORIA_CUADERNO[astroElegido.categoria]}
                      </span>
                    </div>
                    <p className="text-xs opacity-70 truncate mt-0.5">{astroElegido.subtitulo}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectorCatalogoAbierto(true)}
                    className={`min-h-11 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    Cambiar astro
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="relative">
                    <Search
                      className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id={idInputCatalogo}
                      type="text"
                      value={consultaCatalogo}
                      onChange={(e) => setConsultaCatalogo(e.target.value)}
                      placeholder="Buscar planeta, Luna, estrella, Messier (ej. M31) o constelación..."
                      className={`w-full min-h-11 pl-9 pr-3 rounded-xl border text-sm transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                        tema
                      )} ${claseFoco}`}
                    />
                  </div>
                  <div
                    role="listbox"
                    aria-label="Resultados del catálogo astronómico"
                    className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1"
                  >
                    {sugerenciasCatalogo.length === 0 ? (
                      <p className="text-xs opacity-70 col-span-full py-2">
                        No hay coincidencias en los catálogos para esa búsqueda.
                      </p>
                    ) : (
                      sugerenciasCatalogo.map((opcion) => (
                        <button
                          key={`${opcion.categoria}-${opcion.id}`}
                          type="button"
                          role="option"
                          aria-selected={astroElegido?.id === opcion.id}
                          onClick={() => manejarSeleccionarAstroCatalogo(opcion)}
                          className={`min-h-11 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                            tema
                          )} ${claseFoco}`}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">{opcion.nombre}</span>
                            <span className="text-[10px] opacity-70 shrink-0">
                              {ETIQUETA_CATEGORIA_CUADERNO[opcion.categoria]}
                            </span>
                          </span>
                          <span className="block text-[11px] opacity-70 truncate">
                            {opcion.subtitulo}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Valoración de Seeing (1-5) */}
            <div className="space-y-2">
              <span className="block text-xs font-medium opacity-80">
                Calidad del seeing (1 = muy malo · 5 = excelente)
              </span>
              <div
                role="radiogroup"
                aria-label="Valoración de seeing atmosférico"
                className="grid grid-cols-5 gap-2"
              >
                {VALORES_SEEING.map(({ valor, etiqueta }, indice) => {
                  const seleccionado = seeing === valor;
                  return (
                    <button
                      key={valor}
                      type="button"
                      role="radio"
                      aria-checked={seleccionado}
                      tabIndex={seleccionado ? 0 : -1}
                      onClick={() => setSeeing(valor)}
                      onKeyDown={(e) => manejarTeclaSeeing(e, indice)}
                      aria-label={`Seeing ${valor} de 5: ${etiqueta}`}
                      className={`min-h-11 px-2 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-0.5 text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSeeing(
                        tema,
                        seleccionado
                      )} ${claseFoco}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Star
                          className={`w-3.5 h-3.5 ${obtenerClaseEstrellaSeeing(tema, seleccionado)}`}
                          aria-hidden="true"
                        />
                        <span className="font-mono">{valor}</span>
                      </span>
                      <span className="text-[10px] font-normal opacity-80 hidden sm:inline truncate max-w-full">
                        {etiqueta}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Equipo usado + Notas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor={idInputEquipo}
                  className="flex items-center justify-between text-xs font-medium opacity-80"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Telescope className="w-3.5 h-3.5" aria-hidden="true" />
                    Equipo usado (opcional)
                  </span>
                  <span className="dato-tabular font-mono text-[10px] opacity-70">
                    {equipoUsado.length}/{MAX_LONGITUD_EQUIPO_CUADERNO}
                  </span>
                </label>
                <input
                  id={idInputEquipo}
                  type="text"
                  maxLength={MAX_LONGITUD_EQUIPO_CUADERNO}
                  value={equipoUsado}
                  onChange={(e) => setEquipoUsado(e.target.value)}
                  placeholder="Ej. Newton 150/750 · Ocular 10 mm (75×)"
                  className={`w-full min-h-11 px-3 rounded-xl border text-sm transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                    tema
                  )} ${claseFoco}`}
                />
                {(resumenTrenOpticoActivo.etiquetaVisualCuaderno ||
                  resumenTrenOpticoActivo.etiquetaAstrofotoCuaderno) && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {resumenTrenOpticoActivo.etiquetaVisualCuaderno && (
                      <button
                        type="button"
                        onClick={() => {
                          const etiqueta = resumenTrenOpticoActivo.etiquetaVisualCuaderno ?? '';
                          setEquipoUsado(etiqueta.slice(0, MAX_LONGITUD_EQUIPO_CUADERNO));
                        }}
                        className={`min-h-11 px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                          tema
                        )} ${claseFoco}`}
                      >
                        Usar maletín visual
                      </button>
                    )}
                    {resumenTrenOpticoActivo.etiquetaAstrofotoCuaderno && (
                      <button
                        type="button"
                        onClick={() => {
                          const etiqueta =
                            resumenTrenOpticoActivo.etiquetaAstrofotoCuaderno ?? '';
                          setEquipoUsado(etiqueta.slice(0, MAX_LONGITUD_EQUIPO_CUADERNO));
                        }}
                        className={`min-h-11 px-2.5 rounded-xl border text-[11px] font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                          tema
                        )} ${claseFoco}`}
                      >
                        Usar maletín astrofoto
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor={idInputNotas}
                  className="flex items-center justify-between text-xs font-medium opacity-80"
                >
                  <span>Notas de campo</span>
                  <span className="dato-tabular font-mono text-[10px] opacity-70">
                    {notas.length}/{MAX_LONGITUD_NOTAS_CUADERNO}
                  </span>
                </label>
                <textarea
                  id={idInputNotas}
                  rows={2}
                  maxLength={MAX_LONGITUD_NOTAS_CUADERNO}
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  placeholder="Detalles percibidos, transparencia, visión lateral, filtros..."
                  className={`w-full min-h-11 px-3 py-2 rounded-xl border text-sm resize-y transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                    tema
                  )} ${claseFoco}`}
                />
              </div>
            </div>

            {errorFormulario && (
              <p
                role="alert"
                className={`text-xs px-3 py-2 rounded-xl border ${obtenerClaseBotonPeligro(
                  tema,
                  false
                )}`}
              >
                {errorFormulario}
              </p>
            )}

            {avisoGuardado && (
              <p
                role="status"
                aria-live="polite"
                className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-2 ${obtenerClaseConfirmacionExito(
                  tema
                )}`}
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{avisoGuardado}</span>
              </p>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                className={`min-h-11 inline-flex items-center gap-2 px-4 rounded-xl border text-xs sm:text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPrimario(
                  tema
                )} ${claseFoco}`}
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Guardar observación</span>
              </button>
            </div>
          </form>

          {/* Filtros, búsqueda, exportación selectiva e historial */}
          <section aria-label="Historial de observaciones" className="space-y-3">
            <div
              className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${obtenerClaseTarjetaInterna(
                tema
              )}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold uppercase tracking-wider opacity-85 flex items-center gap-1.5">
                    <Filter className={`w-4 h-4 shrink-0 ${claseAcento}`} aria-hidden="true" />
                    <span>Historial y filtros</span>
                  </h3>
                  <span
                    role="status"
                    aria-live="polite"
                    className="dato-tabular text-xs font-mono opacity-80"
                  >
                    {registrosFiltrados.length} de {resultadoFiltro.totalOriginal}{' '}
                    {resultadoFiltro.totalOriginal === 1 ? 'registro' : 'registros'}
                  </span>
                </div>

                {resultadoFiltro.filtrosActivos > 0 && (
                  <button
                    type="button"
                    onClick={limpiarFiltrosHistorial}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Limpiar filtros</span>
                  </button>
                )}
              </div>

              {/* Buscador textual con botón limpiar */}
              <div className="relative">
                <Search
                  className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={idInputBusquedaHistorial}
                  type="search"
                  value={criteriosFiltro.texto}
                  onChange={(e) =>
                    setCriteriosFiltro((prev) => ({ ...prev, texto: e.target.value }))
                  }
                  aria-label="Buscar en el historial del cuaderno"
                  placeholder="Buscar por astro, notas, ubicación o equipo..."
                  className={`w-full min-h-11 pl-9 ${
                    criteriosFiltro.texto.length > 0 ? 'pr-12' : 'pr-3'
                  } rounded-xl border text-xs sm:text-sm transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                    tema
                  )} ${claseFoco}`}
                />
                {criteriosFiltro.texto.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCriteriosFiltro((prev) => ({ ...prev, texto: '' }))}
                    aria-label="Limpiar búsqueda de texto"
                    className={`absolute right-0 top-1/2 -translate-y-1/2 grid place-items-center min-w-11 min-h-11 rounded-r-xl opacity-80 hover:opacity-100 cursor-pointer transition-opacity motion-reduce:transition-none ${claseFoco}`}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Chips de categoría */}
              <div
                role="group"
                aria-label="Filtrar historial por categoría"
                className="flex flex-wrap gap-1.5"
              >
                {FILTROS_CATEGORIA.map(({ id, etiqueta }) => {
                  const activo = criteriosFiltro.categoria === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={activo}
                      onClick={() =>
                        setCriteriosFiltro((prev) => ({ ...prev, categoria: id }))
                      }
                      className={`min-h-11 px-3 rounded-full border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseFiltroChip(
                        tema,
                        activo
                      )} ${claseFoco}`}
                    >
                      {etiqueta}
                    </button>
                  );
                })}
              </div>

              {/* Filtros avanzados: seeing mínimo + rango de fechas IANA */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="space-y-1 min-w-0">
                  <label
                    htmlFor={idSelectSeeingMinimo}
                    className="block text-[11px] font-medium opacity-75"
                  >
                    Seeing mínimo
                  </label>
                  <select
                    id={idSelectSeeingMinimo}
                    value={
                      criteriosFiltro.seeingMinimo === null
                        ? ''
                        : String(criteriosFiltro.seeingMinimo)
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      setCriteriosFiltro((prev) => ({
                        ...prev,
                        seeingMinimo: val === '' ? null : Number(val),
                      }));
                    }}
                    className={`w-full min-h-11 px-3 rounded-xl border text-xs sm:text-sm transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                      tema
                    )} ${claseFoco}`}
                  >
                    {OPCIONES_SEEING_MINIMO.map((opcion) => (
                      <option key={opcion.valor || 'cualquiera'} value={opcion.valor}>
                        {opcion.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 min-w-0">
                  <label
                    htmlFor={idInputFechaDesde}
                    className="block text-[11px] font-medium opacity-75"
                  >
                    Desde (fecha local)
                  </label>
                  <input
                    id={idInputFechaDesde}
                    type="date"
                    value={criteriosFiltro.fechaDesde}
                    onChange={(e) =>
                      setCriteriosFiltro((prev) => ({ ...prev, fechaDesde: e.target.value }))
                    }
                    className={`w-full min-w-0 min-h-11 px-3 rounded-xl border text-xs sm:text-sm font-mono transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                      tema
                    )} ${claseFoco}`}
                  />
                </div>

                <div className="space-y-1 min-w-0">
                  <label
                    htmlFor={idInputFechaHasta}
                    className="block text-[11px] font-medium opacity-75"
                  >
                    Hasta (fecha local)
                  </label>
                  <input
                    id={idInputFechaHasta}
                    type="date"
                    value={criteriosFiltro.fechaHasta}
                    onChange={(e) =>
                      setCriteriosFiltro((prev) => ({ ...prev, fechaHasta: e.target.value }))
                    }
                    className={`w-full min-w-0 min-h-11 px-3 rounded-xl border text-xs sm:text-sm font-mono transition-colors motion-reduce:transition-none ${obtenerClaseInput(
                      tema
                    )} ${claseFoco}`}
                  />
                </div>
              </div>

              {rangoFechasInvertido && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-2 ${obtenerClaseAvisoAlerta(
                    tema
                  )}`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    La fecha «Desde» ({criteriosFiltro.fechaDesde}) es posterior a «Hasta» (
                    {criteriosFiltro.fechaHasta}). Ajusta el rango para ver resultados.
                  </span>
                </p>
              )}

              {/* Exportación selectiva (.md y .csv) e importación CSV validada */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-current/10">
                <p className="text-[11px] opacity-75">
                  {resultadoFiltro.filtrosActivos > 0
                    ? `La exportación incluirá solo la selección filtrada (${registrosFiltrados.length}).`
                    : 'Importa un CSV o exporta tu bitácora completa en Markdown o CSV.'}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={inputImportarCsvRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={manejarSeleccionArchivoCsv}
                    className="sr-only"
                    aria-label="Seleccionar archivo CSV para importar al cuaderno"
                  />

                  <button
                    type="button"
                    onClick={() => inputImportarCsvRef.current?.click()}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Importar .csv</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => manejarExportarSeleccion('md')}
                    disabled={registrosFiltrados.length === 0}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Exportar .md</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => manejarExportarSeleccion('csv')}
                    disabled={registrosFiltrados.length === 0}
                    className={`min-h-11 inline-flex items-center gap-1.5 px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                      tema
                    )} ${claseFoco}`}
                  >
                    <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Exportar .csv</span>
                  </button>
                </div>
              </div>

              {avisoExportacion && (
                <p
                  role="status"
                  aria-live="polite"
                  className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-2 ${obtenerClaseConfirmacionExito(
                    tema
                  )}`}
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{avisoExportacion}</span>
                </p>
              )}

              {avisoImportacion && (
                <div
                  role={avisoImportacion.tipo === 'error' ? 'alert' : 'status'}
                  aria-live="polite"
                  className={`text-xs px-3 py-2.5 rounded-xl border space-y-1.5 ${
                    avisoImportacion.tipo === 'error'
                      ? obtenerClaseErrorInline(tema)
                      : avisoImportacion.tipo === 'aviso'
                        ? obtenerClaseAvisoAlerta(tema)
                        : obtenerClaseConfirmacionExito(tema)
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0">
                      {avisoImportacion.tipo === 'exito' ? (
                        <Check className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      )}
                      <span className="font-medium break-words">{avisoImportacion.resumen}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAvisoImportacion(null)}
                      aria-label="Cerrar resumen de importación CSV"
                      className={`grid place-items-center min-w-11 min-h-11 -my-2 -mr-2 rounded-lg opacity-80 hover:opacity-100 cursor-pointer shrink-0 ${claseFoco}`}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {avisoImportacion.detalles.length > 0 && (
                    <ul className="list-disc pl-6 space-y-0.5 opacity-90">
                      {avisoImportacion.detalles.map((detalle, indice) => (
                        <li key={`${indice}-${detalle}`} className="break-words">
                          {detalle}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {registrosFiltrados.length === 0 ? (
              <div
                role="status"
                aria-live="polite"
                className={`p-6 rounded-2xl border text-center space-y-3 text-xs sm:text-sm ${obtenerClaseTarjetaInterna(
                  tema
                )}`}
              >
                <p className="opacity-80">
                  {registros.length === 0
                    ? 'Todavía no has registrado ninguna observación. Usa el formulario superior para comenzar tu bitácora.'
                    : rangoFechasInvertido
                      ? 'El rango de fechas está invertido y no devuelve observaciones.'
                      : 'No hay registros que coincidan con los filtros seleccionados.'}
                </p>
                {registros.length > 0 && resultadoFiltro.filtrosActivos > 0 && (
                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={limpiarFiltrosHistorial}
                      className={`min-h-11 inline-flex items-center gap-1.5 px-4 rounded-xl border text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonSecundario(
                        tema
                      )} ${claseFoco}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Limpiar filtros</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <ul className="space-y-2.5">
                {registrosFiltrados.map((registro) => {
                  const confirmandoEste = idConfirmandoEliminar === registro.id;
                  const fechaFormateada = formatearFechaHoraRegistroIANA(
                    registro.fechaIso,
                    registro.timezone,
                    registro.latitud,
                    registro.longitud
                  );

                  return (
                    <li
                      key={registro.id}
                      className={`p-3.5 rounded-2xl border space-y-2 ${obtenerClaseTarjetaInterna(
                        tema
                      )}`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="font-semibold text-sm break-words">{registro.nombreAstro}</span>
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${obtenerClaseInsigniaCategoria(
                                tema
                              )}`}
                            >
                              {ETIQUETA_CATEGORIA_CUADERNO[registro.categoriaAstro]}
                            </span>
                            <span
                              className="inline-flex items-center gap-0.5 shrink-0"
                              aria-label={`Seeing ${registro.seeing} de 5`}
                              title={`Seeing ${registro.seeing}/5`}
                            >
                              {([1, 2, 3, 4, 5] as const).map((estrella) => (
                                <Star
                                  key={estrella}
                                  className={`w-3.5 h-3.5 ${obtenerClaseEstrellaSeeing(
                                    tema,
                                    estrella <= registro.seeing
                                  )}`}
                                  aria-hidden="true"
                                />
                              ))}
                            </span>
                          </div>

                          <div className="dato-tabular flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-75 font-mono">
                            <span>{fechaFormateada}</span>
                            <span className="inline-flex items-center gap-1 font-sans">
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {registro.observatorioNombre} · Bortle {Math.round(registro.bortle)}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => manejarClickEliminarRegistro(registro.id)}
                          aria-label={
                            confirmandoEste
                              ? `Confirmar borrado de la observación de ${registro.nombreAstro}`
                              : `Eliminar observación de ${registro.nombreAstro}`
                          }
                          className={`min-h-11 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseBotonPeligro(
                            tema,
                            confirmandoEste
                          )} ${claseFoco}`}
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{confirmandoEste ? '¿Confirmar borrado?' : 'Eliminar'}</span>
                        </button>
                      </div>

                      {registro.equipoUsado && (
                        <p className="text-xs opacity-80 flex items-center gap-1.5 min-w-0">
                          <Telescope className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                          <span className="min-w-0 break-words">{registro.equipoUsado}</span>
                        </p>
                      )}

                      {registro.notas.length > 0 && (
                        <p className="text-xs sm:text-sm leading-relaxed opacity-90 whitespace-pre-wrap break-words">
                          {registro.notas}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
            </>
          )}
        </div>
      </div>
  );

  if (embebido) {
    return contenidoCuaderno;
  }

  return (
    <div
      data-modal-superior="true"
      className={`no-imprimir fixed inset-0 z-[60] flex ${
        tecladoVirtualAbierto ? 'items-start' : 'items-center'
      } justify-center overscroll-contain pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-5 bg-black/75 backdrop-blur-sm`}
      onPointerDown={(evento) => {
        if (evento.target === evento.currentTarget) {
          onCerrar();
        }
      }}
    >
      {contenidoCuaderno}
    </div>
  );
}

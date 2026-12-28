import { obtenerNombreConstelacionIAU } from '../../data/constelacionesIAU';
import { CATALOGO_NGC_IC_CURADO } from '../../data/ngcIcCurado';
import type {
  ObjetoNgcIcCurado,
  ParametrosFiltroNgcIc,
  RegistroObservacion,
  ResumenConstelacionNgcIc,
  ResumenProgresoNgcIc,
  ResumenTipoNgcIc,
  TipoObjetoNgcIc,
} from '../../types/astronomy';
import { normalizarTextoBusqueda } from '../filtrosCuaderno';

const PATRON_ID_NGC_IC_EXACTO =
  /^(?:ngc[_-]?ic[-:])?(NGC|IC)[\s_-]*0*([1-9]\d{0,4})$/i;

const PATRON_EXTRACCION_NGC_IC = /\b(NGC|IC)[\s_-]*0*([1-9]\d{0,4})\b/gi;

const ETIQUETA_TIPO_NGC_IC: Readonly<Record<TipoObjetoNgcIc, string>> = {
  galaxia: 'Galaxia',
  nebulosa_emision: 'Nebulosa de emisión',
  nebulosa_planetaria: 'Nebulosa planetaria',
  nebulosa_reflexion: 'Nebulosa de reflexión',
  remanente_supernova: 'Remanente de supernova',
  cumulo_abierto: 'Cúmulo abierto',
  cumulo_globular: 'Cúmulo globular',
  nebulosa_oscura: 'Nebulosa oscura',
};

export type RegistroObservacionMinimoNgcIc = Pick<
  RegistroObservacion,
  'astroId' | 'nombreAstro'
>;

function calcularPorcentajeEntero(observados: number, total: number): number {
  if (!Number.isFinite(observados) || !Number.isFinite(total) || total <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((observados / total) * 100)));
}

/**
 * Normaliza un identificador NGC o IC (`"NGC7000"`, `"ngc 0224"`, `"IC-0434"`, `"ic_434"`)
 * a su forma canónica SSOT (`"NGC 7000"`, `"NGC 224"`, `"IC 434"`), eliminando ceros
 * a la izquierda y rechazando cadenas vacías o texto libre sin identificador exacto.
 */
export function normalizarIdNgcIc(valor: string): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (limpio.length === 0 || limpio.length > 40) return null;

  const coincidencia = PATRON_ID_NGC_IC_EXACTO.exec(limpio);
  if (!coincidencia) return null;

  const prefijo = coincidencia[1].toUpperCase();
  const numero = Number.parseInt(coincidencia[2], 10);
  if (!Number.isInteger(numero) || numero < 1 || numero > 99999) {
    return null;
  }

  return `${prefijo} ${numero}`;
}

/**
 * Extrae todos los identificadores NGC/IC válidos presentes en una cadena compuesta
 * (p. ej. `"NGC 7000 — Nebulosa Norteamérica"`), respetando límites de palabra estrictos
 * para evitar coincidencias parciales (`"NGC 70"` ≠ `"NGC 7000"`).
 */
export function extraerIdsNgcIcDeTexto(texto: string): string[] {
  if (typeof texto !== 'string' || texto.trim().length === 0) {
    return [];
  }

  const vistos = new Set<string>();
  const patron = new RegExp(PATRON_EXTRACCION_NGC_IC.source, 'gi');

  for (const coincidencia of texto.matchAll(patron)) {
    const prefijo = coincidencia[1].toUpperCase();
    const numero = Number.parseInt(coincidencia[2], 10);
    if (!Number.isInteger(numero) || numero < 1 || numero > 99999) continue;
    vistos.add(`${prefijo} ${numero}`);
  }

  return Array.from(vistos);
}

function obtenerIdCanonicoObjeto(objeto: ObjetoNgcIcCurado): string {
  return (
    normalizarIdNgcIc(objeto.designacion) ??
    normalizarIdNgcIc(objeto.id) ??
    objeto.designacion.trim().toUpperCase()
  );
}

/**
 * Extrae el conjunto único de identificadores canónicos NGC/IC observados en el Cuaderno
 * que pertenecen al catálogo SSOT proporcionado (sin falsos positivos ni duplicados).
 */
export function extraerIdsNgcIcObservados(
  registros: ReadonlyArray<Partial<RegistroObservacionMinimoNgcIc>>,
  catalogo: ReadonlyArray<ObjetoNgcIcCurado> = CATALOGO_NGC_IC_CURADO
): Set<string> {
  const idsCatalogo = new Set<string>();
  for (const objeto of catalogo) {
    idsCatalogo.add(obtenerIdCanonicoObjeto(objeto));
  }

  const observados = new Set<string>();
  for (const registro of registros) {
    const candidatos = new Set<string>();

    if (typeof registro.astroId === 'string' && registro.astroId.trim().length > 0) {
      const exacto = normalizarIdNgcIc(registro.astroId);
      if (exacto) candidatos.add(exacto);
      for (const extraido of extraerIdsNgcIcDeTexto(registro.astroId)) {
        candidatos.add(extraido);
      }
    }

    if (typeof registro.nombreAstro === 'string' && registro.nombreAstro.trim().length > 0) {
      for (const extraido of extraerIdsNgcIcDeTexto(registro.nombreAstro)) {
        candidatos.add(extraido);
      }
    }

    for (const candidato of candidatos) {
      if (idsCatalogo.has(candidato)) {
        observados.add(candidato);
      }
    }
  }

  return observados;
}

/**
 * Devuelve la etiqueta legible en español del tipo de objeto NGC/IC.
 */
export function formatearEtiquetaTipoNgcIc(tipo: TipoObjetoNgcIc): string {
  return ETIQUETA_TIPO_NGC_IC[tipo];
}

/**
 * Calcula de forma pura e independiente del reloj del Time-Lapse el progreso completo
 * del catálogo curado NGC/IC (`/76`) a partir de los registros del Cuaderno de Campo.
 */
export function calcularResumenProgresoNgcIc(
  registros: ReadonlyArray<Partial<RegistroObservacionMinimoNgcIc>>,
  claveDiaCivil: string,
  catalogo: ReadonlyArray<ObjetoNgcIcCurado> = CATALOGO_NGC_IC_CURADO
): ResumenProgresoNgcIc {
  const idsObservadosSet = extraerIdsNgcIcObservados(registros, catalogo);
  const idsObservadosOrdenados: string[] = [];

  let totalNgc = 0;
  let observadosNgc = 0;
  let totalIc = 0;
  let observadosIc = 0;

  const mapaTipo = new Map<TipoObjetoNgcIc, { observados: number; total: number }>();
  const mapaConstelacion = new Map<string, { observados: number; total: number }>();

  for (const objeto of catalogo) {
    const idCanonico = obtenerIdCanonicoObjeto(objeto);
    const observado = idsObservadosSet.has(idCanonico);

    if (observado) {
      idsObservadosOrdenados.push(idCanonico);
    }

    if (idCanonico.startsWith('IC ')) {
      totalIc += 1;
      if (observado) observadosIc += 1;
    } else {
      totalNgc += 1;
      if (observado) observadosNgc += 1;
    }

    const acumTipo = mapaTipo.get(objeto.tipo);
    if (acumTipo) {
      acumTipo.total += 1;
      if (observado) acumTipo.observados += 1;
    } else {
      mapaTipo.set(objeto.tipo, {
        total: 1,
        observados: observado ? 1 : 0,
      });
    }

    const constelacion = objeto.constelacion.trim().toUpperCase();
    const acumConst = mapaConstelacion.get(constelacion);
    if (acumConst) {
      acumConst.total += 1;
      if (observado) acumConst.observados += 1;
    } else {
      mapaConstelacion.set(constelacion, {
        total: 1,
        observados: observado ? 1 : 0,
      });
    }
  }

  const porTipo: ResumenTipoNgcIc[] = Array.from(mapaTipo.entries())
    .map(([tipo, datos]) => ({
      tipo,
      etiqueta: formatearEtiquetaTipoNgcIc(tipo),
      observados: datos.observados,
      total: datos.total,
      porcentaje: calcularPorcentajeEntero(datos.observados, datos.total),
    }))
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      return a.etiqueta.localeCompare(b.etiqueta, 'es');
    });

  const porConstelacion: ResumenConstelacionNgcIc[] = Array.from(mapaConstelacion.entries())
    .map(([constelacion, datos]) => ({
      constelacion,
      observados: datos.observados,
      total: datos.total,
      porcentaje: calcularPorcentajeEntero(datos.observados, datos.total),
    }))
    .sort((a, b) => {
      if (b.porcentaje !== a.porcentaje) return b.porcentaje - a.porcentaje;
      if (b.total !== a.total) return b.total - a.total;
      return a.constelacion.localeCompare(b.constelacion, 'es');
    });

  const totalCatalogo = catalogo.length;
  const observadosTotal = Math.min(totalCatalogo, idsObservadosOrdenados.length);
  const pendientesTotal = Math.max(0, totalCatalogo - observadosTotal);

  return {
    claveDiaCivil,
    totalCatalogo,
    observadosTotal,
    pendientesTotal,
    porcentajeTotal: calcularPorcentajeEntero(observadosTotal, totalCatalogo),
    idsObservados: idsObservadosOrdenados,
    porPrefijo: {
      ngc: {
        observados: observadosNgc,
        total: totalNgc,
        porcentaje: calcularPorcentajeEntero(observadosNgc, totalNgc),
      },
      ic: {
        observados: observadosIc,
        total: totalIc,
        porcentaje: calcularPorcentajeEntero(observadosIc, totalIc),
      },
    },
    porTipo,
    porConstelacion,
  };
}

/**
 * Filtra el catálogo curado NGC/IC combinando estado de observación, prefijo (`NGC`/`IC`),
 * constelación IAU y texto libre sin tildes (reutilizando `normalizarTextoBusqueda`).
 */
export function filtrarCatalogoNgcIc(
  catalogo: ReadonlyArray<ObjetoNgcIcCurado>,
  idsObservados: ReadonlySet<string>,
  filtros: ParametrosFiltroNgcIc
): ObjetoNgcIcCurado[] {
  const estado = filtros.estado ?? 'todos';
  const prefijo = filtros.prefijo ?? 'todos';
  const constelacionCruda = typeof filtros.constelacion === 'string' ? filtros.constelacion.trim() : '';
  const constelacionFiltro =
    constelacionCruda.length === 0 || constelacionCruda.toLowerCase() === 'todas'
      ? ''
      : constelacionCruda.toUpperCase();
  const consulta = normalizarTextoBusqueda(filtros.textoBusqueda ?? '');
  const consultaCompacta = consulta.replace(/[\s_-]+/g, '');

  return catalogo.filter((objeto) => {
    const idCanonico = obtenerIdCanonicoObjeto(objeto);
    const observado = idsObservados.has(idCanonico);

    if (estado === 'observados' && !observado) return false;
    if (estado === 'pendientes' && observado) return false;

    if (prefijo === 'NGC' && !idCanonico.startsWith('NGC ')) return false;
    if (prefijo === 'IC' && !idCanonico.startsWith('IC ')) return false;

    if (
      constelacionFiltro.length > 0 &&
      objeto.constelacion.trim().toUpperCase() !== constelacionFiltro
    ) {
      return false;
    }

    if (consulta.length > 0) {
      const nombreConstelacion = obtenerNombreConstelacionIAU(objeto.constelacion);
      const etiquetaTipo = formatearEtiquetaTipoNgcIc(objeto.tipo);
      const textoCombinado = normalizarTextoBusqueda(
        [
          objeto.designacion,
          objeto.id,
          objeto.nombreComun,
          objeto.caldwell ?? '',
          objeto.constelacion,
          nombreConstelacion,
          etiquetaTipo,
          objeto.notaObservacion,
        ].join(' ')
      );

      const coincideTexto = textoCombinado.includes(consulta);
      const coincideCompacto =
        consultaCompacta.length > 0 &&
        (normalizarTextoBusqueda(objeto.id).replace(/[\s_-]+/g, '').includes(consultaCompacta) ||
          normalizarTextoBusqueda(objeto.designacion)
            .replace(/[\s_-]+/g, '')
            .includes(consultaCompacta));

      if (!coincideTexto && !coincideCompacto) {
        return false;
      }
    }

    return true;
  });
}

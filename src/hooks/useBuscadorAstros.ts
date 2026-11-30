import { useMemo } from 'react';
import { calcularCielo } from '../core/skyCalculator';
import {
  CONSTELACIONES_IAU,
  obtenerNombreConstelacionIAU,
} from '../data/constelacionesIAU';
import { CATALOGO_ESTRELLAS } from '../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../data/messier110';
import { UBICACION_POR_DEFECTO } from './useLocation';
import type {
  ConstelacionCalculada,
  CuerpoCeleste,
  EstrellaCalculada,
  ItemResultadoBuscadorAstros,
  MessierCalculado,
  Ubicacion,
} from '../types/astronomy';

export const MAX_RESULTADOS_BUSCADOR = 8;
export const MAX_LIMITE_BUSCADOR = 24;
export const MAX_LONGITUD_CONSULTA_BUSCADOR = 80;

export function normalizarTextoBusqueda(texto: string): string {
  return texto
    .slice(0, MAX_LONGITUD_CONSULTA_BUSCADOR)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export interface OpcionesBuscadorAstros {
  cuerpos?: readonly CuerpoCeleste[];
  estrellasCalculadas?: readonly EstrellaCalculada[];
  messierCalculados?: readonly MessierCalculado[];
  constelacionesCalculadas?: readonly ConstelacionCalculada[];
  fecha?: Date;
  ubicacion?: Ubicacion;
  limite?: number;
}

interface CoincidenciaOrdenable extends ItemResultadoBuscadorAstros {
  prioridadInicio: boolean;
}

function acotarLimiteResultados(limite?: number): number {
  if (typeof limite !== 'number' || !Number.isFinite(limite)) {
    return MAX_RESULTADOS_BUSCADOR;
  }
  return Math.max(1, Math.min(MAX_LIMITE_BUSCADOR, Math.floor(limite)));
}

/**
 * Ejecuta la búsqueda global sobre los catálogos únicos SSOT (`skyCalculator`,
 * `estrellasMag4`, `messier110` y `constelacionesIAU`) sin crear índices paralelos.
 */
export function buscarAstrosEnCatalogos(
  consultaCruda: string,
  opciones?: OpcionesBuscadorAstros
): ItemResultadoBuscadorAstros[] {
  const consulta = normalizarTextoBusqueda(consultaCruda);
  if (!consulta) return [];

  const limite = acotarLimiteResultados(opciones?.limite);
  const cuerposActivos =
    opciones?.cuerpos ??
    calcularCielo(
      opciones?.fecha ?? new Date(),
      opciones?.ubicacion ?? UBICACION_POR_DEFECTO
    );

  const mapaEstrellas = new Map<string, EstrellaCalculada>();
  if (opciones?.estrellasCalculadas) {
    for (const est of opciones.estrellasCalculadas) {
      mapaEstrellas.set(est.id, est);
    }
  }

  const mapaMessier = new Map<string, MessierCalculado>();
  if (opciones?.messierCalculados) {
    for (const m of opciones.messierCalculados) {
      mapaMessier.set(m.id, m);
    }
  }

  const mapaConstelaciones = new Map<string, ConstelacionCalculada>();
  if (opciones?.constelacionesCalculadas) {
    for (const c of opciones.constelacionesCalculadas) {
      mapaConstelaciones.set(c.codigo, c);
    }
  }

  const coincidencias: CoincidenciaOrdenable[] = [];

  for (const cuerpo of cuerposActivos) {
    const nombreNorm = normalizarTextoBusqueda(cuerpo.nombre);
    const idNorm = normalizarTextoBusqueda(cuerpo.id);
    if (nombreNorm.includes(consulta) || idNorm.includes(consulta)) {
      coincidencias.push({
        id: cuerpo.id,
        nombre: cuerpo.nombre,
        categoria: 'planeta',
        magnitud: cuerpo.magnitud,
        subtitulo: cuerpo.tipo === 'luna' ? 'Luna · Sistema Solar' : 'Planeta · Sistema Solar',
        altitud: cuerpo.altitud,
        sobreHorizonte: cuerpo.altitud > 0,
        prioridadInicio: nombreNorm.startsWith(consulta) || idNorm === consulta,
      });
    }
  }

  for (const constelacion of CONSTELACIONES_IAU) {
    const nombreEsNorm = normalizarTextoBusqueda(constelacion.nombreEs);
    const nombreLatinNorm = normalizarTextoBusqueda(constelacion.nombreLatin);
    const codigoNorm = normalizarTextoBusqueda(constelacion.codigo);
    if (
      nombreEsNorm.includes(consulta) ||
      nombreLatinNorm.includes(consulta) ||
      codigoNorm.includes(consulta)
    ) {
      const calculada = mapaConstelaciones.get(constelacion.codigo);
      const tieneVisible = calculada
        ? calculada.segmentos.some((s) => s.desde.altitud >= 0 && s.hasta.altitud >= 0)
        : false;
      const altitud = calculada ? Number(calculada.centroAltitud.toFixed(1)) : 0;
      const sobreHorizonte = calculada ? tieneVisible || calculada.centroAltitud >= 0 : true;

      coincidencias.push({
        id: constelacion.codigo,
        nombre: constelacion.nombreEs,
        categoria: 'constelacion',
        subtitulo: `Constelación (${constelacion.codigo}) · ${constelacion.nombreLatin}`,
        altitud,
        sobreHorizonte,
        prioridadInicio:
          nombreEsNorm.startsWith(consulta) ||
          nombreLatinNorm.startsWith(consulta) ||
          codigoNorm === consulta,
      });
    }
  }

  for (const estrella of CATALOGO_ESTRELLAS) {
    const nombrePrincipal = estrella.nombre ?? estrella.id;
    const nombreNorm = normalizarTextoBusqueda(nombrePrincipal);
    const idNorm = normalizarTextoBusqueda(estrella.id);
    if (nombreNorm.includes(consulta) || idNorm.includes(consulta)) {
      const calculada = mapaEstrellas.get(estrella.id);
      const altitud = calculada ? Number(calculada.altitud.toFixed(1)) : 0;
      const sobreHorizonte = calculada ? calculada.altitud >= 0 : true;

      coincidencias.push({
        id: estrella.id,
        nombre: nombrePrincipal,
        categoria: 'estrella',
        magnitud: estrella.magnitud,
        subtitulo: estrella.nombre
          ? `Estrella (${estrella.id}) · Mag ${estrella.magnitud}`
          : `Estrella · Mag ${estrella.magnitud}`,
        altitud,
        sobreHorizonte,
        prioridadInicio: nombreNorm.startsWith(consulta) || idNorm.startsWith(consulta),
      });
    }
  }

  for (const obj of CATALOGO_MESSIER) {
    const idNorm = normalizarTextoBusqueda(obj.id);
    const ngcNorm = normalizarTextoBusqueda(obj.nombreNGC);
    const comunNorm = normalizarTextoBusqueda(obj.nombreComun ?? '');
    const nombreConstEs = obtenerNombreConstelacionIAU(obj.constelacionIAU);
    const constNorm = normalizarTextoBusqueda(`${obj.constelacionIAU} ${nombreConstEs}`);
    if (
      idNorm.includes(consulta) ||
      ngcNorm.includes(consulta) ||
      comunNorm.includes(consulta) ||
      constNorm.includes(consulta)
    ) {
      const calculado = mapaMessier.get(obj.id);
      const altitud = calculado ? Number(calculado.altitud.toFixed(1)) : 0;
      const sobreHorizonte = calculado ? calculado.altitud >= 0 : true;
      const nombrePrincipal = obj.nombreComun
        ? `${obj.id} · ${obj.nombreComun}`
        : `${obj.id} · ${obj.nombreNGC}`;

      coincidencias.push({
        id: obj.id,
        nombre: nombrePrincipal,
        categoria: 'messier',
        magnitud: obj.magnitud,
        subtitulo: `${obj.tipo} (${obj.nombreNGC}) · ${nombreConstEs}`,
        altitud,
        sobreHorizonte,
        prioridadInicio:
          idNorm === consulta ||
          idNorm.startsWith(consulta) ||
          comunNorm.startsWith(consulta) ||
          ngcNorm.startsWith(consulta),
      });
    }
  }

  return coincidencias
    .sort((a, b) => {
      if (a.prioridadInicio !== b.prioridadInicio) return a.prioridadInicio ? -1 : 1;
      if (a.sobreHorizonte !== b.sobreHorizonte) return a.sobreHorizonte ? -1 : 1;
      if (a.altitud !== b.altitud) return b.altitud - a.altitud;
      return (a.magnitud ?? 99) - (b.magnitud ?? 99);
    })
    .slice(0, limite)
    .map(({ prioridadInicio: _omitido, ...item }) => {
      void _omitido;
      return item;
    });
}

export interface ResultadoHookBuscadorAstros {
  resultados: ItemResultadoBuscadorAstros[];
  consultaNormalizada: string;
  tieneConsulta: boolean;
}

export function useBuscadorAstros(
  consulta: string,
  opciones?: OpcionesBuscadorAstros
): ResultadoHookBuscadorAstros {
  const cuerpos = opciones?.cuerpos;
  const estrellasCalculadas = opciones?.estrellasCalculadas;
  const messierCalculados = opciones?.messierCalculados;
  const constelacionesCalculadas = opciones?.constelacionesCalculadas;
  const fecha = opciones?.fecha;
  const ubicacion = opciones?.ubicacion;
  const limite = opciones?.limite;

  const consultaNormalizada = useMemo(() => normalizarTextoBusqueda(consulta), [consulta]);

  const resultados = useMemo(
    () =>
      buscarAstrosEnCatalogos(consulta, {
        cuerpos,
        estrellasCalculadas,
        messierCalculados,
        constelacionesCalculadas,
        fecha,
        ubicacion,
        limite,
      }),
    [
      consulta,
      cuerpos,
      estrellasCalculadas,
      messierCalculados,
      constelacionesCalculadas,
      fecha,
      ubicacion,
      limite,
    ]
  );

  return {
    resultados,
    consultaNormalizada,
    tieneConsulta: consultaNormalizada.length > 0,
  };
}

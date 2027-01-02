import { obtenerNombreConstelacionIAU } from '../data/constelacionesIAU';
import {
  ETIQUETAS_CATEGORIA_GLOSARIO,
  filtrarTerminosGlosario,
  normalizarTextoBusquedaGlosario,
  type TerminoGlosarioAstronomico,
} from '../data/glosarioAstronomico';
import { CATALOGO_MESSIER } from '../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../data/ngcIcCurado';
import type {
  CategoriaComandoPaleta,
  ComandoPaleta,
  GrupoResultadosPaleta,
  ItemResultadoBuscadorAstros,
  ObjetoNgcIcCurado,
  ResultadoBusquedaPaleta,
} from '../types/astronomy';
import { formatearEtiquetaTipoNgcIc } from './astronomia/progresoNgcIc';
import { CONFIGURACION_NAVEGACION } from './navegacion';

/** Topes deterministas de la paleta global de comandos Ctrl+K / Cmd+K. */
export const MAX_COMANDOS_ACCIONES_VISTAS = 8;
export const MAX_COMANDOS_PRIORITARIOS_VACIO = 6;
export const MAX_COMANDOS_ASTROS = 8;
export const MAX_COMANDOS_GLOSARIO = 5;
export const MAX_COMANDOS_TOTALES = 24;

export const ETIQUETA_CATEGORIA_PALETA: Readonly<Record<CategoriaComandoPaleta, string>> = {
  vista: 'Vistas',
  accion: 'Acciones rápidas',
  astro: 'Astros y catálogos',
  glosario: 'Glosario astronómico',
};

const ORDEN_CATEGORIAS_PALETA: readonly CategoriaComandoPaleta[] = [
  'vista',
  'accion',
  'astro',
  'glosario',
];

/**
 * Identificadores prioritarios mostrados en consulta vacía (acotados a 6 elementos
 * equilibrando las 4 vistas principales y las 2 acciones nocturnas más frecuentes).
 */
const IDS_PRIORITARIOS_VACIO: readonly string[] = [
  'seccion-cielo',
  'seccion-explorar',
  'seccion-herramientas',
  'seccion-guia',
  'accion-filtro-rojo',
  'accion-modal-brujula',
];

const PALABRAS_CLAVE_SECCION: Readonly<Record<string, readonly string[]>> = {
  cielo: ['boveda', 'mapa', 'en vivo', 'indice nocturno', 'clima', 'nubes', 'meteo'],
  explorar: ['catalogos', 'messier', 'ngc', 'ic', 'estrellas', 'carta', 'destacados'],
  herramientas: ['utiles', 'equipo', 'telescopio', 'astrofoto', 'efemerides', 'sesion'],
  guia: ['diccionario', 'glosario', 'ayuda', 'principiantes', 'tutorial'],
};

/**
 * Construye el catálogo base de vistas y acciones rápidas de la paleta reutilizando
 * la configuración SSOT de `CONFIGURACION_NAVEGACION` y las acciones existentes de `ObservatoryContext`.
 */
export function construirComandosBasePaleta(): readonly ComandoPaleta[] {
  const comandosSecciones: ComandoPaleta[] = CONFIGURACION_NAVEGACION.map((seccion) => ({
    id: `seccion-${seccion.id}`,
    categoria: 'vista',
    titulo: seccion.etiqueta,
    subtitulo: seccion.descripcionCorta,
    palabrasClave: [
      seccion.id,
      seccion.etiquetaCorta,
      ...(PALABRAS_CLAVE_SECCION[seccion.id] ?? []),
    ],
    atajo: seccion.atajoTeclado,
    destinoTipo: 'seccion',
    destinoId: seccion.id,
  }));

  const comandosSubpaneles: ComandoPaleta[] = [
    {
      id: 'subpanel-explorar-destacados',
      categoria: 'vista',
      titulo: 'Explorar · Destacados de hoy',
      subtitulo: 'Resumen diario lunar, planetario y de visibilidad',
      palabrasClave: ['destacados', 'hoy', 'resumen', 'explorar', 'diario'],
      destinoTipo: 'subpanel_explorar',
      destinoId: 'destacados',
    },
    {
      id: 'subpanel-explorar-catalogo',
      categoria: 'vista',
      titulo: 'Explorar · Catálogos y Carta Celeste',
      subtitulo: `Messier ${CATALOGO_MESSIER.length}, NGC/IC ${CATALOGO_NGC_IC_CURADO.length}, estrellas, constelaciones y carta cenital`,
      palabrasClave: ['catalogo', 'messier', 'ngc', 'ic', 'estrellas', 'carta celeste'],
      destinoTipo: 'subpanel_explorar',
      destinoId: 'catalogo',
    },
    {
      id: 'subpanel-explorar-planificador',
      categoria: 'vista',
      titulo: 'Explorar · Planificador y Hoja de Campo',
      subtitulo: 'Secuencia de objetivos nocturnos y comparador de noches',
      palabrasClave: ['planificador', 'sesion', 'objetivos', 'hoja de campo', 'explorar'],
      destinoTipo: 'subpanel_explorar',
      destinoId: 'planificador',
    },
    {
      id: 'subpanel-herramientas-sesion-guiada',
      categoria: 'vista',
      titulo: 'Sesión Nocturna Guiada',
      subtitulo: 'Ruta paso a paso en 4 fases adaptada a tu cielo y Bortle',
      palabrasClave: ['sesion guiada', 'guia nocturna', 'fases', 'bortle', 'herramientas'],
      destinoTipo: 'subpanel_herramientas',
      destinoId: 'sesion_guiada',
    },
    {
      id: 'subpanel-herramientas-telescopio',
      categoria: 'vista',
      titulo: 'Simulador de Telescopio y Maletín',
      subtitulo: 'Campo visual real, oculares, Barlow y ~119 objetivos',
      palabrasClave: ['simulador', 'telescopio', 'oculares', 'barlow', 'maletin', 'fov'],
      destinoTipo: 'subpanel_herramientas',
      destinoId: 'telescopio',
    },
    {
      id: 'subpanel-herramientas-astrofoto',
      categoria: 'vista',
      titulo: 'Estudio de Astrofotografía',
      subtitulo: 'Regla NPF, mosaicos, muestreo y retícula sobre la Bóveda',
      palabrasClave: ['astrofoto', 'astrofotografia', 'npf', 'mosaico', 'sensor', 'camara'],
      destinoTipo: 'subpanel_herramientas',
      destinoId: 'astrofoto',
    },
    {
      id: 'subpanel-herramientas-efemerides',
      categoria: 'vista',
      titulo: 'Efemérides Anuales y Eclipses',
      subtitulo: 'Calendario 12 meses, simulador interactivo y exportación .ics',
      palabrasClave: ['efemerides', 'eclipses', 'calendario', 'ics', 'oposiciones'],
      destinoTipo: 'subpanel_herramientas',
      destinoId: 'efemerides',
    },
    {
      id: 'subpanel-herramientas-meteoros',
      categoria: 'vista',
      titulo: 'Panel de Meteoros en Vivo',
      subtitulo: 'Lluvias activas, tasa horaria real y registro rápido',
      palabrasClave: ['meteoros', 'lluvia', 'estrellas fugaces', 'perseidas', 'geminidas'],
      destinoTipo: 'subpanel_herramientas',
      destinoId: 'meteoros',
    },
    {
      id: 'subpanel-herramientas-cuaderno',
      categoria: 'vista',
      titulo: 'Panel del Cuaderno de Campo',
      subtitulo: 'Estadísticas, filtros combinados y progreso Messier/NGC',
      palabrasClave: ['cuaderno', 'diario', 'observaciones', 'seeing', 'csv'],
      destinoTipo: 'subpanel_herramientas',
      destinoId: 'cuaderno',
    },
  ];

  const comandosAcciones: ComandoPaleta[] = [
    {
      id: 'accion-filtro-rojo',
      categoria: 'accion',
      titulo: 'Alternar Filtro Rojo',
      subtitulo: 'Visión nocturna en negro puro #000000 y espectro rojo sin deslumbramiento',
      palabrasClave: ['filtro rojo', 'vision nocturna', 'tema rojo', 'oled', 'oscuridad'],
      destinoTipo: 'filtro_rojo',
      destinoId: 'rojo',
    },
    {
      id: 'accion-tema-ciclo',
      categoria: 'accion',
      titulo: 'Cambiar tema visual',
      subtitulo: 'Cicla entre Oscuro, Filtro Rojo y Claro',
      palabrasClave: ['tema', 'oscuro', 'claro', 'rojo', 'modo', 'contraste'],
      destinoTipo: 'tema_ciclo',
      destinoId: 'siguiente',
    },
    {
      id: 'accion-modal-brujula',
      categoria: 'accion',
      titulo: 'Abrir Brújula Astronómica 3D',
      subtitulo: 'Apunta en tiempo real hacia planetas, estrellas y objetos Messier',
      palabrasClave: ['brujula', '3d', 'orientacion', 'acimut', 'apuntar', 'compass'],
      destinoTipo: 'modal',
      destinoId: 'brujula',
    },
    {
      id: 'accion-modal-planificador',
      categoria: 'accion',
      titulo: 'Abrir Planificador de Sesión',
      subtitulo: 'Gestiona objetivos nocturnos, curvas de altitud y exportación',
      palabrasClave: ['planificador', 'sesion', 'objetivos', 'lista', 'culminacion'],
      destinoTipo: 'modal',
      destinoId: 'planificador',
    },
    {
      id: 'accion-modal-cuaderno',
      categoria: 'accion',
      titulo: 'Abrir Cuaderno de Campo',
      subtitulo: 'Registra observaciones, seeing y progreso Messier /110',
      palabrasClave: ['cuaderno', 'registrar', 'observacion', 'notas', 'log'],
      destinoTipo: 'modal',
      destinoId: 'cuaderno',
    },
    {
      id: 'accion-modal-hoja-campo',
      categoria: 'accion',
      titulo: 'Abrir Hoja de Campo Imprimible',
      subtitulo: 'Vista previa A4 imprimible y exportación Markdown para campo',
      palabrasClave: ['hoja de campo', 'imprimir', 'pdf', 'a4', 'markdown'],
      destinoTipo: 'modal',
      destinoId: 'hoja_campo',
    },
    {
      id: 'accion-modal-meteoros',
      categoria: 'accion',
      titulo: 'Abrir Contador de Meteoros',
      subtitulo: 'Conteo en vivo con temporizador de adaptación ocular de 20 min',
      palabrasClave: ['contador', 'meteoros', 'bolido', 'esporadico', 'adaptacion'],
      destinoTipo: 'modal',
      destinoId: 'meteoros',
    },
  ];

  return [...comandosSecciones, ...comandosSubpaneles, ...comandosAcciones];
}

function puntuarCoincidenciaComando(comando: ComandoPaleta, consultaNorm: string): number {
  const tituloNorm = normalizarTextoBusquedaGlosario(comando.titulo);
  const subtituloNorm = normalizarTextoBusquedaGlosario(comando.subtitulo);
  const clavesNorm = comando.palabrasClave.map((clave) =>
    normalizarTextoBusquedaGlosario(clave)
  );

  if (tituloNorm === consultaNorm) return 100;
  if (tituloNorm.startsWith(consultaNorm)) return 85;
  if (clavesNorm.some((clave) => clave === consultaNorm)) return 80;
  if (clavesNorm.some((clave) => clave.startsWith(consultaNorm))) return 70;
  if (tituloNorm.includes(consultaNorm)) return 60;
  if (clavesNorm.some((clave) => clave.includes(consultaNorm))) return 50;
  if (subtituloNorm.includes(consultaNorm)) return 35;
  return 0;
}

function convertirAstroAComando(item: ItemResultadoBuscadorAstros): ComandoPaleta {
  const etiquetaAltitud = item.sobreHorizonte
    ? `Alt ${Math.round(item.altitud)}°`
    : 'Bajo horizonte';
  const subtitulo = item.subtitulo.includes('Alt')
    ? item.subtitulo
    : `${item.subtitulo} · ${etiquetaAltitud}`;

  return {
    id: `astro-${item.categoria}-${item.id}`,
    categoria: 'astro',
    titulo: item.nombre,
    subtitulo,
    palabrasClave: [item.id, item.categoria],
    destinoTipo: 'astro',
    destinoId: item.id,
  };
}

function convertirNgcIcAComando(obj: ObjetoNgcIcCurado): ComandoPaleta {
  const constelacionEs = obtenerNombreConstelacionIAU(obj.constelacion);
  const tipoEtiqueta = formatearEtiquetaTipoNgcIc(obj.tipo);
  return {
    id: `astro-ngc_ic-${obj.id}`,
    categoria: 'astro',
    titulo: `${obj.designacion} · ${obj.nombreComun}`,
    subtitulo: `${tipoEtiqueta} · Mag ${obj.magnitud.toFixed(1)} · ${constelacionEs}`,
    palabrasClave: [
      obj.id,
      obj.designacion,
      obj.nombreComun,
      obj.constelacion,
      ...(obj.caldwell ? [obj.caldwell] : []),
    ],
    destinoTipo: 'astro',
    destinoId: `ngc_ic:${obj.id}`,
  };
}

function convertirTerminoGlosarioAComando(termino: TerminoGlosarioAstronomico): ComandoPaleta {
  return {
    id: `glosario-${termino.id}`,
    categoria: 'glosario',
    titulo: termino.termino,
    subtitulo: `${ETIQUETAS_CATEGORIA_GLOSARIO[termino.categoria]} · ${termino.resumenSimple}`,
    palabrasClave: [termino.id, ETIQUETAS_CATEGORIA_GLOSARIO[termino.categoria]],
    destinoTipo: 'glosario',
    destinoId: termino.id,
  };
}

/**
 * Filtra, prioriza y agrupa los comandos de la paleta global respetando topes por grupo
 * y el límite total de `MAX_COMANDOS_TOTALES` (24 filas).
 */
export function filtrarYAgruparComandosPaleta(
  consulta: string,
  comandosBase: readonly ComandoPaleta[],
  resultadosAstros: readonly ItemResultadoBuscadorAstros[],
  terminosGlosario: readonly TerminoGlosarioAstronomico[],
  resultadosNgcIc: readonly ObjetoNgcIcCurado[] = []
): ResultadoBusquedaPaleta {
  const consultaNorm = normalizarTextoBusquedaGlosario(consulta);
  const seleccionados: ComandoPaleta[] = [];

  if (consultaNorm.length === 0) {
    const mapaPorId = new Map<string, ComandoPaleta>();
    for (const cmd of comandosBase) {
      mapaPorId.set(cmd.id, cmd);
    }
    for (const idPrioritario of IDS_PRIORITARIOS_VACIO) {
      const encontrado = mapaPorId.get(idPrioritario);
      if (encontrado && seleccionados.length < MAX_COMANDOS_PRIORITARIOS_VACIO) {
        seleccionados.push(encontrado);
      }
    }
    if (seleccionados.length < MAX_COMANDOS_PRIORITARIOS_VACIO) {
      for (const cmd of comandosBase) {
        if (seleccionados.length >= MAX_COMANDOS_PRIORITARIOS_VACIO) break;
        if (!seleccionados.some((item) => item.id === cmd.id)) {
          seleccionados.push(cmd);
        }
      }
    }
  } else {
    const coincidenciasBase = comandosBase
      .map((comando, indice) => ({
        comando,
        indice,
        puntuacion: puntuarCoincidenciaComando(comando, consultaNorm),
      }))
      .filter((item) => item.puntuacion > 0)
      .sort((a, b) => {
        if (b.puntuacion !== a.puntuacion) return b.puntuacion - a.puntuacion;
        return a.indice - b.indice;
      })
      .slice(0, MAX_COMANDOS_ACCIONES_VISTAS)
      .map((item) => item.comando);

    seleccionados.push(...coincidenciasBase);

    const astrosCombinados: ComandoPaleta[] = [];
    const idsAstrosVistos = new Set<string>();

    for (const astro of resultadosAstros) {
      if (astrosCombinados.length >= MAX_COMANDOS_ASTROS) break;
      const clave = normalizarTextoBusquedaGlosario(astro.id);
      if (idsAstrosVistos.has(clave)) continue;
      idsAstrosVistos.add(clave);
      astrosCombinados.push(convertirAstroAComando(astro));
    }

    for (const ngc of resultadosNgcIc) {
      if (astrosCombinados.length >= MAX_COMANDOS_ASTROS) break;
      const claveId = normalizarTextoBusquedaGlosario(ngc.id);
      const claveDesig = normalizarTextoBusquedaGlosario(ngc.designacion);
      if (idsAstrosVistos.has(claveId) || idsAstrosVistos.has(claveDesig)) continue;
      idsAstrosVistos.add(claveId);
      astrosCombinados.push(convertirNgcIcAComando(ngc));
    }

    seleccionados.push(...astrosCombinados);

    const coincidenciasGlosario = filtrarTerminosGlosario(terminosGlosario, consulta)
      .slice(0, MAX_COMANDOS_GLOSARIO)
      .map(convertirTerminoGlosarioAComando);

    seleccionados.push(...coincidenciasGlosario);
  }

  const acotados = seleccionados.slice(0, MAX_COMANDOS_TOTALES);

  const grupos: GrupoResultadosPaleta[] = [];
  const listaPlana: ComandoPaleta[] = [];

  for (const categoria of ORDEN_CATEGORIAS_PALETA) {
    const comandosCategoria = acotados.filter((item) => item.categoria === categoria);
    if (comandosCategoria.length === 0) continue;
    grupos.push({
      categoria,
      etiqueta: ETIQUETA_CATEGORIA_PALETA[categoria],
      comandos: comandosCategoria,
    });
    listaPlana.push(...comandosCategoria);
  }

  return {
    total: listaPlana.length,
    grupos,
    listaPlana,
  };
}

/**
 * Calcula el siguiente índice activo en la lista plana de la paleta para navegación con teclado:
 * `ArrowDown` / `ArrowUp` con envoltura circular, `Home` (0) y `End` (total - 1).
 * Devuelve `null` si la tecla no es de navegación o no hay elementos.
 */
export function calcularIndiceActivoPaleta(
  indiceActual: number,
  total: number,
  tecla: string
): number | null {
  if (!Number.isFinite(total) || total <= 0) return null;
  const n = Math.floor(total);
  const actualValido =
    Number.isFinite(indiceActual) && indiceActual >= 0 && indiceActual < n
      ? Math.floor(indiceActual)
      : -1;

  if (tecla === 'ArrowDown') {
    return actualValido < 0 ? 0 : (actualValido + 1) % n;
  }
  if (tecla === 'ArrowUp') {
    return actualValido < 0 ? n - 1 : (actualValido - 1 + n) % n;
  }
  if (tecla === 'Home') {
    return 0;
  }
  if (tecla === 'End') {
    return n - 1;
  }
  return null;
}

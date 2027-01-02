import { obtenerUrlFotografiaAstro } from './celestialDetails';
import { CATALOGO_MESSIER } from './messier110';
import { CATALOGO_NGC_IC_CURADO } from './ngcIcCurado';
import type {
  CategoriaObjetivoTelescopio,
  ConfiguracionTelescopio,
  MultiplicadorBarlow,
  ObjetivoReferenciaTelescopio,
  TipoObjetoMessier,
  TipoObjetoNgcIc,
} from '../types/astronomy';
import { normalizarIdMessier } from '../utils/astronomia/maratonMessier';
import {
  extraerIdsNgcIcDeTexto,
  normalizarIdNgcIc,
} from '../utils/astronomia/progresoNgcIc';

export type { CategoriaObjetivoTelescopio, ObjetivoReferenciaTelescopio };

export const CLAVE_CONFIGURACION_TELESCOPIO = 'skyproject_telescopio_v1';

export const RANGOS_TELESCOPIO = {
  aperturaMm: { min: 30, max: 600 },
  focalTuboMm: { min: 100, max: 5000 },
  focalOcularMm: { min: 2, max: 60 },
  fovAparenteGrados: { min: 30, max: 100 },
} as const;

export const MULTIPLICADORES_BARLOW: readonly MultiplicadorBarlow[] = [1, 2, 3];

export const CONFIGURACION_TELESCOPIO_POR_DEFECTO: ConfiguracionTelescopio = {
  aperturaMm: 130,
  focalTuboMm: 650,
  focalOcularMm: 25,
  fovAparenteGrados: 52,
  barlow: 1,
};

export interface PresetTelescopio {
  id: string;
  nombre: string;
  resumen: string;
  configuracion: ConfiguracionTelescopio;
}

export const PRESETS_TELESCOPIOS: readonly PresetTelescopio[] = [
  {
    id: 'prismaticos-10x50',
    nombre: 'Prismáticos 10×50',
    resumen: 'Campo amplio · 50 mm · 10×',
    configuracion: {
      aperturaMm: 50,
      focalTuboMm: 200,
      focalOcularMm: 20,
      fovAparenteGrados: 65,
      barlow: 1,
    },
  },
  {
    id: 'refractor-70-700',
    nombre: 'Refractor 70/700',
    resumen: 'Iniciación · f/10 · 70 mm',
    configuracion: {
      aperturaMm: 70,
      focalTuboMm: 700,
      focalOcularMm: 25,
      fovAparenteGrados: 50,
      barlow: 1,
    },
  },
  {
    id: 'newton-130-650',
    nombre: 'Newton 130/650',
    resumen: 'Polivalente · f/5 · 130 mm',
    configuracion: {
      aperturaMm: 130,
      focalTuboMm: 650,
      focalOcularMm: 25,
      fovAparenteGrados: 52,
      barlow: 1,
    },
  },
  {
    id: 'dobson-150-1200',
    nombre: 'Dobson 150/1200',
    resumen: 'Planetaria y cielo profundo · f/8',
    configuracion: {
      aperturaMm: 150,
      focalTuboMm: 1200,
      focalOcularMm: 25,
      fovAparenteGrados: 52,
      barlow: 1,
    },
  },
];

export interface OcularComun {
  focalOcularMm: number;
  fovAparenteGrados: number;
  etiqueta: string;
  descripcion: string;
}

export const OCULARES_COMUNES: readonly OcularComun[] = [
  {
    focalOcularMm: 25,
    fovAparenteGrados: 52,
    etiqueta: '25 mm',
    descripcion: 'Plössl 52° · Búsqueda y campo amplio',
  },
  {
    focalOcularMm: 15,
    fovAparenteGrados: 60,
    etiqueta: '15 mm',
    descripcion: 'Gran angular 60° · Cielo profundo',
  },
  {
    focalOcularMm: 10,
    fovAparenteGrados: 52,
    etiqueta: '10 mm',
    descripcion: 'Plössl 52° · Detalle lunar y cúmulos',
  },
  {
    focalOcularMm: 6,
    fovAparenteGrados: 66,
    etiqueta: '6 mm',
    descripcion: 'Gran angular 66° · Alta potencia planetaria',
  },
];

/** Diámetros angulares aparentes medios en minutos de arco (arcmin). */
export const DIAMETROS_SISTEMA_SOLAR_ARCMIN: Readonly<Record<string, number>> = {
  Sun: 32.0,
  Moon: 31.0,
  Venus: 0.42,
  Mars: 0.25,
  Jupiter: 0.75,
  Saturn: 0.72, // Incluye la envergadura principal de los anillos
  Mercury: 0.15,
  Uranus: 0.06,
  Neptune: 0.04,
};

const OBJETIVOS_SISTEMA_SOLAR_BASE: readonly {
  id: string;
  nombre: string;
  subtitulo: string;
  magnitud: number;
}[] = [
  {
    id: 'Sun',
    nombre: 'Sol',
    subtitulo: 'Estrella · Requiere filtro solar homologado ISO 12312-2',
    magnitud: -26.7,
  },
  {
    id: 'Moon',
    nombre: 'Luna',
    subtitulo: 'Satélite natural de la Tierra',
    magnitud: -12.7,
  },
  {
    id: 'Mercury',
    nombre: 'Mercurio',
    subtitulo: 'Planeta rocoso interior',
    magnitud: -0.4,
  },
  {
    id: 'Venus',
    nombre: 'Venus',
    subtitulo: 'Planeta rocoso · Fases visibles',
    magnitud: -4.2,
  },
  {
    id: 'Mars',
    nombre: 'Marte',
    subtitulo: 'Planeta rojo · Casquetes polares',
    magnitud: -1.5,
  },
  {
    id: 'Jupiter',
    nombre: 'Júpiter',
    subtitulo: 'Gigante gaseoso y lunas galileanas',
    magnitud: -2.7,
  },
  {
    id: 'Saturn',
    nombre: 'Saturno',
    subtitulo: 'Gigante gaseoso con sistema de anillos',
    magnitud: 0.5,
  },
  {
    id: 'Uranus',
    nombre: 'Urano',
    subtitulo: 'Gigante helado · Disco turquesa',
    magnitud: 5.7,
  },
  {
    id: 'Neptune',
    nombre: 'Neptuno',
    subtitulo: 'Gigante helado · Disco azul',
    magnitud: 7.8,
  },
];

const ETIQUETA_TIPO_MESSIER: Readonly<Record<TipoObjetoMessier, string>> = {
  Galaxia: 'Galaxia',
  Nebulosa: 'Nebulosa',
  CumuloGlobular: 'Cúmulo globular',
  CumuloAbierto: 'Cúmulo abierto',
  RemanenteSupernova: 'Remanente de supernova',
  Asterismo: 'Asterismo',
};

const DIAMETRO_RESPALDO_POR_TIPO: Readonly<Record<TipoObjetoMessier, number>> = {
  Galaxia: 8,
  Nebulosa: 10,
  CumuloGlobular: 12,
  CumuloAbierto: 20,
  RemanenteSupernova: 6,
  Asterismo: 10,
};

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

/** Respaldos angulares conservadores (arcmin) si algún registro NGC/IC careciera de medida válida. */
const DIAMETRO_RESPALDO_NGC_IC_POR_TIPO: Readonly<Record<TipoObjetoNgcIc, number>> = {
  galaxia: 8,
  nebulosa_emision: 20,
  nebulosa_planetaria: 2,
  nebulosa_reflexion: 15,
  remanente_supernova: 15,
  cumulo_abierto: 15,
  cumulo_globular: 10,
  nebulosa_oscura: 15,
};

function normalizarCategoriaMessier(
  tipo: TipoObjetoMessier
): Exclude<CategoriaObjetivoTelescopio, 'todos' | 'sistema_solar'> {
  if (tipo === 'Galaxia') return 'galaxias';
  if (tipo === 'Nebulosa' || tipo === 'RemanenteSupernova') return 'nebulosas';
  return 'cumulos';
}

function normalizarCategoriaNgcIc(
  tipo: TipoObjetoNgcIc
): Exclude<CategoriaObjetivoTelescopio, 'todos' | 'sistema_solar'> {
  if (tipo === 'galaxia') return 'galaxias';
  if (tipo === 'cumulo_abierto' || tipo === 'cumulo_globular') return 'cumulos';
  return 'nebulosas';
}

/**
 * Extrae el eje mayor en minutos de arco a partir de la cadena `tamanoArcmin`
 * del catálogo Messier (ej. `"178×63"` -> `178`, `"1.4×1.0"` -> `1.4`),
 * devolviendo `respaldoArcmin` si la cadena no contiene medidas válidas.
 */
export function extraerEjeMayorArcmin(tamanoArcmin: string, respaldoArcmin: number): number {
  const coincidencias = tamanoArcmin.match(/\d+(?:[.,]\d+)?/g);
  if (!coincidencias || coincidencias.length === 0) {
    return respaldoArcmin;
  }
  let mayor = 0;
  for (const parte of coincidencias) {
    const valor = Number(parte.replace(',', '.'));
    if (Number.isFinite(valor) && valor > mayor) {
      mayor = valor;
    }
  }
  return mayor > 0 ? mayor : respaldoArcmin;
}

function extraerDiametroAngularMessier(tamanoArcmin: string, tipo: TipoObjetoMessier): number {
  return extraerEjeMayorArcmin(tamanoArcmin, DIAMETRO_RESPALDO_POR_TIPO[tipo]);
}

let cacheCatalogoObjetivos: readonly ObjetivoReferenciaTelescopio[] | null = null;

/**
 * Generador SSOT y memoizado del catálogo completo de objetivos del Simulador de Telescopio:
 * Sistema Solar (Sol, Luna y 7 planetas), los 110 objetos Messier (`messier110.ts`)
 * y el catálogo NGC/IC curado (`ngcIcCurado.ts`) deduplicado respecto a Messier.
 */
export function obtenerCatalogoObjetivosTelescopio(): readonly ObjetivoReferenciaTelescopio[] {
  if (cacheCatalogoObjetivos) {
    return cacheCatalogoObjetivos;
  }

  const idsVistos = new Set<string>();
  const idsMessierCanonicos = new Set<string>();
  const equivalentesNgcMessier = new Set<string>();

  const sistemaSolar: ObjetivoReferenciaTelescopio[] = OBJETIVOS_SISTEMA_SOLAR_BASE.map((item) => {
    idsVistos.add(item.id.toUpperCase());
    const tieneFoto = Boolean(obtenerUrlFotografiaAstro(item.id));
    const diametroArcmin = DIAMETROS_SISTEMA_SOLAR_ARCMIN[item.id] ?? 1;
    const tipoObjetoCatalogo =
      item.id === 'Sun' ? 'estrella' : item.id === 'Moon' ? 'luna' : 'planeta';
    return {
      id: item.id,
      nombre: item.nombre,
      subtitulo: item.subtitulo,
      categoria: 'sistema_solar',
      diametroArcmin,
      magnitud: item.magnitud,
      astroId: tieneFoto ? item.id : undefined,
      origenCatalogo: 'sistema_solar',
      magnitudAparente: item.magnitud,
      ejeMayorArcmin: diametroArcmin,
      tipoObjetoCatalogo,
    };
  });

  const messier: ObjetivoReferenciaTelescopio[] = CATALOGO_MESSIER.map((obj) => {
    idsVistos.add(obj.id.toUpperCase());
    const idMessierNorm = normalizarIdMessier(obj.id);
    if (idMessierNorm) {
      idsMessierCanonicos.add(idMessierNorm);
    }
    const idNgcExacto = normalizarIdNgcIc(obj.nombreNGC);
    if (idNgcExacto) {
      equivalentesNgcMessier.add(idNgcExacto);
    }
    for (const idNgcExtraido of extraerIdsNgcIcDeTexto(obj.nombreNGC)) {
      equivalentesNgcMessier.add(idNgcExtraido);
    }

    const tieneFoto = Boolean(obtenerUrlFotografiaAstro(obj.id));
    const diametroArcmin = extraerDiametroAngularMessier(obj.tamanoArcmin, obj.tipo);
    const nombre = obj.nombreComun
      ? `${obj.id} · ${obj.nombreComun}`
      : `${obj.id} · ${obj.nombreNGC}`;
    return {
      id: obj.id,
      nombre,
      subtitulo: `${ETIQUETA_TIPO_MESSIER[obj.tipo]} · ${obj.nombreNGC} · ${obj.tamanoArcmin}'`,
      categoria: normalizarCategoriaMessier(obj.tipo),
      diametroArcmin,
      magnitud: obj.magnitud,
      astroId: tieneFoto ? obj.id : undefined,
      origenCatalogo: 'messier',
      codigoConstelacion: obj.constelacionIAU,
      magnitudAparente: Number.isFinite(obj.magnitud) ? obj.magnitud : null,
      ejeMayorArcmin: diametroArcmin,
      tipoObjetoCatalogo: obj.tipo,
    };
  });

  const ngcIc: ObjetivoReferenciaTelescopio[] = [];
  for (const obj of CATALOGO_NGC_IC_CURADO) {
    const idClave = obj.id.toUpperCase();
    if (idsVistos.has(idClave)) continue;

    const posibleMessierId = normalizarIdMessier(obj.id) ?? normalizarIdMessier(obj.designacion);
    if (posibleMessierId && idsMessierCanonicos.has(posibleMessierId)) continue;

    const idNgcCanonico = normalizarIdNgcIc(obj.designacion) ?? normalizarIdNgcIc(obj.id);
    if (idNgcCanonico && equivalentesNgcMessier.has(idNgcCanonico)) continue;

    idsVistos.add(idClave);

    const diametroArcmin = extraerEjeMayorArcmin(
      obj.tamanoArcmin,
      DIAMETRO_RESPALDO_NGC_IC_POR_TIPO[obj.tipo]
    );
    const astroIdFoto = obtenerUrlFotografiaAstro(obj.id)
      ? obj.id
      : obtenerUrlFotografiaAstro(obj.designacion)
        ? obj.designacion
        : undefined;
    const magnitudValida = Number.isFinite(obj.magnitud) ? obj.magnitud : null;
    const nombre = obj.nombreComun
      ? `${obj.designacion} · ${obj.nombreComun}`
      : obj.designacion;

    ngcIc.push({
      id: obj.id,
      nombre,
      subtitulo: `${ETIQUETA_TIPO_NGC_IC[obj.tipo]} · ${obj.constelacion} · ${obj.tamanoArcmin}`,
      categoria: normalizarCategoriaNgcIc(obj.tipo),
      diametroArcmin,
      magnitud: magnitudValida ?? undefined,
      astroId: astroIdFoto,
      origenCatalogo: 'ngc_ic',
      codigoConstelacion: obj.constelacion,
      magnitudAparente: magnitudValida,
      ejeMayorArcmin: diametroArcmin,
      tipoObjetoCatalogo: obj.tipo,
    });
  }

  cacheCatalogoObjetivos = [...sistemaSolar, ...messier, ...ngcIc];
  return cacheCatalogoObjetivos;
}

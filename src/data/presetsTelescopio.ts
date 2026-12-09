import { obtenerUrlFotografiaAstro } from './celestialDetails';
import { CATALOGO_MESSIER } from './messier110';
import type {
  CategoriaObjetivoTelescopio,
  ConfiguracionTelescopio,
  MultiplicadorBarlow,
  ObjetivoReferenciaTelescopio,
  TipoObjetoMessier,
} from '../types/astronomy';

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

export interface ObjetivoReferenciaRapida {
  id: string;
  etiqueta: string;
  categoria: 'cuerpo' | 'messier';
}

export const OBJETIVOS_REFERENCIA_RAPIDA: readonly ObjetivoReferenciaRapida[] = [
  { id: 'Moon', etiqueta: 'Luna', categoria: 'cuerpo' },
  { id: 'Jupiter', etiqueta: 'Júpiter', categoria: 'cuerpo' },
  { id: 'Saturn', etiqueta: 'Saturno', categoria: 'cuerpo' },
  { id: 'M42', etiqueta: 'M42', categoria: 'messier' },
  { id: 'M31', etiqueta: 'M31', categoria: 'messier' },
  { id: 'M45', etiqueta: 'M45', categoria: 'messier' },
  { id: 'M13', etiqueta: 'M13', categoria: 'messier' },
  { id: 'M57', etiqueta: 'M57', categoria: 'messier' },
];

const OBJETIVOS_SISTEMA_SOLAR_BASE: readonly {
  id: string;
  nombre: string;
  subtitulo: string;
  magnitud: number;
}[] = [
  {
    id: 'Sun',
    nombre: 'Sol',
    subtitulo: 'Estrella · Requiere filtro solar homologado',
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

function normalizarCategoriaMessier(
  tipo: TipoObjetoMessier
): Exclude<CategoriaObjetivoTelescopio, 'todos' | 'sistema_solar'> {
  if (tipo === 'Galaxia') return 'galaxias';
  if (tipo === 'Nebulosa' || tipo === 'RemanenteSupernova') return 'nebulosas';
  return 'cumulos';
}

function extraerDiametroAngularMessier(tamanoArcmin: string, tipo: TipoObjetoMessier): number {
  const coincidencias = tamanoArcmin.match(/\d+(?:[.,]\d+)?/g);
  if (!coincidencias || coincidencias.length === 0) {
    return DIAMETRO_RESPALDO_POR_TIPO[tipo];
  }
  let mayor = 0;
  for (const parte of coincidencias) {
    const valor = Number(parte.replace(',', '.'));
    if (Number.isFinite(valor) && valor > mayor) {
      mayor = valor;
    }
  }
  return mayor > 0 ? mayor : DIAMETRO_RESPALDO_POR_TIPO[tipo];
}

let cacheCatalogoObjetivos: readonly ObjetivoReferenciaTelescopio[] | null = null;

/**
 * Generador SSOT y memoizado del catálogo completo de objetivos del Simulador de Telescopio:
 * Sistema Solar (Sol, Luna y 7 planetas) + los 110 objetos del catálogo Messier (`messier110.ts`).
 */
export function obtenerCatalogoObjetivosTelescopio(): readonly ObjetivoReferenciaTelescopio[] {
  if (cacheCatalogoObjetivos) {
    return cacheCatalogoObjetivos;
  }

  const sistemaSolar: ObjetivoReferenciaTelescopio[] = OBJETIVOS_SISTEMA_SOLAR_BASE.map((item) => {
    const tieneFoto = Boolean(obtenerUrlFotografiaAstro(item.id));
    return {
      id: item.id,
      nombre: item.nombre,
      subtitulo: item.subtitulo,
      categoria: 'sistema_solar',
      diametroArcmin: DIAMETROS_SISTEMA_SOLAR_ARCMIN[item.id] ?? 1,
      magnitud: item.magnitud,
      astroId: tieneFoto ? item.id : undefined,
    };
  });

  const messier: ObjetivoReferenciaTelescopio[] = CATALOGO_MESSIER.map((obj) => {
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
    };
  });

  cacheCatalogoObjetivos = [...sistemaSolar, ...messier];
  return cacheCatalogoObjetivos;
}

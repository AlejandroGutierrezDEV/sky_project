import type {
  ConfiguracionTelescopio,
  MultiplicadorBarlow,
} from '../types/astronomy';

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

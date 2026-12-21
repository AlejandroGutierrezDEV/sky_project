import {
  MULTIPLICADORES_BARLOW,
  PRESETS_TELESCOPIOS,
} from './presetsTelescopio';
import type {
  CategoriaSensorAstrofoto,
  ConfiguracionOpticaAstrofoto,
  SensorAstrofotoPreset,
} from '../types/astronomy';

export const ETIQUETA_CATEGORIA_SENSOR: Readonly<Record<CategoriaSensorAstrofoto, string>> = {
  full_frame: 'Full Frame',
  apsc: 'APS-C',
  micro_4_3: 'Micro 4/3',
  astro_cmos: 'Astro CMOS',
  movil: 'Móvil',
};

/**
 * Catálogo SSOT de sensores fotográficos y astronómicos representativos.
 * Incluye cámaras Full Frame, APS-C, Micro 4/3, CMOS dedicados refrigerados/EAA y móvil.
 */
export const CATALOGO_SENSORES_ASTROFOTO: readonly SensorAstrofotoPreset[] = [
  {
    id: 'full-frame-36x24',
    nombre: 'Full Frame 36×24 mm (33 MP)',
    categoria: 'full_frame',
    anchoMm: 36.0,
    altoMm: 24.0,
    resolucionX: 7008,
    resolucionY: 4672,
    tamanoPixelUm: 5.14,
    factorRecorte: 1.0,
    esMonocromo: false,
    bitsProfundidad: 14,
    descripcionCorta: 'Gran campo y alto rango dinámico para paisaje nocturno y cielo profundo.',
  },
  {
    id: 'full-frame-24mp',
    nombre: 'Full Frame 36×24 mm (24 MP · 6 µm)',
    categoria: 'full_frame',
    anchoMm: 36.0,
    altoMm: 24.0,
    resolucionX: 6000,
    resolucionY: 4000,
    tamanoPixelUm: 6.0,
    factorRecorte: 1.0,
    esMonocromo: false,
    bitsProfundidad: 14,
    descripcionCorta: 'Píxel grande muy tolerante al ruido y excelente para Vía Láctea y nebulosas.',
  },
  {
    id: 'apsc-sony-nikon',
    nombre: 'APS-C 23,5×15,6 mm (Sony / Nikon)',
    categoria: 'apsc',
    anchoMm: 23.5,
    altoMm: 15.6,
    resolucionX: 6000,
    resolucionY: 4000,
    tamanoPixelUm: 3.92,
    factorRecorte: 1.5,
    esMonocromo: false,
    bitsProfundidad: 14,
    descripcionCorta: 'Equilibrio versátil entre campo amplio y alcance con refractores y teleobjetivos.',
  },
  {
    id: 'apsc-canon',
    nombre: 'APS-C 22,3×14,9 mm (Canon)',
    categoria: 'apsc',
    anchoMm: 22.3,
    altoMm: 14.9,
    resolucionX: 6000,
    resolucionY: 4000,
    tamanoPixelUm: 3.72,
    factorRecorte: 1.6,
    esMonocromo: false,
    bitsProfundidad: 14,
    descripcionCorta: 'Factor de recorte 1,6× habitual en DSLR/mirrorless de iniciación y gama media.',
  },
  {
    id: 'micro-4-3',
    nombre: 'Micro Cuatro Tercios 17,3×13,0 mm',
    categoria: 'micro_4_3',
    anchoMm: 17.3,
    altoMm: 13.0,
    resolucionX: 5184,
    resolucionY: 3888,
    tamanoPixelUm: 3.34,
    factorRecorte: 2.0,
    esMonocromo: false,
    bitsProfundidad: 12,
    descripcionCorta: 'Cuerpo compacto con recorte 2× ideal para galaxias medianas y Luna.',
  },
  {
    id: 'astro-imx533-color',
    nombre: 'Astro CMOS IMX533 Color (1" cuadrado)',
    categoria: 'astro_cmos',
    anchoMm: 11.31,
    altoMm: 11.31,
    resolucionX: 3008,
    resolucionY: 3008,
    tamanoPixelUm: 3.76,
    factorRecorte: 2.7,
    esMonocromo: false,
    bitsProfundidad: 14,
    descripcionCorta: 'Sensor cuadrado sin amp-glow, referencia en cielo profundo con 14 bits.',
  },
  {
    id: 'astro-imx533-mono',
    nombre: 'Astro CMOS IMX533 Mono (1" cuadrado)',
    categoria: 'astro_cmos',
    anchoMm: 11.31,
    altoMm: 11.31,
    resolucionX: 3008,
    resolucionY: 3008,
    tamanoPixelUm: 3.76,
    factorRecorte: 2.7,
    esMonocromo: true,
    bitsProfundidad: 14,
    descripcionCorta: 'Versión monocroma de alta eficiencia cuántica para banda estrecha Ha/OIII/SII.',
  },
  {
    id: 'astro-imx571-color',
    nombre: 'Astro CMOS IMX571 Color (APS-C 16 bits)',
    categoria: 'astro_cmos',
    anchoMm: 23.5,
    altoMm: 15.7,
    resolucionX: 6248,
    resolucionY: 4176,
    tamanoPixelUm: 3.76,
    factorRecorte: 1.53,
    esMonocromo: false,
    bitsProfundidad: 16,
    descripcionCorta: 'Cámara refrigerada APS-C de 16 bits con altísimo rango dinámico.',
  },
  {
    id: 'astro-imx571-mono',
    nombre: 'Astro CMOS IMX571 Mono (APS-C 16 bits)',
    categoria: 'astro_cmos',
    anchoMm: 23.5,
    altoMm: 15.7,
    resolucionX: 6248,
    resolucionY: 4176,
    tamanoPixelUm: 3.76,
    factorRecorte: 1.53,
    esMonocromo: true,
    bitsProfundidad: 16,
    descripcionCorta: 'Referencia monocroma APS-C de 16 bits para mosaicos y nebulosas débiles.',
  },
  {
    id: 'astro-imx585-eaa',
    nombre: 'Astro CMOS IMX585 (Planetaria / EAA)',
    categoria: 'astro_cmos',
    anchoMm: 11.13,
    altoMm: 6.26,
    resolucionX: 3840,
    resolucionY: 2160,
    tamanoPixelUm: 2.9,
    factorRecorte: 3.4,
    esMonocromo: false,
    bitsProfundidad: 12,
    descripcionCorta: 'Alta sensibilidad en infrarrojo cercano, excelente para planetaria, Luna y EAA.',
  },
  {
    id: 'movil-principal-1-13',
    nombre: 'Móvil principal 1/1,3" (12 MP binned)',
    categoria: 'movil',
    anchoMm: 9.8,
    altoMm: 7.3,
    resolucionX: 4000,
    resolucionY: 3000,
    tamanoPixelUm: 2.45,
    factorRecorte: 3.55,
    esMonocromo: false,
    bitsProfundidad: 12,
    descripcionCorta: 'Sensor móvil moderno en modo RAW 12 MP agrupado para trípode o afocal.',
  },
];

export interface OpcionOpticaAstrofoto {
  id: string;
  nombre: string;
  resumen: string;
  categoria: 'telescopio' | 'objetivo';
  distanciaFocalMm: number;
  aperturaMm: number;
  numeroFManual?: number;
}

/** Objetivos fotográficos compactos (no tubos de telescopio) para gran angular y teleobjetivo. */
const OBJETIVOS_FOTOGRAFICOS_BASE: readonly OpcionOpticaAstrofoto[] = [
  {
    id: 'objetivo-24-f28',
    nombre: 'Gran angular 24 mm f/2,8',
    resumen: 'Paisaje nocturno y Vía Láctea · f/2,8',
    categoria: 'objetivo',
    distanciaFocalMm: 24,
    aperturaMm: 8.6,
    numeroFManual: 2.8,
  },
  {
    id: 'objetivo-50-f2',
    nombre: 'Objetivo 50 mm f/2',
    resumen: 'Constelaciones y grandes campos · f/2',
    categoria: 'objetivo',
    distanciaFocalMm: 50,
    aperturaMm: 25,
    numeroFManual: 2.0,
  },
  {
    id: 'objetivo-135-f28',
    nombre: 'Teleobjetivo 135 mm f/2,8',
    resumen: 'Nebulosas extensas y mosaicos rápidos · f/2,8',
    categoria: 'objetivo',
    distanciaFocalMm: 135,
    aperturaMm: 48.2,
    numeroFManual: 2.8,
  },
  {
    id: 'objetivo-200-f4',
    nombre: 'Teleobjetivo 200 mm f/4',
    resumen: 'M31, M42 y grandes cúmulos · f/4',
    categoria: 'objetivo',
    distanciaFocalMm: 200,
    aperturaMm: 50,
    numeroFManual: 4.0,
  },
];

/**
 * Catálogo unificado de ópticas para el Estudio de Astrofotografía:
 * deriva todos los tubos ópticos directamente del SSOT `PRESETS_TELESCOPIOS`
 * (sin duplicarlos) y añade objetivos fotográficos de campo amplio.
 */
export const OPCIONES_OPTICA_ASTROFOTO: readonly OpcionOpticaAstrofoto[] = [
  ...PRESETS_TELESCOPIOS.map((preset): OpcionOpticaAstrofoto => ({
    id: preset.id,
    nombre: preset.nombre,
    resumen: preset.resumen,
    categoria: 'telescopio',
    distanciaFocalMm: preset.configuracion.focalTuboMm,
    aperturaMm: preset.configuracion.aperturaMm,
  })),
  ...OBJETIVOS_FOTOGRAFICOS_BASE,
];

export interface FactorFocalOpcion {
  valor: number;
  etiqueta: string;
  descripcion: string;
}

/** Factores focales: reductores habituales (< 1×) y multiplicadores derivados del SSOT `MULTIPLICADORES_BARLOW`. */
export const OPCIONES_FACTOR_FOCAL_ASTROFOTO: readonly FactorFocalOpcion[] = [
  { valor: 0.63, etiqueta: '0,63×', descripcion: 'Reductor/aplanador intenso' },
  { valor: 0.8, etiqueta: '0,8×', descripcion: 'Reductor/aplanador estándar' },
  ...MULTIPLICADORES_BARLOW.map((valor): FactorFocalOpcion => ({
    valor,
    etiqueta: valor === 1 ? '1,0×' : `${valor}×`,
    descripcion: valor === 1 ? 'Focal nativa sin accesorio' : `Lente Barlow ${valor}×`,
  })),
];

export const SENSOR_ASTROFOTO_POR_DEFECTO =
  CATALOGO_SENSORES_ASTROFOTO.find((s) => s.id === 'apsc-sony-nikon') ??
  CATALOGO_SENSORES_ASTROFOTO[0];

export const CONFIGURACION_OPTICA_A_DEFECTO: ConfiguracionOpticaAstrofoto = {
  id: 'equipo-a',
  etiqueta: 'Equipo A',
  sensorId: SENSOR_ASTROFOTO_POR_DEFECTO.id,
  tuboId: 'newton-130-650',
  distanciaFocalMm: 650,
  aperturaMm: 130,
  factorFocal: 1,
};

export const CONFIGURACION_OPTICA_B_DEFECTO: ConfiguracionOpticaAstrofoto = {
  id: 'equipo-b',
  etiqueta: 'Equipo B',
  sensorId: 'astro-imx533-color',
  tuboId: 'objetivo-135-f28',
  distanciaFocalMm: 135,
  aperturaMm: 48.2,
  factorFocal: 1,
  numeroFManual: 2.8,
};

export function obtenerSensorAstrofotoPorId(id: string): SensorAstrofotoPreset {
  const encontrado = CATALOGO_SENSORES_ASTROFOTO.find((s) => s.id === id);
  return encontrado ?? SENSOR_ASTROFOTO_POR_DEFECTO;
}

export function obtenerOpcionOpticaPorId(id: string): OpcionOpticaAstrofoto | null {
  return OPCIONES_OPTICA_ASTROFOTO.find((o) => o.id === id) ?? null;
}

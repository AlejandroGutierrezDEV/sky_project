import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  MaletinOpticoUsuario,
  ObjetivoPlanificado,
  PerfilHorizonteLocal,
  Ubicacion,
} from '../../../types/astronomy';
import * as descargaArchivo from '../../descargaArchivo';
import {
  MAX_ENTRADAS_CACHE_HOJA_CAMPO,
  OPCIONES_HOJA_CAMPO_POR_DEFECTO,
  construirDocumentoHojaCampo,
  construirNombreArchivoHojaCampo,
  descargarHojaCampoMarkdown,
  formatearHojaCampoMarkdown,
  limpiarCacheHojaCampo,
  seleccionarOcularRecomendadoHojaCampo,
} from '../hojaCampo';
import {
  MALETIN_OPTICO_VACIO,
  evaluarOcularDesdeMaletin,
} from '../maletinOptico';
import { PERFIL_HORIZONTE_DESPEJADO } from '../perfilHorizonte';

const UBICACION_MADRID: Ubicacion = {
  nombre: 'Observatorio Madrid',
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  timezone: 'Europe/Madrid',
  bortle: 4,
};

const OBJETIVO_M42: ObjetivoPlanificado = {
  id: 'M42',
  codigo: 'M42',
  nombre: 'Nebulosa de Orión',
  categoria: 'messier',
  constelacion: 'Orión',
  raHoras: 5.5881,
  decGrados: -5.3911,
  magnitud: 4.0,
  horaCulminacion: new Date('2026-01-15T22:30:00Z'),
  altitudMaximaGrados: 44.2,
  estadoVisibilidad: 'optimo_noche',
  etiquetaHoraria: '23:30 (Alt. máx 44°)',
  observado: false,
  notas: 'Usar filtro UHC | probar 15 mm\nVer Trapecio',
};

const OBJETIVO_M31: ObjetivoPlanificado = {
  id: 'M31',
  codigo: 'M31',
  nombre: 'Galaxia de Andrómeda',
  categoria: 'messier',
  constelacion: 'Andrómeda',
  raHoras: 0.7122,
  decGrados: 41.2689,
  magnitud: 3.4,
  horaCulminacion: new Date('2026-01-15T18:10:00Z'),
  altitudMaximaGrados: 89.0,
  estadoVisibilidad: 'optimo_noche',
  etiquetaHoraria: '19:10 (Alt. máx 89°)',
  observado: false,
};

const OBJETIVO_SIRIO: ObjetivoPlanificado = {
  id: 'Sirius',
  codigo: 'Sirius',
  nombre: 'Sirio',
  categoria: 'estrella',
  constelacion: 'Can Mayor',
  raHoras: 6.7525,
  decGrados: -16.7161,
  magnitud: -1.46,
  horaCulminacion: new Date('2026-01-15T23:40:00Z'),
  altitudMaximaGrados: 32.8,
  estadoVisibilidad: 'optimo_noche',
  etiquetaHoraria: '00:40 (Alt. máx 33°)',
  observado: false,
};

const MALETIN_PRUEBA: MaletinOpticoUsuario = {
  version: 1,
  telescopios: [
    {
      id: 'tel-dobson',
      nombre: 'Dobson 200/1200',
      aperturaMm: 200,
      focalMm: 1200,
    },
  ],
  oculares: [
    {
      id: 'oc-32',
      nombre: 'Plössl 32 mm',
      focalMm: 32,
      campoAparenteGrados: 52,
    },
    {
      id: 'oc-15',
      nombre: 'Gran angular 15 mm',
      focalMm: 15,
      campoAparenteGrados: 68,
    },
    {
      id: 'oc-4',
      nombre: 'Planetario 4 mm',
      focalMm: 4,
      campoAparenteGrados: 58,
    },
  ],
  barlows: [
    {
      id: 'barlow-2x',
      nombre: 'Barlow 2× APO',
      factor: 2,
    },
  ],
  camaras: [],
  telescopioActivoId: 'tel-dobson',
  ocularAId: 'oc-15',
  ocularBId: 'oc-32',
  barlowActivoId: null,
  camaraActivaId: null,
  actualizadoIso: '2026-01-15T18:00:00.000Z',
};

const HORIZONTE_BLOQUEO_TOTAL: PerfilHorizonteLocal = {
  idPreset: 'personalizado',
  puntos: [
    { acimutGrados: 0, altitudGrados: 70 },
    { acimutGrados: 45, altitudGrados: 70 },
    { acimutGrados: 90, altitudGrados: 70 },
    { acimutGrados: 135, altitudGrados: 70 },
    { acimutGrados: 180, altitudGrados: 70 },
    { acimutGrados: 225, altitudGrados: 70 },
    { acimutGrados: 270, altitudGrados: 70 },
    { acimutGrados: 315, altitudGrados: 70 },
  ],
};

const HORIZONTE_PARCIAL_SUR: PerfilHorizonteLocal = {
  idPreset: 'personalizado',
  puntos: [
    { acimutGrados: 0, altitudGrados: 5 },
    { acimutGrados: 45, altitudGrados: 5 },
    { acimutGrados: 90, altitudGrados: 25 },
    { acimutGrados: 135, altitudGrados: 30 },
    { acimutGrados: 180, altitudGrados: 15 },
    { acimutGrados: 225, altitudGrados: 30 },
    { acimutGrados: 270, altitudGrados: 25 },
    { acimutGrados: 315, altitudGrados: 5 },
  ],
};

afterEach(() => {
  limpiarCacheHojaCampo();
  vi.restoreAllMocks();
});

describe('hojaCampo — motor puro y exportador Markdown', () => {
  it('mantiene retrocompatibilidad con perfilHorizonte omitido y maletín vacío sin NaN', () => {
    const doc = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      maletinOptico: MALETIN_OPTICO_VACIO,
    });

    expect(doc.marcaVisible).toBe('ConSidera Astro');
    expect(doc.entorno.horizonteEsDespejado).toBe(true);
    expect(doc.entorno.firmaPerfilHorizonte).toBe('despejado');
    expect(doc.entorno.resumenEquipoActivo).toBeNull();
    expect(Number.isFinite(doc.entorno.nelmEstimada)).toBe(true);
    expect(Number.isFinite(doc.entorno.iluminacionLunarPorcentaje)).toBe(true);
    expect(doc.objetivos).toHaveLength(1);
    expect(doc.objetivos[0].recomendacionOcular).toBeNull();
    expect(doc.objetivos[0].altitudHorizonteEnCulminacionGrados).toBe(0);
    expect(doc.objetivos[0].miniCurva.length).toBeGreaterThan(0);
    expect(doc.objetivos[0].resumenStarHopping).toBeTruthy();
  });

  it('detecta objetivos ocultos y parcialmente obstruidos por el perfil de horizonte local', () => {
    const docOculto = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: HORIZONTE_BLOQUEO_TOTAL,
    });

    expect(docOculto.entorno.horizonteEsDespejado).toBe(false);
    expect(docOculto.objetivos[0].estadoVisibilidad).toBe('oculta_horizonte');
    expect(docOculto.totalObjetivosOcultosHorizonte).toBe(1);
    expect(docOculto.objetivos[0].altitudHorizonteEnCulminacionGrados).toBe(70);

    const docParcial = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: HORIZONTE_PARCIAL_SUR,
    });

    expect(docParcial.objetivos[0].estadoVisibilidad).toBe('parcial_horizonte');
    expect(docParcial.totalObjetivosOcultosHorizonte).toBe(0);
  });

  it('selecciona ocular recomendado delegando en opticaTelescopio/maletinOptico sin Barlow fantasma', () => {
    // M42 tiene ~65 arcmin -> 1.08°; con Dobson 200/1200:
    // oc-32 (37.5x, FOV 1.39° -> 1.28x tamaño, dentro de [1.25x, 4x])
    // oc-15 (80x, FOV 0.85° -> recorta)
    const recM42 = seleccionarOcularRecomendadoHojaCampo(MALETIN_PRUEBA, 65);
    expect(recM42).not.toBeNull();
    expect(recM42?.idOcular).toBe('oc-32');
    expect(recM42?.factorBarlow).toBeNull();

    const evalEsperada = evaluarOcularDesdeMaletin(
      MALETIN_PRUEBA.telescopios[0],
      MALETIN_PRUEBA.oculares[0],
      null,
      65
    );
    expect(recM42?.aumentos).toBeCloseTo(evalEsperada.metricas.aumentos, 1);
    expect(recM42?.pupilaSalidaMm).toBeCloseTo(evalEsperada.metricas.pupilaSalidaMm, 2);
    expect(recM42?.campoRealGrados).toBeCloseTo(evalEsperada.metricas.campoRealGrados, 2);

    // Sin tamaño angular conocido -> usa ocularAId
    const recEstrella = seleccionarOcularRecomendadoHojaCampo(MALETIN_PRUEBA, null);
    expect(recEstrella?.idOcular).toBe('oc-15');
    expect(recEstrella?.motivo).toBe('Ocular principal del maletín');

    // Barlow huérfano no debe aplicar multiplicación fantasma
    const maletinBarlowHuerfano: MaletinOpticoUsuario = {
      ...MALETIN_PRUEBA,
      barlowActivoId: 'barlow-inexistente',
    };
    const recSinFantasma = seleccionarOcularRecomendadoHojaCampo(maletinBarlowHuerfano, 65);
    expect(recSinFantasma?.factorBarlow).toBeNull();
    expect(recSinFantasma?.aumentos).toBeCloseTo(evalEsperada.metricas.aumentos, 1);
  });

  it('reutiliza la caché LRU e invalida al cambiar claveDiaCivil, perfilHorizonte o maletín', () => {
    const doc1 = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
      maletinOptico: MALETIN_PRUEBA,
    });

    const doc1Cacheado = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
      maletinOptico: MALETIN_PRUEBA,
    });
    expect(doc1Cacheado).toBe(doc1);

    const docOtroDia = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-16',
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
      maletinOptico: MALETIN_PRUEBA,
    });
    expect(docOtroDia).not.toBe(doc1);
    expect(docOtroDia.generadoClaveDiaCivil).toBe('2026-01-16');

    const docOtroHorizonte = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: HORIZONTE_PARCIAL_SUR,
      maletinOptico: MALETIN_PRUEBA,
    });
    expect(docOtroHorizonte).not.toBe(doc1);

    const docOtroMaletin = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
      maletinOptico: MALETIN_OPTICO_VACIO,
    });
    expect(docOtroMaletin).not.toBe(doc1);

    // Llena la caché por encima del límite (8) para verificar evicción LRU sin crecimiento ilimitado
    for (let i = 0; i < MAX_ENTRADAS_CACHE_HOJA_CAMPO + 2; i += 1) {
      construirDocumentoHojaCampo({
        objetivos: [OBJETIVO_M31],
        ubicacion: UBICACION_MADRID,
        claveDiaCivil: `2026-02-${String(i + 1).padStart(2, '0')}`,
      });
    }
    const docReconstruido = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
      maletinOptico: MALETIN_PRUEBA,
    });
    expect(docReconstruido).not.toBe(doc1);
  });

  it('escapa pipes y saltos de línea en Markdown y delega descarga en descargaArchivo.ts', () => {
    const doc = construirDocumentoHojaCampo({
      objetivos: [OBJETIVO_M42, OBJETIVO_SIRIO],
      ubicacion: {
        ...UBICACION_MADRID,
        nombre: 'Mirador | Norte\nAlto',
      },
      claveDiaCivil: '2026-01-15',
      maletinOptico: MALETIN_PRUEBA,
      opciones: OPCIONES_HOJA_CAMPO_POR_DEFECTO,
    });

    const md = formatearHojaCampoMarkdown(doc, OPCIONES_HOJA_CAMPO_POR_DEFECTO);
    expect(md).toContain('# Hoja de Campo Nocturna — ConSidera Astro');
    expect(md).toContain('Mirador \\| Norte Alto');
    expect(md).toContain('Usar filtro UHC \\| probar 15 mm Ver Trapecio');
    expect(md).toContain('## Registro manuscrito en campo');
    expect(construirNombreArchivoHojaCampo('2026-01-15')).toBe(
      'considera-astro-hoja-campo-2026-01-15.md'
    );

    const espiaDescarga = vi
      .spyOn(descargaArchivo, 'descargarArchivoTextoLocal')
      .mockReturnValue(true);

    const ok = descargarHojaCampoMarkdown(doc, OPCIONES_HOJA_CAMPO_POR_DEFECTO);
    expect(ok).toBe(true);
    expect(espiaDescarga).toHaveBeenCalledTimes(1);
    expect(espiaDescarga).toHaveBeenCalledWith(
      expect.stringContaining('ConSidera Astro'),
      'considera-astro-hoja-campo-2026-01-15.md',
      'text/markdown;charset=utf-8'
    );
  });

  it('genera una plantilla manuscrita limpia de 8 filas cuando el plan está vacío y filasExtra es 0', () => {
    const docVacio = construirDocumentoHojaCampo({
      objetivos: [],
      ubicacion: UBICACION_MADRID,
      claveDiaCivil: '2026-01-15',
      opciones: { filasManuscritasExtra: 0 },
    });

    expect(docVacio.objetivos).toHaveLength(0);
    expect(docVacio.filasManuscritasExtra).toBe(8);

    const md = formatearHojaCampoMarkdown(docVacio, { filasManuscritasExtra: 0 });
    expect(md).toContain('plantilla de registro manuscrito en blanco');
    const filasVacias = md.match(/^\| {2}\| {2}\| {2}\| {2}\| {2}\|$/gm) ?? [];
    expect(filasVacias).toHaveLength(8);
  });
});

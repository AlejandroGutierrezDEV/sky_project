import { describe, expect, it } from 'vitest';
import type {
  BarlowMaletin,
  CamaraMaletin,
  MaletinOpticoUsuario,
  OcularMaletin,
  TelescopioMaletin,
} from '../../../types/astronomy';
import {
  MALETIN_OPTICO_VACIO,
  MAX_BARLOWS_MALETIN,
  MAX_CAMARAS_MALETIN,
  MAX_LONGITUD_NOMBRE_EQUIPO,
  MAX_LONGITUD_NOTAS_EQUIPO,
  MAX_OCULARES_MALETIN,
  MAX_TELESCOPIOS_MALETIN,
  agregarBarlow,
  agregarCamara,
  agregarOcular,
  agregarTelescopio,
  construirResumenTrenOpticoActivo,
  crearCamaraDesdeSensor,
  crearOcularDesdePreset,
  crearTelescopioDesdePreset,
  eliminarBarlow,
  eliminarCamara,
  eliminarOcular,
  eliminarTelescopio,
  esMaletinVacio,
  evaluarOcularDesdeMaletin,
  fusionarMaletinesOpticos,
  intercambiarOcularesActivos,
  normalizarMaletinOptico,
  seleccionarEquipoActivo,
  validarBarlowMaletin,
  validarCamaraMaletin,
  validarOcularMaletin,
  validarTelescopioMaletin,
} from '../maletinOptico';
import { calcularMetricasOpticas } from '../opticaTelescopio';

describe('maletinOptico — motor puro SSOT', () => {
  it('valida rangos límite y rechaza NaN, Infinity, nombres vacíos y longitudes excesivas', () => {
    expect(
      validarTelescopioMaletin({ nombre: 'Newton 200/1000', aperturaMm: 20, focalMm: 100 }).valido
    ).toBe(true);
    expect(
      validarTelescopioMaletin({ nombre: 'Gigante', aperturaMm: 1000, focalMm: 10000 }).valido
    ).toBe(true);

    expect(
      validarTelescopioMaletin({ nombre: '   ', aperturaMm: 200, focalMm: 1000 }).valido
    ).toBe(false);
    expect(
      validarTelescopioMaletin({
        nombre: 'a'.repeat(MAX_LONGITUD_NOMBRE_EQUIPO + 1),
        aperturaMm: 200,
        focalMm: 1000,
      }).valido
    ).toBe(false);
    expect(
      validarTelescopioMaletin({
        nombre: 'Newton',
        aperturaMm: Number.NaN,
        focalMm: Number.POSITIVE_INFINITY,
        notas: 'x'.repeat(MAX_LONGITUD_NOTAS_EQUIPO + 1),
      }).errores.length
    ).toBeGreaterThanOrEqual(3);

    expect(
      validarOcularMaletin({ nombre: '10 mm', focalMm: 1, campoAparenteGrados: 20 }).valido
    ).toBe(true);
    expect(
      validarOcularMaletin({ nombre: '10 mm', focalMm: 0.5, campoAparenteGrados: 150 }).valido
    ).toBe(false);

    expect(validarBarlowMaletin({ nombre: 'Barlow 2×', factor: 1.1 }).valido).toBe(true);
    expect(validarBarlowMaletin({ nombre: 'Barlow 1×', factor: 1.0 }).valido).toBe(false);
    expect(validarBarlowMaletin({ nombre: 'Barlow 6×', factor: 6 }).valido).toBe(false);

    expect(
      validarCamaraMaletin({
        nombre: 'IMX533',
        anchoSensorMm: 11.31,
        altoSensorMm: 11.31,
        tamanoPixelUm: 3.76,
      }).valido
    ).toBe(true);
    expect(
      validarCamaraMaletin({
        nombre: 'Sensor inválido',
        anchoSensorMm: 0,
        altoSensorMm: 90,
        tamanoPixelUm: Number.NaN,
      }).valido
    ).toBe(false);
  });

  it('normaliza defensivamente entradas corruptas, deduplica por id y respeta los topes 12/24/8/12', () => {
    expect(normalizarMaletinOptico(null)).toEqual(MALETIN_OPTICO_VACIO);
    expect(normalizarMaletinOptico('corrupto')).toEqual(MALETIN_OPTICO_VACIO);
    expect(esMaletinVacio(MALETIN_OPTICO_VACIO)).toBe(true);

    const telescopiosExcedidos: TelescopioMaletin[] = Array.from({ length: 16 }, (_, i) => ({
      id: i < 2 ? 'dup-t' : `t-${i}`,
      nombre: `Tubo ${i}`,
      aperturaMm: 150,
      focalMm: 750,
    }));
    const ocularesExcedidos: OcularMaletin[] = Array.from({ length: 30 }, (_, i) => ({
      id: `o-${i}`,
      nombre: `Ocular ${i}`,
      focalMm: 10,
      campoAparenteGrados: 68,
    }));
    const barlowsExcedidos: BarlowMaletin[] = Array.from({ length: 12 }, (_, i) => ({
      id: `b-${i}`,
      nombre: `Barlow ${i}`,
      factor: 2,
    }));
    const camarasExcedidas: CamaraMaletin[] = Array.from({ length: 15 }, (_, i) => ({
      id: `c-${i}`,
      nombre: `Cámara ${i}`,
      anchoSensorMm: 11.3,
      altoSensorMm: 11.3,
      tamanoPixelUm: 3.76,
    }));

    const normalizado = normalizarMaletinOptico({
      version: 1,
      telescopios: [...telescopiosExcedidos, { id: 'bad', nombre: '', aperturaMm: -5 }],
      oculares: ocularesExcedidos,
      barlows: barlowsExcedidos,
      camaras: camarasExcedidas,
      telescopioActivoId: 'inexistente',
      ocularAId: 'inexistente',
      ocularBId: 'inexistente',
      barlowActivoId: 'inexistente',
      camaraActivaId: 'inexistente',
    });

    expect(normalizado.telescopios).toHaveLength(MAX_TELESCOPIOS_MALETIN);
    expect(normalizado.oculares).toHaveLength(MAX_OCULARES_MALETIN);
    expect(normalizado.barlows).toHaveLength(MAX_BARLOWS_MALETIN);
    expect(normalizado.camaras).toHaveLength(MAX_CAMARAS_MALETIN);
    // Punteros saneados: nunca apuntan a IDs inexistentes
    expect(normalizado.telescopioActivoId).toBe(normalizado.telescopios[0].id);
    expect(normalizado.ocularAId).toBe(normalizado.oculares[0].id);
    expect(normalizado.ocularBId).toBeNull();
    expect(normalizado.barlowActivoId).toBeNull();
    expect(normalizado.camaraActivaId).toBe(normalizado.camaras[0].id);
  });

  it('reasigna limpiamente IDs activos al eliminar telescopio, ocular A/B, Barlow (vuelve a null) o cámara', () => {
    let estado: MaletinOpticoUsuario = MALETIN_OPTICO_VACIO;
    estado = agregarTelescopio(estado, { id: 't1', nombre: 'T1', aperturaMm: 130, focalMm: 650 }).maletin;
    estado = agregarTelescopio(estado, { id: 't2', nombre: 'T2', aperturaMm: 200, focalMm: 1000 }).maletin;
    estado = agregarOcular(estado, { id: 'o1', nombre: '25 mm', focalMm: 25, campoAparenteGrados: 52 }).maletin;
    estado = agregarOcular(estado, { id: 'o2', nombre: '10 mm', focalMm: 10, campoAparenteGrados: 68 }).maletin;
    estado = agregarBarlow(estado, { id: 'b1', nombre: 'Barlow 2×', factor: 2 }).maletin;
    estado = agregarBarlow(estado, { id: 'b2', nombre: 'Barlow 3×', factor: 3 }).maletin;
    estado = agregarCamara(estado, {
      id: 'c1',
      nombre: 'IMX533',
      anchoSensorMm: 11.3,
      altoSensorMm: 11.3,
      tamanoPixelUm: 3.76,
    }).maletin;

    estado = seleccionarEquipoActivo(estado, 'barlow', 'b1');
    expect(estado.barlowActivoId).toBe('b1');

    // Al eliminar el Barlow activo, vuelve a null incluso si quedan otros Barlows
    estado = eliminarBarlow(estado, 'b1');
    expect(estado.barlowActivoId).toBeNull();

    // Al eliminar el telescopio activo t1, selecciona t2; al eliminar t2, vuelve a null
    estado = eliminarTelescopio(estado, 't1');
    expect(estado.telescopioActivoId).toBe('t2');
    estado = eliminarTelescopio(estado, 't2');
    expect(estado.telescopioActivoId).toBeNull();

    // Al eliminar ocular A (o1), reasigna a o2; al eliminar o2, ambos quedan null
    estado = eliminarOcular(estado, 'o1');
    expect(estado.ocularAId).toBe('o2');
    expect(estado.ocularBId).toBe('o2');
    estado = eliminarOcular(estado, 'o2');
    expect(estado.ocularAId).toBeNull();
    expect(estado.ocularBId).toBeNull();

    // Al eliminar última cámara, vuelve a null
    estado = eliminarCamara(estado, 'c1');
    expect(estado.camaraActivaId).toBeNull();
  });

  it('mantiene coherencia exacta de evaluarOcularDesdeMaletin con opticaTelescopio.ts', () => {
    const tubo: TelescopioMaletin = {
      id: 't-newton',
      nombre: 'Newton 200/1000',
      aperturaMm: 200,
      focalMm: 1000,
    };
    const ocular: OcularMaletin = {
      id: 'o-10',
      nombre: 'Ocular 10 mm 68°',
      focalMm: 10,
      campoAparenteGrados: 68,
    };
    const barlow: BarlowMaletin = {
      id: 'b-2x',
      nombre: 'Barlow 2×',
      factor: 2,
    };

    const evalMaletin = evaluarOcularDesdeMaletin(tubo, ocular, barlow, 31);
    const directas = calcularMetricasOpticas({
      aperturaMm: 200,
      focalTuboMm: 1000,
      focalOcularMm: 10,
      fovAparenteGrados: 68,
      barlow: 2,
    });

    expect(evalMaletin.focalEfectivaMm).toBe(2000);
    expect(evalMaletin.metricas.aumentos).toBeCloseTo(directas.aumentos, 6);
    expect(evalMaletin.metricas.pupilaSalidaMm).toBeCloseTo(directas.pupilaSalidaMm, 6);
    expect(evalMaletin.metricas.campoRealGrados).toBeCloseTo(directas.campoRealGrados, 6);
    expect(evalMaletin.comparativa?.coberturaAstroPct).toBeGreaterThan(0);
  });

  it('genera etiquetas deterministas para Cuaderno e intercambia Ocular A y B atómicamente', () => {
    let estado = MALETIN_OPTICO_VACIO;
    estado = agregarTelescopio(estado, {
      id: 't1',
      nombre: 'Newton 200/1000',
      aperturaMm: 200,
      focalMm: 1000,
    }).maletin;
    estado = agregarOcular(estado, {
      id: 'o1',
      nombre: 'Ocular 10 mm',
      focalMm: 10,
      campoAparenteGrados: 68,
    }).maletin;
    estado = agregarOcular(estado, {
      id: 'o2',
      nombre: 'Ocular 25 mm',
      focalMm: 25,
      campoAparenteGrados: 52,
    }).maletin;
    estado = agregarBarlow(estado, {
      id: 'b1',
      nombre: 'Barlow 2×',
      factor: 2,
    }).maletin;
    estado = seleccionarEquipoActivo(estado, 'barlow', 'b1');
    estado = agregarCamara(estado, {
      id: 'c1',
      nombre: 'IMX533',
      anchoSensorMm: 11.3,
      altoSensorMm: 11.3,
      tamanoPixelUm: 3.76,
    }).maletin;

    const resumen = construirResumenTrenOpticoActivo(estado);
    expect(resumen.focalEfectivaMm).toBe(2000);
    expect(resumen.relacionFocalEfectiva).toBe(10);
    expect(resumen.etiquetaVisualCuaderno).toBe('Newton 200/1000 · Barlow 2× · Ocular 10 mm 68°');
    expect(resumen.etiquetaAstrofotoCuaderno).toBe(
      'Newton 200/1000 · Barlow 2× · IMX533 (11,3×11,3 mm, 3,76 µm)'
    );

    const intercambiado = intercambiarOcularesActivos(estado);
    expect(intercambiado.ocularAId).toBe('o2');
    expect(intercambiado.ocularBId).toBe('o1');
  });

  it('fusiona dos maletines deterministamente sin duplicados y crea piezas desde presets reales SSOT', () => {
    const presetTubo = crearTelescopioDesdePreset('newton-130-650');
    const presetOcular = crearOcularDesdePreset(25);
    const presetCamara = crearCamaraDesdeSensor('astro-imx533-color');

    expect(presetTubo?.aperturaMm).toBe(130);
    expect(presetOcular?.focalMm).toBe(25);
    expect(presetCamara?.tamanoPixelUm).toBe(3.76);

    let maletinA = MALETIN_OPTICO_VACIO;
    if (presetTubo) maletinA = agregarTelescopio(maletinA, { ...presetTubo, id: 't-comun' }).maletin;

    let maletinB = MALETIN_OPTICO_VACIO;
    if (presetTubo) maletinB = agregarTelescopio(maletinB, { ...presetTubo, id: 't-comun' }).maletin;
    maletinB = agregarTelescopio(maletinB, {
      id: 't-nuevo',
      nombre: 'APO 80/480',
      aperturaMm: 80,
      focalMm: 480,
    }).maletin;
    if (presetOcular) maletinB = agregarOcular(maletinB, { ...presetOcular, id: 'o-25' }).maletin;

    const fusionado = fusionarMaletinesOpticos(maletinA, maletinB);
    expect(fusionado.telescopios).toHaveLength(2);
    expect(fusionado.oculares).toHaveLength(1);
    expect(fusionado.telescopioActivoId).toBe('t-comun');
    expect(fusionado.ocularAId).toBe('o-25');
  });
});

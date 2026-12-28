import { afterEach, describe, expect, it } from 'vitest';
import type { PerfilHorizonteLocal } from '../../../types/astronomy';
import {
  ALTITUD_MAXIMA_HORIZONTE_GRADOS,
  PERFIL_HORIZONTE_DESPEJADO,
  PRESETS_HORIZONTE_LOCAL,
  SECTORES_HORIZONTE_CARDINALES,
  actualizarSectorHorizonte,
  calcularPorcentajeCieloObstruido,
  construirPerfilDesdePreset,
  esHorizonteDespejado,
  evaluarOcultacionHorizonte,
  generarFirmaPerfilHorizonte,
  interpolarAltitudHorizonte,
  limpiarCacheMuestrasHorizonte,
  normalizarAcimutGrados,
  normalizarPerfilHorizonte,
  obtenerMuestrasHorizonte,
  resumirPerfilHorizonte,
  rotarPerfilHorizonte,
} from '../perfilHorizonte';

describe('Motor puro perfilHorizonte (SSOT)', () => {
  afterEach(() => {
    limpiarCacheMuestrasHorizonte();
  });

  it('normalizarAcimutGrados acota cualquier ángulo finito a [0, 360), evita -0 y protege ante NaN/Infinity', () => {
    expect(normalizarAcimutGrados(0)).toBe(0);
    expect(Object.is(normalizarAcimutGrados(-0), -0)).toBe(false);
    expect(normalizarAcimutGrados(360)).toBe(0);
    expect(normalizarAcimutGrados(720)).toBe(0);
    expect(normalizarAcimutGrados(-45)).toBe(315);
    expect(normalizarAcimutGrados(405)).toBe(45);
    expect(normalizarAcimutGrados(-360)).toBe(0);
    expect(normalizarAcimutGrados(Number.NaN)).toBe(0);
    expect(normalizarAcimutGrados(Number.POSITIVE_INFINITY)).toBe(0);
    expect(normalizarAcimutGrados(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it('normalizarPerfilHorizonte valida defensivamente entradas corruptas, desordenadas, duplicadas y fuera de rango [0, 75]', () => {
    expect(normalizarPerfilHorizonte(null)).toEqual(PERFIL_HORIZONTE_DESPEJADO);
    expect(normalizarPerfilHorizonte(undefined)).toEqual(PERFIL_HORIZONTE_DESPEJADO);
    expect(normalizarPerfilHorizonte('corrupto')).toEqual(PERFIL_HORIZONTE_DESPEJADO);
    expect(normalizarPerfilHorizonte({ idPreset: 'personalizado', puntos: [] })).toEqual(
      PERFIL_HORIZONTE_DESPEJADO
    );

    const desordenado = normalizarPerfilHorizonte({
      idPreset: 'despejado',
      puntos: [
        { acimutGrados: 270, altitudGrados: 120 }, // clamped a 75
        { acimutGrados: -90, altitudGrados: 30 }, // mismo acimut 270 -> prevalece el último (30)
        { acimutGrados: 90, altitudGrados: -15 }, // clamped a 0
        { acimutGrados: 360, altitudGrados: 40 }, // normaliza a 0
        { acimutGrados: Number.NaN, altitudGrados: 50 }, // descartado
        null,
      ],
    });

    expect(desordenado.idPreset).toBe('personalizado');
    expect(desordenado.puntos).toEqual([
      { acimutGrados: 0, altitudGrados: 40 },
      { acimutGrados: 90, altitudGrados: 0 },
      { acimutGrados: 270, altitudGrados: 30 },
    ]);
    expect(
      desordenado.puntos.every(
        (p) =>
          p.acimutGrados >= 0 &&
          p.acimutGrados < 360 &&
          p.altitudGrados >= 0 &&
          p.altitudGrados <= ALTITUD_MAXIMA_HORIZONTE_GRADOS
      )
    ).toBe(true);
  });

  it('interpolarAltitudHorizonte maneja lista vacía, 1 punto y cruce circular por el Norte (330° -> 30°)', () => {
    expect(
      interpolarAltitudHorizonte(120, { idPreset: 'personalizado', puntos: [] })
    ).toBe(0);

    const unPunto: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [{ acimutGrados: 180, altitudGrados: 25 }],
    };
    expect(interpolarAltitudHorizonte(0, unPunto)).toBe(25);
    expect(interpolarAltitudHorizonte(270, unPunto)).toBe(25);

    const cruceNorte: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [
        { acimutGrados: 30, altitudGrados: 40 },
        { acimutGrados: 180, altitudGrados: 10 },
        { acimutGrados: 330, altitudGrados: 20 },
      ],
    };

    // Punto medio exacto en 0° entre (330°, 20°) y (30°, 40°) -> 30°
    expect(interpolarAltitudHorizonte(0, cruceNorte)).toBeCloseTo(30, 6);
    expect(interpolarAltitudHorizonte(360, cruceNorte)).toBeCloseTo(30, 6);
    // Cuarto del tramo (345°) -> 25°
    expect(interpolarAltitudHorizonte(345, cruceNorte)).toBeCloseTo(25, 6);
    // Tres cuartos del tramo (15°) -> 35°
    expect(interpolarAltitudHorizonte(15, cruceNorte)).toBeCloseTo(35, 6);
    // Tramo intermedio normal: 105° es punto medio entre (30°, 40°) y (180°, 10°) -> 25°
    expect(interpolarAltitudHorizonte(105, cruceNorte)).toBeCloseTo(25, 6);
  });

  it('evaluarOcultacionHorizonte respeta la frontera exacta alt === h (visible, margen 0)', () => {
    const perfil: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [{ acimutGrados: 180, altitudGrados: 30 }],
    };

    const frontera = evaluarOcultacionHorizonte(180, 30, perfil);
    expect(frontera.oculto).toBe(false);
    expect(frontera.margenGrados).toBe(0);
    expect(frontera.altitudHorizonteGrados).toBe(30);

    const oculto = evaluarOcultacionHorizonte(180, 29.5, perfil);
    expect(oculto.oculto).toBe(true);
    expect(oculto.margenGrados).toBeCloseTo(-0.5, 6);

    const despejado = evaluarOcultacionHorizonte(180, 35, perfil);
    expect(despejado.oculto).toBe(false);
    expect(despejado.margenGrados).toBe(5);
  });

  it('resumirPerfilHorizonte calcula ángulo sólido sin NaN, firma estable y detecta despejado', () => {
    const resumenDespejado = resumirPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO);
    expect(resumenDespejado.esDespejado).toBe(true);
    expect(resumenDespejado.firma).toBe('despejado');
    expect(resumenDespejado.porcentajeCieloObstruido).toBe(0);
    expect(resumenDespejado.altitudMaximaGrados).toBe(0);

    // Horizonte uniforme a 30° -> sin(30°) = 0.5 -> 50% exacto del ángulo sólido del hemisferio
    const uniforme30: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [{ acimutGrados: 0, altitudGrados: 30 }],
    };
    const porcentaje30 = calcularPorcentajeCieloObstruido(uniforme30);
    expect(porcentaje30).toBeCloseTo(50, 1);

    const resumen30 = resumirPerfilHorizonte(uniforme30);
    expect(resumen30.esDespejado).toBe(false);
    expect(resumen30.altitudMinimaGrados).toBe(30);
    expect(resumen30.altitudMaximaGrados).toBe(30);
    expect(resumen30.altitudMediaGrados).toBe(30);
    expect(resumen30.porcentajeCieloObstruido).toBeCloseTo(50, 1);
    expect(generarFirmaPerfilHorizonte(uniforme30)).toBe('0:30');
  });

  it('rotarPerfilHorizonte y actualizarSectorHorizonte mantienen orden ascendente y coherencia circular', () => {
    const balcon = construirPerfilDesdePreset('urbano_balcon');
    const altNorteOriginal = interpolarAltitudHorizonte(0, balcon);

    const rotadoMas45 = rotarPerfilHorizonte(balcon, 45);
    expect(rotadoMas45.idPreset).toBe('personalizado');
    expect(interpolarAltitudHorizonte(45, rotadoMas45)).toBe(altNorteOriginal);

    const vueltaOrigen = rotarPerfilHorizonte(rotadoMas45, -45);
    expect(interpolarAltitudHorizonte(0, vueltaOrigen)).toBe(altNorteOriginal);

    const actualizado = actualizarSectorHorizonte(PERFIL_HORIZONTE_DESPEJADO, 180, 50);
    expect(esHorizonteDespejado(actualizado)).toBe(false);
    expect(interpolarAltitudHorizonte(180, actualizado)).toBe(50);

    const reestablecido = actualizarSectorHorizonte(actualizado, 180, 0);
    expect(esHorizonteDespejado(reestablecido)).toBe(true);
    expect(reestablecido.idPreset).toBe('despejado');
  });

  it('valida todos los presets curados y la caché LRU de 72 muestras cada 5°', () => {
    expect(SECTORES_HORIZONTE_CARDINALES).toHaveLength(8);
    expect(PRESETS_HORIZONTE_LOCAL.map((p) => p.id)).toEqual([
      'despejado',
      'campo_abierto',
      'urbano_balcon',
      'azotea_edificios',
      'montana_valle',
    ]);

    for (const preset of PRESETS_HORIZONTE_LOCAL) {
      expect(preset.nombre.trim().length).toBeGreaterThan(0);
      expect(preset.descripcion.trim().length).toBeGreaterThan(0);
      expect(preset.puntos).toHaveLength(8);
      const construido = construirPerfilDesdePreset(preset.id);
      const muestras = obtenerMuestrasHorizonte(construido);
      expect(muestras).toHaveLength(72);
      expect(obtenerMuestrasHorizonte(construido)).toBe(muestras); // hit de caché LRU
      for (const p of preset.puntos) {
        expect(p.acimutGrados).toBeGreaterThanOrEqual(0);
        expect(p.acimutGrados).toBeLessThan(360);
        expect(p.altitudGrados).toBeGreaterThanOrEqual(0);
        expect(p.altitudGrados).toBeLessThanOrEqual(ALTITUD_MAXIMA_HORIZONTE_GRADOS);
      }
    }
  });
});

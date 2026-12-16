import { describe, expect, it } from 'vitest';
import {
  calcularIndiceObservacionNocturna,
  type ParametrosIndiceNocturno,
} from '../astronomia/calidadCielo';

describe('calcularIndiceObservacionNocturna', () => {
  it('devuelve 100 y clasificación Excepcional en condiciones ideales (Bortle 1, 0% nubes, Luna Nueva, noche astronómica)', () => {
    const resultado = calcularIndiceObservacionNocturna({
      escalaBortle: 1,
      nubosidadPorcentaje: 0,
      iluminacionLunarPorcentaje: 0,
      tieneVentanaAstronomica: true,
    });

    expect(resultado.puntuacion).toBe(100);
    expect(resultado.etiqueta).toBe('Excepcional');
    expect(resultado.resumenBreve.length).toBeGreaterThan(10);
  });

  it('maneja nubosidadPorcentaje: null con valor neutro (70) sin producir NaN ni errores', () => {
    const sinMeteo = calcularIndiceObservacionNocturna({
      escalaBortle: 3,
      nubosidadPorcentaje: null,
      iluminacionLunarPorcentaje: 20,
      tieneVentanaAstronomica: true,
    });

    // Bortle 3 -> 77.5 * 0.4 = 31; Nubes null -> 70 * 0.35 = 24.5;
    // Luna 20% -> 85 * 0.15 = 12.75; Ventana -> 100 * 0.1 = 10 => 78.25 -> 78
    expect(Number.isFinite(sinMeteo.puntuacion)).toBe(true);
    expect(sinMeteo.puntuacion).toBe(78);
    expect(sinMeteo.etiqueta).toBe('Muy favorable');
    expect(sinMeteo.resumenBreve).toMatch(/nubes|nubosidad/i);
  });

  it('acota siempre la puntuación dentro de [0, 100] ante entradas extremas o no finitas', () => {
    const casosExtremos: readonly ParametrosIndiceNocturno[] = [
      {
        escalaBortle: -5,
        nubosidadPorcentaje: -40,
        iluminacionLunarPorcentaje: -20,
        tieneVentanaAstronomica: true,
      },
      {
        escalaBortle: 99,
        nubosidadPorcentaje: 180,
        iluminacionLunarPorcentaje: 250,
        tieneVentanaAstronomica: false,
      },
      {
        escalaBortle: Number.NaN,
        nubosidadPorcentaje: Number.POSITIVE_INFINITY,
        iluminacionLunarPorcentaje: Number.NaN,
        tieneVentanaAstronomica: true,
      },
    ];

    for (const caso of casosExtremos) {
      const resultado = calcularIndiceObservacionNocturna(caso);
      expect(Number.isInteger(resultado.puntuacion)).toBe(true);
      expect(resultado.puntuacion).toBeGreaterThanOrEqual(0);
      expect(resultado.puntuacion).toBeLessThanOrEqual(100);
    }
  });

  it('clasifica correctamente los cuatro rangos en español (Excepcional, Muy favorable, Moderada y Comprometida)', () => {
    const excepcional = calcularIndiceObservacionNocturna({
      escalaBortle: 2,
      nubosidadPorcentaje: 5,
      iluminacionLunarPorcentaje: 10,
      tieneVentanaAstronomica: true,
    });
    expect(excepcional.puntuacion).toBeGreaterThanOrEqual(85);
    expect(excepcional.etiqueta).toBe('Excepcional');

    const muyFavorable = calcularIndiceObservacionNocturna({
      escalaBortle: 4,
      nubosidadPorcentaje: 15,
      iluminacionLunarPorcentaje: 25,
      tieneVentanaAstronomica: true,
    });
    expect(muyFavorable.puntuacion).toBeGreaterThanOrEqual(75);
    expect(muyFavorable.puntuacion).toBeLessThan(85);
    expect(muyFavorable.etiqueta).toBe('Muy favorable');

    const moderada = calcularIndiceObservacionNocturna({
      escalaBortle: 5,
      nubosidadPorcentaje: 45,
      iluminacionLunarPorcentaje: 60,
      tieneVentanaAstronomica: true,
    });
    expect(moderada.puntuacion).toBeGreaterThanOrEqual(45);
    expect(moderada.puntuacion).toBeLessThan(75);
    expect(moderada.etiqueta).toBe('Moderada');

    const comprometida = calcularIndiceObservacionNocturna({
      escalaBortle: 8,
      nubosidadPorcentaje: 90,
      iluminacionLunarPorcentaje: 95,
      tieneVentanaAstronomica: false,
    });
    expect(comprometida.puntuacion).toBeLessThan(45);
    expect(comprometida.etiqueta).toBe('Comprometida');
  });

  it('penaliza la puntuación cuando no existe ventana astronómica (crepúsculo continuo)', () => {
    const conNoche = calcularIndiceObservacionNocturna({
      escalaBortle: 3,
      nubosidadPorcentaje: 10,
      iluminacionLunarPorcentaje: 10,
      tieneVentanaAstronomica: true,
    });
    const sinNoche = calcularIndiceObservacionNocturna({
      escalaBortle: 3,
      nubosidadPorcentaje: 10,
      iluminacionLunarPorcentaje: 10,
      tieneVentanaAstronomica: false,
    });

    expect(conNoche.puntuacion - sinNoche.puntuacion).toBeGreaterThanOrEqual(5);
  });

  it('determina factorLimitanteTexto de forma determinista según el factor que más resta puntos', () => {
    const optimo = calcularIndiceObservacionNocturna({
      escalaBortle: 1,
      nubosidadPorcentaje: 0,
      iluminacionLunarPorcentaje: 0,
      tieneVentanaAstronomica: true,
    });
    expect(optimo.factorLimitanteTexto).toBe('Condiciones óptimas de cielo oscuro');

    const porNubes = calcularIndiceObservacionNocturna({
      escalaBortle: 3,
      nubosidadPorcentaje: 80,
      iluminacionLunarPorcentaje: 20,
      tieneVentanaAstronomica: true,
    });
    expect(porNubes.factorLimitanteTexto).toBe('Nubosidad alta prevista (80 %)');

    const porLuna = calcularIndiceObservacionNocturna({
      escalaBortle: 2,
      nubosidadPorcentaje: 10,
      iluminacionLunarPorcentaje: 100,
      tieneVentanaAstronomica: true,
    });
    expect(porLuna.factorLimitanteTexto).toBe('Brillo lunar intenso (100 %)');

    const porBortle = calcularIndiceObservacionNocturna({
      escalaBortle: 8,
      nubosidadPorcentaje: 10,
      iluminacionLunarPorcentaje: 10,
      tieneVentanaAstronomica: true,
    });
    expect(porBortle.factorLimitanteTexto).toBe('Contaminación lumínica Bortle 8');

    const porCrepusculo = calcularIndiceObservacionNocturna({
      escalaBortle: 2,
      nubosidadPorcentaje: 15,
      iluminacionLunarPorcentaje: 40,
      tieneVentanaAstronomica: false,
    });
    expect(porCrepusculo.puntuacion).toBeLessThan(85);
    expect(porCrepusculo.factorLimitanteTexto).toBe('Sin ventana astronómica (crepúsculo)');

    const sinPrevisionNubes = calcularIndiceObservacionNocturna({
      escalaBortle: 3,
      nubosidadPorcentaje: null,
      iluminacionLunarPorcentaje: 20,
      tieneVentanaAstronomica: true,
    });
    expect(sinPrevisionNubes.factorLimitanteTexto).toBe('Sin previsión de nubosidad disponible');
  });
});

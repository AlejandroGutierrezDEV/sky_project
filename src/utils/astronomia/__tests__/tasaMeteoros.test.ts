import { describe, expect, it } from 'vitest';
import { LLUVIAS_ESTRELLAS } from '../../../data/meteorShowers';
import type { LluviaAnual, Ubicacion } from '../../../types/astronomy';
import { calcularCalidadCielo } from '../calidadCielo';
import {
  calcularTasaMeteorosObservable,
  obtenerLluviaPorId,
  seleccionarLluviaMasCercana,
} from '../tasaMeteoros';

const OBSERVATORIO_MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Madrid',
  bortle: 4,
  timezone: 'Europe/Madrid',
};

const OBSERVATORIO_SANTIAGO: Ubicacion = {
  latitud: -33.4489,
  longitud: -70.6693,
  altitud: 570,
  nombre: 'Santiago de Chile',
  bortle: 4,
  timezone: 'America/Santiago',
};

describe('tasaMeteoros — cálculo científico de tasa horaria observable real', () => {
  it('todas las lluvias del catálogo tienen coordenadas ecuatoriales J2000 válidas', () => {
    expect(LLUVIAS_ESTRELLAS.length).toBe(9);
    for (const lluvia of LLUVIAS_ESTRELLAS) {
      expect(lluvia.raRadiante).toBeGreaterThanOrEqual(0);
      expect(lluvia.raRadiante).toBeLessThan(24);
      expect(lluvia.decRadiante).toBeGreaterThanOrEqual(-90);
      expect(lluvia.decRadiante).toBeLessThanOrEqual(90);
    }
  });

  it('devuelve tasaEstimadaHora === 0 cuando el radiante está bajo el horizonte', () => {
    // Úrsidas (dec +76°) nunca salen desde Santiago de Chile (-33.45°)
    const ursidas = obtenerLluviaPorId('ursidas') as LluviaAnual;
    const fecha = new Date('2026-12-22T04:00:00Z');

    const resultado = calcularTasaMeteorosObservable(
      ursidas,
      fecha,
      OBSERVATORIO_SANTIAGO,
      6.5,
      0
    );

    expect(resultado.altitudRadianteGrados).toBeLessThanOrEqual(0);
    expect(resultado.tasaEstimadaHora).toBe(0);
    expect(resultado.factorVisibilidad).toBe(0);
    expect(resultado.zhrNominal).toBe(ursidas.thz);
  });

  it('devuelve tasaEstimadaHora === 0 cuando la nubosidad supera el 90%', () => {
    const geminidas = obtenerLluviaPorId('geminidas') as LluviaAnual;
    // Madrugada de Gemínidas en Madrid: radiante muy alto en el cielo
    const fecha = new Date('2026-12-14T02:00:00Z');

    const despejado = calcularTasaMeteorosObservable(
      geminidas,
      fecha,
      OBSERVATORIO_MADRID,
      6.5,
      0
    );
    const cubierto = calcularTasaMeteorosObservable(
      geminidas,
      fecha,
      OBSERVATORIO_MADRID,
      6.5,
      95
    );

    expect(despejado.altitudRadianteGrados).toBeGreaterThan(40);
    expect(despejado.tasaEstimadaHora).toBeGreaterThan(50);
    expect(cubierto.tasaEstimadaHora).toBe(0);
    expect(cubierto.factorVisibilidad).toBe(0);
  });

  it('penaliza fuertemente la tasa observable con Luna llena y Bortle alto frente a cielo oscuro', () => {
    const perseidas = obtenerLluviaPorId('perseidas') as LluviaAnual;
    const fecha = new Date('2026-08-12T03:00:00Z');

    const cieloOscuroSinLuna = calcularCalidadCielo(0, 2, {
      iluminacion: 0.02,
      altitudGrados: -20,
      faseNombre: 'Luna Nueva',
    });

    const cieloUrbanoLunaLlena = calcularCalidadCielo(15, 8, {
      iluminacion: 0.99,
      altitudGrados: 55,
      faseNombre: 'Luna Llena',
    });

    const tasaOscura = calcularTasaMeteorosObservable(
      perseidas,
      fecha,
      OBSERVATORIO_MADRID,
      cieloOscuroSinLuna.magnitudLimiteVisible,
      0
    );

    const tasaPenalizada = calcularTasaMeteorosObservable(
      perseidas,
      fecha,
      OBSERVATORIO_MADRID,
      cieloUrbanoLunaLlena.magnitudLimiteVisible,
      15
    );

    expect(tasaOscura.altitudRadianteGrados).toBeGreaterThan(40);
    expect(tasaOscura.tasaEstimadaHora).toBeGreaterThan(tasaPenalizada.tasaEstimadaHora * 5);
    expect(tasaOscura.factorVisibilidad).toBeLessThanOrEqual(1);
    expect(tasaPenalizada.factorVisibilidad).toBeGreaterThanOrEqual(0);
    expect(tasaPenalizada.factorVisibilidad).toBeLessThan(0.15);
  });

  it('selecciona la lluvia más cercana en la zona horaria IANA del observatorio', () => {
    const cercaPerseidas = seleccionarLluviaMasCercana(
      new Date('2026-08-10T22:00:00Z'),
      'Europe/Madrid'
    );
    expect(cercaPerseidas.lluvia.id).toBe('perseidas');

    const cercaGeminidas = seleccionarLluviaMasCercana(
      new Date('2026-12-13T23:00:00Z'),
      'America/Santiago'
    );
    expect(cercaGeminidas.lluvia.id).toBe('geminidas');
  });

  it('devuelve tasa 0 con cielo nublado al 100%, respeta el umbral 90% y compara Bortle 1 frente a Bortle 9', () => {
    const geminidas = obtenerLluviaPorId('geminidas') as LluviaAnual;
    const fechaMadrugada = new Date('2026-12-14T02:00:00Z');

    // Cielo nublado al 100% -> 0 absoluto
    const nublado100 = calcularTasaMeteorosObservable(
      geminidas,
      fechaMadrugada,
      OBSERVATORIO_MADRID,
      6.5,
      100
    );
    expect(nublado100.tasaEstimadaHora).toBe(0);
    expect(nublado100.factorVisibilidad).toBe(0);
    expect(Number.isFinite(nublado100.altitudRadianteGrados)).toBe(true);

    // Frontera exacta del 90% vs 90.1%
    const enUmbral90 = calcularTasaMeteorosObservable(
      geminidas,
      fechaMadrugada,
      OBSERVATORIO_MADRID,
      6.5,
      90
    );
    const sobreUmbral90 = calcularTasaMeteorosObservable(
      geminidas,
      fechaMadrugada,
      OBSERVATORIO_MADRID,
      6.5,
      90.1
    );
    expect(enUmbral90.tasaEstimadaHora).toBeGreaterThan(0);
    expect(sobreUmbral90.tasaEstimadaHora).toBe(0);

    // Comparativa directa Bortle 1 (NELM 7.6) vs Bortle 9 (NELM 4.0) sin Luna ni nubes
    const cieloBortle1 = calcularCalidadCielo(0, 1, {
      iluminacion: 0,
      altitudGrados: -30,
      faseNombre: 'Luna Nueva',
    });
    const cieloBortle9 = calcularCalidadCielo(0, 9, {
      iluminacion: 0,
      altitudGrados: -30,
      faseNombre: 'Luna Nueva',
    });

    const tasaBortle1 = calcularTasaMeteorosObservable(
      geminidas,
      fechaMadrugada,
      OBSERVATORIO_MADRID,
      cieloBortle1.magnitudLimiteVisible,
      0
    );
    const tasaBortle9 = calcularTasaMeteorosObservable(
      geminidas,
      fechaMadrugada,
      OBSERVATORIO_MADRID,
      cieloBortle9.magnitudLimiteVisible,
      0
    );

    expect(tasaBortle1.tasaEstimadaHora).toBeGreaterThan(tasaBortle9.tasaEstimadaHora * 8);
    expect(tasaBortle9.tasaEstimadaHora).toBeGreaterThan(0);
    expect(tasaBortle1.factorVisibilidad).toBeLessThanOrEqual(1);
    expect(tasaBortle9.factorVisibilidad).toBeGreaterThan(0);

    // Entradas inválidas -> degradación limpia sin NaN
    const conFechaInvalida = calcularTasaMeteorosObservable(
      geminidas,
      new Date('invalid'),
      OBSERVATORIO_MADRID,
      6.5,
      0
    );
    expect(conFechaInvalida.tasaEstimadaHora).toBe(0);
    expect(conFechaInvalida.factorVisibilidad).toBe(0);
    expect(Number.isFinite(conFechaInvalida.altitudRadianteGrados)).toBe(true);
  });
});

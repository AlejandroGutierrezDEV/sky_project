import { describe, expect, it } from 'vitest';
import * as Astronomy from 'astronomy-engine';
import {
  calcularProximosEventos,
  evaluarCondicionLunarLluvia,
} from '../eventsCalculator';
import type { InterferenciaLunarLluvia, Ubicacion } from '../../types/astronomy';

const MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Madrid',
  timezone: 'Europe/Madrid',
};

const OBSERVADOR_MADRID = new Astronomy.Observer(
  MADRID.latitud,
  MADRID.longitud,
  MADRID.altitud
);

const CLASIFICACIONES_VALIDAS = new Set<InterferenciaLunarLluvia>([
  'favorable',
  'moderada',
  'desfavorable',
]);

describe('Iluminación lunar e interferencia en lluvias de estrellas (eventsCalculator)', () => {
  it('incluye iluminacionLunarPico [0, 100] e interferenciaLunar válida solo en lluvias de estrellas', () => {
    const eventos = calcularProximosEventos(new Date('2026-07-15T12:00:00Z'), MADRID);
    const lluvias = eventos.filter((ev) => ev.tipo === 'lluvia');
    const eclipses = eventos.filter((ev) => ev.tipo === 'eclipse');

    expect(lluvias.length).toBeGreaterThan(0);

    for (const lluvia of lluvias) {
      expect(typeof lluvia.iluminacionLunarPico).toBe('number');
      expect(Number.isInteger(lluvia.iluminacionLunarPico)).toBe(true);
      expect(lluvia.iluminacionLunarPico).toBeGreaterThanOrEqual(0);
      expect(lluvia.iluminacionLunarPico).toBeLessThanOrEqual(100);
      expect(lluvia.interferenciaLunar).toBeDefined();
      expect(
        lluvia.interferenciaLunar !== undefined &&
          CLASIFICACIONES_VALIDAS.has(lluvia.interferenciaLunar)
      ).toBe(true);
      expect(lluvia.detalle).toMatch(/^Radiante: Const\./);
    }

    for (const eclipse of eclipses) {
      expect(eclipse.iluminacionLunarPico).toBeUndefined();
      expect(eclipse.interferenciaLunar).toBeUndefined();
    }
  });

  it('clasifica como favorable una fecha próxima a Luna Nueva', () => {
    const lunaNueva = Astronomy.SearchMoonPhase(0, new Date('2026-08-01T00:00:00Z'), 40);
    expect(lunaNueva).not.toBeNull();
    const fechaPico = lunaNueva?.date ?? new Date('2026-08-12T22:00:00Z');

    const condicion = evaluarCondicionLunarLluvia(fechaPico, OBSERVADOR_MADRID);

    expect(condicion.iluminacionLunarPico).toBeLessThanOrEqual(25);
    expect(condicion.interferenciaLunar).toBe('favorable');
  });

  it('clasifica como desfavorable una Luna Llena sobre el horizonte local', () => {
    const lunaLlena = Astronomy.SearchMoonPhase(180, new Date('2026-08-01T00:00:00Z'), 40);
    expect(lunaLlena).not.toBeNull();
    const culminacion = Astronomy.SearchHourAngle(
      Astronomy.Body.Moon,
      OBSERVADOR_MADRID,
      0,
      lunaLlena?.date ?? new Date('2026-08-28T00:00:00Z')
    );

    expect(culminacion.hor.altitude).toBeGreaterThan(0);

    const condicion = evaluarCondicionLunarLluvia(culminacion.time.date, OBSERVADOR_MADRID);

    expect(condicion.iluminacionLunarPico).toBeGreaterThan(65);
    expect(condicion.interferenciaLunar).toBe('desfavorable');
  });

  it('clasifica como favorable una Luna Llena cuando está bajo el horizonte local', () => {
    const lunaLlena = Astronomy.SearchMoonPhase(180, new Date('2026-08-01T00:00:00Z'), 40);
    expect(lunaLlena).not.toBeNull();
    const pasoInferior = Astronomy.SearchHourAngle(
      Astronomy.Body.Moon,
      OBSERVADOR_MADRID,
      12,
      lunaLlena?.date ?? new Date('2026-08-28T00:00:00Z')
    );

    expect(pasoInferior.hor.altitude).toBeLessThanOrEqual(0);

    const condicion = evaluarCondicionLunarLluvia(pasoInferior.time.date, OBSERVADOR_MADRID);

    expect(condicion.iluminacionLunarPico).toBeGreaterThan(65);
    expect(condicion.interferenciaLunar).toBe('favorable');
  });

  it('clasifica como moderada un Cuarto Creciente sobre el horizonte local', () => {
    const cuartoCreciente = Astronomy.SearchMoonPhase(90, new Date('2026-08-01T00:00:00Z'), 40);
    expect(cuartoCreciente).not.toBeNull();
    const culminacion = Astronomy.SearchHourAngle(
      Astronomy.Body.Moon,
      OBSERVADOR_MADRID,
      0,
      cuartoCreciente?.date ?? new Date('2026-08-20T00:00:00Z')
    );

    expect(culminacion.hor.altitude).toBeGreaterThan(0);

    const condicion = evaluarCondicionLunarLluvia(culminacion.time.date, OBSERVADOR_MADRID);

    expect(condicion.iluminacionLunarPico).toBeGreaterThanOrEqual(26);
    expect(condicion.iluminacionLunarPico).toBeLessThanOrEqual(65);
    expect(condicion.interferenciaLunar).toBe('moderada');
  });

  it('devuelve [] sin lanzar errores ante entradas astronómicas inválidas', () => {
    expect(calcularProximosEventos(new Date('invalid'), MADRID)).toEqual([]);
    expect(
      calcularProximosEventos(new Date('2026-08-12T22:00:00Z'), {
        ...MADRID,
        latitud: 120,
      })
    ).toEqual([]);
    expect(
      calcularProximosEventos(new Date('2026-08-12T22:00:00Z'), {
        ...MADRID,
        altitud: Number.NaN,
      })
    ).toEqual([]);
  });
});

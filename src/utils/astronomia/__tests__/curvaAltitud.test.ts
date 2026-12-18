import { describe, expect, it } from 'vitest';
import type { Ubicacion } from '../../../types/astronomy';
import {
  calcularCurvaAltitudNocturna,
  formatearDuracionVentana,
} from '../curvaAltitud';

const MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Madrid',
  bortle: 7,
  timezone: 'Europe/Madrid',
};

const NUEVA_YORK: Ubicacion = {
  latitud: 40.7128,
  longitud: -74.006,
  altitud: 10,
  nombre: 'Nueva York',
  bortle: 8,
  timezone: 'America/New_York',
};

const REIKIAVIK: Ubicacion = {
  latitud: 64.1466,
  longitud: -21.9426,
  altitud: 15,
  nombre: 'Reikiavik',
  bortle: 5,
  timezone: 'Atlantic/Reykjavik',
};

describe('curvaAltitud — curvas horarias de altitud y ventana óptima', () => {
  it('muestrea de 18:00 a 08:00 en zona IANA explícita (Europe/Madrid y America/New_York)', () => {
    const curvaMadrid = calcularCurvaAltitudNocturna({
      astroId: 'M31',
      nombreAstro: 'M31 · Galaxia de Andrómeda',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-10-15',
    });

    const curvaNY = calcularCurvaAltitudNocturna({
      astroId: 'M31',
      nombreAstro: 'M31 · Galaxia de Andrómeda',
      categoria: 'messier',
      ubicacion: NUEVA_YORK,
      claveDiaCivil: '2026-10-15',
    });

    // 14 horas en pasos de 15 minutos = 57 puntos
    expect(curvaMadrid.puntos.length).toBe(57);
    expect(curvaNY.puntos.length).toBe(57);

    // Extremos en hora local IANA exacta
    expect(curvaMadrid.puntos[0].horaLocalTexto).toBe('18:00');
    expect(curvaMadrid.puntos[curvaMadrid.puntos.length - 1].horaLocalTexto).toBe('08:00');
    expect(curvaNY.puntos[0].horaLocalTexto).toBe('18:00');
    expect(curvaNY.puntos[curvaNY.puntos.length - 1].horaLocalTexto).toBe('08:00');

    // En octubre (CEST = UTC+2, EDT = UTC-4), 18:00 en NY es 6 horas UTC después que 18:00 en Madrid
    const diferenciaHoras =
      (curvaNY.puntos[0].instanteMs - curvaMadrid.puntos[0].instanteMs) / 3_600_000;
    expect(diferenciaHoras).toBe(6);
  });

  it('detecta ventana óptima para un objeto visible (M42 en invierno) y ventana nula bajo el horizonte', () => {
    const curvaVisible = calcularCurvaAltitudNocturna({
      astroId: 'M42',
      nombreAstro: 'M42 · Nebulosa de Orión',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-18',
    });

    expect(curvaVisible.nuncaCulminaSobreHorizonte).toBe(false);
    expect(curvaVisible.ventanaOptima).not.toBeNull();
    expect(curvaVisible.ventanaOptima!.altitudMaximaDeg).toBeGreaterThan(35);
    expect(curvaVisible.ventanaOptima!.duracionMinutos).toBeGreaterThanOrEqual(60);
    expect(curvaVisible.ventanaOptima!.horaInicioTexto).toMatch(/^\d{2}:\d{2}$/);
    expect(curvaVisible.ventanaOptima!.horaFinTexto).toMatch(/^\d{2}:\d{2}$/);
    expect(curvaVisible.ventanaOptima!.horaPicoTexto).toMatch(/^\d{2}:\d{2}$/);

    // Objeto polar sur (Dec -82°) invisible desde Madrid (40.4° N)
    const curvaInvisible = calcularCurvaAltitudNocturna({
      astroId: 'test-sur-profundo',
      nombreAstro: 'Objeto Austral',
      raHoras: 6,
      decGrados: -82,
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-18',
    });

    expect(curvaInvisible.nuncaCulminaSobreHorizonte).toBe(true);
    expect(curvaInvisible.esCircumpolar).toBe(false);
    expect(curvaInvisible.ventanaOptima).toBeNull();
  });

  it('detecta penalizacionLunar "nula" cuando la Luna permanece bajo el horizonte en la ventana óptima', () => {
    // El 9 de diciembre de 2026 es Luna Nueva: la Luna sigue al Sol y queda bajo el horizonte toda la noche astronómica
    const curvaSinLuna = calcularCurvaAltitudNocturna({
      astroId: 'M42',
      nombreAstro: 'M42 · Nebulosa de Orión',
      categoria: 'messier',
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-09',
    });

    expect(curvaSinLuna.ventanaOptima).not.toBeNull();
    expect(curvaSinLuna.ventanaOptima!.penalizacionLunar).toBe('nula');

    // Comprobación física: ningún punto de la ventana óptima tiene la Luna sobre el horizonte
    const puntosVentana = curvaSinLuna.puntos.filter(
      (p) =>
        p.instanteMs >= curvaSinLuna.ventanaOptima!.inicioMs &&
        p.instanteMs <= curvaSinLuna.ventanaOptima!.finMs
    );
    expect(puntosVentana.length).toBeGreaterThan(0);
    expect(puntosVentana.every((p) => p.altitudLunaDeg < 0)).toBe(true);
  });

  it('identifica objetos circumpolares y degrada sin errores en latitudes altas sin noche astronómica', () => {
    const curvaCircumpolar = calcularCurvaAltitudNocturna({
      astroId: 'test-polaris',
      nombreAstro: 'Estrella Circumpolar',
      raHoras: 2.5,
      decGrados: 85,
      ubicacion: MADRID,
      claveDiaCivil: '2026-12-18',
    });

    expect(curvaCircumpolar.esCircumpolar).toBe(true);
    expect(curvaCircumpolar.nuncaCulminaSobreHorizonte).toBe(false);
    expect(curvaCircumpolar.ventanaOptima).not.toBeNull();

    // Solsticio de verano en Reikiavik: sin noche astronómica, no debe lanzar ni romper crepúsculos
    const curvaVeranoArtico = calcularCurvaAltitudNocturna({
      astroId: 'M31',
      nombreAstro: 'M31 · Galaxia de Andrómeda',
      categoria: 'messier',
      ubicacion: REIKIAVIK,
      claveDiaCivil: '2026-06-21',
    });

    expect(curvaVeranoArtico.puntos.length).toBe(57);
    expect(curvaVeranoArtico.crepusculos.astronomicoInicioMs).toBeNull();
    expect(curvaVeranoArtico.crepusculos.astronomicoFinMs).toBeNull();
    expect(curvaVeranoArtico.puntos.every((p) => !p.esNocheAstronomica)).toBe(true);
  });

  it('formatea duraciones de ventana de forma legible en español', () => {
    expect(formatearDuracionVentana(45)).toBe('45 min');
    expect(formatearDuracionVentana(120)).toBe('2 h');
    expect(formatearDuracionVentana(195)).toBe('3 h 15 min');
  });
});

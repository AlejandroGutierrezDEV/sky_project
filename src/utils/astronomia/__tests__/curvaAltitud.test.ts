import { describe, expect, it } from 'vitest';
import type { DatosCurvaAltitudNocturna, Ubicacion } from '../../../types/astronomy';
import {
  calcularCurvaAltitudNocturna,
  compararResumenVentanaPlan,
  construirResumenVentanaPlan,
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

  describe('construirResumenVentanaPlan y orden cronológico de ataque', () => {
    it('calcula ventana óptima IANA y porcentajes de barra acotados en [0, 100] para objeto visible', () => {
      const curvaM42 = calcularCurvaAltitudNocturna({
        astroId: 'M42',
        nombreAstro: 'M42 · Nebulosa de Orión',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-12-09',
      });

      const resumen = construirResumenVentanaPlan({
        id: 'messier-M42',
        nombre: 'M42 · Nebulosa de Orión',
        tipoEtiqueta: 'Messier',
        curva: curvaM42,
        timezone: 'Europe/Madrid',
      });

      expect(resumen.horaInicioOptima).toMatch(/^\d{2}:\d{2}$/);
      expect(resumen.horaFinOptima).toMatch(/^\d{2}:\d{2}$/);
      expect(resumen.horaCulminacion).toMatch(/^\d{2}:\d{2}$/);
      expect(resumen.altitudMaximaGrados).toBeGreaterThan(35);
      expect(resumen.riesgoLunar).toBe('bajo');
      expect(resumen.inicioBarraPct).not.toBeNull();
      expect(resumen.anchoBarraPct).not.toBeNull();
      expect(resumen.inicioBarraPct!).toBeGreaterThanOrEqual(0);
      expect(resumen.inicioBarraPct!).toBeLessThanOrEqual(100);
      expect(resumen.anchoBarraPct!).toBeGreaterThan(0);
      expect(resumen.inicioBarraPct! + resumen.anchoBarraPct!).toBeLessThanOrEqual(100);
    });

    it('devuelve horaInicioOptima null cuando el objeto no supera la altitud mínima observable', () => {
      const curvaBaja = calcularCurvaAltitudNocturna({
        astroId: 'test-bajo-horizonte',
        nombreAstro: 'Objeto Austral Bajo',
        raHoras: 6,
        decGrados: -42,
        ubicacion: MADRID,
        claveDiaCivil: '2026-12-18',
      });

      const resumen = construirResumenVentanaPlan({
        id: 'estrella-austral',
        nombre: 'Objeto Austral Bajo',
        tipoEtiqueta: 'Estrella',
        curva: curvaBaja,
        timezone: 'Europe/Madrid',
      });

      expect(resumen.horaInicioOptima).toBeNull();
      expect(resumen.horaFinOptima).toBeNull();
      expect(resumen.inicioBarraPct).toBeNull();
      expect(resumen.anchoBarraPct).toBeNull();
      expect(resumen.horaCulminacion).toMatch(/^\d{2}:\d{2}$/);
      expect(resumen.altitudMaximaGrados).toBeLessThan(15);
    });

    it('clasifica correctamente riesgoLunar en bajo, moderado y alto según penalización lunar', () => {
      const crearCurvaConPenalizacion = (
        penalizacionLunar: 'nula' | 'baja' | 'moderada' | 'alta'
      ): DatosCurvaAltitudNocturna => {
        const inicioMs = Date.parse('2026-12-18T17:00:00Z');
        const finMs = Date.parse('2026-12-19T07:00:00Z');
        return {
          claveDiaCivil: '2026-12-18',
          astroId: 'M31',
          nombreAstro: 'M31 · Andrómeda',
          puntos: [
            {
              instanteMs: inicioMs,
              horaLocalTexto: '18:00',
              altitudAstroDeg: 25,
              altitudLunaDeg: 10,
              altitudSolDeg: -2,
              esNocheAstronomica: false,
            },
            {
              instanteMs: Date.parse('2026-12-18T21:00:00Z'),
              horaLocalTexto: '22:00',
              altitudAstroDeg: 62,
              altitudLunaDeg: 35,
              altitudSolDeg: -32,
              esNocheAstronomica: true,
            },
            {
              instanteMs: finMs,
              horaLocalTexto: '08:00',
              altitudAstroDeg: 12,
              altitudLunaDeg: -10,
              altitudSolDeg: -4,
              esNocheAstronomica: false,
            },
          ],
          ventanaOptima: {
            inicioMs: Date.parse('2026-12-18T19:00:00Z'),
            finMs: Date.parse('2026-12-19T01:00:00Z'),
            horaInicioTexto: '20:00',
            horaFinTexto: '02:00',
            duracionMinutos: 360,
            altitudMaximaDeg: 62,
            horaPicoTexto: '22:00',
            penalizacionLunar,
          },
          crepusculos: {
            civilInicioMs: null,
            nauticoInicioMs: null,
            astronomicoInicioMs: null,
            astronomicoFinMs: null,
            nauticoFinMs: null,
            civilFinMs: null,
          },
          esCircumpolar: false,
          nuncaCulminaSobreHorizonte: false,
        };
      };

      expect(
        construirResumenVentanaPlan({
          id: 'm31-nula',
          nombre: 'M31',
          tipoEtiqueta: 'Messier',
          curva: crearCurvaConPenalizacion('nula'),
          timezone: 'Europe/Madrid',
        }).riesgoLunar
      ).toBe('bajo');

      expect(
        construirResumenVentanaPlan({
          id: 'm31-baja',
          nombre: 'M31',
          tipoEtiqueta: 'Messier',
          curva: crearCurvaConPenalizacion('baja'),
          timezone: 'Europe/Madrid',
        }).riesgoLunar
      ).toBe('bajo');

      expect(
        construirResumenVentanaPlan({
          id: 'm31-moderada',
          nombre: 'M31',
          tipoEtiqueta: 'Messier',
          curva: crearCurvaConPenalizacion('moderada'),
          timezone: 'Europe/Madrid',
        }).riesgoLunar
      ).toBe('moderado');

      expect(
        construirResumenVentanaPlan({
          id: 'm31-alta',
          nombre: 'M31',
          tipoEtiqueta: 'Messier',
          curva: crearCurvaConPenalizacion('alta'),
          timezone: 'Europe/Madrid',
        }).riesgoLunar
      ).toBe('alto');
    });

    it('ordena cronológicamente por ventana nocturna (18:00→08:00) dejando sin ventana al final', () => {
      const lista = [
        {
          id: 'sin-ventana',
          nombre: 'Austral',
          tipoEtiqueta: 'Estrella',
          horaInicioOptima: null,
          horaFinOptima: null,
          horaCulminacion: '20:00',
          altitudMaximaGrados: 5,
          riesgoLunar: 'bajo' as const,
          inicioBarraPct: null,
          anchoBarraPct: null,
        },
        {
          id: 'madrugada',
          nombre: 'M42',
          tipoEtiqueta: 'Messier',
          horaInicioOptima: '01:15',
          horaFinOptima: '05:00',
          horaCulminacion: '02:45',
          altitudMaximaGrados: 44,
          riesgoLunar: 'bajo' as const,
          inicioBarraPct: 51.8,
          anchoBarraPct: 26.8,
        },
        {
          id: 'tarde',
          nombre: 'M31',
          tipoEtiqueta: 'Messier',
          horaInicioOptima: '21:00',
          horaFinOptima: '02:00',
          horaCulminacion: '23:30',
          altitudMaximaGrados: 80,
          riesgoLunar: 'moderado' as const,
          inicioBarraPct: 21.4,
          anchoBarraPct: 35.7,
        },
      ];

      const ordenados = [...lista].sort(compararResumenVentanaPlan);
      expect(ordenados.map((item) => item.id)).toEqual(['tarde', 'madrugada', 'sin-ventana']);
    });
  });
});

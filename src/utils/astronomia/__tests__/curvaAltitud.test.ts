import { describe, expect, it } from 'vitest';
import type { ClaveDiaCivil, DatosCurvaAltitudNocturna, Ubicacion } from '../../../types/astronomy';
import {
  calcularCurvaAltitudNocturna,
  compararResumenVentanaPlan,
  construirResumenVentanaPlan,
  formatearDuracionVentana,
  limpiarCacheCurvasAltitud,
} from '../curvaAltitud';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  type SectorHorizonteCardinal,
  SECTORES_HORIZONTE_CARDINALES,
} from '../perfilHorizonte';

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

const SANTIAGO_DE_CHILE: Ubicacion = {
  latitud: -33.4489,
  longitud: -70.6693,
  altitud: 570,
  nombre: 'Santiago de Chile',
  bortle: 6,
  timezone: 'America/Santiago',
};

const SVALBARD: Ubicacion = {
  latitud: 78.2232,
  longitud: 15.6267,
  altitud: 28,
  nombre: 'Longyearbyen',
  bortle: 2,
  timezone: 'Europe/Oslo',
};

const PASO_QUINCE_MINUTOS_MS = 15 * 60_000;

function verificarIntegridadCurva(curva: DatosCurvaAltitudNocturna): void {
  expect(curva.puntos.length).toBeGreaterThan(1);
  expect(curva.puntos[0].horaLocalTexto).toBe('18:00');
  expect(curva.puntos[curva.puntos.length - 1].horaLocalTexto).toBe('08:00');

  for (let i = 0; i < curva.puntos.length; i += 1) {
    const punto = curva.puntos[i];
    expect(Number.isFinite(punto.instanteMs)).toBe(true);
    expect(Number.isFinite(punto.altitudAstroDeg)).toBe(true);
    expect(Number.isFinite(punto.altitudLunaDeg)).toBe(true);
    expect(Number.isFinite(punto.altitudSolDeg)).toBe(true);
    expect(punto.horaLocalTexto).toMatch(/^\d{2}:\d{2}$/);
    if (i > 0) {
      expect(punto.instanteMs - curva.puntos[i - 1].instanteMs).toBe(PASO_QUINCE_MINUTOS_MS);
    }
  }

  if (curva.ventanaOptima !== null) {
    const v = curva.ventanaOptima;
    expect(Number.isFinite(v.inicioMs)).toBe(true);
    expect(Number.isFinite(v.finMs)).toBe(true);
    expect(v.inicioMs).toBeLessThanOrEqual(v.finMs);
    expect(Number.isFinite(v.duracionMinutos)).toBe(true);
    expect(v.duracionMinutos).toBeGreaterThan(0);
    expect(Number.isFinite(v.altitudMaximaDeg)).toBe(true);
    expect(v.horaInicioTexto).toMatch(/^\d{2}:\d{2}$/);
    expect(v.horaFinTexto).toMatch(/^\d{2}:\d{2}$/);
    expect(v.horaPicoTexto).toMatch(/^\d{2}:\d{2}$/);
  }
}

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

  describe('bordes astronómicos extremos, transiciones DST IANA y aislamiento de caché LRU', () => {
    it('calcula curvas válidas en hemisferio sur (Santiago de Chile) sin NaN ni inversiones', () => {
      // M7 (Cúmulo de Ptolomeo, Dec -34.8°) culmina cerca del cenit desde Santiago en invierno austral
      const curvaAustralVisible = calcularCurvaAltitudNocturna({
        astroId: 'M7',
        nombreAstro: 'M7 · Cúmulo de Ptolomeo',
        categoria: 'messier',
        ubicacion: SANTIAGO_DE_CHILE,
        claveDiaCivil: '2026-06-21',
      });

      verificarIntegridadCurva(curvaAustralVisible);
      expect(curvaAustralVisible.puntos).toHaveLength(57);
      expect(curvaAustralVisible.nuncaCulminaSobreHorizonte).toBe(false);
      expect(curvaAustralVisible.ventanaOptima).not.toBeNull();
      expect(curvaAustralVisible.ventanaOptima!.altitudMaximaDeg).toBeGreaterThan(75);

      // Objeto boreal polar (Dec +75°) nunca culmina sobre el horizonte desde Santiago (-33.45°)
      const curvaBorealInvisible = calcularCurvaAltitudNocturna({
        astroId: 'test-boreal-santiago',
        nombreAstro: 'Objeto Polar Norte',
        raHoras: 12,
        decGrados: 75,
        ubicacion: SANTIAGO_DE_CHILE,
        claveDiaCivil: '2026-06-21',
      });

      verificarIntegridadCurva(curvaBorealInvisible);
      expect(curvaBorealInvisible.nuncaCulminaSobreHorizonte).toBe(true);
      expect(curvaBorealInvisible.esCircumpolar).toBe(false);
      expect(curvaBorealInvisible.ventanaOptima).toBeNull();
    });

    it('soporta solsticio de invierno (noche polar) y de verano (día polar) en latitud boreal extrema (78.2° N)', () => {
      const nochePolar = calcularCurvaAltitudNocturna({
        astroId: 'M31',
        nombreAstro: 'M31 · Galaxia de Andrómeda',
        categoria: 'messier',
        ubicacion: SVALBARD,
        claveDiaCivil: '2026-12-21',
      });

      verificarIntegridadCurva(nochePolar);
      expect(nochePolar.puntos).toHaveLength(57);
      expect(nochePolar.esCircumpolar).toBe(true);
      expect(nochePolar.ventanaOptima).not.toBeNull();
      expect(nochePolar.puntos.every((p) => p.altitudSolDeg < -6)).toBe(true);

      const diaPolar = calcularCurvaAltitudNocturna({
        astroId: 'M31',
        nombreAstro: 'M31 · Galaxia de Andrómeda',
        categoria: 'messier',
        ubicacion: SVALBARD,
        claveDiaCivil: '2026-06-21',
      });

      verificarIntegridadCurva(diaPolar);
      expect(diaPolar.puntos).toHaveLength(57);
      expect(diaPolar.puntos.every((p) => p.altitudSolDeg > 0)).toBe(true);
      expect(diaPolar.puntos.every((p) => !p.esNocheAstronomica)).toBe(true);
      expect(diaPolar.ventanaOptima).toBeNull();
    });

    it('gestiona cambios DST (adelanto y atraso) y rollovers de año/bisiesto en Europe/Madrid y America/New_York', () => {
      const casosDST: ReadonlyArray<{
        descripcion: string;
        ubicacion: Ubicacion;
        claveDiaCivil: ClaveDiaCivil;
        puntosEsperados: number;
        astroId: string;
      }> = [
        {
          descripcion: 'Madrid adelanto primavera (13 h reales)',
          ubicacion: MADRID,
          claveDiaCivil: '2026-03-28',
          puntosEsperados: 53,
          astroId: 'M44',
        },
        {
          descripcion: 'Madrid atraso otoño (15 h reales)',
          ubicacion: MADRID,
          claveDiaCivil: '2026-10-24',
          puntosEsperados: 61,
          astroId: 'M31',
        },
        {
          descripcion: 'Nueva York adelanto primavera (13 h reales)',
          ubicacion: NUEVA_YORK,
          claveDiaCivil: '2026-03-07',
          puntosEsperados: 53,
          astroId: 'M42',
        },
        {
          descripcion: 'Nueva York atraso otoño (15 h reales)',
          ubicacion: NUEVA_YORK,
          claveDiaCivil: '2026-10-31',
          puntosEsperados: 61,
          astroId: 'M31',
        },
        {
          descripcion: 'Rollover fin de año (31 dic → 1 ene)',
          ubicacion: MADRID,
          claveDiaCivil: '2026-12-31',
          puntosEsperados: 57,
          astroId: 'M42',
        },
        {
          descripcion: 'Rollover año bisiesto (28 feb → 29 feb)',
          ubicacion: NUEVA_YORK,
          claveDiaCivil: '2028-02-28',
          puntosEsperados: 57,
          astroId: 'M42',
        },
      ];

      for (const caso of casosDST) {
        const curva = calcularCurvaAltitudNocturna({
          astroId: caso.astroId,
          nombreAstro: caso.astroId,
          categoria: 'messier',
          ubicacion: caso.ubicacion,
          claveDiaCivil: caso.claveDiaCivil,
        });

        verificarIntegridadCurva(curva);
        expect(curva.claveDiaCivil).toBe(caso.claveDiaCivil);
        expect(curva.puntos).toHaveLength(caso.puntosEsperados);

        const resumen = construirResumenVentanaPlan({
          id: `plan-${caso.astroId}-${caso.claveDiaCivil}`,
          nombre: caso.astroId,
          tipoEtiqueta: 'Messier',
          curva,
          timezone: caso.ubicacion.timezone ?? 'UTC',
        });

        expect(Number.isFinite(resumen.altitudMaximaGrados)).toBe(true);
        if (resumen.inicioBarraPct !== null && resumen.anchoBarraPct !== null) {
          expect(Number.isFinite(resumen.inicioBarraPct)).toBe(true);
          expect(Number.isFinite(resumen.anchoBarraPct)).toBe(true);
          expect(resumen.inicioBarraPct).toBeGreaterThanOrEqual(0);
          expect(resumen.anchoBarraPct).toBeGreaterThanOrEqual(0);
          expect(resumen.inicioBarraPct + resumen.anchoBarraPct).toBeLessThanOrEqual(100.1);
          expect(resumen.horaInicioOptima).toMatch(/^\d{2}:\d{2}$/);
          expect(resumen.horaFinOptima).toMatch(/^\d{2}:\d{2}$/);
        }
      }
    });

    it('aísla la caché LRU por claveDiaCivil + ubicación, soporta desalojo (>64) y no muta resultados entre llamadas', () => {
      const primeraMadrid = calcularCurvaAltitudNocturna({
        astroId: 'M45',
        nombreAstro: 'M45 · Pléyades',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-11-10',
      });
      const instantaneaInicial = structuredClone(primeraMadrid);

      const mismaFechaSantiago = calcularCurvaAltitudNocturna({
        astroId: 'M45',
        nombreAstro: 'M45 · Pléyades',
        categoria: 'messier',
        ubicacion: SANTIAGO_DE_CHILE,
        claveDiaCivil: '2026-11-10',
      });
      const otraFechaMadrid = calcularCurvaAltitudNocturna({
        astroId: 'M45',
        nombreAstro: 'M45 · Pléyades',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-11-11',
      });

      expect(primeraMadrid.puntos[0].instanteMs).not.toBe(mismaFechaSantiago.puntos[0].instanteMs);
      expect(primeraMadrid.claveDiaCivil).toBe('2026-11-10');
      expect(otraFechaMadrid.claveDiaCivil).toBe('2026-11-11');
      expect(primeraMadrid.puntos[0].instanteMs).not.toBe(otraFechaMadrid.puntos[0].instanteMs);

      // Llenamos por encima del límite de 64 entradas para provocar desalojo LRU
      for (let i = 1; i <= 68; i += 1) {
        const dia = String(((i - 1) % 28) + 1).padStart(2, '0');
        const mes = String(Math.floor((i - 1) / 28) + 1).padStart(2, '0');
        calcularCurvaAltitudNocturna({
          astroId: 'M31',
          nombreAstro: 'M31',
          categoria: 'messier',
          ubicacion: MADRID,
          claveDiaCivil: `2026-${mes}-${dia}` as ClaveDiaCivil,
        });
      }

      // La primera entrada no ha sido mutada por cálculos posteriores y su recálculo tras desalojo es determinista
      expect(primeraMadrid).toEqual(instantaneaInicial);

      const recalculadaMadrid = calcularCurvaAltitudNocturna({
        astroId: 'M45',
        nombreAstro: 'M45 · Pléyades',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-11-10',
      });
      expect(recalculadaMadrid).toEqual(instantaneaInicial);
    });

    it('mantiene retrocompatibilidad con perfil despejado, evalúa ocultación real e invalida caché LRU por firma', () => {
      limpiarCacheCurvasAltitud();

      const sinPerfil = calcularCurvaAltitudNocturna({
        astroId: 'M42',
        nombreAstro: 'M42 · Nebulosa de Orión',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-12-18',
      });
      const conDespejado = calcularCurvaAltitudNocturna({
        astroId: 'M42',
        nombreAstro: 'M42 · Nebulosa de Orión',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-12-18',
        perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
      });

      expect(conDespejado).toEqual(sinPerfil);
      expect(conDespejado.ventanaOptima).not.toBeNull();
      expect(conDespejado.puntos.every((p) => p.altitudHorizonteGrados === 0)).toBe(true);

      // Obstáculo de 65° en todos los sectores: M42 desde Madrid culmina en ~44°, queda totalmente oculto
      const muroAlto = {
        idPreset: 'personalizado' as const,
        puntos: SECTORES_HORIZONTE_CARDINALES.map((s: SectorHorizonteCardinal) => ({
          acimutGrados: s.acimutGrados,
          altitudGrados: 65,
        })),
      };

      const conMuroAlto = calcularCurvaAltitudNocturna({
        astroId: 'M42',
        nombreAstro: 'M42 · Nebulosa de Orión',
        categoria: 'messier',
        ubicacion: MADRID,
        claveDiaCivil: '2026-12-18',
        perfilHorizonte: muroAlto,
      });

      // Invalidación de caché LRU: devuelve objeto distinto y ventana nula al quedar oculto
      expect(conMuroAlto).not.toBe(sinPerfil);
      expect(conMuroAlto.ventanaOptima).toBeNull();
      expect(conMuroAlto.puntos.every((p) => p.altitudHorizonteGrados === 65)).toBe(true);
    });
  });
});

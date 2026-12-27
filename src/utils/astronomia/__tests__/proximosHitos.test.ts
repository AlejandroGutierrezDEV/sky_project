import { beforeEach, describe, expect, it } from 'vitest';
import {
  limpiarCacheEfemeridesAnuales,
  obtenerClaveDiaCivilIana,
} from '../efemeridesAnuales';
import {
  calcularDiasCivilesEntre,
  formatearCuentaAtrasHito,
  obtenerResumenProximosHitos,
} from '../proximosHitos';

describe('Selector puro de próximos hitos astronómicos (proximosHitos)', () => {
  beforeEach(() => {
    limpiarCacheEfemeridesAnuales();
  });

  describe('calcularDiasCivilesEntre y formatearCuentaAtrasHito', () => {
    it('calcula diferencias exactas en cruces de mes, año y años bisiestos sin NaN', () => {
      expect(calcularDiasCivilesEntre('2026-08-12', '2026-08-12')).toBe(0);
      expect(calcularDiasCivilesEntre('2026-08-12', '2026-08-13')).toBe(1);
      expect(calcularDiasCivilesEntre('2026-01-31', '2026-02-01')).toBe(1);
      expect(calcularDiasCivilesEntre('2026-12-31', '2027-01-01')).toBe(1);

      // Año bisiesto (2024 tiene 29 de febrero) vs no bisiesto (2026)
      expect(calcularDiasCivilesEntre('2024-02-28', '2024-03-01')).toBe(2);
      expect(calcularDiasCivilesEntre('2026-02-28', '2026-03-01')).toBe(1);
      expect(calcularDiasCivilesEntre('2024-02-29', '2025-02-28')).toBe(365);

      // Fechas pasadas dan diferencia negativa exacta
      expect(calcularDiasCivilesEntre('2026-08-15', '2026-08-12')).toBe(-3);
    });

    it('evita desfases de ±1 día en transiciones DST de Europe/Madrid y zonas de América', () => {
      // Cambio a horario de verano en Europe/Madrid (29 mar 2026, día de 23 horas)
      const claveAntesVerano = obtenerClaveDiaCivilIana(
        new Date('2026-03-28T12:00:00Z'),
        'Europe/Madrid'
      );
      const claveDespuesVerano = obtenerClaveDiaCivilIana(
        new Date('2026-03-30T12:00:00Z'),
        'Europe/Madrid'
      );
      expect(calcularDiasCivilesEntre(claveAntesVerano, claveDespuesVerano)).toBe(2);

      // Cambio a horario de invierno en Europe/Madrid (25 oct 2026, día de 25 horas)
      const claveAntesInvierno = obtenerClaveDiaCivilIana(
        new Date('2026-10-24T12:00:00Z'),
        'Europe/Madrid'
      );
      const claveDespuesInvierno = obtenerClaveDiaCivilIana(
        new Date('2026-10-26T12:00:00Z'),
        'Europe/Madrid'
      );
      expect(calcularDiasCivilesEntre(claveAntesInvierno, claveDespuesInvierno)).toBe(2);

      // Zona horaria de Sudamérica (America/Argentina/Buenos_Aires, UTC-3)
      const claveBaInicio = obtenerClaveDiaCivilIana(
        new Date('2026-08-12T02:30:00Z'), // 23:30 del 11 ago en Buenos Aires
        'America/Argentina/Buenos_Aires'
      );
      const claveBaFin = obtenerClaveDiaCivilIana(
        new Date('2026-08-13T02:30:00Z'), // 23:30 del 12 ago en Buenos Aires
        'America/Argentina/Buenos_Aires'
      );
      expect(claveBaInicio).toBe('2026-08-11');
      expect(claveBaFin).toBe('2026-08-12');
      expect(calcularDiasCivilesEntre(claveBaInicio, claveBaFin)).toBe(1);
    });

    it('degrada sin NaN ante fechas inválidas o bisiestos inexistentes', () => {
      expect(calcularDiasCivilesEntre('2026-02-29', '2026-03-01')).toBe(0);
      expect(calcularDiasCivilesEntre('invalida', '2026-03-01')).toBe(0);
      expect(calcularDiasCivilesEntre('2026-03-01', '')).toBe(0);
      expect(Number.isNaN(calcularDiasCivilesEntre('x', 'y'))).toBe(false);
    });

    it('formatea las cuentas atrás compactas en español', () => {
      expect(formatearCuentaAtrasHito(0)).toBe('Hoy');
      expect(formatearCuentaAtrasHito(1)).toBe('Mañana');
      expect(formatearCuentaAtrasHito(2)).toBe('En 2 días');
      expect(formatearCuentaAtrasHito(19)).toBe('En 19 días');
      expect(formatearCuentaAtrasHito(-3)).toBe('Hoy');
      expect(formatearCuentaAtrasHito(Number.NaN)).toBe('Hoy');
    });
  });

  describe('obtenerResumenProximosHitos', () => {
    it('prioriza eventos visibles de alto interés (eclipses/Perseidas en agosto 2026 en Madrid), acota a 3 y ordena cronológicamente', () => {
      const resumen = obtenerResumenProximosHitos({
        claveDiaCivilInicio: '2026-08-01',
        latitud: 39.68,
        longitud: -0.27,
        elevacionMetros: 45,
        zonaHorariaIana: 'Europe/Madrid',
        mesesVentana: 3,
      });

      expect(resumen.claveDiaCivilReferencia).toBe('2026-08-01');
      expect(resumen.hitos).toHaveLength(3);
      expect(resumen.totalEclipsesVisiblesProximos).toBeGreaterThanOrEqual(2);

      // Todos los seleccionados en agosto 2026 en Madrid deben ser visibles localmente
      for (const hito of resumen.hitos) {
        expect(hito.efemeride.visibilidadLocal).not.toBe('no_visible');
        expect(hito.diasHastaHito).toBeGreaterThanOrEqual(0);
        expect(hito.esSimulable).toBe(Boolean(hito.efemeride.eclipse));
      }

      // Debe incluir el eclipse solar visible del 12 de agosto de 2026 como simulable
      const eclipseSolar = resumen.hitos.find(
        (h) =>
          h.efemeride.categoria === 'eclipse_solar' &&
          h.efemeride.claveDiaCivil === '2026-08-12'
      );
      expect(eclipseSolar).toBeDefined();
      expect(eclipseSolar?.diasHastaHito).toBe(11);
      expect(eclipseSolar?.etiquetaCuentaAtras).toBe('En 11 días');
      expect(eclipseSolar?.esSimulable).toBe(true);

      // Orden cronológico estricto por instantePicoIsoUtc
      for (let i = 1; i < resumen.hitos.length; i += 1) {
        const previoMs = Date.parse(resumen.hitos[i - 1].efemeride.instantePicoIsoUtc);
        const actualMs = Date.parse(resumen.hitos[i].efemeride.instantePicoIsoUtc);
        expect(actualMs).toBeGreaterThanOrEqual(previoMs);
      }
    });

    it('excluye el eclipse solar no visible en Buenos Aires en favor de eventos realmente visibles allí', () => {
      const resumenSur = obtenerResumenProximosHitos({
        claveDiaCivilInicio: '2026-08-01',
        latitud: -34.6,
        longitud: -58.38,
        elevacionMetros: 25,
        zonaHorariaIana: 'America/Argentina/Buenos_Aires',
        mesesVentana: 3,
      });

      expect(resumenSur.hitos).toHaveLength(3);
      for (const hito of resumenSur.hitos) {
        expect(hito.efemeride.visibilidadLocal).not.toBe('no_visible');
      }
      // El eclipse solar del 12 ago 2026 no es visible en Buenos Aires, no debe desplazar hitos visibles
      expect(
        resumenSur.hitos.some(
          (h) =>
            h.efemeride.categoria === 'eclipse_solar' &&
            h.efemeride.instantePicoIsoUtc.startsWith('2026-08-12')
        )
      ).toBe(false);
    });

    it('respeta el límite máximo de 3 y degrada de forma segura ante entradas límite', () => {
      const conLimiteAlto = obtenerResumenProximosHitos(
        {
          claveDiaCivilInicio: '2026-05-01',
          latitud: 39.68,
          longitud: -0.27,
          zonaHorariaIana: 'Europe/Madrid',
        },
        10
      );
      expect(conLimiteAlto.hitos.length).toBeLessThanOrEqual(3);

      const conLimiteDos = obtenerResumenProximosHitos(
        {
          claveDiaCivilInicio: '2026-05-01',
          latitud: 39.68,
          longitud: -0.27,
          zonaHorariaIana: 'Europe/Madrid',
        },
        2
      );
      expect(conLimiteDos.hitos).toHaveLength(2);

      const conLimiteCero = obtenerResumenProximosHitos(
        {
          claveDiaCivilInicio: '2026-05-01',
          latitud: 39.68,
          longitud: -0.27,
          zonaHorariaIana: 'Europe/Madrid',
        },
        0
      );
      expect(conLimiteCero.hitos).toEqual([]);
      expect(conLimiteCero.totalEclipsesVisiblesProximos).toBe(0);

      const conLimiteNaN = obtenerResumenProximosHitos(
        {
          claveDiaCivilInicio: '2026-05-01',
          latitud: 39.68,
          longitud: -0.27,
          zonaHorariaIana: 'Europe/Madrid',
        },
        Number.NaN
      );
      expect(conLimiteNaN.hitos).toEqual([]);

      // Entradas corruptas de coordenadas, clave civil y zona IANA no deben lanzar errores
      const degradado = obtenerResumenProximosHitos({
        claveDiaCivilInicio: 'fecha-corrupta',
        latitud: Number.NaN,
        longitud: Number.POSITIVE_INFINITY,
        elevacionMetros: Number.NaN,
        zonaHorariaIana: 'Zona/Desconocida',
        mesesVentana: 2,
      });
      expect(degradado.claveDiaCivilReferencia).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(degradado.hitos.length).toBeLessThanOrEqual(3);
    });
  });
});

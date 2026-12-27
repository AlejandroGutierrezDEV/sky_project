// @vitest-environment node

import { afterEach, describe, expect, it } from 'vitest';
import type { EstadoVisualLunaJupiter } from '../../../types/astronomy';
import {
  UMBRAL_ANILLOS_CANTO_DEG,
  calcularEventosGalileanosDia,
  calcularSnapshotJupiterSaturno,
  limpiarCacheFenomenosPlanetarios,
} from '../fenomenosPlanetarios';
import { obtenerLimitesDiaCivilUTC } from '../../lunarCalculations';

const ESTADOS_VALIDOS: ReadonlySet<EstadoVisualLunaJupiter> = new Set([
  'visible',
  'transito_disco',
  'ocultacion_detras',
  'eclipse_sombra',
]);

describe('fenomenosPlanetarios — Júpiter (lunas galileanas) y Saturno (anillos)', () => {
  afterEach(() => {
    limpiarCacheFenomenosPlanetarios();
  });

  it('devuelve coordenadas finitas sin NaN y estados coherentes para las 4 lunas galileanas', () => {
    const fecha = new Date('2026-07-15T22:00:00Z');
    const snap = calcularSnapshotJupiterSaturno(fecha, 'Europe/Madrid');

    expect(snap.instanteIsoUtc).toBe('2026-07-15T22:00:00.000Z');
    expect(snap.horaLocalTexto).toBe('00:00');
    expect(snap.jupiter.lunas).toHaveLength(4);
    expect(snap.jupiter.lunas.map((l) => l.nombre)).toEqual([
      'Io',
      'Europa',
      'Ganímedes',
      'Calisto',
    ]);

    const maximosRj = [7, 11, 17, 29];
    snap.jupiter.lunas.forEach((luna, idx) => {
      expect(Number.isFinite(luna.xRadios)).toBe(true);
      expect(Number.isFinite(luna.yRadios)).toBe(true);
      expect(Number.isFinite(luna.zRadios)).toBe(true);
      expect(Number.isFinite(luna.distanciaAparenteRadios)).toBe(true);
      expect(luna.distanciaAparenteRadios).toBeGreaterThanOrEqual(0);
      expect(luna.distanciaAparenteRadios).toBeLessThanOrEqual(maximosRj[idx]);
      expect(ESTADOS_VALIDOS.has(luna.estado)).toBe(true);
      expect(luna.enTransito).toBe(luna.estado === 'transito_disco');
    });

    expect(snap.jupiter.meridianoCentralSysIIDeg).toBeGreaterThanOrEqual(0);
    expect(snap.jupiter.meridianoCentralSysIIDeg).toBeLessThan(360);
    expect(typeof snap.jupiter.granManchaRojaVisible).toBe('boolean');
    expect(snap.jupiter.diametroAngularArcsec).toBeGreaterThan(28);
    expect(snap.jupiter.diametroAngularArcsec).toBeLessThan(52);
  });

  it('detecta eventos de tránsito y ocultación en orden cronológico estricto dentro del día civil', () => {
    // Io completa una órbita cada 1.77 días, así que en 4 días consecutivos siempre hay eventos reales
    const dias = ['2026-07-15', '2026-07-16', '2026-07-17', '2026-07-18'];
    let totalEventos = 0;

    for (const dia of dias) {
      const eventos = calcularEventosGalileanosDia(dia, 'Europe/Madrid');
      totalEventos += eventos.length;

      const limites = obtenerLimitesDiaCivilUTC(new Date(`${dia}T12:00:00Z`), 'Europe/Madrid');
      const inicioMs = limites.inicioDiaUTC.getTime();
      const finMs = limites.finDiaUTC.getTime();

      for (let i = 0; i < eventos.length; i += 1) {
        const actual = eventos[i];
        const msActual = Date.parse(actual.instanteIsoUtc);
        expect(Number.isFinite(msActual)).toBe(true);
        expect(msActual).toBeGreaterThanOrEqual(inicioMs);
        expect(msActual).toBeLessThan(finMs);
        expect(actual.horaLocalTexto).toMatch(/^\d{2}:\d{2}$/);
        expect(actual.descripcion.length).toBeGreaterThan(10);

        if (i > 0) {
          const msPrevio = Date.parse(eventos[i - 1].instanteIsoUtc);
          expect(msActual).toBeGreaterThanOrEqual(msPrevio);
        }
      }
    }

    expect(totalEventos).toBeGreaterThan(0);

    // Comprobar determinismo de caché LRU devolviendo copia independiente
    const primeraLlamada = calcularEventosGalileanosDia('2026-07-16', 'Europe/Madrid');
    const segundaLlamada = calcularEventosGalileanosDia('2026-07-16', 'Europe/Madrid');
    expect(segundaLlamada).toEqual(primeraLlamada);
    expect(segundaLlamada).not.toBe(primeraLlamada);
  });

  it('calcula inclinación realista de los anillos de Saturno (-27°..+27°) y clasifica norte, sur y canto', () => {
    // Verano boreal de Saturno en 2017: polo norte inclinado hacia la Tierra
    const snapNorte = calcularSnapshotJupiterSaturno(new Date('2017-06-15T12:00:00Z'), 'UTC');
    expect(snapNorte.saturno.inclinacionAnillosDeg).toBeGreaterThan(20);
    expect(snapNorte.saturno.inclinacionAnillosDeg).toBeLessThanOrEqual(27.5);
    expect(snapNorte.saturno.hemisferioVisible).toBe('norte');
    expect(snapNorte.saturno.razonAspectoAnillo).toBeCloseTo(
      Math.abs(Math.sin((snapNorte.saturno.inclinacionAnillosDeg * Math.PI) / 180)),
      3
    );

    // Cruce del plano de los anillos en marzo de 2025: de canto (|B| < 1.5°)
    const snapCanto = calcularSnapshotJupiterSaturno(new Date('2025-03-23T16:00:00Z'), 'UTC');
    expect(Math.abs(snapCanto.saturno.inclinacionAnillosDeg)).toBeLessThan(
      UMBRAL_ANILLOS_CANTO_DEG
    );
    expect(snapCanto.saturno.hemisferioVisible).toBe('canto');
    expect(snapCanto.saturno.diametroAngularArcsec).toBeGreaterThan(14);
    expect(snapCanto.saturno.diametroAngularArcsec).toBeLessThan(22);

    // Máxima apertura austral en 2032: polo sur inclinado hacia la Tierra
    const snapSur = calcularSnapshotJupiterSaturno(new Date('2032-06-15T12:00:00Z'), 'UTC');
    expect(snapSur.saturno.inclinacionAnillosDeg).toBeLessThan(-20);
    expect(snapSur.saturno.inclinacionAnillosDeg).toBeGreaterThanOrEqual(-27.5);
    expect(snapSur.saturno.hemisferioVisible).toBe('sur');
  });

  it('respeta la zona horaria IANA explícita en días de cambio de horario (DST)', () => {
    // 2026-03-29: cambio de invierno (UTC+1) a verano (UTC+2) en Europe/Madrid a las 01:00 UTC
    const antesCambioUtc = new Date('2026-03-29T00:30:00Z');
    const despuesCambioUtc = new Date('2026-03-29T01:30:00Z');

    const snapMadridAntes = calcularSnapshotJupiterSaturno(antesCambioUtc, 'Europe/Madrid');
    const snapMadridDespues = calcularSnapshotJupiterSaturno(despuesCambioUtc, 'Europe/Madrid');
    const snapNyDespues = calcularSnapshotJupiterSaturno(despuesCambioUtc, 'America/New_York');

    expect(snapMadridAntes.horaLocalTexto).toBe('01:30');
    expect(snapMadridDespues.horaLocalTexto).toBe('03:30');
    // En 2026-03-29 Nueva York ya está en EDT (UTC-4) -> 01:30Z son las 21:30 del día previo
    expect(snapNyDespues.horaLocalTexto).toBe('21:30');

    // Los eventos del día DST de 23h en Europe/Madrid se acotan y ordenan sin errores ni NaN
    const eventosDstPrimavera = calcularEventosGalileanosDia('2026-03-29', 'Europe/Madrid');
    const eventosDstOtono = calcularEventosGalileanosDia('2026-10-25', 'Europe/Madrid');

    for (const lista of [eventosDstPrimavera, eventosDstOtono]) {
      for (let i = 1; i < lista.length; i += 1) {
        expect(Date.parse(lista[i].instanteIsoUtc)).toBeGreaterThanOrEqual(
          Date.parse(lista[i - 1].instanteIsoUtc)
        );
      }
    }
  });

  it('degrada de forma segura ante fecha inválida (NaN) o zona horaria IANA desconocida', () => {
    const snapInvalido = calcularSnapshotJupiterSaturno(
      new Date(Number.NaN),
      'Zona/Inexistente'
    );

    expect(snapInvalido.horaLocalTexto).toMatch(/^\d{2}:\d{2}$/);
    expect(snapInvalido.jupiter.lunas).toHaveLength(4);
    for (const luna of snapInvalido.jupiter.lunas) {
      expect(Number.isFinite(luna.xRadios)).toBe(true);
      expect(Number.isFinite(luna.yRadios)).toBe(true);
      expect(Number.isFinite(luna.zRadios)).toBe(true);
      expect(Number.isFinite(luna.distanciaAparenteRadios)).toBe(true);
    }
    expect(Number.isFinite(snapInvalido.jupiter.meridianoCentralSysIIDeg)).toBe(true);
    expect(Number.isFinite(snapInvalido.jupiter.diametroAngularArcsec)).toBe(true);
    expect(Number.isFinite(snapInvalido.saturno.inclinacionAnillosDeg)).toBe(true);
    expect(Number.isFinite(snapInvalido.saturno.diametroAngularArcsec)).toBe(true);
    expect(Number.isFinite(snapInvalido.saturno.razonAspectoAnillo)).toBe(true);
  });
});

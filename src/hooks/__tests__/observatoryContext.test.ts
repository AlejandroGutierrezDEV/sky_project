import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
  },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider, useObservatorio } from '../../context/ObservatoryContext';
import { COLOR_TEMA_META } from '../useTemaVisual';
import {
  obtenerClaveDiaCivil,
  obtenerFechaReferenciaDiaCivil,
} from '../../utils/lunarCalculations';

function ConsumidorPrueba() {
  const estado = useObservatorio();
  return createElement(
    'div',
    {
      'data-clave-dia': estado.claveDiaCivil,
      'data-tema': estado.tema,
      'data-seccion': estado.seccionActiva,
    },
    `${estado.ubicacion.nombre}|${estado.claveDiaCivil}|${String(estado.timeLapseActivo)}|${estado.seccionActiva}`
  );
}

describe('ObservatoryContext y estabilidad de claveDiaCivil en Time-Lapse', () => {
  it('lanza un error descriptivo en español cuando useObservatorio se invoca fuera del proveedor', () => {
    expect(() => renderToStaticMarkup(createElement(ConsumidorPrueba))).toThrow(
      /ObservatoryProvider/i
    );
  });

  it('provee EstadoObservatorio con claveDiaCivil calculada en la zona IANA activa', () => {
    const instante = new Date('2026-11-30T23:30:00Z'); // 00:30 del 2026-12-01 en Europe/Madrid (UTC+1)
    const html = renderToStaticMarkup(
      createElement(ObservatoryProvider, {
        fechaInicial: instante,
        children: createElement(ConsumidorPrueba),
      })
    );

    expect(html).toContain('data-clave-dia="2026-12-01"');
    expect(html).toContain('data-seccion="cielo"');
    expect(html).toContain('2026-12-01|false|cielo');
  });

  it('mantiene claveDiaCivil idéntica durante el avance por segundos del Time-Lapse dentro del mismo día civil', () => {
    const zonaMadrid = 'Europe/Madrid';
    // 20:00 UTC = 21:00 CET del 2026-11-30; avanzamos 120 pasos de +1 segundo y 6 pasos de +15 min
    const baseMs = new Date('2026-11-30T20:00:00Z').getTime();
    const claveInicial = obtenerClaveDiaCivil(new Date(baseMs), zonaMadrid);
    expect(claveInicial).toBe('2026-11-30');

    for (let segundo = 1; segundo <= 120; segundo += 1) {
      const instanteSegundo = new Date(baseMs + segundo * 1000);
      expect(obtenerClaveDiaCivil(instanteSegundo, zonaMadrid)).toBe(claveInicial);
    }

    for (let paso = 1; paso <= 6; paso += 1) {
      const instanteQuinceMin = new Date(baseMs + paso * 15 * 60_000);
      expect(obtenerClaveDiaCivil(instanteQuinceMin, zonaMadrid)).toBe(claveInicial);
    }

    // Al cruzar las 23:00 UTC (00:00 CET en Madrid), cambia exactamente al día civil siguiente
    const trasMedianocheLocal = new Date('2026-11-30T23:00:01Z');
    expect(obtenerClaveDiaCivil(trasMedianocheLocal, zonaMadrid)).toBe('2026-12-01');

    // Mientras tanto en Santiago de Chile (UTC-3), ese mismo instante sigue siendo 2026-11-30 (20:00 local)
    expect(obtenerClaveDiaCivil(trasMedianocheLocal, 'America/Santiago')).toBe(
      '2026-11-30'
    );

    const mediodiaA = obtenerFechaReferenciaDiaCivil(claveInicial, zonaMadrid, 12);
    const mediodiaB = obtenerFechaReferenciaDiaCivil(
      obtenerClaveDiaCivil(new Date(baseMs + 45 * 60_000), zonaMadrid),
      zonaMadrid,
      12
    );
    expect(mediodiaA.getTime()).toBe(mediodiaB.getTime());
  });

  it('define la paleta exacta de <meta name="theme-color"> para los tres temas', () => {
    expect(COLOR_TEMA_META).toEqual({
      oscuro: '#020617',
      claro: '#dbeafe',
      rojo: '#000000',
    });
  });
});

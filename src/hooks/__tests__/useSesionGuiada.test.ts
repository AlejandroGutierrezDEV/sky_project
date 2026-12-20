// @vitest-environment jsdom

import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  Haptics: { impact: vi.fn(async () => undefined) },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider, useObservatorio } from '../../context/ObservatoryContext';
import type { Ubicacion } from '../../types/astronomy';
import {
  ALTITUD_MINIMA_SESION_DEG,
  CLAVE_SESION_GUIADA,
  MAX_OBJETIVOS_SESION_GUIADA,
  MIN_OBJETIVOS_SESION_GUIADA,
  calcularObjetivosSesionGuiada,
  guardarEstadoSesionGuiadaEnStorage,
  leerEstadoSesionGuiadaGuardado,
  parsearEstadoSesionGuiada,
  useSesionGuiada,
} from '../useSesionGuiada';

const UBICACION_MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Madrid',
  bortle: 4,
  timezone: 'Europe/Madrid',
};

function ConsumidorSesionGuiada() {
  const { establecerFecha, claveDiaCivil } = useObservatorio();
  const sesion = useSesionGuiada();

  return createElement(
    'div',
    null,
    createElement('span', { 'data-testid': 'clave-dia' }, claveDiaCivil),
    createElement('span', { 'data-testid': 'fase' }, sesion.faseActiva),
    createElement('span', { 'data-testid': 'total-objetivos' }, String(sesion.objetivos.length)),
    createElement('span', { 'data-testid': 'total-observados' }, String(sesion.totalObservados)),
    createElement('span', { 'data-testid': 'notas' }, sesion.notasRapidasSesion),
    createElement(
      'button',
      { type: 'button', onClick: () => sesion.setFaseActiva('observacion_objetivos') },
      'Ir a objetivos'
    ),
    createElement(
      'button',
      {
        type: 'button',
        onClick: () => {
          const primero = sesion.objetivos[0];
          if (primero) sesion.marcarObjetivoObservado(primero.id);
        },
      },
      'Observar primero'
    ),
    createElement(
      'button',
      { type: 'button', onClick: () => sesion.setNotasRapidasSesion('Cielo muy transparente') },
      'Guardar nota'
    ),
    createElement(
      'button',
      {
        type: 'button',
        onClick: () => establecerFecha(new Date('2026-12-20T12:00:00Z')),
      },
      'Cambiar dia'
    )
  );
}

describe('useSesionGuiada', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('calcula entre 5 y 8 objetivos sobre 15° con culminación IANA y consejo óptico', () => {
    const fecha = new Date('2026-12-18T12:00:00Z');
    const objetivos = calcularObjetivosSesionGuiada({
      fechaReferencia: fecha,
      ubicacion: UBICACION_MADRID,
      escalaBortle: 4,
    });

    expect(objetivos.length).toBeGreaterThanOrEqual(MIN_OBJETIVOS_SESION_GUIADA);
    expect(objetivos.length).toBeLessThanOrEqual(MAX_OBJETIVOS_SESION_GUIADA);

    for (const obj of objetivos) {
      expect(obj.altitudActualDeg).toBeGreaterThanOrEqual(ALTITUD_MINIMA_SESION_DEG);
      expect(obj.horaCulminacionTexto).toMatch(/^\d{2}:\d{2}$/);
      expect(obj.consejoOptico.trim().length).toBeGreaterThan(10);
    }
  });

  it('prioriza objetivos más brillantes cuando la escala Bortle es urbana (>= 6)', () => {
    const fecha = new Date('2026-12-18T12:00:00Z');
    const objetivosOscuros = calcularObjetivosSesionGuiada({
      fechaReferencia: fecha,
      ubicacion: UBICACION_MADRID,
      escalaBortle: 2,
    });
    const objetivosUrbanos = calcularObjetivosSesionGuiada({
      fechaReferencia: fecha,
      ubicacion: { ...UBICACION_MADRID, bortle: 8 },
      escalaBortle: 8,
    });

    expect(objetivosUrbanos.length).toBeGreaterThanOrEqual(MIN_OBJETIVOS_SESION_GUIADA);
    const mediaMagOscuro =
      objetivosOscuros.reduce((acc, o) => acc + o.magnitud, 0) / objetivosOscuros.length;
    const mediaMagUrbano =
      objetivosUrbanos.reduce((acc, o) => acc + o.magnitud, 0) / objetivosUrbanos.length;

    // Magnitud menor significa astros más brillantes
    expect(mediaMagUrbano).toBeLessThanOrEqual(mediaMagOscuro);
  });

  it('reinicia limpiamente el estado persistido cuando cambia claveDiaCivil o hay JSON corrupto', () => {
    const guardadoAyer = JSON.stringify({
      claveDiaCivil: '2026-12-17',
      faseActiva: 'observacion_objetivos',
      checklistPreparacion: { filtro_rojo: true },
      idsObjetivosObservados: ['M42', 'Jupiter'],
      notasRapidasSesion: 'Notas de ayer',
    });

    const hoy = parsearEstadoSesionGuiada(guardadoAyer, '2026-12-18');
    expect(hoy.claveDiaCivil).toBe('2026-12-18');
    expect(hoy.faseActiva).toBe('preparacion');
    expect(hoy.idsObjetivosObservados).toEqual([]);
    expect(hoy.notasRapidasSesion).toBe('');
    expect(hoy.checklistPreparacion).toEqual({});

    const mismoDia = parsearEstadoSesionGuiada(guardadoAyer, '2026-12-17');
    expect(mismoDia.faseActiva).toBe('observacion_objetivos');
    expect(mismoDia.idsObjetivosObservados).toEqual(['M42', 'Jupiter']);
    expect(mismoDia.notasRapidasSesion).toBe('Notas de ayer');

    const corrupto = parsearEstadoSesionGuiada('{json_roto', '2026-12-18');
    expect(corrupto.faseActiva).toBe('preparacion');
    expect(corrupto.idsObjetivosObservados).toEqual([]);
  });

  it('persiste el progreso en localStorage y se reinicia al cambiar claveDiaCivil en ObservatoryProvider', () => {
    render(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date('2026-12-18T12:00:00Z'),
        children: createElement(ConsumidorSesionGuiada),
      })
    );

    expect(screen.getByTestId('fase').textContent).toBe('preparacion');
    expect(Number(screen.getByTestId('total-objetivos').textContent)).toBeGreaterThanOrEqual(
      MIN_OBJETIVOS_SESION_GUIADA
    );

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Ir a objetivos' }));
      fireEvent.click(screen.getByRole('button', { name: 'Observar primero' }));
      fireEvent.click(screen.getByRole('button', { name: 'Guardar nota' }));
    });

    expect(screen.getByTestId('fase').textContent).toBe('observacion_objetivos');
    expect(screen.getByTestId('total-observados').textContent).toBe('1');
    expect(screen.getByTestId('notas').textContent).toBe('Cielo muy transparente');
    expect(window.localStorage.getItem(CLAVE_SESION_GUIADA)).toContain('Cielo muy transparente');

    // Cambiar de día civil debe reiniciar la sesión para la nueva noche
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar dia' }));
    });

    expect(screen.getByTestId('clave-dia').textContent).toBe('2026-12-20');
    expect(screen.getByTestId('fase').textContent).toBe('preparacion');
    expect(screen.getByTestId('total-observados').textContent).toBe('0');
    expect(screen.getByTestId('notas').textContent).toBe('');
  }, 15000);

  it('recupera estado seguro ante null, arrays, tipos inesperados y errores de localStorage', () => {
    const cargasInvalidas: readonly (string | null)[] = [
      null,
      '',
      'null',
      '[]',
      '123',
      '"texto"',
      JSON.stringify({
        claveDiaCivil: 20261218,
        faseActiva: 99,
        checklistPreparacion: ['invalido'],
        idsObjetivosObservados: 'M42',
        notasRapidasSesion: 42,
      }),
    ];

    for (const carga of cargasInvalidas) {
      const recuperado = parsearEstadoSesionGuiada(carga, '2026-12-18');
      expect(recuperado.claveDiaCivil).toBe('2026-12-18');
      expect(recuperado.faseActiva).toBe('preparacion');
      expect(recuperado.checklistPreparacion).toEqual({});
      expect(recuperado.idsObjetivosObservados).toEqual([]);
      expect(recuperado.notasRapidasSesion).toBe('');
    }

    // Mismo día civil con subcampos parcialmente corruptos: filtra tipos inválidos y conserva los válidos sin duplicar
    const parcialCorrupto = JSON.stringify({
      claveDiaCivil: '2026-12-18',
      faseActiva: 'fase_inexistente',
      checklistPreparacion: {
        filtro_rojo: true,
        mal_valor: 'si',
        numero: 1,
      },
      idsObjetivosObservados: ['M42', 123, null, '', 'M42', '  Jupiter  '],
      notasRapidasSesion: 999,
    });

    const saneado = parsearEstadoSesionGuiada(parcialCorrupto, '2026-12-18');
    expect(saneado.faseActiva).toBe('preparacion');
    expect(saneado.checklistPreparacion).toEqual({ filtro_rojo: true });
    expect(saneado.idsObjetivosObservados).toEqual(['M42', 'Jupiter']);
    expect(saneado.notasRapidasSesion).toBe('');

    // Excepciones al leer o guardar en localStorage no deben romper la aplicación
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('SecurityError');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });

    expect(() => leerEstadoSesionGuiadaGuardado('2026-12-18')).not.toThrow();
    expect(leerEstadoSesionGuiadaGuardado('2026-12-18').faseActiva).toBe('preparacion');
    expect(() => guardarEstadoSesionGuiadaEnStorage(saneado)).not.toThrow();

    getSpy.mockRestore();
    setSpy.mockRestore();
  });

  it('reinicia la sesión al cruzar la medianoche local IANA (23:30 → 00:30 en Europe/Madrid)', () => {
    function ConsumidorCruceMedianoche() {
      const { establecerFecha, claveDiaCivil } = useObservatorio();
      const sesion = useSesionGuiada();

      return createElement(
        'div',
        null,
        createElement('span', { 'data-testid': 'clave-iana' }, claveDiaCivil),
        createElement('span', { 'data-testid': 'fase-iana' }, sesion.faseActiva),
        createElement('span', { 'data-testid': 'obs-iana' }, String(sesion.totalObservados)),
        createElement(
          'button',
          { type: 'button', onClick: () => sesion.setFaseActiva('cierre_cuaderno') },
          'Avanzar cierre'
        ),
        createElement(
          'button',
          {
            type: 'button',
            onClick: () => {
              const primero = sesion.objetivos[0];
              if (primero) sesion.marcarObjetivoObservado(primero.id);
            },
          },
          'Marcar primero'
        ),
        createElement(
          'button',
          {
            type: 'button',
            // 2026-12-18T23:30:00Z corresponde a 00:30 del 2026-12-19 en Europe/Madrid (UTC+1)
            onClick: () => establecerFecha(new Date('2026-12-18T23:30:00Z')),
          },
          'Cruzar medianoche'
        )
      );
    }

    // 2026-12-18T22:30:00Z corresponde a 23:30 del 2026-12-18 en Europe/Madrid
    render(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date('2026-12-18T22:30:00Z'),
        children: createElement(ConsumidorCruceMedianoche),
      })
    );

    expect(screen.getByTestId('clave-iana').textContent).toBe('2026-12-18');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Avanzar cierre' }));
      fireEvent.click(screen.getByRole('button', { name: 'Marcar primero' }));
    });

    expect(screen.getByTestId('fase-iana').textContent).toBe('cierre_cuaderno');
    expect(screen.getByTestId('obs-iana').textContent).toBe('1');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Cruzar medianoche' }));
    });

    expect(screen.getByTestId('clave-iana').textContent).toBe('2026-12-19');
    expect(screen.getByTestId('fase-iana').textContent).toBe('preparacion');
    expect(screen.getByTestId('obs-iana').textContent).toBe('0');
  }, 15000);
});

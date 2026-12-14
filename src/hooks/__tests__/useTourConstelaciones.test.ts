// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Ubicacion } from '../../types/astronomy';
import {
  ALTITUD_MINIMA_TOUR_DEG,
  MAXIMO_PASOS_TOUR,
  MINIMO_PASOS_TOUR,
  calcularComponenteOesteAEste,
  useTourConstelaciones,
} from '../useTourConstelaciones';

const MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Madrid',
  bortle: 5,
  timezone: 'Europe/Madrid',
};

const SANTIAGO: Ubicacion = {
  latitud: -33.4489,
  longitud: -70.6693,
  altitud: 570,
  nombre: 'Santiago',
  bortle: 4,
  timezone: 'America/Santiago',
};

describe('useTourConstelaciones', () => {
  it('selecciona 6–8 constelaciones prominentes sobre 16° ordenadas de Oeste a Este por claveDiaCivil', () => {
    const { result, rerender } = renderHook(
      ({ claveDiaCivil }: { claveDiaCivil: string }) =>
        useTourConstelaciones({
          claveDiaCivil,
          ubicacion: MADRID,
          horaLocalReferencia: 22,
        }),
      { initialProps: { claveDiaCivil: '2026-12-14' } }
    );

    const listaInvierno = result.current.constelaciones;
    expect(listaInvierno.length).toBeGreaterThanOrEqual(MINIMO_PASOS_TOUR);
    expect(listaInvierno.length).toBeLessThanOrEqual(MAXIMO_PASOS_TOUR);

    // Todas sobre el horizonte (>= 16°) y ordenadas estrictamente de Oeste a Este
    let componenteAnterior = Number.NEGATIVE_INFINITY;
    for (const constelacion of listaInvierno) {
      expect(constelacion.centroAltitud).toBeGreaterThanOrEqual(ALTITUD_MINIMA_TOUR_DEG);
      const comp = calcularComponenteOesteAEste(
        constelacion.centroAltitud,
        constelacion.centroAcimut
      );
      expect(comp).toBeGreaterThanOrEqual(componenteAnterior - 1e-4);
      componenteAnterior = comp;
    }

    // Memoización estable con la misma claveDiaCivil
    rerender({ claveDiaCivil: '2026-12-14' });
    expect(result.current.constelaciones).toBe(listaInvierno);

    // Al cambiar a verano (junio), el cielo y la secuencia de constelaciones cambian
    rerender({ claveDiaCivil: '2026-06-15' });
    const codigosInvierno = listaInvierno.map((c) => c.codigo);
    const codigosVerano = result.current.constelaciones.map((c) => c.codigo);
    expect(codigosVerano).not.toEqual(codigosInvierno);
    for (const constelacion of result.current.constelaciones) {
      expect(constelacion.centroAltitud).toBeGreaterThanOrEqual(ALTITUD_MINIMA_TOUR_DEG);
    }
  });

  it('gestiona el ciclo de vida del tour (iniciar, siguiente, anterior y salir) sin desbordar índices', () => {
    const { result } = renderHook(() =>
      useTourConstelaciones({
        claveDiaCivil: '2026-12-14',
        ubicacion: MADRID,
        horaLocalReferencia: 22,
      })
    );

    expect(result.current.activo).toBe(false);
    expect(result.current.constelacionActual).toBeNull();

    act(() => {
      result.current.iniciarTour();
    });
    expect(result.current.activo).toBe(true);
    expect(result.current.indiceActivo).toBe(0);
    expect(result.current.constelacionActual?.codigo).toBe(
      result.current.constelaciones[0].codigo
    );

    // Paso anterior desde 0 se mantiene acotado en 0
    act(() => {
      result.current.pasoAnterior();
    });
    expect(result.current.indiceActivo).toBe(0);

    // Avanzar al paso 1 y volver al paso 0
    act(() => {
      result.current.siguientePaso();
    });
    expect(result.current.indiceActivo).toBe(1);
    expect(result.current.constelacionActual?.codigo).toBe(
      result.current.constelaciones[1].codigo
    );

    act(() => {
      result.current.pasoAnterior();
    });
    expect(result.current.indiceActivo).toBe(0);

    // Cerrar tour
    act(() => {
      result.current.cerrarTour();
    });
    expect(result.current.activo).toBe(false);
    expect(result.current.constelacionActual).toBeNull();
  });

  it('funciona también en el hemisferio sur respetando la zona horaria IANA', () => {
    const { result } = renderHook(() =>
      useTourConstelaciones({
        claveDiaCivil: '2026-06-15',
        ubicacion: SANTIAGO,
        horaLocalReferencia: 22,
      })
    );

    expect(result.current.constelaciones.length).toBeGreaterThanOrEqual(MINIMO_PASOS_TOUR);
    expect(result.current.constelaciones.length).toBeLessThanOrEqual(MAXIMO_PASOS_TOUR);
    for (const c of result.current.constelaciones) {
      expect(c.centroAltitud).toBeGreaterThanOrEqual(ALTITUD_MINIMA_TOUR_DEG);
    }
  });
});

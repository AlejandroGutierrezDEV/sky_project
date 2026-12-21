// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  calcularRetrasoEscalonado,
  calcularRetrasoRadial,
  CURVAS_CINETICAS,
  detectarMovimientoReducido,
  MAXIMO_ESCALONADO_DEFECTO_MS,
  PASO_ESCALONADO_DEFECTO_MS,
} from '../movimientoCinetico';

describe('Motor Cinético SSOT (movimientoCinetico)', () => {
  const matchMediaOriginal = window.matchMedia;

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      configurable: true,
      value: matchMediaOriginal,
    });
    vi.restoreAllMocks();
  });

  it('expone curvas cubic-bezier calibradas para todos los perfiles cinéticos', () => {
    expect(CURVAS_CINETICAS.resorte_preciso).toMatch(/^cubic-bezier\(/);
    expect(CURVAS_CINETICAS.desaceleracion_orbital).toMatch(/^cubic-bezier\(/);
    expect(CURVAS_CINETICAS.lineal_calibrada).toMatch(/^cubic-bezier\(/);
  });

  describe('calcularRetrasoEscalonado', () => {
    it('calcula retrasos lineales con valores por defecto y acota a maximoMs', () => {
      expect(calcularRetrasoEscalonado({ indice: 0 })).toBe(0);
      expect(calcularRetrasoEscalonado({ indice: 1 })).toBe(PASO_ESCALONADO_DEFECTO_MS);
      expect(calcularRetrasoEscalonado({ indice: 3 })).toBe(3 * PASO_ESCALONADO_DEFECTO_MS);
      expect(calcularRetrasoEscalonado({ indice: 20 })).toBe(MAXIMO_ESCALONADO_DEFECTO_MS);
    });

    it('sanea índices negativos, NaN, Infinity y aplica inicioMs sin superar maximoMs', () => {
      expect(calcularRetrasoEscalonado({ indice: -5 })).toBe(0);
      expect(calcularRetrasoEscalonado({ indice: Number.NaN })).toBe(0);
      expect(calcularRetrasoEscalonado({ indice: Number.POSITIVE_INFINITY })).toBe(0);

      expect(
        calcularRetrasoEscalonado({ indice: 0, inicioMs: 60, pasoMs: 40, maximoMs: 280 })
      ).toBe(60);
      expect(
        calcularRetrasoEscalonado({ indice: 2, inicioMs: 60, pasoMs: 40, maximoMs: 280 })
      ).toBe(140);
      expect(
        calcularRetrasoEscalonado({ indice: 10, inicioMs: 60, pasoMs: 40, maximoMs: 280 })
      ).toBe(280);
      expect(
        calcularRetrasoEscalonado({ indice: 0, inicioMs: 400, pasoMs: 40, maximoMs: 280 })
      ).toBe(280);
    });
  });

  describe('calcularRetrasoRadial', () => {
    it('produce simetría exacta desde el centro en una rejilla impar 3×3', () => {
      const retrasos = Array.from({ length: 9 }, (_, indice) =>
        calcularRetrasoRadial({ indice, totalColumnas: 3, totalFilas: 3, pasoMs: 50, maximoMs: 360 })
      );

      // Centro (índice 4) tiene distancia 0
      expect(retrasos[4]).toBe(0);
      // Cruz cardinal (índices 1, 3, 5, 7) a distancia 1 -> 50 ms
      expect(retrasos[1]).toBe(50);
      expect(retrasos[3]).toBe(50);
      expect(retrasos[5]).toBe(50);
      expect(retrasos[7]).toBe(50);
      // Esquinas (índices 0, 2, 6, 8) a distancia sqrt(2) -> ~71 ms
      expect(retrasos[0]).toBe(retrasos[2]);
      expect(retrasos[0]).toBe(retrasos[6]);
      expect(retrasos[0]).toBe(retrasos[8]);
      expect(retrasos[0]).toBeGreaterThan(retrasos[1]);
    });

    it('produce simetría exacta en rejillas pares (2×2 y 4×2) y acota a maximoMs', () => {
      const rejilla2x2 = Array.from({ length: 4 }, (_, indice) =>
        calcularRetrasoRadial({ indice, totalColumnas: 2, totalFilas: 2, pasoMs: 60, maximoMs: 300 })
      );
      expect(new Set(rejilla2x2).size).toBe(1);

      const esquina = calcularRetrasoRadial({
        indice: 0,
        totalColumnas: 4,
        totalFilas: 2,
        pasoMs: 40,
        maximoMs: 280,
      });
      const esquinaOpuesta = calcularRetrasoRadial({
        indice: 7,
        totalColumnas: 4,
        totalFilas: 2,
        pasoMs: 40,
        maximoMs: 280,
      });
      const interiorIzq = calcularRetrasoRadial({
        indice: 1,
        totalColumnas: 4,
        totalFilas: 2,
        pasoMs: 40,
        maximoMs: 280,
      });
      const interiorDer = calcularRetrasoRadial({
        indice: 6,
        totalColumnas: 4,
        totalFilas: 2,
        pasoMs: 40,
        maximoMs: 280,
      });

      expect(esquina).toBe(esquinaOpuesta);
      expect(interiorIzq).toBe(interiorDer);
      expect(esquina).toBeGreaterThan(interiorIzq);

      expect(
        calcularRetrasoRadial({
          indice: 0,
          totalColumnas: 10,
          totalFilas: 10,
          pasoMs: 100,
          maximoMs: 200,
        })
      ).toBe(200);
    });
  });

  describe('detectarMovimientoReducido', () => {
    it('devuelve true o false según prefers-reduced-motion', () => {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn(() => ({ matches: true })),
      });
      expect(detectarMovimientoReducido()).toBe(true);

      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn(() => ({ matches: false })),
      });
      expect(detectarMovimientoReducido()).toBe(false);
    });

    it('degrada defensivamente a false si matchMedia no existe o lanza error', () => {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: undefined,
      });
      expect(detectarMovimientoReducido()).toBe(false);

      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        configurable: true,
        value: vi.fn(() => {
          throw new Error('matchMedia no disponible');
        }),
      });
      expect(detectarMovimientoReducido()).toBe(false);
    });
  });
});

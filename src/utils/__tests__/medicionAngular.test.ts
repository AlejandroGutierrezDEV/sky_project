import { describe, expect, it } from 'vitest';
import type { ParametrosProyeccionBoveda } from '../../types/astronomy';
import {
  calcularMedicionAngular,
  formatearLecturaMedicionAngular,
  interpolarArcoGeodesico,
} from '../medicionAngular';
import {
  desproyectarPuntoBovedaAHorizontal,
  proyectarCoordenadasHorizontalesBase,
} from '../skyProjection';

describe('medicionAngular', () => {
  it('devuelve 0° exactos sin NaN cuando origen y destino coinciden', () => {
    const res = calcularMedicionAngular(
      { altitudDeg: 42.5, azimutDeg: 185.2, etiqueta: 'Sirio' },
      { altitudDeg: 42.5, azimutDeg: 185.2, etiqueta: 'Sirio' }
    );

    expect(res.separacionGrados).toBe(0);
    expect(res.separacionArcmin).toBe(0);
    expect(res.anguloPosicionDeg).toBe(0);
    expect(Number.isFinite(res.separacionGrados)).toBe(true);
    expect(Number.isFinite(res.anguloPosicionDeg)).toBe(true);
  });

  it('devuelve 180° exactos sin NaN para antípodas y polos opuestos', () => {
    const antipodas = calcularMedicionAngular(
      { altitudDeg: 45, azimutDeg: 0 },
      { altitudDeg: -45, azimutDeg: 180 }
    );
    expect(antipodas.separacionGrados).toBeCloseTo(180, 6);
    expect(antipodas.separacionArcmin).toBeCloseTo(10800, 4);
    expect(Number.isFinite(antipodas.anguloPosicionDeg)).toBe(true);

    const cenitNadir = calcularMedicionAngular(
      { altitudDeg: 90, azimutDeg: 0 },
      { altitudDeg: -90, azimutDeg: 120 }
    );
    expect(cenitNadir.separacionGrados).toBeCloseTo(180, 6);
    expect(Number.isFinite(cenitNadir.anguloPosicionDeg)).toBe(true);
  });

  it('calcula correctamente cuadraturas (90°) y el ángulo de posición en los 4 cuadrantes', () => {
    const norteAEste = calcularMedicionAngular(
      { altitudDeg: 0, azimutDeg: 0 },
      { altitudDeg: 0, azimutDeg: 90 }
    );
    expect(norteAEste.separacionGrados).toBeCloseTo(90, 6);
    expect(norteAEste.separacionArcmin).toBeCloseTo(5400, 4);
    expect(norteAEste.anguloPosicionDeg).toBeCloseTo(90, 6);

    const norteACenit = calcularMedicionAngular(
      { altitudDeg: 0, azimutDeg: 0 },
      { altitudDeg: 90, azimutDeg: 0 }
    );
    expect(norteACenit.separacionGrados).toBeCloseTo(90, 6);
    expect(norteACenit.anguloPosicionDeg).toBeCloseTo(0, 6);

    const surAOeste = calcularMedicionAngular(
      { altitudDeg: 0, azimutDeg: 180 },
      { altitudDeg: 0, azimutDeg: 270 }
    );
    expect(surAOeste.separacionGrados).toBeCloseTo(90, 6);
    expect(surAOeste.anguloPosicionDeg).toBeCloseTo(90, 6);

    const esteANorte = calcularMedicionAngular(
      { altitudDeg: 0, azimutDeg: 90 },
      { altitudDeg: 0, azimutDeg: 0 }
    );
    expect(esteANorte.separacionGrados).toBeCloseTo(90, 6);
    expect(esteANorte.anguloPosicionDeg).toBeCloseTo(270, 6);
  });

  it('mantiene alta precisión en separaciones angulares pequeñas (< 1°)', () => {
    const pequena = calcularMedicionAngular(
      { altitudDeg: 30, azimutDeg: 180 },
      { altitudDeg: 30.5, azimutDeg: 180 }
    );
    expect(pequena.separacionGrados).toBeCloseTo(0.5, 6);
    expect(pequena.separacionArcmin).toBeCloseTo(30, 5);
    expect(formatearLecturaMedicionAngular(pequena)).toBe("0.50° · 30.0'");
  });

  it('interpola puntos sobre el círculo máximo real (SLERP) y tolera antípodas sin NaN', () => {
    const origen = { altitudDeg: 20, azimutDeg: 110 };
    const destino = { altitudDeg: 55, azimutDeg: 215 };
    const total = calcularMedicionAngular(origen, destino).separacionGrados;

    const arco = interpolarArcoGeodesico(origen, destino, 20);
    expect(arco).toHaveLength(21);
    expect(arco[0].altitudDeg).toBeCloseTo(origen.altitudDeg, 5);
    expect(arco[0].azimutDeg).toBeCloseTo(origen.azimutDeg, 5);
    expect(arco[arco.length - 1].altitudDeg).toBeCloseTo(destino.altitudDeg, 5);
    expect(arco[arco.length - 1].azimutDeg).toBeCloseTo(destino.azimutDeg, 5);

    // Cada punto intermedio pertenece al círculo máximo: d(A, P) + d(P, B) === d(A, B)
    for (const punto of arco) {
      const d1 = calcularMedicionAngular(origen, punto).separacionGrados;
      const d2 = calcularMedicionAngular(punto, destino).separacionGrados;
      expect(d1 + d2).toBeCloseTo(total, 4);
    }

    // Antípodas generan un semicírculo válido sin NaN
    const arcoAntipoda = interpolarArcoGeodesico(
      { altitudDeg: 30, azimutDeg: 10 },
      { altitudDeg: -30, azimutDeg: 190 },
      12
    );
    expect(arcoAntipoda).toHaveLength(13);
    for (const pt of arcoAntipoda) {
      expect(Number.isFinite(pt.altitudDeg)).toBe(true);
      expect(Number.isFinite(pt.azimutDeg)).toBe(true);
    }
  });

  it('desproyecta coordenadas lógicas base a (altitud, acimut) con ida y vuelta exacta en 2D y 3D', () => {
    const params2D: ParametrosProyeccionBoveda = {
      modo: '2d',
      tamanoLogico: 640,
      anchoLogico: 640,
      altoLogico: 640,
      centroX: 320,
      centroY: 320,
      radioHorizonte: 280,
      azimutCamaraDeg: 35,
      altitudCamaraDeg: 32,
      nivelZoom: 1,
      desplazamientoX: 0,
      desplazamientoY: 0,
      incluirBajoHorizonte: false,
    };

    const proy2D = proyectarCoordenadasHorizontalesBase(48, 162, params2D);
    const inv2D = desproyectarPuntoBovedaAHorizontal(proy2D.x, proy2D.y, params2D);
    expect(inv2D).not.toBeNull();
    expect(inv2D?.altitud).toBeCloseTo(48, 4);
    expect(inv2D?.acimut).toBeCloseTo(162, 4);

    // Fuera del disco en 2D devuelve null cuando solo se muestran puntos sobre el horizonte
    expect(desproyectarPuntoBovedaAHorizontal(5, 5, params2D)).toBeNull();

    const params3D: ParametrosProyeccionBoveda = {
      ...params2D,
      modo: '3d',
      azimutCamaraDeg: 180,
      altitudCamaraDeg: 32,
    };
    const proy3D = proyectarCoordenadasHorizontalesBase(40, 175, params3D);
    const inv3D = desproyectarPuntoBovedaAHorizontal(proy3D.x, proy3D.y, params3D);
    expect(inv3D).not.toBeNull();
    expect(inv3D?.altitud).toBeCloseTo(40, 2);
    expect(inv3D?.acimut).toBeCloseTo(175, 2);
  });
});

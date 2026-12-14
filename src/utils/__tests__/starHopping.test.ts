import { describe, expect, it } from 'vitest';
import { CATALOGO_MESSIER } from '../../data/messier110';
import {
  MAGNITUD_MAXIMA_ESTRELLA_GUIA,
  MAGNITUD_MAXIMA_ESTRELLA_PUENTE,
  MAXIMO_ESTRELLAS_PUENTE,
  RADIO_MAXIMO_ESTRELLA_GUIA_DEG,
  calcularRutaStarHopping,
  calcularSeparacionAngularGrados,
  formatearCadenaStarHopping,
} from '../astronomia/starHopping';

describe('starHopping', () => {
  it('calcula la separación angular esférica exacta en grados', () => {
    expect(calcularSeparacionAngularGrados(0, 0, 0, 0)).toBeCloseTo(0, 6);
    expect(calcularSeparacionAngularGrados(0, 0, 6, 0)).toBeCloseTo(90, 5);
    expect(calcularSeparacionAngularGrados(0, 0, 0, 45)).toBeCloseTo(45, 5);
    // Cruce de 24h → 0h de ascensión recta
    expect(calcularSeparacionAngularGrados(23.5, 0, 0.5, 0)).toBeCloseTo(15, 5);
  });

  it('genera rutas válidas y estrictamente decrecientes hacia M31, M13 y M57', () => {
    for (const id of ['M31', 'M13', 'M57']) {
      const objetivo = CATALOGO_MESSIER.find((m) => m.id === id);
      expect(objetivo).toBeDefined();

      const ruta = calcularRutaStarHopping(id);
      expect(ruta).not.toBeNull();
      if (!ruta || !objetivo) continue;

      expect(ruta.objetivoId).toBe(id);
      expect(ruta.pasos.length).toBeGreaterThanOrEqual(1);
      expect(ruta.pasos.length).toBeLessThanOrEqual(MAXIMO_ESTRELLAS_PUENTE + 1);
      expect(ruta.estrellaGuiaNombre.length).toBeGreaterThan(0);

      // La estrella guía debe cumplir brillo y radio máximo
      const primerPaso = ruta.pasos[0];
      expect(primerPaso.magnitudOrigen).toBeLessThanOrEqual(MAGNITUD_MAXIMA_ESTRELLA_GUIA);
      const distGuiaObjetivo = calcularSeparacionAngularGrados(
        primerPaso.raOrigenHoras,
        primerPaso.decOrigenDeg,
        objetivo.raHoras,
        objetivo.decGrados
      );
      expect(distGuiaObjetivo).toBeLessThanOrEqual(RADIO_MAXIMO_ESTRELLA_GUIA_DEG);

      // Cada salto debe acercarse estrictamente al objetivo Messier
      let distAnterior = Number.POSITIVE_INFINITY;
      for (let i = 0; i < ruta.pasos.length; i++) {
        const paso = ruta.pasos[i];
        if (i > 0) {
          expect(paso.magnitudOrigen).toBeLessThanOrEqual(MAGNITUD_MAXIMA_ESTRELLA_PUENTE);
        }
        const distOrigenAlObjetivo = calcularSeparacionAngularGrados(
          paso.raOrigenHoras,
          paso.decOrigenDeg,
          objetivo.raHoras,
          objetivo.decGrados
        );
        const distDestinoAlObjetivo = calcularSeparacionAngularGrados(
          paso.raDestinoHoras,
          paso.decDestinoDeg,
          objetivo.raHoras,
          objetivo.decGrados
        );
        expect(distOrigenAlObjetivo).toBeLessThan(distAnterior);
        expect(distDestinoAlObjetivo).toBeLessThan(distOrigenAlObjetivo);
        expect(paso.separacionAngularDeg).toBeGreaterThan(0);
        distAnterior = distOrigenAlObjetivo;
      }

      const ultimoPaso = ruta.pasos[ruta.pasos.length - 1];
      expect(ultimoPaso.idDestino).toBe(id);
      expect(ultimoPaso.raDestinoHoras).toBe(objetivo.raHoras);
      expect(ultimoPaso.decDestinoDeg).toBe(objetivo.decGrados);

      const sumaPasos = ruta.pasos.reduce((acc, p) => acc + p.separacionAngularDeg, 0);
      expect(ruta.separacionTotalDeg).toBeCloseTo(sumaPasos, 1);

      const texto = formatearCadenaStarHopping(ruta);
      expect(texto).toContain(ruta.estrellaGuiaNombre);
      expect(texto).toContain(id);
      expect(texto).toMatch(/·\s*\d+\.\d°$/);
    }
  });

  it('encadena estrellas puente cuando el objetivo está lejos (> 8°) de su estrella guía y cubre los 110 Messier', () => {
    let rutasConPuente = 0;

    for (const obj of CATALOGO_MESSIER) {
      const ruta = calcularRutaStarHopping(obj.id);
      expect(ruta).not.toBeNull();
      if (!ruta) continue;

      expect(ruta.pasos.length).toBeGreaterThanOrEqual(1);
      expect(ruta.pasos.length).toBeLessThanOrEqual(MAXIMO_ESTRELLAS_PUENTE + 1);
      if (ruta.pasos.length > 1) {
        rutasConPuente += 1;
      }

      // Verificar reducción estricta de distancia en cada paso
      for (const paso of ruta.pasos) {
        const dOrigen = calcularSeparacionAngularGrados(
          paso.raOrigenHoras,
          paso.decOrigenDeg,
          obj.raHoras,
          obj.decGrados
        );
        const dDestino = calcularSeparacionAngularGrados(
          paso.raDestinoHoras,
          paso.decDestinoDeg,
          obj.raHoras,
          obj.decGrados
        );
        expect(dDestino).toBeLessThan(dOrigen);
      }
    }

    expect(rutasConPuente).toBeGreaterThan(0);
  });

  it('devuelve null para identificadores inválidos o no pertenecientes al catálogo Messier', () => {
    expect(calcularRutaStarHopping('')).toBeNull();
    expect(calcularRutaStarHopping('Jupiter')).toBeNull();
    expect(calcularRutaStarHopping('M999')).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { obtenerUrlFotografiaAstro } from '../celestialDetails';
import { CATALOGO_MESSIER } from '../messier110';
import { CATALOGO_NGC_IC_CURADO } from '../ngcIcCurado';
import { obtenerCatalogoObjetivosTelescopio } from '../presetsTelescopio';

describe('presetsTelescopio — catálogo completo SSOT del simulador', () => {
  it('expone todos los objetivos SSOT combinando Sistema Solar, los 110 Messier y el catálogo NGC/IC curado', () => {
    const catalogo = obtenerCatalogoObjetivosTelescopio();
    expect(catalogo.length).toBeGreaterThanOrEqual(195);
    expect(catalogo.length).toBe(
      9 + CATALOGO_MESSIER.length + CATALOGO_NGC_IC_CURADO.length
    );

    // Memoizado: misma referencia en llamadas sucesivas
    expect(obtenerCatalogoObjetivosTelescopio()).toBe(catalogo);
  });

  it('incluye Sol, Luna, los 7 planetas y todos los objetos M1–M110 con diámetro angular válido', () => {
    const catalogo = obtenerCatalogoObjetivosTelescopio();
    const porId = new Map(catalogo.map((item) => [item.id, item]));

    for (const idSolar of [
      'Sun',
      'Moon',
      'Mercury',
      'Venus',
      'Mars',
      'Jupiter',
      'Saturn',
      'Uranus',
      'Neptune',
    ]) {
      const objetivo = porId.get(idSolar);
      expect(objetivo).toBeDefined();
      expect(objetivo?.categoria).toBe('sistema_solar');
      expect(objetivo?.diametroArcmin).toBeGreaterThan(0);
      if (idSolar !== 'Sun') {
        expect(objetivo?.astroId).toBe(idSolar);
        expect(obtenerUrlFotografiaAstro(idSolar)).toMatch(/^\/astros\/.+\.jpg$/);
      }
    }

    for (const messier of CATALOGO_MESSIER) {
      const objetivo = porId.get(messier.id);
      expect(objetivo).toBeDefined();
      expect(objetivo?.diametroArcmin).toBeGreaterThan(0);
      expect(['galaxias', 'nebulosas', 'cumulos']).toContain(objetivo?.categoria);
    }
  });
});

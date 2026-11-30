import { describe, expect, it } from 'vitest';
import {
  MAX_LIMITE_BUSCADOR,
  MAX_RESULTADOS_BUSCADOR,
  buscarAstrosEnCatalogos,
  normalizarTextoBusqueda,
} from '../useBuscadorAstros';

describe('useBuscadorAstros — normalización de tildes y catálogos únicos SSOT', () => {
  it('normaliza mayúsculas, tildes, espacios y acota consultas excesivamente largas', () => {
    expect(normalizarTextoBusqueda('  Orión  ')).toBe('orion');
    expect(normalizarTextoBusqueda('JÚPITER')).toBe('jupiter');
    expect(normalizarTextoBusqueda('Galaxia de Andrómeda')).toBe('galaxia de andromeda');
    expect(normalizarTextoBusqueda('a'.repeat(200)).length).toBeLessThanOrEqual(80);
  });

  it('devuelve lista vacía ante consultas en blanco o solo espacios', () => {
    expect(buscarAstrosEnCatalogos('')).toEqual([]);
    expect(buscarAstrosEnCatalogos('   ')).toEqual([]);
  });

  it('encuentra planetas, estrellas, objetos Messier y constelaciones cumpliendo ResultadoBuscadorAstros', () => {
    const fecha = new Date('2026-11-30T22:00:00Z');

    const planetas = buscarAstrosEnCatalogos('jupiter', { fecha });
    expect(planetas.some((r) => r.categoria === 'planeta' && r.nombre === 'Júpiter')).toBe(
      true
    );

    const estrellas = buscarAstrosEnCatalogos('polaris', { fecha });
    expect(
      estrellas.some((r) => r.categoria === 'estrella' && r.id === 'Alp UMi')
    ).toBe(true);

    const messier = buscarAstrosEnCatalogos('m31', { fecha });
    expect(
      messier.some(
        (r) =>
          r.categoria === 'messier' &&
          r.id === 'M31' &&
          typeof r.magnitud === 'number' &&
          r.subtitulo.includes('NGC 224')
      )
    ).toBe(true);

    const constelaciones = buscarAstrosEnCatalogos('orion', { fecha });
    expect(
      constelaciones.some((r) => r.categoria === 'constelacion' && r.id === 'ORI')
    ).toBe(true);
  });

  it('respeta el límite por defecto de resultados y acota límites personalizados', () => {
    const porDefecto = buscarAstrosEnCatalogos('m', {
      fecha: new Date('2026-11-30T22:00:00Z'),
    });
    expect(porDefecto.length).toBeLessThanOrEqual(MAX_RESULTADOS_BUSCADOR);

    const tres = buscarAstrosEnCatalogos('m', {
      fecha: new Date('2026-11-30T22:00:00Z'),
      limite: 3,
    });
    expect(tres).toHaveLength(3);

    const acotadoSuperior = buscarAstrosEnCatalogos('a', {
      fecha: new Date('2026-11-30T22:00:00Z'),
      limite: 999,
    });
    expect(acotadoSuperior.length).toBeLessThanOrEqual(MAX_LIMITE_BUSCADOR);
  });
});

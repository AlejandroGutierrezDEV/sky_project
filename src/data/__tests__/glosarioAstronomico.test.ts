import { describe, expect, it } from 'vitest';
import { COMUNIDAD_CONSIDERA_ASTRO } from '../comunidad';
import {
  ETIQUETAS_CATEGORIA_GLOSARIO,
  GLOSARIO_ASTRONOMICO,
  filtrarTerminosGlosario,
  normalizarTextoBusquedaGlosario,
  obtenerTerminoGlosario,
  type CategoriaGlosario,
} from '../glosarioAstronomico';

describe('glosarioAstronomico — catálogo SSOT y filtrado sin tildes', () => {
  it('contiene entre 14 y 18 términos únicos con todos los campos obligatorios completos', () => {
    expect(GLOSARIO_ASTRONOMICO.length).toBeGreaterThanOrEqual(14);
    expect(GLOSARIO_ASTRONOMICO.length).toBeLessThanOrEqual(18);

    const ids = new Set<string>();
    const categoriasPresentes = new Set<CategoriaGlosario>();

    for (const item of GLOSARIO_ASTRONOMICO) {
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);

      expect(item.id.trim().length).toBeGreaterThan(0);
      expect(item.termino.trim().length).toBeGreaterThan(0);
      expect(item.resumenSimple.trim().length).toBeGreaterThan(15);
      expect(item.comoTeAfectaHoy.trim().length).toBeGreaterThan(15);
      expect(ETIQUETAS_CATEGORIA_GLOSARIO[item.categoria]).toBeTruthy();

      categoriasPresentes.add(item.categoria);
    }

    expect(categoriasPresentes.size).toBe(4);
  });

  it('normaliza mayúsculas, tildes y guiones para búsquedas tolerantes', () => {
    expect(normalizarTextoBusquedaGlosario('  Culminación  ')).toBe('culminacion');
    expect(normalizarTextoBusquedaGlosario('Star-hopping')).toBe('star hopping');
    expect(normalizarTextoBusquedaGlosario('P1–P4 / C1-C4')).toBe('p1 p4 c1 c4');
  });

  it('filtra por consulta sin tildes ni guiones y por categoría', () => {
    const porEclipse = filtrarTerminosGlosario(GLOSARIO_ASTRONOMICO, 'eclipse');
    expect(porEclipse.some((t) => t.id === 'eclipse-y-contactos')).toBe(true);

    const porMagnitud = filtrarTerminosGlosario(GLOSARIO_ASTRONOMICO, 'MAGNITUD');
    expect(porMagnitud.some((t) => t.id === 'magnitud-aparente')).toBe(true);

    const porStarHopping = filtrarTerminosGlosario(GLOSARIO_ASTRONOMICO, 'star hopping');
    expect(porStarHopping.some((t) => t.id === 'star-hopping')).toBe(true);

    const porRegla = filtrarTerminosGlosario(GLOSARIO_ASTRONOMICO, 'regla', 'astrofotografia');
    expect(porRegla.some((t) => t.id === 'regla-npf-500')).toBe(true);
    expect(porRegla.every((t) => t.categoria === 'astrofotografia')).toBe(true);

    const porCulminacionSinTilde = filtrarTerminosGlosario(
      GLOSARIO_ASTRONOMICO,
      'culminacion',
      'basico'
    );
    expect(porCulminacionSinTilde.some((t) => t.id === 'culminacion')).toBe(true);

    const sinResultados = filtrarTerminosGlosario(
      GLOSARIO_ASTRONOMICO,
      'termino inexistente xyz'
    );
    expect(sinResultados).toHaveLength(0);
  });

  it('recupera términos exactos mediante obtenerTerminoGlosario y devuelve undefined ante IDs inexistentes', () => {
    const culminacion = obtenerTerminoGlosario('culminacion');
    expect(culminacion?.termino).toBe('Culminación');

    const conEspacios = obtenerTerminoGlosario('  regla-npf-500  ');
    expect(conEspacios?.id).toBe('regla-npf-500');

    expect(obtenerTerminoGlosario('')).toBeUndefined();
    expect(obtenerTerminoGlosario('   ')).toBeUndefined();
    expect(obtenerTerminoGlosario('id-que-no-existe')).toBeUndefined();
  });

  it('mantiene la configuración SSOT de Comunidad ConSidera_astro válida', () => {
    expect(COMUNIDAD_CONSIDERA_ASTRO.marca).toBe('ConSidera_astro');
    expect(COMUNIDAD_CONSIDERA_ASTRO.handlePrincipal).toBe('@ConSidera_astro');
    expect(COMUNIDAD_CONSIDERA_ASTRO.canales).toHaveLength(2);

    const idsCanales = COMUNIDAD_CONSIDERA_ASTRO.canales.map((c) => c.id);
    expect(idsCanales).toEqual(['youtube', 'instagram']);
    for (const canal of COMUNIDAD_CONSIDERA_ASTRO.canales) {
      expect(canal.url).toMatch(/^https:\/\//);
    }
  });
});

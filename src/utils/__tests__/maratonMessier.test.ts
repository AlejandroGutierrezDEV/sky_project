import { describe, expect, it } from 'vitest';
import { CATALOGO_MESSIER } from '../../data/messier110';
import {
  ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG,
  calcularResumenMaratonMessier,
  normalizarIdMessier,
} from '../astronomia/maratonMessier';

const LATITUD_MADRID = 40.4168;
const LONGITUD_MADRID = -3.7038;
const FECHA_NOCHE_MARZO = new Date('2026-03-21T22:00:00Z');

describe('maratonMessier (SSOT)', () => {
  it('normaliza variantes de identificadores Messier y rechaza valores inválidos', () => {
    expect(normalizarIdMessier('M31')).toBe('M31');
    expect(normalizarIdMessier('m31')).toBe('M31');
    expect(normalizarIdMessier('M 31')).toBe('M31');
    expect(normalizarIdMessier('m 031')).toBe('M31');
    expect(normalizarIdMessier('messier-42')).toBe('M42');
    expect(normalizarIdMessier('M1')).toBe('M1');
    expect(normalizarIdMessier('M110')).toBe('M110');

    expect(normalizarIdMessier('M0')).toBeNull();
    expect(normalizarIdMessier('M111')).toBeNull();
    expect(normalizarIdMessier('Jupiter')).toBeNull();
    expect(normalizarIdMessier('')).toBeNull();
  });

  it('normaliza m31, M31 y M 31 sin duplicar el conteo de observados', () => {
    const resumen = calcularResumenMaratonMessier({
      registros: [
        { astroId: 'm31', categoriaAstro: 'messier' },
        { astroId: 'M31', categoriaAstro: 'messier' },
        { astroId: 'M 31', categoriaAstro: 'messier' },
        { astroId: 'Jupiter', categoriaAstro: 'planeta' },
      ],
      latitud: LATITUD_MADRID,
      longitud: LONGITUD_MADRID,
      fechaReferencia: FECHA_NOCHE_MARZO,
    });

    expect(resumen.totalCatalogo).toBe(110);
    expect(resumen.observados).toBe(1);
    expect(resumen.pendientes).toBe(109);
    expect(resumen.objetivos).toHaveLength(110);

    const m31 = resumen.objetivos.find((obj) => obj.id === 'M31');
    expect(m31?.observado).toBe(true);

    const sumaConstelaciones = resumen.progresoPorConstelacion.reduce(
      (acum, item) => acum + item.total,
      0
    );
    expect(sumaConstelaciones).toBe(110);
  });

  it('devuelve siguienteRecomendado = null y 100% cuando los 110 objetos están observados', () => {
    const todosLosRegistros = CATALOGO_MESSIER.map((obj) => ({
      astroId: obj.id,
      categoriaAstro: 'messier' as const,
    }));

    const resumen = calcularResumenMaratonMessier({
      registros: todosLosRegistros,
      latitud: LATITUD_MADRID,
      longitud: LONGITUD_MADRID,
      fechaReferencia: FECHA_NOCHE_MARZO,
    });

    expect(resumen.totalCatalogo).toBe(110);
    expect(resumen.observados).toBe(110);
    expect(resumen.pendientes).toBe(0);
    expect(resumen.porcentajeGlobal).toBe(100);
    expect(resumen.siguienteRecomendado).toBeNull();
  });

  it('prioriza objetos pendientes sobre el horizonte (>= 15°) como siguienteRecomendado', () => {
    const resumen = calcularResumenMaratonMessier({
      registros: [],
      latitud: LATITUD_MADRID,
      longitud: LONGITUD_MADRID,
      fechaReferencia: FECHA_NOCHE_MARZO,
    });

    expect(resumen.siguienteRecomendado).not.toBeNull();
    expect(resumen.siguienteRecomendado?.observado).toBe(false);
    expect(resumen.siguienteRecomendado?.altitudDeg).toBeGreaterThanOrEqual(
      ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG
    );
    expect(resumen.objetivos[0]?.id).toBe(resumen.siguienteRecomendado?.id);
    expect(resumen.objetivos[0]?.prioridadMaraton).toBe(1);
  });

  it('devuelve siguienteRecomendado = null si ningún pendiente alcanza 15° sobre el horizonte', () => {
    const base = calcularResumenMaratonMessier({
      registros: [],
      latitud: LATITUD_MADRID,
      longitud: LONGITUD_MADRID,
      fechaReferencia: FECHA_NOCHE_MARZO,
    });

    // Marcamos como observados todos los que están >= 15° para dejar solo pendientes bajos
    const registrosVisibles = base.objetivos
      .filter((obj) => obj.altitudDeg >= ALTITUD_MINIMA_RECOMENDADA_MARATON_DEG)
      .map((obj) => ({
        astroId: obj.id,
        categoriaAstro: 'messier' as const,
      }));

    const resumenSoloBajos = calcularResumenMaratonMessier({
      registros: registrosVisibles,
      latitud: LATITUD_MADRID,
      longitud: LONGITUD_MADRID,
      fechaReferencia: FECHA_NOCHE_MARZO,
    });

    expect(resumenSoloBajos.pendientes).toBeGreaterThan(0);
    expect(resumenSoloBajos.siguienteRecomendado).toBeNull();
    // Los pendientes restantes deben ordenarse antes que los observados
    expect(resumenSoloBajos.objetivos[0]?.observado).toBe(false);
  });
});

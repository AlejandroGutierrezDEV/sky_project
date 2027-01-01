import { describe, expect, it } from 'vitest';
import {
  BORTLE_POR_DEFECTO,
  NELM_BASE_POR_BORTLE,
  NIVELES_BORTLE,
  calcularCalidadCielo,
  calcularNelmEfectivaPorAlturaSolar,
  esEscalaBortleValida,
  normalizarEscalaBortle,
} from '../calidadCielo';
import { parsearFavoritosGuardados } from '../../../hooks/useFavoritosUbicacion';

describe('Calidad del cielo (Bortle + Luna + nubosidad)', () => {
  it('mapea EscalaBortle (1–9) de forma monótona decreciente entre 7.6 y 4.0', () => {
    expect(NELM_BASE_POR_BORTLE[1]).toBe(7.6);
    expect(NELM_BASE_POR_BORTLE[9]).toBe(4.0);

    for (let i = 1; i < NIVELES_BORTLE.length; i++) {
      const anterior = NELM_BASE_POR_BORTLE[NIVELES_BORTLE[i - 1]];
      const actual = NELM_BASE_POR_BORTLE[NIVELES_BORTLE[i]];
      expect(anterior).toBeGreaterThan(actual);
    }
  });

  it('mantiene penalizacionLunar exactamente en 0 cuando la Luna está bajo el horizonte (altitud <= 0)', () => {
    const lunaBajoHorizonte = calcularCalidadCielo(0, 2, {
      iluminacion: 1,
      altitudGrados: -15,
      faseNombre: 'Luna Llena',
    });
    const lunaEnHorizonte = calcularCalidadCielo(0, 2, {
      iluminacion: 1,
      altitudGrados: 0,
      faseNombre: 'Luna Llena',
    });

    expect(lunaBajoHorizonte.penalizacionLunar).toBe(0);
    expect(lunaBajoHorizonte.magnitudLimiteVisible).toBe(NELM_BASE_POR_BORTLE[2]);
    expect(lunaBajoHorizonte.veredicto).toBe('Excelente');

    expect(lunaEnHorizonte.penalizacionLunar).toBe(0);
    expect(lunaEnHorizonte.magnitudLimiteVisible).toBe(NELM_BASE_POR_BORTLE[2]);
  });

  it('reduce la magnitud límite en proporción a iluminación y seno de la altitud lunar', () => {
    const baja = calcularCalidadCielo(0, 2, {
      iluminacion: 1,
      altitudGrados: 15,
      faseNombre: 'Luna Llena',
    });
    const media = calcularCalidadCielo(0, 2, {
      iluminacion: 0.5,
      altitudGrados: 60,
      faseNombre: 'Cuarto Creciente',
    });
    const alta = calcularCalidadCielo(0, 2, {
      iluminacion: 1,
      altitudGrados: 60,
      faseNombre: 'Luna Llena',
    });

    expect(baja.penalizacionLunar).toBeGreaterThan(0);
    expect(alta.penalizacionLunar).toBeGreaterThan(baja.penalizacionLunar);
    expect(alta.penalizacionLunar).toBeCloseTo(media.penalizacionLunar * 2, 1);
    expect(alta.magnitudLimiteVisible).toBeLessThan(baja.magnitudLimiteVisible);
  });

  it('penaliza el veredicto con Luna alta (> 20°) e iluminada (> 60%) incluso con 0% de nubes', () => {
    const cieloOscuroConLuna = calcularCalidadCielo(0, 1, {
      iluminacion: 0.85,
      altitudGrados: 35,
      faseNombre: 'Gibosa Creciente',
    });

    expect(cieloOscuroConLuna.veredicto).toBe('Regular');
    expect(cieloOscuroConLuna.motivoPrincipal).toContain('Gibosa Creciente');

    const ciudadConLuna = calcularCalidadCielo(0, 8, {
      iluminacion: 0.95,
      altitudGrados: 45,
      faseNombre: 'Luna Llena',
    });
    expect(ciudadConLuna.veredicto).toBe('Malo');
  });

  it('clasifica como Malo ante nubosidad densa y sanitiza entradas inválidas sin producir NaN', () => {
    const cubierto = calcularCalidadCielo(85, 2, {
      iluminacion: 0,
      altitudGrados: -40,
      faseNombre: 'Luna Nueva',
    });
    expect(cubierto.veredicto).toBe('Malo');

    const invalido = calcularCalidadCielo(Number.NaN, BORTLE_POR_DEFECTO, {
      iluminacion: Number.POSITIVE_INFINITY,
      altitudGrados: Number.NaN,
      faseNombre: '',
    });
    expect(Number.isFinite(invalido.magnitudLimiteVisible)).toBe(true);
    expect(invalido.penalizacionLunar).toBe(0);
    expect(esEscalaBortleValida(4)).toBe(true);
    expect(esEscalaBortleValida(10)).toBe(false);
    expect(normalizarEscalaBortle('invalido')).toBe(4);
  });
});

describe('Retrocompatibilidad de observatorios favoritos en localStorage', () => {
  it('asigna bortle: 4 por defecto a observatorios antiguos sin propiedad bortle', () => {
    const rawAntiguo = JSON.stringify([
      {
        id: 'fav-teide',
        nombre: 'Observatorio del Teide',
        latitud: 28.3,
        longitud: -16.51,
        altitud: 2390,
      },
      {
        id: 'fav-ciudad',
        nombre: 'Azotea Urbana',
        latitud: 40.42,
        longitud: -3.7,
        altitud: 650,
        bortle: 8,
      },
    ]);

    const favoritos = parsearFavoritosGuardados(rawAntiguo);
    expect(favoritos).toHaveLength(2);
    expect(favoritos[0].bortle).toBe(4);
    expect(favoritos[1].bortle).toBe(8);
  });

  it('descarta JSON corrupto o registros con bortle fuera de rango sin lanzar excepciones', () => {
    expect(parsearFavoritosGuardados('{json-roto')).toEqual([]);
    expect(
      parsearFavoritosGuardados(
        JSON.stringify([
          {
            id: 'fav-malo',
            nombre: 'Inválido',
            latitud: 40,
            longitud: -3,
            altitud: 100,
            bortle: 12,
          },
        ])
      )
    ).toEqual([]);
  });
});

describe('calcularNelmEfectivaPorAlturaSolar — 5 fases solares y sanitización defensiva', () => {
  it('clasifica pleno día (alt >= 0°) con nelmEfectivaActual null y evita mostrar NELM nocturno como brillo actual', () => {
    const mediodia = calcularNelmEfectivaPorAlturaSolar(6.2, 42.4, 4);
    expect(mediodia.faseLuminosidad).toBe('diurno');
    expect(mediodia.esDiurno).toBe(true);
    expect(mediodia.nelmEfectivaActual).toBeNull();
    expect(mediodia.nelmNocturnaReferencia).toBe(6.2);
    expect(mediodia.etiquetaPrincipal).toBe('Día · Sol +42°');
    expect(mediodia.etiquetaPrincipal).not.toContain('NELM');
    expect(mediodia.subetiquetaReferencia).toBe('Noche: B4 · ≤ 6,2 mag');

    const bordeHorizonte = calcularNelmEfectivaPorAlturaSolar(6.2, 0, 4);
    expect(bordeHorizonte.faseLuminosidad).toBe('diurno');
    expect(bordeHorizonte.esDiurno).toBe(true);
    expect(bordeHorizonte.nelmEfectivaActual).toBeNull();
    expect(bordeHorizonte.etiquetaPrincipal).toBe('Día · Sol +0°');
  });

  it('progresa monótonamente por crepúsculo civil, náutico, astronómico y noche astronómica', () => {
    const civil = calcularNelmEfectivaPorAlturaSolar(6.2, -3, 4);
    const nautico = calcularNelmEfectivaPorAlturaSolar(6.2, -9, 4);
    const astronomico = calcularNelmEfectivaPorAlturaSolar(6.2, -15, 4);
    const noche = calcularNelmEfectivaPorAlturaSolar(6.2, -21, 4);

    expect(civil.faseLuminosidad).toBe('crepusculo_civil');
    expect(civil.esDiurno).toBe(false);
    expect(civil.etiquetaPrincipal).toContain('Crep. civil');
    expect(civil.nelmEfectivaActual).not.toBeNull();

    expect(nautico.faseLuminosidad).toBe('crepusculo_nautico');
    expect(nautico.etiquetaPrincipal).toContain('Crep. náutico');

    expect(astronomico.faseLuminosidad).toBe('crepusculo_astronomico');
    expect(astronomico.etiquetaPrincipal).toContain('Crep. astron.');

    expect(noche.faseLuminosidad).toBe('noche_astronomica');
    expect(noche.nelmEfectivaActual).toBe(6.2);
    expect(noche.etiquetaPrincipal).toBe('NELM ≤ 6,2 mag · B4');

    const vCivil = civil.nelmEfectivaActual ?? 0;
    const vNautico = nautico.nelmEfectivaActual ?? 0;
    const vAstro = astronomico.nelmEfectivaActual ?? 0;
    const vNoche = noche.nelmEfectivaActual ?? 0;

    expect(vCivil).toBeGreaterThanOrEqual(1);
    expect(vNautico).toBeGreaterThan(vCivil);
    expect(vAstro).toBeGreaterThan(vNautico);
    expect(vNoche).toBeGreaterThan(vAstro);

    // Fronteras exactas (-6°, -12°, -18°)
    expect(calcularNelmEfectivaPorAlturaSolar(6.2, -6, 4).faseLuminosidad).toBe(
      'crepusculo_civil'
    );
    expect(calcularNelmEfectivaPorAlturaSolar(6.2, -12, 4).faseLuminosidad).toBe(
      'crepusculo_nautico'
    );
    expect(calcularNelmEfectivaPorAlturaSolar(6.2, -18, 4).faseLuminosidad).toBe(
      'crepusculo_astronomico'
    );
    expect(calcularNelmEfectivaPorAlturaSolar(6.2, -18.01, 4).faseLuminosidad).toBe(
      'noche_astronomica'
    );
  });

  it('sanitiza NaN, infinitos y valores fuera de rango acotando NELM a [1, 7.5] y Bortle a [1, 9]', () => {
    const conNaN = calcularNelmEfectivaPorAlturaSolar(
      Number.NaN,
      Number.NaN,
      Number.NaN
    );
    expect(conNaN.faseLuminosidad).toBe('noche_astronomica');
    expect(conNaN.nelmNocturnaReferencia).toBe(6.2);
    expect(conNaN.nelmEfectivaActual).toBe(6.2);
    expect(conNaN.etiquetaPrincipal).toBe('NELM ≤ 6,2 mag · B4');

    const fueraDeRangoAlto = calcularNelmEfectivaPorAlturaSolar(9.8, -25, 0);
    expect(fueraDeRangoAlto.nelmNocturnaReferencia).toBe(7.5);
    expect(fueraDeRangoAlto.nelmEfectivaActual).toBe(7.5);
    expect(fueraDeRangoAlto.etiquetaPrincipal).toBe('NELM ≤ 7,5 mag · B1');

    const fueraDeRangoBajo = calcularNelmEfectivaPorAlturaSolar(-2, -25, 99);
    expect(fueraDeRangoBajo.nelmNocturnaReferencia).toBe(1);
    expect(fueraDeRangoBajo.nelmEfectivaActual).toBe(1);
    expect(fueraDeRangoBajo.etiquetaPrincipal).toBe('NELM ≤ 1,0 mag · B9');
  });
});

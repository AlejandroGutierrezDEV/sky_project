import { describe, expect, it } from 'vitest';
import type { CajaEtiquetaLienzo } from '../../types/astronomy';
import {
  PRIORIDAD_ETIQUETA_LIENZO,
  cajasSeSolapan,
  resolverColisionesEtiquetas,
} from '../etiquetasLienzo';

function crearEtiqueta(
  parciales: Partial<CajaEtiquetaLienzo> & { id: string; texto: string; x: number; y: number }
): CajaEtiquetaLienzo {
  return {
    ancho: 56,
    alto: 12,
    prioridad: PRIORIDAD_ETIQUETA_LIENZO.ESTRELLA_BRILLANTE,
    alineacion: 'left',
    lineaBase: 'alphabetic',
    colorTexto: '#e2e8f0',
    colorHalo: '#020617',
    fuente: '12px sans-serif',
    ...parciales,
  };
}

describe('etiquetasLienzo — resolvedor determinista anticolisión', () => {
  it('mantiene las etiquetas de mayor prioridad en su posición original y reubica las de menor prioridad en candidatos alternativos', () => {
    const candidatas: CajaEtiquetaLienzo[] = [
      crearEtiqueta({
        id: 'est-sec',
        texto: 'Alnilam',
        x: 200,
        y: 200,
        prioridad: PRIORIDAD_ETIQUETA_LIENZO.ESTRELLA_SECUNDARIA,
      }),
      crearEtiqueta({
        id: 'planeta-jup',
        texto: 'Júpiter',
        x: 200,
        y: 200,
        prioridad: PRIORIDAD_ETIQUETA_LIENZO.PLANETA_SOL_LUNA,
      }),
      crearEtiqueta({
        id: 'sel-m42',
        texto: 'M42 · Orión',
        x: 200,
        y: 200,
        prioridad: PRIORIDAD_ETIQUETA_LIENZO.ASTRO_SELECCIONADO,
      }),
    ];

    const resueltas = resolverColisionesEtiquetas(
      candidatas,
      { ancho: 640, alto: 480 },
      { padPx: 4 }
    );

    expect(resueltas).toHaveLength(3);
    // El astro seleccionado conserva la posición original
    expect(resueltas[0].id).toBe('sel-m42');
    expect(resueltas[0].cuadrante).toBe('original');
    // Planeta y estrella secundaria se reubican en cuadrantes alternativos sin solaparse
    expect(resueltas[1].id).toBe('planeta-jup');
    expect(resueltas[1].cuadrante).not.toBe('original');
    expect(resueltas[2].id).toBe('est-sec');
    expect(resueltas[2].cuadrante).not.toBe('original');

    // Ningún par de cajas resultantes se solapa considerando padPx = 4
    for (let i = 0; i < resueltas.length; i += 1) {
      for (let j = i + 1; j < resueltas.length; j += 1) {
        expect(cajasSeSolapan(resueltas[i].caja, resueltas[j].caja, 4)).toBe(false);
      }
    }
  });

  it('respeta el margen configurable padPx y descarta etiquetas cuando no hay ningún cuadrante libre', () => {
    const a = crearEtiqueta({ id: 'a', texto: 'Vega', x: 100, y: 100, ancho: 40, prioridad: 80 });
    const b = crearEtiqueta({ id: 'b', texto: 'Deneb', x: 143, y: 100, ancho: 40, prioridad: 60 });

    // Con padPx = 2 y sin reubicación caben juntas (distancia 3 px > 2)
    const conPad2 = resolverColisionesEtiquetas(
      [a, b],
      { ancho: 400, alto: 300 },
      { padPx: 2, permitirReubicacion: false }
    );
    expect(conPad2.map((e) => e.id)).toEqual(['a', 'b']);

    // Con padPx = 6 y sin reubicación colisionan y solo sobrevive la de mayor prioridad
    const conPad6 = resolverColisionesEtiquetas(
      [a, b],
      { ancho: 400, alto: 300 },
      { padPx: 6, permitirReubicacion: false }
    );
    expect(conPad6.map((e) => e.id)).toEqual(['a']);
  });

  it('produce resultados 100 % deterministas independientemente del orden de entrada (cero parpadeo)', () => {
    const loteA: CajaEtiquetaLienzo[] = [
      crearEtiqueta({ id: 'const-ORI', texto: 'Orión', x: 240, y: 220, prioridad: 55 }),
      crearEtiqueta({ id: 'est-Bet', texto: 'Betelgeuse', x: 244, y: 222, prioridad: 70 }),
      crearEtiqueta({ id: 'est-Rig', texto: 'Rigel', x: 244, y: 222, prioridad: 70 }),
      crearEtiqueta({ id: 'messier-M42', texto: 'M42', x: 242, y: 224, prioridad: 40 }),
    ];
    const loteB = [...loteA].reverse();

    const resA = resolverColisionesEtiquetas(loteA, { ancho: 640, alto: 480 }, { padPx: 4 });
    const resB = resolverColisionesEtiquetas(loteB, { ancho: 640, alto: 480 }, { padPx: 4 });

    expect(resA).toEqual(resB);
  });

  it('descarta etiquetas cuyo ancla cae dentro de un obstáculo fijo o fuera de los límites del lienzo', () => {
    const candidatas: CajaEtiquetaLienzo[] = [
      crearEtiqueta({ id: 'en-obstaculo', texto: 'Centro', x: 320, y: 240, prioridad: 90 }),
      crearEtiqueta({ id: 'fuera-borde', texto: 'Borde', x: 635, y: 20, ancho: 80, prioridad: 80 }),
      crearEtiqueta({ id: 'libre', texto: 'Sirio', x: 120, y: 120, prioridad: 70 }),
    ];

    const resueltas = resolverColisionesEtiquetas(
      candidatas,
      { ancho: 640, alto: 480 },
      {
        padPx: 4,
        obstaculos: [{ x1: 305, y1: 225, x2: 335, y2: 255 }],
        permitirReubicacion: false,
      }
    );

    expect(resueltas.map((e) => e.id)).toEqual(['libre']);
  });
});

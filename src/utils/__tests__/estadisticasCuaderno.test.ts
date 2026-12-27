import { describe, expect, it } from 'vitest';
import type { RegistroObservacion } from '../../types/astronomy';
import { calcularEstadisticasCuaderno } from '../estadisticasCuaderno';

const REGISTROS_MUESTRA: RegistroObservacion[] = [
  {
    id: 'est-1',
    astroId: 'M31',
    nombreAstro: 'M31 · Galaxia de Andrómeda',
    categoriaAstro: 'messier',
    fechaIso: '2026-10-10T22:30:00.000Z', // 2026-10-11 en Europe/Madrid (UTC+2), 2026-10-10 en America/Los_Angeles (UTC-7)
    claveDiaCivil: '2026-10-11',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Sierra de Gredos',
    latitud: 40.35,
    longitud: -5.22,
    bortle: 3,
    seeing: 5,
    notas: 'Núcleo muy brillante.',
  },
  {
    id: 'est-2',
    astroId: 'm31', // mismo astro con distinto casing
    nombreAstro: 'M31 · Galaxia de Andrómeda',
    categoriaAstro: 'messier',
    fechaIso: '2026-10-11T01:15:00.000Z', // 2026-10-11 en Madrid, 2026-10-10 en Los Angeles
    claveDiaCivil: '2026-10-11',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Sierra de Gredos',
    latitud: 40.35,
    longitud: -5.22,
    bortle: 3,
    seeing: 4,
    notas: 'Segundo vistazo en la misma noche.',
  },
  {
    id: 'est-3',
    astroId: 'Jupiter',
    nombreAstro: 'Júpiter',
    categoriaAstro: 'planeta',
    fechaIso: '2026-10-15T21:00:00.000Z',
    claveDiaCivil: '2026-10-15',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Teide',
    latitud: 28.3,
    longitud: -16.51,
    bortle: 2,
    seeing: 3,
    notas: 'Bandas ecuatoriales.',
  },
  {
    id: 'est-4',
    astroId: 'Moon',
    nombreAstro: 'Luna',
    categoriaAstro: 'luna',
    fechaIso: '2026-10-20T20:00:00.000Z',
    claveDiaCivil: '2026-10-20',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.42,
    longitud: -3.7,
    bortle: 8,
    seeing: 2,
    notas: 'Cráter Tycho.',
  },
];

describe('estadisticasCuaderno.ts', () => {
  it('devuelve valores seguros sin NaN ni divisiones por cero ante una colección vacía', () => {
    const res = calcularEstadisticasCuaderno([], 'Europe/Madrid');

    expect(res).toEqual({
      totalRegistros: 0,
      nochesRegistradas: 0,
      seeingMedio: null,
      categoriaPrincipal: null,
      distribucionCategorias: [],
      astrosUnicos: 0,
    });
  });

  it('calcula noches únicas respetando la zona horaria IANA explícita, astros únicos, seeing medio y distribución', () => {
    const enMadrid = calcularEstadisticasCuaderno(REGISTROS_MUESTRA, 'Europe/Madrid');

    expect(enMadrid.totalRegistros).toBe(4);
    expect(enMadrid.nochesRegistradas).toBe(3); // 2026-10-11 (2 regs), 2026-10-15, 2026-10-20
    expect(enMadrid.astrosUnicos).toBe(3); // M31, Jupiter, Moon
    expect(enMadrid.seeingMedio).toBe(3.5); // (5 + 4 + 3 + 2) / 4
    expect(enMadrid.categoriaPrincipal).toBe('messier');
    expect(enMadrid.distribucionCategorias).toEqual([
      { categoria: 'messier', etiqueta: 'Messier', cantidad: 2, porcentaje: 50 },
      { categoria: 'planeta', etiqueta: 'Planeta', cantidad: 1, porcentaje: 25 },
      { categoria: 'luna', etiqueta: 'Luna', cantidad: 1, porcentaje: 25 },
    ]);

    // Dos observaciones separadas por cambio de día UTC que caen en fechas distintas según zona IANA
    const registrosFrontera: RegistroObservacion[] = [
      {
        ...REGISTROS_MUESTRA[0],
        id: 'f-1',
        fechaIso: '2026-10-10T21:30:00.000Z', // 23:30 del 10 en Madrid, 06:30 del 11 en Tokio
        claveDiaCivil: '2026-10-10',
      },
      {
        ...REGISTROS_MUESTRA[0],
        id: 'f-2',
        fechaIso: '2026-10-10T22:30:00.000Z', // 00:30 del 11 en Madrid, 07:30 del 11 en Tokio
        claveDiaCivil: '2026-10-11',
      },
    ];

    expect(calcularEstadisticasCuaderno(registrosFrontera, 'Europe/Madrid').nochesRegistradas).toBe(2);
    expect(calcularEstadisticasCuaderno(registrosFrontera, 'Asia/Tokyo').nochesRegistradas).toBe(1);
  });

  it('excluye registros con seeing ausente o fuera de rango [1..5] sin sesgar seeingMedio', () => {
    const parciales: Array<Partial<RegistroObservacion>> = [
      {
        id: 'p-1',
        astroId: 'M42',
        nombreAstro: 'Nebulosa de Orión',
        categoriaAstro: 'messier',
        claveDiaCivil: '2026-11-01',
        seeing: 5,
      },
      {
        id: 'p-2',
        astroId: 'Saturn',
        nombreAstro: 'Saturno',
        categoriaAstro: 'planeta',
        claveDiaCivil: '2026-11-02',
        // sin seeing
      },
      {
        id: 'p-3',
        astroId: 'Mars',
        nombreAstro: 'Marte',
        categoriaAstro: 'planeta',
        claveDiaCivil: '2026-11-03',
        seeing: 3,
      },
      {
        id: 'p-4',
        astroId: 'Venus',
        nombreAstro: 'Venus',
        categoriaAstro: 'planeta',
        claveDiaCivil: '2026-11-04',
        seeing: Number.NaN as unknown as RegistroObservacion['seeing'],
      },
    ];

    const stats = calcularEstadisticasCuaderno(parciales, 'Europe/Madrid');
    expect(stats.totalRegistros).toBe(4);
    expect(stats.nochesRegistradas).toBe(4);
    expect(stats.astrosUnicos).toBe(4);
    // Solo (5 + 3) / 2 = 4, ignorando p-2 y p-4
    expect(stats.seeingMedio).toBe(4);
    expect(stats.categoriaPrincipal).toBe('planeta');

    const soloSinSeeing = calcularEstadisticasCuaderno([parciales[1], parciales[3]], 'Europe/Madrid');
    expect(soloSinSeeing.seeingMedio).toBeNull();
  });
});

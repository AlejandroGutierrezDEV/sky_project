import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
  },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import type { RegistroObservacion, Ubicacion } from '../../types/astronomy';
import {
  formatearFechaHoraRegistroIANA,
  generarMarkdownCuaderno,
} from '../../utils/exportarSesion';
import {
  CLAVE_CUADERNO_OBSERVACION,
  MAX_LONGITUD_EQUIPO_CUADERNO,
  MAX_LONGITUD_NOTAS_CUADERNO,
  MAX_REGISTROS_CUADERNO,
  calcularTotalObservadosUnicos,
  construirRegistroObservacion,
  esRegistroObservacionValido,
  guardarRegistrosCuadernoEnStorage,
  leerRegistrosCuadernoGuardados,
  parsearRegistrosCuaderno,
  useCuadernoObservacion,
} from '../useCuadernoObservacion';

function crearStorageMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: vi.fn((clave: string) => datos.get(clave) ?? null),
    setItem: vi.fn((clave: string, valor: string) => {
      datos.set(clave, valor);
    }),
    removeItem: vi.fn((clave: string) => {
      datos.delete(clave);
    }),
    clear: vi.fn(() => {
      datos.clear();
    }),
    key: vi.fn((indice: number) => Array.from(datos.keys())[indice] ?? null),
    get length() {
      return datos.size;
    },
  };
}

const UBICACION_SANTIAGO: Ubicacion = {
  latitud: -33.4489,
  longitud: -70.6693,
  altitud: 570,
  nombre: 'Observatorio Cerro Calán',
  bortle: 5,
  timezone: 'America/Santiago',
};

const REGISTRO_VALIDO: RegistroObservacion = {
  id: 'obs-1',
  astroId: 'M31',
  nombreAstro: 'M31 · Galaxia de Andrómeda',
  categoriaAstro: 'messier',
  fechaIso: '2026-11-30T23:30:00.000Z',
  claveDiaCivil: '2026-12-01',
  timezone: 'Europe/Madrid',
  observatorioNombre: 'Valencia',
  latitud: 39.4699,
  longitud: -0.3763,
  bortle: 6,
  seeing: 4,
  equipoUsado: 'Newton 150/750 · Ocular 10 mm (75x)',
  notas: 'Núcleo brillante y halo extendido con visión lateral.',
};

function ConsumidorCuadernoPrueba() {
  const cuaderno = useCuadernoObservacion();
  return createElement(
    'div',
    {
      'data-total': String(cuaderno.registros.length),
      'data-unicos': String(cuaderno.totalObservadosUnicos),
      'data-m31': String(cuaderno.estaObservado('M31')),
      'data-m42': String(cuaderno.estaObservado('M42')),
    },
    `${cuaderno.registros.length}|${cuaderno.totalObservadosUnicos}`
  );
}

describe('useCuadernoObservacion — validación, IANA, límites y persistencia', () => {
  let mockStorage: ReturnType<typeof crearStorageMemoria>;

  beforeEach(() => {
    mockStorage = crearStorageMemoria();
    vi.stubGlobal('localStorage', mockStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('crea un registro con zona horaria IANA explícita, claveDiaCivil y metadatos del observatorio', () => {
    const instante = new Date('2026-11-30T23:30:00.000Z'); // 20:30 del 2026-11-30 en America/Santiago
    const registro = construirRegistroObservacion(
      {
        astroId: 'M42',
        nombreAstro: 'M42 · Nebulosa de Orión',
        categoriaAstro: 'messier',
        seeing: 5,
        equipoUsado: 'Newton 150/750 · Ocular 10 mm (75x)',
        notas: 'Trapecio resuelto con total nitidez.',
      },
      {
        ubicacion: UBICACION_SANTIAGO,
        fechaSeleccionada: instante,
        claveDiaCivil: '2026-11-30',
      }
    );

    expect(registro.id.length).toBeGreaterThan(0);
    expect(registro.astroId).toBe('M42');
    expect(registro.categoriaAstro).toBe('messier');
    expect(registro.fechaIso).toBe('2026-11-30T23:30:00.000Z');
    expect(registro.claveDiaCivil).toBe('2026-11-30');
    expect(registro.timezone).toBe('America/Santiago');
    expect(registro.observatorioNombre).toBe('Observatorio Cerro Calán');
    expect(registro.bortle).toBe(5);
    expect(registro.seeing).toBe(5);
    expect(esRegistroObservacionValido(registro)).toBe(true);

    const fechaSantiago = formatearFechaHoraRegistroIANA(
      registro.fechaIso,
      registro.timezone,
      registro.latitud,
      registro.longitud
    );
    expect(fechaSantiago).toContain('20:30');
    expect(fechaSantiago).toContain('America/Santiago');

    const md = generarMarkdownCuaderno([registro]);
    expect(md).toContain('America/Santiago');
    expect(md).toContain('20:30');
    expect(md).toContain('Progreso Messier:** 1 / 110');
  });

  it('rechaza de forma segura JSON corrupto y registros malformados en localStorage', () => {
    mockStorage.setItem(CLAVE_CUADERNO_OBSERVACION, '{json-corrupto');
    expect(leerRegistrosCuadernoGuardados()).toEqual([]);

    const mezcla = JSON.stringify([
      REGISTRO_VALIDO,
      null,
      { id: 'invalido', astroId: 'M42', seeing: 9 },
      { ...REGISTRO_VALIDO, id: 'obs-sin-fecha', fechaIso: 'fecha-rota' },
      { ...REGISTRO_VALIDO, id: 'obs-sin-cat', categoriaAstro: 'cometa' },
      { ...REGISTRO_VALIDO, id: 'obs-lat-mal', latitud: 140 },
      { ...REGISTRO_VALIDO, notas: 'Duplicado con mismo id que debe ignorarse' },
    ]);

    const recuperados = parsearRegistrosCuaderno(mezcla);
    expect(recuperados).toHaveLength(1);
    expect(recuperados[0].id).toBe('obs-1');
    expect(recuperados[0].notas).toBe(REGISTRO_VALIDO.notas);

    mockStorage.setItem.mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    expect(() => guardarRegistrosCuadernoEnStorage([REGISTRO_VALIDO])).not.toThrow();
  });

  it('acota la longitud de notas (<= 600), equipoUsado (<= 120) y el máximo de 250 registros', () => {
    const notasLargas = 'A'.repeat(950);
    const equipoLargo = 'E'.repeat(220);

    const registro = construirRegistroObservacion(
      {
        astroId: 'Jupiter',
        nombreAstro: 'Júpiter',
        categoriaAstro: 'planeta',
        seeing: 4,
        equipoUsado: equipoLargo,
        notas: notasLargas,
      },
      {
        ubicacion: UBICACION_SANTIAGO,
        fechaSeleccionada: new Date('2026-11-30T22:00:00.000Z'),
        claveDiaCivil: '2026-11-30',
      }
    );

    expect(registro.notas.length).toBe(MAX_LONGITUD_NOTAS_CUADERNO);
    expect(registro.equipoUsado?.length).toBe(MAX_LONGITUD_EQUIPO_CUADERNO);

    const loteExcesivo: RegistroObservacion[] = Array.from(
      { length: MAX_REGISTROS_CUADERNO + 35 },
      (_, indice) => ({
        ...REGISTRO_VALIDO,
        id: `obs-${indice}`,
      })
    );

    const acotados = parsearRegistrosCuaderno(JSON.stringify(loteExcesivo));
    expect(acotados).toHaveLength(MAX_REGISTROS_CUADERNO);
  });

  it('calcula totalObservadosUnicos correctamente e integra con ObservatoryProvider', () => {
    const registros: RegistroObservacion[] = [
      REGISTRO_VALIDO,
      { ...REGISTRO_VALIDO, id: 'obs-2', astroId: 'm31' }, // Mismo astro en minúsculas
      {
        ...REGISTRO_VALIDO,
        id: 'obs-3',
        astroId: 'Moon',
        nombreAstro: 'Luna',
        categoriaAstro: 'luna',
      },
      {
        ...REGISTRO_VALIDO,
        id: 'obs-4',
        astroId: 'ORI',
        nombreAstro: 'Orión',
        categoriaAstro: 'constelacion',
      },
    ];

    expect(calcularTotalObservadosUnicos(registros)).toBe(3);

    guardarRegistrosCuadernoEnStorage(registros);
    const html = renderToStaticMarkup(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date('2026-11-30T23:00:00.000Z'),
        children: createElement(ConsumidorCuadernoPrueba),
      })
    );

    expect(html).toContain('data-total="4"');
    expect(html).toContain('data-unicos="3"');
    expect(html).toContain('data-m31="true"');
    expect(html).toContain('data-m42="false"');
  });

  it('recupera estado limpio sin lanzar ante null, arrays con tipos inesperados o fallos de lectura de localStorage', () => {
    const cargasCorruptas: readonly (string | null)[] = [
      null,
      '',
      'null',
      '{}',
      '123',
      '"texto"',
      JSON.stringify([
        null,
        99,
        'registro-roto',
        [],
        {
          id: 123,
          astroId: true,
          nombreAstro: {},
          categoriaAstro: 'messier',
          fechaIso: '2026-11-30T23:30:00.000Z',
          claveDiaCivil: '2026-11-30',
          timezone: 'Europe/Madrid',
          observatorioNombre: 'Madrid',
          latitud: '40.4',
          longitud: -3.7,
          bortle: 4,
          seeing: '5',
          notas: 999,
        },
      ]),
    ];

    for (const carga of cargasCorruptas) {
      expect(() => parsearRegistrosCuaderno(carga)).not.toThrow();
      expect(parsearRegistrosCuaderno(carga)).toEqual([]);
    }

    // Montaje del hook con localStorage corrupto no debe lanzar
    mockStorage.setItem(CLAVE_CUADERNO_OBSERVACION, 'null');
    const htmlRecuperado = renderToStaticMarkup(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date('2026-11-30T23:00:00.000Z'),
        children: createElement(ConsumidorCuadernoPrueba),
      })
    );
    expect(htmlRecuperado).toContain('data-total="0"');
    expect(htmlRecuperado).toContain('data-unicos="0"');

    // Excepción al leer localStorage
    mockStorage.getItem.mockImplementation(() => {
      throw new DOMException('SecurityError');
    });
    expect(() => leerRegistrosCuadernoGuardados()).not.toThrow();
    expect(leerRegistrosCuadernoGuardados()).toEqual([]);
  });
});

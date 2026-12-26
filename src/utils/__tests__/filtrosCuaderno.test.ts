import { describe, expect, it } from 'vitest';
import type { RegistroObservacion } from '../../types/astronomy';
import {
  FILTROS_CUADERNO_INICIALES,
  contarFiltrosActivos,
  esRangoFechasInvertido,
  filtrarRegistrosCuaderno,
  normalizarTextoBusqueda,
  type CriteriosFiltroCuaderno,
} from '../filtrosCuaderno';

const REGISTROS_PRUEBA: RegistroObservacion[] = [
  {
    id: 'obs-1',
    astroId: 'M31',
    nombreAstro: 'M31 · Galaxia de Andrómeda',
    categoriaAstro: 'messier',
    fechaIso: '2026-10-10T22:30:00.000Z',
    claveDiaCivil: '2026-10-11',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Sierra de Gredos',
    latitud: 40.35,
    longitud: -5.22,
    bortle: 3,
    seeing: 5,
    equipoUsado: 'Newton 200/1000 · Ocular 25 mm',
    notas: 'Núcleo muy brillante con banda de polvo visible.',
  },
  {
    id: 'obs-2',
    astroId: 'Jupiter',
    nombreAstro: 'Júpiter',
    categoriaAstro: 'planeta',
    fechaIso: '2026-10-15T21:15:00.000Z',
    claveDiaCivil: '2026-10-15',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Observatorio del Teide',
    latitud: 28.3,
    longitud: -16.51,
    bortle: 2,
    seeing: 4,
    equipoUsado: 'Maksutov 127/1500 · Barlow 2x',
    notas: 'Gran Mancha Roja y tránsito de Ío.',
  },
  {
    id: 'obs-3',
    astroId: 'Moon',
    nombreAstro: 'Luna',
    categoriaAstro: 'luna',
    fechaIso: '2026-10-20T20:00:00.000Z',
    claveDiaCivil: '2026-10-20',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Terraza Madrid',
    latitud: 40.42,
    longitud: -3.7,
    bortle: 8,
    seeing: 2,
    notas: 'Cráteres del terminador con turbulencia moderada.',
  },
  {
    id: 'obs-4',
    astroId: 'ORI',
    nombreAstro: 'Orión',
    categoriaAstro: 'constelacion',
    fechaIso: '2026-10-25T23:30:00.000Z',
    claveDiaCivil: '2026-10-26',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'La Palma · Roque de los Muchachos',
    latitud: 28.76,
    longitud: -17.89,
    bortle: 1,
    seeing: 3,
    notas: '',
  },
];

describe('filtrosCuaderno.ts', () => {
  it('normaliza texto eliminando tildes, mayúsculas y espacios exteriores', () => {
    expect(normalizarTextoBusqueda('  Andrómeda · JÚPITER · Ío  ')).toBe(
      'andromeda · jupiter · io'
    );
  });

  it('cuenta correctamente los filtros activos', () => {
    expect(contarFiltrosActivos(FILTROS_CUADERNO_INICIALES)).toBe(0);

    const completos: CriteriosFiltroCuaderno = {
      texto: 'jupiter',
      categoria: 'planeta',
      seeingMinimo: 4,
      fechaDesde: '2026-10-01',
      fechaHasta: '2026-10-31',
    };
    expect(contarFiltrosActivos(completos)).toBe(5);
  });

  it('busca de forma insensible a tildes y mayúsculas sobre astro, notas, ubicación y equipo', () => {
    const porNombreSinTilde = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      texto: 'andromeda',
    });
    expect(porNombreSinTilde.registros.map((r) => r.id)).toEqual(['obs-1']);

    const porNotaSinTilde = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      texto: 'transito de io',
    });
    expect(porNotaSinTilde.registros.map((r) => r.id)).toEqual(['obs-2']);

    const porEquipo = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      texto: 'MAKSUTOV',
    });
    expect(porEquipo.registros.map((r) => r.id)).toEqual(['obs-2']);

    const porUbicacion = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      texto: 'roque de los muchachos',
    });
    expect(porUbicacion.registros.map((r) => r.id)).toEqual(['obs-4']);
  });

  it('filtra por categoría y por seeing mínimo combinados', () => {
    const soloMessier = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      categoria: 'messier',
    });
    expect(soloMessier.registros.map((r) => r.id)).toEqual(['obs-1']);

    const seeingAlto = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      seeingMinimo: 4,
    });
    expect(seeingAlto.registros.map((r) => r.id)).toEqual(['obs-1', 'obs-2']);

    const seeingExcelenteYPlaneta = filtrarRegistrosCuaderno(REGISTROS_PRUEBA, {
      ...FILTROS_CUADERNO_INICIALES,
      categoria: 'planeta',
      seeingMinimo: 5,
    });
    expect(seeingExcelenteYPlaneta.registros).toEqual([]);
    expect(seeingExcelenteYPlaneta.totalOriginal).toBe(4);
    expect(seeingExcelenteYPlaneta.filtrosActivos).toBe(2);
  });

  it('filtra por rangos de fecha abiertos, exactos, invertidos y respeta la zona horaria IANA', () => {
    // 2026-10-10T22:30:00Z es 2026-10-11 en Europe/Madrid (UTC+2), pero 2026-10-10 en America/Los_Angeles (UTC-7)
    const desdeMadrid = filtrarRegistrosCuaderno(
      REGISTROS_PRUEBA,
      { ...FILTROS_CUADERNO_INICIALES, fechaDesde: '2026-10-15' },
      'Europe/Madrid'
    );
    expect(desdeMadrid.registros.map((r) => r.id)).toEqual(['obs-2', 'obs-3', 'obs-4']);

    const hastaMadrid = filtrarRegistrosCuaderno(
      REGISTROS_PRUEBA,
      { ...FILTROS_CUADERNO_INICIALES, fechaHasta: '2026-10-15' },
      'Europe/Madrid'
    );
    expect(hastaMadrid.registros.map((r) => r.id)).toEqual(['obs-1', 'obs-2']);

    const exactoLosAngeles = filtrarRegistrosCuaderno(
      REGISTROS_PRUEBA,
      {
        ...FILTROS_CUADERNO_INICIALES,
        fechaDesde: '2026-10-10',
        fechaHasta: '2026-10-10',
      },
      'America/Los_Angeles'
    );
    expect(exactoLosAngeles.registros.map((r) => r.id)).toEqual(['obs-1']);

    const exactoTokio = filtrarRegistrosCuaderno(
      REGISTROS_PRUEBA,
      {
        ...FILTROS_CUADERNO_INICIALES,
        fechaDesde: '2026-10-11',
        fechaHasta: '2026-10-11',
      },
      'Asia/Tokyo'
    );
    expect(exactoTokio.registros.map((r) => r.id)).toEqual(['obs-1']);

    const criteriosInvertidos: CriteriosFiltroCuaderno = {
      ...FILTROS_CUADERNO_INICIALES,
      fechaDesde: '2026-10-25',
      fechaHasta: '2026-10-10',
    };
    expect(esRangoFechasInvertido(criteriosInvertidos)).toBe(true);
    const invertido = filtrarRegistrosCuaderno(
      REGISTROS_PRUEBA,
      criteriosInvertidos,
      'Europe/Madrid'
    );
    expect(invertido.registros).toEqual([]);
    expect(invertido.totalOriginal).toBe(4);
    expect(invertido.filtrosActivos).toBe(2);
  });

  it('maneja de forma defensiva registros antiguos con campos opcionales vacíos o indefinidos', () => {
    const registrosParciales: Array<Partial<RegistroObservacion>> = [
      {
        id: 'legacy-1',
        astroId: 'M42',
        nombreAstro: 'Nebulosa de Orión',
        categoriaAstro: 'messier',
        claveDiaCivil: '2025-12-01',
        // sin fechaIso, sin equipoUsado, sin notas, sin seeing
      },
      {
        id: 'legacy-2',
        astroId: 'Saturn',
        nombreAstro: 'Saturno',
        categoriaAstro: 'planeta',
        claveDiaCivil: '2025-12-05',
        seeing: 4,
      },
    ];

    const resTexto = filtrarRegistrosCuaderno(registrosParciales, {
      ...FILTROS_CUADERNO_INICIALES,
      texto: 'orion',
    });
    expect(resTexto.registros.map((r) => r.id)).toEqual(['legacy-1']);

    const resSeeing = filtrarRegistrosCuaderno(registrosParciales, {
      ...FILTROS_CUADERNO_INICIALES,
      seeingMinimo: 3,
    });
    expect(resSeeing.registros.map((r) => r.id)).toEqual(['legacy-2']);

    const resFecha = filtrarRegistrosCuaderno(registrosParciales, {
      ...FILTROS_CUADERNO_INICIALES,
      fechaDesde: '2025-12-01',
      fechaHasta: '2025-12-02',
    });
    expect(resFecha.registros.map((r) => r.id)).toEqual(['legacy-1']);
  });
});

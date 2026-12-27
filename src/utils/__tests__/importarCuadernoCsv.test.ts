import { describe, expect, it } from 'vitest';
import type { RegistroObservacion } from '../../types/astronomy';
import { generarCsvCuaderno } from '../exportarSesion';
import {
  desneutralizarFormulaCsv,
  detectarSeparadorCsv,
  importarRegistrosDesdeCsv,
  parsearLineasCsvRfc4180,
} from '../importarCuadernoCsv';

const REGISTRO_COMPLEJO: RegistroObservacion = {
  id: 'obs-rt-1',
  astroId: 'M42',
  nombreAstro: 'M42 · "Gran Nebulosa", Orión',
  categoriaAstro: 'messier',
  fechaIso: '2026-11-02T22:45:00.000Z',
  claveDiaCivil: '2026-11-02',
  timezone: 'Europe/Madrid',
  observatorioNombre: 'Sierra Nevada; Granada',
  latitud: -34.60372,
  longitud: -58.38159,
  bortle: 3,
  seeing: 5,
  equipoUsado: '=SUM(A1:A2) Newton 200',
  notas: '+CMD|"/C calc"!A0\nSegunda línea con "comillas" y coma, aquí.',
};

const REGISTRO_FORMULAS: RegistroObservacion = {
  id: 'obs-rt-2',
  astroId: 'Mars',
  nombreAstro: 'Marte',
  categoriaAstro: 'planeta',
  fechaIso: '2026-11-03T01:10:00.000Z',
  claveDiaCivil: '2026-11-03',
  timezone: 'Atlantic/Canary',
  observatorioNombre: '@Observatorio',
  latitud: 28.3,
  longitud: -16.51,
  bortle: 2,
  seeing: 4,
  equipoUsado: '-Filtro rojo #25',
  notas: 'Casquete polar nítido con tildes y eñe (España).',
};

describe('importarCuadernoCsv.ts — RFC 4180, round-trip, deduplicación y límites', () => {
  it('elimina BOM UTF-8, detecta separadores "," y ";" y parsea comillas escapadas y saltos internos', () => {
    const csvPuntoYComa =
      '\uFEFFFecha civil;ID Astro;Astro;Categoría;Seeing;Notas\r\n' +
      '2026-11-05;M31;"M31 · ""Andrómeda""; Núcleo";Messier;5;"Línea 1\nLínea 2; con punto y coma"\r\n';

    expect(detectarSeparadorCsv(csvPuntoYComa)).toBe(';');

    const filas = parsearLineasCsvRfc4180(csvPuntoYComa);
    expect(filas).toHaveLength(2);
    expect(filas[0]?.[0]).toBe('Fecha civil');
    expect(filas[1]?.[2]).toBe('M31 · "Andrómeda"; Núcleo');
    expect(filas[1]?.[5]).toBe('Línea 1\nLínea 2; con punto y coma');
  });

  it('revierte únicamente la neutralización de fórmulas al inicio exacto del texto', () => {
    expect(desneutralizarFormulaCsv("'=SUM(A1:A2)")).toBe('=SUM(A1:A2)');
    expect(desneutralizarFormulaCsv("'+CMD|calc")).toBe('+CMD|calc');
    expect(desneutralizarFormulaCsv("'-Filtro rojo")).toBe('-Filtro rojo');
    expect(desneutralizarFormulaCsv("'@Observatorio")).toBe('@Observatorio');

    // No modifica apóstrofes legítimos que no neutralizan fórmula
    expect(desneutralizarFormulaCsv("'Hola")).toBe("'Hola");
    expect(desneutralizarFormulaCsv("Texto con '= en medio")).toBe("Texto con '= en medio");
  });

  it('realiza round-trip completo con generarCsvCuaderno preservando BOM, tildes, comillas, saltos de línea y fórmulas', () => {
    const csvExportado = generarCsvCuaderno([REGISTRO_COMPLEJO, REGISTRO_FORMULAS]);

    let contadorId = 0;
    const resultado = importarRegistrosDesdeCsv(csvExportado, [], {
      generarId: () => `imp-${++contadorId}`,
    });

    expect(resultado.filasInvalidas).toBe(0);
    expect(resultado.duplicadosOmitidos).toBe(0);
    expect(resultado.recortadosPorLimite).toBe(0);
    expect(resultado.erroresDetalle).toEqual([]);
    expect(resultado.validos).toHaveLength(2);

    const [primero, segundo] = resultado.validos;
    expect(primero).toMatchObject({
      astroId: REGISTRO_COMPLEJO.astroId,
      nombreAstro: REGISTRO_COMPLEJO.nombreAstro,
      categoriaAstro: REGISTRO_COMPLEJO.categoriaAstro,
      fechaIso: REGISTRO_COMPLEJO.fechaIso,
      claveDiaCivil: REGISTRO_COMPLEJO.claveDiaCivil,
      timezone: REGISTRO_COMPLEJO.timezone,
      observatorioNombre: REGISTRO_COMPLEJO.observatorioNombre,
      latitud: REGISTRO_COMPLEJO.latitud,
      longitud: REGISTRO_COMPLEJO.longitud,
      bortle: REGISTRO_COMPLEJO.bortle,
      seeing: REGISTRO_COMPLEJO.seeing,
      equipoUsado: REGISTRO_COMPLEJO.equipoUsado,
      notas: REGISTRO_COMPLEJO.notas,
    });

    expect(segundo).toMatchObject({
      astroId: REGISTRO_FORMULAS.astroId,
      nombreAstro: REGISTRO_FORMULAS.nombreAstro,
      categoriaAstro: REGISTRO_FORMULAS.categoriaAstro,
      fechaIso: REGISTRO_FORMULAS.fechaIso,
      claveDiaCivil: REGISTRO_FORMULAS.claveDiaCivil,
      timezone: REGISTRO_FORMULAS.timezone,
      observatorioNombre: REGISTRO_FORMULAS.observatorioNombre,
      latitud: REGISTRO_FORMULAS.latitud,
      longitud: REGISTRO_FORMULAS.longitud,
      bortle: REGISTRO_FORMULAS.bortle,
      seeing: REGISTRO_FORMULAS.seeing,
      equipoUsado: REGISTRO_FORMULAS.equipoUsado,
      notas: REGISTRO_FORMULAS.notas,
    });
  });

  it('soporta importación con separador ";" y decimales con coma en coordenadas', () => {
    const csv = [
      'Fecha civil;Zona horaria;ID Astro;Astro;Categoría;Observatorio;Latitud;Longitud;Bortle;Seeing;Equipo;Notas',
      '2026-12-01;Europe/Madrid;ORI;Orión;Constelación;Ávila;40,6565;-4,6812;4;4;Prismáticos 10x50;Cinturón muy nítido',
    ].join('\r\n');

    const res = importarRegistrosDesdeCsv(csv, []);
    expect(res.validos).toHaveLength(1);
    expect(res.validos[0]?.categoriaAstro).toBe('constelacion');
    expect(res.validos[0]?.latitud).toBe(40.6565);
    expect(res.validos[0]?.longitud).toBe(-4.6812);
    expect(res.validos[0]?.timezone).toBe('Europe/Madrid');
  });

  it('omite duplicados deterministas frente a existentes (incluso si fechaIso original tenía segundos) y dentro del mismo CSV', () => {
    const existenteConSegundos: RegistroObservacion = {
      ...REGISTRO_FORMULAS,
      fechaIso: '2026-11-03T01:10:42.850Z', // Los segundos se pierden al exportar a HH:MM
    };

    const csv = generarCsvCuaderno([REGISTRO_COMPLEJO, REGISTRO_FORMULAS, REGISTRO_COMPLEJO]);
    const res = importarRegistrosDesdeCsv(csv, [existenteConSegundos]);

    expect(res.validos).toHaveLength(1);
    expect(res.validos[0]?.astroId).toBe('M42');
    expect(res.duplicadosOmitidos).toBe(2); // REGISTRO_FORMULAS ya existente + segundo REGISTRO_COMPLEJO repetido
    expect(res.filasInvalidas).toBe(0);
  });

  it('respeta estrictamente el límite máximo de 250 registros informando recortadosPorLimite', () => {
    const existentes: RegistroObservacion[] = Array.from({ length: 248 }, (_, idx) => ({
      ...REGISTRO_FORMULAS,
      id: `exist-${idx}`,
      astroId: `M${(idx % 110) + 1}`,
      notas: `Nota existente ${idx}`,
      claveDiaCivil: '2026-10-01',
      fechaIso: new Date(Date.UTC(2026, 9, 1, 20, idx % 60, 0)).toISOString(),
    }));

    const nuevosCsv: RegistroObservacion[] = Array.from({ length: 5 }, (_, idx) => ({
      ...REGISTRO_FORMULAS,
      id: `nuevo-${idx}`,
      astroId: `M${idx + 1}`,
      nombreAstro: `M${idx + 1}`,
      categoriaAstro: 'messier',
      claveDiaCivil: '2026-12-10',
      fechaIso: new Date(Date.UTC(2026, 11, 10, 21, idx * 5, 0)).toISOString(),
      notas: `Nuevo registro ${idx}`,
    }));

    const csv = generarCsvCuaderno(nuevosCsv);
    const res = importarRegistrosDesdeCsv(csv, existentes, { limiteMaximo: 250 });

    expect(res.validos).toHaveLength(2);
    expect(res.recortadosPorLimite).toBe(3);
    expect(res.filasInvalidas).toBe(0);
  });

  it('rechaza archivos vacíos, cabeceras incompatibles y filas inválidas acotando erroresDetalle a 5 mensajes', () => {
    const vacio = importarRegistrosDesdeCsv('   \r\n  ', []);
    expect(vacio.validos).toEqual([]);
    expect(vacio.erroresDetalle[0]).toMatch(/vacío/i);

    const cabeceraIncompatible = importarRegistrosDesdeCsv('Nombre,Email,Telefono\nAna,a@b.c,123', []);
    expect(cabeceraIncompatible.validos).toEqual([]);
    expect(cabeceraIncompatible.erroresDetalle[0]).toMatch(/incompatible/i);

    const filasRotas = [
      'Fecha civil,ID Astro,Astro,Categoría,Latitud,Longitud,Bortle,Seeing,Notas',
      '2026-11-01,,,Messier,40,-3,4,4,Sin astro',
      '2026-11-02,M31,M31,Cometa,40,-3,4,4,Categoría inválida',
      '2026-02-31,M42,M42,Messier,40,-3,4,4,Fecha imposible',
      '2026-11-04,M45,M45,Messier,120,-3,4,4,Latitud imposible',
      '2026-11-05,M51,M51,Messier,40,-3,4,9,Seeing fuera de rango',
      '2026-11-06,M57,M57,Messier,40,-3,15,3,Bortle fuera de rango',
      '2026-11-07,Jupiter,Júpiter,Planeta,40,-3,4,5,Fila válida de control',
    ].join('\r\n');

    const res = importarRegistrosDesdeCsv(filasRotas, []);
    expect(res.validos).toHaveLength(1);
    expect(res.validos[0]?.astroId).toBe('Jupiter');
    expect(res.filasInvalidas).toBe(6);
    expect(res.erroresDetalle).toHaveLength(5); // Acotado a los primeros 5 mensajes
  });
});

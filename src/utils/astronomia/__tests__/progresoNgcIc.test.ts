import { describe, expect, it } from 'vitest';
import { CATALOGO_NGC_IC_CURADO } from '../../../data/ngcIcCurado';
import {
  calcularResumenProgresoNgcIc,
  extraerIdsNgcIcDeTexto,
  extraerIdsNgcIcObservados,
  filtrarCatalogoNgcIc,
  formatearEtiquetaTipoNgcIc,
  normalizarIdNgcIc,
  type RegistroObservacionMinimoNgcIc,
} from '../progresoNgcIc';

describe('progresoNgcIc — normalización, cálculo puro de progreso y filtros cruzados', () => {
  it('normaliza variantes válidas de NGC e IC y elimina ceros a la izquierda', () => {
    expect(normalizarIdNgcIc('NGC7000')).toBe('NGC 7000');
    expect(normalizarIdNgcIc('ngc 7000')).toBe('NGC 7000');
    expect(normalizarIdNgcIc('NGC-7000')).toBe('NGC 7000');
    expect(normalizarIdNgcIc('ngc_0224')).toBe('NGC 224');
    expect(normalizarIdNgcIc('IC 0434')).toBe('IC 434');
    expect(normalizarIdNgcIc('ic434')).toBe('IC 434');
    expect(normalizarIdNgcIc('  ic_00434  ')).toBe('IC 434');
    expect(normalizarIdNgcIc('ngc_ic-NGC2237')).toBe('NGC 2237');
  });

  it('rechaza cadenas vacías, Messier, planetas, texto libre y números inválidos', () => {
    expect(normalizarIdNgcIc('')).toBeNull();
    expect(normalizarIdNgcIc('   ')).toBeNull();
    expect(normalizarIdNgcIc('M31')).toBeNull();
    expect(normalizarIdNgcIc('Jupiter')).toBeNull();
    expect(normalizarIdNgcIc('NGC 0')).toBeNull();
    expect(normalizarIdNgcIc('IC 0000')).toBeNull();
    expect(normalizarIdNgcIc('Nebulosa de Orión')).toBeNull();
    expect(normalizarIdNgcIc('NGC 7000 — Nebulosa Norteamérica')).toBeNull();
  });

  it('extrae identificadores válidos desde textos compuestos sin falsos positivos parciales', () => {
    expect(extraerIdsNgcIcDeTexto('NGC 7000 — Nebulosa Norteamérica')).toEqual(['NGC 7000']);
    expect(
      extraerIdsNgcIcDeTexto('Campo doble: NGC869 junto a ngc_0884 e IC-0434')
    ).toEqual(['NGC 869', 'NGC 884', 'IC 434']);

    // Respeto estricto de límites de palabra: NGC 70 no es NGC 7000 ni IC 43 es IC 434
    const observadosFalsos = extraerIdsNgcIcObservados([
      { astroId: 'NGC 70', nombreAstro: 'Objeto NGC 70' },
      { astroId: 'IC 43', nombreAstro: 'Objeto IC 43' },
      { astroId: 'M31', nombreAstro: 'M31 · Galaxia de Andrómeda' },
      { astroId: 'fooNGC7000', nombreAstro: 'Sin límite de palabra' },
    ]);
    expect(observadosFalsos.size).toBe(0);
  });

  it('deduplica múltiples registros del mismo objeto (incluyendo variantes de formato)', () => {
    const registros: RegistroObservacionMinimoNgcIc[] = [
      { astroId: 'NGC7000', nombreAstro: 'NGC 7000 · Nebulosa Norteamérica' },
      { astroId: 'ngc-07000', nombreAstro: 'Nebulosa Norteamérica' },
      { astroId: 'IC434', nombreAstro: 'IC 434 · Cabeza de Caballo' },
      { astroId: 'ic 0434', nombreAstro: 'Cabeza de Caballo (IC 434)' },
      { astroId: 'M42', nombreAstro: 'M42 · Gran Nebulosa de Orión' },
    ];

    const resumen = calcularResumenProgresoNgcIc(registros, '2026-10-25');

    const totalEsperado = CATALOGO_NGC_IC_CURADO.length;
    expect(resumen.totalCatalogo).toBe(totalEsperado);
    expect(resumen.observadosTotal).toBe(2);
    expect(resumen.pendientesTotal).toBe(totalEsperado - 2);
    expect(resumen.observadosTotal + resumen.pendientesTotal).toBe(resumen.totalCatalogo);
    expect(resumen.porcentajeTotal).toBe(Math.round((2 / totalEsperado) * 100));
    expect(resumen.idsObservados).toEqual(['IC 434', 'NGC 7000']);
    expect(resumen.porPrefijo.ngc.observados).toBe(1);
    expect(resumen.porPrefijo.ic.observados).toBe(1);
    expect(resumen.porPrefijo.ngc.total + resumen.porPrefijo.ic.total).toBe(totalEsperado);
  });

  it('devuelve contadores en cero sin NaN ante un cuaderno vacío y preserva totales por tipo y constelación', () => {
    const resumen = calcularResumenProgresoNgcIc([], '2026-10-25');

    const totalEsperado = CATALOGO_NGC_IC_CURADO.length;
    expect(resumen.totalCatalogo).toBe(totalEsperado);
    expect(resumen.observadosTotal).toBe(0);
    expect(resumen.pendientesTotal).toBe(totalEsperado);
    expect(resumen.porcentajeTotal).toBe(0);
    expect(Number.isNaN(resumen.porcentajeTotal)).toBe(false);
    expect(resumen.idsObservados).toEqual([]);
    expect(resumen.porPrefijo.ngc.porcentaje).toBe(0);
    expect(resumen.porPrefijo.ic.porcentaje).toBe(0);

    const sumaPorTipo = resumen.porTipo.reduce((acc, item) => acc + item.total, 0);
    const sumaPorConstelacion = resumen.porConstelacion.reduce(
      (acc, item) => acc + item.total,
      0
    );
    expect(sumaPorTipo).toBe(totalEsperado);
    expect(sumaPorConstelacion).toBe(totalEsperado);
    expect(formatearEtiquetaTipoNgcIc('nebulosa_emision')).toBe('Nebulosa de emisión');
  });

  it('ordena porConstelacion de forma determinista (mayor porcentaje primero, luego total y código alfabético)', () => {
    const registros: RegistroObservacionMinimoNgcIc[] = [
      { astroId: 'NGC 7331', nombreAstro: 'NGC 7331 · Galaxia Grupo Deer Lick' }, // PEG (1/1 = 100%)
    ];
    const resumen = calcularResumenProgresoNgcIc(registros, '2026-10-25');

    expect(resumen.porConstelacion[0]?.constelacion).toBe('PEG');
    expect(resumen.porConstelacion[0]?.porcentaje).toBe(100);
  });

  it('filtra el catálogo combinando estado, prefijo, constelación y búsqueda sin tildes', () => {
    const idsObservados = new Set<string>(['NGC 7000', 'IC 434']);

    const soloObservados = filtrarCatalogoNgcIc(CATALOGO_NGC_IC_CURADO, idsObservados, {
      estado: 'observados',
    });
    expect(soloObservados.map((o) => o.designacion)).toEqual(['IC 434', 'NGC 7000']);

    const observadosNgc = filtrarCatalogoNgcIc(CATALOGO_NGC_IC_CURADO, idsObservados, {
      estado: 'observados',
      prefijo: 'NGC',
    });
    expect(observadosNgc.map((o) => o.designacion)).toEqual(['NGC 7000']);

    const pendientesOri = filtrarCatalogoNgcIc(CATALOGO_NGC_IC_CURADO, idsObservados, {
      estado: 'pendientes',
      constelacion: 'ORI',
    });
    expect(pendientesOri.length).toBeGreaterThan(0);
    expect(pendientesOri.every((o) => o.constelacion === 'ORI')).toBe(true);
    expect(pendientesOri.some((o) => o.designacion === 'IC 434')).toBe(false);

    // Búsqueda sin tildes ("pelicano" → "Nebulosa del Pelícano")
    const busquedaSinTildes = filtrarCatalogoNgcIc(CATALOGO_NGC_IC_CURADO, idsObservados, {
      textoBusqueda: 'pelicano',
    });
    expect(busquedaSinTildes.map((o) => o.designacion)).toEqual(['IC 5070']);

    // Búsqueda compacta sin espacio ("ic434")
    const busquedaCompacta = filtrarCatalogoNgcIc(CATALOGO_NGC_IC_CURADO, idsObservados, {
      textoBusqueda: 'ic434',
    });
    expect(busquedaCompacta.map((o) => o.designacion)).toEqual(['IC 434']);
  });

  it('es completamente determinista e independiente del tick del Time-Lapse para la misma claveDiaCivil', () => {
    const registros: RegistroObservacionMinimoNgcIc[] = [
      { astroId: 'NGC 869', nombreAstro: 'NGC 869 · Doble Cúmulo de Perseo' },
    ];

    const resumenA = calcularResumenProgresoNgcIc(registros, '2026-12-28');
    const resumenB = calcularResumenProgresoNgcIc(registros, '2026-12-28');

    expect(resumenA).toEqual(resumenB);
    expect(resumenA.claveDiaCivil).toBe('2026-12-28');
  });
});

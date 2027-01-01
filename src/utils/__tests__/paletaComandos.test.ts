import { describe, expect, it } from 'vitest';
import { GLOSARIO_ASTRONOMICO } from '../../data/glosarioAstronomico';
import { CATALOGO_NGC_IC_CURADO } from '../../data/ngcIcCurado';
import type { ItemResultadoBuscadorAstros } from '../../types/astronomy';
import {
  ETIQUETA_CATEGORIA_PALETA,
  MAX_COMANDOS_ACCIONES_VISTAS,
  MAX_COMANDOS_ASTROS,
  MAX_COMANDOS_GLOSARIO,
  MAX_COMANDOS_PRIORITARIOS_VACIO,
  MAX_COMANDOS_TOTALES,
  calcularIndiceActivoPaleta,
  construirComandosBasePaleta,
  filtrarYAgruparComandosPaleta,
} from '../paletaComandos';

function crearAstrosSimulados(cantidad: number): ItemResultadoBuscadorAstros[] {
  return Array.from({ length: cantidad }, (_, indice) => ({
    id: `M${indice + 1}`,
    nombre: `M${indice + 1} · Objeto prueba ${indice + 1}`,
    categoria: 'messier',
    magnitud: 4.5 + indice * 0.2,
    subtitulo: `Galaxia (NGC ${100 + indice}) · Andrómeda`,
    altitud: 42 - indice,
    sobreHorizonte: true,
  }));
}

describe('Motor puro de la Paleta Global de Comandos (paletaComandos.ts)', () => {
  const comandosBase = construirComandosBasePaleta();

  it('construye las 4 secciones SSOT con atajos 1–4, subpaneles y acciones rápidas', () => {
    const ids = new Set(comandosBase.map((c) => c.id));
    expect(ids.has('seccion-cielo')).toBe(true);
    expect(ids.has('seccion-explorar')).toBe(true);
    expect(ids.has('seccion-herramientas')).toBe(true);
    expect(ids.has('seccion-guia')).toBe(true);
    expect(ids.has('accion-filtro-rojo')).toBe(true);
    expect(ids.has('accion-tema-ciclo')).toBe(true);
    expect(ids.has('accion-modal-brujula')).toBe(true);
    expect(ids.has('accion-modal-planificador')).toBe(true);
    expect(ids.has('accion-modal-cuaderno')).toBe(true);
    expect(ids.has('accion-modal-hoja-campo')).toBe(true);
    expect(ids.has('accion-modal-meteoros')).toBe(true);

    const seccionCielo = comandosBase.find((c) => c.id === 'seccion-cielo');
    expect(seccionCielo?.atajo).toBe('1');
    expect(ETIQUETA_CATEGORIA_PALETA.vista).toBe('Vistas');
    expect(ETIQUETA_CATEGORIA_PALETA.glosario).toBe('Glosario astronómico');
  });

  it('en consulta vacía muestra únicamente los comandos prioritarios acotados a 6 sin astros ni glosario', () => {
    const resultado = filtrarYAgruparComandosPaleta(
      '   ',
      comandosBase,
      crearAstrosSimulados(10),
      GLOSARIO_ASTRONOMICO,
      CATALOGO_NGC_IC_CURADO
    );

    expect(resultado.total).toBe(MAX_COMANDOS_PRIORITARIOS_VACIO);
    expect(resultado.listaPlana).toHaveLength(MAX_COMANDOS_PRIORITARIOS_VACIO);
    expect(resultado.grupos.map((g) => g.categoria)).toEqual(['vista', 'accion']);
    expect(resultado.listaPlana.some((c) => c.categoria === 'astro')).toBe(false);
    expect(resultado.listaPlana.some((c) => c.categoria === 'glosario')).toBe(false);
  });

  it('normaliza búsquedas sin tildes ni guiones en vistas, acciones y glosario', () => {
    const resBrujula = filtrarYAgruparComandosPaleta(
      'BRUJULA',
      comandosBase,
      [],
      GLOSARIO_ASTRONOMICO
    );
    expect(resBrujula.listaPlana.some((c) => c.destinoId === 'brujula')).toBe(true);

    const resFiltroRojo = filtrarYAgruparComandosPaleta(
      'filtro-rojo',
      comandosBase,
      [],
      GLOSARIO_ASTRONOMICO
    );
    expect(resFiltroRojo.listaPlana.some((c) => c.destinoTipo === 'filtro_rojo')).toBe(true);

    const resGlosario = filtrarYAgruparComandosPaleta(
      'star-hopping',
      comandosBase,
      [],
      GLOSARIO_ASTRONOMICO
    );
    expect(resGlosario.listaPlana.some((c) => c.destinoId === 'star-hopping')).toBe(true);

    const resEfemerides = filtrarYAgruparComandosPaleta(
      'efemerides',
      comandosBase,
      [],
      GLOSARIO_ASTRONOMICO
    );
    expect(resEfemerides.listaPlana.some((c) => c.destinoId === 'efemerides')).toBe(true);
  });

  it('aplica los topes estrictos por grupo (8 vistas/acciones, 8 astros, 5 glosario) y total (<= 24)', () => {
    const resultado = filtrarYAgruparComandosPaleta(
      'a',
      comandosBase,
      crearAstrosSimulados(15),
      GLOSARIO_ASTRONOMICO,
      CATALOGO_NGC_IC_CURADO
    );

    const totalBase = resultado.listaPlana.filter(
      (c) => c.categoria === 'vista' || c.categoria === 'accion'
    ).length;
    const totalAstros = resultado.listaPlana.filter((c) => c.categoria === 'astro').length;
    const totalGlosario = resultado.listaPlana.filter((c) => c.categoria === 'glosario').length;

    expect(totalBase).toBeLessThanOrEqual(MAX_COMANDOS_ACCIONES_VISTAS);
    expect(totalAstros).toBeLessThanOrEqual(MAX_COMANDOS_ASTROS);
    expect(totalGlosario).toBeLessThanOrEqual(MAX_COMANDOS_GLOSARIO);
    expect(resultado.total).toBeLessThanOrEqual(MAX_COMANDOS_TOTALES);
    expect(resultado.listaPlana).toHaveLength(resultado.total);
  });

  it('combina objetos NGC/IC sin duplicar IDs y devuelve estado vacío limpio sin coincidencias', () => {
    const conNgc = filtrarYAgruparComandosPaleta(
      'NGC 869',
      comandosBase,
      [],
      GLOSARIO_ASTRONOMICO,
      [CATALOGO_NGC_IC_CURADO[0], CATALOGO_NGC_IC_CURADO[0]]
    );
    const astros = conNgc.listaPlana.filter((c) => c.categoria === 'astro');
    expect(astros).toHaveLength(1);
    expect(astros[0]?.destinoId).toBe('ngc_ic:NGC869');

    const vacio = filtrarYAgruparComandosPaleta(
      'zzzz-inexistente-9999',
      comandosBase,
      [],
      GLOSARIO_ASTRONOMICO
    );
    expect(vacio.total).toBe(0);
    expect(vacio.grupos).toEqual([]);
    expect(vacio.listaPlana).toEqual([]);
  });

  it('calcula índices de navegación circular con ArrowDown, ArrowUp, Home y End', () => {
    expect(calcularIndiceActivoPaleta(0, 0, 'ArrowDown')).toBeNull();
    expect(calcularIndiceActivoPaleta(0, 5, 'KeyA')).toBeNull();
    expect(calcularIndiceActivoPaleta(-1, 5, 'ArrowDown')).toBe(0);
    expect(calcularIndiceActivoPaleta(-1, 5, 'ArrowUp')).toBe(4);
    expect(calcularIndiceActivoPaleta(4, 5, 'ArrowDown')).toBe(0);
    expect(calcularIndiceActivoPaleta(0, 5, 'ArrowUp')).toBe(4);
    expect(calcularIndiceActivoPaleta(2, 5, 'Home')).toBe(0);
    expect(calcularIndiceActivoPaleta(2, 5, 'End')).toBe(4);
  });
});

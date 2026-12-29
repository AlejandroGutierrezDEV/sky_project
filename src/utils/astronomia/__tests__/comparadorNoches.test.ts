import { describe, expect, it } from 'vitest';
import type { EscenarioComparacionInput } from '../../../types/astronomy';
import {
  compararEscenariosPlan,
  desplazarClaveDiaCivil,
  formatearComparativaMarkdown,
  type ObjetivoComparacionPlanInput,
} from '../comparadorNoches';

const OBJETIVOS_INVIERNO: readonly ObjetivoComparacionPlanInput[] = [
  {
    id: 'messier-M42',
    codigo: 'M42',
    nombre: 'Nebulosa de Orión',
    categoria: 'messier',
    raHoras: 5.5881,
    decGrados: -5.3911,
  },
  {
    id: 'messier-M31',
    codigo: 'M31',
    nombre: 'Galaxia de Andrómeda',
    categoria: 'messier',
    raHoras: 0.7123,
    decGrados: 41.2692,
  },
];

const OBJETIVOS_AUSTRALES: readonly ObjetivoComparacionPlanInput[] = [
  {
    id: 'messier-M7',
    codigo: 'M7',
    nombre: 'Cúmulo de Ptolomeo',
    categoria: 'messier',
    raHoras: 17.8975,
    decGrados: -34.7933,
  },
  {
    id: 'messier-M8',
    codigo: 'M8',
    nombre: 'Nebulosa de la Laguna',
    categoria: 'messier',
    raHoras: 18.0633,
    decGrados: -24.3867,
  },
];

describe('comparadorNoches — lógica pura SSOT de comparación de noches y observatorios', () => {
  it('prefiere la noche de Luna Nueva frente a la noche de Luna Llena en el mismo observatorio', () => {
    const nocheOscura: EscenarioComparacionInput = {
      id: 'A',
      etiqueta: 'Madrid · Luna Nueva',
      claveDiaCivil: '2026-12-09',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      altitudMetros: 650,
      escalaBortle: 4,
    };

    const nocheLlena: EscenarioComparacionInput = {
      id: 'B',
      etiqueta: 'Madrid · Luna Llena',
      claveDiaCivil: '2026-12-24',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      altitudMetros: 650,
      escalaBortle: 4,
    };

    const resultado = compararEscenariosPlan(
      'dos_noches',
      nocheOscura,
      nocheLlena,
      OBJETIVOS_INVIERNO,
      {
        fechaReferenciaActual: new Date('2026-12-09T12:00:00Z'),
        tieneMeteoLocalA: true,
        tieneMeteoLocalB: false,
      }
    );

    expect(resultado.recomendado).toBe('A');
    expect(resultado.escenarioA.iluminacionLunarPct).toBeLessThan(10);
    expect(resultado.escenarioB.iluminacionLunarPct).toBeGreaterThan(90);
    expect(resultado.escenarioA.puntuacionPlan).toBeGreaterThan(
      resultado.escenarioB.puntuacionPlan
    );
    expect(resultado.escenarioA.puntuacionPlan).toBeGreaterThanOrEqual(0);
    expect(resultado.escenarioA.puntuacionPlan).toBeLessThanOrEqual(100);
    expect(resultado.escenarioA.notaMeteorologia).toBeNull();
    expect(resultado.escenarioB.notaMeteorologia).toMatch(/48 h.*offline/i);
    expect(resultado.motivoRecomendacion).toMatch(/Escenario A/i);

    const m42 = resultado.objetivos.find((o) => o.id === 'messier-M42');
    expect(m42).toBeDefined();
    expect(m42?.riesgoLunarA).toBe('bajo');
    expect(m42?.riesgoLunarB).toBe('alto');
    expect(m42?.ganador).toBe('A');
  });

  it('compara dos observatorios en distintos hemisferios y husos horarios IANA (Madrid vs. Santiago)', () => {
    const madrid: EscenarioComparacionInput = {
      id: 'A',
      etiqueta: 'Madrid',
      claveDiaCivil: '2026-07-14',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      altitudMetros: 650,
      escalaBortle: 7,
    };

    const santiago: EscenarioComparacionInput = {
      id: 'B',
      etiqueta: 'Atacama / Chile',
      claveDiaCivil: '2026-07-14',
      latitud: -24.6272,
      longitud: -70.4042,
      zonaHorariaIana: 'America/Santiago',
      altitudMetros: 2635,
      escalaBortle: 2,
    };

    const resultado = compararEscenariosPlan(
      'dos_observatorios',
      madrid,
      santiago,
      OBJETIVOS_AUSTRALES,
      { fechaReferenciaActual: new Date('2026-07-14T12:00:00Z') }
    );

    expect(resultado.modo).toBe('dos_observatorios');
    expect(resultado.recomendado).toBe('B');
    expect(resultado.escenarioB.altitudMediaMaximaGrados).toBeGreaterThan(
      resultado.escenarioA.altitudMediaMaximaGrados + 30
    );

    const m7 = resultado.objetivos.find((o) => o.id === 'messier-M7');
    expect(m7).toBeDefined();
    expect(m7!.deltaAltitudGrados).toBeGreaterThan(40);
    expect(m7!.ganador).toBe('B');
    // Al diferir las zonas horarias IANA, las ventanas deben mostrar la sigla horaria explícita
    expect(m7!.ventanaOptimaB).toMatch(/^\d{2}:\d{2}–\d{2}:\d{2}\s+\S+$/);
  });

  it('maneja cruces DST en Europe/Madrid (invierno CET vs. verano CEST) formateando cada ventana con su sigla', () => {
    const antesDst: EscenarioComparacionInput = {
      id: 'A',
      etiqueta: 'Madrid · Marzo (CET)',
      claveDiaCivil: '2026-03-20',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 4,
    };

    const trasDst: EscenarioComparacionInput = {
      id: 'B',
      etiqueta: 'Madrid · Abril (CEST)',
      claveDiaCivil: '2026-04-05',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 4,
    };

    const resultado = compararEscenariosPlan(
      'dos_noches',
      antesDst,
      trasDst,
      [OBJETIVOS_INVIERNO[0]],
      { fechaReferenciaActual: new Date('2026-03-20T12:00:00Z') }
    );

    const m42 = resultado.objetivos[0];
    expect(m42.ventanaOptimaA).toMatch(/^\d{2}:\d{2}–\d{2}:\d{2}\s+\S+$/);
    expect(Number.isFinite(m42.deltaAltitudGrados)).toBe(true);
    expect(Number.isFinite(resultado.escenarioA.puntuacionPlan)).toBe(true);
    expect(Number.isFinite(resultado.escenarioB.puntuacionPlan)).toBe(true);
  });

  it('devuelve empate limpio y delta 0 cuando ambos escenarios son idénticos', () => {
    const escenarioA: EscenarioComparacionInput = {
      id: 'A',
      etiqueta: 'Sierra de Gredos',
      claveDiaCivil: '2026-12-09',
      latitud: 40.25,
      longitud: -5.22,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 3,
    };
    const escenarioB: EscenarioComparacionInput = {
      ...escenarioA,
      id: 'B',
    };

    const resultado = compararEscenariosPlan(
      'dos_noches',
      escenarioA,
      escenarioB,
      OBJETIVOS_INVIERNO,
      { fechaReferenciaActual: new Date('2026-12-09T12:00:00Z') }
    );

    expect(resultado.recomendado).toBe('empate');
    expect(resultado.motivoRecomendacion).toBe('Ambos escenarios son idénticos.');
    expect(resultado.escenarioA.puntuacionPlan).toBe(resultado.escenarioB.puntuacionPlan);
    for (const obj of resultado.objetivos) {
      expect(obj.deltaAltitudGrados).toBe(0);
      expect(obj.ganador).toBe('empate');
    }
  });

  it('evita NaN con plan vacío o con objetivos que nunca alcanzan la altitud mínima', () => {
    const a: EscenarioComparacionInput = {
      id: 'A',
      etiqueta: 'Madrid A',
      claveDiaCivil: '2026-12-09',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 4,
    };
    const b: EscenarioComparacionInput = {
      id: 'B',
      etiqueta: 'Madrid B',
      claveDiaCivil: '2026-12-24',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 4,
    };

    const vacio = compararEscenariosPlan('dos_noches', a, b, [], {
      fechaReferenciaActual: new Date('2026-12-09T12:00:00Z'),
    });

    expect(vacio.objetivos).toHaveLength(0);
    expect(vacio.escenarioA.objetivosConVentanaOptima).toBe(0);
    expect(vacio.escenarioA.altitudMediaMaximaGrados).toBe(0);
    expect(Number.isNaN(vacio.escenarioA.altitudMediaMaximaGrados)).toBe(false);
    expect(Number.isNaN(vacio.escenarioA.puntuacionPlan)).toBe(false);
    expect(Number.isNaN(vacio.escenarioB.puntuacionPlan)).toBe(false);

    // Objetivo circumpolar sur invisible desde Madrid (Dec -84°)
    const sinVentana = compararEscenariosPlan(
      'dos_noches',
      a,
      b,
      [
        {
          id: 'estrella-austral-extrema',
          nombre: 'Estrella Austral Extrema',
          categoria: 'estrella',
          raHoras: 6,
          decGrados: -84,
        },
      ],
      { fechaReferenciaActual: new Date('2026-12-09T12:00:00Z') }
    );

    expect(sinVentana.escenarioA.objetivosConVentanaOptima).toBe(0);
    expect(sinVentana.escenarioB.objetivosConVentanaOptima).toBe(0);
    expect(Number.isFinite(sinVentana.escenarioA.altitudMediaMaximaGrados)).toBe(true);
    expect(sinVentana.objetivos[0].ventanaOptimaA).toBeNull();
    expect(sinVentana.objetivos[0].inicioBarraPctA).toBeNull();
  });

  it('genera Markdown limpio con resumen, veredicto, notas y tabla de objetivos', () => {
    const a: EscenarioComparacionInput = {
      id: 'A',
      etiqueta: 'Observatorio | Norte',
      claveDiaCivil: '2026-12-09',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 4,
    };
    const b: EscenarioComparacionInput = {
      id: 'B',
      etiqueta: 'Observatorio Sur',
      claveDiaCivil: desplazarClaveDiaCivil('2026-12-09', 15),
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      escalaBortle: 4,
    };

    const resultado = compararEscenariosPlan('dos_noches', a, b, OBJETIVOS_INVIERNO, {
      fechaReferenciaActual: new Date('2026-12-09T12:00:00Z'),
    });

    const md = formatearComparativaMarkdown(resultado);
    expect(md).toContain('# Comparativa de Planificación Nocturna — ConSidera Astro');
    expect(md).toContain('## Resumen de escenarios');
    expect(md).toContain('## Comparativa por objetivo');
    expect(md).toContain('Observatorio \\| Norte');
    expect(md).toContain('M42 · Nebulosa de Orión');
    expect(md).toContain('2026-12-09');
    expect(md).toContain('2026-12-24');
    expect(md).toContain('Europe/Madrid');
  });
});

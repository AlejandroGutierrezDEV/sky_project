import { describe, expect, it } from 'vitest';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../../data/ngcIcCurado';
import type {
  CatalogoObservabilidad,
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
  RegistroObservacion,
  ValoracionSeeing,
} from '../../types/astronomy';
import {
  calcularAnaliticaCuaderno,
  calcularSugerenciasPendientesHoy,
  construirAtlasConstelacionesUnificado,
  DIAS_MAPA_CALOR_VENTANA,
  MAX_EQUIPOS_VISIBLES,
  MAX_PUNTOS_EVOLUCION_SEEING,
  MAX_SUGERENCIAS_PENDIENTES_HOY,
} from '../analiticaCuaderno';
import { desplazarClaveDiaCivil } from '../astronomia/comparadorNoches';
import {
  construirContextoObservabilidadReal,
  evaluarObservabilidadCatalogo,
} from '../astronomia/observabilidadReal';

let contadorRegistros = 0;

function crearRegistro(
  parcial: Partial<RegistroObservacion> = {}
): RegistroObservacion {
  contadorRegistros += 1;
  const claveDia = parcial.claveDiaCivil ?? '2026-06-10';
  return {
    id: parcial.id ?? `reg-${contadorRegistros}`,
    astroId: parcial.astroId ?? 'M31',
    nombreAstro: parcial.nombreAstro ?? 'Galaxia de Andrómeda',
    categoriaAstro: parcial.categoriaAstro ?? 'messier',
    fechaIso:
      parcial.fechaIso !== undefined
        ? parcial.fechaIso
        : `${claveDia}T22:30:00.000Z`,
    claveDiaCivil: claveDia,
    timezone: parcial.timezone ?? 'Europe/Madrid',
    observatorioNombre: parcial.observatorioNombre ?? 'Sierra Norte',
    latitud: parcial.latitud ?? 40.42,
    longitud: parcial.longitud ?? -3.7,
    bortle: parcial.bortle ?? 4,
    seeing: parcial.seeing ?? 4,
    equipoUsado:
      parcial.equipoUsado !== undefined
        ? parcial.equipoUsado
        : 'Dobson 200/1200',
    notas: parcial.notas ?? 'Núcleo brillante y bandas de polvo',
  };
}

function crearEvaluacion(
  id: string,
  catalogo: CatalogoObservabilidad,
  parcial: Partial<EvaluacionObservabilidadObjeto> = {}
): EvaluacionObservabilidadObjeto {
  const estado: EstadoObservabilidadReal = parcial.estado ?? 'facil';
  const observablePorEstado =
    estado === 'facil' || estado === 'moderada' || estado === 'parcial_horizonte';
  return {
    id,
    catalogo,
    estado,
    etiquetaCorta: parcial.etiquetaCorta ?? 'Fácil',
    motivoPrincipal: parcial.motivoPrincipal ?? 'Buena altura y contraste',
    observableEstaNoche: parcial.observableEstaNoche ?? observablePorEstado,
    altitudMaximaGrados: parcial.altitudMaximaGrados ?? 58,
    altitudHorizonteEnCulminacionGrados:
      parcial.altitudHorizonteEnCulminacionGrados ?? 0,
    horaCulminacion: parcial.horaCulminacion ?? '01:20',
    ventanaInicioHora: parcial.ventanaInicioHora ?? '22:30',
    ventanaFinHora: parcial.ventanaFinHora ?? '04:15',
    magnitudAparente: parcial.magnitudAparente ?? 6.5,
    magnitudLimiteEstimada: parcial.magnitudLimiteEstimada ?? 12.2,
    margenMagnitud: parcial.margenMagnitud ?? 4.2,
    penalizacionExtensionMag: parcial.penalizacionExtensionMag ?? 0.5,
    riesgoLunarEtiqueta: parcial.riesgoLunarEtiqueta ?? 'Bajo',
  };
}

describe('analiticaCuaderno — motor analítico histórico, atlas y ranking diario', () => {
  it('maneja un cuaderno vacío sin divisiones por cero y con rejilla anual y atlas íntegros', () => {
    const resultado = calcularAnaliticaCuaderno({
      registros: [],
      claveDiaCivilReferencia: '2026-06-10',
      zonaHorariaIana: 'Europe/Madrid',
    });

    expect(resultado.totalRegistrosValidos).toBe(0);
    expect(resultado.claveDiaCivilReferencia).toBe('2026-06-10');
    expect(resultado.zonaHorariaIana).toBe('Europe/Madrid');

    // Mapa de calor anual alineado a semanas Lun..Dom
    expect(resultado.mapaCalor.length % 7).toBe(0);
    expect(resultado.totalSemanasMapa).toBe(resultado.mapaCalor.length / 7);
    expect(resultado.totalSemanasMapa).toBe(53);

    const celdasEnRango = resultado.mapaCalor.filter((c) => c.enRango);
    expect(celdasEnRango).toHaveLength(DIAS_MAPA_CALOR_VENTANA);
    expect(celdasEnRango[0]?.claveDiaCivil).toBe('2025-06-11');
    expect(celdasEnRango[celdasEnRango.length - 1]?.claveDiaCivil).toBe('2026-06-10');

    const celdasHoy = resultado.mapaCalor.filter((c) => c.esHoy);
    expect(celdasHoy).toHaveLength(1);
    expect(celdasHoy[0]?.claveDiaCivil).toBe('2026-06-10');
    // 2026-06-10 es miércoles => índice 2 (0=Lun, 1=Mar, 2=Mié)
    expect(celdasHoy[0]?.diaSemanaIndice).toBe(2);

    for (const celda of resultado.mapaCalor) {
      expect(celda.totalRegistros).toBe(0);
      expect(celda.seeingMedio).toBeNull();
      expect(celda.nivel).toBe(0);
      expect(celda.diaSemanaIndice).toBeGreaterThanOrEqual(0);
      expect(celda.diaSemanaIndice).toBeLessThanOrEqual(6);
    }

    // Rachas, seeing y equipos vacíos sin NaN
    expect(resultado.rachas).toEqual({
      rachaActualNoches: 0,
      mejorRachaNoches: 0,
      totalNochesActivasPeriodo: 0,
      fechaInicioPeriodo: '2025-06-11',
      fechaFinPeriodo: '2026-06-10',
      ultimaNocheClave: null,
    });
    expect(resultado.evolucionSeeing).toEqual([]);
    expect(resultado.usoEquipos).toEqual([]);

    // Atlas de 88 constelaciones, 110 Messier y todo el catálogo NGC/IC curado
    expect(resultado.atlasConstelaciones.totalConstelacionesIau).toBe(88);
    expect(resultado.atlasConstelaciones.constelaciones).toHaveLength(88);
    expect(resultado.atlasConstelaciones.totalMessier).toBe(CATALOGO_MESSIER.length);
    expect(resultado.atlasConstelaciones.totalMessier).toBe(110);
    expect(resultado.atlasConstelaciones.totalNgcIc).toBe(CATALOGO_NGC_IC_CURADO.length);
    expect(resultado.atlasConstelaciones.messierObservados).toBe(0);
    expect(resultado.atlasConstelaciones.ngcIcObservados).toBe(0);
    expect(resultado.atlasConstelaciones.completadas).toBe(0);
    expect(resultado.atlasConstelaciones.enProgreso).toBe(0);
    expect(resultado.atlasConstelaciones.pendientes).toBe(
      resultado.atlasConstelaciones.conCatalogoCurado
    );
  });

  it('soporta 250 registros y descarta entradas corruptas sin lanzar excepciones', () => {
    const registros250: RegistroObservacion[] = Array.from({ length: 250 }, (_, idx) => {
      const claveDia = desplazarClaveDiaCivil('2026-06-10', -(idx % 120));
      return crearRegistro({
        id: `masivo-${idx}`,
        astroId: `M${(idx % 110) + 1}`,
        fechaIso: `${claveDia}T21:15:00.000Z`,
        claveDiaCivil: claveDia,
        seeing: (((idx % 5) + 1) as ValoracionSeeing),
        equipoUsado: idx % 5 === 0 ? '   ' : `Tubo ${(idx % 4) + 1}`,
      });
    });

    const corruptoFechaIso = crearRegistro({
      id: 'corrupto-fecha',
      fechaIso: 'no-es-una-fecha-valida',
      claveDiaCivil: '2026-06-10',
    });
    const corruptoDiaImposible = crearRegistro({
      id: 'corrupto-feb-31',
      fechaIso: '',
      claveDiaCivil: '2026-02-31',
    });
    const corruptoSeeingAlto = crearRegistro({
      id: 'corrupto-seeing-9',
      fechaIso: '2026-06-09T21:00:00.000Z',
      claveDiaCivil: '2026-06-09',
      seeing: 9 as unknown as ValoracionSeeing,
      equipoUsado: '',
    });
    const corruptoSeeingNaN = crearRegistro({
      id: 'corrupto-seeing-nan',
      fechaIso: '2026-06-08T21:00:00.000Z',
      claveDiaCivil: '2026-06-08',
      seeing: Number.NaN as unknown as ValoracionSeeing,
      equipoUsado: '   ',
    });

    const resultado = calcularAnaliticaCuaderno({
      registros: [
        ...registros250,
        corruptoFechaIso,
        corruptoDiaImposible,
        corruptoSeeingAlto,
        corruptoSeeingNaN,
      ],
      claveDiaCivilReferencia: '2026-06-10',
      zonaHorariaIana: 'Europe/Madrid',
    });

    // Los 250 válidos + los 2 con fecha válida pero seeing corrupto = 252
    expect(resultado.totalRegistrosValidos).toBe(252);
    expect(resultado.evolucionSeeing.length).toBeLessThanOrEqual(
      MAX_PUNTOS_EVOLUCION_SEEING
    );
    for (const punto of resultado.evolucionSeeing) {
      expect(Number.isFinite(punto.seeingMedio)).toBe(true);
      expect(punto.seeingMedio).toBeGreaterThanOrEqual(1);
      expect(punto.seeingMedio).toBeLessThanOrEqual(5);
    }

    const sinEspecificar = resultado.usoEquipos.find((e) => e.esSinEspecificar);
    expect(sinEspecificar).toBeDefined();
    expect(sinEspecificar?.equipoEtiqueta).toBe('Sin especificar');
    // 50 de registros250 (idx % 5 === 0) + 2 con fecha válida y equipo vacío
    expect(sinEspecificar?.registros).toBe(52);

    // Una noche con SOLO seeing corrupto no aparece en evolucionSeeing ni con NaN en mapaCalor
    const soloCorruptoSeeing = calcularAnaliticaCuaderno({
      registros: [corruptoSeeingAlto, corruptoSeeingNaN],
      claveDiaCivilReferencia: '2026-06-10',
      zonaHorariaIana: 'Europe/Madrid',
    });
    expect(soloCorruptoSeeing.totalRegistrosValidos).toBe(2);
    expect(soloCorruptoSeeing.evolucionSeeing).toEqual([]);
    const celdaDia9 = soloCorruptoSeeing.mapaCalor.find(
      (c) => c.claveDiaCivil === '2026-06-09'
    );
    expect(celdaDia9?.totalRegistros).toBe(1);
    expect(celdaDia9?.seeingMedio).toBeNull();
  });

  it('respeta cruces reales de DST en Europe/Madrid (marzo y octubre) y husos negativos IANA', () => {
    // Cruce DST primavera Europe/Madrid: 2026-03-29 cambia de CET (+01) a CEST (+02)
    const registrosDstMarzo = [
      crearRegistro({
        fechaIso: '2026-03-28T23:30:00.000Z', // 00:30 CET del 29 mar en Madrid
        claveDiaCivil: '2026-03-28',
        timezone: 'Europe/Madrid',
      }),
      crearRegistro({
        fechaIso: '2026-03-28T21:00:00.000Z', // 22:00 CET del 28 mar en Madrid
        claveDiaCivil: '2026-03-28',
        timezone: 'Europe/Madrid',
      }),
      crearRegistro({
        fechaIso: '2026-03-29T22:30:00.000Z', // 00:30 CEST del 30 mar en Madrid
        claveDiaCivil: '2026-03-29',
        timezone: 'Europe/Madrid',
      }),
    ];

    const resMarzo = calcularAnaliticaCuaderno({
      registros: registrosDstMarzo,
      claveDiaCivilReferencia: '2026-03-30',
      zonaHorariaIana: 'Europe/Madrid',
    });

    expect(resMarzo.rachas.rachaActualNoches).toBe(3);
    expect(resMarzo.rachas.mejorRachaNoches).toBe(3);
    expect(resMarzo.rachas.ultimaNocheClave).toBe('2026-03-30');

    const celda29Mar = resMarzo.mapaCalor.find((c) => c.claveDiaCivil === '2026-03-29');
    const celda30Mar = resMarzo.mapaCalor.find((c) => c.claveDiaCivil === '2026-03-30');
    expect(celda29Mar?.totalRegistros).toBe(1);
    expect(celda29Mar?.diaSemanaIndice).toBe(6); // 2026-03-29 = domingo
    expect(celda30Mar?.totalRegistros).toBe(1);
    expect(celda30Mar?.diaSemanaIndice).toBe(0); // 2026-03-30 = lunes
    expect(celda29Mar?.etiquetaFechaCorta.toLowerCase()).toContain('29');
    expect(celda30Mar?.etiquetaFechaCorta.toLowerCase()).toContain('30');

    // Cruce DST otoño Europe/Madrid: 2026-10-25 cambia de CEST (+02) a CET (+01)
    const registrosDstOctubre = [
      crearRegistro({
        fechaIso: '2026-10-24T20:00:00.000Z', // 22:00 CEST del 24 oct
        claveDiaCivil: '2026-10-24',
      }),
      crearRegistro({
        fechaIso: '2026-10-25T20:00:00.000Z', // 21:00 CET del 25 oct
        claveDiaCivil: '2026-10-25',
      }),
      crearRegistro({
        fechaIso: '2026-10-26T20:00:00.000Z', // 21:00 CET del 26 oct
        claveDiaCivil: '2026-10-26',
      }),
    ];

    const resOctubre = calcularAnaliticaCuaderno({
      registros: registrosDstOctubre,
      claveDiaCivilReferencia: '2026-10-26',
      zonaHorariaIana: 'Europe/Madrid',
    });
    expect(resOctubre.rachas.rachaActualNoches).toBe(3);
    expect(resOctubre.rachas.mejorRachaNoches).toBe(3);

    // Huso negativo: America/New_York (EDT = UTC-4 en junio)
    const resNuevaYork = calcularAnaliticaCuaderno({
      registros: [
        crearRegistro({
          // 01:30Z del 15 jun = 21:30 EDT del 14 jun en Nueva York (domingo)
          fechaIso: '2026-06-15T01:30:00.000Z',
          claveDiaCivil: '2026-06-15',
          timezone: 'America/New_York',
        }),
      ],
      claveDiaCivilReferencia: '2026-06-15',
      zonaHorariaIana: 'America/New_York',
    });

    const celda14JunNy = resNuevaYork.mapaCalor.find(
      (c) => c.claveDiaCivil === '2026-06-14'
    );
    const celda15JunNy = resNuevaYork.mapaCalor.find(
      (c) => c.claveDiaCivil === '2026-06-15'
    );
    expect(celda14JunNy?.totalRegistros).toBe(1);
    expect(celda14JunNy?.diaSemanaIndice).toBe(6); // 2026-06-14 = domingo
    expect(celda14JunNy?.etiquetaFechaCorta.toLowerCase()).toContain('14');
    expect(celda15JunNy?.totalRegistros).toBe(0);
    // Última noche fue ayer (14 jun) respecto a hoy (15 jun) => racha viva de 1 noche
    expect(resNuevaYork.rachas.rachaActualNoches).toBe(1);
    expect(resNuevaYork.rachas.ultimaNocheClave).toBe('2026-06-14');
  });

  it('calcula escala de niveles del mapa de calor, rachas (hoy/ayer/rota/histórica) e ignora futuro en rachas', () => {
    const ref = '2026-06-10';

    // Escala determinista de niveles: 0->0, 1->1, 2-3->2, 4-5->3, >=6->4
    const registrosNiveles: RegistroObservacion[] = [
      // Día -10: 1 registro => nivel 1
      crearRegistro({ fechaIso: '2026-05-31T21:00:00.000Z', claveDiaCivil: '2026-05-31' }),
      // Día -9: 2 registros => nivel 2
      crearRegistro({ fechaIso: '2026-06-01T21:00:00.000Z', claveDiaCivil: '2026-06-01' }),
      crearRegistro({ fechaIso: '2026-06-01T21:30:00.000Z', claveDiaCivil: '2026-06-01' }),
      // Día -8: 3 registros => nivel 2
      crearRegistro({ fechaIso: '2026-06-02T21:00:00.000Z', claveDiaCivil: '2026-06-02' }),
      crearRegistro({ fechaIso: '2026-06-02T21:15:00.000Z', claveDiaCivil: '2026-06-02' }),
      crearRegistro({ fechaIso: '2026-06-02T21:30:00.000Z', claveDiaCivil: '2026-06-02' }),
      // Día -7: 4 registros => nivel 3
      ...Array.from({ length: 4 }, (_, i) =>
        crearRegistro({
          fechaIso: `2026-06-03T21:0${i}:00.000Z`,
          claveDiaCivil: '2026-06-03',
        })
      ),
      // Día -6: 5 registros => nivel 3
      ...Array.from({ length: 5 }, (_, i) =>
        crearRegistro({
          fechaIso: `2026-06-04T21:0${i}:00.000Z`,
          claveDiaCivil: '2026-06-04',
        })
      ),
      // Día -5: 6 registros => nivel 4
      ...Array.from({ length: 6 }, (_, i) =>
        crearRegistro({
          fechaIso: `2026-06-05T21:0${i}:00.000Z`,
          claveDiaCivil: '2026-06-05',
        })
      ),
    ];

    const resNiveles = calcularAnaliticaCuaderno({
      registros: registrosNiveles,
      claveDiaCivilReferencia: ref,
      zonaHorariaIana: 'UTC',
    });

    const nivelDe = (clave: string) =>
      resNiveles.mapaCalor.find((c) => c.claveDiaCivil === clave)?.nivel;
    expect(nivelDe('2026-05-30')).toBe(0);
    expect(nivelDe('2026-05-31')).toBe(1);
    expect(nivelDe('2026-06-01')).toBe(2);
    expect(nivelDe('2026-06-02')).toBe(2);
    expect(nivelDe('2026-06-03')).toBe(3);
    expect(nivelDe('2026-06-04')).toBe(3);
    expect(nivelDe('2026-06-05')).toBe(4);

    // Múltiples registros el mismo día cuentan como 1 sola noche en racha
    const resHoy = calcularAnaliticaCuaderno({
      registros: [
        crearRegistro({ fechaIso: '2026-06-08T22:00:00.000Z', claveDiaCivil: '2026-06-08' }),
        crearRegistro({ fechaIso: '2026-06-09T22:00:00.000Z', claveDiaCivil: '2026-06-09' }),
        crearRegistro({ fechaIso: '2026-06-10T20:00:00.000Z', claveDiaCivil: '2026-06-10' }),
        crearRegistro({ fechaIso: '2026-06-10T21:00:00.000Z', claveDiaCivil: '2026-06-10' }),
        crearRegistro({ fechaIso: '2026-06-10T22:00:00.000Z', claveDiaCivil: '2026-06-10' }),
      ],
      claveDiaCivilReferencia: ref,
      zonaHorariaIana: 'UTC',
    });
    expect(resHoy.rachas.rachaActualNoches).toBe(3);
    expect(resHoy.rachas.mejorRachaNoches).toBe(3);

    // Racha terminando ayer se mantiene viva
    const resAyer = calcularAnaliticaCuaderno({
      registros: [
        crearRegistro({ fechaIso: '2026-06-08T22:00:00.000Z', claveDiaCivil: '2026-06-08' }),
        crearRegistro({ fechaIso: '2026-06-09T22:00:00.000Z', claveDiaCivil: '2026-06-09' }),
      ],
      claveDiaCivilReferencia: ref,
      zonaHorariaIana: 'UTC',
    });
    expect(resAyer.rachas.rachaActualNoches).toBe(2);
    expect(resAyer.rachas.ultimaNocheClave).toBe('2026-06-09');

    // Racha rota tras 2 días civiles, pero preserva mejorRachaNoches histórica (> 365 días atrás)
    const resRota = calcularAnaliticaCuaderno({
      registros: [
        // Racha histórica de 5 noches hace ~2 años
        crearRegistro({ fechaIso: '2024-08-10T22:00:00.000Z', claveDiaCivil: '2024-08-10' }),
        crearRegistro({ fechaIso: '2024-08-11T22:00:00.000Z', claveDiaCivil: '2024-08-11' }),
        crearRegistro({ fechaIso: '2024-08-12T22:00:00.000Z', claveDiaCivil: '2024-08-12' }),
        crearRegistro({ fechaIso: '2024-08-13T22:00:00.000Z', claveDiaCivil: '2024-08-13' }),
        crearRegistro({ fechaIso: '2024-08-14T22:00:00.000Z', claveDiaCivil: '2024-08-14' }),
        // Dos noches recientes, terminando hace 2 días (2026-06-08)
        crearRegistro({ fechaIso: '2026-06-07T22:00:00.000Z', claveDiaCivil: '2026-06-07' }),
        crearRegistro({ fechaIso: '2026-06-08T22:00:00.000Z', claveDiaCivil: '2026-06-08' }),
        // Registro con fecha futura: ignorado en rachas/mapa, conservado en el Atlas
        crearRegistro({
          astroId: 'M42',
          nombreAstro: 'Nebulosa de Orión',
          fechaIso: '2026-06-20T22:00:00.000Z',
          claveDiaCivil: '2026-06-20',
        }),
      ],
      claveDiaCivilReferencia: ref,
      zonaHorariaIana: 'UTC',
    });

    expect(resRota.rachas.rachaActualNoches).toBe(0);
    expect(resRota.rachas.mejorRachaNoches).toBe(5);
    expect(resRota.rachas.ultimaNocheClave).toBe('2026-06-08');
    expect(resRota.rachas.totalNochesActivasPeriodo).toBe(2);
    // M42 observado en registro futuro se conserva en el Atlas
    const orion = resRota.atlasConstelaciones.constelaciones.find(
      (c) => c.codigoIau === 'ORI'
    );
    expect(orion?.messierObservados).toBe(1);
    expect(orion?.idsPendientes).not.toContain('M42');
  });

  it('acota evolución de seeing a 24 noches y agrupa > 8 equipos bajo "Otros equipos"', () => {
    // 30 noches distintas con seeing conocido (más 1 noche sin seeing válido)
    const registrosSeeing: RegistroObservacion[] = Array.from({ length: 30 }, (_, i) => {
      const claveDia = desplazarClaveDiaCivil('2026-05-01', i);
      return crearRegistro({
        astroId: `M${i + 1}`,
        fechaIso: `${claveDia}T22:00:00.000Z`,
        claveDiaCivil: claveDia,
        seeing: (((i % 5) + 1) as ValoracionSeeing),
      });
    });

    // Segunda observación en el último día (2026-05-30) para validar promedio y astrosUnicos
    registrosSeeing.push(
      crearRegistro({
        astroId: 'M30', // mismo astro que el día 29 (índice 29 => M30)
        fechaIso: '2026-05-30T23:00:00.000Z',
        claveDiaCivil: '2026-05-30',
        seeing: 4,
      }),
      crearRegistro({
        astroId: 'M31', // segundo astro distinto esa misma noche
        fechaIso: '2026-05-30T23:30:00.000Z',
        claveDiaCivil: '2026-05-30',
        seeing: 3,
      })
    );

    const resSeeing = calcularAnaliticaCuaderno({
      registros: registrosSeeing,
      claveDiaCivilReferencia: '2026-06-10',
      zonaHorariaIana: 'UTC',
    });

    expect(resSeeing.evolucionSeeing).toHaveLength(MAX_PUNTOS_EVOLUCION_SEEING);
    // Conserva las últimas 24 noches (del 2026-05-07 al 2026-05-30) en orden cronológico ascendente
    expect(resSeeing.evolucionSeeing[0]?.claveDiaCivil).toBe('2026-05-07');
    const ultimoPunto = resSeeing.evolucionSeeing[resSeeing.evolucionSeeing.length - 1];
    expect(ultimoPunto?.claveDiaCivil).toBe('2026-05-30');
    expect(ultimoPunto?.registros).toBe(3);
    expect(ultimoPunto?.astrosUnicos).toBe(2);
    // Día índice 29 tuvo seeing (29%5)+1 = 5; sumamos 4 y 3 => 12/3 = 4
    expect(ultimoPunto?.seeingMedio).toBe(4);

    // Agrupación de equipos: 11 equipos distintos con normalización de tildes/espacios
    const registrosEquipos: RegistroObservacion[] = [
      // Equipo A: 6 registros (con variantes de espacios y tildes)
      ...Array.from({ length: 4 }, (_, i) =>
        crearRegistro({
          fechaIso: `2026-06-0${(i % 4) + 1}T22:00:00.000Z`,
          claveDiaCivil: `2026-06-0${(i % 4) + 1}`,
          equipoUsado: 'Prismáticos 10×50',
          seeing: 4,
        })
      ),
      crearRegistro({
        fechaIso: '2026-06-05T22:00:00.000Z',
        claveDiaCivil: '2026-06-05',
        equipoUsado: '  prismaticos   10×50  ',
        seeing: 5,
      }),
      crearRegistro({
        fechaIso: '2026-06-06T22:00:00.000Z',
        claveDiaCivil: '2026-06-06',
        equipoUsado: 'PRISMÁTICOS 10×50',
        seeing: 3,
      }),
      // Equipos 2..7 con 5, 4, 3, 3, 2, 2 registros
      ...Array.from({ length: 5 }, () => crearRegistro({ equipoUsado: 'Dobson 200' })),
      ...Array.from({ length: 4 }, () => crearRegistro({ equipoUsado: 'Refractor 80ED' })),
      ...Array.from({ length: 3 }, () => crearRegistro({ equipoUsado: 'Mak 127' })),
      ...Array.from({ length: 3 }, () => crearRegistro({ equipoUsado: 'Newton 150' })),
      ...Array.from({ length: 2 }, () => crearRegistro({ equipoUsado: 'SC 203' })),
      ...Array.from({ length: 2 }, () => crearRegistro({ equipoUsado: 'Apo 102' })),
      // Cola de 4 equipos (1 registro cada uno en la misma noche 2026-06-10) => "Otros equipos"
      crearRegistro({
        fechaIso: '2026-06-10T21:00:00.000Z',
        claveDiaCivil: '2026-06-10',
        equipoUsado: 'Ojo desnudo',
        seeing: 5,
      }),
      crearRegistro({
        fechaIso: '2026-06-10T21:10:00.000Z',
        claveDiaCivil: '2026-06-10',
        equipoUsado: 'Refractor 70',
        seeing: 3,
      }),
      crearRegistro({
        fechaIso: '2026-06-10T21:20:00.000Z',
        claveDiaCivil: '2026-06-10',
        equipoUsado: 'Binoculares 15×70',
        seeing: 4,
      }),
      crearRegistro({
        fechaIso: '2026-06-10T21:30:00.000Z',
        claveDiaCivil: '2026-06-10',
        equipoUsado: 'Cámara 50 mm',
        seeing: 4,
      }),
    ];

    const resEquipos = calcularAnaliticaCuaderno({
      registros: registrosEquipos,
      claveDiaCivilReferencia: '2026-06-10',
      zonaHorariaIana: 'UTC',
    });

    expect(resEquipos.usoEquipos).toHaveLength(MAX_EQUIPOS_VISIBLES);
    expect(resEquipos.usoEquipos[0]?.equipoEtiqueta).toBe('Prismáticos 10×50');
    expect(resEquipos.usoEquipos[0]?.claveNormalizada).toBe('prismaticos 10×50');
    expect(resEquipos.usoEquipos[0]?.registros).toBe(6);
    expect(resEquipos.usoEquipos[0]?.nochesDistintas).toBe(6);
    expect(resEquipos.usoEquipos[0]?.seeingMedio).toBe(4);

    const otros = resEquipos.usoEquipos[MAX_EQUIPOS_VISIBLES - 1];
    expect(otros?.equipoEtiqueta).toBe('Otros equipos');
    expect(otros?.registros).toBe(4);
    // Los 4 registros de la cola ocurrieron la misma noche 2026-06-10 => 1 noche distinta
    expect(otros?.nochesDistintas).toBe(1);
    expect(otros?.seeingMedio).toBe(4);
    expect(otros?.esSinEspecificar).toBe(false);

    const sumaRegistrosEquipos = resEquipos.usoEquipos.reduce(
      (acc, item) => acc + item.registros,
      0
    );
    expect(sumaRegistrosEquipos).toBe(registrosEquipos.length);
  });

  it('garantiza la integridad del Atlas de 88 constelaciones (110 Messier + catálogo NGC/IC completo) y sus estados', () => {
    // Escogemos una constelación con pocos objetos para completarla: Triángulo (TRI)
    const messierTri = CATALOGO_MESSIER.filter((m) => m.constelacionIAU === 'TRI');
    const ngcTri = CATALOGO_NGC_IC_CURADO.filter((n) => n.constelacion === 'TRI');

    const registrosAtlas: RegistroObservacion[] = [
      // Completar TRI usando variantes de formato (minúsculas y ceros a la izquierda)
      ...messierTri.map((m) =>
        crearRegistro({
          astroId: m.id.toLowerCase().replace('m', 'M0'),
          nombreAstro: m.nombreComun ?? m.id,
        })
      ),
      ...ngcTri.map((n) =>
        crearRegistro({
          astroId: n.id.toLowerCase(),
          nombreAstro: n.nombreComun,
        })
      ),
      // Progreso parcial en Orión (solo M42)
      crearRegistro({
        astroId: 'messier-42',
        nombreAstro: 'Nebulosa de Orión',
      }),
      // Progreso parcial en Cisne (NGC 7000 con texto compuesto)
      crearRegistro({
        astroId: 'ngc_ic-NGC7000',
        nombreAstro: 'NGC 7000 — Nebulosa Norteamérica',
      }),
    ];

    const atlas = construirAtlasConstelacionesUnificado(registrosAtlas);

    expect(atlas.totalConstelacionesIau).toBe(88);
    expect(atlas.constelaciones).toHaveLength(88);
    expect(atlas.totalMessier).toBe(CATALOGO_MESSIER.length);
    expect(atlas.totalMessier).toBe(110);
    expect(atlas.totalNgcIc).toBe(CATALOGO_NGC_IC_CURADO.length);

    const sumaMessier = atlas.constelaciones.reduce((s, c) => s + c.messierTotal, 0);
    const sumaNgcIc = atlas.constelaciones.reduce((s, c) => s + c.ngcIcTotal, 0);
    expect(sumaMessier).toBe(CATALOGO_MESSIER.length);
    expect(sumaNgcIc).toBe(CATALOGO_NGC_IC_CURADO.length);

    const tri = atlas.constelaciones.find((c) => c.codigoIau === 'TRI');
    expect(tri).toBeDefined();
    expect(tri?.estado).toBe('completa');
    expect(tri?.porcentaje).toBe(100);
    expect(tri?.idsPendientes).toEqual([]);

    const ori = atlas.constelaciones.find((c) => c.codigoIau === 'ORI');
    expect(ori?.estado).toBe('en_progreso');
    expect(ori?.messierObservados).toBe(1);
    expect(ori?.idsPendientes).not.toContain('M42');

    const cyg = atlas.constelaciones.find((c) => c.codigoIau === 'CYG');
    expect(cyg?.estado).toBe('en_progreso');
    expect(cyg?.ngcIcObservados).toBe(1);
    expect(cyg?.idsPendientes).not.toContain('NGC 7000');

    const pendientes = atlas.constelaciones.filter((c) => c.estado === 'pendiente');
    const sinCatalogo = atlas.constelaciones.filter(
      (c) => c.estado === 'sin_catalogo_curado'
    );
    expect(pendientes.length).toBeGreaterThan(0);
    expect(sinCatalogo.length).toBeGreaterThan(0);
    expect(atlas.completadas).toBe(1);
    expect(atlas.enProgreso).toBe(2);
    expect(atlas.completadas + atlas.enProgreso + atlas.pendientes).toBe(
      atlas.conCatalogoCurado
    );

    // Orden predeterminado: primero en progreso/completas (TRI 100% primero), luego pendientes, luego sin catálogo
    expect(atlas.constelaciones[0]?.codigoIau).toBe('TRI');
    const indiceUltimaConProgreso = atlas.constelaciones.findLastIndex(
      (c) => c.totalCurado > 0 && c.porcentaje > 0
    );
    const indicePrimeraPendiente = atlas.constelaciones.findIndex(
      (c) => c.estado === 'pendiente'
    );
    const indicePrimeraSinCatalogo = atlas.constelaciones.findIndex(
      (c) => c.estado === 'sin_catalogo_curado'
    );
    expect(indiceUltimaConProgreso).toBeLessThan(indicePrimeraPendiente);
    expect(indicePrimeraPendiente).toBeLessThan(indicePrimeraSinCatalogo);

    // Orden natural de idsPendientes (M antes de NGC antes de IC, numérico)
    const vir = atlas.constelaciones.find((c) => c.codigoIau === 'VIR');
    expect(vir?.idsPendientes[0]).toBe('M49');
    const idxM58 = vir?.idsPendientes.indexOf('M58') ?? -1;
    const idxM104 = vir?.idsPendientes.indexOf('M104') ?? -1;
    expect(idxM58).toBeGreaterThanOrEqual(0);
    expect(idxM104).toBeGreaterThan(idxM58);
  });

  it('ordena sugerencias diarias excluyendo observados y no observables, premiando cierre de constelación', () => {
    // En Andrómeda (AND) hay M31, M32, M110 y posiblemente NGC/IC. Dejamos solo 1 objeto pendiente en AND.
    const atlasBase = construirAtlasConstelacionesUnificado([]);
    const andBase = atlasBase.constelaciones.find((c) => c.codigoIau === 'AND');
    expect(andBase).toBeDefined();

    // Observamos todos los objetos de AND excepto M31 (queda exactamente 1 pendiente en AND)
    const pendientesAndMenosM31 = (andBase?.idsPendientes ?? []).filter(
      (id) => id !== 'M31'
    );
    const registros = [
      ...pendientesAndMenosM31.map((id) =>
        crearRegistro({ astroId: id, nombreAstro: id })
      ),
      // También marcamos M42 como ya observado para verificar exclusión
      crearRegistro({ astroId: 'M42', nombreAstro: 'Nebulosa de Orión' }),
    ];

    const atlas = construirAtlasConstelacionesUnificado(registros);
    const andActual = atlas.constelaciones.find((c) => c.codigoIau === 'AND');
    expect(andActual?.idsPendientes).toEqual(['M31']);

    const evaluacionesMessier: Record<string, EvaluacionObservabilidadObjeto> = {
      // M42 ya observado: aunque sea fácil, debe excluirse
      M42: crearEvaluacion('M42', 'messier', {
        estado: 'facil',
        altitudMaximaGrados: 80,
        margenMagnitud: 7,
      }),
      // M31: fácil y cierra Andrómeda (falta 1) => debe ir por delante de M13 (mismas condiciones sin cierre)
      M31: crearEvaluacion('M31', 'messier', {
        estado: 'facil',
        altitudMaximaGrados: 60,
        margenMagnitud: 4,
      }),
      // M13: fácil con mismas condiciones que M31, pero Hércules tiene >2 pendientes
      M13: crearEvaluacion('M13', 'messier', {
        estado: 'facil',
        altitudMaximaGrados: 60,
        margenMagnitud: 4,
      }),
      // M57: moderada en Lira (constelación con exactamente 2 pendientes: M56 y M57)
      M57: crearEvaluacion('M57', 'messier', {
        estado: 'moderada',
        altitudMaximaGrados: 72,
        margenMagnitud: 2.1,
      }),
      // M81: moderada en Osa Mayor (> 2 pendientes) para validar motivo estándar con altitud
      M81: crearEvaluacion('M81', 'messier', {
        estado: 'moderada',
        altitudMaximaGrados: 54,
        margenMagnitud: 2.1,
      }),
      // M8: parcial horizonte (observable)
      M8: crearEvaluacion('M8', 'messier', {
        estado: 'parcial_horizonte',
        altitudMaximaGrados: 35,
        margenMagnitud: 3.0,
        observableEstaNoche: true,
      }),
      // M1: no observable esta noche => debe excluirse
      M1: crearEvaluacion('M1', 'messier', {
        estado: 'no_alcanza_horizonte',
        altitudMaximaGrados: -5,
        observableEstaNoche: false,
      }),
    };

    const evaluacionesNgcIc: Record<string, EvaluacionObservabilidadObjeto> = {
      // Clave sin espacio (tal como emite evaluarObservabilidadCatalogo para CATALOGO_NGC_IC_CURADO)
      NGC869: crearEvaluacion('NGC869', 'ngc_ic', {
        estado: 'facil',
        altitudMaximaGrados: 68,
        margenMagnitud: 5.5,
      }),
      // Objeto bloqueado por horizonte => excluido
      NGC7000: crearEvaluacion('NGC7000', 'ngc_ic', {
        estado: 'oculta_horizonte',
        observableEstaNoche: false,
      }),
    };

    const sugerencias = calcularSugerenciasPendientesHoy({
      atlas,
      evaluacionesMessier,
      evaluacionesNgcIc,
    });

    const ids = sugerencias.map((s) => s.id);
    expect(ids).not.toContain('M42');
    expect(ids).not.toContain('M1');
    expect(ids).not.toContain('NGC 7000');
    expect(ids).toContain('M31');
    expect(ids).toContain('M13');
    expect(ids).toContain('NGC 869');
    expect(ids).toContain('M57');
    expect(ids).toContain('M8');

    // M31 (con bonus de cierre de constelación) supera a M13 y a NGC 869
    const sugM31 = sugerencias.find((s) => s.id === 'M31');
    const sugM13 = sugerencias.find((s) => s.id === 'M13');
    const sugM57 = sugerencias.find((s) => s.id === 'M57');
    const sugM81 = sugerencias.find((s) => s.id === 'M81');
    const sugM8 = sugerencias.find((s) => s.id === 'M8');

    expect(sugM31?.prioridadPuntuacion).toBeGreaterThan(sugM13?.prioridadPuntuacion ?? 0);
    expect(sugM31?.motivoSugerencia).toContain('Cierra constelación (falta 1)');
    expect(sugM13?.prioridadPuntuacion).toBeGreaterThan(sugM57?.prioridadPuntuacion ?? 0);
    expect(sugM57?.prioridadPuntuacion).toBeGreaterThan(sugM81?.prioridadPuntuacion ?? 0);
    expect(sugM81?.prioridadPuntuacion).toBeGreaterThan(sugM8?.prioridadPuntuacion ?? 0);
    expect(sugM57?.motivoSugerencia).toContain('Moderada');
    expect(sugM57?.motivoSugerencia).toContain('Casi completa (faltan 2)');
    expect(sugM81?.motivoSugerencia).toContain('Moderada · Alt. máx. 54° · Pendiente en Messier');

    // Respeta límite personalizado y acotado
    const top2 = calcularSugerenciasPendientesHoy({
      atlas,
      evaluacionesMessier,
      evaluacionesNgcIc,
      limite: 2,
    });
    expect(top2).toHaveLength(2);
    expect(top2[0]?.id).toBe('M31');

    const limiteMinimo = calcularSugerenciasPendientesHoy({
      atlas,
      evaluacionesMessier,
      evaluacionesNgcIc,
      limite: 0,
    });
    expect(limiteMinimo).toHaveLength(1);
  });

  it('enlaza directamente con las evaluaciones reales de observabilidadReal.ts sin recalcular curvas', () => {
    const contexto = construirContextoObservabilidadReal({
      claveDiaCivil: '2026-06-15',
      ubicacion: {
        nombre: 'Madrid',
        latitud: 40.42,
        longitud: -3.7,
        altitud: 650,
        timezone: 'Europe/Madrid',
      },
      escalaBortle: 4,
      iluminacionLunarPorcentaje: 5,
      resumenTrenOpticoActivo: {
        telescopio: {
          id: 't1',
          nombre: 'Dobson 200',
          aperturaMm: 200,
          focalMm: 1200,
        },
        ocularA: null,
        ocularB: null,
        barlow: null,
        camara: null,
        focalEfectivaMm: 1200,
        relacionFocalEfectiva: 6,
        etiquetaVisualCuaderno: 'Dobson 200',
        etiquetaAstrofotoCuaderno: null,
      },
    });

    const evalMessier = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER.slice(0, 20),
      contexto,
    });
    const evalNgcIc = evaluarObservabilidadCatalogo({
      catalogo: 'ngc_ic',
      objetos: CATALOGO_NGC_IC_CURADO.slice(0, 20),
      contexto,
    });

    const atlas = construirAtlasConstelacionesUnificado([]);
    const sugerencias = calcularSugerenciasPendientesHoy({
      atlas,
      evaluacionesMessier: evalMessier.evaluacionesPorId,
      evaluacionesNgcIc: evalNgcIc.evaluacionesPorId,
    });

    expect(sugerencias.length).toBeGreaterThan(0);
    expect(sugerencias.length).toBeLessThanOrEqual(MAX_SUGERENCIAS_PENDIENTES_HOY);
    for (const sugerencia of sugerencias) {
      expect(sugerencia.evaluacion.observableEstaNoche).toBe(true);
      expect(sugerencia.motivoSugerencia.length).toBeGreaterThan(0);
    }
  });
});

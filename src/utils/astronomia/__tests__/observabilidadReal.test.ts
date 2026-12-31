// @vitest-environment node

import { beforeEach, describe, expect, it } from 'vitest';
import { CATALOGO_MESSIER } from '../../../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../../../data/ngcIcCurado';
import type {
  ContextoObservabilidadReal,
  PerfilHorizonteLocal,
} from '../../../types/astronomy';
import {
  construirClaveCacheObservabilidad,
  construirContextoObservabilidadReal,
  cumpleFiltroObservabilidad,
  evaluarObservabilidadCatalogo,
  formatearMensajePuentePlan,
  limpiarCacheObservabilidadReal,
  MAX_ENTRADAS_CACHE_OBSERVABILIDAD,
  MAX_OBJETIVOS_LOTE_EXPLORAR,
  seleccionarLoteObservabilidad,
  type ObjetoCatalogoObservabilidadInput,
} from '../observabilidadReal';
import {
  calcularMagnitudLimiteObservacion,
  calcularPenalizacionExtensionObjetoMag,
} from '../opticaTelescopio';
import {
  construirPerfilDesdePreset,
  PERFIL_HORIZONTE_DESPEJADO,
} from '../perfilHorizonte';

function crearContextoBase(
  parciales?: Partial<ContextoObservabilidadReal>
): ContextoObservabilidadReal {
  return {
    claveDiaCivil: '2026-10-15',
    zonaHorariaIana: 'Europe/Madrid',
    latitud: 40.42,
    longitud: -3.7,
    escalaBortle: 4,
    nelmEstimada: 6.2,
    iluminacionLunarPorcentaje: 10,
    aperturaMm: 200,
    nombreEquipoActivo: 'Dobson 200/1200',
    firmaPerfilHorizonte: 'despejado',
    horizonteEsDespejado: true,
    ...parciales,
  };
}

beforeEach(() => {
  limpiarCacheObservabilidadReal();
});

describe('SSOT óptico: magnitud límite y penalización de extensión', () => {
  it('calcula magnitud límite a simple vista (null o <= 7 mm) acotada a [1, 7.5]', () => {
    expect(calcularMagnitudLimiteObservacion(null, 6.2)).toBe(6.2);
    expect(calcularMagnitudLimiteObservacion(7, 5.7)).toBe(5.7);
    expect(calcularMagnitudLimiteObservacion(5, 9.5)).toBe(7.5);
    expect(calcularMagnitudLimiteObservacion(null, -2)).toBe(1);
    expect(calcularMagnitudLimiteObservacion(Number.NaN, Number.NaN)).toBe(5.5);
  });

  it('calcula magnitud límite telescópica creciente para 80 mm y 200 mm y acotada a 18', () => {
    const mag80 = calcularMagnitudLimiteObservacion(80, 6.0);
    const mag200 = calcularMagnitudLimiteObservacion(200, 6.0);
    expect(mag80).toBeGreaterThan(11.0);
    expect(mag80).toBeLessThan(12.0);
    expect(mag200).toBeGreaterThan(mag80);
    expect(mag200).toBeGreaterThan(13.0);
    expect(calcularMagnitudLimiteObservacion(10_000_000, 7.5)).toBe(18);
  });

  it('penaliza objetos difusos extensos (M31/M33) y no penaliza cúmulos compactos ni entradas nulas', () => {
    const penM31 = calcularPenalizacionExtensionObjetoMag(178, 'Galaxia');
    const penM33 = calcularPenalizacionExtensionObjetoMag(73, 'Galaxia');
    const penNebulosa = calcularPenalizacionExtensionObjetoMag(80, 'nebulosa_emision');
    const penCumulo = calcularPenalizacionExtensionObjetoMag(95, 'CumuloAbierto');
    const penGlobular = calcularPenalizacionExtensionObjetoMag(20, 'CumuloGlobular');

    expect(penM31).toBeGreaterThan(penM33);
    expect(penM31).toBeLessThanOrEqual(3.0);
    expect(penM33).toBeGreaterThan(1.0);
    expect(penNebulosa).toBeGreaterThan(1.0);
    expect(penCumulo).toBe(0);
    expect(penGlobular).toBe(0);
    expect(calcularPenalizacionExtensionObjetoMag(null, 'Galaxia')).toBe(0);
    expect(calcularPenalizacionExtensionObjetoMag(5, 'Galaxia')).toBe(0);
  });
});

describe('Motor de observabilidad real por equipo, cielo y horizonte', () => {
  it('clasifica correctamente facil, moderada, reto_cielo_equipo, no_alcanza_horizonte y sin_datos', () => {
    const objetosSinteticos: readonly ObjetoCatalogoObservabilidadInput[] = [
      // Alto en octubre desde 40°N, brillante, cúmulo compacto -> fácil
      {
        id: 'OBJ_FACIL',
        raHoras: 0.7,
        decGrados: 45,
        magnitud: 5.5,
        tamanoArcmin: '12',
        tipo: 'CumuloAbierto',
      },
      // Alto en octubre, magnitud cercana al límite con 80 mm en Bortle 6 -> moderada
      {
        id: 'OBJ_MODERADA',
        raHoras: 0.7,
        decGrados: 45,
        magnitud: 9.6,
        tamanoArcmin: '5',
        tipo: 'CumuloGlobular',
      },
      // Muy débil para 80 mm en Bortle 6 -> reto_cielo_equipo
      {
        id: 'OBJ_RETO',
        raHoras: 0.7,
        decGrados: 45,
        magnitud: 13.8,
        tamanoArcmin: '4',
        tipo: 'Galaxia',
      },
      // Declinación -75° desde latitud 40°N -> nunca sale -> no_alcanza_horizonte
      {
        id: 'OBJ_BAJO',
        raHoras: 0.7,
        decGrados: -75,
        magnitud: 4.0,
        tamanoArcmin: '10',
        tipo: 'CumuloGlobular',
      },
      // Datos inválidos -> sin_datos
      {
        id: 'OBJ_SIN_DATOS',
        raHoras: Number.NaN,
        decGrados: 20,
        magnitud: 8.0,
      },
    ];

    const contexto = crearContextoBase({
      escalaBortle: 6,
      nelmEstimada: 5.2,
      iluminacionLunarPorcentaje: 0,
      aperturaMm: 80,
      nombreEquipoActivo: 'Refractor 80/400',
    });

    const resumen = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: objetosSinteticos,
      contexto,
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    });

    expect(resumen.modoEquipo).toBe('telescopio_maletin');
    expect(resumen.evaluacionesPorId.OBJ_FACIL.estado).toBe('facil');
    expect(resumen.evaluacionesPorId.OBJ_FACIL.observableEstaNoche).toBe(true);
    expect(resumen.evaluacionesPorId.OBJ_MODERADA.estado).toBe('moderada');
    expect(resumen.evaluacionesPorId.OBJ_MODERADA.observableEstaNoche).toBe(true);
    expect(resumen.evaluacionesPorId.OBJ_RETO.estado).toBe('reto_cielo_equipo');
    expect(resumen.evaluacionesPorId.OBJ_RETO.observableEstaNoche).toBe(false);
    expect(resumen.evaluacionesPorId.OBJ_BAJO.estado).toBe('no_alcanza_horizonte');
    expect(resumen.evaluacionesPorId.OBJ_BAJO.observableEstaNoche).toBe(false);
    expect(resumen.evaluacionesPorId.OBJ_SIN_DATOS.estado).toBe('sin_datos');
    expect(resumen.evaluacionesPorId.OBJ_SIN_DATOS.observableEstaNoche).toBe(false);
  });

  it('detecta oculta_horizonte y parcial_horizonte cuando hay obstáculos locales', () => {
    // Muro alto de 50° en todo el horizonte bloquea objetos que culminan por debajo de 50°
    const muro50: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [0, 45, 90, 135, 180, 225, 270, 315].map((acimutGrados) => ({
        acimutGrados,
        altitudGrados: 50,
      })),
    };

    const objetos: readonly ObjetoCatalogoObservabilidadInput[] = [
      // Culmina alrededor de 30° desde 40°N (dec -20°) -> oculta_horizonte
      {
        id: 'OBJ_OCULTA',
        raHoras: 23.5,
        decGrados: -20,
        magnitud: 6.0,
        tamanoArcmin: '10',
        tipo: 'CumuloGlobular',
      },
      // Culmina a ~75° pero pasa parte de la noche por debajo de 50° -> parcial_horizonte
      {
        id: 'OBJ_PARCIAL',
        raHoras: 0.5,
        decGrados: 25,
        magnitud: 6.0,
        tamanoArcmin: '10',
        tipo: 'CumuloAbierto',
      },
    ];

    const contexto = crearContextoBase({
      iluminacionLunarPorcentaje: 0,
      aperturaMm: 200,
    });

    const resumen = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos,
      contexto,
      perfilHorizonte: muro50,
    });

    expect(resumen.contexto.horizonteEsDespejado).toBe(false);
    expect(resumen.evaluacionesPorId.OBJ_OCULTA.estado).toBe('oculta_horizonte');
    expect(resumen.evaluacionesPorId.OBJ_OCULTA.observableEstaNoche).toBe(false);
    expect(resumen.evaluacionesPorId.OBJ_PARCIAL.estado).toBe('parcial_horizonte');
    expect(resumen.evaluacionesPorId.OBJ_PARCIAL.observableEstaNoche).toBe(true);
    expect(resumen.totalParcialHorizonte).toBe(1);
    expect(resumen.totalBloqueadosHorizonte).toBe(2);
  });

  it('opera en modo simple_vista cuando el maletín óptico no tiene telescopio activo y admite perfilHorizonte omitido', () => {
    const contexto = construirContextoObservabilidadReal({
      claveDiaCivil: '2026-10-15',
      ubicacion: {
        latitud: 40.42,
        longitud: -3.7,
        altitud: 650,
        nombre: 'Madrid',
        timezone: 'Europe/Madrid',
      },
      escalaBortle: 5,
      iluminacionLunarPorcentaje: 12,
      resumenTrenOpticoActivo: null,
      perfilHorizonte: undefined,
    });

    const resumen = evaluarObservabilidadCatalogo({
      catalogo: 'ngc_ic',
      objetos: CATALOGO_NGC_IC_CURADO,
      contexto,
    });

    expect(resumen.modoEquipo).toBe('simple_vista');
    expect(resumen.contexto.aperturaMm).toBeNull();
    expect(resumen.contexto.nombreEquipoActivo).toBeNull();
    expect(resumen.contexto.horizonteEsDespejado).toBe(true);
    expect(resumen.totalCatalogo).toBe(CATALOGO_NGC_IC_CURADO.length);
  });

  it('evalúa los 110 Messier y respeta la caché LRU acotada y su invalidación por parámetros clave', () => {
    const ctxA = crearContextoBase({ iluminacionLunarPorcentaje: 11 });
    const ctxAMismoPasoLuna = crearContextoBase({ iluminacionLunarPorcentaje: 12 });
    const ctxOtroDia = crearContextoBase({ claveDiaCivil: '2026-10-16' });
    const ctxOtraApertura = crearContextoBase({ aperturaMm: 150 });
    const ctxOtroBortle = crearContextoBase({ escalaBortle: 7, nelmEstimada: 4.8 });
    const perfilBalcon = construirPerfilDesdePreset('urbano_balcon');

    expect(construirClaveCacheObservabilidad('messier', ctxA)).toBe(
      construirClaveCacheObservabilidad('messier', ctxAMismoPasoLuna)
    );
    expect(construirClaveCacheObservabilidad('messier', ctxA)).not.toBe(
      construirClaveCacheObservabilidad('messier', ctxOtroDia)
    );
    expect(construirClaveCacheObservabilidad('messier', ctxA)).not.toBe(
      construirClaveCacheObservabilidad('messier', ctxOtraApertura)
    );
    expect(construirClaveCacheObservabilidad('messier', ctxA)).not.toBe(
      construirClaveCacheObservabilidad('messier', ctxOtroBortle)
    );

    const r1 = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER,
      contexto: ctxA,
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    });
    const r2 = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER,
      contexto: ctxAMismoPasoLuna,
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    });
    expect(r1).toBe(r2);
    expect(r1.totalCatalogo).toBe(110);

    const rBalcon = evaluarObservabilidadCatalogo({
      catalogo: 'messier',
      objetos: CATALOGO_MESSIER,
      contexto: ctxA,
      perfilHorizonte: perfilBalcon,
    });
    expect(rBalcon).not.toBe(r1);
    expect(rBalcon.totalBloqueadosHorizonte).toBeGreaterThan(0);

    // Verifica que poblar más de MAX_ENTRADAS_CACHE_OBSERVABILIDAD no lanza errores
    for (let i = 1; i <= MAX_ENTRADAS_CACHE_OBSERVABILIDAD + 2; i += 1) {
      evaluarObservabilidadCatalogo({
        catalogo: 'messier',
        objetos: CATALOGO_MESSIER.slice(0, 3),
        contexto: crearContextoBase({ aperturaMm: 70 + i * 10 }),
      });
    }
  });

  it('cumpleFiltroObservabilidad cubre los 5 modos de filtro correctamente', () => {
    const base = {
      id: 'M31',
      catalogo: 'messier' as const,
      etiquetaCorta: 'Fácil',
      motivoPrincipal: 'OK',
      altitudMaximaGrados: 65,
      altitudHorizonteEnCulminacionGrados: 0,
      horaCulminacion: '23:30',
      ventanaInicioHora: '21:00',
      ventanaFinHora: '03:00',
      magnitudAparente: 3.4,
      magnitudLimiteEstimada: 13.0,
      margenMagnitud: 7.3,
      penalizacionExtensionMag: 2.3,
      riesgoLunarEtiqueta: 'Bajo',
    };

    const evFacil = { ...base, estado: 'facil' as const, observableEstaNoche: true };
    const evReto = { ...base, estado: 'reto_cielo_equipo' as const, observableEstaNoche: false };
    const evOculta = { ...base, estado: 'oculta_horizonte' as const, observableEstaNoche: false };
    const evParcial = { ...base, estado: 'parcial_horizonte' as const, observableEstaNoche: true };

    expect(cumpleFiltroObservabilidad(evFacil, 'todos')).toBe(true);
    expect(cumpleFiltroObservabilidad(undefined, 'todos')).toBe(true);
    expect(cumpleFiltroObservabilidad(undefined, 'observables_noche')).toBe(false);

    expect(cumpleFiltroObservabilidad(evFacil, 'observables_noche')).toBe(true);
    expect(cumpleFiltroObservabilidad(evParcial, 'observables_noche')).toBe(true);
    expect(cumpleFiltroObservabilidad(evReto, 'observables_noche')).toBe(false);

    expect(cumpleFiltroObservabilidad(evFacil, 'facil_o_moderada')).toBe(true);
    expect(cumpleFiltroObservabilidad(evParcial, 'facil_o_moderada')).toBe(false);

    expect(cumpleFiltroObservabilidad(evOculta, 'bloqueados_horizonte')).toBe(true);
    expect(cumpleFiltroObservabilidad(evParcial, 'bloqueados_horizonte')).toBe(true);
    expect(cumpleFiltroObservabilidad(evFacil, 'bloqueados_horizonte')).toBe(false);

    expect(cumpleFiltroObservabilidad(evReto, 'reto_apertura')).toBe(true);
    expect(cumpleFiltroObservabilidad(evFacil, 'reto_apertura')).toBe(false);
  });
});

describe('Puente Explorar → Planificador: seleccionarLoteObservabilidad y formatearMensajePuentePlan', () => {
  function crearEvaluacion(
    id: string,
    estado:
      | 'facil'
      | 'moderada'
      | 'parcial_horizonte'
      | 'reto_cielo_equipo'
      | 'oculta_horizonte'
      | 'no_alcanza_horizonte'
      | 'sin_datos',
    altitudMaximaGrados: number,
    observableEstaNoche: boolean
  ) {
    return {
      id,
      catalogo: 'messier' as const,
      estado,
      etiquetaCorta: estado,
      motivoPrincipal: 'Prueba',
      observableEstaNoche,
      altitudMaximaGrados,
      altitudHorizonteEnCulminacionGrados: 0,
      horaCulminacion: '23:00',
      ventanaInicioHora: '21:00',
      ventanaFinHora: '03:00',
      magnitudAparente: 6.5,
      magnitudLimiteEstimada: 12.5,
      margenMagnitud: 4.0,
      penalizacionExtensionMag: 0,
      riesgoLunarEtiqueta: 'Bajo',
    };
  }

  it('ordena priorizando facil -> moderada -> parcial_horizonte, mayor altitud y desempate por ID, respetando tope 8 y excluyendo no observables', () => {
    expect(MAX_OBJETIVOS_LOTE_EXPLORAR).toBe(8);

    const evaluaciones = {
      M1: crearEvaluacion('M1', 'moderada', 75, true),
      M2: crearEvaluacion('M2', 'facil', 40, true),
      M3: crearEvaluacion('M3', 'facil', 65, true),
      M4: crearEvaluacion('M4', 'facil', 65, true),
      M5: crearEvaluacion('M5', 'parcial_horizonte', 80, true),
      M6: crearEvaluacion('M6', 'parcial_horizonte', 50, false),
      M7: crearEvaluacion('M7', 'no_alcanza_horizonte', -12, false),
      M8: crearEvaluacion('M8', 'oculta_horizonte', 18, false),
      M9: crearEvaluacion('M9', 'reto_cielo_equipo', 70, false),
      M10: crearEvaluacion('M10', 'moderada', 55, true),
      M11: crearEvaluacion('M11', 'facil', 30, true),
      M12: crearEvaluacion('M12', 'facil', 25, true),
      M13: crearEvaluacion('M13', 'moderada', 82, true),
      M14: crearEvaluacion('M14', 'parcial_horizonte', 60, true),
      M15: crearEvaluacion('M15', 'facil', 20, true),
    };

    const idsFiltrados = [
      'M7',
      'M8',
      'M9',
      'M6',
      'M1',
      'M5',
      'M2',
      'M4',
      'M3',
      'M3', // duplicado intencionado
      'M10',
      'M11',
      'M12',
      'M13',
      'M14',
      'M15',
    ];

    const lote = seleccionarLoteObservabilidad(idsFiltrados, evaluaciones);
    expect(lote).toHaveLength(8);
    expect(lote).toEqual(['M3', 'M4', 'M2', 'M11', 'M12', 'M15', 'M13', 'M1']);
    expect(lote).not.toContain('M6');
    expect(lote).not.toContain('M7');
    expect(lote).not.toContain('M8');
    expect(lote).not.toContain('M9');

    // Con tope personalizado y parcial_horizonte observable incluido tras facil/moderada
    const loteCorto = seleccionarLoteObservabilidad(['M5', 'M1', 'M2', 'M7'], evaluaciones, {
      maximoObjetivos: 3,
    });
    expect(loteCorto).toEqual(['M2', 'M1', 'M5']);

    // Con tope <= 0 devuelve vacío
    expect(seleccionarLoteObservabilidad(['M2'], evaluaciones, { maximoObjetivos: 0 })).toEqual([]);
  });

  it('formatea mensajes concisos en español para cada combinación de resultado del puente', () => {
    expect(
      formatearMensajePuentePlan({
        anadidos: 0,
        omitidosDuplicados: 0,
        omitidosPorTope: 0,
        totalCandidatos: 0,
      })
    ).toBe('No hay objetivos observables para añadir al plan.');

    expect(
      formatearMensajePuentePlan({
        anadidos: 1,
        omitidosDuplicados: 0,
        omitidosPorTope: 0,
        totalCandidatos: 1,
      })
    ).toBe('1 objetivo añadido al plan.');

    expect(
      formatearMensajePuentePlan({
        anadidos: 5,
        omitidosDuplicados: 3,
        omitidosPorTope: 0,
        totalCandidatos: 8,
      })
    ).toBe('5 objetivos añadidos al plan (3 ya estaban en el plan).');

    expect(
      formatearMensajePuentePlan({
        anadidos: 2,
        omitidosDuplicados: 1,
        omitidosPorTope: 2,
        totalCandidatos: 5,
      })
    ).toBe('2 objetivos añadidos al plan (1 ya estaba en el plan · 2 omitidos por límite del plan).');

    expect(
      formatearMensajePuentePlan({
        anadidos: 0,
        omitidosDuplicados: 1,
        omitidosPorTope: 0,
        totalCandidatos: 1,
      })
    ).toBe('El objetivo ya estaba en el plan.');

    expect(
      formatearMensajePuentePlan({
        anadidos: 0,
        omitidosDuplicados: 4,
        omitidosPorTope: 0,
        totalCandidatos: 4,
      })
    ).toBe('Los 4 objetivos ya estaban en el plan.');

    expect(
      formatearMensajePuentePlan({
        anadidos: 0,
        omitidosDuplicados: 0,
        omitidosPorTope: 3,
        totalCandidatos: 3,
      })
    ).toBe('El planificador ha alcanzado su límite máximo de objetivos.');
  });
});

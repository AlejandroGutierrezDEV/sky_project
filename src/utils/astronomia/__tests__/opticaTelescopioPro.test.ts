import { describe, expect, it } from 'vitest';
import { CATALOGO_MESSIER } from '../../../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../../../data/ngcIcCurado';
import {
  CONFIGURACION_TELESCOPIO_POR_DEFECTO,
  obtenerCatalogoObjetivosTelescopio,
} from '../../../data/presetsTelescopio';
import type {
  EvaluacionObservabilidadObjeto,
  ObjetivoReferenciaTelescopio,
} from '../../../types/astronomy';
import {
  calcularComparativaOcular,
  calcularMetricasOpticas,
  evaluarVisibilidadVisualEnOcular,
  obtenerEvaluacionObservabilidadDeObjetivo,
  resolverObjetivoVisor,
} from '../opticaTelescopio';

function crearEvaluacionPrueba(
  id: string,
  catalogo: 'messier' | 'ngc_ic'
): EvaluacionObservabilidadObjeto {
  return {
    id,
    catalogo,
    estado: 'facil',
    etiquetaCorta: 'Fácil',
    motivoPrincipal: 'Buena altura y holgura orientativa',
    observableEstaNoche: true,
    altitudMaximaGrados: 55,
    altitudHorizonteEnCulminacionGrados: 0,
    horaCulminacion: '23:30',
    ventanaInicioHora: '21:15',
    ventanaFinHora: '03:45',
    magnitudAparente: 6.5,
    magnitudLimiteEstimada: 12.1,
    margenMagnitud: 5.6,
    penalizacionExtensionMag: 0,
    riesgoLunarEtiqueta: 'Sin Luna',
  };
}

describe('Simulador de Telescopio Pro (Fase 1/2)', () => {
  describe('obtenerCatalogoObjetivosTelescopio (SSOT ampliado con NGC/IC)', () => {
    it('incluye Sistema Solar (9), Messier (110) y todo el catálogo NGC/IC curado sin duplicados ni tamaños inválidos', () => {
      const catalogo = obtenerCatalogoObjetivosTelescopio();

      const sistemaSolar = catalogo.filter((o) => o.origenCatalogo === 'sistema_solar');
      const messier = catalogo.filter((o) => o.origenCatalogo === 'messier');
      const ngcIc = catalogo.filter((o) => o.origenCatalogo === 'ngc_ic');

      expect(sistemaSolar).toHaveLength(9);
      expect(messier).toHaveLength(CATALOGO_MESSIER.length);
      expect(messier).toHaveLength(110);
      expect(ngcIc).toHaveLength(CATALOGO_NGC_IC_CURADO.length);
      expect(ngcIc.length).toBeGreaterThanOrEqual(76);
      expect(catalogo).toHaveLength(9 + CATALOGO_MESSIER.length + CATALOGO_NGC_IC_CURADO.length);

      const idsUnicos = new Set(catalogo.map((o) => o.id.toUpperCase()));
      expect(idsUnicos.size).toBe(catalogo.length);

      for (const objetivo of catalogo) {
        expect(Number.isFinite(objetivo.diametroArcmin)).toBe(true);
        expect(objetivo.diametroArcmin).toBeGreaterThan(0);
        expect(objetivo.ejeMayorArcmin).toBe(objetivo.diametroArcmin);
        expect(objetivo.tipoObjetoCatalogo).toBeTruthy();
      }

      const sol = catalogo.find((o) => o.id === 'Sun');
      expect(sol).toBeDefined();
      expect(sol?.subtitulo).toContain('ISO 12312-2');

      const ngc869 = catalogo.find((o) => o.id === 'NGC869');
      expect(ngc869).toBeDefined();
      expect(ngc869?.origenCatalogo).toBe('ngc_ic');
      expect(ngc869?.codigoConstelacion).toBe('PER');
      expect(ngc869?.categoria).toBe('cumulos');
      expect(ngc869?.diametroArcmin).toBe(30);

      const ic1805 = catalogo.find((o) => o.id === 'IC1805');
      expect(ic1805).toBeDefined();
      expect(ic1805?.origenCatalogo).toBe('ngc_ic');
      expect(ic1805?.categoria).toBe('nebulosas');
      expect(ic1805?.diametroArcmin).toBe(150);
    });

    it('mantiene retrocompatibilidad con IDs clásicos, calcularMetricasOpticas y calcularComparativaOcular', () => {
      const catalogo = obtenerCatalogoObjetivosTelescopio();
      const idsClasicos = ['Sun', 'Moon', 'Jupiter', 'Saturn', 'M31', 'M42', 'M45'];
      for (const id of idsClasicos) {
        expect(catalogo.some((o) => o.id === id)).toBe(true);
      }

      const metricas = calcularMetricasOpticas(CONFIGURACION_TELESCOPIO_POR_DEFECTO);
      expect(metricas.aumentos).toBeCloseTo(26, 6);

      const m31 = catalogo.find((o) => o.id === 'M31') as ObjetivoReferenciaTelescopio;
      const comparativa = calcularComparativaOcular(
        CONFIGURACION_TELESCOPIO_POR_DEFECTO,
        m31.diametroArcmin,
        '25 mm Plössl'
      );
      expect(comparativa.aumento).toBeCloseTo(26, 6);
      expect(comparativa.coberturaAstroPct).toBeGreaterThan(100);

      const visorNgc = resolverObjetivoVisor(null, [], 'NGC869');
      expect(visorNgc.id).toBe('NGC869');
      expect(visorNgc.diametroArcmin).toBe(30);
      expect(visorNgc.forma).toBe('cumulo_abierto');
    });
  });

  describe('evaluarVisibilidadVisualEnOcular', () => {
    it('aplica seguridad solar ISO 12312-2 con cero velo nocturno Bortle/Luna', () => {
      const res = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 2.5,
        aumento: 52,
        escalaBortle: 9,
        iluminacionLunarPorcentaje: 100,
        magnitudAparente: -26.7,
        ejeMayorArcmin: 32,
        tipoObjeto: 'estrella',
        esSolar: true,
      });

      expect(res.factorFondoCielo).toBe(0);
      expect(res.opacidadObjetivoSugerida).toBe(1);
      expect(res.nivel).toBe('optima');
      expect(res.penalizacionExtensionMag).toBe(0);
      expect(res.avisos.some((a) => a.includes('ISO 12312-2'))).toBe(true);
      expect(res.esEstimacionOrientativa).toBe(true);
    });

    it('evalúa Luna y planetas brillantes con impacto mínimo de Bortle 8 vs Bortle 2', () => {
      const bortle2 = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 1.5,
        aumento: 87,
        escalaBortle: 2,
        iluminacionLunarPorcentaje: 0,
        magnitudAparente: -2.7,
        ejeMayorArcmin: 0.75,
        tipoObjeto: 'planeta',
        esLunaOPlanetaBrillante: true,
      });

      const bortle8 = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 1.5,
        aumento: 87,
        escalaBortle: 8,
        iluminacionLunarPorcentaje: 90,
        magnitudAparente: -2.7,
        ejeMayorArcmin: 0.75,
        tipoObjeto: 'planeta',
        esLunaOPlanetaBrillante: true,
      });

      expect(bortle2.nivel).toBe('optima');
      expect(bortle8.nivel).toBe('optima');
      expect(bortle8.factorFondoCielo).toBeGreaterThan(bortle2.factorFondoCielo);
      expect(bortle8.factorFondoCielo).toBeLessThanOrEqual(0.22);
      expect(bortle8.opacidadObjetivoSugerida).toBeGreaterThanOrEqual(0.85);
      expect(bortle8.desenfoqueOpticoSugeridoPx).toBe(0);
    });

    it('degrada más un objeto difuso extenso que un cúmulo compacto en Bortle 7 + Luna 90 % vs Bortle 2 + Luna 0 %', () => {
      const m31Oscuro = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 5.0,
        aumento: 26,
        escalaBortle: 2,
        iluminacionLunarPorcentaje: 0,
        magnitudAparente: 3.4,
        ejeMayorArcmin: 178,
        tipoObjeto: 'Galaxia',
      });

      const m31UrbanoLuna = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 5.0,
        aumento: 26,
        escalaBortle: 7,
        iluminacionLunarPorcentaje: 90,
        magnitudAparente: 3.4,
        ejeMayorArcmin: 178,
        tipoObjeto: 'Galaxia',
      });

      const cumuloUrbanoLuna = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 2.0,
        aumento: 65,
        escalaBortle: 7,
        iluminacionLunarPorcentaje: 90,
        magnitudAparente: 5.8,
        ejeMayorArcmin: 20,
        tipoObjeto: 'CumuloGlobular',
      });

      expect(m31Oscuro.nivel).toBe('optima');
      expect(m31Oscuro.penalizacionExtensionMag).toBeGreaterThan(0);
      expect(m31UrbanoLuna.factorFondoCielo).toBeGreaterThan(m31Oscuro.factorFondoCielo);
      expect(m31UrbanoLuna.factorContrasteVisual).toBeLessThan(m31Oscuro.factorContrasteVisual);
      expect(m31UrbanoLuna.opacidadObjetivoSugerida).toBeLessThan(m31Oscuro.opacidadObjetivoSugerida);
      expect(m31UrbanoLuna.nivel).toBe('severa');
      expect(
        m31UrbanoLuna.avisos.some((a) => a.includes('Cielo muy brillante (Bortle alto / Luna)'))
      ).toBe(true);

      // El cúmulo compacto no recibe penalización de extensión y con pupila 2 mm tiene menos velo
      expect(cumuloUrbanoLuna.penalizacionExtensionMag).toBe(0);
      expect(cumuloUrbanoLuna.factorFondoCielo).toBeLessThan(m31UrbanoLuna.factorFondoCielo);
    });

    it('marca no_observable_estimado cuando el margen de magnitud cae por debajo de -0.5', () => {
      const galaxiaDebil = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 70,
        pupilaSalidaMm: 3.5,
        aumento: 20,
        escalaBortle: 8,
        iluminacionLunarPorcentaje: 95,
        magnitudAparente: 11.2,
        ejeMayorArcmin: 25,
        tipoObjeto: 'galaxia',
      });

      expect(galaxiaDebil.margenMagnitud).not.toBeNull();
      expect((galaxiaDebil.margenMagnitud as number) < -0.5).toBe(true);
      expect(galaxiaDebil.nivel).toBe('no_observable_estimado');
      expect(galaxiaDebil.opacidadObjetivoSugerida).toBeGreaterThanOrEqual(0.08);
      expect(galaxiaDebil.opacidadObjetivoSugerida).toBeLessThanOrEqual(0.2);
    });

    it('evalúa pupilas extremas (< 0.5 mm, ideal 2 mm y > 7 mm) con avisos y rangos acotados', () => {
      const pupilaPequena = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 0.35,
        aumento: 371,
        escalaBortle: 3,
        iluminacionLunarPorcentaje: 0,
        magnitudAparente: 6.0,
        ejeMayorArcmin: 5,
        tipoObjeto: 'CumuloGlobular',
      });

      const pupilaIdeal = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 2.0,
        aumento: 65,
        escalaBortle: 3,
        iluminacionLunarPorcentaje: 0,
        magnitudAparente: 6.0,
        ejeMayorArcmin: 5,
        tipoObjeto: 'CumuloGlobular',
      });

      const pupilaGrande = evaluarVisibilidadVisualEnOcular({
        aperturaMm: 130,
        pupilaSalidaMm: 8.5,
        aumento: 15,
        escalaBortle: 3,
        iluminacionLunarPorcentaje: 0,
        magnitudAparente: 6.0,
        ejeMayorArcmin: 5,
        tipoObjeto: 'CumuloGlobular',
      });

      expect(pupilaPequena.nivel).toBe('severa');
      expect(pupilaPequena.avisos).toContain('Pupila < 0,5 mm: pérdida de nitidez por difracción');
      expect(pupilaPequena.desenfoqueOpticoSugeridoPx).toBeGreaterThan(0);
      expect(pupilaPequena.desenfoqueOpticoSugeridoPx).toBeLessThanOrEqual(2.5);

      expect(pupilaIdeal.nivel).toBe('optima');
      expect(pupilaIdeal.avisos).toHaveLength(0);
      expect(pupilaIdeal.desenfoqueOpticoSugeridoPx).toBe(0);

      expect(pupilaGrande.nivel).toBe('moderada');
      expect(pupilaGrande.avisos).toContain(
        'Pupila > 7 mm: la pupila humana recorta parte de la apertura'
      );

      for (const r of [pupilaPequena, pupilaIdeal, pupilaGrande]) {
        expect(r.factorFondoCielo).toBeGreaterThanOrEqual(0);
        expect(r.factorFondoCielo).toBeLessThanOrEqual(1);
        expect(r.factorContrasteVisual).toBeGreaterThanOrEqual(0.08);
        expect(r.factorContrasteVisual).toBeLessThanOrEqual(1);
        expect(r.opacidadObjetivoSugerida).toBeGreaterThanOrEqual(0.08);
        expect(r.opacidadObjetivoSugerida).toBeLessThanOrEqual(1);
        expect(r.desenfoqueOpticoSugeridoPx).toBeGreaterThanOrEqual(0);
        expect(r.desenfoqueOpticoSugeridoPx).toBeLessThanOrEqual(2.5);
        expect(r.esEstimacionOrientativa).toBe(true);
      }
    });

    it('sanitiza entradas NaN, Infinity y magnitud null sin lanzar excepciones', () => {
      const res = evaluarVisibilidadVisualEnOcular({
        aperturaMm: Number.NaN,
        pupilaSalidaMm: Number.POSITIVE_INFINITY,
        aumento: -10,
        escalaBortle: Number.NaN,
        iluminacionLunarPorcentaje: Number.NEGATIVE_INFINITY,
        magnitudAparente: null,
        ejeMayorArcmin: Number.NaN,
        tipoObjeto: '',
      });

      expect(res.margenMagnitud).toBeNull();
      expect(Number.isFinite(res.magnitudLimiteEfectiva)).toBe(true);
      expect(Number.isFinite(res.factorFondoCielo)).toBe(true);
      expect(Number.isFinite(res.factorContrasteVisual)).toBe(true);
      expect(Number.isFinite(res.opacidadObjetivoSugerida)).toBe(true);
      expect(Number.isFinite(res.desenfoqueOpticoSugeridoPx)).toBe(true);
      expect(res.esEstimacionOrientativa).toBe(true);
    });
  });

  describe('obtenerEvaluacionObservabilidadDeObjetivo', () => {
    const evalM31 = crearEvaluacionPrueba('M31', 'messier');
    const evalNgc869 = crearEvaluacionPrueba('NGC869', 'ngc_ic');
    const evalIc1805 = crearEvaluacionPrueba('IC 1805', 'ngc_ic');

    const evaluacionesMessier: Readonly<Record<string, EvaluacionObservabilidadObjeto>> = {
      M31: evalM31,
    };
    const evaluacionesNgcIc: Readonly<Record<string, EvaluacionObservabilidadObjeto>> = {
      NGC869: evalNgc869,
      'IC 1805': evalIc1805,
    };

    it('devuelve null para objetos del Sistema Solar', () => {
      expect(
        obtenerEvaluacionObservabilidadDeObjetivo(
          { id: 'Jupiter', origenCatalogo: 'sistema_solar' },
          evaluacionesMessier,
          evaluacionesNgcIc
        )
      ).toBeNull();
    });

    it('cruza objetos Messier normalizando minúsculas, espacios y ceros a la izquierda', () => {
      expect(
        obtenerEvaluacionObservabilidadDeObjetivo(
          { id: '  m 031 ', origenCatalogo: 'messier' },
          evaluacionesMessier,
          evaluacionesNgcIc
        )
      ).toEqual(evalM31);

      expect(
        obtenerEvaluacionObservabilidadDeObjetivo(
          { id: 'M99', origenCatalogo: 'messier' },
          evaluacionesMessier,
          evaluacionesNgcIc
        )
      ).toBeNull();
    });

    it('cruza objetos NGC/IC tanto por clave compacta (NGC869) como canónica (IC 1805)', () => {
      expect(
        obtenerEvaluacionObservabilidadDeObjetivo(
          { id: 'ngc 0869', origenCatalogo: 'ngc_ic' },
          evaluacionesMessier,
          evaluacionesNgcIc
        )
      ).toEqual(evalNgc869);

      expect(
        obtenerEvaluacionObservabilidadDeObjetivo(
          { id: ' ic-1805 ', origenCatalogo: 'ngc_ic' },
          evaluacionesMessier,
          evaluacionesNgcIc
        )
      ).toEqual(evalIc1805);

      expect(
        obtenerEvaluacionObservabilidadDeObjetivo(
          { id: 'NGC9999', origenCatalogo: 'ngc_ic' },
          evaluacionesMessier,
          evaluacionesNgcIc
        )
      ).toBeNull();
    });
  });
});

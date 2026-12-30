import { afterEach, describe, expect, it } from 'vitest';
import {
  CLAVE_DENSIDAD_BOVEDA_STORAGE,
  CONTEO_MICRO_CAMPO_ESCRITORIO,
  CONTEO_MICRO_CAMPO_MOVIL,
  DENSIDAD_BOVEDA_POR_DEFECTO,
  calcularFactorExtincionAtmosferica,
  calcularFactoresVisibilidadSolarBoveda,
  calcularParametrosMorfologiaDso,
  calcularPerfilLodBoveda,
  clasificarMorfologiaDso,
  generarMicroCampoEstelar,
  limpiarCacheMicroCampoEstelar,
  normalizarDensidadBoveda,
} from '../lodBoveda';

describe('lodBoveda — motor puro de niveles de detalle, micro-campo y morfología DSO', () => {
  afterEach(() => {
    limpiarCacheMicroCampoEstelar();
  });

  it('normaliza defensivamente cualquier densidad inválida o corrupta a "limpia"', () => {
    expect(DENSIDAD_BOVEDA_POR_DEFECTO).toBe('limpia');
    expect(CLAVE_DENSIDAD_BOVEDA_STORAGE).toBe('skyproject_densidad_boveda_v1');

    expect(normalizarDensidadBoveda('limpia')).toBe('limpia');
    expect(normalizarDensidadBoveda('estandar')).toBe('estandar');
    expect(normalizarDensidadBoveda('completa')).toBe('completa');

    expect(normalizarDensidadBoveda(null)).toBe('limpia');
    expect(normalizarDensidadBoveda(undefined)).toBe('limpia');
    expect(normalizarDensidadBoveda('')).toBe('limpia');
    expect(normalizarDensidadBoveda('ultra')).toBe('limpia');
    expect(normalizarDensidadBoveda(42)).toBe('limpia');
    expect(normalizarDensidadBoveda({ densidad: 'completa' })).toBe('limpia');
  });

  it('arranca en "limpia" a 1.0x ocultando rejillas finas y manteniendo constelaciones muy sutiles', () => {
    const perfilEscritorio = calcularPerfilLodBoveda('limpia', 1.0, false);
    const perfilMovil = calcularPerfilLodBoveda('limpia', 1.0, true);

    expect(perfilEscritorio.densidad).toBe('limpia');
    expect(perfilEscritorio.zoomActual).toBe(1);
    expect(perfilEscritorio.mostrarAnillosCenitales).toBe(false);
    expect(perfilEscritorio.mostrarGraduacionFinaAzimutal).toBe(false);
    expect(perfilEscritorio.opacidadConstelaciones).toBeLessThanOrEqual(0.28);
    expect(perfilEscritorio.maxEtiquetasEstrellas).toBeLessThanOrEqual(10);
    expect(perfilEscritorio.maxEtiquetasMessier).toBeLessThanOrEqual(8);
    expect(perfilMovil.maxEtiquetasEstrellas).toBeLessThanOrEqual(
      perfilEscritorio.maxEtiquetasEstrellas
    );
    expect(perfilMovil.magnitudLimiteEstrellas).toBeLessThanOrEqual(
      perfilEscritorio.magnitudLimiteEstrellas
    );

    // Al acercar zoom aparecen progresivamente anillos cenitales (>= 1.6x) y graduación fina (>= 2.2x)
    const perfilZoomMedio = calcularPerfilLodBoveda('limpia', 1.7, false);
    expect(perfilZoomMedio.mostrarAnillosCenitales).toBe(true);
    expect(perfilZoomMedio.mostrarGraduacionFinaAzimutal).toBe(false);

    const perfilZoomAlto = calcularPerfilLodBoveda('limpia', 2.4, false);
    expect(perfilZoomAlto.mostrarAnillosCenitales).toBe(true);
    expect(perfilZoomAlto.mostrarGraduacionFinaAzimutal).toBe(true);
  });

  it('crece de forma estrictamente monótona al subir zoom o pasar de limpia -> estandar -> completa y protege ante NaN/extremos', () => {
    const pLimpia1 = calcularPerfilLodBoveda('limpia', 1, false);
    const pLimpia3 = calcularPerfilLodBoveda('limpia', 3, false);
    const pLimpia5 = calcularPerfilLodBoveda('limpia', 5, false);

    expect(pLimpia3.magnitudLimiteEstrellas).toBeGreaterThan(pLimpia1.magnitudLimiteEstrellas);
    expect(pLimpia5.magnitudLimiteEstrellas).toBeGreaterThan(pLimpia3.magnitudLimiteEstrellas);
    expect(pLimpia3.opacidadConstelaciones).toBeGreaterThan(pLimpia1.opacidadConstelaciones);
    expect(pLimpia5.maxEtiquetasEstrellas).toBeGreaterThan(pLimpia3.maxEtiquetasEstrellas);
    expect(pLimpia5.maxEtiquetasMessier).toBeGreaterThan(pLimpia3.maxEtiquetasMessier);
    expect(pLimpia5.maxEtiquetasConstelaciones).toBeGreaterThan(
      pLimpia3.maxEtiquetasConstelaciones
    );
    expect(pLimpia5.escalaDetalleMessier).toBeGreaterThan(pLimpia1.escalaDetalleMessier);

    const pEstandar1 = calcularPerfilLodBoveda('estandar', 1, false);
    const pCompleta1 = calcularPerfilLodBoveda('completa', 1, false);

    expect(pEstandar1.magnitudLimiteEstrellas).toBeGreaterThan(pLimpia1.magnitudLimiteEstrellas);
    expect(pCompleta1.magnitudLimiteEstrellas).toBeGreaterThan(pEstandar1.magnitudLimiteEstrellas);
    expect(pEstandar1.opacidadConstelaciones).toBeGreaterThan(pLimpia1.opacidadConstelaciones);
    expect(pCompleta1.opacidadConstelaciones).toBeGreaterThan(pEstandar1.opacidadConstelaciones);
    expect(pEstandar1.maxEtiquetasEstrellas).toBeGreaterThan(pLimpia1.maxEtiquetasEstrellas);
    expect(pCompleta1.maxEtiquetasEstrellas).toBeGreaterThan(pEstandar1.maxEtiquetasEstrellas);
    expect(pEstandar1.mostrarAnillosCenitales).toBe(true);
    expect(pCompleta1.mostrarAnillosCenitales).toBe(true);
    expect(pCompleta1.mostrarGraduacionFinaAzimutal).toBe(true);

    // Protección ante NaN, negativos y valores extremos
    const pNaN = calcularPerfilLodBoveda('limpia', Number.NaN, false);
    const pNeg = calcularPerfilLodBoveda('limpia', -10, false);
    const pExtremo = calcularPerfilLodBoveda('completa', 99, false);

    expect(pNaN).toEqual(pLimpia1);
    expect(pNeg).toEqual(pLimpia1);
    expect(pExtremo.zoomActual).toBe(5);
    expect(Number.isFinite(pExtremo.magnitudLimiteEstrellas)).toBe(true);
    expect(pExtremo.escalaDetalleMessier).toBeGreaterThanOrEqual(0.6);
    expect(pExtremo.escalaDetalleMessier).toBeLessThanOrEqual(1.3);
    expect(pExtremo.opacidadConstelaciones).toBeGreaterThanOrEqual(0);
    expect(pExtremo.opacidadConstelaciones).toBeLessThanOrEqual(1);
  });

  it('genera un micro-campo estelar determinista con coordenadas válidas y respeta límites de escritorio vs móvil', () => {
    const escritorio1 = generarMicroCampoEstelar(CONTEO_MICRO_CAMPO_ESCRITORIO);
    const escritorio2 = generarMicroCampoEstelar(CONTEO_MICRO_CAMPO_ESCRITORIO);
    const movil = generarMicroCampoEstelar(CONTEO_MICRO_CAMPO_MOVIL);

    expect(escritorio1).toHaveLength(CONTEO_MICRO_CAMPO_ESCRITORIO);
    expect(escritorio1).toBe(escritorio2); // reutiliza caché inmutable
    expect(movil).toHaveLength(CONTEO_MICRO_CAMPO_MOVIL);
    expect(movil.length).toBeLessThan(escritorio1.length);

    // Tras limpiar caché regenera exactamente las mismas coordenadas deterministas
    limpiarCacheMicroCampoEstelar();
    const escritorioRegenerado = generarMicroCampoEstelar(CONTEO_MICRO_CAMPO_ESCRITORIO);
    expect(escritorioRegenerado).toEqual(escritorio1);

    for (const est of escritorio1) {
      expect(est.raHoras).toBeGreaterThanOrEqual(0);
      expect(est.raHoras).toBeLessThan(24);
      expect(est.decGrados).toBeGreaterThanOrEqual(-90);
      expect(est.decGrados).toBeLessThanOrEqual(90);
      expect(est.magnitudAparente).toBeGreaterThanOrEqual(4.2);
      expect(est.magnitudAparente).toBeLessThanOrEqual(6.2);
      expect(est.indiceColorBV).toBeGreaterThanOrEqual(-0.3);
      expect(est.indiceColorBV).toBeLessThanOrEqual(1.8);
    }

    // Protección ante entradas inválidas
    expect(generarMicroCampoEstelar(0)).toEqual([]);
    expect(generarMicroCampoEstelar(-5)).toEqual([]);
    expect(generarMicroCampoEstelar(Number.NaN)).toEqual([]);
  });

  it('calcula la curva suave de extinción atmosférica en [0.15, 1] y acota valores no finitos o negativos', () => {
    expect(calcularFactorExtincionAtmosferica(Number.NaN)).toBe(0.15);
    expect(calcularFactorExtincionAtmosferica(Number.NEGATIVE_INFINITY)).toBe(0.15);
    expect(calcularFactorExtincionAtmosferica(-10)).toBe(0.15);
    expect(calcularFactorExtincionAtmosferica(0)).toBe(0.15);
    expect(calcularFactorExtincionAtmosferica(15)).toBe(1);
    expect(calcularFactorExtincionAtmosferica(45)).toBe(1);
    expect(calcularFactorExtincionAtmosferica(Number.POSITIVE_INFINITY)).toBe(0.15);

    const f2 = calcularFactorExtincionAtmosferica(2);
    const f6 = calcularFactorExtincionAtmosferica(6);
    const f12 = calcularFactorExtincionAtmosferica(12);

    expect(f2).toBeGreaterThan(0.15);
    expect(f6).toBeGreaterThan(f2);
    expect(f12).toBeGreaterThan(f6);
    expect(f12).toBeLessThan(1);
    expect(f12).toBeGreaterThan(0.85);
  });

  it('mapea todos los tipos del catálogo Messier/NGC y alias textuales en clasificarMorfologiaDso', () => {
    expect(clasificarMorfologiaDso('Galaxia')).toBe('galaxia');
    expect(clasificarMorfologiaDso('galaxia espiral')).toBe('galaxia');
    expect(clasificarMorfologiaDso('Nebulosa')).toBe('nebulosa');
    expect(clasificarMorfologiaDso('Nebulosa planetaria')).toBe('nebulosa');
    expect(clasificarMorfologiaDso('RemanenteSupernova')).toBe('nebulosa');
    expect(clasificarMorfologiaDso('CumuloGlobular')).toBe('cumulo_globular');
    expect(clasificarMorfologiaDso('Cúmulo globular')).toBe('cumulo_globular');
    expect(clasificarMorfologiaDso('CumuloAbierto')).toBe('cumulo_abierto');
    expect(clasificarMorfologiaDso('Cúmulo abierto')).toBe('cumulo_abierto');
    expect(clasificarMorfologiaDso('Asterismo')).toBe('generico');
    expect(clasificarMorfologiaDso('')).toBe('generico');
    expect(clasificarMorfologiaDso(null)).toBe('generico');
    expect(clasificarMorfologiaDso(undefined)).toBe('generico');

    const p1 = calcularParametrosMorfologiaDso('M31', 'Galaxia', 3.4, 1, 1);
    const p2 = calcularParametrosMorfologiaDso('M31', 'Galaxia', 3.4, 1, 1);
    expect(p1).toEqual(p2);
    expect(p1.tipo).toBe('galaxia');
    expect(p1.elipticidad).toBeGreaterThanOrEqual(0.35);
    expect(p1.elipticidad).toBeLessThanOrEqual(1);
    expect(p1.opacidad).toBeGreaterThan(0);
    expect(p1.opacidad).toBeLessThanOrEqual(1);
  });

  it('calcula factores continuos de visibilidad solar (día, crepúsculo, noche astronómica y valores no finitos)', () => {
    const dia = calcularFactoresVisibilidadSolarBoveda(27);
    expect(dia.esDia).toBe(true);
    expect(dia.factorCieloProfundo).toBe(0);
    expect(dia.factorEstrellasDebiles).toBe(0);
    expect(dia.factorHalosEstelares).toBe(0);

    const crepusculoCivil = calcularFactoresVisibilidadSolarBoveda(-3);
    const crepusculoNautico = calcularFactoresVisibilidadSolarBoveda(-9);
    expect(crepusculoCivil.esDia).toBe(false);
    expect(crepusculoNautico.esDia).toBe(false);
    expect(crepusculoCivil.factorCieloProfundo).toBeGreaterThan(0);
    expect(crepusculoCivil.factorCieloProfundo).toBeLessThan(1);
    expect(crepusculoNautico.factorCieloProfundo).toBeGreaterThan(
      crepusculoCivil.factorCieloProfundo
    );
    expect(crepusculoNautico.factorEstrellasDebiles).toBeGreaterThan(
      crepusculoCivil.factorEstrellasDebiles
    );
    expect(crepusculoNautico.factorHalosEstelares).toBeGreaterThan(
      crepusculoCivil.factorHalosEstelares
    );

    const noche = calcularFactoresVisibilidadSolarBoveda(-25);
    expect(noche).toEqual({
      factorCieloProfundo: 1,
      factorEstrellasDebiles: 1,
      factorHalosEstelares: 1,
      esDia: false,
    });

    // Protección defensiva ante entradas no finitas
    expect(calcularFactoresVisibilidadSolarBoveda(Number.NaN)).toEqual(noche);
    expect(calcularFactoresVisibilidadSolarBoveda(Number.POSITIVE_INFINITY)).toEqual(noche);
    expect(calcularFactoresVisibilidadSolarBoveda(Number.NEGATIVE_INFINITY)).toEqual(noche);
  });
});

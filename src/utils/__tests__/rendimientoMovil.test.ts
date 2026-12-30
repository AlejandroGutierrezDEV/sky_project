import { describe, expect, it } from 'vitest';
import {
  DPR_LIMITE_AHORRO,
  DPR_LIMITE_EQUILIBRADO,
  DPR_MAXIMO_DEFECTO,
  MAX_PIXELES_LIENZO_MOVIL,
  calcularDprLienzoAdaptativo,
  clasificarPerfilGraficoMovil,
  obtenerEntradasPerfilGraficoDesdeEntorno,
  type EntradasPerfilGrafico,
} from '../rendimientoMovil';

function crearEntradasBase(
  parciales: Partial<EntradasPerfilGrafico> = {}
): EntradasPerfilGrafico {
  return {
    dprDispositivo: 3,
    esMovilOTactil: false,
    esWebViewAndroid: false,
    nucleosCpu: 8,
    memoriaRamGb: 16,
    movimientoReducido: false,
    dprMaximoBase: DPR_MAXIMO_DEFECTO,
    ...parciales,
  };
}

describe('rendimientoMovil — clasificación térmica y DPR adaptativo de lienzos', () => {
  it('clasifica perfil alto en escritorio de alta capacidad y conserva hasta DPR 3', () => {
    const entradas = crearEntradasBase({ dprDispositivo: 3 });
    expect(clasificarPerfilGraficoMovil(entradas)).toBe('alto');

    const resultado = calcularDprLienzoAdaptativo(800, 600, entradas);
    expect(resultado.perfil).toBe('alto');
    expect(resultado.dprEfectivo).toBe(3);
    expect(resultado.anchoBufferPx).toBe(2400);
    expect(resultado.altoBufferPx).toBe(1800);
    expect(resultado.fueLimitadoPorArea).toBe(false);
  });

  it('clasifica perfil equilibrado en móvil táctil o WebView Android y acota DPR <= 2', () => {
    const entradasMovil = crearEntradasBase({
      dprDispositivo: 3.5,
      esMovilOTactil: true,
      nucleosCpu: 8,
      memoriaRamGb: 8,
    });
    expect(clasificarPerfilGraficoMovil(entradasMovil)).toBe('equilibrado');

    const resMovil = calcularDprLienzoAdaptativo(390, 640, entradasMovil);
    expect(resMovil.perfil).toBe('equilibrado');
    expect(resMovil.dprEfectivo).toBe(DPR_LIMITE_EQUILIBRADO);
    expect(resMovil.anchoBufferPx).toBe(780);
    expect(resMovil.altoBufferPx).toBe(1280);
    expect(resMovil.fueLimitadoPorArea).toBe(false);

    const entradasWebView = crearEntradasBase({
      dprDispositivo: 3,
      esMovilOTactil: false,
      esWebViewAndroid: true,
      nucleosCpu: 6,
      memoriaRamGb: 6,
    });
    expect(clasificarPerfilGraficoMovil(entradasWebView)).toBe('equilibrado');
    expect(calcularDprLienzoAdaptativo(400, 500, entradasWebView).dprEfectivo).toBe(2);
  });

  it('clasifica perfil ahorro con nucleosCpu <= 4 o memoriaRamGb <= 3 y acota DPR <= 1.5', () => {
    const porCpu = crearEntradasBase({
      dprDispositivo: 3,
      esMovilOTactil: true,
      nucleosCpu: 4,
      memoriaRamGb: 8,
    });
    expect(clasificarPerfilGraficoMovil(porCpu)).toBe('ahorro');
    expect(calcularDprLienzoAdaptativo(400, 600, porCpu).dprEfectivo).toBe(DPR_LIMITE_AHORRO);

    const porRam = crearEntradasBase({
      dprDispositivo: 3,
      esMovilOTactil: true,
      nucleosCpu: 8,
      memoriaRamGb: 3,
    });
    expect(clasificarPerfilGraficoMovil(porRam)).toBe('ahorro');
    expect(calcularDprLienzoAdaptativo(400, 600, porRam).dprEfectivo).toBe(DPR_LIMITE_AHORRO);
  });

  it('no recorta indebidamente el DPR en escritorio no táctil (1.5x, 2x, 3x) aunque reporte pocos núcleos o pantalla grande', () => {
    for (const dpr of [1.5, 2, 3]) {
      const entradasEscritorio = crearEntradasBase({
        dprDispositivo: dpr,
        esMovilOTactil: false,
        esWebViewAndroid: false,
        nucleosCpu: 4,
        memoriaRamGb: 3,
      });
      expect(clasificarPerfilGraficoMovil(entradasEscritorio)).toBe('alto');

      const res = calcularDprLienzoAdaptativo(1440, 900, entradasEscritorio);
      expect(res.perfil).toBe('alto');
      expect(res.dprEfectivo).toBe(dpr);
      expect(res.anchoBufferPx).toBe(Math.round(1440 * dpr));
      expect(res.altoBufferPx).toBe(Math.round(900 * dpr));
      expect(res.fueLimitadoPorArea).toBe(false);
    }
  });

  it('reduce proporcionalmente dprEfectivo sin distorsionar el aspecto cuando el buffer móvil supera 3 MP', () => {
    const entradas = crearEntradasBase({
      dprDispositivo: 3,
      esMovilOTactil: true,
      esWebViewAndroid: true,
      nucleosCpu: 8,
      memoriaRamGb: 8,
    });

    // 1000 × 1200 a DPR 2 serían 4.8 MP (> 3 MP)
    const resultado = calcularDprLienzoAdaptativo(1000, 1200, entradas);
    expect(resultado.perfil).toBe('equilibrado');
    expect(resultado.fueLimitadoPorArea).toBe(true);
    expect(resultado.dprEfectivo).toBeLessThan(2);
    expect(resultado.anchoBufferPx * resultado.altoBufferPx).toBeLessThanOrEqual(
      MAX_PIXELES_LIENZO_MOVIL
    );

    const aspectoOriginal = 1000 / 1200;
    const aspectoBuffer = resultado.anchoBufferPx / resultado.altoBufferPx;
    expect(Math.abs(aspectoBuffer - aspectoOriginal)).toBeLessThan(0.005);
  });

  it('valida defensivamente entradas límite (NaN, 0, negativos, Infinity, dpr=4, capacidades nulas)', () => {
    const invalido = calcularDprLienzoAdaptativo(
      Number.NaN,
      0,
      crearEntradasBase({
        dprDispositivo: Number.POSITIVE_INFINITY,
        nucleosCpu: null,
        memoriaRamGb: null,
        dprMaximoBase: -2,
      })
    );
    expect(invalido.perfil).toBe('alto');
    expect(invalido.dprEfectivo).toBe(1);
    expect(invalido.anchoBufferPx).toBe(1);
    expect(invalido.altoBufferPx).toBe(1);
    expect(invalido.fueLimitadoPorArea).toBe(false);

    const dprAlto = calcularDprLienzoAdaptativo(
      640,
      480,
      crearEntradasBase({
        dprDispositivo: 4,
        nucleosCpu: null,
        memoriaRamGb: null,
      })
    );
    expect(dprAlto.perfil).toBe('alto');
    expect(dprAlto.dprEfectivo).toBe(DPR_MAXIMO_DEFECTO);

    const negativos = calcularDprLienzoAdaptativo(
      -500,
      Number.NEGATIVE_INFINITY,
      crearEntradasBase({ dprDispositivo: 0, esMovilOTactil: true })
    );
    expect(negativos.dprEfectivo).toBe(1);
    expect(negativos.anchoBufferPx).toBe(1);
    expect(negativos.altoBufferPx).toBe(1);
  });

  it('recopila entradas del entorno actual sin lanzar errores y acota dprMaximoBase', () => {
    const entradas = obtenerEntradasPerfilGraficoDesdeEntorno(2.5);
    expect(entradas.dprDispositivo).toBeGreaterThan(0);
    expect(entradas.dprMaximoBase).toBe(2.5);
    expect(typeof entradas.esMovilOTactil).toBe('boolean');
    expect(typeof entradas.esWebViewAndroid).toBe('boolean');
    expect(typeof entradas.movimientoReducido).toBe('boolean');
  });
});

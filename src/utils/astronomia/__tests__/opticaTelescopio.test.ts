import { describe, expect, it } from 'vitest';
import { CONFIGURACION_TELESCOPIO_POR_DEFECTO } from '../../../data/presetsTelescopio';
import type { ConfiguracionTelescopio, CuerpoCeleste } from '../../../types/astronomy';
import {
  RADIO_MINIMO_OBJETO_SVG_PX,
  calcularEscalaObjetoVisor,
  calcularMetricasOpticas,
  esConfiguracionTelescopioValida,
  normalizarConfiguracionTelescopio,
  parsearDiametroMessierArcmin,
  resolverObjetivoVisor,
} from '../opticaTelescopio';

const CUERPOS_PRUEBA: readonly CuerpoCeleste[] = [
  {
    id: 'Moon',
    nombre: 'Luna',
    tipo: 'luna',
    altitud: 42,
    acimut: 180,
    direccion: 'S',
    magnitud: -12.4,
    visible: true,
    color: '#f8fafc',
  },
  {
    id: 'Jupiter',
    nombre: 'Júpiter',
    tipo: 'planeta',
    altitud: 35,
    acimut: 145,
    direccion: 'SE',
    magnitud: -2.6,
    visible: true,
    color: '#fdba74',
  },
  {
    id: 'Saturn',
    nombre: 'Saturno',
    tipo: 'planeta',
    altitud: 28,
    acimut: 210,
    direccion: 'SO',
    magnitud: 0.6,
    visible: true,
    color: '#fde047',
  },
  {
    id: 'Uranus',
    nombre: 'Urano',
    tipo: 'planeta',
    altitud: 22,
    acimut: 120,
    direccion: 'ESE',
    magnitud: 5.7,
    visible: true,
    color: '#67e8f9',
  },
];

describe('opticaTelescopio', () => {
  describe('calcularMetricasOpticas', () => {
    it('calcula correctamente aumentos, pupila, relación focal y campo real con Barlow 1x, 2x y 3x', () => {
      const base: ConfiguracionTelescopio = {
        aperturaMm: 130,
        focalTuboMm: 650,
        focalOcularMm: 25,
        fovAparenteGrados: 52,
        barlow: 1,
      };

      const m1 = calcularMetricasOpticas(base);
      expect(m1.aumentos).toBeCloseTo(26, 6);
      expect(m1.aumentoMaximoUtil).toBe(260);
      expect(m1.pupilaSalidaMm).toBeCloseTo(5.0, 6);
      expect(m1.campoRealGrados).toBeCloseTo(2.0, 6);
      expect(m1.campoRealArcmin).toBeCloseTo(120, 6);
      expect(m1.relacionFocal).toBeCloseTo(5.0, 6);
      expect(m1.resolucionRayleighArcsec).toBeCloseTo(138 / 130, 6);
      expect(m1.magnitudLimiteEquipo).toBeCloseTo(2 + 5 * Math.log10(130), 6);
      expect(m1.excedeLimiteOptico).toBe(false);

      const m2 = calcularMetricasOpticas({ ...base, barlow: 2 });
      expect(m2.aumentos).toBeCloseTo(52, 6);
      expect(m2.pupilaSalidaMm).toBeCloseTo(2.5, 6);
      expect(m2.campoRealGrados).toBeCloseTo(1.0, 6);
      expect(m2.campoRealArcmin).toBeCloseTo(60, 6);
      expect(m2.excedeLimiteOptico).toBe(false);

      const m3 = calcularMetricasOpticas({ ...base, barlow: 3 });
      expect(m3.aumentos).toBeCloseTo(78, 6);
      expect(m3.pupilaSalidaMm).toBeCloseTo(130 / 78, 6);
      expect(m3.campoRealGrados).toBeCloseTo(52 / 78, 6);
      expect(m3.campoRealArcmin).toBeCloseTo((52 / 78) * 60, 6);
      expect(m3.excedeLimiteOptico).toBe(false);
    });

    it('detecta cuando los aumentos superan el límite máximo útil (2 * apertura)', () => {
      const enLimite = calcularMetricasOpticas({
        aperturaMm: 70,
        focalTuboMm: 700,
        focalOcularMm: 5,
        fovAparenteGrados: 50,
        barlow: 1,
      });
      expect(enLimite.aumentos).toBeCloseTo(140, 6);
      expect(enLimite.aumentoMaximoUtil).toBe(140);
      expect(enLimite.excedeLimiteOptico).toBe(false);

      const excedido = calcularMetricasOpticas({
        aperturaMm: 70,
        focalTuboMm: 700,
        focalOcularMm: 6,
        fovAparenteGrados: 66,
        barlow: 2,
      });
      expect(excedido.aumentos).toBeGreaterThan(140);
      expect(excedido.excedeLimiteOptico).toBe(true);
    });
  });

  describe('validación y normalización defensiva', () => {
    it('acepta configuraciones válidas y rechaza NaN, negativos, null o rangos extremos', () => {
      expect(esConfiguracionTelescopioValida(CONFIGURACION_TELESCOPIO_POR_DEFECTO)).toBe(true);

      expect(esConfiguracionTelescopioValida(null)).toBe(false);
      expect(esConfiguracionTelescopioValida(undefined)).toBe(false);
      expect(esConfiguracionTelescopioValida('130/650')).toBe(false);
      expect(
        esConfiguracionTelescopioValida({
          ...CONFIGURACION_TELESCOPIO_POR_DEFECTO,
          aperturaMm: Number.NaN,
        })
      ).toBe(false);
      expect(
        esConfiguracionTelescopioValida({
          ...CONFIGURACION_TELESCOPIO_POR_DEFECTO,
          focalOcularMm: -10,
        })
      ).toBe(false);
      expect(
        esConfiguracionTelescopioValida({
          ...CONFIGURACION_TELESCOPIO_POR_DEFECTO,
          focalTuboMm: 99999,
        })
      ).toBe(false);
      expect(
        esConfiguracionTelescopioValida({
          ...CONFIGURACION_TELESCOPIO_POR_DEFECTO,
          fovAparenteGrados: 10,
        })
      ).toBe(false);
      expect(
        esConfiguracionTelescopioValida({
          ...CONFIGURACION_TELESCOPIO_POR_DEFECTO,
          barlow: 4,
        })
      ).toBe(false);
    });

    it('normaliza entradas corruptas acotando rangos y sin producir divisiones por cero', () => {
      const normalizada = normalizarConfiguracionTelescopio({
        aperturaMm: 5,
        focalTuboMm: Number.POSITIVE_INFINITY,
        focalOcularMm: 0,
        fovAparenteGrados: 200,
        barlow: 9,
      });

      expect(normalizada.aperturaMm).toBe(30);
      expect(normalizada.focalTuboMm).toBe(CONFIGURACION_TELESCOPIO_POR_DEFECTO.focalTuboMm);
      expect(normalizada.focalOcularMm).toBe(2);
      expect(normalizada.fovAparenteGrados).toBe(100);
      expect(normalizada.barlow).toBe(1);

      const metricas = calcularMetricasOpticas(normalizada);
      expect(Number.isFinite(metricas.aumentos)).toBe(true);
      expect(Number.isFinite(metricas.campoRealArcmin)).toBe(true);
    });
  });

  describe('resolverObjetivoVisor y catálogo SSOT', () => {
    it('extrae el tamaño angular real desde CATALOGO_MESSIER', () => {
      expect(parsearDiametroMessierArcmin('178×63')).toBe(178);
      expect(parsearDiametroMessierArcmin('1.4×1.0')).toBe(1.4);
      expect(parsearDiametroMessierArcmin('110')).toBe(110);

      const m31 = resolverObjetivoVisor(
        { id: 'M31', nombre: 'M31 · Galaxia de Andrómeda', categoria: 'messier' },
        CUERPOS_PRUEBA
      );
      expect(m31.diametroArcmin).toBe(178);
      expect(m31.forma).toBe('galaxia');
      expect(m31.magnitud).toBe(3.4);

      const m42 = resolverObjetivoVisor(
        { id: 'M42', nombre: 'M42 · Nebulosa de Orión', categoria: 'messier' },
        CUERPOS_PRUEBA
      );
      expect(m42.diametroArcmin).toBe(85);
      expect(m42.forma).toBe('nebulosa');

      const m57 = resolverObjetivoVisor(
        { id: 'M57', nombre: 'M57 · Nebulosa del Anillo', categoria: 'messier' },
        CUERPOS_PRUEBA
      );
      expect(m57.diametroArcmin).toBe(1.4);
      expect(m57.forma).toBe('nebulosa');
    });

    it('resuelve cuerpos del Sistema Solar y estrellas del catálogo estelar', () => {
      const saturno = resolverObjetivoVisor(
        { id: 'Saturn', nombre: 'Saturno', categoria: 'cuerpo' },
        CUERPOS_PRUEBA
      );
      expect(saturno.diametroArcmin).toBe(0.72);
      expect(saturno.forma).toBe('saturno');
      expect(saturno.magnitud).toBe(0.6);

      const jupiter = resolverObjetivoVisor(
        { id: 'Jupiter', nombre: 'Júpiter', categoria: 'cuerpo' },
        CUERPOS_PRUEBA
      );
      expect(jupiter.diametroArcmin).toBe(0.75);
      expect(jupiter.forma).toBe('jupiter');

      const estrella = resolverObjetivoVisor(
        { id: 'Alp UMi', nombre: 'Polaris', categoria: 'estrella' },
        CUERPOS_PRUEBA
      );
      expect(estrella.diametroArcmin).toBe(0.05);
      expect(estrella.forma).toBe('estrella');
      expect(estrella.magnitud).toBe(1.98);
    });

    it('usa el objetivo manual o la Luna por defecto si no hay astro o se selecciona constelación', () => {
      const porDefecto = resolverObjetivoVisor(null, CUERPOS_PRUEBA);
      expect(porDefecto.id).toBe('Moon');
      expect(porDefecto.diametroArcmin).toBe(31.0);
      expect(porDefecto.forma).toBe('luna');

      const conConstelacion = resolverObjetivoVisor(
        { id: 'ORI', nombre: 'Orión', categoria: 'constelacion' },
        CUERPOS_PRUEBA,
        'M45'
      );
      expect(conConstelacion.id).toBe('M45');
      expect(conConstelacion.diametroArcmin).toBe(110);
      expect(conConstelacion.forma).toBe('cumulo_abierto');
    });
  });

  describe('calcularEscalaObjetoVisor', () => {
    it('señala desbordamiento cuando el objeto supera el campo real del ocular', () => {
      const escala = calcularEscalaObjetoVisor(178, 60, 102);
      expect(escala.desbordaCampo).toBe(true);
      expect(escala.esPuntual).toBe(false);
      expect(escala.radioPx).toBeGreaterThan(102);
    });

    it('garantiza un radio mínimo visible de 2.5 px para estrellas y planetas lejanos', () => {
      const escalaUrano = calcularEscalaObjetoVisor(0.06, 120, 102);
      expect(escalaUrano.esPuntual).toBe(true);
      expect(escalaUrano.desbordaCampo).toBe(false);
      expect(escalaUrano.radioPx).toBe(RADIO_MINIMO_OBJETO_SVG_PX);
    });
  });
});

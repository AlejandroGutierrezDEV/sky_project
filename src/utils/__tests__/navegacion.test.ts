import { describe, expect, it } from 'vitest';
import { esSeccionActiva, normalizarSeccionActiva } from '../../types/astronomy';
import {
  CONFIGURACION_NAVEGACION,
  calcularIndicePestanaDestino,
  resolverAtajoSeccion,
} from '../navegacion';

describe('Navegación principal y atajos de teclado', () => {
  it('define las 4 secciones esperadas con atajos únicos 1–4', () => {
    expect(CONFIGURACION_NAVEGACION.map((item) => item.id)).toEqual([
      'cielo',
      'explorar',
      'herramientas',
      'guia',
    ]);
    expect(CONFIGURACION_NAVEGACION.map((item) => item.atajoTeclado)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
  });

  it('valida y migra identificadores heredados en normalizarSeccionActiva', () => {
    expect(esSeccionActiva('cielo')).toBe(true);
    expect(esSeccionActiva('observatorio')).toBe(false);
    expect(normalizarSeccionActiva('observatorio')).toBe('cielo');
    expect(normalizarSeccionActiva('carta')).toBe('explorar');
    expect(normalizarSeccionActiva('herramientas')).toBe('herramientas');
    expect(normalizarSeccionActiva('guia')).toBe('guia');
    expect(normalizarSeccionActiva('desconocida')).toBeNull();
    expect(normalizarSeccionActiva(null)).toBeNull();
  });

  it('resuelve atajos 1–4 cuando no hay modal abierto ni foco en un campo editable', () => {
    const base = {
      conModificador: false,
      etiquetaObjetivo: 'BODY',
      objetivoEditable: false,
      hayModalAbierto: false,
    };

    expect(resolverAtajoSeccion({ ...base, tecla: '1' })).toBe('cielo');
    expect(resolverAtajoSeccion({ ...base, tecla: '2' })).toBe('explorar');
    expect(resolverAtajoSeccion({ ...base, tecla: '3' })).toBe('herramientas');
    expect(resolverAtajoSeccion({ ...base, tecla: '4' })).toBe('guia');
    expect(resolverAtajoSeccion({ ...base, tecla: '5' })).toBeNull();
  });

  it('ignora atajos si el foco está en input, textarea, select, contentEditable, con modificadores o con modal abierto', () => {
    const base = {
      tecla: '2',
      conModificador: false,
      etiquetaObjetivo: 'DIV',
      objetivoEditable: false,
      hayModalAbierto: false,
    };

    expect(resolverAtajoSeccion({ ...base, etiquetaObjetivo: 'INPUT' })).toBeNull();
    expect(resolverAtajoSeccion({ ...base, etiquetaObjetivo: 'textarea' })).toBeNull();
    expect(resolverAtajoSeccion({ ...base, etiquetaObjetivo: 'SELECT' })).toBeNull();
    expect(resolverAtajoSeccion({ ...base, objetivoEditable: true })).toBeNull();
    expect(resolverAtajoSeccion({ ...base, conModificador: true })).toBeNull();
    expect(resolverAtajoSeccion({ ...base, hayModalAbierto: true })).toBeNull();
  });

  it('calcula correctamente el índice de destino circular en tablist (roving tabindex)', () => {
    expect(calcularIndicePestanaDestino('ArrowRight', 0, 4)).toBe(1);
    expect(calcularIndicePestanaDestino('ArrowRight', 3, 4)).toBe(0);
    expect(calcularIndicePestanaDestino('ArrowLeft', 0, 4)).toBe(3);
    expect(calcularIndicePestanaDestino('Home', 2, 4)).toBe(0);
    expect(calcularIndicePestanaDestino('End', 1, 4)).toBe(3);
    expect(calcularIndicePestanaDestino('Enter', 1, 4)).toBeNull();
    expect(calcularIndicePestanaDestino('ArrowRight', 0, 0)).toBeNull();
  });
});

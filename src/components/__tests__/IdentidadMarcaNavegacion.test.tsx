// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { IDENTIDAD_MARCA } from '../../data/marca';
import {
  CONFIGURACION_NAVEGACION,
  calcularIndicePestanaDestino,
  obtenerConfiguracionSeccion,
  resolverAtajoSeccion,
} from '../../utils/navegacion';
import { EmblemaMarca } from '../ui/EmblemaMarca';

describe('Identidad visual ConSidera Astro, EmblemaMarca y navegación SSOT', () => {
  afterEach(() => {
    cleanup();
  });

  it('expone IDENTIDAD_MARCA con el nombre visible y conserva el prefijo técnico skyproject_', () => {
    expect(IDENTIDAD_MARCA.nombreVisible).toBe('ConSidera Astro');
    expect(IDENTIDAD_MARCA.nombreCorto).toBe('ConSidera');
    expect(IDENTIDAD_MARCA.prefijoTecnicoConservado).toBe('skyproject_');
    expect(IDENTIDAD_MARCA.lemaCorto.trim().length).toBeGreaterThan(10);
    expect(IDENTIDAD_MARCA.descripcionWeb.trim().length).toBeGreaterThan(10);
  });

  it('renderiza EmblemaMarca accesible en modo decorativo y no decorativo usando solo currentColor', () => {
    const { container, rerender } = render(<EmblemaMarca tamanoPx={28} decorativo />);
    const svgDecorativo = container.querySelector('svg');
    expect(svgDecorativo).toBeTruthy();
    expect(svgDecorativo?.getAttribute('aria-hidden')).toBe('true');
    expect(svgDecorativo?.getAttribute('role')).toBeNull();
    expect(svgDecorativo?.getAttribute('width')).toBe('28');
    expect(svgDecorativo?.getAttribute('height')).toBe('28');

    // No contiene colores hexadecimales ni rgb prohibidos
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    expect(container.innerHTML).not.toMatch(/\brgba?\(/i);

    rerender(<EmblemaMarca tamanoPx={24} decorativo={false} />);
    const svgSemantico = screen.getByRole('img', { name: 'ConSidera Astro' });
    expect(svgSemantico.getAttribute('aria-hidden')).toBeNull();
    expect(svgSemantico.getAttribute('width')).toBe('24');
  });

  it('incluye descripcionCorta en las 4 vistas y preserva atajos 1–4 y roving tabindex', () => {
    expect(CONFIGURACION_NAVEGACION).toHaveLength(4);
    for (const seccion of CONFIGURACION_NAVEGACION) {
      expect(seccion.descripcionCorta.trim().length).toBeGreaterThan(12);
      expect(obtenerConfiguracionSeccion(seccion.id)).toEqual(seccion);
    }

    expect(
      resolverAtajoSeccion({
        tecla: '1',
        conModificador: false,
        etiquetaObjetivo: 'BODY',
        objetivoEditable: false,
        hayModalAbierto: false,
      })
    ).toBe('cielo');
    expect(
      resolverAtajoSeccion({
        tecla: '4',
        conModificador: false,
        etiquetaObjetivo: 'DIV',
        objetivoEditable: false,
        hayModalAbierto: false,
      })
    ).toBe('guia');
    expect(
      resolverAtajoSeccion({
        tecla: '2',
        conModificador: false,
        etiquetaObjetivo: 'INPUT',
        objetivoEditable: false,
        hayModalAbierto: false,
      })
    ).toBeNull();

    expect(calcularIndicePestanaDestino('ArrowRight', 3, 4)).toBe(0);
    expect(calcularIndicePestanaDestino('ArrowLeft', 0, 4)).toBe(3);
    expect(calcularIndicePestanaDestino('Home', 2, 4)).toBe(0);
    expect(calcularIndicePestanaDestino('End', 1, 4)).toBe(3);
  });
});

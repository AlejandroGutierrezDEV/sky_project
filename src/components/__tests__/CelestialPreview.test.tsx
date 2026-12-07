// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CelestialPreview } from '../CelestialPreview';
import type { CelestialVisualSpec } from '../../types/celestialDetails';

const VISUAL_SATURNO: CelestialVisualSpec = {
  kind: 'planet_render',
  primaryColor: '#fde047',
  secondaryColor: '#a16207',
  hasRings: true,
  imageUrl: 'https://commons.wikimedia.org/wiki/Special:FilePath/Saturn_during_Equinox.jpg?width=640',
  imageCredit: 'NASA / JPL / SSI · Cassini',
  altText: 'Fotografía real del planeta Saturno con sus anillos',
};

describe('CelestialPreview — visor de enfoque, respaldo offline y Filtro Rojo', () => {
  afterEach(() => {
    cleanup();
  });

  it('renderiza la fotografía astronómica real, el crédito y permite cambiar el aumento (1×, 2×, 3× y restablecer)', () => {
    const { container } = render(
      <CelestialPreview visual={VISUAL_SATURNO} category="planet" tema="oscuro" />
    );

    const imagen = screen.getByRole('img', { name: VISUAL_SATURNO.altText });
    expect(imagen.tagName).toBe('IMG');
    expect(imagen.getAttribute('src')).toBe(VISUAL_SATURNO.imageUrl);
    expect(screen.getByText('NASA / JPL / SSI · Cassini')).toBeTruthy();

    const boton1x = screen.getByRole('button', { name: 'Aumento 1×' });
    const boton2x = screen.getByRole('button', { name: 'Aumento 2×' });
    const boton3x = screen.getByRole('button', { name: 'Aumento 3×' });
    const botonRestablecer = screen.getByRole('button', {
      name: 'Restablecer encuadre y aumento',
    });

    expect(boton1x.getAttribute('aria-pressed')).toBe('true');
    expect(botonRestablecer.hasAttribute('disabled')).toBe(true);

    // Cambiar a 2× y luego a 3×
    fireEvent.click(boton2x);
    expect(boton2x.getAttribute('aria-pressed')).toBe('true');
    expect(botonRestablecer.hasAttribute('disabled')).toBe(false);
    expect(container.querySelector('[data-aumento="2x"]')).toBeTruthy();

    fireEvent.click(boton3x);
    expect(boton3x.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-aumento="3x"]')).toBeTruthy();

    // Restablecer encuadre vuelve a 1×
    fireEvent.click(botonRestablecer);
    expect(boton1x.getAttribute('aria-pressed')).toBe('true');
    expect(botonRestablecer.hasAttribute('disabled')).toBe(true);
    expect(container.querySelector('[data-aumento="1x"]')).toBeTruthy();
  });

  it('alterna 1× ↔ 2× con doble clic y permite desplazar de forma acotada al estar ampliado', () => {
    const { container } = render(
      <CelestialPreview visual={VISUAL_SATURNO} category="planet" tema="oscuro" />
    );

    const visor = container.querySelector('[data-aumento]');
    expect(visor).toBeTruthy();
    if (!visor) return;

    fireEvent.doubleClick(visor);
    expect(visor.getAttribute('data-aumento')).toBe('2x');

    // Arrastrar dentro del visor ampliado
    fireEvent.pointerDown(visor, {
      isPrimary: true,
      pointerId: 1,
      pointerType: 'mouse',
      button: 0,
      clientX: 100,
      clientY: 100,
    });
    fireEvent.pointerMove(visor, {
      isPrimary: true,
      pointerId: 1,
      clientX: 140,
      clientY: 80,
    });
    fireEvent.pointerUp(visor, {
      isPrimary: true,
      pointerId: 1,
    });

    const capaTransformada = visor.firstElementChild as HTMLElement | null;
    expect(capaTransformada?.style.transform).toContain('scale(2)');
    expect(capaTransformada?.style.transform).toContain('translate3d(40px, -20px, 0)');

    // Doble clic de nuevo vuelve a 1× y centra el encuadre
    fireEvent.doubleClick(visor);
    expect(visor.getAttribute('data-aumento')).toBe('1x');
    expect(capaTransformada?.style.transform).toBe('translate3d(0px, 0px, 0) scale(1)');
  });

  it('degrada sin errores al render vectorial SVG cuando la imagen falla al cargar', () => {
    render(<CelestialPreview visual={VISUAL_SATURNO} category="planet" tema="oscuro" />);

    const imagen = screen.getByRole('img', { name: VISUAL_SATURNO.altText });
    expect(imagen.tagName).toBe('IMG');

    fireEvent.error(imagen);

    // Tras onError, el elemento con role="img" es el SVG vectorial y desaparece el crédito de foto
    const svgRespaldo = screen.getByRole('img', { name: VISUAL_SATURNO.altText });
    expect(svgRespaldo.tagName.toLowerCase()).toBe('svg');
    expect(screen.queryByText('NASA / JPL / SSI · Cassini')).toBeNull();
  });

  it('aplica el filtro SVG monocromático rojo estricto y bloquea colores no rojos en tema="rojo"', () => {
    const { container } = render(
      <CelestialPreview visual={VISUAL_SATURNO} category="planet" tema="rojo" />
    );

    const filtro = container.querySelector('filter#filtro-rojo-astronomico');
    expect(filtro).toBeTruthy();

    const matriz = filtro?.querySelector('feColorMatrix');
    expect(matriz?.getAttribute('values')).toBe(
      '0.95 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'
    );

    const imagen = screen.getByRole('img', { name: VISUAL_SATURNO.altText }) as HTMLImageElement;
    expect(imagen.style.filter).toMatch(/^url\(["']?#filtro-rojo-astronomico["']?\)$/);

    const botones = screen.getAllByRole('button');
    for (const boton of botones) {
      expect(boton.className).not.toMatch(/white|cyan|sky|blue|emerald|green|yellow|amber|rose/);
    }
  });
});

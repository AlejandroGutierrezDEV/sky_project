// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CelestialPreview } from '../CelestialPreview';
import type { CelestialVisualSpec } from '../../types/celestialDetails';

const VISUAL_SATURNO: CelestialVisualSpec = {
  kind: 'image',
  primaryColor: '#fde047',
  secondaryColor: '#a16207',
  hasRings: true,
  imageUrl: '/astros/saturn.jpg',
  imageCredit: 'NASA / JPL / Space Science Institute',
  altText: 'Fotografía real del planeta Saturno con sus anillos',
};

const VISUAL_ORION_M42: CelestialVisualSpec = {
  kind: 'image',
  primaryColor: '#f472b6',
  secondaryColor: '#22d3ee',
  imageUrl: '/astros/m42.jpg',
  imageCredit: 'NASA / ESA / Hubble',
  altText: 'Fotografía astronómica real de M42 · Gran Nebulosa de Orión',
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
    expect(imagen.getAttribute('crossorigin')).toBeNull();
    expect(imagen.className).toContain('opacity-0');
    // Mientras la foto local carga, no debe renderizarse el dibujo SVG (cero flash SVG)
    expect(container.querySelector('clipPath[id^="planet-clip-"]')).toBeNull();
    expect(container.querySelector('svg[role="img"]')).toBeNull();
    fireEvent.load(imagen);
    expect(imagen.className).toContain('opacity-100');
    expect(container.querySelector('clipPath[id^="planet-clip-"]')).toBeNull();
    expect(screen.getByText('NASA / JPL / Space Science Institute')).toBeTruthy();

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

  it('degrada inteligentemente al render vectorial adecuado según categoría al fallar la imagen', () => {
    const { container, rerender } = render(
      <CelestialPreview visual={VISUAL_SATURNO} category="planet" tema="oscuro" />
    );

    const imagenSaturno = screen.getByRole('img', { name: VISUAL_SATURNO.altText });
    expect(imagenSaturno.tagName).toBe('IMG');

    fireEvent.error(imagenSaturno);

    // Tras onError en planeta, degrada al renderPlanetario SVG y desaparece el crédito
    const svgPlaneta = screen.getByRole('img', { name: VISUAL_SATURNO.altText });
    expect(svgPlaneta.tagName.toLowerCase()).toBe('svg');
    expect(container.querySelector('clipPath[id^="planet-clip-"]')).toBeTruthy();
    expect(screen.queryByText('NASA / JPL / Space Science Institute')).toBeNull();

    // En objeto deep_sky (M42), tras onError degrada al render de nebulosa/galaxia
    rerender(<CelestialPreview visual={VISUAL_ORION_M42} category="deep_sky" tema="oscuro" />);
    const imagenM42 = screen.getByRole('img', { name: VISUAL_ORION_M42.altText });
    fireEvent.error(imagenM42);
    expect(container.querySelector('radialGradient[id^="galaxy-core-"]')).toBeTruthy();
  });

  it('reinicia automáticamente el aumento al cambiar de astro sin depender de una key externa', () => {
    const { container, rerender } = render(
      <CelestialPreview visual={VISUAL_SATURNO} category="planet" tema="oscuro" />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Aumento 3×' }));
    expect(container.querySelector('[data-aumento="3x"]')).toBeTruthy();

    rerender(<CelestialPreview visual={VISUAL_ORION_M42} category="deep_sky" tema="oscuro" />);
    expect(container.querySelector('[data-aumento="1x"]')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Aumento 1×' }).getAttribute('aria-pressed')).toBe('true');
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

    const contenedorImagen = container.querySelector('[data-contenedor-imagen="true"]') as HTMLElement | null;
    expect(contenedorImagen?.style.filter).toMatch(/^url\(["']?#filtro-rojo-astronomico["']?\)$/);

    const imagen = screen.getByRole('img', { name: VISUAL_SATURNO.altText }) as HTMLImageElement;
    expect(imagen.style.filter).toMatch(/^url\(["']?#filtro-rojo-astronomico["']?\)$/);

    const botones = screen.getAllByRole('button');
    for (const boton of botones) {
      expect(boton.className).not.toMatch(/white|cyan|sky|blue|emerald|green|yellow|amber|rose/);
    }
  });
});

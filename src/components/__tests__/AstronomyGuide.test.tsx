// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COMUNIDAD_CONSIDERA_ASTRO } from '../../data/comunidad';
import { GLOSARIO_ASTRONOMICO } from '../../data/glosarioAstronomico';
import { AstronomyGuide } from '../AstronomyGuide';

describe('AstronomyGuide — 3 pestañas, glosario interactivo y Comunidad ConSidera_astro', () => {
  afterEach(() => {
    cleanup();
  });

  it('permite cambiar entre las 3 pestañas (Empieza aquí, Diccionario y Herramientas)', () => {
    const onVolver = vi.fn();
    const onAbrirBrujula = vi.fn();

    render(
      <AstronomyGuide
        tema="oscuro"
        claseTarjeta="panel-observatorio borde-fino"
        onVolver={onVolver}
        onAbrirBrujula={onAbrirBrujula}
      />
    );

    const barraPestanas = screen.getByRole('tablist', {
      name: /Secciones de la Guía del Observatorio/i,
    });
    const tabEmpieza = within(barraPestanas).getByRole('tab', { name: /Empieza aquí/i });
    const tabDiccionario = within(barraPestanas).getByRole('tab', { name: /Diccionario/i });
    const tabHerramientas = within(barraPestanas).getByRole('tab', { name: /Herramientas/i });

    // Pestaña inicial: Empieza aquí
    expect(tabEmpieza.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: /Tu primera noche en 4 pasos/i })).toBeTruthy();

    // Cambiar a Diccionario
    fireEvent.click(tabDiccionario);
    expect(tabDiccionario.getAttribute('aria-selected')).toBe('true');
    expect(
      screen.getByRole('heading', { name: /Diccionario astronómico sin tecnicismos/i })
    ).toBeTruthy();

    // Cambiar a Herramientas
    fireEvent.click(tabHerramientas);
    expect(tabHerramientas.getAttribute('aria-selected')).toBe('true');
    expect(
      screen.getByRole('heading', { name: /Cuándo usar cada herramienta de ConSidera Astro/i })
    ).toBeTruthy();

    // Acciones finales siguen activas
    fireEvent.click(screen.getByRole('button', { name: /Volver al Observatorio/i }));
    expect(onVolver).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Probar Brújula 3D/i }));
    expect(onAbrirBrujula).toHaveBeenCalledTimes(1);
  });

  it('filtra términos sin tildes ni guiones en el Diccionario y ofrece estado vacío con Limpiar búsqueda', () => {
    render(
      <AstronomyGuide
        tema="claro"
        claseTarjeta="panel-observatorio borde-fino"
        onVolver={vi.fn()}
        onAbrirBrujula={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('tab', { name: /Diccionario/i }));

    const buscador = screen.getByRole('searchbox', {
      name: /Buscar término en el diccionario astronómico/i,
    });

    // Búsqueda sin guion: "star hopping" encuentra "Star-hopping (salto de estrellas)"
    fireEvent.change(buscador, { target: { value: 'star hopping' } });
    expect(screen.getByRole('heading', { name: /Star-hopping/i })).toBeTruthy();

    // Búsqueda sin coincidencias -> estado vacío role="status" + botón Limpiar búsqueda
    fireEvent.change(buscador, { target: { value: 'nebulosa inventada 999' } });
    const estadoVacio = screen.getByRole('status');
    expect(within(estadoVacio).getByText(/No encontramos ningún término/i)).toBeTruthy();

    const botonLimpiar = within(estadoVacio).getByRole('button', { name: /Limpiar búsqueda/i });
    fireEvent.click(botonLimpiar);

    expect((buscador as HTMLInputElement).value).toBe('');
    expect(
      screen.getByText(
        `${GLOSARIO_ASTRONOMICO.length} de ${GLOSARIO_ASTRONOMICO.length} términos`
      )
    ).toBeTruthy();
  });

  it('renderiza el bloque Comunidad ConSidera_astro con enlaces seguros de YouTube e Instagram', () => {
    render(
      <AstronomyGuide
        tema="rojo"
        claseTarjeta="panel-observatorio borde-fino"
        onVolver={vi.fn()}
        onAbrirBrujula={vi.fn()}
      />
    );

    const seccionComunidad = screen.getByRole('region', {
      name: /Comunidad ConSidera_astro/i,
    });
    expect(seccionComunidad).toBeTruthy();

    const enlaceYoutube = within(seccionComunidad).getByRole('link', {
      name: /YouTube.*ConSidera_astro/i,
    });
    const enlaceInstagram = within(seccionComunidad).getByRole('link', {
      name: /Instagram.*ConSidera_astro/i,
    });

    const canalYoutube = COMUNIDAD_CONSIDERA_ASTRO.canales.find((c) => c.id === 'youtube');
    const canalInstagram = COMUNIDAD_CONSIDERA_ASTRO.canales.find((c) => c.id === 'instagram');

    expect(enlaceYoutube.getAttribute('href')).toBe(canalYoutube?.url);
    expect(enlaceYoutube.getAttribute('target')).toBe('_blank');
    expect(enlaceYoutube.getAttribute('rel')).toBe('noopener noreferrer');

    expect(enlaceInstagram.getAttribute('href')).toBe(canalInstagram?.url);
    expect(enlaceInstagram.getAttribute('target')).toBe('_blank');
    expect(enlaceInstagram.getAttribute('rel')).toBe('noopener noreferrer');
  });
});

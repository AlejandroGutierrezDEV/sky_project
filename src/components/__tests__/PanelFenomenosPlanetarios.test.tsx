// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ObservatoryProvider } from '../../context/ObservatoryContext';
import { PanelFenomenosPlanetarios } from '../PanelFenomenosPlanetarios';
import { PanelSistemaSolar } from '../PanelSistemaSolar';

const FECHA_PRUEBA = new Date('2026-07-15T20:00:00Z');
const FECHA_ANILLOS_CANTO = new Date('2025-03-23T16:00:00Z');

function renderizarFenomenos(fecha: Date = FECHA_PRUEBA, pestanaInicial?: 'jupiter' | 'saturno') {
  return render(
    <ObservatoryProvider fechaInicial={fecha}>
      <PanelFenomenosPlanetarios pestanaInicial={pestanaInicial} />
    </ObservatoryProvider>
  );
}

describe('PanelFenomenosPlanetarios — Júpiter, Saturno y blindaje de temas', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('muestra la pestaña de Júpiter con visor SVG ±15 Rj, 4 lunas y toggle de inversión óptica', () => {
    renderizarFenomenos();

    const tabJupiter = screen.getByRole('tab', { name: /Júpiter · Lunas Galileanas/i });
    const tabSaturno = screen.getByRole('tab', { name: /Saturno · Anillos/i });
    expect(tabJupiter.getAttribute('aria-selected')).toBe('true');
    expect(tabSaturno.getAttribute('aria-selected')).toBe('false');

    const visorJupiter = screen.getByRole('img', {
      name: /Diagrama instrumental de Júpiter y sus cuatro lunas galileanas/i,
    });
    expect(visorJupiter).toBeTruthy();
    expect(visorJupiter.textContent).toContain('+15 Rj');
    expect(visorJupiter.textContent).toContain('−15 Rj');
    expect(visorJupiter.querySelectorAll('[data-luna-galileana]').length).toBe(4);

    // Toggle de inversión óptica newtoniana
    const botonInversion = screen.getByRole('button', { name: /Vista directa/i });
    expect(botonInversion.getAttribute('aria-pressed')).toBe('false');
    expect(botonInversion.className).toContain('min-h-11');

    fireEvent.click(botonInversion);
    expect(botonInversion.getAttribute('aria-pressed')).toBe('true');
    expect(botonInversion.textContent).toContain('Invertida (newtoniano)');
    expect(visorJupiter.getAttribute('aria-label')).toContain('invertida newtoniana');
  });

  it('permite desplazar el scrubber ±24 h por ratón y teclado (ArrowRight/ArrowLeft/Home/End)', () => {
    renderizarFenomenos();

    const slider = screen.getByRole('slider', {
      name: /Desplazamiento horario en fenómenos planetarios/i,
    }) as HTMLInputElement;
    expect(slider.className).toContain('min-h-11');
    expect(slider.className).toContain('rango-hud');

    fireEvent.keyDown(slider, { key: 'Home' });
    expect(slider.value).toBe('-1440');

    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider.value).toBe('-1425');

    fireEvent.keyDown(slider, { key: 'End' });
    expect(slider.value).toBe('1440');

    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider.value).toBe('1425');

    const botonMenosUna = screen.getByRole('button', {
      name: /Retroceder una hora en fenómenos planetarios/i,
    });
    const botonMasUna = screen.getByRole('button', {
      name: /Avanzar una hora en fenómenos planetarios/i,
    });
    const botonAhora = screen.getByRole('button', { name: 'Ahora' });

    for (const btn of [botonMenosUna, botonMasUna, botonAhora]) {
      expect(btn.className).toContain('min-h-11');
      expect(btn.className).toContain('foco-editorial');
    }
  });

  it('renderiza Saturno de canto en marzo de 2025 con filamento visible >= 1 px', () => {
    renderizarFenomenos(FECHA_ANILLOS_CANTO, 'saturno');

    const visorSaturno = screen.getByRole('img', {
      name: /Diagrama instrumental de Saturno y sus anillos/i,
    });
    expect(visorSaturno).toBeTruthy();
    expect(visorSaturno.getAttribute('aria-label')).toContain('De canto');

    const lineaCanto = visorSaturno.querySelector('[data-anillos-canto="true"]');
    expect(lineaCanto).toBeTruthy();
    expect(Number(lineaCanto?.getAttribute('stroke-width'))).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('De canto').length).toBeGreaterThan(0);
  });

  it('sella el fondo del visor SVG a #000000 puro en tema rojo', () => {
    window.localStorage.setItem('skyproject_tema', 'rojo');
    const { container } = renderizarFenomenos();

    const svg = container.querySelector('svg[role="img"]');
    expect(svg).toBeTruthy();
    const fondo = svg?.querySelector('rect');
    expect(fondo?.getAttribute('fill')).toBe('#000000');
  });

  it(
    'se integra de forma diferida en PanelSistemaSolar sin romper Vista actual ni Orrery 3D',
    async () => {
      render(
        <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
          <PanelSistemaSolar claseTarjeta="panel-observatorio" claseHoverTarjeta="" />
        </ObservatoryProvider>
      );

      const pestanaFenomenos = screen.getByRole('tab', { name: 'Fenómenos' });
      expect(pestanaFenomenos.getAttribute('aria-selected')).toBe('false');

      fireEvent.click(pestanaFenomenos);
      expect(pestanaFenomenos.getAttribute('aria-selected')).toBe('true');

      const visor = await waitFor(
        () =>
          screen.getByRole('img', {
            name: /Diagrama instrumental de Júpiter y sus cuatro lunas galileanas/i,
          }),
        { timeout: 10_000 }
      );
      expect(visor).toBeTruthy();
    },
    15_000
  );
});

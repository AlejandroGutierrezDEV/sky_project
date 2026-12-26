// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ObservatoryProvider } from '../../context/ObservatoryContext';
import { PanelSistemaSolar } from '../PanelSistemaSolar';

const FECHA_PRUEBA = new Date('2026-07-15T20:00:00Z');

function renderizarPanelSistemaSolar() {
  return render(
    <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
      <PanelSistemaSolar claseTarjeta="panel-observatorio" claseHoverTarjeta="" />
    </ObservatoryProvider>
  );
}

describe('PanelSistemaSolar — conmutador Orrery 3D y scrubber temporal', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it(
    'preserva la Vista actual por defecto y conmuta limpiamente al Orrery 3D diferido',
    async () => {
      renderizarPanelSistemaSolar();

      const pestanaActual = screen.getByRole('tab', { name: 'Vista actual' });
      const pestanaOrrery = screen.getByRole('tab', { name: 'Orrery 3D' });

      expect(pestanaActual.getAttribute('aria-selected')).toBe('true');
      expect(pestanaOrrery.getAttribute('aria-selected')).toBe('false');
      // Vista actual mantiene las tarjetas de elevación 0°-90°
      expect(screen.getAllByText('Elevación 0°–90°').length).toBeGreaterThan(0);

      fireEvent.click(pestanaOrrery);

      expect(pestanaOrrery.getAttribute('aria-selected')).toBe('true');

      // El lienzo diferido Orrery3DCanvas se carga dentro de Suspense
      const lienzo = await waitFor(
        () => screen.getByRole('application', { name: /Planetario Orrery 3D interactivo/i }),
        { timeout: 10_000 }
      );
      expect(lienzo).toBeTruthy();
    },
    15_000
  );

  it(
    'expone controles táctiles min-h-11, scrubber temporal en días y botón Hoy funcional',
    async () => {
      renderizarPanelSistemaSolar();

      fireEvent.click(screen.getByRole('tab', { name: 'Orrery 3D' }));

      await waitFor(
        () => {
          expect(
            screen.getByRole('application', { name: /Planetario Orrery 3D interactivo/i })
          ).toBeTruthy();
        },
        { timeout: 10_000 }
      );

    const botonReproducir = screen.getByRole('button', { name: 'Reproducir' });
    const botonHoy = screen.getByRole('button', { name: 'Hoy' });
    const botonCentrarSol = screen.getByRole('button', { name: 'Centrar cámara en el Sol' });
    const botonAcercar = screen.getByRole('button', { name: 'Acercar zoom del Orrery 3D' });
    const botonAlejar = screen.getByRole('button', { name: 'Alejar zoom del Orrery 3D' });
    const botonVerFicha = screen.getByRole('button', { name: 'Ver ficha' });
    const botonUbicarBoveda = screen.getByRole('button', { name: 'Ubicar en Bóveda' });
    const slider = screen.getByRole('slider', {
      name: /Desplazamiento temporal del Orrery en días/i,
    }) as HTMLInputElement;

    for (const control of [
      botonReproducir,
      botonHoy,
      botonCentrarSol,
      botonAcercar,
      botonAlejar,
      botonVerFicha,
      botonUbicarBoveda,
      slider,
    ]) {
      expect(control.className).toContain('min-h-11');
      expect(control.className).toContain('foco-editorial');
    }
    expect(slider.className).toContain('rango-hud');

    // Avanzamos el scrubber +120 días y comprobamos que se refleja en la época simulada
    expect(slider.value).toBe('0');
    fireEvent.change(slider, { target: { value: '120' } });
    expect(slider.value).toBe('120');
    expect(screen.getByText('(+120 d)')).toBeTruthy();

    // Pulsar Hoy restablece exactamente el desplazamiento a 0
    fireEvent.click(botonHoy);
    expect(slider.value).toBe('0');
    expect(screen.getByText('(Hoy)')).toBeTruthy();

    // Cambio de velocidad y selección rápida de planeta
    const botonVelocidad180 = screen.getByRole('button', { name: '180d/s' });
    expect(botonVelocidad180.className).toContain('min-h-11');
    fireEvent.click(botonVelocidad180);
    expect(botonVelocidad180.getAttribute('aria-pressed')).toBe('true');

    const botonMarte = screen.getByRole('button', { name: 'Marte' });
    fireEvent.click(botonMarte);
    expect(botonMarte.getAttribute('aria-pressed')).toBe('true');

    // Conmutador de escala Comprimida / Proporcional
    const tabProporcional = screen.getByRole('tab', { name: 'Proporcional' });
    fireEvent.click(tabProporcional);
    expect(tabProporcional.getAttribute('aria-selected')).toBe('true');
  },
  15_000
  );
});

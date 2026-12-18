// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NumeroAnimado } from '../NumeroAnimado';
import {
  PestanaDeslizante,
  type OpcionPestanaDeslizante,
} from '../PestanaDeslizante';
import { TarjetaSpotlight } from '../TarjetaSpotlight';

function configurarMatchMedia(movimientoReducido: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn((consulta: string) => ({
      matches: movimientoReducido && consulta.includes('prefers-reduced-motion'),
      media: consulta,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('Primitivos UI minimalistas', () => {
  beforeEach(() => {
    configurarMatchMedia(false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('NumeroAnimado', () => {
    it('formatea decimales, aplica sufijo y conserva .dato-tabular', () => {
      const { container } = render(
        <NumeroAnimado valor={6.42} decimales={1} sufijo=" mag" className="text-sm" />
      );
      const nodo = container.querySelector('span');
      expect(nodo?.textContent).toBe('6.4 mag');
      expect(nodo?.className).toContain('dato-tabular');
      expect(nodo?.className).toContain('text-sm');
    });

    it('muestra "—" cuando el valor es NaN o Infinity sin lanzar errores', () => {
      const { rerender, container } = render(<NumeroAnimado valor={Number.NaN} sufijo="%" />);
      expect(container.querySelector('span')?.textContent).toBe('—');

      rerender(<NumeroAnimado valor={Number.POSITIVE_INFINITY} decimales={2} sufijo="°" />);
      expect(container.querySelector('span')?.textContent).toBe('—');
    });

    it('renderiza inmediatamente el valor final con prefers-reduced-motion sin invocar requestAnimationFrame', () => {
      configurarMatchMedia(true);
      const espiaRaf = vi.spyOn(window, 'requestAnimationFrame');

      const { rerender, container } = render(<NumeroAnimado valor={25} sufijo="%" />);
      expect(container.querySelector('span')?.textContent).toBe('25%');

      rerender(<NumeroAnimado valor={92} sufijo="%" />);
      expect(container.querySelector('span')?.textContent).toBe('92%');
      expect(espiaRaf).not.toHaveBeenCalled();
    });
  });

  describe('PestanaDeslizante', () => {
    const opcionesPrueba: ReadonlyArray<OpcionPestanaDeslizante<'uno' | 'dos' | 'tres'>> = [
      { id: 'uno', etiqueta: 'Meteo' },
      { id: 'dos', etiqueta: 'Sistema Solar' },
      { id: 'tres', etiqueta: 'Eventos', ariaLabel: 'Eventos celestes' },
    ];

    it('renderiza roles ARIA correctos y cambia de pestaña activa al hacer clic', () => {
      const onChange = vi.fn();
      const { container } = render(
        <PestanaDeslizante
          opciones={opcionesPrueba}
          valorActivo="uno"
          onChange={onChange}
          ariaLabel="Subpaneles de prueba"
        />
      );

      const lista = screen.getByRole('tablist', { name: 'Subpaneles de prueba' });
      expect(lista).toBeTruthy();
      expect(container.querySelector('[data-pildora-deslizante="true"]')).toBeTruthy();

      const tabUno = screen.getByRole('tab', { name: 'Meteo' });
      const tabDos = screen.getByRole('tab', { name: 'Sistema Solar' });
      const tabTres = screen.getByRole('tab', { name: 'Eventos celestes' });

      expect(tabUno.getAttribute('aria-selected')).toBe('true');
      expect(tabUno.getAttribute('tabindex')).toBe('0');
      expect(tabDos.getAttribute('aria-selected')).toBe('false');
      expect(tabDos.getAttribute('tabindex')).toBe('-1');
      expect(tabTres.getAttribute('aria-selected')).toBe('false');

      fireEvent.click(tabDos);
      expect(onChange).toHaveBeenCalledWith('dos');
    });

    it('soporta navegación por teclado circular (ArrowRight, ArrowLeft, Home, End)', () => {
      const onChange = vi.fn();
      render(
        <PestanaDeslizante
          opciones={opcionesPrueba}
          valorActivo="uno"
          onChange={onChange}
          ariaLabel="Navegación teclado"
        />
      );

      const tabUno = screen.getByRole('tab', { name: 'Meteo' });
      fireEvent.keyDown(tabUno, { key: 'ArrowRight' });
      expect(onChange).toHaveBeenLastCalledWith('dos');

      fireEvent.keyDown(tabUno, { key: 'ArrowLeft' });
      expect(onChange).toHaveBeenLastCalledWith('tres');

      fireEvent.keyDown(tabUno, { key: 'End' });
      expect(onChange).toHaveBeenLastCalledWith('tres');

      const tabTres = screen.getByRole('tab', { name: 'Eventos celestes' });
      fireEvent.keyDown(tabTres, { key: 'Home' });
      expect(onChange).toHaveBeenLastCalledWith('uno');
    });
  });

  describe('TarjetaSpotlight', () => {
    it('renderiza la etiqueta semántica indicada y aplica clases de spotlight y haz de borde', () => {
      const { container } = render(
        <TarjetaSpotlight
          como="section"
          aria-label="Tarjeta destacada"
          conHazBorde
          className="rounded-2xl p-4"
        >
          <span>Contenido</span>
        </TarjetaSpotlight>
      );

      const seccion = container.querySelector('section');
      expect(seccion).toBeTruthy();
      expect(seccion?.getAttribute('aria-label')).toBe('Tarjeta destacada');
      expect(seccion?.className).toContain('tarjeta-spotlight');
      expect(seccion?.className).toContain('haz-borde-activo');
      expect(seccion?.getAttribute('data-spotlight')).toBe('activo');
    });

    it('actualiza --spotlight-x y --spotlight-y en onPointerMove de ratón sin errores y respeta desactivarSpotlight', () => {
      const { container, rerender } = render(
        <TarjetaSpotlight className="rounded-xl">
          <span>Interactiva</span>
        </TarjetaSpotlight>
      );

      const tarjeta = container.firstElementChild as HTMLElement;
      vi.spyOn(tarjeta, 'getBoundingClientRect').mockReturnValue({
        left: 10,
        top: 20,
        width: 200,
        height: 100,
        right: 210,
        bottom: 120,
        x: 10,
        y: 20,
        toJSON: () => ({}),
      });

      fireEvent.pointerMove(tarjeta, { pointerType: 'mouse', clientX: 60, clientY: 70 });
      expect(tarjeta.style.getPropertyValue('--spotlight-x')).toBe('50px');
      expect(tarjeta.style.getPropertyValue('--spotlight-y')).toBe('50px');

      // En táctil no debe modificar coordenadas
      fireEvent.pointerMove(tarjeta, { pointerType: 'touch', clientX: 100, clientY: 100 });
      expect(tarjeta.style.getPropertyValue('--spotlight-x')).toBe('50px');

      rerender(
        <TarjetaSpotlight desactivarSpotlight className="rounded-xl">
          <span>Informativa</span>
        </TarjetaSpotlight>
      );
      expect(container.firstElementChild?.getAttribute('data-spotlight')).toBe('inactivo');
    });
  });
});

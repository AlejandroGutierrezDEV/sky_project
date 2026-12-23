// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { obtenerTerminoGlosario } from '../../../data/glosarioAstronomico';
import { AyudaGlosario } from '../AyudaGlosario';

afterEach(() => {
  cleanup();
});

describe('AyudaGlosario', () => {
  it('devuelve null sin lanzar errores cuando terminoId no existe en el glosario SSOT', () => {
    const { container } = render(<AyudaGlosario terminoId="termino-inexistente-xyz" />);
    expect(container.firstChild).toBeNull();

    const { container: contenedorVacio } = render(<AyudaGlosario terminoId="   " />);
    expect(contenedorVacio.firstChild).toBeNull();
  });

  it('abre y cierra la micro-ayuda al pulsar el botón ?, mostrando resumenSimple y comoTeAfectaHoy', () => {
    const termino = obtenerTerminoGlosario('regla-npf-500');
    expect(termino).toBeDefined();
    if (!termino) return;

    const onAbrirDiccionario = vi.fn();

    render(
      <AyudaGlosario
        terminoId="regla-npf-500"
        alineacion="inicio"
        onAbrirDiccionario={onAbrirDiccionario}
      />
    );

    const boton = screen.getByRole('button', { name: `Ayuda sobre ${termino.termino}` });
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(boton.closest('.no-imprimir')).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();

    // Abrir ayuda
    fireEvent.click(boton);
    expect(boton.getAttribute('aria-expanded')).toBe('true');

    const dialogo = screen.getByRole('dialog');
    expect(dialogo.getAttribute('aria-modal')).toBe('false');
    expect(boton.getAttribute('aria-controls')).toBe(dialogo.id);
    expect(screen.getByText(termino.resumenSimple)).toBeTruthy();
    expect(screen.getByText('¿En qué te afecta hoy?')).toBeTruthy();
    expect(screen.getByText(termino.comoTeAfectaHoy)).toBeTruthy();

    // Acción opcional para ir al diccionario
    const botonDiccionario = screen.getByRole('button', { name: 'Ver en el diccionario' });
    fireEvent.click(botonDiccionario);
    expect(onAbrirDiccionario).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(boton.getAttribute('aria-expanded')).toBe('false');
  });

  it('cierra con Escape sin propagar el evento a un contenedor padre ni a listeners de documento', () => {
    const onEscapePadreReact = vi.fn();
    const onEscapeDocumentoBurbuja = vi.fn();
    document.addEventListener('keydown', onEscapeDocumentoBurbuja);

    try {
      render(
        <div
          onKeyDown={(evento) => {
            if (evento.key === 'Escape') {
              onEscapePadreReact();
            }
          }}
        >
          <AyudaGlosario terminoId="culminacion" />
        </div>
      );

      const boton = screen.getByRole('button', { name: /Ayuda sobre Culminación/i });
      fireEvent.click(boton);
      expect(screen.getByRole('dialog')).toBeTruthy();

      fireEvent.keyDown(boton, { key: 'Escape' });

      expect(screen.queryByRole('dialog')).toBeNull();
      expect(boton.getAttribute('aria-expanded')).toBe('false');
      expect(onEscapePadreReact).not.toHaveBeenCalled();
      expect(onEscapeDocumentoBurbuja).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onEscapeDocumentoBurbuja);
    }
  });

  it('cierra la micro-ayuda al hacer pointerdown fuera y la mantiene abierta al pulsar dentro', () => {
    render(
      <div>
        <button type="button">Exterior</button>
        <AyudaGlosario terminoId="escala-bortle" />
      </div>
    );

    const botonAyuda = screen.getByRole('button', { name: /Ayuda sobre Escala Bortle/i });
    fireEvent.click(botonAyuda);

    const dialogo = screen.getByRole('dialog');
    fireEvent.pointerDown(dialogo);
    expect(screen.getByRole('dialog')).toBeTruthy();

    const botonExterior = screen.getByRole('button', { name: 'Exterior' });
    fireEvent.pointerDown(botonExterior);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(botonAyuda.getAttribute('aria-expanded')).toBe('false');
  });
});

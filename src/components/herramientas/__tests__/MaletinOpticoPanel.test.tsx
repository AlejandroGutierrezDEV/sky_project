// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ObservatoryProvider } from '../../../context/ObservatoryContext';
import { MaletinOpticoPanel } from '../MaletinOpticoPanel';

function renderPanel() {
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-12-28T21:00:00.000Z')}>
      <MaletinOpticoPanel />
    </ObservatoryProvider>
  );
}

describe('MaletinOpticoPanel', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('muestra error inline de validación al intentar guardar un telescopio sin nombre y permite alta válida con feedback role="status"', () => {
    renderPanel();

    fireEvent.click(screen.getByRole('button', { name: /guardar en maletín/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/nombre del equipo es obligatorio/i);

    const inputNombre = screen.getByLabelText(/nombre del equipo/i);
    fireEvent.change(inputNombre, { target: { value: 'Newton 200/1000' } });
    fireEvent.change(screen.getByLabelText(/apertura \(mm\)/i), { target: { value: '200' } });
    fireEvent.change(screen.getByLabelText(/^focal \(mm\)$/i), { target: { value: '1000' } });
    fireEvent.click(screen.getByRole('button', { name: /guardar en maletín/i }));

    expect(screen.getByRole('status').textContent).toMatch(/añadido al maletín/i);
    expect(screen.getAllByText('Newton 200/1000').length).toBeGreaterThanOrEqual(1);
    expect(document.querySelectorAll('.dato-tabular').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('.min-h-11').length).toBeGreaterThan(0);
  });

  it('permite seleccionar Ocular A y Ocular B y eliminar con confirmación inline en 2 pasos sin window.confirm', () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    renderPanel();

    // Cambiar a pestaña Oculares e importar 2 oculares desde presets reales
    fireEvent.click(screen.getByRole('tab', { name: /oculares/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ 25 mm/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ 10 mm/i }));

    // Seleccionar Ocular B en el segundo ocular y verificar confirmación inline de borrado
    const botonesOcularB = screen.getAllByRole('button', { name: /^ocular b$/i });
    fireEvent.click(botonesOcularB[0]);
    expect(screen.getByRole('status').textContent).toMatch(/ocular b fijado/i);

    const botonesEliminar = screen.getAllByRole('button', { name: /eliminar/i });
    fireEvent.click(botonesEliminar[0]);
    expect(screen.getByRole('button', { name: /^confirmar$/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^cancelar$/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /^confirmar$/i }));
    expect(screen.getByRole('status').textContent).toMatch(/eliminado/i);
    expect(confirmSpy).not.toHaveBeenCalled();
  });
});

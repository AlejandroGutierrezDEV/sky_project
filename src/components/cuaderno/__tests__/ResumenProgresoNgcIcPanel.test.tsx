// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcularResumenProgresoNgcIc } from '../../../utils/astronomia/progresoNgcIc';
import { ResumenProgresoNgcIcPanel } from '../ResumenProgresoNgcIcPanel';

describe('ResumenProgresoNgcIcPanel — variantes barra y detalle', () => {
  afterEach(() => {
    cleanup();
  });

  it('renderiza la variante barra con progreso tabular, barra accesible y callbacks de filtro', () => {
    const resumen = calcularResumenProgresoNgcIc(
      [
        { astroId: 'NGC 7000', nombreAstro: 'NGC 7000 · Nebulosa Norteamérica' },
        { astroId: 'IC 434', nombreAstro: 'IC 434 · Nebulosa Cabeza de Caballo' },
      ],
      '2026-10-25'
    );
    const onEstado = vi.fn();
    const onPrefijo = vi.fn();
    const onConstelacion = vi.fn();
    const onBusqueda = vi.fn();
    const onLimpiar = vi.fn();

    render(
      <ResumenProgresoNgcIcPanel
        resumen={resumen}
        tema="oscuro"
        variante="barra"
        filtroEstado="todos"
        onCambiarFiltroEstado={onEstado}
        filtroPrefijo="todos"
        onCambiarFiltroPrefijo={onPrefijo}
        filtroConstelacion=""
        onCambiarFiltroConstelacion={onConstelacion}
        textoBusqueda=""
        onCambiarTextoBusqueda={onBusqueda}
        onLimpiarFiltros={onLimpiar}
        hayFiltrosActivos
      />
    );

    const contador = screen.getByText(`2/${resumen.totalCatalogo}`);
    expect(contador.className).toContain('dato-tabular');

    const barra = screen.getByRole('progressbar', {
      name: /Progreso total del catálogo NGC e IC/i,
    });
    expect(barra.getAttribute('aria-valuenow')).toBe(String(resumen.porcentajeTotal));

    fireEvent.click(screen.getByRole('button', { name: 'Observados' }));
    expect(onEstado).toHaveBeenCalledWith('observados');

    fireEvent.click(screen.getByRole('button', { name: 'IC' }));
    expect(onPrefijo).toHaveBeenCalledWith('IC');

    fireEvent.change(screen.getByLabelText(/Buscar en el catálogo NGC e IC/i), {
      target: { value: 'Roseta' },
    });
    expect(onBusqueda).toHaveBeenCalledWith('Roseta');

    fireEvent.change(screen.getByLabelText(/Filtrar por constelación/i), {
      target: { value: 'CYG' },
    });
    expect(onConstelacion).toHaveBeenCalledWith('CYG');

    const btnLimpiar = screen.getByRole('button', { name: /Limpiar/i });
    expect(btnLimpiar.className).toContain('min-h-11');
    fireEvent.click(btnLimpiar);
    expect(onLimpiar).toHaveBeenCalledTimes(1);
  });

  it('renderiza la variante detalle con desglose por prefijo/tipo y constelaciones desplegables accesibles en modo rojo', () => {
    const resumen = calcularResumenProgresoNgcIc(
      [{ astroId: 'NGC 7000', nombreAstro: 'NGC 7000 · Nebulosa Norteamérica' }],
      '2026-10-25'
    );

    render(
      <ResumenProgresoNgcIcPanel resumen={resumen} tema="rojo" variante="detalle" />
    );

    expect(screen.getByText(`Progreso NGC/IC (/${resumen.totalCatalogo})`)).toBeTruthy();
    expect(screen.getByText(`1/${resumen.totalCatalogo}`)).toBeTruthy();
    expect(screen.getByText('Catálogo NGC')).toBeTruthy();
    expect(screen.getByText('Catálogo IC')).toBeTruthy();
    expect(screen.getByText('Nebulosa de emisión')).toBeTruthy();

    const botonConstelaciones = screen.getByRole('button', {
      name: /Avance por constelación/i,
    });
    expect(botonConstelaciones.getAttribute('aria-expanded')).toBe('false');
    expect(botonConstelaciones.className).toContain('min-h-11');
    expect(screen.queryByRole('list', { name: /Progreso NGC\/IC por constelación/i })).toBeNull();

    fireEvent.click(botonConstelaciones);
    expect(botonConstelaciones.getAttribute('aria-expanded')).toBe('true');
    const lista = screen.getByRole('list', { name: /Progreso NGC\/IC por constelación/i });
    expect(lista.children.length).toBe(resumen.porConstelacion.length);
  });
});

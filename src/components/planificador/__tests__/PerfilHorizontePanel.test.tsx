// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { IdPresetHorizonte, PerfilHorizonteLocal } from '../../../types/astronomy';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  SECTORES_HORIZONTE_CARDINALES,
  actualizarSectorHorizonte,
  construirPerfilDesdePreset,
  resumirPerfilHorizonte,
  rotarPerfilHorizonte,
} from '../../../utils/astronomia/perfilHorizonte';
import { PerfilHorizontePanel } from '../PerfilHorizontePanel';

describe('PerfilHorizontePanel', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renderiza los 5 presets, la vista polar SVG, los 8 sliders con useId/min-h-11 y métricas tabulares', () => {
    const perfil = construirPerfilDesdePreset('urbano_balcon');
    const resumen = resumirPerfilHorizonte(perfil);

    const { container } = render(
      <PerfilHorizontePanel
        perfilHorizonte={perfil}
        resumenPerfilHorizonte={resumen}
        tema="oscuro"
        onAplicarPreset={vi.fn()}
        onActualizarSector={vi.fn()}
        onRotarPerfil={vi.fn()}
        onRestablecer={vi.fn()}
      />
    );

    // 5 chips de preset con min-h-11
    for (const etiqueta of [
      'Despejado',
      'Campo abierto',
      'Balcón urbano',
      'Azotea',
      'Montaña',
    ]) {
      const boton = screen.getByRole('button', { name: etiqueta });
      expect(boton.className).toContain('min-h-11');
    }
    expect(screen.getByRole('button', { name: 'Balcón urbano' }).getAttribute('aria-pressed')).toBe(
      'true'
    );

    // Vista polar SVG accesible
    const polarSvg = screen.getByRole('img', { name: /Vista polar del horizonte local/i });
    expect(polarSvg).toBeTruthy();
    expect(polarSvg.getAttribute('aria-label')).toContain('obstruido');

    // 8 sliders vinculados mediante htmlFor/id (useId) con min-h-11
    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(SECTORES_HORIZONTE_CARDINALES.length);
    for (const slider of sliders) {
      expect(slider.className).toContain('min-h-11');
      const id = slider.getAttribute('id');
      expect(id).toBeTruthy();
      const label = container.querySelector(`label[for="${id}"]`);
      expect(label).not.toBeNull();
    }

    // Lecturas tabulares presentes
    expect(container.querySelectorAll('.dato-tabular').length).toBeGreaterThanOrEqual(3);
  });

  it('dispara callbacks al elegir preset, rotar ±45°, ajustar slider y restablecer 0° mostrando aviso inline role="status"', () => {
    let perfilActual: PerfilHorizonteLocal = PERFIL_HORIZONTE_DESPEJADO;
    const onAplicarPreset = vi.fn((id: Exclude<IdPresetHorizonte, 'personalizado'>) => {
      perfilActual = construirPerfilDesdePreset(id);
    });
    const onRotarPerfil = vi.fn((delta: number) => {
      perfilActual = rotarPerfilHorizonte(perfilActual, delta);
    });
    const onActualizarSector = vi.fn((az: number, alt: number) => {
      perfilActual = actualizarSectorHorizonte(perfilActual, az, alt);
    });
    const onRestablecer = vi.fn(() => {
      perfilActual = PERFIL_HORIZONTE_DESPEJADO;
    });

    const { rerender } = render(
      <PerfilHorizontePanel
        perfilHorizonte={perfilActual}
        resumenPerfilHorizonte={resumirPerfilHorizonte(perfilActual)}
        tema="oscuro"
        onAplicarPreset={onAplicarPreset}
        onActualizarSector={onActualizarSector}
        onRotarPerfil={onRotarPerfil}
        onRestablecer={onRestablecer}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Montaña' }));
    expect(onAplicarPreset).toHaveBeenCalledWith('montana_valle');
    expect(screen.getByRole('status').textContent).toContain('Montaña');

    rerender(
      <PerfilHorizontePanel
        perfilHorizonte={perfilActual}
        resumenPerfilHorizonte={resumirPerfilHorizonte(perfilActual)}
        tema="oscuro"
        onAplicarPreset={onAplicarPreset}
        onActualizarSector={onActualizarSector}
        onRotarPerfil={onRotarPerfil}
        onRestablecer={onRestablecer}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Girar −45°/i }));
    expect(onRotarPerfil).toHaveBeenCalledWith(-45);
    expect(screen.getByRole('status').textContent).toContain('−45°');

    fireEvent.click(screen.getByRole('button', { name: /Girar \+45°/i }));
    expect(onRotarPerfil).toHaveBeenCalledWith(45);
    expect(screen.getByRole('status').textContent).toContain('+45°');

    const sliderNorte = screen.getByLabelText(/Norte · 0°/i);
    fireEvent.change(sliderNorte, { target: { value: '50' } });
    expect(onActualizarSector).toHaveBeenCalledWith(0, 50);

    fireEvent.click(screen.getByRole('button', { name: /Restablecer 0°/i }));
    expect(onRestablecer).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toContain('0°');
  });

  it('sella correctamente la vista polar SVG y controles en modo Filtro Rojo sin píxeles blancos ni azules', () => {
    const perfil = construirPerfilDesdePreset('azotea_edificios');
    const { container } = render(
      <PerfilHorizontePanel
        perfilHorizonte={perfil}
        resumenPerfilHorizonte={resumirPerfilHorizonte(perfil)}
        tema="rojo"
        onAplicarPreset={vi.fn()}
        onActualizarSector={vi.fn()}
        onRotarPerfil={vi.fn()}
        onRestablecer={vi.fn()}
      />
    );

    const svg = container.querySelector('[data-vista-polar-horizonte="svg"]');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('style')).toContain('rgb(0, 0, 0)');
    const contorno = container.querySelector('[data-contorno-polar="true"]');
    expect(contorno?.getAttribute('stroke')).toBe('#ef4444');
  });
});

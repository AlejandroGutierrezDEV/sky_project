// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CondicionesMeteo } from '../../types/astronomy';
import { formatearEtiquetaHoraCompacta } from '../../utils/formatoCieloUi';
import { WeatherPanel } from '../WeatherPanel';

const METEO_CRUCE_MEDIANOCHE: CondicionesMeteo = {
  horaPronostico: '18:00',
  nubesTotal: 15,
  nubesBajas: 5,
  nubesMedias: 10,
  nubesAltas: 15,
  humedad: 58,
  vientoKmh: 12,
  temperatura: 14,
  veredicto: 'Excelente',
  esCache: false,
  proximasHoras: [
    { fechaISO: '2026-12-30T17:00:00.000Z', horaLocal: '18:00', nubesTotal: 15, vientoKmh: 12, veredicto: 'Excelente', esNoche: false },
    { fechaISO: '2026-12-30T18:00:00.000Z', horaLocal: '19:00', nubesTotal: 20, vientoKmh: 11, veredicto: 'Excelente', esNoche: true },
    { fechaISO: '2026-12-30T19:00:00.000Z', horaLocal: '20:00', nubesTotal: 25, vientoKmh: 10, veredicto: 'Excelente', esNoche: true },
    { fechaISO: '2026-12-30T20:00:00.000Z', horaLocal: '21:00', nubesTotal: 35, vientoKmh: 14, veredicto: 'Aceptable', esNoche: true },
    { fechaISO: '2026-12-30T21:00:00.000Z', horaLocal: '22:00', nubesTotal: 40, vientoKmh: 16, veredicto: 'Aceptable', esNoche: true },
    { fechaISO: '2026-12-30T22:00:00.000Z', horaLocal: '23:00', nubesTotal: 10, vientoKmh: 9, veredicto: 'Excelente', esNoche: true },
    { fechaISO: '2026-12-30T23:00:00.000Z', horaLocal: '00:00', nubesTotal: 5, vientoKmh: 8, veredicto: 'Excelente', esNoche: true },
    { fechaISO: '2026-12-31T00:00:00.000Z', horaLocal: '01:00', nubesTotal: 8, vientoKmh: 7, veredicto: 'Excelente', esNoche: true },
    { fechaISO: '2026-12-31T01:00:00.000Z', horaLocal: '02:00', nubesTotal: 12, vientoKmh: 8, veredicto: 'Excelente', esNoche: true },
    { fechaISO: '2026-12-31T02:00:00.000Z', horaLocal: '03:00', nubesTotal: 65, vientoKmh: 22, veredicto: 'Desfavorable', esNoche: true },
    { fechaISO: '2026-12-31T03:00:00.000Z', horaLocal: '04:00', nubesTotal: 75, vientoKmh: 25, veredicto: 'Desfavorable', esNoche: true },
    { fechaISO: '2026-12-31T04:00:00.000Z', horaLocal: '05:00', nubesTotal: 20, vientoKmh: 10, veredicto: 'Excelente', esNoche: true },
  ],
};

describe('Componente WeatherPanel y formato compacto de 12 h', () => {
  afterEach(() => {
    cleanup();
  });

  it('formatea etiquetas horarias compactas con ceros a la izquierda y fallback seguro', () => {
    expect(formatearEtiquetaHoraCompacta('12:00')).toBe('12h');
    expect(formatearEtiquetaHoraCompacta('00:00')).toBe('00h');
    expect(formatearEtiquetaHoraCompacta('9:00')).toBe('09h');
    expect(formatearEtiquetaHoraCompacta('23:00')).toBe('23h');
    expect(formatearEtiquetaHoraCompacta('  5:00  ')).toBe('05h');
    expect(formatearEtiquetaHoraCompacta('')).toBe('--');
    expect(formatearEtiquetaHoraCompacta('   ')).toBe('--');
    expect(formatearEtiquetaHoraCompacta('--:--')).toBe('--:--');
    expect(formatearEtiquetaHoraCompacta('25:00')).toBe('25:00');
  });

  it('renderiza las 12 cápsulas con etiquetas compactas (18h..05h), aria-label completo, scroll táctil y salto de hora', () => {
    const onSeleccionarHora = vi.fn();

    const { container } = render(
      <WeatherPanel
        meteo={METEO_CRUCE_MEDIANOCHE}
        cargando={false}
        aviso={null}
        tema="oscuro"
        claseTarjeta="superficie-elevada"
        onSeleccionarHora={onSeleccionarHora}
      />
    );

    const contenedorScroll = container.querySelector('.scroll-horizontal-tactil');
    expect(contenedorScroll).toBeTruthy();

    const botonesFranja = screen.getAllByRole('button', { name: /Ver cielo a las/i });
    expect(botonesFranja).toHaveLength(12);

    expect(screen.getByText('18h')).toBeTruthy();
    expect(screen.getByText('00h')).toBeTruthy();
    expect(screen.getByText('05h')).toBeTruthy();

    for (const boton of botonesFranja) {
      expect(boton.className).toContain('min-w-[44px]');
      expect(boton.className).toContain('min-h-11');
      expect(boton.className).toContain('focus-visible:ring-2');
    }

    const botonMedianoche = screen.getByRole('button', {
      name: 'Ver cielo a las 00:00, claridad 95%, Excelente, noche',
    });
    expect(botonMedianoche.getAttribute('title')).toContain('00:00');
    fireEvent.click(botonMedianoche);

    expect(onSeleccionarHora).toHaveBeenCalledTimes(1);
    const fechaSeleccionada = onSeleccionarHora.mock.calls[0]?.[0] as Date;
    expect(fechaSeleccionada.toISOString()).toBe('2026-12-30T23:00:00.000Z');
  });

  it('sella las cápsulas y el foco en espectro rojo puro cuando tema="rojo"', () => {
    const { container } = render(
      <WeatherPanel
        meteo={METEO_CRUCE_MEDIANOCHE}
        cargando={false}
        aviso={null}
        tema="rojo"
        claseTarjeta="superficie-elevada"
        onSeleccionarHora={vi.fn()}
      />
    );

    expect(container.innerHTML).not.toMatch(
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|teal-|emerald-|green-|amber-|yellow-|slate-)/
    );
  });
});

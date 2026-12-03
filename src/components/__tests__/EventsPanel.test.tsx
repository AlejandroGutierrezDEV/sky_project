// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventsPanel } from '../EventsPanel';
import type { EventoCeleste, TemaVisual } from '../../types/astronomy';

const EVENTOS_PRUEBA: EventoCeleste[] = [
  {
    id: 'lluvia-perseidas-2026',
    titulo: 'Perseidas',
    tipo: 'lluvia',
    lluviaId: 'perseidas',
    fechaPico: new Date('2026-08-12T21:30:00Z'),
    diasRestantes: 2,
    resumen: 'Máximo ~100 meteoros/h',
    detalle: 'Radiante: Const. Perseo',
    iluminacionLunarPico: 12,
    interferenciaLunar: 'favorable',
  },
  {
    id: 'lluvia-orionidas-2026',
    titulo: 'Oriónidas',
    tipo: 'lluvia',
    lluviaId: 'orionidas',
    fechaPico: new Date('2026-10-21T21:30:00Z'),
    diasRestantes: 15,
    resumen: 'Máximo ~20 meteoros/h',
    detalle: 'Radiante: Const. Orión',
    iluminacionLunarPico: 48,
    interferenciaLunar: 'moderada',
  },
  {
    id: 'lluvia-geminidas-2026',
    titulo: 'Gemínidas',
    tipo: 'lluvia',
    lluviaId: 'geminidas',
    fechaPico: new Date('2026-12-14T22:30:00Z'),
    diasRestantes: 30,
    resumen: 'Máximo ~120 meteoros/h',
    detalle: 'Radiante: Const. Géminis',
    iluminacionLunarPico: 88,
    interferenciaLunar: 'desfavorable',
  },
  {
    id: 'eclipse-lunar-2026',
    titulo: 'Eclipse Lunar Total',
    tipo: 'eclipse',
    fechaPico: new Date('2026-08-28T04:12:00Z'),
    diasRestantes: 18,
    resumen: 'Oscurecimiento: 93%',
    detalle: 'Visible desde tu ubicación (Luna a 24.5° en el máximo)',
  },
];

describe('EventsPanel — insignia de iluminación e interferencia lunar', () => {
  afterEach(() => {
    cleanup();
  });

  it.each<TemaVisual>(['oscuro', 'claro', 'rojo'])(
    'renderiza las insignias lunares en lluvias de estrellas bajo el tema "%s" sin mostrarla en eclipses',
    (tema) => {
      render(
        <EventsPanel
          eventos={EVENTOS_PRUEBA}
          tema={tema}
          claseTarjeta=""
          timezone="Europe/Madrid"
          onSeleccionarFecha={vi.fn()}
          onContarMeteoros={vi.fn()}
        />
      );

      const insigniaFavorable = screen.getByText('Luna 12% · Favorable');
      const insigniaModerada = screen.getByText('Luna 48% · Moderada');
      const insigniaBrillante = screen.getByText('Luna 88% · Brillante');

      expect(insigniaFavorable).toBeTruthy();
      expect(insigniaModerada).toBeTruthy();
      expect(insigniaBrillante).toBeTruthy();

      // Solo deben existir 3 insignias lunares (una por lluvia, ninguna en el eclipse)
      const todasLasInsignias = screen.getAllByText(/^Luna \d+%/);
      expect(todasLasInsignias).toHaveLength(3);

      // En modo Filtro Rojo, solo clases del espectro rojo (sin blanco, verde, ámbar, azul ni cian)
      if (tema === 'rojo') {
        for (const insignia of todasLasInsignias) {
          const clases = insignia.className;
          expect(clases).toContain('red-');
          expect(clases).not.toMatch(/white|emerald|green|amber|yellow|sky|blue|cyan|rose/);
        }
      }
    }
  );
});

// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
  },
}));

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  Haptics: { impact: vi.fn(async () => undefined) },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider } from '../../../context/ObservatoryContext';
import { CATALOGO_NGC_IC_CURADO } from '../../../data/ngcIcCurado';
import { CLAVE_CUADERNO_OBSERVACION } from '../../../hooks/useCuadernoObservacion';
import type { RegistroObservacion } from '../../../types/astronomy';
import { CuadernoObservacionModal } from '../../CuadernoObservacionModal';
import { PanelAnaliticaCuaderno } from '../PanelAnaliticaCuaderno';

const FECHA_NOCHE_PRUEBA = new Date('2026-12-30T22:30:00.000Z');

const REGISTROS_PRUEBA: RegistroObservacion[] = [
  {
    id: 'an-1',
    astroId: 'M42',
    nombreAstro: 'M42 · Nebulosa de Orión',
    categoriaAstro: 'messier',
    fechaIso: '2026-12-28T22:15:00.000Z',
    claveDiaCivil: '2026-12-28',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.42,
    longitud: -3.7,
    bortle: 4,
    seeing: 4,
    equipoUsado: 'Prismáticos 10×50',
    notas: 'Trapecio nítido',
  },
  {
    id: 'an-2',
    astroId: 'M31',
    nombreAstro: 'M31 · Galaxia de Andrómeda',
    categoriaAstro: 'messier',
    fechaIso: '2026-12-29T21:45:00.000Z',
    claveDiaCivil: '2026-12-29',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.42,
    longitud: -3.7,
    bortle: 4,
    seeing: 5,
    equipoUsado: 'Dobson 200/1200',
    notas: 'Núcleo brillante y M32 visible',
  },
  {
    id: 'an-3',
    astroId: 'NGC 869',
    nombreAstro: 'NGC 869 · Doble Cúmulo de Perseo',
    categoriaAstro: 'estrella',
    fechaIso: '2026-12-30T21:10:00.000Z',
    claveDiaCivil: '2026-12-30',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.42,
    longitud: -3.7,
    bortle: 4,
    seeing: 3,
    equipoUsado: 'Dobson 200/1200',
    notas: 'Campo estelar muy rico',
  },
];

describe('PanelAnaliticaCuaderno', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  it('muestra estados vacíos claros, aviso a simple vista y cuentas reales del atlas (88 / 110 / catálogo NGC-IC)', () => {
    render(
      <ObservatoryProvider fechaInicial={FECHA_NOCHE_PRUEBA}>
        <PanelAnaliticaCuaderno
          registros={[]}
          alCerrarModal={vi.fn()}
          alFiltrarBitacora={vi.fn()}
          alPrepararRegistro={vi.fn()}
        />
      </ObservatoryProvider>
    );

    expect(
      screen.getByText(/Registra al menos 2 noches con seeing \(1–5\) para ver la evolución histórica/i)
    ).toBeTruthy();
    expect(
      screen.getByText(/Aún no hay observaciones registradas para analizar el reparto por equipo/i)
    ).toBeTruthy();
    expect(
      screen.getByText(/Evaluando a simple vista \(sin telescopio activo\)/i)
    ).toBeTruthy();

    expect(screen.getByText(/Atlas de 88 constelaciones/i)).toBeTruthy();
    expect(
      screen.getByText(
        new RegExp(`Messier 0/110\\s*·\\s*NGC/IC 0/${CATALOGO_NGC_IC_CURADO.length}`)
      )
    ).toBeTruthy();

    const seccionAtlas = screen.getByLabelText('Atlas unificado de 88 constelaciones');
    const filasConstelacion = within(seccionAtlas).getAllByRole('listitem');
    expect(filasConstelacion).toHaveLength(88);
  }, 15_000);

  it('renderiza gráfica SVG de seeing, barras de equipo, interacción del mapa de calor, filtros sin tildes del atlas y puente a Planificar', () => {
    const alCerrarModal = vi.fn();
    const alFiltrarBitacora = vi.fn();
    const alPrepararRegistro = vi.fn();

    const { container } = render(
      <ObservatoryProvider fechaInicial={FECHA_NOCHE_PRUEBA}>
        <PanelAnaliticaCuaderno
          registros={REGISTROS_PRUEBA}
          alCerrarModal={alCerrarModal}
          alFiltrarBitacora={alFiltrarBitacora}
          alPrepararRegistro={alPrepararRegistro}
        />
      </ObservatoryProvider>
    );

    // Gráfica de seeing (>= 2 noches) y equipos
    expect(
      screen.getByRole('img', { name: /Gráfica de evolución histórica de seeing en 3 noches/i })
    ).toBeTruthy();
    expect(screen.getByText('Dobson 200/1200')).toBeTruthy();
    expect(screen.getByText('Prismáticos 10×50')).toBeTruthy();

    // Selección táctil/teclado de una celda del mapa de calor actualiza aria-live="polite"
    const celdaDia29 = container.querySelector('[data-clave-dia="2026-12-29"]');
    expect(celdaDia29).not.toBeNull();
    if (celdaDia29) {
      fireEvent.click(celdaDia29);
    }
    const detalleMapa = container.querySelector('[data-mapa-calor-detalle="true"]');
    expect(detalleMapa?.getAttribute('aria-live')).toBe('polite');
    expect(detalleMapa?.textContent).toContain('2026-12-29');
    expect(detalleMapa?.textContent).toContain('1 observación');
    expect(detalleMapa?.textContent).toContain('5.00/5');

    // Filtro y búsqueda sin tildes en el Atlas
    const inputBusqueda = screen.getByLabelText('Buscar constelación en el atlas');
    fireEvent.change(inputBusqueda, { target: { value: 'orion' } });

    const seccionAtlas = screen.getByLabelText('Atlas unificado de 88 constelaciones');
    expect(within(seccionAtlas).getByText('Orión')).toBeTruthy();
    expect(within(seccionAtlas).getAllByRole('listitem')).toHaveLength(1);

    // Desplegar Orión y pulsar "Filtrar en Bitácora"
    const botonOrion = within(seccionAtlas).getByRole('button', { name: /ORI.*Orión/i });
    fireEvent.click(botonOrion);
    fireEvent.click(within(seccionAtlas).getByRole('button', { name: 'Filtrar en Bitácora' }));
    expect(alFiltrarBitacora).toHaveBeenCalledWith('Orión');

    // Estado vacío del buscador y botón "Mostrar todas"
    fireEvent.change(inputBusqueda, { target: { value: 'constelacion-inexistente-xyz' } });
    const botonMostrarTodas = within(seccionAtlas).getByRole('button', { name: 'Mostrar todas' });
    fireEvent.click(botonMostrarTodas);
    expect(within(seccionAtlas).getAllByRole('listitem')).toHaveLength(88);

    // Acción Planificar sobre sugerencia diaria muestra aviso role="status"
    const seccionSugerencias = screen.getByLabelText('¿Qué me falta observar hoy?');
    const botonesPlanificar = within(seccionSugerencias).queryAllByRole('button', {
      name: /^Planificar /i,
    });
    expect(botonesPlanificar.length).toBeGreaterThan(0);
    fireEvent.click(botonesPlanificar[0]);

    const avisoPlan = within(seccionSugerencias).getByRole('status');
    expect(avisoPlan.textContent).toMatch(/añadido|plan/i);

    // Acción Anotar llama a alPrepararRegistro
    const botonesAnotar = within(seccionSugerencias).queryAllByRole('button', {
      name: /^Anotar /i,
    });
    fireEvent.click(botonesAnotar[0]);
    expect(alPrepararRegistro).toHaveBeenCalledTimes(1);

    // Todos los botones del panel preservan área táctil min-h-11
    const panel = container.querySelector('[data-panel-analitica-cuaderno="true"]');
    const botonesPanel = panel ? Array.from(panel.querySelectorAll('button')) : [];
    expect(botonesPanel.length).toBeGreaterThan(0);
    for (const boton of botonesPanel) {
      expect(boton.className).toContain('min-h-11');
    }
  }, 15_000);

  it('se monta en CuadernoObservacionModal solo al activar la pestaña Analítica y enlaza Anotar con la Bitácora', () => {
    window.localStorage.setItem(CLAVE_CUADERNO_OBSERVACION, JSON.stringify(REGISTROS_PRUEBA));

    const { container } = render(
      <ObservatoryProvider fechaInicial={FECHA_NOCHE_PRUEBA}>
        <CuadernoObservacionModal embebido />
      </ObservatoryProvider>
    );

    // Por defecto arranca en Bitácora sin montar PanelAnaliticaCuaderno
    expect(container.querySelector('[data-panel-analitica-cuaderno="true"]')).toBeNull();

    const pestanaAnalitica = screen.getByRole('tab', { name: /Analítica/i });
    fireEvent.click(pestanaAnalitica);
    expect(container.querySelector('[data-panel-analitica-cuaderno="true"]')).not.toBeNull();

    // Pulsar Anotar en una sugerencia vuelve a Bitácora con el objeto preseleccionado
    const seccionSugerencias = screen.getByLabelText('¿Qué me falta observar hoy?');
    const primerAnotar = within(seccionSugerencias).getAllByRole('button', {
      name: /^Anotar /i,
    })[0];
    fireEvent.click(primerAnotar);

    expect(container.querySelector('[data-panel-analitica-cuaderno="true"]')).toBeNull();
    expect(screen.getByRole('tab', { name: /Bitácora/i }).getAttribute('aria-selected')).toBe(
      'true'
    );
  }, 15_000);
});

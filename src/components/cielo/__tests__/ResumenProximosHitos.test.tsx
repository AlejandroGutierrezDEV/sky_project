// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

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

vi.mock('../../../utils/exportarCalendarioIcs', async () => {
  const real = await vi.importActual<typeof import('../../../utils/exportarCalendarioIcs')>(
    '../../../utils/exportarCalendarioIcs'
  );
  return {
    ...real,
    descargarArchivoIcs: vi.fn(() => true),
  };
});

import { ObservatoryProvider, useObservatorio } from '../../../context/ObservatoryContext';
import type {
  EfemerideAnual,
  ResumenProximosHitos as DatosResumenProximosHitos,
} from '../../../types/astronomy';
import { descargarArchivoIcs } from '../../../utils/exportarCalendarioIcs';
import { SeccionCielo } from '../../secciones/SeccionCielo';
import { ResumenProximosHitos } from '../ResumenProximosHitos';

const EFEMERIDE_ECLIPSE_HOY: EfemerideAnual = {
  id: 'eclipse-solar-2026-08-12',
  categoria: 'eclipse_solar',
  titulo: 'Eclipse Solar Total',
  subtitulo: 'Oscurecimiento máximo del 100%',
  claveDiaCivil: '2026-08-12',
  claveMes: '2026-08',
  instanteInicioIsoUtc: '2026-08-12T17:34:00.000Z',
  instantePicoIsoUtc: '2026-08-12T18:29:00.000Z',
  instanteFinIsoUtc: '2026-08-12T19:20:00.000Z',
  horarioLocalTexto: '19:34–21:20 CEST',
  metricaResumen: 'Mag 1.02 · Oscur. 100%',
  astroIdBoveda: 'Sun',
  visibilidadLocal: 'optima',
  altitudPicoDeg: 11.4,
  resumenVisibilidad: 'Visible en máximo a 11.4° sobre el horizonte',
  descripcionDetalle: 'Eclipse solar total visible desde la estación.',
  eclipse: {
    tipo: 'solar_total',
    magnitud: 1.02,
    oscurecimientoPct: 100,
    duracionTotalMin: 106,
    duracionFaseMaximaMin: 2,
    instanteInicioIsoUtc: '2026-08-12T17:34:00.000Z',
    instanteMaximoIsoUtc: '2026-08-12T18:29:00.000Z',
    instanteFinIsoUtc: '2026-08-12T19:20:00.000Z',
    separacionMinimaNorm: 0.01,
    radioOcultadorNorm: 1.03,
    radioPenumbraNorm: 0,
    contactos: [],
    notaSeguridad: 'ISO 12312-2',
  },
};

const EFEMERIDE_LLUVIA_MANANA: EfemerideAnual = {
  id: 'lluvia-perseidas-2026',
  categoria: 'lluvia_meteoros',
  titulo: 'Máximo de Perseidas',
  subtitulo: 'Radiante en Perseo · Condición: luna favorable',
  claveDiaCivil: '2026-08-13',
  claveMes: '2026-08',
  instanteInicioIsoUtc: '2026-08-13T20:00:00.000Z',
  instantePicoIsoUtc: '2026-08-13T21:30:00.000Z',
  instanteFinIsoUtc: '2026-08-14T02:30:00.000Z',
  horarioLocalTexto: '22:00–04:30 CEST',
  metricaResumen: 'THZ 100 · Luna 2%',
  astroIdBoveda: null,
  visibilidadLocal: 'optima',
  altitudPicoDeg: 68.5,
  resumenVisibilidad: 'Radiante hasta 68.5° · luna favorable (Luna 2%)',
  descripcionDetalle: 'Máximo anual de Perseidas.',
};

const EFEMERIDE_OPOSICION_DIAS: EfemerideAnual = {
  id: 'oposicion-saturn-2026-08-26',
  categoria: 'oposicion',
  titulo: 'Oposición de Saturno',
  subtitulo: 'Máximo brillo anual y menor distancia a la Tierra',
  claveDiaCivil: '2026-08-26',
  claveMes: '2026-08',
  instanteInicioIsoUtc: '2026-08-26T22:00:00.000Z',
  instantePicoIsoUtc: '2026-08-26T22:00:00.000Z',
  instanteFinIsoUtc: '2026-08-26T22:00:00.000Z',
  horarioLocalTexto: '00:00 CEST',
  metricaResumen: 'Mag +0.3 · 8.51 UA',
  astroIdBoveda: 'Saturn',
  visibilidadLocal: 'parcial_horizonte',
  altitudPicoDeg: 44.2,
  resumenVisibilidad: 'Visible toda la noche',
  descripcionDetalle: 'Saturno alcanza la oposición.',
};

const RESUMEN_PRUEBA: DatosResumenProximosHitos = {
  claveDiaCivilReferencia: '2026-08-12',
  totalEclipsesVisiblesProximos: 1,
  hitos: [
    {
      efemeride: EFEMERIDE_ECLIPSE_HOY,
      diasHastaHito: 0,
      etiquetaCuentaAtras: 'Hoy',
      esSimulable: true,
    },
    {
      efemeride: EFEMERIDE_LLUVIA_MANANA,
      diasHastaHito: 1,
      etiquetaCuentaAtras: 'Mañana',
      esSimulable: false,
    },
    {
      efemeride: EFEMERIDE_OPOSICION_DIAS,
      diasHastaHito: 14,
      etiquetaCuentaAtras: 'En 14 días',
      esSimulable: false,
    },
  ],
};

function SondaNavegacionCielo() {
  const { seccionActiva, subpanelHerramientas } = useObservatorio();
  return (
    <output data-testid="sonda-nav-hitos">{`${seccionActiva}|${subpanelHerramientas}`}</output>
  );
}

describe('Componente ResumenProximosHitos', () => {
  beforeAll(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => null),
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renderiza las 3 tarjetas con cuentas atrás Hoy/Mañana/En N días, acciones min-h-11 y sin haz perimetral duplicado', () => {
    const onAbrirEfemerides = vi.fn();
    const onVerEnBoveda = vi.fn();

    const { container } = render(
      <ResumenProximosHitos
        resumen={RESUMEN_PRUEBA}
        tema="oscuro"
        zonaHorariaIana="Europe/Madrid"
        nombreObservatorio="Camp de Morvedre"
        onAbrirEfemerides={onAbrirEfemerides}
        onVerEnBoveda={onVerEnBoveda}
      />
    );

    expect(screen.getByRole('heading', { name: 'Próximos hitos celestes' })).toBeTruthy();
    expect(screen.getByText('Eclipse Solar Total')).toBeTruthy();
    expect(screen.getByText('Máximo de Perseidas')).toBeTruthy();
    expect(screen.getByText('Oposición de Saturno')).toBeTruthy();

    expect(screen.getByText('Hoy')).toBeTruthy();
    expect(screen.getByText('Mañana')).toBeTruthy();
    expect(screen.getByText('En 14 días')).toBeTruthy();

    // Categoría breve legible para lluvia de meteoros con descripción completa accesible
    const insigniaMeteoros = screen.getByLabelText('Lluvia de meteoros');
    expect(insigniaMeteoros.textContent).toBe('Meteoros');
    expect(insigniaMeteoros.getAttribute('title')).toBe('Lluvia de meteoros');

    // No debe incluir haz perimetral duplicado (reservado al bloque hero principal)
    expect(container.querySelectorAll('.haz-borde-activo')).toHaveLength(0);

    // Todas las acciones interactivas cumplen área táctil mínima 44×44 px (min-h-11)
    const botones = screen.getAllByRole('button');
    expect(botones.length).toBeGreaterThanOrEqual(8);
    for (const boton of botones) {
      expect(boton.className).toContain('min-h-11');
    }

    // Disposición limpia en 2 filas: acción principal w-full min-w-0, .ics ocupa toda la fila si no hay Bóveda
    const botonSimular = screen.getByRole('button', { name: /Simular eclipse/i });
    expect(botonSimular.className).toContain('w-full');
    expect(botonSimular.className).toContain('min-w-0');

    const botonIcsPerseidas = screen.getByRole('button', {
      name: 'Exportar Máximo de Perseidas a calendario .ics',
    });
    expect(botonIcsPerseidas.className).toContain('w-full');

    const botonIcsSaturno = screen.getByRole('button', {
      name: 'Exportar Oposición de Saturno a calendario .ics',
    });
    expect(botonIcsSaturno.className).toContain('shrink-0');

    // Navegación a Efemérides / Simulador
    fireEvent.click(screen.getByRole('button', { name: /Simular eclipse/i }));
    expect(onAbrirEfemerides).toHaveBeenCalledWith(EFEMERIDE_ECLIPSE_HOY);

    const botonesVerEfemerides = screen.getAllByRole('button', {
      name: /Ver en Efemérides/i,
    });
    expect(botonesVerEfemerides).toHaveLength(2);
    fireEvent.click(botonesVerEfemerides[0]);
    expect(onAbrirEfemerides).toHaveBeenCalledWith(EFEMERIDE_LLUVIA_MANANA);

    // Botón "Ver en Bóveda" solo en hitos con astroIdBoveda (Sun y Saturn, no Perseidas)
    const botonesBoveda = screen.getAllByRole('button', {
      name: /en la Bóveda Celeste/i,
    });
    expect(botonesBoveda).toHaveLength(2);
    fireEvent.click(botonesBoveda[1]);
    expect(onVerEnBoveda).toHaveBeenCalledWith(EFEMERIDE_OPOSICION_DIAS);
  });

  it('exporta a .ics reutilizando exportarCalendarioIcs y muestra confirmación inline role="status"', () => {
    render(
      <ResumenProximosHitos
        resumen={RESUMEN_PRUEBA}
        tema="claro"
        zonaHorariaIana="Europe/Madrid"
        nombreObservatorio="Madrid"
        onAbrirEfemerides={vi.fn()}
        onVerEnBoveda={vi.fn()}
      />
    );

    const botonIcs = screen.getByRole('button', {
      name: 'Exportar Eclipse Solar Total a calendario .ics',
    });
    fireEvent.click(botonIcs);

    expect(descargarArchivoIcs).toHaveBeenCalledTimes(1);
    const aviso = screen.getByRole('status');
    expect(aviso.textContent).toContain('Eclipse Solar Total');
    expect(aviso.textContent).toContain('.ics');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('se oculta limpiamente sin renderizar nada cuando la lista de hitos está vacía', () => {
    const { container } = render(
      <ResumenProximosHitos
        resumen={{
          claveDiaCivilReferencia: '2026-08-12',
          hitos: [],
          totalEclipsesVisiblesProximos: 0,
        }}
        tema="oscuro"
        zonaHorariaIana="Europe/Madrid"
        onAbrirEfemerides={vi.fn()}
        onVerEnBoveda={vi.fn()}
      />
    );

    expect(container.innerHTML).toBe('');
  });

  it('sella completamente las tarjetas, badges y botones en negro y rojo cuando tema="rojo"', () => {
    const { container } = render(
      <ResumenProximosHitos
        resumen={RESUMEN_PRUEBA}
        tema="rojo"
        zonaHorariaIana="Europe/Madrid"
        onAbrirEfemerides={vi.fn()}
        onVerEnBoveda={vi.fn()}
      />
    );

    expect(container.innerHTML).not.toMatch(
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|teal-|emerald-|green-|amber-|yellow-|slate-)/
    );
  });

  it('integrado en SeccionCielo navega a herramientas|efemerides al pulsar Calendario anual', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-08-01T21:00:00Z')}>
        <SondaNavegacionCielo />
        <SeccionCielo />
      </ObservatoryProvider>
    );

    expect(screen.getByTestId('sonda-nav-hitos').textContent).toBe('cielo|telescopio');
    const botonCalendario = screen.getByRole('button', { name: /Calendario anual/i });
    fireEvent.click(botonCalendario);
    expect(screen.getByTestId('sonda-nav-hitos').textContent).toBe('herramientas|efemerides');
  }, 15_000);
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  PerfilHorizonteLocal,
  ResumenPerfilHorizonte,
  ResumenTrenOpticoActivo,
  TemaVisual,
  Ubicacion,
} from '../../../types/astronomy';
import { limpiarCacheObservabilidadReal } from '../../../utils/astronomia/observabilidadReal';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  construirPerfilDesdePreset,
  resumirPerfilHorizonte,
} from '../../../utils/astronomia/perfilHorizonte';
import { StarChartTab } from '../StarChartTab';

const UBICACION_MADRID: Ubicacion = {
  nombre: 'Madrid (Observatorio)',
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 657,
  timezone: 'Europe/Madrid',
  bortle: 4,
};

const TREN_VACIO: ResumenTrenOpticoActivo = {
  telescopio: null,
  ocularA: null,
  ocularB: null,
  barlow: null,
  camara: null,
  focalEfectivaMm: null,
  relacionFocalEfectiva: null,
  etiquetaVisualCuaderno: null,
  etiquetaAstrofotoCuaderno: null,
};

const TREN_NEWTON_200: ResumenTrenOpticoActivo = {
  telescopio: {
    id: 'tel-200',
    nombre: 'Newton 200/1000',
    aperturaMm: 200,
    focalMm: 1000,
  },
  ocularA: null,
  ocularB: null,
  barlow: null,
  camara: null,
  focalEfectivaMm: 1000,
  relacionFocalEfectiva: 5,
  etiquetaVisualCuaderno: 'Newton 200/1000',
  etiquetaAstrofotoCuaderno: 'Newton 200/1000',
};

interface EstadoMockObservatorio {
  tema: TemaVisual;
  ubicacion: Ubicacion;
  fechaSeleccionada: Date;
  claveDiaCivil: string;
  bortleActual: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  lunarData: { illumination: number; phaseName: string };
  datosLunares: { faseNombre: string; iluminacion: number; altitudGrados: number };
  perfilHorizonte: PerfilHorizonteLocal;
  resumenPerfilHorizonte: ResumenPerfilHorizonte;
  resumenTrenOpticoActivo: ResumenTrenOpticoActivo;
}

const estadoMock: EstadoMockObservatorio = {
  tema: 'oscuro',
  ubicacion: UBICACION_MADRID,
  fechaSeleccionada: new Date('2026-12-30T22:30:00Z'),
  claveDiaCivil: '2026-12-30',
  bortleActual: 4,
  lunarData: { illumination: 15, phaseName: 'Creciente' },
  datosLunares: { faseNombre: 'Creciente', iluminacion: 0.15, altitudGrados: -10 },
  perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
  resumenPerfilHorizonte: resumirPerfilHorizonte(PERFIL_HORIZONTE_DESPEJADO),
  resumenTrenOpticoActivo: TREN_VACIO,
};

vi.mock('../../../context/ObservatoryContext', () => ({
  useObservatorio: () => estadoMock,
}));

function crearContextoCanvasStub(): CanvasRenderingContext2D {
  const gradienteStub = { addColorStop: vi.fn() };
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    createRadialGradient: vi.fn(() => gradienteStub),
    measureText: vi.fn((texto: string) => ({ width: texto.length * 6 })),
  } as unknown as CanvasRenderingContext2D;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  limpiarCacheObservabilidadReal();
  document.body.removeAttribute('data-imprimiendo-carta');
  estadoMock.tema = 'oscuro';
  estadoMock.perfilHorizonte = PERFIL_HORIZONTE_DESPEJADO;
  estadoMock.resumenPerfilHorizonte = resumirPerfilHorizonte(
    PERFIL_HORIZONTE_DESPEJADO
  );
  estadoMock.resumenTrenOpticoActivo = TREN_VACIO;
});

describe('StarChartTab — horizonte local, observabilidad real e impresión A4', () => {
  it('opera en modo simple_vista cuando el maletín está vacío y deshabilita Horizonte local si está despejado', () => {
    render(<StarChartTab />);

    expect(
      screen.getByText(/Evaluando a simple vista \(sin telescopio activo\)/i)
    ).toBeTruthy();
    expect(screen.getByText(/188 \/ 188 objetos/i)).toBeTruthy();
    expect(screen.getByText(/Horizonte despejado \(0°\)/i)).toBeTruthy();

    const botonHorizonte = screen.getByRole('button', { name: /Horizonte local/i });
    expect((botonHorizonte as HTMLButtonElement).disabled).toBe(true);
    expect(botonHorizonte.getAttribute('aria-pressed')).toBe('false');
  });

  it('muestra el estado vacío al filtrar Bloq. horizonte con horizonte despejado y permite restaurar con Mostrar todos', () => {
    render(<StarChartTab />);

    const botonBloqueados = screen.getByRole('button', { name: /Bloq\. horizonte/i });
    fireEvent.click(botonBloqueados);

    expect(botonBloqueados.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/0 \/ 188 objetos/i)).toBeTruthy();

    const botonMostrarTodos = screen.getByRole('button', { name: /Mostrar todos/i });
    expect(botonMostrarTodos).toBeTruthy();

    fireEvent.click(botonMostrarTodos);
    expect(screen.getByText(/188 \/ 188 objetos/i)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /^Todos$/i }).getAttribute('aria-pressed')
    ).toBe('true');
  });

  it('activa Horizonte local con perfil con obstáculos, usa el telescopio activo y actualiza conteos al filtrar', () => {
    const perfilConObstaculos = construirPerfilDesdePreset('urbano_balcon');
    estadoMock.perfilHorizonte = perfilConObstaculos;
    estadoMock.resumenPerfilHorizonte = resumirPerfilHorizonte(perfilConObstaculos);
    estadoMock.resumenTrenOpticoActivo = TREN_NEWTON_200;

    render(<StarChartTab />);

    expect(screen.getByText(/Newton 200\/1000 \(200 mm\)/i)).toBeTruthy();

    const botonHorizonte = screen.getByRole('button', { name: /Horizonte local/i });
    expect((botonHorizonte as HTMLButtonElement).disabled).toBe(false);
    expect(botonHorizonte.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(botonHorizonte);
    expect(botonHorizonte.getAttribute('aria-pressed')).toBe('true');

    const botonObservables = screen.getByRole('button', { name: /Observables hoy/i });
    fireEvent.click(botonObservables);
    expect(botonObservables.getAttribute('aria-pressed')).toBe('true');

    const conteo = document.querySelector('[data-conteo-objetos-carta="true"]');
    expect(conteo?.textContent).toMatch(/^\d+ \/ 188 objetos$/);
    expect(conteo?.textContent).not.toBe('188 / 188 objetos');
  });

  it('genera la hoja A4 offscreen al pulsar Imprimir A4, activa data-imprimiendo-carta y lo limpia en afterprint y desmontaje', () => {
    const ctxStub = crearContextoCanvasStub();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctxStub);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
    );
    const spyPrint = vi.spyOn(window, 'print').mockImplementation(() => {});

    const { unmount } = render(<StarChartTab />);

    const botonImprimir = screen.getByRole('button', { name: /Imprimir A4/i });
    fireEvent.click(botonImprimir);

    expect(spyPrint).toHaveBeenCalledTimes(1);
    expect(document.body.getAttribute('data-imprimiendo-carta')).toBe('true');

    const hojaImpresion = document.querySelector('[data-hoja-impresion-carta="true"]');
    expect(hojaImpresion).toBeTruthy();
    expect(hojaImpresion?.textContent).toContain('ConSidera Astro');
    expect(hojaImpresion?.textContent).toContain('Europe/Madrid');

    const img = hojaImpresion?.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('src')).toBe(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'
    );

    const avisoImpresion = screen.getByText(/Hoja A4 ahorro de tinta/i).closest('[role="status"]');
    expect(avisoImpresion).toBeTruthy();

    // Al emitir afterprint se limpia el atributo del body y la imagen temporal
    fireEvent(window, new Event('afterprint'));
    expect(document.body.getAttribute('data-imprimiendo-carta')).toBeNull();

    // Si vuelve a dispararse impresión y el componente se desmonta sin afterprint, también se limpia
    fireEvent.click(botonImprimir);
    expect(document.body.getAttribute('data-imprimiendo-carta')).toBe('true');
    unmount();
    expect(document.body.getAttribute('data-imprimiendo-carta')).toBeNull();
  });
});

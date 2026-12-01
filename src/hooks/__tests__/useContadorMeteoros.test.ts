// @vitest-environment jsdom

import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mockState = vi.hoisted(() => ({
  esNativo: false,
  impact: vi.fn(async () => undefined),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mockState.esNativo,
    getPlatform: () => (mockState.esNativo ? 'android' : 'web'),
  },
}));

vi.mock('@capacitor/haptics', () => ({
  Haptics: {
    impact: mockState.impact,
  },
  ImpactStyle: {
    Heavy: 'HEAVY',
    Medium: 'MEDIUM',
    Light: 'LIGHT',
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
  },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import type { Ubicacion } from '../../types/astronomy';
import {
  CLAVE_SESION_METEOROS,
  DURACION_ADAPTACION_OCULAR_MS,
  calcularConteoPorCategoria,
  construirResumenSesionMeteorosParaCuaderno,
  dispararHapticaMeteoro,
  guardarSesionMeteorosEnStorage,
  leerSesionMeteorosGuardada,
  parsearSesionMeteoros,
  useContadorMeteoros,
  type EstadoSesionMeteoros,
} from '../useContadorMeteoros';
import {
  construirRegistroObservacion,
  esRegistroObservacionValido,
} from '../useCuadernoObservacion';

function crearStorageMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: vi.fn((clave: string) => datos.get(clave) ?? null),
    setItem: vi.fn((clave: string, valor: string) => {
      datos.set(clave, valor);
    }),
    removeItem: vi.fn((clave: string) => {
      datos.delete(clave);
    }),
    clear: vi.fn(() => {
      datos.clear();
    }),
    key: vi.fn((indice: number) => Array.from(datos.keys())[indice] ?? null),
    get length() {
      return datos.size;
    },
  };
}

const UBICACION_MADRID: Ubicacion = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 650,
  nombre: 'Observatorio Sierra',
  bortle: 3,
  timezone: 'Europe/Madrid',
};

function ConsumidorContadorPrueba() {
  const contador = useContadorMeteoros();
  return createElement(
    'div',
    {
      'data-activo': String(contador.activo),
      'data-total': String(contador.totalAvistamientos),
      'data-lluvia': contador.lluviaSeleccionadaId,
    },
    `${contador.totalAvistamientos}|${contador.lluviaSeleccionadaId}`
  );
}

function ConsumidorAdaptacionPrueba() {
  const contador = useContadorMeteoros();
  return createElement(
    'div',
    {
      'data-testid': 'adaptacion-estado',
      'data-inicio':
        contador.inicioAdaptacionMs === null ? 'null' : String(contador.inicioAdaptacionMs),
      'data-acumulado': String(contador.acumuladoAdaptacionMs),
    },
    createElement(
      'button',
      { type: 'button', onClick: contador.alternarAdaptacionOcular },
      'Alternar adaptación'
    ),
    createElement(
      'button',
      { type: 'button', onClick: contador.reiniciarAdaptacionOcular },
      'Reiniciar adaptación'
    )
  );
}

describe('useContadorMeteoros — persistencia, háptica, deshacer y volcado al cuaderno', () => {
  let mockStorage: ReturnType<typeof crearStorageMemoria>;

  beforeEach(() => {
    mockStorage = crearStorageMemoria();
    vi.stubGlobal('localStorage', mockStorage);
    mockState.esNativo = false;
    mockState.impact.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('persiste y valida la sesión en localStorage descartando entradas corruptas', () => {
    const rawCorrupto = JSON.stringify({
      activo: true,
      inicioIso: '2026-08-12T22:00:00.000Z',
      lluviaSeleccionadaId: 'perseidas',
      avistamientos: [
        {
          id: 'm1',
          instanteIso: '2026-08-12T22:05:00.000Z',
          categoria: 'lluvia_activa',
          lluviaId: 'perseidas',
        },
        {
          id: 'm1', // duplicado: debe descartarse
          instanteIso: '2026-08-12T22:06:00.000Z',
          categoria: 'bolido',
        },
        {
          id: 'corrupto',
          instanteIso: 'no-es-fecha',
          categoria: 'desconocida',
        },
        {
          id: 'm2',
          instanteIso: '2026-08-12T22:12:00.000Z',
          categoria: 'bolido',
        },
      ],
    });

    const parseado = parsearSesionMeteoros(rawCorrupto, 'geminidas');
    expect(parseado.activo).toBe(true);
    expect(parseado.lluviaSeleccionadaId).toBe('perseidas');
    expect(parseado.avistamientos).toHaveLength(2);
    expect(calcularConteoPorCategoria(parseado.avistamientos)).toEqual({
      lluvia_activa: 1,
      esporadico: 0,
      bolido: 1,
    });

    // JSON roto no lanza excepción y devuelve estado limpio por defecto
    const roto = parsearSesionMeteoros('{json roto', 'geminidas');
    expect(roto.activo).toBe(false);
    expect(roto.avistamientos).toHaveLength(0);
    expect(roto.lluviaSeleccionadaId).toBe('geminidas');
  });

  it('deshace el último avistamiento y persiste el estado actualizado', () => {
    const inicial: EstadoSesionMeteoros = {
      activo: true,
      inicioIso: '2026-12-14T01:00:00.000Z',
      lluviaSeleccionadaId: 'geminidas',
      inicioAdaptacionMs: null,
      acumuladoAdaptacionMs: 0,
      avistamientos: [
        {
          id: 'm1',
          instanteIso: '2026-12-14T01:02:00.000Z',
          categoria: 'lluvia_activa',
          lluviaId: 'geminidas',
        },
        {
          id: 'm2',
          instanteIso: '2026-12-14T01:05:00.000Z',
          categoria: 'esporadico',
        },
        {
          id: 'm3',
          instanteIso: '2026-12-14T01:09:00.000Z',
          categoria: 'bolido',
        },
      ],
    };

    guardarSesionMeteorosEnStorage(inicial);
    const cargado = leerSesionMeteorosGuardada('geminidas');
    expect(cargado.avistamientos).toHaveLength(3);

    // Simula deshacer el último elemento (m3)
    const trasDeshacer: EstadoSesionMeteoros = {
      ...cargado,
      avistamientos: cargado.avistamientos.slice(0, -1),
    };
    guardarSesionMeteorosEnStorage(trasDeshacer);

    const verificado = leerSesionMeteorosGuardada('geminidas');
    expect(verificado.avistamientos.map((a) => a.id)).toEqual(['m1', 'm2']);
    expect(calcularConteoPorCategoria(verificado.avistamientos)).toEqual({
      lluvia_activa: 1,
      esporadico: 1,
      bolido: 0,
    });
  });

  it('dispara vibración háptica diferenciada en nativo y hace no-op seguro en web', async () => {
    mockState.esNativo = false;
    await expect(dispararHapticaMeteoro('bolido')).resolves.toBe(false);
    expect(mockState.impact).not.toHaveBeenCalled();

    mockState.esNativo = true;
    await expect(dispararHapticaMeteoro('lluvia_activa')).resolves.toBe(true);
    expect(mockState.impact).toHaveBeenLastCalledWith({ style: 'LIGHT' });

    await expect(dispararHapticaMeteoro('esporadico')).resolves.toBe(true);
    expect(mockState.impact).toHaveBeenLastCalledWith({ style: 'LIGHT' });

    await expect(dispararHapticaMeteoro('bolido')).resolves.toBe(true);
    expect(mockState.impact).toHaveBeenLastCalledWith({ style: 'HEAVY' });
  });

  it('genera un resumen válido para el Cuaderno de Campo formateado en zona horaria IANA', () => {
    const estado: EstadoSesionMeteoros = {
      activo: true,
      inicioIso: '2026-08-12T21:30:00.000Z', // 23:30 en Europe/Madrid (UTC+2 verano)
      lluviaSeleccionadaId: 'perseidas',
      inicioAdaptacionMs: null,
      acumuladoAdaptacionMs: 0,
      avistamientos: [
        {
          id: 'm1',
          instanteIso: '2026-08-12T21:40:00.000Z',
          categoria: 'lluvia_activa',
          lluviaId: 'perseidas',
        },
        {
          id: 'm2',
          instanteIso: '2026-08-12T22:00:00.000Z',
          categoria: 'esporadico',
        },
        {
          id: 'm3',
          instanteIso: '2026-08-12T22:30:00.000Z', // 00:30 en Europe/Madrid
          categoria: 'bolido',
        },
      ],
    };

    const nuevoRegistro = construirResumenSesionMeteorosParaCuaderno(
      estado,
      'Europe/Madrid',
      { tasaEstimadaHora: 42.5 }
    );

    expect(nuevoRegistro.astroId).toBe('lluvia-perseidas');
    expect(nuevoRegistro.nombreAstro).toContain('Perseidas');
    expect(nuevoRegistro.notas).toContain('Europe/Madrid');
    expect(nuevoRegistro.notas).toContain('23:30–00:30');
    expect(nuevoRegistro.notas).toContain('Total: 3');
    expect(nuevoRegistro.notas).toContain('1 de lluvia, 1 esporádicos, 1 bólidos');
    expect(nuevoRegistro.notas).toContain('~42.5 met/h');

    // Comprueba compatibilidad estricta con el contrato SSOT de useCuadernoObservacion
    const registroFinal = construirRegistroObservacion(nuevoRegistro, {
      ubicacion: UBICACION_MADRID,
      fechaSeleccionada: new Date('2026-08-12T22:30:00.000Z'),
      claveDiaCivil: '2026-08-13',
    });
    expect(esRegistroObservacionValido(registroFinal)).toBe(true);
  });

  it('hidrata el estado guardado al montarse dentro de ObservatoryProvider', () => {
    const sesionGuardada: EstadoSesionMeteoros = {
      activo: true,
      inicioIso: '2026-12-14T02:00:00.000Z',
      lluviaSeleccionadaId: 'geminidas',
      inicioAdaptacionMs: null,
      acumuladoAdaptacionMs: 0,
      avistamientos: [
        {
          id: 'g1',
          instanteIso: '2026-12-14T02:05:00.000Z',
          categoria: 'lluvia_activa',
          lluviaId: 'geminidas',
        },
      ],
    };
    mockStorage.setItem(CLAVE_SESION_METEOROS, JSON.stringify(sesionGuardada));

    const html = renderToStaticMarkup(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date('2026-12-14T02:10:00.000Z'),
        children: createElement(ConsumidorContadorPrueba),
      })
    );

    expect(html).toContain('data-activo="true"');
    expect(html).toContain('data-total="1"');
    expect(html).toContain('data-lluvia="geminidas"');
  });

  it('valida y acota los campos de adaptación ocular manteniendo retrocompatibilidad', () => {
    const legado = JSON.stringify({
      activo: true,
      inicioIso: '2026-08-12T22:00:00.000Z',
      lluviaSeleccionadaId: 'perseidas',
      avistamientos: [],
    });
    const parseadoLegado = parsearSesionMeteoros(legado, 'geminidas');
    expect(parseadoLegado.inicioAdaptacionMs).toBeNull();
    expect(parseadoLegado.acumuladoAdaptacionMs).toBe(0);

    const excedido = JSON.stringify({
      activo: false,
      inicioIso: null,
      lluviaSeleccionadaId: 'perseidas',
      avistamientos: [],
      inicioAdaptacionMs: Date.now() - 5_000,
      acumuladoAdaptacionMs: 9_999_999,
    });
    const parseadoExcedido = parsearSesionMeteoros(excedido, 'geminidas');
    expect(parseadoExcedido.acumuladoAdaptacionMs).toBe(DURACION_ADAPTACION_OCULAR_MS);
    expect(parseadoExcedido.inicioAdaptacionMs).toBeNull();

    const negativo = JSON.stringify({
      activo: false,
      inicioIso: null,
      lluviaSeleccionadaId: 'perseidas',
      avistamientos: [],
      inicioAdaptacionMs: -100,
      acumuladoAdaptacionMs: -500,
    });
    const parseadoNegativo = parsearSesionMeteoros(negativo, 'geminidas');
    expect(parseadoNegativo.acumuladoAdaptacionMs).toBe(0);
    expect(parseadoNegativo.inicioAdaptacionMs).toBeNull();
  });

  it('persiste el temporizador de adaptación ocular tras desmontar/remontar y se detiene al alcanzar 20:00', () => {
    vi.useFakeTimers();
    const t0 = new Date('2026-12-14T02:00:00.000Z').getTime();
    vi.setSystemTime(t0);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );

    const primerMontaje = render(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date(t0),
        children: createElement(ConsumidorAdaptacionPrueba),
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Alternar adaptación' }));

    const estadoAntesDesmontar = screen.getByTestId('adaptacion-estado');
    expect(estadoAntesDesmontar.getAttribute('data-inicio')).toBe(String(t0));
    expect(estadoAntesDesmontar.getAttribute('data-acumulado')).toBe('0');

    // Simula cambio de subpestaña desmontando el componente durante 5 minutos
    primerMontaje.unmount();
    vi.advanceTimersByTime(5 * 60 * 1000);

    // Remonta y comprueba que sigue corriendo con el mismo inicioAdaptacionMs persistido
    render(
      createElement(ObservatoryProvider, {
        fechaInicial: new Date(t0 + 5 * 60 * 1000),
        children: createElement(ConsumidorAdaptacionPrueba),
      })
    );

    const estadoRemontado = screen.getByTestId('adaptacion-estado');
    expect(estadoRemontado.getAttribute('data-inicio')).toBe(String(t0));
    expect(estadoRemontado.getAttribute('data-acumulado')).toBe('0');

    // Avanza los 15 minutos restantes hasta 20:00 (1_200_000 ms) y comprueba detención automática
    act(() => {
      vi.advanceTimersByTime(15 * 60 * 1000);
    });

    expect(estadoRemontado.getAttribute('data-inicio')).toBe('null');
    expect(estadoRemontado.getAttribute('data-acumulado')).toBe(
      String(DURACION_ADAPTACION_OCULAR_MS)
    );
  });
});

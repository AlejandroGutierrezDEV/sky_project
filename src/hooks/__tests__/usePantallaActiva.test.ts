import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocksNativos = vi.hoisted(() => ({
  isNativePlatform: vi.fn<() => boolean>(() => false),
  keepAwake: vi.fn<() => Promise<void>>(async () => undefined),
  allowSleep: vi.fn<() => Promise<void>>(async () => undefined),
  isSupported: vi.fn<() => Promise<{ isSupported: boolean }>>(async () => ({ isSupported: true })),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: mocksNativos.isNativePlatform,
  },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    keepAwake: mocksNativos.keepAwake,
    allowSleep: mocksNativos.allowSleep,
    isSupported: mocksNativos.isSupported,
  },
}));

import {
  crearAdaptadorPantallaActivaPorDefecto,
  crearGestorPantallaActiva,
  type AdaptadorPantallaActiva,
  type WakeLockSentinelMinimo,
} from '../usePantallaActiva';

function crearSentinelSimulado(): {
  sentinel: WakeLockSentinelMinimo;
  releaseSpy: ReturnType<typeof vi.fn<() => Promise<void>>>;
  emitirReleaseExterno: () => void;
} {
  let liberado = false;
  const oyentes = new Set<() => void>();
  const releaseSpy = vi.fn<() => Promise<void>>(async () => {
    liberado = true;
    for (const oyente of oyentes) {
      oyente();
    }
  });

  const sentinel: WakeLockSentinelMinimo = {
    get released() {
      return liberado;
    },
    release: releaseSpy,
    addEventListener: (_tipo, oyente) => {
      oyentes.add(oyente);
    },
    removeEventListener: (_tipo, oyente) => {
      oyentes.delete(oyente);
    },
  };

  return {
    sentinel,
    releaseSpy,
    emitirReleaseExterno: () => {
      liberado = true;
      for (const oyente of oyentes) {
        oyente();
      }
    },
  };
}

describe('usePantallaActiva — ciclo de vida nativo, Web Wake Lock y segundo plano', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocksNativos.isNativePlatform.mockReturnValue(false);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('en plataforma nativa activa KeepAwake, libera al desmontar y responde a visibilitychange', async () => {
    let visibilidad: DocumentVisibilityState = 'visible';
    const estadoSuscripcion: { oyente: (() => void) | null } = { oyente: null };

    const adaptador: AdaptadorPantallaActiva = {
      esNativo: () => true,
      soportadoWeb: () => false,
      soportadoNativo: async () => true,
      activarNativo: mocksNativos.keepAwake,
      liberarNativo: mocksNativos.allowSleep,
      solicitarWakeLockWeb: async () => null,
      obtenerVisibilidad: () => visibilidad,
      suscribirVisibilidad: (oyente) => {
        estadoSuscripcion.oyente = oyente;
        return () => {
          estadoSuscripcion.oyente = null;
        };
      },
    };

    const gestor = crearGestorPantallaActiva(adaptador);
    const tokenBrujula = Symbol('brujula');

    const res = await gestor.retener(tokenBrujula);
    expect(res).toEqual({ activa: true, error: null });
    expect(mocksNativos.keepAwake).toHaveBeenCalledTimes(1);
    expect(gestor.estaFisicamenteActiva()).toBe(true);

    // Al pasar la app a segundo plano se libera automáticamente
    visibilidad = 'hidden';
    estadoSuscripcion.oyente?.();
    await Promise.resolve();
    expect(mocksNativos.allowSleep).toHaveBeenCalledTimes(1);
    expect(gestor.estaFisicamenteActiva()).toBe(false);

    // Al volver a primer plano se re-adquiere automáticamente porque el token sigue retenido
    visibilidad = 'visible';
    estadoSuscripcion.oyente?.();
    await Promise.resolve();
    expect(mocksNativos.keepAwake).toHaveBeenCalledTimes(2);
    expect(gestor.estaFisicamenteActiva()).toBe(true);

    // Al cerrar el modal / desmontar se libera y se quita la suscripción de visibilitychange
    await gestor.liberar(tokenBrujula);
    expect(mocksNativos.allowSleep).toHaveBeenCalledTimes(2);
    expect(gestor.obtenerTotalRetenciones()).toBe(0);
    expect(estadoSuscripcion.oyente).toBeNull();
  });

  it('coordina múltiples solicitantes sin apagar la pantalla al cerrar la brújula si el modo manual sigue activo', async () => {
    const adaptador: AdaptadorPantallaActiva = {
      esNativo: () => true,
      soportadoWeb: () => false,
      soportadoNativo: async () => true,
      activarNativo: mocksNativos.keepAwake,
      liberarNativo: mocksNativos.allowSleep,
      solicitarWakeLockWeb: async () => null,
      obtenerVisibilidad: () => 'visible',
      suscribirVisibilidad: () => () => undefined,
    };

    const gestor = crearGestorPantallaActiva(adaptador);
    const tokenManual = Symbol('navbar');
    const tokenBrujula = Symbol('brujula');

    await gestor.retener(tokenManual);
    await gestor.retener(tokenBrujula);
    expect(mocksNativos.keepAwake).toHaveBeenCalledTimes(1);
    expect(gestor.obtenerTotalRetenciones()).toBe(2);

    // Cerrar la brújula mantiene la pantalla activa por el botón manual
    await gestor.liberar(tokenBrujula);
    expect(mocksNativos.allowSleep).not.toHaveBeenCalled();
    expect(gestor.estaFisicamenteActiva()).toBe(true);

    // Desactivar el botón manual libera finalmente el bloqueo nativo
    await gestor.liberar(tokenManual);
    expect(mocksNativos.allowSleep).toHaveBeenCalledTimes(1);
    expect(gestor.estaFisicamenteActiva()).toBe(false);
  });

  it('en entorno web usa navigator.wakeLock y libera el WakeLockSentinel al desmontar', async () => {
    const { sentinel, releaseSpy } = crearSentinelSimulado();
    const requestSpy = vi.fn(async () => sentinel);

    vi.stubGlobal('navigator', {
      wakeLock: {
        request: requestSpy,
      },
    });

    const adaptador = crearAdaptadorPantallaActivaPorDefecto();
    expect(adaptador.esNativo()).toBe(false);
    expect(adaptador.soportadoWeb()).toBe(true);

    const gestor = crearGestorPantallaActiva(adaptador);
    const token = Symbol('web-sesion');

    const resultado = await gestor.retener(token);
    expect(resultado).toEqual({ activa: true, error: null });
    expect(requestSpy).toHaveBeenCalledWith('screen');
    expect(mocksNativos.keepAwake).not.toHaveBeenCalled();

    await gestor.liberar(token);
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(gestor.estaFisicamenteActiva()).toBe(false);
  });

  it('degrada limpiamente cuando el navegador no soporta Wake Lock', async () => {
    vi.stubGlobal('navigator', {});

    const adaptador = crearAdaptadorPantallaActivaPorDefecto();
    const gestor = crearGestorPantallaActiva(adaptador);
    expect(gestor.detectarSoporteInicial()).toBe(false);
    expect(await gestor.verificarSoporte()).toBe(false);

    const token = Symbol('sin-soporte');
    const resultado = await gestor.retener(token);
    expect(resultado.activa).toBe(false);
    expect(resultado.error).toBeTruthy();

    await gestor.liberar(token);
    expect(gestor.obtenerTotalRetenciones()).toBe(0);
  });

  it('responde a pagehide de forma idempotente sin llamar allowSleep repetidas veces en cambios rápidos', async () => {
    let visibilidad: DocumentVisibilityState = 'visible';
    const estado: {
      oyenteVisibilidad: (() => void) | null;
      oyentePageHide: (() => void) | null;
    } = { oyenteVisibilidad: null, oyentePageHide: null };

    const adaptador: AdaptadorPantallaActiva = {
      esNativo: () => true,
      soportadoWeb: () => false,
      soportadoNativo: async () => true,
      activarNativo: mocksNativos.keepAwake,
      liberarNativo: mocksNativos.allowSleep,
      solicitarWakeLockWeb: async () => null,
      obtenerVisibilidad: () => visibilidad,
      suscribirVisibilidad: (oyente) => {
        estado.oyenteVisibilidad = oyente;
        return () => {
          estado.oyenteVisibilidad = null;
        };
      },
      suscribirPageHide: (oyente) => {
        estado.oyentePageHide = oyente;
        return () => {
          estado.oyentePageHide = null;
        };
      },
    };

    const gestor = crearGestorPantallaActiva(adaptador);
    const token = Symbol('noche');

    await gestor.retener(token);
    expect(mocksNativos.keepAwake).toHaveBeenCalledTimes(1);

    // Llegan visibilitychange(hidden) y pagehide consecutivos -> allowSleep se invoca una sola vez
    visibilidad = 'hidden';
    estado.oyenteVisibilidad?.();
    estado.oyentePageHide?.();
    await Promise.resolve();
    expect(mocksNativos.allowSleep).toHaveBeenCalledTimes(1);
    expect(gestor.estaFisicamenteActiva()).toBe(false);

    // Múltiples visibilitychange(visible) rápidos mientras ya está adquiriendo -> solo una llamada keepAwake
    visibilidad = 'visible';
    estado.oyenteVisibilidad?.();
    estado.oyenteVisibilidad?.();
    await Promise.resolve();
    expect(mocksNativos.keepAwake).toHaveBeenCalledTimes(2);
    expect(gestor.estaFisicamenteActiva()).toBe(true);

    await gestor.liberar(token);
    expect(estado.oyenteVisibilidad).toBeNull();
    expect(estado.oyentePageHide).toBeNull();
  });

  it('degrada de forma segura si Capacitor.isNativePlatform lanza una excepción', () => {
    mocksNativos.isNativePlatform.mockImplementation(() => {
      throw new Error('Capacitor no disponible');
    });

    const adaptador = crearAdaptadorPantallaActivaPorDefecto();
    expect(() => adaptador.esNativo()).not.toThrow();
    expect(adaptador.esNativo()).toBe(false);
  });
});

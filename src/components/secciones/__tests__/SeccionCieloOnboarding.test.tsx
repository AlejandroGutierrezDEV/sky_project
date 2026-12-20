// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

import { ObservatoryProvider, useObservatorio } from '../../../context/ObservatoryContext';
import { SeccionCielo } from '../SeccionCielo';

const CLAVE_ONBOARDING = 'skyproject_onboarding_cielo_v1';
const FECHA_PRUEBA = new Date('2026-12-01T21:00:00Z');

function SondaNavegacion() {
  const { seccionActiva, subpanelHerramientas } = useObservatorio();
  return <output data-testid="sonda-navegacion">{`${seccionActiva}|${subpanelHerramientas}`}</output>;
}

function renderizarSeccion() {
  return render(
    <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
      <SondaNavegacion />
      <SeccionCielo />
    </ObservatoryProvider>
  );
}

function obtenerBanner(): HTMLElement {
  return screen.getByRole('region', { name: 'Tu cielo esta noche' });
}

function consultarBanner(): HTMLElement | null {
  return screen.queryByRole('region', { name: 'Tu cielo esta noche' });
}

describe('Onboarding contextual de primera visita en SeccionCielo', () => {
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
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('muestra el banner en la primera visita con título, flujo sugerido y 2 acciones táctiles min-h-11', () => {
    renderizarSeccion();

    const banner = obtenerBanner();
    expect(banner.className).toContain('onboarding-cielo');
    expect(banner.className).toContain('no-imprimir');
    expect(banner.className).toContain('superficie-editorial');
    expect(banner.textContent).toMatch(/Revisa el índice nocturno/);
    expect(banner.textContent).toMatch(/lanza la Sesión Guiada/);

    const botonEmpezar = within(banner).getByRole('button', { name: /Empezar Sesión Guiada/i });
    const botonDescartar = within(banner).getByRole('button', {
      name: 'Ocultar guía de inicio rápido',
    });
    expect(botonDescartar.textContent).toContain('Entendido');

    for (const boton of [botonEmpezar, botonDescartar]) {
      expect(boton.className).toContain('min-h-11');
      expect(boton.className).toContain('foco-editorial');
    }
  }, 15_000);

  it('persiste el descarte en localStorage y no vuelve a mostrarse en sesiones futuras', () => {
    const { unmount } = renderizarSeccion();

    fireEvent.click(screen.getByRole('button', { name: 'Ocultar guía de inicio rápido' }));
    expect(consultarBanner()).toBeNull();

    const persistido: unknown = JSON.parse(window.localStorage.getItem(CLAVE_ONBOARDING) ?? 'null');
    expect(persistido).toEqual({ version: 1, completado: true, motivo: 'descartado' });

    unmount();
    renderizarSeccion();
    expect(consultarBanner()).toBeNull();
  });

  it('navega a Herramientas › Sesión Guiada al pulsar "Empezar Sesión Guiada" y marca el onboarding como completado', () => {
    renderizarSeccion();

    expect(screen.getByTestId('sonda-navegacion').textContent).toBe('cielo|telescopio');

    fireEvent.click(screen.getByRole('button', { name: /Empezar Sesión Guiada/i }));

    expect(screen.getByTestId('sonda-navegacion').textContent).toBe('herramientas|sesion_guiada');
    expect(consultarBanner()).toBeNull();
    const persistido: unknown = JSON.parse(window.localStorage.getItem(CLAVE_ONBOARDING) ?? 'null');
    expect(persistido).toEqual({ version: 1, completado: true, motivo: 'sesion_guiada' });
  });

  it.each([
    ['JSON malformado', '{no-es-json'],
    ['versión desconocida', JSON.stringify({ version: 2, completado: true, motivo: 'descartado' })],
    ['tipo incorrecto', JSON.stringify(['completado'])],
    ['motivo inválido', JSON.stringify({ version: 1, completado: true, motivo: 'x' })],
  ])('trata datos corruptos (%s) como primera visita y limpia la clave', (_caso, valorCorrupto) => {
    window.localStorage.setItem(CLAVE_ONBOARDING, valorCorrupto);

    renderizarSeccion();

    expect(obtenerBanner()).toBeTruthy();
    expect(window.localStorage.getItem(CLAVE_ONBOARDING)).toBeNull();
  });

  it('degrada sin romper la vista si localStorage lanza excepciones al leer o escribir la clave', () => {
    const getItemOriginal = Storage.prototype.getItem;
    const setItemOriginal = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, clave: string) {
      if (clave === CLAVE_ONBOARDING) throw new Error('Almacenamiento bloqueado');
      return getItemOriginal.call(this, clave);
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      clave: string,
      valor: string
    ) {
      if (clave === CLAVE_ONBOARDING) throw new Error('Cuota excedida');
      setItemOriginal.call(this, clave, valor);
    });

    renderizarSeccion();

    expect(obtenerBanner()).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar guía de inicio rápido' }));
    expect(consultarBanner()).toBeNull();
  });

  it('en tema="rojo" el banner no contiene clases blancas, azules, cianes, verdes ni amarillas', () => {
    window.localStorage.setItem('skyproject_tema', 'rojo');
    renderizarSeccion();

    const banner = obtenerBanner();
    const patronProhibido =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|teal-|emerald-|green-|amber-|yellow-|slate-)/;
    const elementos = [banner, ...Array.from(banner.querySelectorAll('[class]'))];
    for (const elemento of elementos) {
      expect(elemento.getAttribute('class') ?? '').not.toMatch(patronProhibido);
    }
  });
});

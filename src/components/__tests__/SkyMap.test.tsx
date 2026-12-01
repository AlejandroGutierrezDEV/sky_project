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
  ImpactStyle: {
    Heavy: 'HEAVY',
    Medium: 'MEDIUM',
    Light: 'LIGHT',
  },
  Haptics: {
    impact: vi.fn(async () => undefined),
  },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider, useObservatorio } from '../../context/ObservatoryContext';
import { SkyMap } from '../SkyMap';

function BotonAbrirModalesPrueba() {
  const { abrirCuaderno, cerrarCuaderno, abrirContadorMeteoros, cerrarContadorMeteoros } =
    useObservatorio();
  return (
    <div>
      <button type="button" onClick={abrirCuaderno}>
        Abrir cuaderno prueba
      </button>
      <button type="button" onClick={cerrarCuaderno}>
        Cerrar cuaderno prueba
      </button>
      <button type="button" onClick={() => abrirContadorMeteoros()}>
        Abrir meteoros prueba
      </button>
      <button type="button" onClick={cerrarContadorMeteoros}>
        Cerrar meteoros prueba
      </button>
    </div>
  );
}

function renderizarSkyMap() {
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
      <SkyMap />
    </ObservatoryProvider>
  );
}

describe('SkyMap: encuadre compacto y Modo Bóveda Expandida', () => {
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

    if (typeof HTMLElement.prototype.setPointerCapture !== 'function') {
      HTMLElement.prototype.setPointerCapture = vi.fn();
    }
    if (typeof HTMLElement.prototype.releasePointerCapture !== 'function') {
      HTMLElement.prototype.releasePointerCapture = vi.fn();
    }
    if (typeof HTMLElement.prototype.hasPointerCapture !== 'function') {
      HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
    }
  });

  beforeEach(() => {
    window.localStorage.clear();
    document.body.style.overflow = '';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 }))
    );
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    vi.unstubAllGlobals();
  });

  it('muestra la cabecera compacta sin duplicar el texto de ayuda y con el botón Expandir bóveda en aria-expanded="false"', () => {
    renderizarSkyMap();

    const textosAyuda = screen.getAllByText(
      /Toca o pasa el cursor sobre un astro para ver sus coordenadas/i
    );
    expect(textosAyuda).toHaveLength(1);

    const botonExpandir = screen.getByRole('button', { name: /Expandir bóveda/i });
    expect(botonExpandir.getAttribute('aria-expanded')).toBe('false');
  });

  it('expande la bóveda al pulsar Expandir bóveda, bloquea el scroll del body y contrae con Escape o Contraer devolviendo el foco', () => {
    renderizarSkyMap();

    const botonExpandir = screen.getByRole('button', { name: /Expandir bóveda/i });
    fireEvent.click(botonExpandir);

    const dialogoExpandido = screen.getByRole('dialog', {
      name: /Bóveda Celeste Expandida/i,
    });
    expect(dialogoExpandido).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');

    const botonContraer = screen.getByRole('button', { name: /Contraer bóveda/i });
    expect(botonContraer.getAttribute('aria-expanded')).toBe('true');

    // En modo expandido se muestran los controles rápidos de tiempo y capas
    expect(
      screen.getByRole('region', {
        name: /Controles rápidos de tiempo y capas en bóveda expandida/i,
      })
    ).toBeTruthy();

    // Cierre mediante Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');

    const botonExpandirTrasEscape = screen.getByRole('button', { name: /Expandir bóveda/i });
    expect(botonExpandirTrasEscape.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(botonExpandirTrasEscape);

    // Reabrir y cerrar mediante el botón Contraer
    fireEvent.click(botonExpandirTrasEscape);
    const botonContraerDeNuevo = screen.getByRole('button', { name: /Contraer bóveda/i });
    fireEvent.click(botonContraerDeNuevo);

    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(
      screen.getByRole('button', { name: /Expandir bóveda/i }).getAttribute('aria-expanded')
    ).toBe('false');
  });

  it('activa el modo expandido con doble clic sin arrastre y lo bloquea si hubo arrastre 3D previo', () => {
    renderizarSkyMap();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });

    // Cambiamos a vista 3D y simulamos un arrastre real (> 4 px)
    const boton3D = screen.getByRole('button', { name: /Vista 3D Bóveda/i });
    fireEvent.click(boton3D);

    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 145, clientY: 120 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 145, clientY: 120 });

    // Un doble clic inmediatamente posterior a un arrastre NO debe expandir la bóveda
    fireEvent.doubleClick(canvas);
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

    // Tras superar el umbral de bloqueo o en modo 2D sin arrastre, el doble clic sí expande
    const boton2D = screen.getByRole('button', { name: /Vista 2D Planisferio/i });
    fireEvent.click(boton2D);

    const spyNow = vi.spyOn(performance, 'now').mockReturnValue(100_000);
    fireEvent.doubleClick(canvas);
    spyNow.mockRestore();

    const botonContraer = screen.getByRole('button', { name: /Contraer bóveda/i });
    expect(botonContraer.getAttribute('aria-expanded')).toBe('true');
  });

  it('permite ajustar y restablecer el zoom con botones, rueda y atajos (+, -, 0) en Modo Bóveda Expandida', () => {
    renderizarSkyMap();

    fireEvent.click(screen.getByRole('button', { name: /Expandir bóveda/i }));

    const botonAlejar = screen.getByRole('button', { name: /Alejar zoom/i });
    const botonRestablecer = screen.getByRole('button', { name: /Restablecer zoom a 1x/i });
    const botonAcercar = screen.getByRole('button', { name: /Acercar zoom/i });

    expect(botonRestablecer.textContent).toBe('1.0×');
    expect((botonAlejar as HTMLButtonElement).disabled).toBe(true);

    // Acercar con botón (+)
    fireEvent.click(botonAcercar);
    expect(botonRestablecer.textContent).toBe('1.3×');
    expect((botonAlejar as HTMLButtonElement).disabled).toBe(false);

    // Acercar con atajo de teclado (+) y alejar con (-)
    fireEvent.keyDown(window, { key: '+' });
    expect(botonRestablecer.textContent).toBe('1.5×');
    fireEvent.keyDown(window, { key: '-' });
    expect(botonRestablecer.textContent).toBe('1.3×');

    // Zoom con rueda de ratón hacia arriba sobre el canvas
    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.wheel(canvas, { deltaY: -120 });
    expect(botonRestablecer.textContent).toBe('1.5×');

    // Restablecer con tecla 0
    fireEvent.keyDown(window, { key: '0' });
    expect(botonRestablecer.textContent).toBe('1.0×');
    expect((botonAlejar as HTMLButtonElement).disabled).toBe(true);
  });

  it('no contrae la Bóveda Expandida al pulsar Escape mientras hay un modal global abierto encima', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <BotonAbrirModalesPrueba />
        <SkyMap />
      </ObservatoryProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Expandir bóveda/i }));
    expect(
      screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })
    ).toBeTruthy();

    // Con Cuaderno abierto encima, Escape no debe contraer la bóveda
    fireEvent.click(screen.getByRole('button', { name: 'Abrir cuaderno prueba' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar cuaderno prueba' }));

    // Con Contador de Meteoros abierto encima, Escape no debe contraer la bóveda
    fireEvent.click(screen.getByRole('button', { name: 'Abrir meteoros prueba' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar meteoros prueba' }));

    // Al no quedar modales encima, Escape vuelve a contraer la bóveda normalmente
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
  });
});

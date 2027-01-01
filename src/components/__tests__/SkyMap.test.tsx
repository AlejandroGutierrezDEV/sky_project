// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
import { BarraControlTiempoCapas } from '../BarraControlTiempoCapas';
import { SkyMap } from '../SkyMap';
import {
  calcularRadiosCapturaCanvas,
  resolverOverlayInferiorBoveda,
} from '../../utils/skyProjection';
import type {
  ConstelacionCalculada,
  CuerpoCeleste,
  MessierCalculado,
} from '../../types/astronomy';

function crearMockContextoCanvasSkyMap(): CanvasRenderingContext2D {
  const gradiente = { addColorStop: vi.fn() };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    miterLimit: 10,
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: 'transparent',
    shadowBlur: 0,
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn((texto: string) => ({ width: texto.length * 6 })),
    createRadialGradient: vi.fn(() => gradiente),
  } as unknown as CanvasRenderingContext2D;
}

function EstadoObservatorioTest() {
  const { isSheetOpen, brujulaAbierta, astroSeleccionado } = useObservatorio();
  return (
    <div
      data-testid="estado-obs"
      data-sheet-open={String(isSheetOpen)}
      data-brujula-abierta={String(brujulaAbierta)}
      data-astro-id={astroSeleccionado?.id ?? ''}
    />
  );
}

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
    vi.useRealTimers();
    cleanup();
    document.body.style.overflow = '';
    vi.unstubAllGlobals();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => null),
    });
  });

  it('expone un único botón de expansión visible en el dock minimalista (min-h-11 min-w-11), buscador conciso sin truncar y estado diurno coherente', () => {
    renderizarSkyMap();

    // Un único botón de expansión visible en modo compacto (sin duplicado superior derecho)
    const botonesExpandir = screen.getAllByRole('button', { name: /Expandir/i });
    expect(botonesExpandir).toHaveLength(1);
    const botonExpandir = botonesExpandir[0];
    expect(botonExpandir.className).toContain('min-h-11');
    expect(botonExpandir.className).toContain('min-w-11');
    expect(screen.queryByRole('button', { name: /Expandir bóveda/i })).toBeNull();

    // Placeholder conciso y completo en el buscador de cabecera
    const buscador = screen.getByRole('combobox', { name: /Buscar astro en el catálogo/i });
    expect(buscador.getAttribute('placeholder')).toBe('Buscar astro o constelación…');

    // En noche (21:00 UTC en Madrid), muestra píldora NELM
    const pildoraNocturna = document.querySelector('[data-pildora-calidad-cielo="nocturno"]');
    expect(pildoraNocturna?.textContent).toMatch(/NELM ≤/);

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    expect(canvas.getAttribute('title')).toMatch(/vista inmersiva/i);

    const textosAyuda = screen.getAllByText(/Pulsa sobre la bóveda para abrir la vista inmersiva/i);
    expect(textosAyuda).toHaveLength(1);

    // A mediodía solar (Sol sobre el horizonte), la píldora muestra estado diurno en lugar de NELM
    cleanup();
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-06-21T12:00:00Z')}>
        <SkyMap />
      </ObservatoryProvider>
    );
    const pildoraDiurna = document.querySelector('[data-pildora-calidad-cielo="diurno"]');
    expect(pildoraDiurna).toBeTruthy();
    expect(pildoraDiurna?.getAttribute('data-fase-luminosidad')).toBe('diurno');
    expect(pildoraDiurna?.textContent).toMatch(/Día · Sol \+\d+°/);
    expect(pildoraDiurna?.textContent).not.toContain('NELM');
  });

  it('abre el modal inmersivo a pantalla completa (100vw × 100dvh) con un clic limpio en el lienzo, bloquea el scroll y cierra con Escape o botón Salir', () => {
    renderizarSkyMap();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 120, clientY: 120 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 122, clientY: 121 });

    const dialogoExpandido = screen.getByRole('dialog', {
      name: /Bóveda Celeste Expandida/i,
    });
    expect(dialogoExpandido).toBeTruthy();
    expect(dialogoExpandido.className).toContain('fixed');
    expect(dialogoExpandido.className).toContain('inset-0');
    expect(dialogoExpandido.className).toContain('w-screen');
    expect(dialogoExpandido.className).toContain('h-[100dvh]');
    expect(document.body.style.overflow).toBe('hidden');

    expect(screen.getByRole('button', { name: /Cerrar bóveda inmersiva/i })).toBeTruthy();

    // En modo inmersivo se muestran los controles rápidos de tiempo y capas
    expect(
      screen.getByRole('region', {
        name: /Controles rápidos de tiempo y capas en bóveda expandida/i,
      })
    ).toBeTruthy();

    // Cierre mediante Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');

    const canvasTrasEscape = screen.getByRole('img', { name: /celeste interactiv/i });
    expect(document.activeElement).toBe(canvasTrasEscape);

    // Reabrir con clic limpio y cerrar mediante el botón Salir
    fireEvent.pointerDown(canvasTrasEscape, { pointerId: 2, clientX: 140, clientY: 140 });
    fireEvent.pointerUp(canvasTrasEscape, { pointerId: 2, clientX: 140, clientY: 140 });

    const botonCerrar = screen.getByRole('button', { name: /Cerrar bóveda inmersiva/i });
    fireEvent.click(botonCerrar);

    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });

  it('no abre el modal inmersivo tras un arrastre 3D (>= 6 px) ni tras un gesto multipuntero (pellizco)', () => {
    renderizarSkyMap();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });

    // Cambiamos a vista 3D y simulamos un arrastre real (>= 6 px)
    const boton3D = screen.getByRole('button', { name: /Vista 3D Bóveda/i });
    fireEvent.click(boton3D);

    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 145, clientY: 120 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 145, clientY: 120 });
    // Incluso si el navegador emite un click sintético tras el pointerUp, no debe abrir el modal
    fireEvent.click(canvas);

    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

    // Simulamos un gesto multipuntero (pellizco con 2 dedos) en vista normal
    fireEvent.pointerDown(canvas, { pointerId: 10, clientX: 100, clientY: 100 });
    fireEvent.pointerDown(canvas, { pointerId: 11, clientX: 160, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 11, clientX: 170, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 10, clientX: 90, clientY: 100 });

    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

    // Un clic limpio posterior en 3D (< 6 px y un solo puntero) sí abre el modal inmersivo
    fireEvent.pointerDown(canvas, { pointerId: 12, clientX: 200, clientY: 200 });
    fireEvent.pointerUp(canvas, { pointerId: 12, clientX: 202, clientY: 201 });

    expect(
      screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })
    ).toBeTruthy();
  });

  it('permite ajustar y restablecer el zoom con botones, rueda y atajos (+, -, 0) en el modal inmersivo', () => {
    renderizarSkyMap();

    const canvasInicial = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvasInicial, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvasInicial, { pointerId: 1, clientX: 100, clientY: 100 });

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

  it('permite hacer zoom con botones, rueda y arrastrar (pan2d) en vista normal sin abrir el modal inmersivo', () => {
    renderizarSkyMap();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    const botonAlejar = screen.getByRole('button', { name: /Alejar zoom/i });
    const botonRestablecer = screen.getByRole('button', { name: /Restablecer zoom a 1x/i });
    const botonAcercar = screen.getByRole('button', { name: /Acercar zoom/i });

    expect(botonRestablecer.textContent).toBe('1.0×');
    expect((botonAlejar as HTMLButtonElement).disabled).toBe(true);

    // Zoom con botón (+) y rueda del ratón en vista normal
    fireEvent.click(botonAcercar);
    expect(botonRestablecer.textContent).toBe('1.3×');
    fireEvent.wheel(canvas, { deltaY: -120, clientX: 250, clientY: 180 });
    expect(botonRestablecer.textContent).toBe('1.5×');
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

    // Arrastrar (pan2d) en 2D cuando nivelZoom > 1 NO debe abrir la vista inmersiva
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 180, clientY: 160 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 230, clientY: 195 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 230, clientY: 195 });
    fireEvent.click(canvas);
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

    // Pellizco de 2 dedos en vista normal escala el zoom y tampoco abre el modal inmersivo
    fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 100, clientY: 150 });
    fireEvent.pointerDown(canvas, { pointerId: 3, clientX: 200, clientY: 150 });
    fireEvent.pointerMove(canvas, { pointerId: 3, clientX: 300, clientY: 150 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 300, clientY: 150 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 100, clientY: 150 });
    expect(Number.parseFloat(botonRestablecer.textContent ?? '1')).toBeGreaterThan(1.5);
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

    // Restablecer desde la cabecera normal vuelve a 1.0×
    fireEvent.click(botonRestablecer);
    expect(botonRestablecer.textContent).toBe('1.0×');
  });

  it('no cierra la Bóveda Expandida al pulsar Escape mientras hay un modal global abierto encima', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <BotonAbrirModalesPrueba />
        <SkyMap />
      </ObservatoryProvider>
    );

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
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

    // Al no quedar modales encima, Escape vuelve a cerrar la bóveda normalmente
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
  });

  it('muestra un único botón Expandir en modo compacto y la telemetría horaria con velocidades en el modal inmersivo', () => {
    renderizarSkyMap();

    // Un único botón de expansión visible en vista compacta (en el dock)
    expect(screen.getAllByRole('button', { name: /Expandir/i })).toHaveLength(1);

    // Abrir la Bóveda Inmersiva
    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 110, clientY: 110 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 110, clientY: 110 });

    // En modo inmersivo el dock cambia a Contraer y no existe ningún botón Expandir
    expect(screen.queryByRole('button', { name: /Expandir/i })).toBeNull();
    expect(screen.getByRole('button', { name: /Contraer vista inmersiva/i })).toBeTruthy();

    // Reloj local simulado y estado solar visibles en la franja inferior
    const telemetriaInicial = screen.getByLabelText(/Hora local simulada y estado solar/i);
    const textoInicial = telemetriaInicial.textContent ?? '';
    expect(textoInicial).toMatch(/\d{2}:\d{2}/);
    expect(textoInicial).toMatch(/Sol\s+-?\d+(\.\d+)?°/);

    // Avanzar +1h actualiza la hora simulada mostrada
    fireEvent.click(screen.getByRole('button', { name: '+1h' }));
    const textoTrasMas1h = screen.getByLabelText(/Hora local simulada y estado solar/i).textContent ?? '';
    expect(textoTrasMas1h).toMatch(/\d{2}:\d{2}/);
    expect(textoTrasMas1h).not.toBe(textoInicial);

    // Botones de velocidad (+15 min/s y +1 h/s) interactivos
    const boton15 = screen.getByRole('button', { name: '+15 min/s' });
    const boton60 = screen.getByRole('button', { name: '+1 h/s' });
    expect(boton15.getAttribute('aria-pressed')).toBe('true');
    expect(boton60.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(boton60);
    expect(boton60.getAttribute('aria-pressed')).toBe('true');
    expect(boton15.getAttribute('aria-pressed')).toBe('false');
  });

  it('aplica accent-red-600 en los checkboxes de capas de BarraControlTiempoCapas con Filtro Rojo activo', () => {
    window.localStorage.setItem('skyproject_tema', 'rojo');
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <BarraControlTiempoCapas claseTarjeta="" />
      </ObservatoryProvider>
    );

    const checkboxes = screen.getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(3);
    for (const checkbox of checkboxes) {
      expect(checkbox.className).toContain('accent-red-600');
    }
  });

  it('ofrece accesos rápidos a puntos cardinales (N, E, S, O) en la Bóveda Inmersiva tanto en 2D como en 3D', () => {
    const matchMediaOriginal = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      renderizarSkyMap();

      const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
      fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
      fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 100, clientY: 100 });

      const btnN = screen.getByRole('button', { name: /Orientar vista al Norte/i });
      const btnE = screen.getByRole('button', { name: /Orientar vista al Este/i });
      const btnS = screen.getByRole('button', { name: /Orientar vista al Sur/i });
      const btnO = screen.getByRole('button', { name: /Orientar vista al Oeste/i });

      expect(btnN.getAttribute('aria-pressed')).toBe('true');
      expect(btnE.getAttribute('aria-pressed')).toBe('false');

      // En 2D, pulsar E / S / O orienta inmediatamente hacia ese cardinal
      fireEvent.click(btnE);
      expect(btnE.getAttribute('aria-pressed')).toBe('true');
      expect(btnN.getAttribute('aria-pressed')).toBe('false');

      fireEvent.click(btnS);
      expect(btnS.getAttribute('aria-pressed')).toBe('true');

      // Cambiar a 3D y orientar al Oeste
      fireEvent.click(screen.getByRole('button', { name: /Vista 3D Bóveda/i }));
      fireEvent.click(btnO);
      expect(btnO.getAttribute('aria-pressed')).toBe('true');

      // Centrar vuelve al Norte (0°)
      fireEvent.click(screen.getByRole('button', { name: /Centrar bóveda celeste/i }));
      expect(btnN.getAttribute('aria-pressed')).toBe('true');
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        writable: true,
        value: matchMediaOriginal,
      });
    }
  });

  it('muestra la tarjeta flotante compacta al pulsar un astro antes de abrir la ficha técnica completa', () => {
    const ctxMock = crearMockContextoCanvasSkyMap();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => ctxMock),
    });

    const jupiterEnCenit: CuerpoCeleste = {
      id: 'Jupiter',
      nombre: 'Júpiter',
      tipo: 'planeta',
      altitud: 90,
      acimut: 180,
      direccion: 'S',
      magnitud: -2.4,
      constelacionIAU: 'TAU',
      visible: true,
      color: '#f59e0b',
    };

    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <EstadoObservatorioTest />
        <SkyMap
          bovedaExpandida
          cuerpos={[jupiterEnCenit]}
          estrellas={[]}
          messier={[]}
          constelaciones={[]}
        />
      </ObservatoryProvider>
    );

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Júpiter está en el cenit (90°), que se proyecta exactamente en el centro del lienzo (320, 240)
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 320, clientY: 240 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 320, clientY: 240 });

    // Se selecciona el astro, pero la ficha técnica completa permanece cerrada
    const estado = screen.getByTestId('estado-obs');
    expect(estado.getAttribute('data-astro-id')).toBe('Jupiter');
    expect(estado.getAttribute('data-sheet-open')).toBe('false');

    // Aparece la tarjeta flotante compacta con telemetría y acciones
    const tarjeta = screen.getByRole('region', { name: /Tarjeta de astro seleccionado/i });
    expect(tarjeta.textContent).toContain('Júpiter');
    expect(tarjeta.textContent).toContain('Mag -2.4');
    expect(tarjeta.textContent).toContain('Alt 90.0°');
    expect(tarjeta.textContent).toContain('Az 180.0°');

    // Botón Brújula 3D abre la brújula con el objetivo fijado
    fireEvent.click(screen.getByRole('button', { name: /Apuntar Júpiter en brújula 3D/i }));
    expect(estado.getAttribute('data-brujula-abierta')).toBe('true');

    // Botón principal "Ver ficha técnica" despliega entonces la ficha técnica completa
    fireEvent.click(screen.getByRole('button', { name: /Ver ficha técnica de Júpiter/i }));
    expect(estado.getAttribute('data-sheet-open')).toBe('true');
  });

  it('auto-oculta los controles flotantes tras 3.5 s de inactividad en Bóveda Inmersiva y los restaura al mover el puntero', () => {
    vi.useFakeTimers();
    window.localStorage.setItem('skyproject_tema', 'rojo');

    renderizarSkyMap();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 100, clientY: 100 });

    const dialogo = screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i });
    expect(dialogo.className).toContain('bg-black');
    expect(dialogo.getAttribute('data-controles-ocultos')).toBe('false');

    act(() => {
      vi.advanceTimersByTime(3550);
    });
    expect(dialogo.getAttribute('data-controles-ocultos')).toBe('true');

    // Botón persistente Controles HUD anclado en esquina superior izquierda (sellado en rojo)
    const botonRecuperarHud = screen.getByRole('button', {
      name: /Mostrar controles HUD de la bóveda/i,
    });
    expect(botonRecuperarHud.className).toContain('min-h-11');
    expect(botonRecuperarHud.className).toContain('min-w-11');
    expect(botonRecuperarHud.className).toContain('opacity-75');
    expect(botonRecuperarHud.className).toContain('text-[#ef4444]');

    fireEvent.click(botonRecuperarHud);
    expect(dialogo.getAttribute('data-controles-ocultos')).toBe('false');
    expect(
      screen.queryByRole('button', { name: /Mostrar controles HUD de la bóveda/i })
    ).toBeNull();
  });

  it('selecciona constelación al pulsar su etiqueta, muestra píldoras Messier clicables y activa guía de star-hopping', () => {
    const ctxMock = crearMockContextoCanvasSkyMap();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => ctxMock),
    });

    const orionEnCenit: ConstelacionCalculada = {
      codigo: 'ORI',
      nombreEs: 'Orión',
      nombreLatin: 'Orion',
      estacion: 'Invierno',
      centroAltitud: 90,
      centroAcimut: 180,
      visible: true,
      segmentos: [
        {
          desde: { altitud: 84, acimut: 170 },
          hasta: { altitud: 84, acimut: 190 },
        },
      ],
    };

    const m42Visible: MessierCalculado = {
      id: 'M42',
      nombreNGC: 'NGC 1976',
      nombreComun: 'Nebulosa de Orión',
      tipo: 'Nebulosa',
      magnitud: 4.0,
      raHoras: 5.588,
      decGrados: -5.39,
      constelacionIAU: 'ORI',
      instrumentoMinimo: 'Ojo desnudo',
      tamanoArcmin: '85×60',
      altitud: 45,
      acimut: 182,
      visible: true,
    };

    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <EstadoObservatorioTest />
        <SkyMap
          bovedaExpandida
          cuerpos={[]}
          estrellas={[]}
          messier={[m42Visible]}
          messierCompletos={[m42Visible]}
          constelaciones={[orionEnCenit]}
          constelacionesCompletas={[orionEnCenit]}
        />
      </ObservatoryProvider>
    );

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Pulsa sobre la etiqueta/centroide de Orión en el cenit (320, 240)
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 325, clientY: 242 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 325, clientY: 242 });

    const tarjetaConst = screen.getByRole('region', {
      name: /Tarjeta de constelación seleccionada/i,
    });
    expect(tarjetaConst.textContent).toContain('Orión');
    expect(tarjetaConst.textContent).toContain('ORI');

    // Pulsar la píldora M42 selecciona el objeto Messier y muestra la cadena de star-hopping + toggle
    const pildoraM42 = screen.getByRole('button', {
      name: /Seleccionar M42/i,
    });
    fireEvent.click(pildoraM42);

    const tarjetaAstro = screen.getByRole('region', {
      name: /Tarjeta de astro seleccionado/i,
    });
    expect(tarjetaAstro.textContent).toContain('M42');
    expect(tarjetaAstro.textContent).toContain('Ruta estelar:');

    const botonGuia = screen.getByRole('button', { name: /Ocultar guía de salto estelar/i });
    expect(botonGuia.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(botonGuia);
    expect(
      screen.getByRole('button', { name: /Mostrar guía de salto estelar/i }).getAttribute(
        'aria-pressed'
      )
    ).toBe('false');
  });

  it('ejecuta el Tour nocturno de constelaciones en Bóveda Inmersiva sin auto-ocultar controles y cierra con Escape antes de salir de la bóveda', () => {
    vi.useFakeTimers();

    renderizarSkyMap();

    // Abrir vista inmersiva
    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 100, clientY: 100 });

    const dialogo = screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i });

    // Iniciar Tour nocturno
    const botonTour = screen.getByRole('button', {
      name: /Iniciar tour nocturno de constelaciones/i,
    });
    fireEvent.click(botonTour);

    const barraTour = screen.getByRole('region', {
      name: /Controles del tour nocturno de constelaciones/i,
    });
    expect(barraTour.textContent).toMatch(/Paso 1 de [6-8]/);

    // Avanzar al paso 2
    fireEvent.click(screen.getByRole('button', { name: /Siguiente constelación del tour/i }));
    expect(barraTour.textContent).toMatch(/Paso 2 de [6-8]/);

    // El temporizador de 3.5 s NO oculta los controles mientras el tour está activo
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(dialogo.getAttribute('data-controles-ocultos')).toBe('false');

    // Escape cierra el tour pero mantiene abierta la Bóveda Expandida
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(
      screen.queryByRole('region', { name: /Controles del tour nocturno de constelaciones/i })
    ).toBeNull();
    expect(screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeTruthy();

    // Un segundo Escape cierra entonces la Bóveda Expandida
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
  });

  it('garantiza exclusividad mutua de overlays inferiores (satelite > astro > constelacion > tour > ninguno) sin solapamiento', () => {
    expect(
      resolverOverlayInferiorBoveda({
        hayPaseSatelite: true,
        hayAstroPuntual: true,
        hayConstelacionSeleccionada: true,
        tourActivo: true,
        fichaAbierta: false,
      })
    ).toBe('satelite');
    expect(
      resolverOverlayInferiorBoveda({
        hayPaseSatelite: false,
        hayAstroPuntual: true,
        hayConstelacionSeleccionada: true,
        tourActivo: true,
        fichaAbierta: false,
      })
    ).toBe('astro');
    expect(
      resolverOverlayInferiorBoveda({
        hayPaseSatelite: false,
        hayAstroPuntual: false,
        hayConstelacionSeleccionada: true,
        tourActivo: true,
        fichaAbierta: false,
      })
    ).toBe('constelacion');
    expect(
      resolverOverlayInferiorBoveda({
        hayPaseSatelite: false,
        hayAstroPuntual: false,
        hayConstelacionSeleccionada: false,
        tourActivo: true,
        fichaAbierta: false,
      })
    ).toBe('tour');
    expect(
      resolverOverlayInferiorBoveda({
        hayPaseSatelite: true,
        hayAstroPuntual: true,
        hayConstelacionSeleccionada: true,
        tourActivo: true,
        fichaAbierta: true,
      })
    ).toBe('ninguno');

    // Verificación en el DOM: con Tour activo y al seleccionar un astro puntual, solo se muestra la tarjeta de astro + botón de retorno al tour
    const ctxMock = crearMockContextoCanvasSkyMap();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => ctxMock),
    });

    const jupiterEnCenit: CuerpoCeleste = {
      id: 'Jupiter',
      nombre: 'Júpiter',
      tipo: 'planeta',
      altitud: 90,
      acimut: 180,
      direccion: 'S',
      magnitud: -2.4,
      constelacionIAU: 'TAU',
      visible: true,
      color: '#f59e0b',
    };

    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SkyMap bovedaExpandida cuerpos={[jupiterEnCenit]} estrellas={[]} messier={[]} />
      </ObservatoryProvider>
    );

    fireEvent.click(
      screen.getByRole('button', { name: /Iniciar tour nocturno de constelaciones/i })
    );
    expect(
      screen.getByRole('region', { name: /Controles del tour nocturno de constelaciones/i })
    ).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: /Tarjeta de constelación seleccionada/i })
    ).toBeNull();

    // Tocar Júpiter en el cenit reemplaza el overlay de tour por el de astro (sin colisión)
    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 320, clientY: 240 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 320, clientY: 240 });

    expect(screen.getByRole('region', { name: /Tarjeta de astro seleccionado/i })).toBeTruthy();
    expect(
      screen.queryByRole('region', { name: /Controles del tour nocturno de constelaciones/i })
    ).toBeNull();

    // Pulsar "Volver al tour" restaura el overlay de tour
    fireEvent.click(
      screen.getByRole('button', { name: /Volver al tour nocturno de constelaciones/i })
    );
    expect(
      screen.getByRole('region', { name: /Controles del tour nocturno de constelaciones/i })
    ).toBeTruthy();
    expect(screen.queryByRole('region', { name: /Tarjeta de astro seleccionado/i })).toBeNull();
  });

  it('en móvil/táctil evita expansión accidental en toque simple, amplía radios de captura (< 1.5x), abre por doble toque o botón explícito y aplica safe-area-inset', () => {
    expect(calcularRadiosCapturaCanvas(true, 1.0)).toEqual({
      radioAstroPx: 22,
      radioConstelacionPx: 32,
    });
    expect(calcularRadiosCapturaCanvas(true, 1.8)).toEqual({
      radioAstroPx: 14,
      radioConstelacionPx: 26,
    });
    expect(calcularRadiosCapturaCanvas(false, 1.0)).toEqual({
      radioAstroPx: 14,
      radioConstelacionPx: 26,
    });

    const innerWidthOriginal = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      writable: true,
      value: 375,
    });

    try {
      const { container } = renderizarSkyMap();
      const canvas = screen.getByRole('img', { name: /celeste interactiv/i });

      // Un toque simple en el vacío en móvil NO abre la Bóveda Inmersiva
      fireEvent.pointerDown(canvas, {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 100,
        clientY: 100,
      });
      fireEvent.pointerUp(canvas, {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 100,
        clientY: 100,
      });
      expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();

      // Un segundo toque inmediato (doble toque) sí abre la Bóveda Inmersiva
      fireEvent.pointerDown(canvas, {
        pointerId: 2,
        pointerType: 'touch',
        clientX: 104,
        clientY: 102,
      });
      fireEvent.pointerUp(canvas, {
        pointerId: 2,
        pointerType: 'touch',
        clientX: 104,
        clientY: 102,
      });
      expect(
        screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })
      ).toBeTruthy();

      // Las barras flotantes aplican márgenes seguros safe-area-inset
      const barraSup = container.querySelector('[data-barra-inmersiva="superior"]');
      const barraInf = container.querySelector('[data-barra-inmersiva="inferior"]');
      expect(barraSup?.className).toContain('pt-[max(0.75rem,env(safe-area-inset-top))]');
      expect(barraInf?.className).toContain('pb-[max(0.75rem,env(safe-area-inset-bottom))]');

      // Cerrar y abrir mediante el botón único Expandir del dock
      fireEvent.click(screen.getByRole('button', { name: /Cerrar bóveda inmersiva/i }));
      fireEvent.click(screen.getByRole('button', { name: /Expandir vista inmersiva/i }));
      expect(
        screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })
      ).toBeTruthy();
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        writable: true,
        value: innerWidthOriginal,
      });
    }
  });

  it('muestra la píldora accesible de calibración del magnetómetro AR junto al botón de salir y la sella en rojo en tema="rojo"', async () => {
    const originalDeviceOrientationEvent = globalThis.DeviceOrientationEvent;
    class MockOrientacionAR extends Event {
      readonly webkitCompassHeading?: number;
      readonly webkitCompassAccuracy?: number;
      readonly beta: number;
      readonly gamma: number;

      constructor(
        tipo: string,
        init: { webkitCompassHeading: number; webkitCompassAccuracy: number }
      ) {
        super(tipo);
        this.webkitCompassHeading = init.webkitCompassHeading;
        this.webkitCompassAccuracy = init.webkitCompassAccuracy;
        this.beta = 120;
        this.gamma = 0;
      }
    }

    Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
      configurable: true,
      writable: true,
      value: MockOrientacionAR,
    });
    Object.defineProperty(window, 'isSecureContext', {
      configurable: true,
      value: true,
    });
    window.localStorage.setItem('skyproject_tema', 'rojo');

    try {
      const { container } = renderizarSkyMap();
      const botonApuntar = screen.getByRole('button', {
        name: /Apuntar al cielo con sensores de orientación/i,
      });

      await act(async () => {
        fireEvent.click(botonApuntar);
      });

      act(() => {
        window.dispatchEvent(
          new MockOrientacionAR('deviceorientation', {
            webkitCompassHeading: 90,
            webkitCompassAccuracy: 30,
          })
        );
      });

      const pildora = container.querySelector('[data-calibracion-ar="precision_media"]');
      expect(pildora).toBeTruthy();
      expect(pildora?.getAttribute('role')).toBe('status');
      expect(pildora?.textContent).toContain('Precisión media');
      expect(pildora?.textContent).toContain('±30°');
      expect(pildora?.className).toContain('text-[#ef4444]');
      expect(pildora?.className).toContain('bg-[#450a0a]');
    } finally {
      if (originalDeviceOrientationEvent === undefined) {
        Reflect.deleteProperty(globalThis, 'DeviceOrientationEvent');
      } else {
        Object.defineProperty(globalThis, 'DeviceOrientationEvent', {
          configurable: true,
          writable: true,
          value: originalDeviceOrientationEvent,
        });
      }
    }
  });

  it('pausa el auto-ocultado de 3.5 s mientras la hoja de Capas / Herramientas está abierta en Bóveda Inmersiva y cierra primero la hoja con Escape', () => {
    vi.useFakeTimers();
    renderizarSkyMap();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 100, clientY: 100 });

    const dialogo = screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i });
    const botonCapas = screen.getByRole('button', { name: /Capas \/ Herramientas/i });

    fireEvent.click(botonCapas);
    expect(screen.getByRole('dialog', { name: /Capas y herramientas/i })).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(dialogo.getAttribute('data-controles-ocultos')).toBe('false');

    // Escape cierra primero la hoja de capas y mantiene abierta la bóveda inmersiva
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Capas y herramientas/i })).toBeNull();
    expect(screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeTruthy();

    // Un segundo Escape cierra entonces la bóveda inmersiva
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeNull();
  });

  it('activa la Regla angular desde la hoja de capas, mide entre dos puntos en el lienzo, pausa el auto-ocultado y cierra con Escape', () => {
    vi.useFakeTimers();
    const ctxMock = crearMockContextoCanvasSkyMap();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => ctxMock),
    });

    renderizarSkyMap();

    // Abrir vista inmersiva
    const canvasInicial = screen.getByRole('img', { name: /celeste interactiv/i });
    fireEvent.pointerDown(canvasInicial, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerUp(canvasInicial, { pointerId: 1, clientX: 100, clientY: 100 });

    const dialogo = screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i });

    // Abrir hoja de capas y activar la Regla angular
    fireEvent.click(screen.getByRole('button', { name: /Capas \/ Herramientas/i }));
    fireEvent.click(screen.getByRole('button', { name: /Activar regla de medición angular/i }));

    const tarjetaRegla = screen.getByRole('region', { name: /Regla de medición angular/i });
    expect(tarjetaRegla).toBeTruthy();

    // Mientras la regla angular está activa, el auto-ocultado de 3.5 s permanece pausado
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(dialogo.getAttribute('data-controles-ocultos')).toBe('false');

    // Tocar dos puntos distintos dentro del disco del cielo registra la separación angular
    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 320, clientY: 240 });
    fireEvent.pointerUp(canvas, { pointerId: 2, clientX: 320, clientY: 240 });
    fireEvent.pointerDown(canvas, { pointerId: 3, clientX: 320, clientY: 140 });
    fireEvent.pointerUp(canvas, { pointerId: 3, clientX: 320, clientY: 140 });

    const lectura = tarjetaRegla.querySelector('[data-lectura-regla="true"]');
    expect(lectura?.textContent).toMatch(/\d+\.\d+°\s·\s\d+(?:\.\d+)?'/);

    // Escape cierra la regla angular sin cerrar la Bóveda Inmersiva
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: /Regla de medición angular/i })).toBeNull();
    expect(screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i })).toBeTruthy();
  });

  it('muestra miniatura real offline con filtro rojo en la tarjeta inferior de astro, respaldo onError, transición suave y botón Centrar / Acercar (min-h-11)', () => {
    const ctxMock = crearMockContextoCanvasSkyMap();
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      writable: true,
      value: vi.fn(() => ctxMock),
    });

    window.localStorage.setItem('skyproject_tema', 'rojo');

    const jupiterEnCenit: CuerpoCeleste = {
      id: 'Jupiter',
      nombre: 'Júpiter',
      tipo: 'planeta',
      altitud: 90,
      acimut: 180,
      direccion: 'S',
      magnitud: -2.4,
      constelacionIAU: 'TAU',
      visible: true,
      color: '#f59e0b',
    };

    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SkyMap
          bovedaExpandida
          cuerpos={[jupiterEnCenit]}
          estrellas={[]}
          messier={[]}
          constelaciones={[]}
        />
      </ObservatoryProvider>
    );

    const dialogo = screen.getByRole('dialog', { name: /Bóveda Celeste Expandida/i });
    expect(dialogo.className).toContain('boveda-inmersiva-entrada');
    expect(container.querySelector('filter#filtro-rojo-astronomico')).toBeTruthy();

    const canvas = screen.getByRole('img', { name: /celeste interactiv/i });
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 640,
      height: 480,
      right: 640,
      bottom: 480,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 320, clientY: 240 });
    fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 320, clientY: 240 });

    const tarjeta = screen.getByRole('region', { name: /Tarjeta de astro seleccionado/i });
    expect(tarjeta.className).toContain('tarjeta-inferior-boveda-entrada');

    // Miniatura offline real con filtro SVG monocromático rojo
    const imgJupiter = screen.getByRole('img', {
      name: 'Fotografía real de Júpiter',
    }) as HTMLImageElement;
    expect(imgJupiter.getAttribute('src')).toBe('/astros/jupiter.jpg');
    expect(imgJupiter.style.filter).toMatch(/^url\(["']?#filtro-rojo-astronomico["']?\)$/);

    // Botones táctiles min-h-11 presentes (Centrar / Acercar, Ver ficha completa y cerrar ×)
    const btnCentrar = screen.getByRole('button', {
      name: /Centrar y acercar Júpiter en la bóveda/i,
    });
    const btnFicha = screen.getByRole('button', { name: /Ver ficha técnica de Júpiter/i });
    const btnCerrar = screen.getByRole('button', { name: /Deseleccionar astro/i });
    expect(btnCentrar.className).toContain('min-h-11');
    expect(btnFicha.className).toContain('min-h-11');
    expect(btnCerrar.className).toContain('min-h-11');
    expect(btnCerrar.className).toContain('min-w-11');

    fireEvent.click(btnCentrar);

    // Respaldo limpio ante onError de la fotografía
    fireEvent.error(imgJupiter);
    expect(screen.queryByRole('img', { name: 'Fotografía real de Júpiter' })).toBeNull();
    expect(container.querySelector('[data-respaldo-miniatura="Jupiter"]')).toBeTruthy();
  });
});

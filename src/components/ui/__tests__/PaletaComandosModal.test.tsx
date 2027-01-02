// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

import { useState } from 'react';
import { ObservatoryProvider, useObservatorio } from '../../../context/ObservatoryContext';
import type { ComandoPaleta } from '../../../types/astronomy';
import { Navbar } from '../../Navbar';
import { PaletaComandosModal } from '../PaletaComandosModal';

const FECHA_PRUEBA = new Date('2026-12-01T21:00:00Z');

function SondaObservatorio() {
  const { tema, seccionActiva, brujulaAbierta, astroSeleccionadoId } = useObservatorio();
  return (
    <output data-testid="sonda-observatorio">
      {`${tema}|${seccionActiva}|${brujulaAbierta ? 'brujula' : 'no'}|${astroSeleccionadoId ?? 'ninguno'}`}
    </output>
  );
}

function ArnésPaleta({
  onEjecutarComando,
}: Readonly<{
  onEjecutarComando?: (comando: ComandoPaleta) => void;
}>) {
  const [abierta, setAbierta] = useState(false);
  const [retorno, setRetorno] = useState<HTMLElement | null>(null);

  return (
    <>
      <SondaObservatorio />
      <button
        type="button"
        data-testid="boton-disparador-prueba"
        onClick={(evento) => {
          setRetorno(evento.currentTarget);
          setAbierta(true);
        }}
      >
        Abrir paleta
      </button>
      <PaletaComandosModal
        abierta={abierta}
        onCerrar={() => setAbierta(false)}
        elementoRetornoFoco={retorno}
        onEjecutarComando={onEjecutarComando}
      />
    </>
  );
}

describe('PaletaComandosModal y atajo global Ctrl+K en Navbar', () => {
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

    Object.defineProperty(Element.prototype, 'scrollIntoView', {
      writable: true,
      value: vi.fn(),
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

  it('navega con ArrowDown, ArrowUp, Home, End, ejecuta con Enter y cumple min-h-11 y ARIA', () => {
    const onEjecutar = vi.fn();

    render(
      <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
        <ArnésPaleta onEjecutarComando={onEjecutar} />
      </ObservatoryProvider>
    );

    const disparador = screen.getByTestId('boton-disparador-prueba');
    disparador.focus();
    fireEvent.click(disparador);

    const dialogo = screen.getByRole('dialog');
    expect(dialogo.getAttribute('aria-modal')).toBe('true');

    const combobox = screen.getByRole('combobox');
    expect(document.activeElement).toBe(combobox);

    const opciones = screen.getAllByRole('option');
    expect(opciones).toHaveLength(6);
    for (const opcion of opciones) {
      expect(opcion.className).toContain('min-h-11');
    }

    expect(opciones[0]?.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    expect(opciones[1]?.getAttribute('aria-selected')).toBe('true');
    expect(combobox.getAttribute('aria-activedescendant')).toBe(opciones[1]?.id);

    fireEvent.keyDown(combobox, { key: 'End' });
    expect(opciones[5]?.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    expect(opciones[0]?.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(combobox, { key: 'ArrowUp' });
    expect(opciones[5]?.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(combobox, { key: 'Home' });
    expect(opciones[0]?.getAttribute('aria-selected')).toBe('true');

    // Avanza al segundo elemento (Explorar) y ejecuta con Enter
    fireEvent.keyDown(combobox, { key: 'ArrowDown' });
    fireEvent.keyDown(combobox, { key: 'Enter' });

    expect(onEjecutar).toHaveBeenCalledTimes(1);
    expect(onEjecutar.mock.calls[0]?.[0]?.destinoId).toBe('explorar');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('sonda-observatorio').textContent).toContain('|explorar|');
    // Al ejecutar un comando de navegación/modal no debe robar el foco devolviéndolo al disparador
    expect(document.activeElement).not.toBe(disparador);
  });

  it('cierra con Escape restaurando el foco y bloquea la propagación de atajos 1–4, +, -, 0', () => {
    const oyenteDocumento = vi.fn();
    document.addEventListener('keydown', oyenteDocumento);

    try {
      render(
        <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
          <ArnésPaleta />
        </ObservatoryProvider>
      );

      const disparador = screen.getByTestId('boton-disparador-prueba');
      disparador.focus();
      fireEvent.click(disparador);

      const combobox = screen.getByRole('combobox');
      for (const tecla of ['1', '2', '3', '4', '+', '-', '0']) {
        fireEvent.keyDown(combobox, { key: tecla });
      }
      expect(oyenteDocumento).not.toHaveBeenCalled();

      fireEvent.keyDown(combobox, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.activeElement).toBe(disparador);
    } finally {
      document.removeEventListener('keydown', oyenteDocumento);
    }
  });

  it('muestra vista previa de glosario, resultados de M31 y estado vacío con botón Limpiar búsqueda', () => {
    render(
      <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
        <ArnésPaleta />
      </ObservatoryProvider>
    );

    fireEvent.click(screen.getByTestId('boton-disparador-prueba'));
    const combobox = screen.getByRole('combobox');

    // Filtro por astro Messier M31
    fireEvent.change(combobox, { target: { value: 'M31' } });
    expect(screen.getByRole('option', { name: /M31/i })).toBeTruthy();

    // Filtro por término de glosario NELM -> muestra pie contextual
    fireEvent.change(combobox, { target: { value: 'NELM' } });
    const vistaPrevia = document.querySelector('[data-glosario-vista-previa="true"]');
    expect(vistaPrevia).toBeTruthy();
    expect(vistaPrevia?.textContent).toMatch(/NELM/i);

    // Estado vacío
    fireEvent.change(combobox, { target: { value: 'zzzz-inexistente' } });
    expect(screen.getByText('Sin resultados para «zzzz-inexistente»')).toBeTruthy();

    const botonLimpiar = screen.getByRole('button', { name: 'Limpiar búsqueda' });
    expect(botonLimpiar.className).toContain('min-h-11');
    fireEvent.click(botonLimpiar);

    expect((combobox as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(combobox);
    expect(screen.getAllByRole('option')).toHaveLength(6);
  });

  it('en Navbar, Ctrl+K abre y cierra la paleta diferida manteniendo el disparador accesible', async () => {
    render(
      <ObservatoryProvider fechaInicial={FECHA_PRUEBA}>
        <Navbar
          panelUbicacionAbierto={false}
          onAlternarUbicacion={vi.fn()}
          sesionMeteorosActiva={false}
          totalMeteorosSesion={0}
        />
      </ObservatoryProvider>
    );

    const disparadorNavbar = screen.getByRole('button', {
      name: 'Abrir búsqueda rápida y comandos (Ctrl+K)',
    });
    expect(disparadorNavbar.className).toContain('min-h-11');
    expect(screen.queryByRole('dialog')).toBeNull();

    // Caso 1: el disparador tenía el foco al pulsar Ctrl+K y se cierra con Ctrl+K
    disparadorNavbar.focus();
    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(disparadorNavbar.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(disparadorNavbar);

    // Caso 2: el disparador NO tenía el foco (foco en body), se abre con Ctrl+K y se cierra con Escape
    disparadorNavbar.blur();
    expect(document.activeElement).toBe(document.body);

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(disparadorNavbar);

    // Caso 3: sin foco en el disparador, abrir y cerrar con Ctrl+K devuelve foco al disparador
    disparadorNavbar.blur();
    expect(document.activeElement).toBe(document.body);

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    fireEvent.keyDown(document, { key: 'k', ctrlKey: true });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(disparadorNavbar);
  });
});

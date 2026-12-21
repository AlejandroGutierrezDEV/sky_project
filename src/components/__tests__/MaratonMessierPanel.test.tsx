// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

import { ObservatoryProvider, useObservatorio } from '../../context/ObservatoryContext';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { CLAVE_CUADERNO_OBSERVACION } from '../../hooks/useCuadernoObservacion';
import { CLAVE_PLANIFICADOR_SESION } from '../../hooks/usePlanificadorSesion';
import { CLAVE_TEMA_STORAGE } from '../../hooks/useTemaVisual';
import type { RegistroObservacion, TemaVisual } from '../../types/astronomy';
import { CuadernoObservacionModal } from '../CuadernoObservacionModal';
import { MaratonMessierPanel } from '../MaratonMessierPanel';

function crearRegistroMessier(id: string, astroId: string, nombreAstro: string): RegistroObservacion {
  return {
    id,
    astroId,
    nombreAstro,
    categoriaAstro: 'messier',
    fechaIso: '2026-03-21T22:15:00.000Z',
    claveDiaCivil: '2026-03-21',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid',
    latitud: 40.4168,
    longitud: -3.7038,
    bortle: 5,
    seeing: 4,
    notas: 'Registro de prueba',
  };
}

function renderizarConTema(tema: TemaVisual, nodo: React.ReactNode) {
  window.localStorage.setItem(CLAVE_TEMA_STORAGE, tema);
  return render(
    <ObservatoryProvider fechaInicial={new Date('2026-03-21T22:00:00Z')}>
      {nodo}
    </ObservatoryProvider>
  );
}

describe('MaratonMessierPanel e integración con CuadernoObservacionModal', () => {
  beforeAll(() => {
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
    vi.unstubAllGlobals();
  });

  it('filtra entre Todos, Pendientes y Observados manteniendo atributos ARIA y progreso real', () => {
    window.localStorage.setItem(
      CLAVE_CUADERNO_OBSERVACION,
      JSON.stringify([
        crearRegistroMessier('reg-1', 'm 31', 'M31 · Galaxia de Andrómeda'),
        crearRegistroMessier('reg-2', 'M42', 'M42 · Nebulosa de Orión'),
      ])
    );

    renderizarConTema('oscuro', <MaratonMessierPanel />);

    const barraProgreso = screen.getByRole('progressbar', {
      name: /Progreso global del Maratón Messier/i,
    });
    expect(barraProgreso.getAttribute('aria-valuenow')).toBe('2');
    expect(barraProgreso.getAttribute('aria-valuemax')).toBe('110');

    const tablist = screen.getByRole('tablist', {
      name: /Filtrar objetos Messier por estado/i,
    });
    const tabTodos = within(tablist).getByRole('tab', { name: /Todos/i });
    const tabPendientes = within(tablist).getByRole('tab', { name: /Pendientes/i });
    const tabObservados = within(tablist).getByRole('tab', { name: /Observados/i });
    const panelLista = screen.getByRole('tabpanel', {
      name: /Lista de objetos del Maratón Messier/i,
    });

    expect(tabTodos.getAttribute('aria-selected')).toBe('true');
    expect(panelLista.querySelectorAll('li')).toHaveLength(110);

    act(() => {
      fireEvent.click(tabObservados);
    });
    expect(tabObservados.getAttribute('aria-selected')).toBe('true');
    expect(tabTodos.getAttribute('aria-selected')).toBe('false');
    expect(panelLista.querySelectorAll('li')).toHaveLength(2);
    expect(screen.getByText(/M31 · Galaxia de Andrómeda/i)).toBeTruthy();
    expect(screen.getByText(/M42 · Nebulosa de Orión/i)).toBeTruthy();

    act(() => {
      fireEvent.click(tabPendientes);
    });
    expect(tabPendientes.getAttribute('aria-selected')).toBe('true');
    expect(panelLista.querySelectorAll('li')).toHaveLength(108);
  }, 15_000);

  it('muestra el estado de Maratón completado (110/110) sellado exclusivamente en canal rojo cuando tema="rojo"', () => {
    const registrosCompletos = CATALOGO_MESSIER.map((obj, idx) =>
      crearRegistroMessier(`reg-${idx}`, obj.id, `${obj.id} · ${obj.nombreComun ?? obj.nombreNGC}`)
    );
    window.localStorage.setItem(CLAVE_CUADERNO_OBSERVACION, JSON.stringify(registrosCompletos));

    const { container } = renderizarConTema('rojo', <MaratonMessierPanel />);

    expect(screen.getByText(/¡Maratón Messier completado! \(110 \/ 110\)/i)).toBeTruthy();
    const barraProgreso = screen.getByRole('progressbar', {
      name: /Progreso global del Maratón Messier/i,
    });
    expect(barraProgreso.getAttribute('aria-valuenow')).toBe('110');
    expect(barraProgreso.className).toContain('bg-[#450a0a]');
    expect(barraProgreso.firstElementChild?.className).toContain('bg-[#dc2626]');

    const opciones = container.querySelectorAll('select option');
    expect(opciones.length).toBeGreaterThan(1);
    for (const opcion of opciones) {
      expect(opcion.className).toContain('bg-[#000000]');
      expect(opcion.className).toContain('text-[#ef4444]');
    }

    const html = container.innerHTML;
    expect(html).not.toMatch(/text-white|bg-white|cyan-|sky-|emerald-|amber-|blue-/);
  }, 15_000);

  it('se integra en CuadernoObservacionModal y permite pre-rellenar el formulario desde el Maratón', () => {
    renderizarConTema('oscuro', <CuadernoObservacionModal embebido />);

    const tabMaraton = screen.getByRole('tab', { name: /Maratón Messier/i });
    act(() => {
      fireEvent.click(tabMaraton);
    });

    expect(tabMaraton.getAttribute('aria-selected')).toBe('true');

    const buscador = screen.getByLabelText(/Buscar objeto Messier por código o nombre/i);
    act(() => {
      fireEvent.change(buscador, { target: { value: 'M42' } });
    });

    const botonAnotarM42 = screen.getAllByRole('button', {
      name: /Anotar M42 · Nebulosa de Orión en el cuaderno de campo/i,
    })[0];
    expect(botonAnotarM42).toBeTruthy();

    act(() => {
      fireEvent.click(botonAnotarM42);
    });

    // Vuelve a la pestaña de Bitácora con M42 seleccionado en el formulario
    const tabBitacora = screen.getByRole('tab', { name: /Bitácora/i });
    expect(tabBitacora.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/M42 · Nebulosa de Orión/i)).toBeTruthy();
  }, 15_000);

  it('envía un Messier pendiente al Planificador sin duplicarlo y muestra confirmación inline role="status"', () => {
    renderizarConTema('oscuro', <MaratonMessierPanel />);

    const buscador = screen.getByLabelText(/Buscar objeto Messier por código o nombre/i);
    act(() => {
      fireEvent.change(buscador, { target: { value: 'M42' } });
    });

    const botonEnviar = screen.getAllByRole('button', {
      name: /Enviar M42 · Nebulosa de Orión al planificador de sesión nocturna/i,
    })[0];
    expect(botonEnviar).toBeTruthy();

    act(() => {
      fireEvent.click(botonEnviar);
    });

    const avisoAñadido = screen.getByRole('status');
    expect(avisoAñadido.textContent).toContain('M42 · Nebulosa de Orión');
    expect(avisoAñadido.textContent).toContain('añadido al planificador');

    const guardadosPrimera = JSON.parse(
      window.localStorage.getItem(CLAVE_PLANIFICADOR_SESION) ?? '[]'
    ) as Array<{ id: string }>;
    expect(guardadosPrimera.filter((item) => item.id === 'messier-M42')).toHaveLength(1);

    // Segundo clic: no duplica ni elimina el objetivo del planificador
    act(() => {
      fireEvent.click(botonEnviar);
    });

    const avisoDuplicado = screen.getByRole('status');
    expect(avisoDuplicado.textContent).toContain('ya está incluido en tu planificador');

    const guardadosSegunda = JSON.parse(
      window.localStorage.getItem(CLAVE_PLANIFICADOR_SESION) ?? '[]'
    ) as Array<{ id: string }>;
    expect(guardadosSegunda.filter((item) => item.id === 'messier-M42')).toHaveLength(1);
  }, 15_000);

  it('al pulsar "Ver siguiente en Bóveda" desde el modal del Cuaderno cierra el modal, navega a cielo y selecciona el astro', () => {
    const onCerrarMock = vi.fn();

    function SondaContexto() {
      const { seccionActiva, astroSeleccionadoId, isSheetOpen } = useObservatorio();
      return (
        <output data-testid="sonda-contexto">
          {`${seccionActiva}|${astroSeleccionadoId ?? ''}|${String(isSheetOpen)}`}
        </output>
      );
    }

    renderizarConTema(
      'oscuro',
      <>
        <SondaContexto />
        <CuadernoObservacionModal onCerrar={onCerrarMock} />
      </>
    );

    const tabMaraton = screen.getByRole('tab', { name: /Maratón Messier/i });
    act(() => {
      fireEvent.click(tabMaraton);
    });

    const botonSiguienteBoveda = screen.getByRole('button', {
      name: /en la bóveda celeste con ruta de salto estelar/i,
    });
    expect(botonSiguienteBoveda).toBeTruthy();

    act(() => {
      fireEvent.click(botonSiguienteBoveda);
    });

    expect(onCerrarMock).toHaveBeenCalledTimes(1);
    const estado = screen.getByTestId('sonda-contexto').textContent ?? '';
    expect(estado).toMatch(/^cielo\|M\d+\|false$/);
  }, 15_000);

  it('aplica superficie editorial, foco unificado y min-h-11 en pestañas, buscador, selector de constelación y botones', () => {
    const { container } = renderizarConTema('claro', <MaratonMessierPanel />);

    expect(container.querySelectorAll('.superficie-editorial').length).toBeGreaterThan(0);

    const tabs = screen.getAllByRole('tab');
    expect(tabs.length).toBeGreaterThanOrEqual(3);
    for (const tab of tabs) {
      expect(tab.className).toContain('min-h-11');
      expect(tab.className).toContain('foco-editorial');
      expect(tab.className).not.toContain('lg:min-h-9');
    }

    const buscador = screen.getByLabelText(/Buscar objeto Messier por código o nombre/i);
    expect(buscador.className).toContain('min-h-11');
    expect(buscador.className).toContain('foco-editorial');

    const selectorConstelacion = screen.getByLabelText(/Filtrar por constelación IAU/i);
    expect(selectorConstelacion.className).toContain('min-h-11');
    expect(selectorConstelacion.className).toContain('foco-editorial');

    const botones = screen.getAllByRole('button');
    expect(botones.length).toBeGreaterThan(0);
    for (const boton of botones.slice(0, 10)) {
      expect(boton.className).toContain('min-h-11');
      expect(boton.className).toContain('foco-editorial');
    }
  }, 15_000);

  it('dibuja el anillo radial SVG /110, aplica RejillaEscalonada acotada y respeta prefers-reduced-motion en destellos', () => {
    window.localStorage.setItem(
      CLAVE_CUADERNO_OBSERVACION,
      JSON.stringify([
        crearRegistroMessier('reg-1', 'M31', 'M31 · Galaxia de Andrómeda'),
        crearRegistroMessier('reg-2', 'M42', 'M42 · Nebulosa de Orión'),
      ])
    );

    // En beforeAll de esta suite prefers-reduced-motion está activo: sin destello y trazos en estado final
    const { container, unmount } = renderizarConTema('oscuro', <MaratonMessierPanel />);

    const anillo = container.querySelector('svg[data-anillo-maraton="svg"]');
    expect(anillo).toBeTruthy();
    const trazoAnillo = container.querySelector('[data-trazo="anillo-maraton-progreso"]');
    expect(trazoAnillo).toBeTruthy();
    expect(trazoAnillo?.getAttribute('stroke-dashoffset')).toBe('0');

    const listaEscalonada = container.querySelector('ul[data-rejilla-escalonada="lineal"]');
    expect(listaEscalonada).toBeTruthy();
    expect(listaEscalonada?.getAttribute('data-cinetica-activa')).toBe('true');

    const primerElemento = listaEscalonada?.querySelector('li');
    expect(primerElemento?.className).toContain('entrada-cinetica-activa');
    expect(primerElemento?.className).toContain('tarjeta-interactiva-escritorio');

    const tarjetaProgresoReducida = container.querySelector('[data-destello-hito]');
    expect(tarjetaProgresoReducida?.getAttribute('data-destello-hito')).toBe('inactivo');
    expect(tarjetaProgresoReducida?.className).not.toContain('destello-hito-messier');
    unmount();

    // Con movimiento normal y maratón completo (110/110) en tema rojo: anillo y destello sellados en rojo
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

    const registrosCompletos = CATALOGO_MESSIER.map((obj, idx) =>
      crearRegistroMessier(`reg-full-${idx}`, obj.id, `${obj.id} · ${obj.nombreComun ?? obj.nombreNGC}`)
    );
    window.localStorage.setItem(CLAVE_CUADERNO_OBSERVACION, JSON.stringify(registrosCompletos));

    const { container: contenedorCompleto } = renderizarConTema('rojo', <MaratonMessierPanel />);
    const tarjetaDestello = contenedorCompleto.querySelector('[data-destello-hito="activo"]');
    expect(tarjetaDestello).toBeTruthy();
    expect(tarjetaDestello?.className).toContain('destello-hito-messier');

    const trazoRojo = contenedorCompleto.querySelector('[data-trazo="anillo-maraton-progreso"]');
    expect(trazoRojo?.getAttribute('stroke')).toBe('#ef4444');
    expect(trazoRojo?.getAttribute('stroke-dashoffset')).toBe('0');

    // Restaurar matchMedia original para no contaminar otras pruebas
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
  }, 15_000);
});

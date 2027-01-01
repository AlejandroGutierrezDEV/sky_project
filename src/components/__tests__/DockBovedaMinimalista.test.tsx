// @vitest-environment jsdom

import { useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcularResumenBadgeCapasDock } from '../../hooks/boveda/useOverlaysBoveda';
import {
  DockBovedaMinimalista,
  type DockBovedaMinimalistaProps,
} from '../boveda/DockBovedaMinimalista';

function crearPropsBase(
  parciales: Partial<DockBovedaMinimalistaProps> = {}
): DockBovedaMinimalistaProps {
  return {
    tema: 'oscuro',
    bovedaExpandida: false,
    onAlternarExpansion: vi.fn(),
    modoARActivo: false,
    onAlternarModoAR: vi.fn(),
    panelCapasAbierto: false,
    onAlternarPanelCapas: vi.fn(),
    modoProyeccion: '2d',
    onCambiarModoProyeccion: vi.fn(),
    tourActivo: false,
    onAlternarTour: vi.fn(),
    satelitesVisibles: false,
    onAlternarSatelites: vi.fn(),
    mostrarTimeLapse: false,
    onAlternarTimeLapse: vi.fn(),
    ...parciales,
  };
}

function DockControladoPrueba({
  propsIniciales,
}: Readonly<{ propsIniciales?: Partial<DockBovedaMinimalistaProps> }>) {
  const base = crearPropsBase(propsIniciales);
  const [abierto, setAbierto] = useState(base.panelCapasAbierto);

  return (
    <DockBovedaMinimalista
      {...base}
      panelCapasAbierto={abierto}
      onAlternarPanelCapas={() => {
        base.onAlternarPanelCapas();
        setAbierto((prev) => !prev);
      }}
      onCerrarPanelCapas={() => {
        base.onCerrarPanelCapas?.();
        setAbierto(false);
      }}
    />
  );
}

describe('DockBovedaMinimalista', () => {
  afterEach(() => {
    cleanup();
  });

  it('renderiza exactamente los 3 controles principales (Expandir, Apuntar AR, Capas / Herramientas) con min-h-11 y aria-expanded', () => {
    const props = crearPropsBase();
    render(<DockBovedaMinimalista {...props} />);

    const toolbar = screen.getByRole('toolbar', {
      name: /Controles principales de la bóveda celeste/i,
    });
    expect(toolbar.className).toContain('dock-boveda-flotante');

    const botonesDock = within(toolbar).getAllByRole('button');
    expect(botonesDock).toHaveLength(3);

    const botonExpandir = screen.getByRole('button', { name: /Expandir vista inmersiva/i });
    const botonAR = screen.getByRole('button', {
      name: /Apuntar al cielo con sensores de orientación/i,
    });
    const botonCapas = screen.getByRole('button', { name: /Capas \/ Herramientas/i });

    for (const boton of [botonExpandir, botonAR, botonCapas]) {
      expect(boton.className).toContain('min-h-11');
      expect(boton.className).toContain('min-w-11');
    }

    expect(botonCapas.getAttribute('aria-expanded')).toBe('false');
    expect(botonCapas.getAttribute('aria-controls')).toBeTruthy();

    fireEvent.click(botonExpandir);
    fireEvent.click(botonAR);
    fireEvent.click(botonCapas);

    expect(props.onAlternarExpansion).toHaveBeenCalledTimes(1);
    expect(props.onAlternarModoAR).toHaveBeenCalledTimes(1);
    expect(props.onAlternarPanelCapas).toHaveBeenCalledTimes(1);
  });

  it('despliega la hoja con 2D/3D, Tour, Satélites y Time-Lapse al pulsar Capas / Herramientas y dispara los callbacks', () => {
    const onCambiarModoProyeccion = vi.fn();
    const onAlternarTour = vi.fn();
    const onAlternarSatelites = vi.fn();
    const onAlternarTimeLapse = vi.fn();
    const onToggleConstelaciones = vi.fn();
    const onToggleEstrellas = vi.fn();
    const onToggleMessier = vi.fn();

    render(
      <DockControladoPrueba
        propsIniciales={{
          onCambiarModoProyeccion,
          onAlternarTour,
          onAlternarSatelites,
          onAlternarTimeLapse,
          mostrarConstelaciones: true,
          onToggleConstelaciones,
          mostrarEstrellas: true,
          onToggleEstrellas,
          mostrarMessier: false,
          onToggleMessier,
        }}
      />
    );

    const botonCapas = screen.getByRole('button', { name: /Capas \/ Herramientas/i });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(botonCapas);
    expect(botonCapas.getAttribute('aria-expanded')).toBe('true');

    const hoja = screen.getByRole('dialog', { name: /Capas y herramientas/i });
    expect(hoja.getAttribute('aria-modal')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: /Proyección 3D Bóveda/i }));
    expect(onCambiarModoProyeccion).toHaveBeenCalledWith('3d');

    fireEvent.click(screen.getByRole('button', { name: /Proyección 2D Planisferio/i }));
    expect(onCambiarModoProyeccion).toHaveBeenCalledWith('2d');

    fireEvent.click(
      screen.getByRole('button', { name: /Activar tour nocturno de constelaciones/i })
    );
    expect(onAlternarTour).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole('button', { name: /Alternar pasos visibles de satélites y EEI/i })
    );
    expect(onAlternarSatelites).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Activar simulación Time-Lapse/i }));
    expect(onAlternarTimeLapse).toHaveBeenCalledTimes(1);

    const checkboxes = within(hoja).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(3);
    fireEvent.click(checkboxes[0]);
    expect(onToggleConstelaciones).toHaveBeenCalledWith(false);
  });

  it('cierra la hoja de capas al pulsar Escape', () => {
    render(<DockControladoPrueba propsIniciales={{ panelCapasAbierto: true }} />);

    expect(screen.getByRole('dialog', { name: /Capas y herramientas/i })).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: /Capas y herramientas/i })).toBeNull();
    const botonCapas = screen.getByRole('button', { name: /Capas \/ Herramientas/i });
    expect(botonCapas.getAttribute('aria-expanded')).toBe('false');
  });

  it('en tema="rojo" sella contenedor y botones exclusivamente en espectro rojo sin clases blancas, azules, verdes ni amarillas', () => {
    const props = crearPropsBase({
      tema: 'rojo',
      panelCapasAbierto: true,
      modoARActivo: true,
      tourActivo: true,
      satelitesVisibles: true,
      mostrarTimeLapse: true,
      totalPasosSatelites: 2,
      mostrarConstelaciones: true,
      onToggleConstelaciones: vi.fn(),
      mostrarEstrellas: true,
      onToggleEstrellas: vi.fn(),
      mostrarMessier: true,
      onToggleMessier: vi.fn(),
    });

    const { container } = render(<DockBovedaMinimalista {...props} />);

    const elementosConClase = Array.from(container.querySelectorAll('[class]'));
    const patronColoresProhibidos =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|emerald-|green-|amber-|yellow-|slate-)\b/;

    expect(elementosConClase.length).toBeGreaterThan(0);
    for (const elemento of elementosConClase) {
      const clase = elemento.getAttribute('class') ?? '';
      expect(clase).not.toMatch(patronColoresProhibidos);
    }

    const toolbar = screen.getByRole('toolbar', {
      name: /Controles principales de la bóveda celeste/i,
    });
    expect(toolbar.className).toContain('bg-[#000000]');
    expect(toolbar.className).toContain('text-[#ef4444]');

    const hoja = screen.getByRole('dialog', { name: /Capas y herramientas/i });
    expect(hoja.className).toContain('bg-[#000000]');
    expect(hoja.className).toContain('text-[#ef4444]');
  });

  it('muestra micro-etiquetas de descubrimiento de una línea enlazadas por aria-describedby en la hoja', () => {
    const { container } = render(
      <DockBovedaMinimalista
        {...crearPropsBase({ panelCapasAbierto: true, onCentrarVista: vi.fn() })}
      />
    );

    const textosEsperados: ReadonlyArray<[string, RegExp]> = [
      ['proyeccion', /Proyección cenital o perspectiva del horizonte/],
      ['tour', /Ruta guiada de constelaciones visibles hoy/],
      ['satelites', /Pasos visibles de la EEI y objetos brillantes/],
      ['time-lapse', /Simula el avance del cielo por hora/],
    ];

    for (const [clave, patron] of textosEsperados) {
      const micro = container.querySelector(`[data-micro-etiqueta="${clave}"]`);
      expect(micro).toBeTruthy();
      expect(micro?.textContent ?? '').toMatch(patron);
      expect(micro?.className).toContain('micro-etiqueta-editorial');
      expect(micro?.id).toBeTruthy();
    }

    const relaciones: ReadonlyArray<[RegExp, string]> = [
      [/Proyección 2D Planisferio/i, 'proyeccion'],
      [/Proyección 3D Bóveda/i, 'proyeccion'],
      [/Activar tour nocturno de constelaciones/i, 'tour'],
      [/Alternar pasos visibles de satélites y EEI/i, 'satelites'],
      [/Activar simulación Time-Lapse/i, 'time-lapse'],
    ];
    for (const [nombre, clave] of relaciones) {
      const boton = screen.getByRole('button', { name: nombre });
      const idMicro = container.querySelector(`[data-micro-etiqueta="${clave}"]`)?.id ?? '';
      expect(boton.getAttribute('aria-describedby')).toBe(idMicro);
    }

    const hoja = screen.getByRole('dialog', { name: /Capas y herramientas/i });
    for (const boton of within(hoja).getAllByRole('button')) {
      expect(boton.getAttribute('aria-label')).toBeTruthy();
      expect(boton.className).toContain('min-h-11');
      expect(boton.className).toContain('foco-editorial');
    }
  });

  it('en tema="rojo" las micro-etiquetas y separadores de la hoja usan solo espectro rojo', () => {
    const { container } = render(
      <DockBovedaMinimalista {...crearPropsBase({ tema: 'rojo', panelCapasAbierto: true })} />
    );

    const hoja = screen.getByRole('dialog', { name: /Capas y herramientas/i });
    expect(container.querySelectorAll('[data-micro-etiqueta]')).toHaveLength(4);
    const patronProhibido =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|emerald-|green-|amber-|yellow-|slate-|ring-offset-white)/;
    for (const elemento of Array.from(hoja.querySelectorAll('[class]'))) {
      expect(elemento.getAttribute('class') ?? '').not.toMatch(patronProhibido);
    }
    expect(hoja.innerHTML).toContain('border-[#450a0a]');
  });

  it('muestra el botón Regla angular con min-h-11, aria-pressed, micro-etiqueta editorial y sellado en Filtro Rojo', () => {
    const onAlternarReglaAngular = vi.fn();
    const { container } = render(
      <DockBovedaMinimalista
        {...crearPropsBase({
          tema: 'rojo',
          panelCapasAbierto: true,
          reglaAngularActiva: true,
          onAlternarReglaAngular,
        })}
      />
    );

    const botonRegla = screen.getByRole('button', {
      name: /Desactivar regla de medición angular/i,
    });
    expect(botonRegla.className).toContain('min-h-11');
    expect(botonRegla.getAttribute('aria-pressed')).toBe('true');

    const microRegla = container.querySelector('[data-micro-etiqueta="regla-angular"]');
    expect(microRegla).toBeTruthy();
    expect(microRegla?.className).toContain('micro-etiqueta-editorial');
    expect(botonRegla.getAttribute('aria-describedby')).toBe(microRegla?.id ?? '');

    fireEvent.click(botonRegla);
    expect(onAlternarReglaAngular).toHaveBeenCalledTimes(1);

    const patronProhibido =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|emerald-|green-|amber-|yellow-|slate-)\b/;
    expect(botonRegla.className).not.toMatch(patronProhibido);
  });

  it('oculta el badge con 0 capas activas o cuando la hoja está abierta, y muestra el conteo 1..5 con aria-label descriptivo y min-h-11', () => {
    // 0 capas activas: sin badge y aria-label base
    const { container, rerender } = render(<DockBovedaMinimalista {...crearPropsBase()} />);
    expect(container.querySelector('[data-badge-capas-activas]')).toBeNull();
    const botonSinActivas = screen.getByRole('button', {
      name: /Capas \/ Herramientas de la bóveda/i,
    });
    expect(botonSinActivas.className).toContain('min-h-11');
    expect(botonSinActivas.className).toContain('min-w-11');

    // 1 capa activa (singular)
    rerender(<DockBovedaMinimalista {...crearPropsBase({ tourActivo: true })} />);
    const badge1 = container.querySelector('[data-badge-capas-activas="1"]');
    expect(badge1).toBeTruthy();
    expect(badge1?.textContent).toBe('1');
    expect(badge1?.className).toContain('dato-tabular');
    const boton1 = screen.getByRole('button', {
      name: 'Capas y herramientas (1 activa: Tour nocturno)',
    });
    expect(boton1.className).toContain('min-h-11');

    // 2 capas activas (plural exacto: Satélites, Regla angular)
    rerender(
      <DockBovedaMinimalista
        {...crearPropsBase({ satelitesVisibles: true, reglaAngularActiva: true })}
      />
    );
    const badge2 = container.querySelector('[data-badge-capas-activas="2"]');
    expect(badge2?.textContent).toBe('2');
    expect(
      screen.getByRole('button', {
        name: 'Capas y herramientas (2 activas: Satélites, Regla angular)',
      })
    ).toBeTruthy();

    // 5 capas activas simultáneas + sellado en tema="rojo"
    rerender(
      <DockBovedaMinimalista
        {...crearPropsBase({
          tema: 'rojo',
          tourActivo: true,
          satelitesVisibles: true,
          mostrarTimeLapse: true,
          reglaAngularActiva: true,
          encuadreActivo: true,
        })}
      />
    );
    const badge5 = container.querySelector('[data-badge-capas-activas="5"]');
    expect(badge5?.textContent).toBe('5');
    expect(badge5?.className).toContain('border-[#ef4444]');
    expect(badge5?.className).toContain('bg-[#450a0a]');
    expect(badge5?.className).toContain('text-[#ef4444]');
    expect(
      screen.getByRole('button', {
        name: 'Capas y herramientas (5 activas: Tour nocturno, Satélites, Time-Lapse, Regla angular, Encuadre astrofoto)',
      })
    ).toBeTruthy();

    // Con la hoja desplegada el badge se oculta para evitar ruido redundante
    rerender(
      <DockBovedaMinimalista
        {...crearPropsBase({
          panelCapasAbierto: true,
          satelitesVisibles: true,
          reglaAngularActiva: true,
        })}
      />
    );
    expect(container.querySelector('[data-badge-capas-activas]')).toBeNull();

    // Verificación directa de la función pura calcularResumenBadgeCapasDock
    expect(
      calcularResumenBadgeCapasDock({
        tourActivo: false,
        satelitesActivos: true,
        timeLapseActivo: true,
        reglaAngularActiva: false,
        encuadreAstrofotoActivo: true,
      })
    ).toEqual({
      totalActivas: 3,
      nombresActivos: ['Satélites', 'Time-Lapse', 'Encuadre astrofoto'],
      ariaLabelBotonCapas:
        'Capas y herramientas (3 activas: Satélites, Time-Lapse, Encuadre astrofoto)',
    });
  });

  it('ofrece selector segmentado Limpia / Estándar / Completa con radiogroup, min-h-11, navegación por teclado y sellado en Filtro Rojo', () => {
    const onCambiarDensidadBoveda = vi.fn();
    const { container, rerender } = render(
      <DockBovedaMinimalista
        {...crearPropsBase({
          panelCapasAbierto: true,
          densidadBoveda: 'limpia',
          onCambiarDensidadBoveda,
        })}
      />
    );

    const grupoDensidad = screen.getByRole('radiogroup', {
      name: /Densidad de detalle de la bóveda/i,
    });
    const radios = within(grupoDensidad).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios[0].textContent).toBe('Limpia');
    expect(radios[1].textContent).toBe('Estándar');
    expect(radios[2].textContent).toBe('Completa');

    expect(radios[0].getAttribute('aria-checked')).toBe('true');
    expect(radios[0].getAttribute('tabindex')).toBe('0');
    expect(radios[1].getAttribute('aria-checked')).toBe('false');
    expect(radios[1].getAttribute('tabindex')).toBe('-1');

    for (const radio of radios) {
      expect(radio.className).toContain('min-h-11');
      expect(radio.className).toContain('foco-editorial');
    }

    // Navegación por teclado (ArrowRight -> Estándar, End -> Completa)
    fireEvent.keyDown(radios[0], { key: 'ArrowRight' });
    expect(onCambiarDensidadBoveda).toHaveBeenCalledWith('estandar');

    fireEvent.keyDown(radios[0], { key: 'End' });
    expect(onCambiarDensidadBoveda).toHaveBeenCalledWith('completa');

    fireEvent.click(radios[2]);
    expect(onCambiarDensidadBoveda).toHaveBeenLastCalledWith('completa');

    // Blindaje estricto en tema === 'rojo'
    rerender(
      <DockBovedaMinimalista
        {...crearPropsBase({
          tema: 'rojo',
          panelCapasAbierto: true,
          densidadBoveda: 'completa',
          onCambiarDensidadBoveda,
        })}
      />
    );

    const patronProhibido =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|emerald-|green-|amber-|yellow-|slate-)\b/;
    const grupoRojo = screen.getByRole('radiogroup', {
      name: /Densidad de detalle de la bóveda/i,
    });
    for (const el of [grupoRojo, ...Array.from(grupoRojo.querySelectorAll('[class]'))]) {
      expect(el.getAttribute('class') ?? '').not.toMatch(patronProhibido);
    }
    expect(container.querySelector('[data-descripcion-densidad="completa"]')).toBeTruthy();
  });

  it('renderiza Guías celestes y Retícula visual con min-h-11, roving tabindex, estado vacío de maletín y sellado rojo', () => {
    const onAlternarGuiaCeleste = vi.fn();
    const onCambiarModoReticulaVisual = vi.fn();
    const onConfigurarMaletin = vi.fn();

    const { container, rerender } = render(
      <DockBovedaMinimalista
        {...crearPropsBase({
          panelCapasAbierto: true,
          guiasCelestes: {
            mostrarMeridianoLocal: true,
            mostrarEcuadorCeleste: false,
            mostrarEcliptica: true,
          },
          onAlternarGuiaCeleste,
          modoReticulaVisual: 'ambas',
          onCambiarModoReticulaVisual,
          ocularMaletinDisponible: false,
          onConfigurarMaletin,
        })}
      />
    );

    // La barra principal flotante conserva exactamente los 3 botones compactos
    const toolbar = screen.getByRole('toolbar', {
      name: /Controles principales de la bóveda celeste/i,
    });
    expect(within(toolbar).getAllByRole('button')).toHaveLength(3);

    // Toggles de Guías celestes con aria-pressed y min-h-11
    const btnMeridiano = screen.getByRole('button', {
      name: /Alternar guía del meridiano local/i,
    });
    const btnEcuador = screen.getByRole('button', {
      name: /Alternar guía del ecuador celeste/i,
    });
    const btnEcliptica = screen.getByRole('button', {
      name: /Alternar guía de la eclíptica/i,
    });
    expect(btnMeridiano.getAttribute('aria-pressed')).toBe('true');
    expect(btnEcuador.getAttribute('aria-pressed')).toBe('false');
    expect(btnEcliptica.getAttribute('aria-pressed')).toBe('true');

    for (const btn of [btnMeridiano, btnEcuador, btnEcliptica]) {
      expect(btn.className).toContain('min-h-11');
    }
    fireEvent.click(btnEcuador);
    expect(onAlternarGuiaCeleste).toHaveBeenCalledWith('mostrarEcuadorCeleste');

    // Sin maletín configurado: 'ambas' degrada visualmente a 'telrad', deshabilita 'Ocular maletín' y 'Ambas' y muestra acceso rápido
    const grupoReticula = screen.getByRole('radiogroup', {
      name: /Retícula visual óptica/i,
    });
    const radiosReticula = within(grupoReticula).getAllByRole('radio');
    expect(radiosReticula).toHaveLength(4);
    expect(radiosReticula[1].getAttribute('aria-checked')).toBe('true'); // Telrad
    expect(radiosReticula[2]).toHaveProperty('disabled', true); // Ocular maletín
    expect(radiosReticula[3]).toHaveProperty('disabled', true); // Ambas

    // Teclado salta opciones deshabilitadas (ArrowRight desde Telrad vuelve a Ninguna)
    fireEvent.keyDown(radiosReticula[1], { key: 'ArrowRight' });
    expect(onCambiarModoReticulaVisual).toHaveBeenCalledWith('ninguna');

    expect(container.querySelector('[data-aviso-maletin-vacio="true"]')).toBeTruthy();
    const btnConfigurar = screen.getByRole('button', {
      name: /Configurar maletín óptico en Herramientas/i,
    });
    expect(btnConfigurar.className).toContain('min-h-11');
    fireEvent.click(btnConfigurar);
    expect(onConfigurarMaletin).toHaveBeenCalledTimes(1);

    // Con maletín activo habilita las 4 opciones, muestra etiqueta tabular y sella tema === 'rojo'
    rerender(
      <DockBovedaMinimalista
        {...crearPropsBase({
          tema: 'rojo',
          panelCapasAbierto: true,
          guiasCelestes: {
            mostrarMeridianoLocal: true,
            mostrarEcuadorCeleste: true,
            mostrarEcliptica: true,
          },
          onAlternarGuiaCeleste,
          modoReticulaVisual: 'ocular_maletin',
          onCambiarModoReticulaVisual,
          ocularMaletinDisponible: true,
          etiquetaOcularMaletin: '25 mm · 48× · 1,08°',
        })}
      />
    );

    expect(container.querySelector('[data-aviso-maletin-vacio="true"]')).toBeNull();
    expect(screen.getByText('25 mm · 48× · 1,08°')).toBeTruthy();

    const patronProhibido =
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|emerald-|green-|amber-|yellow-|slate-)\b/;
    const hojaRoja = screen.getByRole('dialog', { name: /Capas y herramientas/i });
    for (const el of Array.from(hojaRoja.querySelectorAll('[class]'))) {
      expect(el.getAttribute('class') ?? '').not.toMatch(patronProhibido);
    }
  });
});

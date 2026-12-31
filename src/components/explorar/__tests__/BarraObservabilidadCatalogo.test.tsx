// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ResumenObservabilidadCatalogo } from '../../../types/astronomy';
import {
  BarraObservabilidadCatalogo,
  InsigniaObservabilidadObjeto,
} from '../BarraObservabilidadCatalogo';

afterEach(() => {
  cleanup();
});

function crearResumenMock(
  parciales?: Partial<ResumenObservabilidadCatalogo>
): ResumenObservabilidadCatalogo {
  return {
    catalogo: 'messier',
    contexto: {
      claveDiaCivil: '2026-10-15',
      zonaHorariaIana: 'Europe/Madrid',
      latitud: 40.42,
      longitud: -3.7,
      escalaBortle: 5,
      nelmEstimada: 5.7,
      iluminacionLunarPorcentaje: 15,
      aperturaMm: 200,
      nombreEquipoActivo: 'Dobson 200/1200',
      firmaPerfilHorizonte: 'despejado',
      horizonteEsDespejado: true,
    },
    modoEquipo: 'telescopio_maletin',
    magnitudLimiteBase: 12.9,
    totalCatalogo: 110,
    totalObservablesNoche: 64,
    totalFacilOModerada: 58,
    totalRetoApertura: 14,
    totalParcialHorizonte: 6,
    totalBloqueadosHorizonte: 12,
    totalNoAlcanzaHorizonte: 20,
    evaluacionesPorId: {},
    ...parciales,
  };
}

describe('BarraObservabilidadCatalogo', () => {
  it('renderiza el resumen contextual con telescopio activo, nota orientativa, conteos tabulares y cambia filtros', () => {
    const onCambiarFiltro = vi.fn();
    const resumen = crearResumenMock();

    render(
      <BarraObservabilidadCatalogo
        resumen={resumen}
        filtroActivo="todos"
        onCambiarFiltro={onCambiarFiltro}
        tema="oscuro"
      />
    );

    expect(screen.getByText(/Dobson 200\/1200 \(200 mm\)/)).toBeTruthy();
    expect(screen.getByText(/Bortle 5 · Lím\. ~12,9 mag \(orientativo\)/)).toBeTruthy();

    const botonTodos = screen.getByRole('button', { name: /Todos\s*\(110\)/i });
    const botonObservables = screen.getByRole('button', {
      name: /Observables hoy\s*\(64\)/i,
    });

    expect(botonTodos.getAttribute('aria-pressed')).toBe('true');
    expect(botonObservables.getAttribute('aria-pressed')).toBe('false');
    expect(botonObservables.className).toContain('min-h-11');
    expect(botonObservables.className).toContain('dato-tabular');

    fireEvent.click(botonObservables);
    expect(onCambiarFiltro).toHaveBeenCalledWith('observables_noche');
  });

  it('muestra aviso discreto de simple vista, botón de equipo y etiqueta de horizonte activo cuando corresponde', () => {
    const onIrAMaletinOptico = vi.fn();
    const resumen = crearResumenMock({
      modoEquipo: 'simple_vista',
      magnitudLimiteBase: 5.7,
      contexto: {
        claveDiaCivil: '2026-10-15',
        zonaHorariaIana: 'Europe/Madrid',
        latitud: 40.42,
        longitud: -3.7,
        escalaBortle: 5,
        nelmEstimada: 5.7,
        iluminacionLunarPorcentaje: 15,
        aperturaMm: null,
        nombreEquipoActivo: null,
        firmaPerfilHorizonte: '0:30|90:25',
        horizonteEsDespejado: false,
      },
    });

    render(
      <BarraObservabilidadCatalogo
        resumen={resumen}
        filtroActivo="bloqueados_horizonte"
        onCambiarFiltro={vi.fn()}
        tema="rojo"
        porcentajeCieloObstruido={34.6}
        onIrAMaletinOptico={onIrAMaletinOptico}
      />
    );

    expect(
      screen.getByText(/Evaluando a simple vista \(sin telescopio activo\)/)
    ).toBeTruthy();
    expect(screen.getByText(/Horizonte activo \(35 %\)/)).toBeTruthy();

    const botonEquipo = screen.getByRole('button', { name: /Configurar equipo/i });
    expect(botonEquipo.className).toContain('min-h-11');
    fireEvent.click(botonEquipo);
    expect(onIrAMaletinOptico).toHaveBeenCalledTimes(1);
  });

  it('renderiza InsigniaObservabilidadObjeto con estado, altitud y hora de culminación IANA', () => {
    render(
      <InsigniaObservabilidadObjeto
        tema="claro"
        evaluacion={{
          id: 'M31',
          catalogo: 'messier',
          estado: 'facil',
          etiquetaCorta: 'Fácil',
          motivoPrincipal: 'Buena altura y holgura orientativa',
          observableEstaNoche: true,
          altitudMaximaGrados: 72.4,
          altitudHorizonteEnCulminacionGrados: 0,
          horaCulminacion: '23:45',
          ventanaInicioHora: '21:00',
          ventanaFinHora: '04:00',
          magnitudAparente: 3.4,
          magnitudLimiteEstimada: 12.9,
          margenMagnitud: 7.2,
          penalizacionExtensionMag: 2.3,
          riesgoLunarEtiqueta: 'Bajo',
        }}
      />
    );

    const insignia = screen.getByText(/Fácil · Máx 72° \(23:45\)/);
    expect(insignia).toBeTruthy();
    expect(insignia.className).toContain('dato-tabular');
  });

  it('muestra acciones de puente (Enviar top N al plan y Hoja de campo) con min-h-11 y aviso role="status"', () => {
    const onEnviarLoteAlPlan = vi.fn();
    const onAbrirHojaCampo = vi.fn();

    render(
      <BarraObservabilidadCatalogo
        resumen={crearResumenMock()}
        filtroActivo="observables_noche"
        onCambiarFiltro={vi.fn()}
        tema="oscuro"
        cantidadLoteSeleccionable={8}
        totalObjetivosEnPlan={0}
        onEnviarLoteAlPlan={onEnviarLoteAlPlan}
        onAbrirHojaCampo={onAbrirHojaCampo}
        mensajeEstadoPuente="8 objetivos añadidos al plan."
      />
    );

    const botonLote = screen.getByRole('button', { name: /Enviar top 8 al plan/i });
    const botonHoja = screen.getByRole('button', { name: /Hoja de campo/i });

    expect(botonLote.hasAttribute('disabled')).toBe(false);
    expect(botonHoja.hasAttribute('disabled')).toBe(false);
    expect(botonLote.className).toContain('min-h-11');
    expect(botonLote.className).toContain('dato-tabular');
    expect(botonHoja.className).toContain('min-h-11');

    fireEvent.click(botonLote);
    fireEvent.click(botonHoja);
    expect(onEnviarLoteAlPlan).toHaveBeenCalledTimes(1);
    expect(onAbrirHojaCampo).toHaveBeenCalledTimes(1);

    const aviso = screen.getByRole('status');
    expect(aviso.getAttribute('aria-live')).toBe('polite');
    expect(aviso.textContent).toContain('8 objetivos añadidos al plan.');
  });

  it('deshabilita el envío de lote y hoja de campo cuando hay 0 candidatos observables y sin objetivos en el plan', () => {
    render(
      <BarraObservabilidadCatalogo
        resumen={crearResumenMock({ totalObservablesNoche: 0 })}
        filtroActivo="bloqueados_horizonte"
        onCambiarFiltro={vi.fn()}
        tema="rojo"
        cantidadLoteSeleccionable={0}
        totalObjetivosEnPlan={0}
        onEnviarLoteAlPlan={vi.fn()}
        onAbrirHojaCampo={vi.fn()}
      />
    );

    const botonLote = screen.getByRole('button', { name: /Enviar top 0 al plan/i });
    const botonHoja = screen.getByRole('button', { name: /Hoja de campo/i });

    expect(botonLote.hasAttribute('disabled')).toBe(true);
    expect(botonHoja.hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Sin candidatos observables con el filtro actual/i)).toBeTruthy();
  });
});

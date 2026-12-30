// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../utils/exportarCalendarioIcs', async () => {
  const real = await vi.importActual<typeof import('../../../utils/exportarCalendarioIcs')>(
    '../../../utils/exportarCalendarioIcs'
  );
  return {
    ...real,
    descargarArchivoIcs: vi.fn(() => true),
  };
});

import type {
  CandidatoVentanaNocturna,
  ResumenVentanasOptimas,
} from '../../../types/astronomy';
import { descargarArchivoIcs } from '../../../utils/exportarCalendarioIcs';
import { construirSubtituloVentanaSinDuplicados } from '../../../utils/formatoCieloUi';
import { AlertaVentanaOptima } from '../AlertaVentanaOptima';

const VENTANA_MEJOR_OFFLINE: CandidatoVentanaNocturna = {
  claveDiaCivil: '2026-08-14',
  inicioIso: '2026-08-14T20:30:00.000Z',
  finIso: '2026-08-15T03:00:00.000Z',
  duracionMinutos: 390,
  puntuacionTotal: 86,
  puntuacionAstronomica: 86,
  nivel: 'optima',
  iluminacionLunarPorcentaje: 4,
  lunaBajoHorizontePorcentaje: 100,
  fuenteNubes: 'solo_astronomica',
  nubosidadMediaPorcentaje: null,
  factorLimitanteTexto: 'Cálculo astronómico offline (sin previsión de nubes)',
  esMejorVentana: true,
};

const VENTANA_NUBES_48H: CandidatoVentanaNocturna = {
  claveDiaCivil: '2026-08-12',
  inicioIso: '2026-08-12T20:30:00.000Z',
  finIso: '2026-08-13T03:00:00.000Z',
  duracionMinutos: 390,
  puntuacionTotal: 42,
  puntuacionAstronomica: 82,
  nivel: 'limitada',
  iluminacionLunarPorcentaje: 1,
  lunaBajoHorizontePorcentaje: 100,
  fuenteNubes: 'open_meteo_48h',
  nubosidadMediaPorcentaje: 78,
  factorLimitanteTexto: 'Nubosidad prevista alta (78%)',
  esMejorVentana: false,
};

const RESUMEN_RECOMENDADO: ResumenVentanasOptimas = {
  claveDiaCivilBase: '2026-08-12',
  zonaHorariaIANA: 'Europe/Madrid',
  diasEvaluados: 7,
  mejorVentana: VENTANA_MEJOR_OFFLINE,
  ventanas: [VENTANA_NUBES_48H, VENTANA_MEJOR_OFFLINE],
  alertaRecomendada: true,
  motivoSinAlerta: null,
  tienePrevisionNubes: true,
};

const RESUMEN_SIN_ALERTA: ResumenVentanasOptimas = {
  claveDiaCivilBase: '2026-08-12',
  zonaHorariaIANA: 'Europe/Madrid',
  diasEvaluados: 7,
  mejorVentana: { ...VENTANA_NUBES_48H, esMejorVentana: true },
  ventanas: [{ ...VENTANA_NUBES_48H, esMejorVentana: true }],
  alertaRecomendada: false,
  motivoSinAlerta:
    'Nubosidad prevista alta (78%); ninguna noche alcanza 65/100. La menos desfavorable es 2026-08-12 (42/100).',
  tienePrevisionNubes: false,
};

describe('Componente AlertaVentanaOptima', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renderiza en modo resumen con cuenta atrás IANA, etiqueta offline, botones min-h-11 y confirmación inline .ics', () => {
    const onVerSieteNoches = vi.fn();

    render(
      <AlertaVentanaOptima
        resumen={RESUMEN_RECOMENDADO}
        tema="oscuro"
        nombreObservatorio="Camp de Morvedre"
        modo="resumen"
        onVerSieteNoches={onVerSieteNoches}
      />
    );

    expect(screen.getByText('Mejor ventana (7 noches)')).toBeTruthy();
    expect(screen.getByText('En 2 días')).toBeTruthy();
    expect(screen.getByText('Offline astronómico')).toBeTruthy();
    expect(screen.getByText(/86\/100/)).toBeTruthy();
    // No debe duplicar el aviso offline cuando factorLimitanteTexto coincide
    const parrafoOffline = screen.getByText(
      'Cálculo astronómico offline (sin previsión de nubes)'
    );
    expect(parrafoOffline.textContent).toBe(
      'Cálculo astronómico offline (sin previsión de nubes)'
    );
    expect(parrafoOffline.textContent).not.toContain('·');

    const botonIcs = screen.getByRole('button', { name: /Agendar aviso \.ics/i });
    const botonVer = screen.getByRole('button', { name: /Ver 7 noches/i });
    expect(botonIcs.className).toContain('min-h-11');
    expect(botonVer.className).toContain('min-h-11');

    fireEvent.click(botonVer);
    expect(onVerSieteNoches).toHaveBeenCalledTimes(1);

    fireEvent.click(botonIcs);
    expect(descargarArchivoIcs).toHaveBeenCalledTimes(1);

    const estado = screen.getByRole('status');
    expect(estado.textContent).toContain('2026-08-14');
    expect(estado.textContent).toContain('.ics');

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('muestra el motivo útil cuando ninguna noche alcanza el umbral sin ocultar Ver 7 noches', () => {
    const onVerSieteNoches = vi.fn();

    render(
      <AlertaVentanaOptima
        resumen={RESUMEN_SIN_ALERTA}
        tema="claro"
        modo="resumen"
        onVerSieteNoches={onVerSieteNoches}
      />
    );

    expect(screen.getByText(/ninguna noche alcanza 65\/100/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Ver 7 noches/i })).toBeTruthy();
  });

  it('renderiza en modo lista con las noches, destaca la mejor noche y permite exportar .ics por noche', () => {
    render(
      <AlertaVentanaOptima
        resumen={RESUMEN_RECOMENDADO}
        tema="oscuro"
        nombreObservatorio="Madrid"
        modo="lista"
      />
    );

    expect(screen.getByText('Ventanas óptimas (7 noches)')).toBeTruthy();
    expect(screen.getByText('Mejor noche')).toBeTruthy();
    expect(screen.getByText(/Nubes 48 h · 78%/)).toBeTruthy();
    expect(screen.getByText('Offline astronómico')).toBeTruthy();

    const botonesIcs = screen.getAllByRole('button', { name: /Exportar recordatorio \.ics/i });
    expect(botonesIcs).toHaveLength(2);
    for (const boton of botonesIcs) {
      expect(boton.className).toContain('min-h-11');
    }

    fireEvent.click(botonesIcs[0]);
    expect(descargarArchivoIcs).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toContain('2026-08-12');
  });

  it('sella completamente ambos modos en negro puro y espectro rojo cuando tema="rojo"', () => {
    const { container: cResumen } = render(
      <AlertaVentanaOptima
        resumen={RESUMEN_RECOMENDADO}
        tema="rojo"
        modo="resumen"
        onVerSieteNoches={vi.fn()}
      />
    );
    expect(cResumen.innerHTML).not.toMatch(
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|teal-|emerald-|green-|amber-|yellow-|slate-)/
    );

    cleanup();

    const { container: cLista } = render(
      <AlertaVentanaOptima
        resumen={RESUMEN_SIN_ALERTA}
        tema="rojo"
        modo="lista"
      />
    );
    expect(cLista.innerHTML).not.toMatch(
      /\b(?:text-white|bg-white|border-white|sky-|blue-|cyan-|teal-|emerald-|green-|amber-|yellow-|slate-)/
    );
  });

  it('deduplica correctamente construirSubtituloVentanaSinDuplicados sin separadores huérfanos', () => {
    expect(
      construirSubtituloVentanaSinDuplicados([
        'Cálculo astronómico offline (sin previsión de nubes)',
        '  cálculo   astronómico offline (sin previsión de nubes) ',
      ])
    ).toBe('Cálculo astronómico offline (sin previsión de nubes)');

    expect(
      construirSubtituloVentanaSinDuplicados([
        'Cálculo astronómico offline (sin previsión de nubes)',
        'Cálculo astronómico offline',
      ])
    ).toBe('Cálculo astronómico offline (sin previsión de nubes)');

    expect(
      construirSubtituloVentanaSinDuplicados([
        null,
        undefined,
        '   ',
        'Nubes 48 h · 12%',
        '',
        'Cielo oscuro y despejado',
      ])
    ).toBe('Nubes 48 h · 12% · Cielo oscuro y despejado');

    expect(construirSubtituloVentanaSinDuplicados([null, undefined, ''])).toBe('');
  });

  it('muestra ambos fragmentos en solo_astronomica cuando el factor limitante aporta información distinta y conserva open_meteo_48h', () => {
    render(
      <AlertaVentanaOptima
        resumen={{
          ...RESUMEN_RECOMENDADO,
          mejorVentana: {
            ...VENTANA_MEJOR_OFFLINE,
            factorLimitanteTexto: 'Presencia lunar moderada (42% iluminada)',
          },
        }}
        tema="oscuro"
        modo="resumen"
      />
    );

    expect(
      screen.getByText(
        'Cálculo astronómico offline (sin previsión de nubes) · Presencia lunar moderada (42% iluminada)'
      )
    ).toBeTruthy();

    cleanup();

    render(
      <AlertaVentanaOptima
        resumen={{
          ...RESUMEN_RECOMENDADO,
          mejorVentana: {
            ...VENTANA_NUBES_48H,
            puntuacionTotal: 84,
            nivel: 'optima',
            nubosidadMediaPorcentaje: 12,
            factorLimitanteTexto: 'Cielo oscuro y despejado, ventana óptima',
            esMejorVentana: true,
          },
        }}
        tema="oscuro"
        modo="resumen"
      />
    );

    expect(screen.getByText('Nubes 48 h · 12%')).toBeTruthy();
    expect(screen.getByText('Cielo oscuro y despejado, ventana óptima')).toBeTruthy();
  });
});

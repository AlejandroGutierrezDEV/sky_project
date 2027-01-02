// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  MetadatosExportacionSesion,
  ObjetivoPlanificado,
  Ubicacion,
} from '../../../types/astronomy';
import * as descargaArchivo from '../../../utils/descargaArchivo';
import { limpiarCacheCurvasAltitud } from '../../../utils/astronomia/curvaAltitud';
import { limpiarCacheHojaCampo } from '../../../utils/astronomia/hojaCampo';
import { limpiarCacheOptimizadorSesion } from '../../../utils/astronomia/optimizadorSesion';
import { PERFIL_HORIZONTE_DESPEJADO } from '../../../utils/astronomia/perfilHorizonte';
import { PlanificadorSesionModal } from '../../PlanificadorSesionModal';
import { HojaCampoModal } from '../HojaCampoModal';
import { OptimizadorSesionPanel } from '../OptimizadorSesionPanel';

const UBICACION_MADRID: Ubicacion = {
  nombre: 'Madrid (Observatorio)',
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 657,
  timezone: 'Europe/Madrid',
  bortle: 4,
};

const OBJETIVO_M42: ObjetivoPlanificado = {
  id: 'M42',
  codigo: 'M42',
  nombre: 'Nebulosa de Orión',
  categoria: 'messier',
  constelacion: 'Orión',
  raHoras: 5.5881,
  decGrados: -5.3911,
  magnitud: 4.0,
  horaCulminacion: new Date('2026-12-30T23:30:00Z'),
  altitudMaximaGrados: 44.2,
  estadoVisibilidad: 'optimo_noche',
  etiquetaHoraria: '00:30 (Alt. máx 44°)',
  observado: false,
  notas: 'Comprobar Trapecio',
};

const METADATOS_SESION: MetadatosExportacionSesion = {
  fecha: new Date('2026-12-30T22:30:00Z'),
  ubicacionNombre: UBICACION_MADRID.nombre,
  timezone: 'Europe/Madrid',
  bortle: 4,
  faseLunar: 'Cuarto menguante',
};

vi.mock('../../../context/ObservatoryContext', () => ({
  useObservatorio: () => ({
    tema: 'oscuro',
    ubicacion: UBICACION_MADRID,
    coordenadasEstables: UBICACION_MADRID,
    fechaSeleccionada: new Date('2026-12-30T22:30:00Z'),
    claveDiaCivil: '2026-12-30',
    bortleActual: 4,
    datosLunares: { faseNombre: 'Cuarto menguante', iluminacion: 0.35, altitudGrados: -10 },
    meteo: null,
    favoritos: [],
    objetivosPlanificados: [OBJETIVO_M42],
    idsEnSesion: new Set(['M42']),
    metadatosSesion: METADATOS_SESION,
    perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    resumenPerfilHorizonte: {
      esDespejado: true,
      altitudMinimaGrados: 0,
      altitudMaximaGrados: 0,
      altitudMediaGrados: 0,
      porcentajeCieloObstruido: 0,
      firma: 'despejado',
    },
    maletinOptico: {
      version: 1,
      telescopios: [],
      oculares: [],
      barlows: [],
      camaras: [],
      telescopioActivoId: null,
      ocularAId: null,
      ocularBId: null,
      barlowActivoId: null,
      camaraActivaId: null,
      actualizadoIso: '2026-12-30T18:00:00.000Z',
    },
    resumenTrenOpticoActivo: {
      telescopio: null,
      ocularA: null,
      ocularB: null,
      barlow: null,
      camara: null,
      etiquetaVisualCuaderno: null,
      etiquetaAstrofotoCuaderno: null,
    },
    marcarObservado: vi.fn(),
    actualizarNota: vi.fn(),
    toggleObjetivo: vi.fn(),
    limpiarSesion: vi.fn(),
    localizarObjetivoEnMapa: vi.fn(),
    cerrarPlanificador: vi.fn(),
    setSeccionActiva: vi.fn(),
    actualizarUbicacion: vi.fn(),
    establecerFecha: vi.fn(),
    aplicarPresetHorizonte: vi.fn(),
    actualizarSectorHorizonte: vi.fn(),
    rotarPerfilHorizonte: vi.fn(),
    restablecerPerfilHorizonte: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  limpiarCacheCurvasAltitud();
  limpiarCacheHojaCampo();
  limpiarCacheOptimizadorSesion();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Integración Exportar .ics en Planificador, Optimizador y Hoja de Campo', () => {
  it('PlanificadorSesionModal: deshabilita Exportar .ics sin objetivos y exporta con aviso role="status" y limpieza de timer al desmontar', () => {
    vi.useFakeTimers();
    const espiaClearTimeout = vi.spyOn(globalThis, 'clearTimeout');
    const espiaDescarga = vi
      .spyOn(descargaArchivo, 'descargarArchivoTextoLocal')
      .mockReturnValue(true);

    // 1. Sin objetivos -> botón deshabilitado
    const { unmount: unmountVacio } = render(
      <PlanificadorSesionModal
        tema="oscuro"
        objetivos={[]}
        metadatos={METADATOS_SESION}
        embebido
      />
    );
    const botonDeshabilitado = screen.getByRole('button', { name: /Exportar \.ics/i });
    expect((botonDeshabilitado as HTMLButtonElement).disabled).toBe(true);
    unmountVacio();

    // 2. Con objetivo observable -> botón habilitado, descarga .ics y limpia timer al desmontar
    const { unmount } = render(
      <PlanificadorSesionModal
        tema="oscuro"
        objetivos={[OBJETIVO_M42]}
        metadatos={METADATOS_SESION}
        embebido
      />
    );
    const botonIcs = screen.getByRole('button', { name: /Exportar \.ics/i });
    expect((botonIcs as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(botonIcs);

    expect(espiaDescarga).toHaveBeenCalledTimes(1);
    expect(espiaDescarga).toHaveBeenCalledWith(
      expect.stringContaining('BEGIN:VCALENDAR'),
      'considera-astro-sesion-2026-12-30.ics',
      'text/calendar;charset=utf-8'
    );
    const aviso = screen.getByRole('status');
    expect(aviso.textContent).toContain('considera-astro-sesion-2026-12-30.ics');

    unmount();
    expect(espiaClearTimeout).toHaveBeenCalled();
  });

  it('OptimizadorSesionPanel: genera secuencia, exporta .ics optimizado con aviso role="status" y limpia timer al desmontar', () => {
    vi.useFakeTimers();
    const espiaClearTimeout = vi.spyOn(globalThis, 'clearTimeout');
    const espiaDescarga = vi
      .spyOn(descargaArchivo, 'descargarArchivoTextoLocal')
      .mockReturnValue(true);

    const { unmount } = render(
      <OptimizadorSesionPanel
        tema="oscuro"
        ubicacion={UBICACION_MADRID}
        claveDiaCivil="2026-12-30"
        idsEnSesion={new Set()}
        perfilHorizonte={PERFIL_HORIZONTE_DESPEJADO}
        onCargarEnPlanificador={vi.fn(() => 0)}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Generar secuencia óptima/i }));

    const botonIcs = screen.getByRole('button', { name: /Exportar \.ics/i });
    expect((botonIcs as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(botonIcs);

    expect(espiaDescarga).toHaveBeenCalledTimes(1);
    expect(espiaDescarga).toHaveBeenCalledWith(
      expect.stringContaining('BEGIN:VALARM'),
      'considera-astro-sesion-2026-12-30-optimizada.ics',
      'text/calendar;charset=utf-8'
    );
    const avisos = screen.getAllByRole('status');
    expect(
      avisos.some((el) =>
        el.textContent?.includes('considera-astro-sesion-2026-12-30-optimizada.ics')
      )
    ).toBe(true);

    unmount();
    expect(espiaClearTimeout).toHaveBeenCalled();
  });

  it('HojaCampoModal: deshabilita Exportar .ics en plan vacío y exporta .ics con confirmación inline al tener objetivos', () => {
    vi.useFakeTimers();
    const espiaClearTimeout = vi.spyOn(globalThis, 'clearTimeout');
    const espiaDescarga = vi
      .spyOn(descargaArchivo, 'descargarArchivoTextoLocal')
      .mockReturnValue(true);

    const { unmount: unmountVacio } = render(
      <HojaCampoModal
        tema="oscuro"
        objetivos={[]}
        ubicacion={UBICACION_MADRID}
        claveDiaCivil="2026-12-30"
        onCerrar={vi.fn()}
      />
    );
    expect((screen.getByRole('button', { name: /Exportar \.ics/i }) as HTMLButtonElement).disabled).toBe(
      true
    );
    unmountVacio();

    const { unmount } = render(
      <HojaCampoModal
        tema="oscuro"
        objetivos={[OBJETIVO_M42]}
        ubicacion={UBICACION_MADRID}
        claveDiaCivil="2026-12-30"
        onCerrar={vi.fn()}
      />
    );

    const botonIcs = screen.getByRole('button', { name: /Exportar \.ics/i });
    expect((botonIcs as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(botonIcs);

    expect(espiaDescarga).toHaveBeenCalledTimes(1);
    expect(espiaDescarga).toHaveBeenCalledWith(
      expect.stringContaining('BEGIN:VCALENDAR'),
      'considera-astro-sesion-2026-12-30-hoja-campo.ics',
      'text/calendar;charset=utf-8'
    );
    expect(screen.getByRole('status').textContent).toContain(
      'considera-astro-sesion-2026-12-30-hoja-campo.ics'
    );

    unmount();
    expect(espiaClearTimeout).toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  MaletinOpticoUsuario,
  ObjetivoPlanificado,
  Ubicacion,
} from '../../../types/astronomy';
import * as descargaArchivo from '../../../utils/descargaArchivo';
import { limpiarCacheHojaCampo } from '../../../utils/astronomia/hojaCampo';
import { PERFIL_HORIZONTE_DESPEJADO } from '../../../utils/astronomia/perfilHorizonte';
import { HojaCampoModal } from '../HojaCampoModal';

const UBICACION_MOCK: Ubicacion = {
  nombre: 'Observatorio Teide',
  latitud: 28.3,
  longitud: -16.51,
  altitud: 2390,
  timezone: 'Atlantic/Canary',
  bortle: 2,
};

const MALETIN_MOCK: MaletinOpticoUsuario = {
  version: 1,
  telescopios: [
    {
      id: 'tel-1',
      nombre: 'Newton 150/750',
      aperturaMm: 150,
      focalMm: 750,
    },
  ],
  oculares: [
    {
      id: 'oc-25',
      nombre: 'Plössl 25 mm',
      focalMm: 25,
      campoAparenteGrados: 52,
    },
    {
      id: 'oc-10',
      nombre: 'Plössl 10 mm',
      focalMm: 10,
      campoAparenteGrados: 52,
    },
  ],
  barlows: [],
  camaras: [],
  telescopioActivoId: 'tel-1',
  ocularAId: 'oc-25',
  ocularBId: 'oc-10',
  barlowActivoId: null,
  camaraActivaId: null,
  actualizadoIso: '2026-01-15T18:00:00.000Z',
};

const OBJETIVOS_MOCK: ObjetivoPlanificado[] = [
  {
    id: 'M42',
    codigo: 'M42',
    nombre: 'Nebulosa de Orión',
    categoria: 'messier',
    constelacion: 'Orión',
    raHoras: 5.5881,
    decGrados: -5.3911,
    magnitud: 4.0,
    horaCulminacion: new Date('2026-01-15T22:30:00Z'),
    altitudMaximaGrados: 56.3,
    estadoVisibilidad: 'optimo_noche',
    etiquetaHoraria: '22:30 (Alt. máx 56°)',
    observado: false,
    notas: 'Comprobar el Trapecio',
  },
];

vi.mock('../../../context/ObservatoryContext', () => ({
  useObservatorio: () => ({
    tema: 'oscuro',
    objetivosPlanificados: OBJETIVOS_MOCK,
    coordenadasEstables: UBICACION_MOCK,
    claveDiaCivil: '2026-01-15',
    bortleActual: 2,
    datosLunares: { faseNombre: 'Luna nueva', iluminacion: 0.04, altitudGrados: -30 },
    perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    maletinOptico: MALETIN_MOCK,
  }),
}));

afterEach(() => {
  cleanup();
  limpiarCacheHojaCampo();
  document.body.removeAttribute('data-imprimiendo-hoja-campo');
  document.body.removeAttribute('data-modo-impresion-hoja-campo');
  vi.restoreAllMocks();
});

describe('HojaCampoModal', () => {
  it('renderiza objetivos, mini-curva SVG, star-hopping, equipo activo y toggles interactivos', () => {
    const onCerrar = vi.fn();
    const { container } = render(
      <HojaCampoModal
        tema="oscuro"
        objetivos={OBJETIVOS_MOCK}
        ubicacion={UBICACION_MOCK}
        claveDiaCivil="2026-01-15"
        bortle={2}
        perfilHorizonte={PERFIL_HORIZONTE_DESPEJADO}
        maletinOptico={MALETIN_MOCK}
        onCerrar={onCerrar}
      />
    );

    const dialogo = screen.getByRole('dialog');
    expect(dialogo.getAttribute('aria-labelledby')).toBeTruthy();
    expect(dialogo.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByText('ConSidera Astro')).toBeTruthy();
    expect(screen.getByText(/M42 · Nebulosa de Orión/)).toBeTruthy();
    expect(screen.getByRole('img', { name: /Mini-curva nocturna de M42/i })).toBeTruthy();
    expect(screen.getByText(/Star-hopping:/i)).toBeTruthy();
    expect(screen.getByText(/Newton 150\/750/)).toBeTruthy();

    // Verifica ergonomía táctil (min-h-11) y dígitos tabulares (.dato-tabular)
    expect(container.querySelectorAll('.min-h-11').length).toBeGreaterThan(5);
    expect(container.querySelectorAll('.dato-tabular').length).toBeGreaterThan(2);

    // Toggle Mini-curvas
    const checkMiniCurvas = screen.getByLabelText('Mini-curvas');
    fireEvent.click(checkMiniCurvas);
    expect(screen.queryByRole('img', { name: /Mini-curva nocturna de M42/i })).toBeNull();

    // Toggle Star-hopping
    const checkStarHopping = screen.getByLabelText('Star-hopping');
    fireEvent.click(checkStarHopping);
    expect(screen.queryByText(/Star-hopping:/i)).toBeNull();

    // Toggle Equipo activo
    const checkEquipo = screen.getByLabelText('Equipo activo');
    fireEvent.click(checkEquipo);
    expect(screen.queryByText(/Equipo activo:/i)).toBeNull();

    // Selector de filas manuscritas 0 / 4 / 8
    expect(screen.getByText(/Registro manuscrito en campo \(4 filas\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '8' }));
    expect(screen.getByText(/Registro manuscrito en campo \(8 filas\)/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '0' }));
    expect(screen.queryByText(/Registro manuscrito en campo/i)).toBeNull();
  });

  it('renderiza plantilla manuscrita en blanco y aviso role="status" cuando el plan está vacío', () => {
    render(
      <HojaCampoModal
        tema="rojo"
        objetivos={[]}
        ubicacion={UBICACION_MOCK}
        claveDiaCivil="2026-01-15"
        onCerrar={vi.fn()}
      />
    );

    const aviso = screen.getByRole('status');
    expect(aviso.textContent).toContain('plantilla de registro manuscrito en blanco');
    expect(screen.getByText(/Registro manuscrito en campo \(4 filas\)/i)).toBeTruthy();

    // Al seleccionar 0 con plan vacío, mantiene 8 filas para la plantilla en blanco
    fireEvent.click(screen.getByRole('button', { name: '0' }));
    expect(screen.getByText(/Registro manuscrito en campo \(8 filas\)/i)).toBeTruthy();
  });

  it('invoca descargaArchivo.ts con confirmación inline y limpia data-imprimiendo-hoja-campo tras imprimir', () => {
    const espiaDescarga = vi
      .spyOn(descargaArchivo, 'descargarArchivoTextoLocal')
      .mockReturnValue(true);
    const espiaPrint = vi.spyOn(window, 'print').mockImplementation(() => undefined);

    render(
      <HojaCampoModal
        tema="claro"
        objetivos={OBJETIVOS_MOCK}
        ubicacion={UBICACION_MOCK}
        claveDiaCivil="2026-01-15"
        onCerrar={vi.fn()}
      />
    );

    // Descargar .md
    fireEvent.click(screen.getByRole('button', { name: /Descargar \.md/i }));
    expect(espiaDescarga).toHaveBeenCalledTimes(1);
    expect(espiaDescarga).toHaveBeenCalledWith(
      expect.stringContaining('ConSidera Astro'),
      'considera-astro-hoja-campo-2026-01-15.md',
      'text/markdown;charset=utf-8'
    );
    expect(screen.getByRole('status').textContent).toContain(
      'considera-astro-hoja-campo-2026-01-15.md'
    );

    // Imprimir / Guardar PDF
    fireEvent.click(screen.getByRole('button', { name: /Imprimir \/ Guardar PDF/i }));
    expect(espiaPrint).toHaveBeenCalledTimes(1);
    expect(document.body.getAttribute('data-imprimiendo-hoja-campo')).toBe('true');
    expect(document.body.getAttribute('data-modo-impresion-hoja-campo')).toBe('tinta_ahorro');

    // El evento afterprint limpia los atributos temporales del body
    window.dispatchEvent(new Event('afterprint'));
    expect(document.body.getAttribute('data-imprimiendo-hoja-campo')).toBeNull();
    expect(document.body.getAttribute('data-modo-impresion-hoja-campo')).toBeNull();
  });
});

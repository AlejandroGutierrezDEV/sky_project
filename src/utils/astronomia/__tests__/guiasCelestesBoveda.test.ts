import { describe, expect, it, vi } from 'vitest';
import type {
  MaletinOpticoUsuario,
  ParametrosProyeccionBoveda,
} from '../../../types/astronomy';
import {
  CONFIGURACION_GUIAS_CELESTES_INICIAL,
  DIAMETROS_TELRAD_GRADOS,
  calcularMarcasMeridianoLocal,
  calcularSegmentosEcliptica,
  calcularSegmentosEcuadorCeleste,
  calcularSegmentosGuiasCelestesBoveda,
  calcularSegmentosMeridianoLocal,
  construirDatosReticulaOpticaBoveda,
  obtenerOblicuidadVerdaderaEclipticaGrados,
  tieneTrenOpticoVisualDisponible,
} from '../guiasCelestesBoveda';
import {
  MALETIN_OPTICO_VACIO,
  agregarBarlow,
  agregarOcular,
  agregarTelescopio,
  seleccionarEquipoActivo,
} from '../maletinOptico';
import { calcularMetricasOpticas } from '../opticaTelescopio';
import { construirPerfilDesdePreset } from '../perfilHorizonte';
import {
  dibujarGuiasCelestesBoveda,
  dibujarReticulaOpticaVisualBoveda,
} from '../../skyCanvasRenderer';
import { normalizarDeltaAngularDeg } from '../../skyProjection';

function crearMockCanvasRojo() {
  const coloresUsados: string[] = [];
  let fillActual = '';
  let strokeActual = '';

  const ctx = {
    get fillStyle() {
      return fillActual;
    },
    set fillStyle(v: string) {
      fillActual = v;
      if (typeof v === 'string') coloresUsados.push(v);
    },
    get strokeStyle() {
      return strokeActual;
    },
    set strokeStyle(v: string) {
      strokeActual = v;
      if (typeof v === 'string') coloresUsados.push(v);
    },
    lineWidth: 1,
    lineCap: 'round' as CanvasLineCap,
    lineJoin: 'round' as CanvasLineJoin,
    globalAlpha: 1,
    font: '10px monospace',
    textAlign: 'center' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    measureText: vi.fn((texto: string) => ({ width: texto.length * 6.5 })),
  } as unknown as CanvasRenderingContext2D;

  return { ctx, coloresUsados };
}

function esColorRojoONegroEstricto(color: string): boolean {
  const limpio = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(limpio)) {
    const r = Number.parseInt(limpio.slice(1, 3), 16);
    const g = Number.parseInt(limpio.slice(3, 5), 16);
    const b = Number.parseInt(limpio.slice(5, 7), 16);
    if (r === 0 && g === 0 && b === 0) return true;
    return r > g && r > b && g <= 80 && b <= 80;
  }
  const m = limpio.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)$/
  );
  if (m) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    if (r === 0 && g === 0 && b === 0) return true;
    return r > g && r > b && g <= 80 && b <= 80;
  }
  return false;
}

const PARAMETROS_LIENZO_2D: ParametrosProyeccionBoveda = {
  modo: '2d',
  tamanoLogico: 640,
  anchoLogico: 640,
  altoLogico: 640,
  centroX: 320,
  centroY: 320,
  radioHorizonte: 270,
  azimutCamaraDeg: 0,
  altitudCamaraDeg: 25,
  nivelZoom: 1,
  desplazamientoX: 0,
  desplazamientoY: 0,
  incluirBajoHorizonte: false,
};

const PARAMETROS_LIENZO_3D: ParametrosProyeccionBoveda = {
  ...PARAMETROS_LIENZO_2D,
  modo: '3d',
  azimutCamaraDeg: 180,
};

describe('guiasCelestesBoveda — geometría astronómica y retículas ópticas SSOT', () => {
  const fechaPrueba = new Date('2026-12-30T22:30:00Z');
  const latMadrid = 40.4168;
  const lonMadrid = -3.7038;

  it('devuelve [] en O(1) cuando las tres guías celestes están desactivadas', () => {
    const resultado = calcularSegmentosGuiasCelestesBoveda({
      configuracion: CONFIGURACION_GUIAS_CELESTES_INICIAL,
      fecha: fechaPrueba,
      latitud: latMadrid,
      longitud: lonMadrid,
    });
    expect(resultado).toEqual([]);
  });

  it('calcula la oblicuidad verdadera de la eclíptica (~23.44°) vía astronomy-engine y recorta curvas sin saltos bajo el horizonte', () => {
    const oblicuidad = obtenerOblicuidadVerdaderaEclipticaGrados(fechaPrueba);
    expect(oblicuidad).toBeGreaterThan(23.4);
    expect(oblicuidad).toBeLessThan(23.5);

    const ecuador = calcularSegmentosEcuadorCeleste(fechaPrueba, latMadrid, lonMadrid);
    const ecliptica = calcularSegmentosEcliptica(fechaPrueba, latMadrid, lonMadrid);

    expect(ecuador.length).toBeGreaterThan(0);
    expect(ecliptica.length).toBeGreaterThan(0);

    // En Madrid (lat ~40.42°), el Ecuador celeste culmina a ~(90 - 40.42) = 49.58° (+ refracción)
    const maxAltEcuador = Math.max(
      ...ecuador.flatMap((seg) => seg.puntos.map((p) => p.altitud))
    );
    expect(maxAltEcuador).toBeCloseTo(90 - latMadrid, 0);

    // La eclíptica en una noche de invierno boreal alcanza ~(90 - 40.42 + 23.44) ≈ 73°
    const maxAltEcliptica = Math.max(
      ...ecliptica.flatMap((seg) => seg.puntos.map((p) => p.altitud))
    );
    expect(maxAltEcliptica - maxAltEcuador).toBeGreaterThan(22);
    expect(maxAltEcliptica - maxAltEcuador).toBeLessThan(24.5);

    // Ningún punto cae bajo el horizonte ni presenta saltos rectos falsos entre Este y Oeste
    for (const seg of [...ecuador, ...ecliptica]) {
      expect(seg.puntos.length).toBeGreaterThanOrEqual(2);
      for (let i = 0; i < seg.puntos.length; i += 1) {
        const pt = seg.puntos[i];
        expect(pt.altitud).toBeGreaterThanOrEqual(0);
        expect(pt.altitud).toBeLessThanOrEqual(90);
        if (i > 0) {
          const prev = seg.puntos[i - 1];
          // Muestras contiguas a ~3.75° esféricos nunca saltan 90°+ por debajo del horizonte
          if (pt.altitud < 75 && prev.altitud < 75) {
            expect(
              Math.abs(normalizarDeltaAngularDeg(prev.azimut, pt.azimut))
            ).toBeLessThan(35);
          }
        }
      }
    }
  });

  it('divide el meridiano local exactamente en la silueta de perfilHorizonte y marca 30°/60°/90°', () => {
    const despejado = calcularSegmentosMeridianoLocal();
    expect(despejado).toHaveLength(1);
    expect(despejado[0].sobreHorizonteLocal).toBe(true);
    expect(despejado[0].puntos[0]).toEqual({ azimut: 0, altitud: 0 });
    expect(
      despejado[0].puntos.some((p) => p.altitud === 90)
    ).toBe(true);
    expect(
      despejado[0].puntos[despejado[0].puntos.length - 1]
    ).toEqual({ azimut: 180, altitud: 0 });

    // Con perfil urbano_balcon (N=65°, S=15°) separa los 2 extremos ocultos y el arco central despejado
    const perfilBalcon = construirPerfilDesdePreset('urbano_balcon');
    const conObstaculos = calcularSegmentosMeridianoLocal(perfilBalcon);
    expect(conObstaculos).toHaveLength(3);
    expect(conObstaculos[0].sobreHorizonteLocal).toBe(false);
    expect(conObstaculos[0].puntos[conObstaculos[0].puntos.length - 1]).toEqual({
      azimut: 0,
      altitud: 65,
    });
    expect(conObstaculos[1].sobreHorizonteLocal).toBe(true);
    expect(conObstaculos[1].puntos[0]).toEqual({ azimut: 0, altitud: 65 });
    expect(
      conObstaculos[1].puntos[conObstaculos[1].puntos.length - 1]
    ).toEqual({ azimut: 180, altitud: 15 });
    expect(conObstaculos[2].sobreHorizonteLocal).toBe(false);

    const marcas = calcularMarcasMeridianoLocal(perfilBalcon);
    expect(marcas).toHaveLength(5);
    // A 30° y 60° Norte (obstáculo 65°) quedan ocultas; cenit 90° y 30°/60° Sur (obstáculo 15°) quedan visibles
    const marca30N = marcas.find((m) => m.azimut === 0 && m.altitud === 30);
    const marca60N = marcas.find((m) => m.azimut === 0 && m.altitud === 60);
    const marcaCenit = marcas.find((m) => m.altitud === 90);
    const marca30S = marcas.find((m) => m.azimut === 180 && m.altitud === 30);
    expect(marca30N?.sobreHorizonteLocal).toBe(false);
    expect(marca60N?.sobreHorizonteLocal).toBe(false);
    expect(marcaCenit?.sobreHorizonteLocal).toBe(true);
    expect(marca30S?.sobreHorizonteLocal).toBe(true);
  });

  it('resuelve Telrad (0.5°/2°/4°) con MALETIN_OPTICO_VACIO y degrada limpiamente ocular_maletin y ambas', () => {
    expect(tieneTrenOpticoVisualDisponible(MALETIN_OPTICO_VACIO)).toBe(false);

    const telradEnObjetivo = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'telrad',
      maletinOptico: MALETIN_OPTICO_VACIO,
      objetivoSeleccionado: { id: 'M42', azimut: 168.4, altitud: 41.2 },
      centroCamara: { azimut: 180, altitud: 25 },
    });
    expect(telradEnObjetivo.modo).toBe('telrad');
    expect(telradEnObjetivo.objetivoId).toBe('M42');
    expect(telradEnObjetivo.centroAzimut).toBe(168.4);
    expect(telradEnObjetivo.centroAltitud).toBe(41.2);
    expect(telradEnObjetivo.diametrosTelradGrados).toEqual(DIAMETROS_TELRAD_GRADOS);
    expect(telradEnObjetivo.campoOcularGrados).toBeNull();

    // Si el astro seleccionado está bajo el horizonte (< 0°), usa el centro actual de cámara
    const objetivoBajoHorizonte = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'telrad',
      maletinOptico: MALETIN_OPTICO_VACIO,
      objetivoSeleccionado: { id: 'M31', azimut: 320, altitud: -8.5 },
      centroCamara: { azimut: 185, altitud: 38 },
    });
    expect(objetivoBajoHorizonte.objetivoId).toBeNull();
    expect(objetivoBajoHorizonte.centroAzimut).toBe(185);
    expect(objetivoBajoHorizonte.centroAltitud).toBe(38);

    // Con maletín vacío: 'ambas' degrada a 'telrad' y 'ocular_maletin' degrada a 'ninguna'
    const degradadoAmbas = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'ambas',
      maletinOptico: MALETIN_OPTICO_VACIO,
      centroCamara: { azimut: 180, altitud: 45 },
    });
    expect(degradadoAmbas.modo).toBe('telrad');
    expect(degradadoAmbas.campoOcularGrados).toBeNull();

    const degradadoOcular = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'ocular_maletin',
      maletinOptico: MALETIN_OPTICO_VACIO,
      centroCamara: { azimut: 180, altitud: 45 },
    });
    expect(degradadoOcular.modo).toBe('ninguna');
    expect(degradadoOcular.etiquetaOcular).toBeNull();
  });

  it('calcula FOV, aumentos y pupila de salida del ocular activo delegando exactamente en opticaTelescopio.ts', () => {
    let maletin: MaletinOpticoUsuario = MALETIN_OPTICO_VACIO;
    maletin = agregarTelescopio(
      maletin,
      {
        id: 'tubo-dobson',
        nombre: 'Dobson 200/1200',
        aperturaMm: 200,
        focalMm: 1200,
      },
      '2026-12-30T20:00:00Z'
    ).maletin;
    maletin = agregarOcular(
      maletin,
      {
        id: 'oc-25',
        nombre: 'Plössl 25 mm',
        focalMm: 25,
        campoAparenteGrados: 52,
      },
      '2026-12-30T20:00:00Z'
    ).maletin;

    expect(tieneTrenOpticoVisualDisponible(maletin)).toBe(true);

    const esperadoSinBarlow = calcularMetricasOpticas({
      aperturaMm: 200,
      focalTuboMm: 1200,
      focalOcularMm: 25,
      fovAparenteGrados: 52,
      barlow: 1,
    });

    const datosOcular = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'ocular_maletin',
      maletinOptico: maletin,
      centroCamara: { azimut: 180, altitud: 50 },
    });
    expect(datosOcular.modo).toBe('ocular_maletin');
    expect(datosOcular.aumentoOcular).toBeCloseTo(esperadoSinBarlow.aumentos, 2);
    expect(datosOcular.campoOcularGrados).toBeCloseTo(
      esperadoSinBarlow.campoRealGrados,
      3
    );
    expect(datosOcular.pupilaSalidaMm).toBeCloseTo(
      esperadoSinBarlow.pupilaSalidaMm,
      2
    );
    expect(datosOcular.etiquetaOcular).toBe('25 mm · 48× · 1,08°');

    // Al activar una lente Barlow 2× se duplica el aumento y se divide por 2 el campo real
    maletin = agregarBarlow(
      maletin,
      { id: 'barlow-2x', nombre: 'Barlow 2×', factor: 2 },
      '2026-12-30T20:05:00Z'
    ).maletin;
    maletin = seleccionarEquipoActivo(
      maletin,
      'barlow',
      'barlow-2x',
      '2026-12-30T20:05:00Z'
    );

    const datosConBarlow = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'ambas',
      maletinOptico: maletin,
      centroCamara: { azimut: 180, altitud: 50 },
    });
    expect(datosConBarlow.modo).toBe('ambas');
    expect(datosConBarlow.aumentoOcular).toBe(96);
    expect(datosConBarlow.campoOcularGrados).toBeCloseTo(52 / 96, 3);
    expect(datosConBarlow.etiquetaOcular).toContain('96×');
  });

  it('renderiza guías y retículas en 2D/3D (mira discreta a 1.0×, anillos a escala con zoom >= 2.0×) selladas al espectro rojo puro', () => {
    const segmentos = calcularSegmentosGuiasCelestesBoveda({
      configuracion: {
        mostrarMeridianoLocal: true,
        mostrarEcuadorCeleste: true,
        mostrarEcliptica: true,
      },
      fecha: fechaPrueba,
      latitud: latMadrid,
      longitud: lonMadrid,
      perfilHorizonte: construirPerfilDesdePreset('montana_valle'),
    });

    const mockGuiasRojo = crearMockCanvasRojo();
    const etiquetasGuias = dibujarGuiasCelestesBoveda(
      mockGuiasRojo.ctx,
      segmentos,
      PARAMETROS_LIENZO_3D,
      'rojo',
      1,
      { altitudSolDeg: -24, azimutSolDeg: 290 },
      construirPerfilDesdePreset('montana_valle')
    );
    expect(etiquetasGuias.map((e) => e.texto)).toEqual(
      expect.arrayContaining(['Meridiano', 'Ecuador', 'Eclíptica'])
    );
    for (const color of mockGuiasRojo.coloresUsados) {
      expect(esColorRojoONegroEstricto(color)).toBe(true);
    }
    for (const etiq of etiquetasGuias) {
      expect(esColorRojoONegroEstricto(etiq.color)).toBe(true);
    }

    // Durante el día atenúa las guías y suprime etiquetas secundarias para no ensuciar la cúpula
    const mockGuiasDia = crearMockCanvasRojo();
    const etiquetasDia = dibujarGuiasCelestesBoveda(
      mockGuiasDia.ctx,
      segmentos,
      PARAMETROS_LIENZO_3D,
      'oscuro',
      1,
      { altitudSolDeg: 35, azimutSolDeg: 170 }
    );
    expect(etiquetasDia).toEqual([]);

    const datosTelrad = construirDatosReticulaOpticaBoveda({
      modoSolicitado: 'telrad',
      maletinOptico: MALETIN_OPTICO_VACIO,
      centroCamara: { azimut: 180, altitud: 45 },
    });

    // A zoom panorámico 1.0× en lienzo compacto (< 14 px para 4°) dibuja mira discreta y aviso de zoom
    const mockPanoramico = crearMockCanvasRojo();
    const parametrosCompactos: ParametrosProyeccionBoveda = {
      ...PARAMETROS_LIENZO_2D,
      tamanoLogico: 360,
      anchoLogico: 360,
      altoLogico: 360,
      centroX: 180,
      centroY: 180,
      radioHorizonte: 150,
      nivelZoom: 1,
    };
    const etiquetas1x = dibujarReticulaOpticaVisualBoveda(
      mockPanoramico.ctx,
      datosTelrad,
      parametrosCompactos,
      'rojo',
      true,
      1
    );
    expect(etiquetas1x.map((e) => e.texto)).toContain(
      'Acerca zoom para ver Telrad a escala'
    );
    for (const color of mockPanoramico.coloresUsados) {
      expect(esColorRojoONegroEstricto(color)).toBe(true);
    }

    // Al acercar zoom (>= 3.0× -> anillo exterior >= 14 px) proyecta los 3 anillos concéntricos reales
    const mockZoom = crearMockCanvasRojo();
    const etiquetas3x = dibujarReticulaOpticaVisualBoveda(
      mockZoom.ctx,
      datosTelrad,
      { ...PARAMETROS_LIENZO_3D, nivelZoom: 3.5 },
      'rojo',
      true,
      3.5
    );
    expect(etiquetas3x.map((e) => e.texto)).toContain('Telrad 0,5° · 2° · 4°');
    for (const color of mockZoom.coloresUsados) {
      expect(esColorRojoONegroEstricto(color)).toBe(true);
    }
    for (const etiq of etiquetas3x) {
      expect(esColorRojoONegroEstricto(etiq.color)).toBe(true);
    }
  });
});

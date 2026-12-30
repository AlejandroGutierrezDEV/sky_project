import { describe, expect, it, vi } from 'vitest';
import type {
  ConfiguracionEncuadreBoveda,
  ConstelacionCalculada,
  ConstelacionInteractivaMapa,
  CuerpoCeleste,
  EstrellaCalculada,
  MessierCalculado,
  ParametrosProyeccionBoveda,
  PuntoTrayectoria,
  RutaStarHopping,
} from '../../types/astronomy';
import { obtenerPaletaCeleste } from '../../theme/celestialPalettes';
import {
  calcularPerfilLodBoveda,
  generarMicroCampoEstelar,
  limpiarCacheMicroCampoEstelar,
} from '../astronomia/lodBoveda';
import { construirPerfilDesdePreset } from '../astronomia/perfilHorizonte';
import {
  NODOS_VIA_LACTEA_J2000,
  OPACIDAD_MAXIMA_VIA_LACTEA,
  RADIO_CAPTURA_HOVER_PX,
  RADIO_RETENCION_HOVER_PX,
  UMBRAL_ZOOM_OCULTAR_OBSERVADOR,
  adaptarPuntoProyectado,
  calcularEscalaFuenteZoom,
  calcularMicroCampoHorizontal,
  calcularNodosViaLacteaHorizontales,
  calcularOpacidadIconoObservador,
  calcularParametrosCupulaBortle,
  convertirRutaStarHoppingAHorizontal,
  dibujarBaseMapa2D,
  dibujarBaseMapa3D,
  dibujarConstelacionResaltada,
  dibujarConstelaciones,
  dibujarCuerpos,
  dibujarEstrellas,
  dibujarEtiquetasPrioritarias,
  dibujarIndicadorHover,
  dibujarMarcadorObservador,
  dibujarMessier,
  dibujarMicroCampoEstelar,
  dibujarReglaAngularBoveda,
  dibujarReticulaEncuadreBoveda,
  dibujarReticulaSeleccion,
  dibujarRutaStarHopping,
  dibujarSiluetaHorizonteLocal,
  dibujarTrayectoria,
  dibujarViaLacteaSutil,
  limpiarCacheViaLacteaOffscreen,
  obtenerBufferViaLacteaOffscreen,
  obtenerColorEstrellaBV,
  resolverAstroHoverConHisteresis,
  type ConstelacionInteractiva,
  type EtiquetaPendiente,
  type ObjetoHover,
  type PuntoProyectado,
} from '../skyCanvasRenderer';
import { proyectarCoordenadasHorizontalesBase } from '../skyProjection';

interface RegistroContextoCanvas {
  ctx: CanvasRenderingContext2D;
  coloresUsados: string[];
  textosDibujados: string[];
  llamadasSave: number;
  llamadasRestore: number;
  elipsesDibujadas: number;
  arcosDibujados: number;
}

function crearMockContexto2D(): RegistroContextoCanvas {
  const coloresUsados: string[] = [];
  const textosDibujados: string[] = [];
  const registro: Omit<RegistroContextoCanvas, 'ctx'> = {
    coloresUsados,
    textosDibujados,
    llamadasSave: 0,
    llamadasRestore: 0,
    elipsesDibujadas: 0,
    arcosDibujados: 0,
  };

  let fillActual: string | CanvasGradient | CanvasPattern = '';
  let strokeActual: string | CanvasGradient | CanvasPattern = '';
  let shadowActual = 'rgba(0, 0, 0, 0)';

  const mock = {
    get fillStyle(): string | CanvasGradient | CanvasPattern {
      return fillActual;
    },
    set fillStyle(valor: string | CanvasGradient | CanvasPattern) {
      fillActual = valor;
      if (typeof valor === 'string') {
        coloresUsados.push(valor);
      }
    },
    get strokeStyle(): string | CanvasGradient | CanvasPattern {
      return strokeActual;
    },
    set strokeStyle(valor: string | CanvasGradient | CanvasPattern) {
      strokeActual = valor;
      if (typeof valor === 'string') {
        coloresUsados.push(valor);
      }
    },
    lineWidth: 1,
    lineJoin: 'miter' as CanvasLineJoin,
    lineCap: 'butt' as CanvasLineCap,
    miterLimit: 10,
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left' as CanvasTextAlign,
    textBaseline: 'alphabetic' as CanvasTextBaseline,
    get shadowColor(): string {
      return shadowActual;
    },
    set shadowColor(valor: string) {
      shadowActual = valor;
      if (valor !== 'rgba(0, 0, 0, 0)' && valor !== 'transparent') {
        coloresUsados.push(valor);
      }
    },
    shadowBlur: 0,
    save: vi.fn(() => {
      registro.llamadasSave += 1;
    }),
    restore: vi.fn(() => {
      registro.llamadasRestore += 1;
    }),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(() => {
      registro.arcosDibujados += 1;
    }),
    ellipse: vi.fn(() => {
      registro.elipsesDibujadas += 1;
    }),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn((texto: string) => {
      textosDibujados.push(texto);
    }),
    strokeText: vi.fn(),
    measureText: vi.fn((texto: string) => ({ width: texto.length * 7 })),
    createRadialGradient: vi.fn(() => ({
      addColorStop: vi.fn((_offset: number, color: string) => {
        coloresUsados.push(color);
      }),
    })),
    createLinearGradient: vi.fn(() => ({
      addColorStop: vi.fn((_offset: number, color: string) => {
        coloresUsados.push(color);
      }),
    })),
  };

  return {
    ctx: mock as unknown as CanvasRenderingContext2D,
    get coloresUsados() {
      return registro.coloresUsados;
    },
    get textosDibujados() {
      return registro.textosDibujados;
    },
    get llamadasSave() {
      return registro.llamadasSave;
    },
    get llamadasRestore() {
      return registro.llamadasRestore;
    },
    get elipsesDibujadas() {
      return registro.elipsesDibujadas;
    },
    get arcosDibujados() {
      return registro.arcosDibujados;
    },
  };
}

function esColorValidoEnFiltroRojo(color: string): boolean {
  const limpio = color.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(limpio)) {
    const r = Number.parseInt(limpio.slice(1, 3), 16);
    const g = Number.parseInt(limpio.slice(3, 5), 16);
    const b = Number.parseInt(limpio.slice(5, 7), 16);
    if (r === 0 && g === 0 && b === 0) return true;
    return r > g && r > b && g <= 180 && b <= 180;
  }
  const matchRgba = limpio.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*[\d.]+)?\s*\)$/
  );
  if (matchRgba) {
    const r = Number(matchRgba[1]);
    const g = Number(matchRgba[2]);
    const b = Number(matchRgba[3]);
    if (r === 0 && g === 0 && b === 0) return true;
    return r > g && r > b && g <= 180 && b <= 180;
  }
  return false;
}

const PARAMETROS_2D: ParametrosProyeccionBoveda = {
  modo: '2d',
  tamanoLogico: 640,
  anchoLogico: 640,
  altoLogico: 640,
  centroX: 320,
  centroY: 320,
  radioHorizonte: 282,
  azimutCamaraDeg: 0,
  altitudCamaraDeg: 32,
  nivelZoom: 1,
  desplazamientoX: 0,
  desplazamientoY: 0,
  incluirBajoHorizonte: false,
};

const PARAMETROS_3D: ParametrosProyeccionBoveda = {
  ...PARAMETROS_2D,
  modo: '3d',
};

describe('skyCanvasRenderer', () => {
  it('adapta puntos proyectados, calcula escala de fuente por zoom y respeta B-V por tema', () => {
    expect(adaptarPuntoProyectado({ x: 10, y: 20, visible: true })).toEqual({
      x: 10,
      y: 20,
      escala: 1,
      profundidad: 0,
    });
    expect(calcularEscalaFuenteZoom(1)).toBe(1);
    expect(calcularEscalaFuenteZoom(3)).toBeLessThan(1);

    expect(obtenerColorEstrellaBV(-0.2, 'rojo', '#ef4444')).toBe('#ef4444');
    expect(obtenerColorEstrellaBV(-0.2, 'oscuro', '#ffffff')).toBe('#93c5fd');
    expect(obtenerColorEstrellaBV(1.6, 'claro', '#0f172a')).toBe('#991b1b');
    expect(obtenerColorEstrellaBV(undefined, 'oscuro', '#e2e8f0')).toBe('#e2e8f0');
  });

  it('oculta el icono de observador en 3D sin AR, con zoom > 1.35x o interacción activa, y lo dibuja discreto en 2D cenital / AR sin fugas en Filtro Rojo', () => {
    expect(
      calcularOpacidadIconoObservador({
        visibleEnContexto: false,
        zoom: 1,
        hayInteraccionActiva: false,
      })
    ).toBe(0);
    expect(
      calcularOpacidadIconoObservador({
        visibleEnContexto: true,
        zoom: UMBRAL_ZOOM_OCULTAR_OBSERVADOR + 0.05,
        hayInteraccionActiva: false,
      })
    ).toBe(0);
    expect(
      calcularOpacidadIconoObservador({
        visibleEnContexto: true,
        zoom: 1,
        hayInteraccionActiva: true,
      })
    ).toBe(0);

    // En 3D sin AR (modo por defecto) no dibuja nada ni tapa astros centrales
    const registro3DOculto = crearMockContexto2D();
    const visible3DOculto = dibujarMarcadorObservador(
      registro3DOculto.ctx,
      320,
      320,
      'rojo',
      1,
      '3d'
    );
    expect(visible3DOculto).toBe(false);
    expect(registro3DOculto.arcosDibujados).toBe(0);

    // En 3D con AR activo (visibleEnContexto: true) y sin zoom dibuja marca minimalista en espectro rojo
    const registro3DAR = crearMockContexto2D();
    const visible3DAR = dibujarMarcadorObservador(
      registro3DAR.ctx,
      320,
      320,
      'rojo',
      1,
      '3d',
      { visibleEnContexto: true, zoom: 1, hayInteraccionActiva: false }
    );
    expect(visible3DAR).toBe(true);
    expect(registro3DAR.llamadasSave).toBe(registro3DAR.llamadasRestore);
    expect(registro3DAR.arcosDibujados).toBe(2);
    expect(registro3DAR.textosDibujados).not.toContain('90°');
    for (const color of registro3DAR.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    // En 2D cenital sin zoom muestra retícula discreta 90° en espectro rojo
    const registro2D = crearMockContexto2D();
    const visible2D = dibujarMarcadorObservador(
      registro2D.ctx,
      320,
      320,
      'rojo',
      1.1,
      '2d',
      { visibleEnContexto: true, zoom: 1.1, hayInteraccionActiva: false }
    );
    expect(visible2D).toBe(true);
    expect(registro2D.llamadasSave).toBe(registro2D.llamadasRestore);
    expect(registro2D.arcosDibujados).toBe(2);
    expect(registro2D.textosDibujados).toContain('90°');
    for (const color of registro2D.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('renderiza las bases 2D y 3D con los ocho puntos cardinales', () => {
    const reg2D = crearMockContexto2D();
    dibujarBaseMapa2D(
      reg2D.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1
    );
    expect(reg2D.textosDibujados).toEqual([
      '30°',
      '60°',
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SO',
      'O',
      'NO',
    ]);

    const reg2DRojo = crearMockContexto2D();
    dibujarBaseMapa2D(
      reg2DRojo.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      false,
      1
    );
    expect(reg2DRojo.textosDibujados).toEqual([
      '30°',
      '60°',
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SO',
      'O',
      'NO',
    ]);
    expect(reg2DRojo.llamadasSave).toBe(reg2DRojo.llamadasRestore);
    for (const color of reg2DRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    const reg3D = crearMockContexto2D();
    dibujarBaseMapa3D(
      reg3D.ctx,
      640,
      640,
      PARAMETROS_3D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      2
    );
    expect(reg3D.textosDibujados).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']);
    expect(reg3D.llamadasSave).toBe(reg3D.llamadasRestore);
    for (const color of reg3D.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('puebla objetos interactivos 1:1 con skyProjection y respeta filtro de horizonte y magnitud', () => {
    const registro = crearMockContexto2D();
    const paleta = obtenerPaletaCeleste('oscuro');
    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    const interactivos: ObjetoHover[] = [];
    const constelacionesInteractivas: ConstelacionInteractiva[] = [];

    const constelaciones: ConstelacionCalculada[] = [
      {
        codigo: 'ORI',
        nombreEs: 'Orión',
        nombreLatin: 'Orion',
        estacion: 'Invierno',
        centroAltitud: 42,
        centroAcimut: 180,
        visible: true,
        segmentos: [
          {
            desde: { altitud: 45, acimut: 175 },
            hasta: { altitud: 38, acimut: 185 },
          },
          {
            desde: { altitud: -12, acimut: 170 },
            hasta: { altitud: -20, acimut: 180 },
          },
        ],
      },
    ];

    const estrellas: EstrellaCalculada[] = [
      {
        id: 'alf CMa',
        nombre: 'Sirio',
        magnitud: -1.46,
        raHoras: 6.75,
        decGrados: -16.7,
        indiceColorBV: 0.0,
        altitud: 28,
        acimut: 190,
        visible: true,
      },
      {
        id: 'tenue',
        nombre: 'Estrella tenue',
        magnitud: 3.9,
        raHoras: 7.0,
        decGrados: 10,
        altitud: 30,
        acimut: 120,
        visible: true,
      },
      {
        id: 'oculta',
        nombre: 'Bajo horizonte',
        magnitud: 0.5,
        raHoras: 12.0,
        decGrados: -40,
        altitud: -10,
        acimut: 200,
        visible: false,
      },
    ];

    const messier: MessierCalculado[] = [
      {
        id: 'M42',
        nombreNGC: 'NGC 1976',
        nombreComun: 'Nebulosa de Orión',
        tipo: 'Nebulosa',
        magnitud: 4.0,
        raHoras: 5.58,
        decGrados: -5.39,
        constelacionIAU: 'ORI',
        instrumentoMinimo: 'Ojo desnudo',
        tamanoArcmin: '85×60',
        altitud: 35,
        acimut: 182,
        visible: true,
      },
    ];

    const cuerpos: CuerpoCeleste[] = [
      {
        id: 'Saturn',
        nombre: 'Saturno',
        tipo: 'planeta',
        altitud: 50,
        acimut: 140,
        direccion: 'SE',
        magnitud: 0.8,
        visible: true,
        color: '#fcd34d',
      },
    ];

    const etiqConst = dibujarConstelaciones(
      registro.ctx,
      constelaciones,
      proyectar,
      paleta,
      'oscuro',
      constelacionesInteractivas,
      true,
      false,
      1
    );
    const etiqEst = dibujarEstrellas(
      registro.ctx,
      estrellas,
      proyectar,
      paleta,
      'oscuro',
      interactivos,
      true,
      2.5,
      1
    );
    const etiqMessier = dibujarMessier(
      registro.ctx,
      messier,
      'oscuro',
      proyectar,
      interactivos,
      true,
      1
    );
    const etiqCuerpos = dibujarCuerpos(
      registro.ctx,
      cuerpos,
      'oscuro',
      paleta,
      proyectar,
      interactivos,
      true,
      1
    );

    expect(constelacionesInteractivas).toHaveLength(1);
    expect(constelacionesInteractivas[0].segmentos2D).toHaveLength(1);
    expect(etiqConst.map((e) => e.texto)).toEqual(['Orión']);
    expect(etiqEst.map((e) => e.texto)).toEqual(['Sirio']);
    expect(etiqMessier.map((e) => e.texto)).toEqual(['M42']);
    expect(etiqCuerpos.map((e) => e.texto)).toEqual(['Saturno']);
    expect(interactivos.map((item) => item.id)).toEqual(['alf CMa', 'M42', 'Saturn']);
    expect(registro.elipsesDibujadas).toBeGreaterThanOrEqual(1);

    const posSaturnoEsperada = proyectar(50, 140);
    const saturnoInteractivo = interactivos.find((item) => item.id === 'Saturn');
    expect(saturnoInteractivo?.x).toBeCloseTo(posSaturnoEsperada.x, 6);
    expect(saturnoInteractivo?.y).toBeCloseTo(posSaturnoEsperada.y, 6);
  });

  it('evita colisiones de etiquetas con cajas iniciales y dibuja trayectoria y retícula de selección', () => {
    const registro = crearMockContexto2D();
    const paleta = obtenerPaletaCeleste('oscuro');
    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    const etiquetas: EtiquetaPendiente[] = [
      {
        texto: 'Bloqueada',
        x: 320,
        y: 320,
        color: '#e2e8f0',
        fuente: '12px sans-serif',
        alineacion: 'center',
        altura: 12,
      },
      {
        texto: 'Visible',
        x: 150,
        y: 150,
        color: '#e2e8f0',
        fuente: '12px sans-serif',
        alineacion: 'left',
        altura: 12,
      },
    ];

    dibujarEtiquetasPrioritarias(registro.ctx, [etiquetas], 640, 640, paleta, 'oscuro', 1, [
      { x1: 305, y1: 305, x2: 335, y2: 335 },
    ]);

    expect(registro.textosDibujados).toEqual(['Visible']);

    const trayectoria: PuntoTrayectoria[] = [
      { altitud: 20, acimut: 110, horaEtiqueta: '21:00' },
      { altitud: 30, acimut: 140, horaEtiqueta: '21:30' },
      { altitud: 40, acimut: 170, horaEtiqueta: '22:00' },
    ];
    dibujarTrayectoria(registro.ctx, trayectoria, 'rojo', obtenerPaletaCeleste('rojo'), proyectar, true, 1);
    expect(registro.textosDibujados).toContain('21:00');
    expect(registro.textosDibujados).toContain('22:00');
    expect(registro.textosDibujados).not.toContain('21:30');

    const arcosAntes = registro.arcosDibujados;
    dibujarReticulaSeleccion(
      registro.ctx,
      { id: 'Saturn', nombre: 'Saturno', categoria: 'cuerpo' },
      [
        {
          id: 'Saturn',
          categoria: 'cuerpo',
          nombreCorto: 'Saturno',
          nombre: 'Saturno',
          subtitulo: 'Planeta',
          altitud: 50,
          acimut: 140,
          magnitud: 0.8,
          x: 200,
          y: 200,
        },
      ],
      'rojo',
      obtenerPaletaCeleste('rojo'),
      0.5,
      1
    );
    expect(registro.arcosDibujados).toBe(arcosAntes + 2);
    expect(registro.llamadasSave).toBe(registro.llamadasRestore);

    const regReticulaRojo = crearMockContexto2D();
    dibujarReticulaSeleccion(
      regReticulaRojo.ctx,
      { id: 'Saturn', nombre: 'Saturno', categoria: 'cuerpo' },
      [
        {
          id: 'Saturn',
          categoria: 'cuerpo',
          nombreCorto: 'Saturno',
          nombre: 'Saturno',
          subtitulo: 'Planeta',
          altitud: 50,
          acimut: 140,
          magnitud: 0.8,
          x: 200,
          y: 200,
        },
      ],
      'rojo',
      obtenerPaletaCeleste('rojo'),
      0.5,
      1
    );
    expect(regReticulaRojo.arcosDibujados).toBe(2);
    expect(regReticulaRojo.llamadasSave).toBe(regReticulaRojo.llamadasRestore);
    for (const color of regReticulaRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('aplica histéresis espacial de hover (12 px entrada / 24 px salida / < 8 px si es más brillante)', () => {
    const estrellaA: ObjetoHover = {
      id: 'alp Ori',
      categoria: 'estrella',
      nombreCorto: 'Betelgeuse',
      nombre: 'Betelgeuse',
      subtitulo: 'Estrella (alp Ori)',
      altitud: 40,
      acimut: 180,
      magnitud: 0.5,
      x: 200,
      y: 200,
    };
    const estrellaTenue: ObjetoHover = {
      id: 'tenue-1',
      categoria: 'estrella',
      nombreCorto: 'Estrella tenue',
      nombre: 'Estrella tenue',
      subtitulo: 'Estrella tenue-1',
      altitud: 40,
      acimut: 182,
      magnitud: 3.8,
      x: 215,
      y: 200,
    };
    const planetaBrillante: ObjetoHover = {
      id: 'Jupiter',
      categoria: 'cuerpo',
      nombreCorto: 'Júpiter',
      nombre: 'Júpiter',
      subtitulo: 'Planeta',
      altitud: 41,
      acimut: 183,
      magnitud: -2.4,
      x: 218,
      y: 200,
    };
    const interactivos = [estrellaA, estrellaTenue, planetaBrillante];

    // Sin hover fijado: fuera de 12 px no captura
    expect(
      resolverAstroHoverConHisteresis(200 - RADIO_CAPTURA_HOVER_PX - 1, 200, 1, null, interactivos, [])
    ).toBeNull();

    // Dentro de <= 12 px captura Betelgeuse
    const capturada = resolverAstroHoverConHisteresis(200 - 11, 200, 1, null, interactivos, []);
    expect(capturada?.id).toBe('alp Ori');

    // Con Betelgeuse fijada, acercarse a una estrella más tenue a 15 px de Betelgeuse (dentro de 24 px) la mantiene retenida
    const retenida = resolverAstroHoverConHisteresis(215, 200, 1, capturada, [estrellaA, estrellaTenue], []);
    expect(retenida?.id).toBe('alp Ori');

    // Si aparece un astro más brillante a < 8 px (Júpiter en x=218, puntero en x=214 -> dist 4 px < 8 px y mag -2.4 < 0.5), reemplaza
    const reemplazada = resolverAstroHoverConHisteresis(214, 200, 1, capturada, interactivos, []);
    expect(reemplazada?.id).toBe('Jupiter');

    // Si el puntero se aleja más de 24 px de Betelgeuse, se libera
    const liberada = resolverAstroHoverConHisteresis(
      200 - RADIO_RETENCION_HOVER_PX - 2,
      200,
      1,
      capturada,
      interactivos,
      []
    );
    expect(liberada).toBeNull();
  });

  it('dibuja el indicador sutil de hover sin fugas de color en Filtro Rojo y lo omite si coincide con el astro seleccionado', () => {
    const hoverObj: ObjetoHover = {
      id: 'M42',
      categoria: 'messier',
      nombreCorto: 'M42 · Nebulosa de Orión',
      nombre: 'M42 · Nebulosa de Orión',
      subtitulo: 'Nebulosa · Orión',
      altitud: 35,
      acimut: 180,
      magnitud: 4.0,
      x: 300,
      y: 260,
    };

    const regRojo = crearMockContexto2D();
    dibujarIndicadorHover(regRojo.ctx, hoverObj, null, [hoverObj], 'rojo', 1.5);
    expect(regRojo.arcosDibujados).toBe(2);
    expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
    for (const color of regRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    // Si coincide con el astro ya seleccionado, no dibuja el anillo duplicado
    const regOmitido = crearMockContexto2D();
    dibujarIndicadorHover(
      regOmitido.ctx,
      hoverObj,
      { id: 'M42', nombre: 'M42 · Nebulosa de Orión', categoria: 'messier' },
      [hoverObj],
      'oscuro',
      1
    );
    expect(regOmitido.arcosDibujados).toBe(0);
  });

  it('proyecta y dibuja la bruma difusa de la Vía Láctea con gradientes radiales, clip al horizonte, sin stroke y sin fugas en Filtro Rojo', () => {
    const nodos = calcularNodosViaLacteaHorizontales(
      40.4168,
      -3.7038,
      new Date('2026-08-15T22:00:00Z')
    );
    expect(nodos).toHaveLength(NODOS_VIA_LACTEA_J2000.length);

    const extraerAlphaRgba = (color: string): number => {
      const m = color.match(/^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([\d.]+)\s*\)$/i);
      return m ? Number(m[1]) : 1;
    };

    for (const tema of ['oscuro', 'claro', 'rojo'] as const) {
      const reg = crearMockContexto2D();
      dibujarViaLacteaSutil(reg.ctx, nodos, PARAMETROS_2D, tema, 1);

      expect(reg.llamadasSave).toBe(reg.llamadasRestore);
      expect(reg.ctx.clip).toHaveBeenCalledTimes(1);
      expect(reg.ctx.stroke).not.toHaveBeenCalled();
      expect(reg.ctx.createRadialGradient).toHaveBeenCalled();
      expect(reg.coloresUsados.length).toBeGreaterThanOrEqual(3);
      for (const color of reg.coloresUsados) {
        expect(extraerAlphaRgba(color)).toBeLessThanOrEqual(OPACIDAD_MAXIMA_VIA_LACTEA);
        if (tema === 'rojo') {
          expect(esColorValidoEnFiltroRojo(color)).toBe(true);
        }
      }
    }

    // También recorta y dibuja sin stroke en vista 3D
    const reg3D = crearMockContexto2D();
    dibujarViaLacteaSutil(reg3D.ctx, nodos, PARAMETROS_3D, 'rojo', 1);
    expect(reg3D.llamadasSave).toBe(reg3D.llamadasRestore);
    expect(reg3D.ctx.clip).toHaveBeenCalledTimes(1);
    expect(reg3D.ctx.stroke).not.toHaveBeenCalled();
    for (const color of reg3D.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    // Si todos los nodos están <= 4° sobre el horizonte, no dibuja ningún gradiente
    const regBajo = crearMockContexto2D();
    dibujarViaLacteaSutil(
      regBajo.ctx,
      [
        { altitud: -20, acimut: 10 },
        { altitud: 3.5, acimut: 40 },
      ],
      PARAMETROS_2D,
      'oscuro',
      1
    );
    expect(regBajo.coloresUsados).toHaveLength(0);
    expect(regBajo.ctx.createRadialGradient).not.toHaveBeenCalled();
  });

  it('renderiza halos radiales en estrellas mag < 1.6 y planetas visibles respetando estrictamente Filtro Rojo', () => {
    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    const estrellas: EstrellaCalculada[] = [
      {
        id: 'alf CMa',
        nombre: 'Sirio',
        magnitud: -1.46,
        raHoras: 6.75,
        decGrados: -16.7,
        indiceColorBV: 0.0,
        altitud: 32,
        acimut: 185,
        visible: true,
      },
      {
        id: 'alf Gem',
        nombre: 'Cástor',
        magnitud: 1.58,
        raHoras: 7.57,
        decGrados: 31.89,
        indiceColorBV: 0.03,
        altitud: 54,
        acimut: 120,
        visible: true,
      },
      {
        id: 'bet CMa',
        nombre: 'Mirzam',
        magnitud: 1.98,
        raHoras: 6.38,
        decGrados: -17.95,
        indiceColorBV: -0.24,
        altitud: 28,
        acimut: 192,
        visible: true,
      },
    ];

    const planetas: CuerpoCeleste[] = [
      {
        id: 'Venus',
        nombre: 'Venus',
        tipo: 'planeta',
        altitud: 24,
        acimut: 250,
        direccion: 'O',
        magnitud: -4.1,
        visible: true,
        color: '#fef08a',
      },
      {
        id: 'Jupiter',
        nombre: 'Júpiter',
        tipo: 'planeta',
        altitud: 46,
        acimut: 165,
        direccion: 'S',
        magnitud: -2.5,
        visible: true,
        color: '#fdba74',
      },
    ];

    const regOscuro = crearMockContexto2D();
    const paletaOscuro = obtenerPaletaCeleste('oscuro');
    dibujarEstrellas(regOscuro.ctx, estrellas, proyectar, paletaOscuro, 'oscuro', [], true, undefined, 1);
    // Sirio (-1.46) y Cástor (1.58 < 1.6) generan 2 halos radiales; Mirzam (1.98) no
    expect(regOscuro.ctx.createRadialGradient).toHaveBeenCalledTimes(2);

    const regRojo = crearMockContexto2D();
    const paletaRojo = obtenerPaletaCeleste('rojo');
    dibujarEstrellas(regRojo.ctx, estrellas, proyectar, paletaRojo, 'rojo', [], true, undefined, 1);
    dibujarCuerpos(regRojo.ctx, planetas, 'rojo', paletaRojo, proyectar, [], true, 1);

    expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
    // 2 halos estelares + 2 halos planetarios radiales
    expect(regRojo.ctx.createRadialGradient).toHaveBeenCalledTimes(4);
    for (const color of regRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('registra constelaciones interactivas con altitud > 6° y resalta constelación activa sin fugas en Filtro Rojo', () => {
    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    const constelacionAlta: ConstelacionCalculada = {
      codigo: 'ORI',
      nombreEs: 'Orión',
      nombreLatin: 'Orion',
      estacion: 'Invierno',
      centroAltitud: 38,
      centroAcimut: 185,
      visible: true,
      segmentos: [
        {
          desde: { altitud: 44, acimut: 180 },
          hasta: { altitud: 32, acimut: 190 },
        },
      ],
    };
    const constelacionBaja: ConstelacionCalculada = {
      codigo: 'LEP',
      nombreEs: 'Liebre',
      nombreLatin: 'Lepus',
      estacion: 'Invierno',
      centroAltitud: 4.5,
      centroAcimut: 185,
      visible: true,
      segmentos: [
        {
          desde: { altitud: 6, acimut: 182 },
          hasta: { altitud: 3, acimut: 188 },
        },
      ],
    };

    const mapaOut: ConstelacionInteractivaMapa[] = [];
    const messierMap = new Map([
      ['ORI', [{ id: 'M42', nombre: 'Nebulosa de Orión', magnitud: 4.0 }]],
    ]);
    const regLista = crearMockContexto2D();
    dibujarConstelaciones(
      regLista.ctx,
      [constelacionAlta, constelacionBaja],
      proyectar,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      [],
      true,
      false,
      1,
      mapaOut,
      messierMap
    );

    expect(mapaOut).toHaveLength(1);
    expect(mapaOut[0].codigoIAU).toBe('ORI');
    expect(mapaOut[0].objetosMessierVisibles).toEqual([
      { id: 'M42', nombre: 'Nebulosa de Orión', magnitud: 4.0 },
    ]);

    const regRojo = crearMockContexto2D();
    const etiqueta = dibujarConstelacionResaltada(
      regRojo.ctx,
      constelacionAlta,
      proyectar,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      true,
      1.2
    );

    expect(etiqueta?.texto).toBe('Orión (ORI)');
    expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
    expect(regRojo.arcosDibujados).toBeGreaterThanOrEqual(4);
    expect(regRojo.coloresUsados.length).toBeGreaterThan(0);
    for (const color of regRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('traza rutas de star-hopping con línea discontinua [6, 5], flechas, etiquetas de grados y sellado estricto en Filtro Rojo', () => {
    const ruta: RutaStarHopping = {
      objetivoId: 'M31',
      objetivoNombre: 'M31 · Galaxia de Andrómeda',
      estrellaGuiaNombre: 'Alpheratz',
      separacionTotalDeg: 14.2,
      pasos: [
        {
          idOrigen: 'Alp And',
          nombreOrigen: 'Alpheratz',
          raOrigenHoras: 0.14,
          decOrigenDeg: 29.09,
          magnitudOrigen: 2.07,
          idDestino: 'Bet And',
          nombreDestino: 'Mirach',
          raDestinoHoras: 1.162,
          decDestinoDeg: 35.62,
          separacionAngularDeg: 6.5,
        },
        {
          idOrigen: 'Bet And',
          nombreOrigen: 'Mirach',
          raOrigenHoras: 1.162,
          decOrigenDeg: 35.62,
          magnitudOrigen: 2.07,
          idDestino: 'M31',
          nombreDestino: 'M31',
          raDestinoHoras: 0.712,
          decDestinoDeg: 41.27,
          separacionAngularDeg: 7.7,
        },
      ],
    };

    const pasosHorizontales = convertirRutaStarHoppingAHorizontal(
      ruta,
      40.4168,
      -3.7038,
      new Date('2026-10-15T21:00:00Z')
    );
    expect(pasosHorizontales).toHaveLength(2);

    for (const parametros of [PARAMETROS_2D, PARAMETROS_3D]) {
      const regRojo = crearMockContexto2D();
      const etiquetas = dibujarRutaStarHopping(
        regRojo.ctx,
        ruta,
        pasosHorizontales,
        parametros,
        'rojo',
        true,
        1
      );

      expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
      expect(regRojo.ctx.setLineDash).toHaveBeenCalledWith([6, 5]);
      expect(regRojo.arcosDibujados).toBeGreaterThanOrEqual(2);
      expect(regRojo.textosDibujados).toContain('6.5°');
      expect(regRojo.textosDibujados).toContain('7.7°');
      expect(etiquetas[0]?.texto).toContain('Alpheratz');
      expect(regRojo.coloresUsados.length).toBeGreaterThan(0);
      for (const color of regRojo.coloresUsados) {
        expect(esColorValidoEnFiltroRojo(color)).toBe(true);
      }
    }
  });

  it('modula el cielo crepuscular dinámico en oscuro y blinda estrictamente Filtro Rojo en 2D/3D', () => {
    const regNoche = crearMockContexto2D();
    dibujarBaseMapa2D(
      regNoche.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1,
      { altitudSolDeg: -24, azimutSolDeg: 270 }
    );

    const regCrepusculo = crearMockContexto2D();
    dibujarBaseMapa2D(
      regCrepusculo.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1,
      { altitudSolDeg: -4, azimutSolDeg: 285 }
    );

    // En crepúsculo civil añade el resplandor direccional solar cálido respecto a la noche cerrada
    expect(regCrepusculo.ctx.createRadialGradient).toHaveBeenCalledTimes(3);
    expect(regNoche.ctx.createRadialGradient).toHaveBeenCalledTimes(2);
    expect(regCrepusculo.coloresUsados).not.toEqual(regNoche.coloresUsados);

    // En tema rojo se ignoran los tonos azules/dorados incluso con Sol diurno
    const regRojoDia2D = crearMockContexto2D();
    dibujarBaseMapa2D(
      regRojoDia2D.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      false,
      1,
      { altitudSolDeg: 14, azimutSolDeg: 180 }
    );
    expect(regRojoDia2D.llamadasSave).toBe(regRojoDia2D.llamadasRestore);
    for (const color of regRojoDia2D.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    const regRojoCrep3D = crearMockContexto2D();
    dibujarBaseMapa3D(
      regRojoCrep3D.ctx,
      640,
      640,
      PARAMETROS_3D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      1,
      { altitudSolDeg: -3, azimutSolDeg: 275 }
    );
    expect(regRojoCrep3D.llamadasSave).toBe(regRojoCrep3D.llamadasRestore);
    for (const color of regRojoCrep3D.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('dibuja 4 puntas de difracción con degradado en estrellas mag < 0.8 y halo atmosférico lunar', () => {
    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    const estrellas: EstrellaCalculada[] = [
      {
        id: 'Bet Ori',
        nombre: 'Rigel',
        magnitud: 0.13,
        raHoras: 5.24,
        decGrados: -8.2,
        indiceColorBV: -0.03,
        altitud: 35,
        acimut: 180,
        visible: true,
      },
      {
        id: 'Alp Ori',
        nombre: 'Betelgeuse',
        magnitud: 0.42,
        raHoras: 5.92,
        decGrados: 7.41,
        indiceColorBV: 1.85,
        altitud: 45,
        acimut: 175,
        visible: true,
      },
    ];

    const luna: CuerpoCeleste[] = [
      {
        id: 'Moon',
        nombre: 'Luna',
        tipo: 'luna',
        altitud: 48,
        acimut: 150,
        direccion: 'SE',
        magnitud: -12.2,
        iluminacion: 92,
        faseLunar: 'Gibosa Creciente',
        visible: true,
        color: '#f8fafc',
      },
    ];

    const regOscuro = crearMockContexto2D();
    dibujarEstrellas(
      regOscuro.ctx,
      estrellas,
      proyectar,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      [],
      true,
      undefined,
      1.5
    );
    // 2 ejes ortogonales con createLinearGradient por cada estrella mag < 0.8 (2 * 2 = 4)
    expect(regOscuro.ctx.createLinearGradient).toHaveBeenCalledTimes(4);

    dibujarCuerpos(
      regOscuro.ctx,
      luna,
      'oscuro',
      obtenerPaletaCeleste('oscuro'),
      proyectar,
      [],
      true,
      1
    );
    // 2 halos estelares + 2 halos lunares (atmosférico extendido + halo interior)
    expect(regOscuro.ctx.createRadialGradient).toHaveBeenCalledTimes(4);

    // En tema rojo, tanto las puntas de difracción como el halo lunar respetan estrictamente el espectro rojo
    const regRojo = crearMockContexto2D();
    dibujarEstrellas(
      regRojo.ctx,
      estrellas,
      proyectar,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      [],
      true,
      undefined,
      1
    );
    dibujarCuerpos(
      regRojo.ctx,
      luna,
      'rojo',
      obtenerPaletaCeleste('rojo'),
      proyectar,
      [],
      true,
      1
    );
    expect(regRojo.ctx.createLinearGradient).toHaveBeenCalledTimes(4);
    for (const color of regRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('proyecta la retícula de encuadre/mosaico en 2D y 3D respetando zoom focal, recorte al horizonte y Filtro Rojo estricto', () => {
    const encuadreMosaico: ConfiguracionEncuadreBoveda = {
      activa: true,
      astroId: 'M31',
      nombreObjetivo: 'M31 · Galaxia de Andrómeda',
      etiquetaOptica: '650 mm · APS-C',
      fovPanelAnchoDeg: 2.07,
      fovPanelAltoDeg: 1.37,
      panelesX: 2,
      panelesY: 2,
      solapamientoPct: 20,
      rotacionGrados: 35,
    };

    for (const parametros of [PARAMETROS_2D, PARAMETROS_3D]) {
      const regRojo = crearMockContexto2D();
      const etiquetas = dibujarReticulaEncuadreBoveda(
        regRojo.ctx,
        encuadreMosaico,
        { altitud: 42, acimut: 165 },
        parametros,
        'rojo',
        true,
        2.5
      );

      expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
      expect(etiquetas).toHaveLength(1);
      expect(etiquetas[0]?.texto).toContain('650 mm · APS-C · 2×2');
      expect(regRojo.coloresUsados.length).toBeGreaterThan(0);
      for (const color of regRojo.coloresUsados) {
        expect(esColorValidoEnFiltroRojo(color)).toBe(true);
      }
      expect(esColorValidoEnFiltroRojo(etiquetas[0]?.color ?? '')).toBe(true);
    }

    // Recorte seguro cerca/bajo del horizonte sin errores y descarte cuando está desactivada
    const regBajoHorizonte = crearMockContexto2D();
    const etiqBajo = dibujarReticulaEncuadreBoveda(
      regBajoHorizonte.ctx,
      encuadreMosaico,
      { altitud: -12, acimut: 180 },
      PARAMETROS_2D,
      'rojo',
      true,
      1
    );
    expect(regBajoHorizonte.llamadasSave).toBe(regBajoHorizonte.llamadasRestore);
    expect(etiqBajo).toEqual([]);

    const regInactiva = crearMockContexto2D();
    expect(
      dibujarReticulaEncuadreBoveda(
        regInactiva.ctx,
        { ...encuadreMosaico, activa: false },
        { altitud: 45, acimut: 180 },
        PARAMETROS_2D,
        'oscuro',
        true,
        1
      )
    ).toEqual([]);
  });

  it('modula la atmósfera por escala Bortle (cielo oscuro <= 3 vs cúpula urbana >= 7) y blinda Filtro Rojo', () => {
    const oscuroB2 = calcularParametrosCupulaBortle(2, -22);
    const urbanoB8 = calcularParametrosCupulaBortle(8, -22);
    expect(oscuroB2.esCieloOscuro).toBe(true);
    expect(urbanoB8.esCupulaUrbana).toBe(true);
    expect(urbanoB8.intensidadEfectiva).toBeGreaterThan(oscuroB2.intensidadEfectiva);

    const regB2 = crearMockContexto2D();
    dibujarBaseMapa2D(
      regB2.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1,
      { altitudSolDeg: -22, azimutSolDeg: 270 },
      2
    );
    const regB8 = crearMockContexto2D();
    dibujarBaseMapa2D(
      regB8.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1,
      { altitudSolDeg: -22, azimutSolDeg: 270 },
      8
    );
    expect(regB8.coloresUsados).not.toEqual(regB2.coloresUsados);

    // En Filtro Rojo incluso Bortle 9 queda sellado estrictamente en espectro rojo sobre #000000
    const regB9Rojo = crearMockContexto2D();
    dibujarBaseMapa3D(
      regB9Rojo.ctx,
      640,
      640,
      PARAMETROS_3D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      1,
      { altitudSolDeg: -22, azimutSolDeg: 270 },
      9
    );
    for (const color of regB9Rojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('degrada de forma segura y libera dimensiones del buffer offscreen de Vía Láctea al invalidarlo', () => {
    limpiarCacheViaLacteaOffscreen();
    // En entorno Node sin document/canvas 2D debe devolver null sin lanzar error
    expect(obtenerBufferViaLacteaOffscreen('oscuro', 640, 480)).toBeNull();

    // Con soporte de canvas 2D simulado: cachea por (tema, bucket) y libera memoria (width/height = 0) al limpiar
    const docOriginal = globalThis.document;
    const canvasesCreados: Array<{ width: number; height: number; getContext: () => CanvasRenderingContext2D }> = [];
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      writable: true,
      value: {
        createElement: (etiqueta: string) => {
          expect(etiqueta).toBe('canvas');
          const { ctx } = crearMockContexto2D();
          const lienzo = { width: 0, height: 0, getContext: () => ctx };
          canvasesCreados.push(lienzo);
          return lienzo;
        },
      },
    });

    try {
      const buf1 = obtenerBufferViaLacteaOffscreen('rojo', 300, 300);
      const buf2 = obtenerBufferViaLacteaOffscreen('rojo', 310, 310);
      expect(buf1).not.toBeNull();
      expect(buf1).toBe(buf2);
      expect(canvasesCreados).toHaveLength(1);
      expect(canvasesCreados[0].width).toBe(320);
      expect(canvasesCreados[0].height).toBe(320);

      limpiarCacheViaLacteaOffscreen();
      expect(canvasesCreados[0].width).toBe(0);
      expect(canvasesCreados[0].height).toBe(0);
    } finally {
      limpiarCacheViaLacteaOffscreen();
      if (docOriginal === undefined) {
        Reflect.deleteProperty(globalThis, 'document');
      } else {
        Object.defineProperty(globalThis, 'document', {
          configurable: true,
          writable: true,
          value: docOriginal,
        });
      }
    }
  });

  it('dibuja la regla de medición angular (arco geodésico, marcadores A/B y badge) sellada en Filtro Rojo', () => {
    for (const parametros of [PARAMETROS_2D, PARAMETROS_3D]) {
      const regRojo = crearMockContexto2D();
      dibujarReglaAngularBoveda(
        regRojo.ctx,
        {
          activa: true,
          origen: { altitudDeg: 35, azimutDeg: 140, etiqueta: 'Sirio' },
          destino: { altitudDeg: 55, azimutDeg: 195, etiqueta: 'Betelgeuse' },
        },
        parametros,
        'rojo',
        true,
        1
      );

      expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
      expect(regRojo.textosDibujados).toContain('A');
      expect(regRojo.textosDibujados).toContain('B');
      expect(regRojo.textosDibujados.some((t) => t.includes('°') && t.includes("'"))).toBe(true);
      for (const color of regRojo.coloresUsados) {
        expect(esColorValidoEnFiltroRojo(color)).toBe(true);
      }
    }
  });

  it('dibuja el anillo orbital de enfoque y desactiva el pulso continuo cuando movimientoReducido es true', () => {
    const regReducido = crearMockContexto2D();
    dibujarReticulaSeleccion(
      regReducido.ctx,
      { id: 'Saturn', nombre: 'Saturno', categoria: 'cuerpo' },
      [
        {
          id: 'Saturn',
          categoria: 'cuerpo',
          nombreCorto: 'Saturno',
          nombre: 'Saturno',
          subtitulo: 'Planeta',
          altitud: 50,
          acimut: 140,
          magnitud: 0.8,
          x: 200,
          y: 200,
        },
      ],
      'rojo',
      obtenerPaletaCeleste('rojo'),
      0.9,
      1,
      true
    );
    expect(regReducido.elipsesDibujadas).toBe(1);
    expect(regReducido.llamadasSave).toBe(regReducido.llamadasRestore);
    for (const color of regReducido.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    // Durante la adquisición activa (progresoAdquisicion = 0.25) dibuja el aro de adquisición sellado en rojo puro
    const regAdquisicionRojo = crearMockContexto2D();
    dibujarReticulaSeleccion(
      regAdquisicionRojo.ctx,
      { id: 'Saturn', nombre: 'Saturno', categoria: 'cuerpo' },
      [
        {
          id: 'Saturn',
          categoria: 'cuerpo',
          nombreCorto: 'Saturno',
          nombre: 'Saturno',
          subtitulo: 'Planeta',
          altitud: 50,
          acimut: 140,
          magnitud: 0.8,
          x: 200,
          y: 200,
        },
      ],
      'rojo',
      obtenerPaletaCeleste('rojo'),
      0.5,
      1.8,
      false,
      0.25
    );
    expect(regAdquisicionRojo.arcosDibujados).toBe(3);
    expect(regAdquisicionRojo.llamadasSave).toBe(regAdquisicionRojo.llamadasRestore);
    for (const color of regAdquisicionRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('aplica LOD progresivo en base 2D/3D: limpia a 1.0x oculta 30°/60° e intercardinales, completa los muestra todos', () => {
    const perfilLimpio = calcularPerfilLodBoveda('limpia', 1.0, false);
    const perfilCompleto = calcularPerfilLodBoveda('completa', 1.0, false);

    const reg2DLimpio = crearMockContexto2D();
    dibujarBaseMapa2D(
      reg2DLimpio.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1,
      undefined,
      4,
      perfilLimpio
    );
    expect(reg2DLimpio.textosDibujados).toEqual(['N', 'E', 'S', 'O']);

    const reg2DCompleto = crearMockContexto2D();
    dibujarBaseMapa2D(
      reg2DCompleto.ctx,
      640,
      640,
      PARAMETROS_2D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      false,
      1,
      undefined,
      4,
      perfilCompleto
    );
    expect(reg2DCompleto.textosDibujados).toEqual([
      '30°',
      '60°',
      'N',
      'NE',
      'E',
      'SE',
      'S',
      'SO',
      'O',
      'NO',
    ]);

    const reg3DLimpioRojo = crearMockContexto2D();
    dibujarBaseMapa3D(
      reg3DLimpioRojo.ctx,
      640,
      640,
      PARAMETROS_3D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      1,
      undefined,
      4,
      perfilLimpio
    );
    expect(reg3DLimpioRojo.textosDibujados).toEqual(['N', 'E', 'S', 'O']);
    for (const color of reg3DLimpioRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }
  });

  it('proyecta y dibuja el micro-campo estelar girando con la esfera celeste, atenuado en crepúsculo y sellado en Filtro Rojo', () => {
    const micro = generarMicroCampoEstelar(80);
    const t1 = calcularMicroCampoHorizontal(micro, 40.4168, -3.7038, new Date('2026-08-15T22:00:00Z'));
    const t2 = calcularMicroCampoHorizontal(micro, 40.4168, -3.7038, new Date('2026-08-16T01:00:00Z'));
    expect(t1).toHaveLength(80);
    expect(t2).toHaveLength(80);
    expect(t2[0].acimut).not.toBeCloseTo(t1[0].acimut, 2);

    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    // En noche cerrada bajo Bortle 2 en Filtro Rojo dibuja solo en espectro rojo
    const regRojo = crearMockContexto2D();
    dibujarMicroCampoEstelar(
      regRojo.ctx,
      t1,
      proyectar,
      'rojo',
      true,
      2,
      1,
      { altitudSolDeg: -22, azimutSolDeg: 320 }
    );
    expect(regRojo.arcosDibujados).toBeGreaterThan(0);
    expect(regRojo.llamadasSave).toBe(regRojo.llamadasRestore);
    for (const color of regRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    // De día (Sol sobre el horizonte) no dibuja micro-campo ni Vía Láctea
    const regDia = crearMockContexto2D();
    dibujarMicroCampoEstelar(
      regDia.ctx,
      t1,
      proyectar,
      'oscuro',
      true,
      2,
      1,
      { altitudSolDeg: 10, azimutSolDeg: 180 }
    );
    expect(regDia.arcosDibujados).toBe(0);

    const nodosVia = calcularNodosViaLacteaHorizontales(
      40.4168,
      -3.7038,
      new Date('2026-08-15T22:00:00Z')
    );
    const regViaDia = crearMockContexto2D();
    dibujarViaLacteaSutil(regViaDia.ctx, nodosVia, PARAMETROS_2D, 'oscuro', 1, 2, {
      altitudSolDeg: 12,
      azimutSolDeg: 180,
    });
    expect(regViaDia.ctx.createRadialGradient).not.toHaveBeenCalled();

    limpiarCacheMicroCampoEstelar();
  });

  it('renderiza morfología DSO diferenciada (galaxia, nebulosa, globular, abierto) y relieve de horizonte local sellados en Filtro Rojo', () => {
    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_2D));

    const objetosDso: MessierCalculado[] = [
      {
        id: 'M31',
        nombreNGC: 'NGC 224',
        nombreComun: 'Galaxia de Andrómeda',
        tipo: 'Galaxia',
        magnitud: 3.4,
        raHoras: 0.712,
        decGrados: 41.27,
        constelacionIAU: 'AND',
        instrumentoMinimo: 'Ojo desnudo',
        tamanoArcmin: '178×63',
        altitud: 55,
        acimut: 90,
        visible: true,
      },
      {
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
        altitud: 38,
        acimut: 180,
        visible: true,
      },
      {
        id: 'M13',
        nombreNGC: 'NGC 6205',
        nombreComun: 'Gran Cúmulo de Hércules',
        tipo: 'CumuloGlobular',
        magnitud: 5.8,
        raHoras: 16.695,
        decGrados: 36.46,
        constelacionIAU: 'HER',
        instrumentoMinimo: 'Ojo desnudo',
        tamanoArcmin: '20',
        altitud: 62,
        acimut: 250,
        visible: true,
      },
      {
        id: 'M45',
        nombreNGC: 'Mel 22',
        nombreComun: 'Las Pléyades',
        tipo: 'CumuloAbierto',
        magnitud: 1.6,
        raHoras: 3.783,
        decGrados: 24.12,
        constelacionIAU: 'TAU',
        instrumentoMinimo: 'Ojo desnudo',
        tamanoArcmin: '110',
        altitud: 48,
        acimut: 130,
        visible: true,
      },
    ];

    const regDsoRojo = crearMockContexto2D();
    dibujarMessier(
      regDsoRojo.ctx,
      objetosDso,
      'rojo',
      proyectar,
      [],
      true,
      1,
      calcularPerfilLodBoveda('estandar', 1, false)
    );
    expect(regDsoRojo.elipsesDibujadas).toBeGreaterThanOrEqual(2);
    expect(regDsoRojo.ctx.createRadialGradient).toHaveBeenCalled();
    expect(regDsoRojo.llamadasSave).toBe(regDsoRojo.llamadasRestore);
    for (const color of regDsoRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    // Relieve de horizonte local en 2D y 3D sellado en Filtro Rojo
    const perfilMontana = construirPerfilDesdePreset('montana_valle');
    for (const params of [PARAMETROS_2D, PARAMETROS_3D]) {
      const regHorRojo = crearMockContexto2D();
      dibujarSiluetaHorizonteLocal(regHorRojo.ctx, perfilMontana, params, 'rojo', 1);
      expect(regHorRojo.llamadasSave).toBe(regHorRojo.llamadasRestore);
      expect(regHorRojo.coloresUsados.length).toBeGreaterThan(0);
      for (const color of regHorRojo.coloresUsados) {
        expect(esColorValidoEnFiltroRojo(color)).toBe(true);
      }
    }
  });

  it('recorta la atmósfera diurna 3D dentro de la cúpula con ctx.clip() y suprime DSO/halos a pleno día salvo selección activa', () => {
    const ordenOperaciones: string[] = [];
    const reg3DDia = crearMockContexto2D();
    vi.spyOn(reg3DDia.ctx, 'clip').mockImplementation(() => {
      ordenOperaciones.push('clip');
    });
    vi.spyOn(reg3DDia.ctx, 'fillRect').mockImplementation(() => {
      ordenOperaciones.push('fillRect');
    });

    dibujarBaseMapa3D(
      reg3DDia.ctx,
      800,
      600,
      PARAMETROS_3D,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      1,
      { altitudSolDeg: 27, azimutSolDeg: 185 },
      4
    );

    // 1er fillRect: fondo oscuro exterior; luego clip() de cúpula 3D; luego 2º fillRect: atmósfera diurna recortada
    expect(reg3DDia.ctx.clip).toHaveBeenCalledTimes(1);
    expect(ordenOperaciones.slice(0, 3)).toEqual(['fillRect', 'clip', 'fillRect']);
    expect(reg3DDia.llamadasSave).toBe(reg3DDia.llamadasRestore);

    // En Filtro Rojo a pleno día en 3D tampoco hay fugas fuera de negro/rojo
    const reg3DDiaRojo = crearMockContexto2D();
    dibujarBaseMapa3D(
      reg3DDiaRojo.ctx,
      800,
      600,
      PARAMETROS_3D,
      obtenerPaletaCeleste('rojo'),
      'rojo',
      1,
      { altitudSolDeg: 27, azimutSolDeg: 185 },
      4
    );
    expect(reg3DDiaRojo.ctx.clip).toHaveBeenCalledTimes(1);
    expect(reg3DDiaRojo.llamadasSave).toBe(reg3DDiaRojo.llamadasRestore);
    for (const color of reg3DDiaRojo.coloresUsados) {
      expect(esColorValidoEnFiltroRojo(color)).toBe(true);
    }

    const proyectar = (alt: number, az: number): PuntoProyectado =>
      adaptarPuntoProyectado(proyectarCoordenadasHorizontalesBase(alt, az, PARAMETROS_3D));

    const objetosDso: MessierCalculado[] = [
      {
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
        acimut: 180,
        visible: true,
      },
      {
        id: 'M31',
        nombreNGC: 'NGC 224',
        nombreComun: 'Galaxia de Andrómeda',
        tipo: 'Galaxia',
        magnitud: 3.4,
        raHoras: 0.712,
        decGrados: 41.27,
        constelacionIAU: 'AND',
        instrumentoMinimo: 'Ojo desnudo',
        tamanoArcmin: '178×63',
        altitud: 52,
        acimut: 110,
        visible: true,
      },
    ];

    // A pleno día (+27°) incluso en densidad 'completa' no se dibujan manchas DSO si no hay selección activa
    const regMessierDia = crearMockContexto2D();
    const etiqMessierDia = dibujarMessier(
      regMessierDia.ctx,
      objetosDso,
      'oscuro',
      proyectar,
      [],
      true,
      1,
      calcularPerfilLodBoveda('completa', 1, false),
      { altitudSolDeg: 27, azimutSolDeg: 185 }
    );
    expect(etiqMessierDia).toEqual([]);
    expect(regMessierDia.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(regMessierDia.elipsesDibujadas).toBe(0);

    // Con selección explícita (M31 forzado), solo se dibuja su indicador geométrico sin manchas difusas
    const regMessierForzado = crearMockContexto2D();
    const etiqMessierForzado = dibujarMessier(
      regMessierForzado.ctx,
      objetosDso,
      'oscuro',
      proyectar,
      [],
      true,
      1,
      calcularPerfilLodBoveda('completa', 1, false),
      { altitudSolDeg: 27, azimutSolDeg: 185 },
      new Set(['M31'])
    );
    expect(etiqMessierForzado.map((e) => e.texto)).toEqual(['M31']);
    expect(regMessierForzado.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(regMessierForzado.elipsesDibujadas).toBe(1);

    // Estrellas a pleno día: suprime halos y puntas de difracción y oculta estrellas débiles
    const regEstrellasDia = crearMockContexto2D();
    const interactivosDia: ObjetoHover[] = [];
    dibujarEstrellas(
      regEstrellasDia.ctx,
      [
        {
          id: 'alf CMa',
          nombre: 'Sirio',
          magnitud: -1.46,
          raHoras: 6.75,
          decGrados: -16.7,
          indiceColorBV: 0.0,
          altitud: 38,
          acimut: 185,
          visible: true,
        },
        {
          id: 'debil-1',
          nombre: 'Débil',
          magnitud: 3.8,
          raHoras: 7.0,
          decGrados: 10,
          altitud: 42,
          acimut: 140,
          visible: true,
        },
      ],
      proyectar,
      obtenerPaletaCeleste('oscuro'),
      'oscuro',
      interactivosDia,
      true,
      undefined,
      1,
      undefined,
      { altitudSolDeg: 27, azimutSolDeg: 185 }
    );
    expect(interactivosDia.map((i) => i.id)).toEqual(['alf CMa']);
    expect(regEstrellasDia.ctx.createRadialGradient).not.toHaveBeenCalled();
    expect(regEstrellasDia.ctx.createLinearGradient).not.toHaveBeenCalled();
  });
});

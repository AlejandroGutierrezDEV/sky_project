import { describe, expect, it } from 'vitest';
import {
  CATALOGO_SENSORES_ASTROFOTO,
  CONFIGURACION_OPTICA_A_DEFECTO,
  OPCIONES_OPTICA_ASTROFOTO,
  obtenerSensorAstrofotoPorId,
} from '../../../data/sensoresAstrofoto';
import type {
  ConfiguracionEncuadreBoveda,
  ConfiguracionOpticaAstrofoto,
  DatosCurvaAltitudNocturna,
  ParametrosMosaicoAstrofoto,
  ParametrosProyeccionBoveda,
  PerfilHorizonteLocal,
  PuntoCurvaAltitud,
} from '../../../types/astronomy';
import {
  PARAMETROS_MOSAICO_POR_DEFECTO,
  calcularAstrofotografia,
  calcularPlanIntegracion,
  construirEtiquetaEquipoAstrofoto,
  evaluarObstruccionHorizonteAstrofoto,
  extraerVentanaUtilDeCurva,
  formatearEspacioDisco,
  generarResumenMarkdownAstrofoto,
  normalizarConfiguracionOpticaAstrofoto,
  normalizarParametrosMosaico,
  obtenerDeclinacionObjetivoAstrofoto,
} from '../astrofotografia';
import { PERFIL_HORIZONTE_DESPEJADO } from '../perfilHorizonte';
import { desplazarEnPlanoTangenteHorizontal } from '../../skyProjection';
import { dibujarReticulaEncuadreBoveda } from '../../skyCanvasRenderer';

describe('Motor de Astrofotografía (NPF, FOV exacto, mosaicos e integración)', () => {
  const sensorFF = obtenerSensorAstrofotoPorId('full-frame-36x24');
  const sensorImx533 = obtenerSensorAstrofotoPorId('astro-imx533-color');

  it('calcula FOV exacto por arcotangente en gran angular (24 mm) y focal larga (2000 mm), escala de placa y límite de Dawes', () => {
    const configGranAngular: ConfiguracionOpticaAstrofoto = {
      id: 'ga',
      etiqueta: '24 mm FF',
      sensorId: sensorFF.id,
      tuboId: 'objetivo-24-f28',
      distanciaFocalMm: 24,
      aperturaMm: 8.57,
      factorFocal: 1,
      numeroFManual: 2.8,
    };

    const resGA = calcularAstrofotografia(
      configGranAngular,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      0,
      2.5,
      1,
      sensorFF
    );

    const fovEsperadoAnchoGA = 2 * Math.atan(36 / (2 * 24)) * (180 / Math.PI);
    const fovEsperadoAltoGA = 2 * Math.atan(24 / (2 * 24)) * (180 / Math.PI);

    expect(resGA.fovPanelAnchoDeg).toBeCloseTo(fovEsperadoAnchoGA, 4);
    expect(resGA.fovPanelAltoDeg).toBeCloseTo(fovEsperadoAltoGA, 4);
    // La aproximación lineal (36/24 * 57.2958 ≈ 85.94°) sobrestimaría gravemente; arctan da ~73.74°
    expect(resGA.fovPanelAnchoDeg).toBeLessThan(75);
    expect(resGA.fovPanelAnchoDeg).toBeGreaterThan(73);
    expect(resGA.escalaPlacaArcsecPx).toBeCloseTo((206.264806 * sensorFF.tamanoPixelUm) / 24, 3);
    expect(resGA.resolucionDawesArcsec).toBeCloseTo(116 / 8.57, 2);
    expect(resGA.evaluacionMuestreo).toBe('submuestreado');

    const configFocalLarga: ConfiguracionOpticaAstrofoto = {
      id: 'sct',
      etiqueta: '2000 mm FF',
      sensorId: sensorFF.id,
      tuboId: 'personalizado',
      distanciaFocalMm: 2000,
      aperturaMm: 200,
      factorFocal: 1,
    };

    const resFL = calcularAstrofotografia(
      configFocalLarga,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      0,
      2.5,
      1,
      sensorFF
    );

    const fovEsperadoAnchoFL = 2 * Math.atan(36 / (2 * 2000)) * (180 / Math.PI);
    expect(resFL.fovPanelAnchoDeg).toBeCloseTo(fovEsperadoAnchoFL, 5);
    expect(resFL.fovPanelAnchoArcmin).toBeCloseTo(fovEsperadoAnchoFL * 60, 4);
    expect(resFL.resolucionDawesArcsec).toBeCloseTo(116 / 200, 3);
    expect(resFL.escalaPlacaArcsecPx).toBeCloseTo((206.264806 * sensorFF.tamanoPixelUm) / 2000, 3);
    expect(resFL.evaluacionMuestreo).toBe('sobremuestreado');
  });

  it('evalúa correctamente muestreo óptimo frente al seeing', () => {
    const configOptima: ConfiguracionOpticaAstrofoto = {
      id: 'optimo',
      etiqueta: '650 mm IMX533',
      sensorId: sensorImx533.id,
      tuboId: 'newton-130-650',
      distanciaFocalMm: 650,
      aperturaMm: 130,
      factorFocal: 1,
    };

    const res = calcularAstrofotografia(
      configOptima,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      20,
      2.5,
      1,
      sensorImx533
    );

    // 206.264806 * 3.76 / 650 ≈ 1.193 "/px -> entre 2.5/3 (0.83) y 2.5/1.5 (1.67) => optimo
    expect(res.escalaPlacaArcsecPx).toBeCloseTo(1.193, 2);
    expect(res.evaluacionMuestreo).toBe('optimo');
  });

  it('aplica la Regla NPF exacta en ecuador celeste, latitud media y acota en polo celeste sin Infinity ni NaN', () => {
    const config24: ConfiguracionOpticaAstrofoto = {
      id: 'npf-test',
      etiqueta: '24 mm f/2.8 FF',
      sensorId: sensorFF.id,
      tuboId: 'objetivo-24-f28',
      distanciaFocalMm: 24,
      aperturaMm: 8.57,
      factorFocal: 1,
      numeroFManual: 2.8,
    };

    const resEcuador = calcularAstrofotografia(
      config24,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      0,
      2.5,
      1,
      sensorFF
    );
    const resMedia = calcularAstrofotografia(
      config24,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      45,
      2.5,
      1,
      sensorFF
    );
    const resTolerante = calcularAstrofotografia(
      config24,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      0,
      2.5,
      2,
      sensorFF
    );
    const resPoloNorte = calcularAstrofotografia(
      config24,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      90,
      2.5,
      1,
      sensorFF
    );
    const resPoloSur = calcularAstrofotografia(
      config24,
      PARAMETROS_MOSAICO_POR_DEFECTO,
      -89.7,
      2.5,
      1,
      sensorFF
    );

    const numerador = 16.856 * 2.8 + 0.0997 * 24 + 13.713 * sensorFF.tamanoPixelUm;
    expect(resEcuador.exposicionNpfSeg).toBeCloseTo(numerador / 24, 3);
    expect(resEcuador.cercaPoloCeleste).toBe(false);
    expect(resEcuador.exposicionRegla500Seg).toBeCloseTo(500 / (24 * sensorFF.factorRecorte), 3);
    // NPF k=1 es mucho más exigente que la clásica regla del 500 en sensores modernos
    expect(resEcuador.exposicionNpfSeg).toBeLessThan(resEcuador.exposicionRegla500Seg);

    // En declinación 45°, el tiempo NPF aumenta por 1/cos(45°) ≈ 1.414
    expect(resMedia.exposicionNpfSeg).toBeCloseTo(resEcuador.exposicionNpfSeg / Math.cos(Math.PI / 4), 3);
    expect(resTolerante.exposicionNpfSeg).toBeCloseTo(resEcuador.exposicionNpfSeg * 2, 3);

    // Polo celeste: marcado y acotado a tope seguro (<= 600 s), jamás Infinity ni NaN
    expect(resPoloNorte.cercaPoloCeleste).toBe(true);
    expect(Number.isFinite(resPoloNorte.exposicionNpfSeg)).toBe(true);
    expect(resPoloNorte.exposicionNpfSeg).toBeLessThanOrEqual(600);
    expect(resPoloNorte.exposicionNpfSeg).toBeGreaterThan(0);

    expect(resPoloSur.cercaPoloCeleste).toBe(true);
    expect(Number.isFinite(resPoloSur.exposicionNpfSeg)).toBe(true);
    expect(resPoloSur.exposicionNpfSeg).toBeLessThanOrEqual(600);
  });

  it('calcula geometría de mosaicos (1×1, 2×2, 3×2) centrados exactamente en (0, 0) con solapamiento 0–50%', () => {
    const casos: ParametrosMosaicoAstrofoto[] = [
      { panelesX: 1, panelesY: 1, solapamientoPct: 20, rotacionGrados: 0 },
      { panelesX: 2, panelesY: 2, solapamientoPct: 25, rotacionGrados: 30 },
      { panelesX: 3, panelesY: 2, solapamientoPct: 0, rotacionGrados: 90 },
      { panelesX: 3, panelesY: 3, solapamientoPct: 50, rotacionGrados: 180 },
    ];

    for (const mos of casos) {
      const res = calcularAstrofotografia(
        CONFIGURACION_OPTICA_A_DEFECTO,
        mos,
        41.2,
        2.5,
        1
      );
      expect(res.paneles).toHaveLength(mos.panelesX * mos.panelesY);

      const mediaX =
        res.paneles.reduce((acc, p) => acc + p.desplazamientoXDeg, 0) / res.paneles.length;
      const mediaY =
        res.paneles.reduce((acc, p) => acc + p.desplazamientoYDeg, 0) / res.paneles.length;
      expect(mediaX).toBeCloseTo(0, 10);
      expect(mediaY).toBeCloseTo(0, 10);

      const pasoX = res.fovPanelAnchoDeg * (1 - mos.solapamientoPct / 100);
      const pasoY = res.fovPanelAltoDeg * (1 - mos.solapamientoPct / 100);
      expect(res.fovTotalAnchoDeg).toBeCloseTo(
        res.fovPanelAnchoDeg + (mos.panelesX - 1) * pasoX,
        6
      );
      expect(res.fovTotalAltoDeg).toBeCloseTo(
        res.fovPanelAltoDeg + (mos.panelesY - 1) * pasoY,
        6
      );
    }
  });

  it('genera plan de integración con ventana útil válida y maneja ventana de 0 min sin dividir por cero', () => {
    const res = calcularAstrofotografia(
      CONFIGURACION_OPTICA_A_DEFECTO,
      { panelesX: 2, panelesY: 1, solapamientoPct: 20, rotacionGrados: 15 },
      41.2,
      2.5,
      1,
      sensorImx533
    );

    const planValido = calcularPlanIntegracion(res, {
      modoSeguimiento: 'montura_ecuatorial',
      altitudMinimaDeg: 20,
      ventanaUtilMinutos: 180,
      ventanaInicioLocalTexto: '22:00',
      ventanaFinLocalTexto: '01:00',
      bortle: 4,
      iluminacionLunarPct: 12,
      sensor: sensorImx533,
    });

    expect(planValido.tomasLightPorPanel).toBeGreaterThan(0);
    expect(planValido.tomasLightTotales).toBe(planValido.tomasLightPorPanel * 2);
    expect(planValido.tomasDark).toBeGreaterThanOrEqual(15);
    expect(planValido.tomasFlat).toBe(25);
    expect(planValido.tomasBias).toBe(30);
    expect(planValido.integracionTotalMinutos).toBeGreaterThan(0);
    expect(planValido.espacioEstimadoMb).toBeGreaterThan(0);

    const planSinVentana = calcularPlanIntegracion(res, {
      modoSeguimiento: 'tripode_sin_seguimiento',
      altitudMinimaDeg: 30,
      ventanaUtilMinutos: 0,
      ventanaInicioLocalTexto: null,
      ventanaFinLocalTexto: null,
      bortle: 7,
      iluminacionLunarPct: 80,
      sensor: sensorImx533,
    });

    expect(planSinVentana.ventanaUtilMinutos).toBe(0);
    expect(planSinVentana.ventanaInicioLocalTexto).toBeNull();
    expect(planSinVentana.ventanaFinLocalTexto).toBeNull();
    expect(planSinVentana.tomasLightPorPanel).toBe(0);
    expect(planSinVentana.tomasLightTotales).toBe(0);
    expect(planSinVentana.integracionTotalMinutos).toBe(0);
    expect(planSinVentana.espacioEstimadoMb).toBe(0);
    expect(Number.isNaN(planSinVentana.integracionTotalMinutos)).toBe(false);

    const md = generarResumenMarkdownAstrofoto({
      nombreObjetivo: 'M31 · Galaxia de Andrómeda',
      astroId: 'M31',
      ubicacionNombre: 'Sierra de Guadarrama',
      claveDiaCivil: '2026-10-15',
      timezone: 'Europe/Madrid',
      bortle: 4,
      declinacionDeg: 41.27,
      seeingArcsec: 2.5,
      factorToleranciaNpf: 1,
      etiquetaEquipo: construirEtiquetaEquipoAstrofoto(CONFIGURACION_OPTICA_A_DEFECTO, sensorImx533),
      sensor: sensorImx533,
      mosaico: { panelesX: 2, panelesY: 1, solapamientoPct: 20, rotacionGrados: 15 },
      resultado: res,
      plan: planValido,
    });

    expect(md).toContain('# Plan de Captura Astrofotográfica — M31 · Galaxia de Andrómeda');
    expect(md).toContain('Regla NPF');
    expect(md).toContain('22:00–01:00');
    expect(md).toContain('Europe/Madrid');
    expect(md).toContain('Darks');
  });

  it('degrada de forma segura ante NaN, valores extremos y curvas vacías', () => {
    const configExtrema = normalizarConfiguracionOpticaAstrofoto({
      distanciaFocalMm: Number.NaN,
      aperturaMm: -50,
      factorFocal: 99,
    });
    expect(configExtrema.distanciaFocalMm).toBeGreaterThanOrEqual(10);
    expect(configExtrema.aperturaMm).toBeGreaterThanOrEqual(1);
    expect(configExtrema.factorFocal).toBeLessThanOrEqual(5);

    const mosaicoExtremo = normalizarParametrosMosaico({
      panelesX: 99 as unknown as 1,
      panelesY: -2 as unknown as 1,
      solapamientoPct: 140,
      rotacionGrados: -45,
    });
    expect(mosaicoExtremo.panelesX).toBe(1);
    expect(mosaicoExtremo.panelesY).toBe(1);
    expect(mosaicoExtremo.solapamientoPct).toBe(50);
    expect(mosaicoExtremo.rotacionGrados).toBe(315);

    const res = calcularAstrofotografia(
      configExtrema,
      mosaicoExtremo,
      Number.NaN,
      Number.NaN,
      1
    );
    expect(Number.isFinite(res.fovPanelAnchoDeg)).toBe(true);
    expect(Number.isFinite(res.exposicionNpfSeg)).toBe(true);
    expect(Number.isFinite(res.escalaPlacaArcsecPx)).toBe(true);

    const curvaVacia: DatosCurvaAltitudNocturna = {
      claveDiaCivil: '2026-10-15',
      astroId: 'M31',
      nombreAstro: 'M31',
      puntos: [],
      ventanaOptima: null,
      crepusculos: {
        civilInicioMs: null,
        nauticoInicioMs: null,
        astronomicoInicioMs: null,
        astronomicoFinMs: null,
        nauticoFinMs: null,
        civilFinMs: null,
      },
      esCircumpolar: false,
      nuncaCulminaSobreHorizonte: true,
    };
    expect(extraerVentanaUtilDeCurva(curvaVacia, 20).duracionMinutos).toBe(0);
    expect(formatearEspacioDisco(2048)).toBe('2,00 GB');
    expect(CATALOGO_SENSORES_ASTROFOTO.length).toBeGreaterThanOrEqual(10);
    expect(OPCIONES_OPTICA_ASTROFOTO.length).toBeGreaterThanOrEqual(8);
  });

  it('obtiene declinaciones reales de catálogo Messier y Sistema Solar con astronomy-engine', () => {
    const decM31 = obtenerDeclinacionObjetivoAstrofoto('M31', new Date('2026-10-15T12:00:00Z'), {
      latitud: 40.4,
      longitud: -3.7,
      altitud: 650,
    });
    expect(decM31).toBeCloseTo(41.27, 1);

    const decLuna = obtenerDeclinacionObjetivoAstrofoto('Moon', new Date('2026-10-15T12:00:00Z'), {
      latitud: 40.4,
      longitud: -3.7,
      altitud: 650,
    });
    expect(Number.isFinite(decLuna)).toBe(true);
    expect(Math.abs(decLuna)).toBeLessThanOrEqual(30);
  });

  it('proyecta esquinas en plano tangente y traza retícula en Canvas con colores rojos puros en tema rojo', () => {
    const centro = desplazarEnPlanoTangenteHorizontal(45, 180, 0, 0, 35);
    expect(centro.altitud).toBeCloseTo(45, 5);
    expect(centro.acimut).toBeCloseTo(180, 5);

    const esquinaCenit = desplazarEnPlanoTangenteHorizontal(90, 0, 1.5, 1.0, 45);
    expect(Number.isFinite(esquinaCenit.altitud)).toBe(true);
    expect(Number.isFinite(esquinaCenit.acimut)).toBe(true);

    const estilosUsados: string[] = [];
    const ctxMock = {
      save: () => undefined,
      restore: () => undefined,
      beginPath: () => undefined,
      moveTo: () => undefined,
      lineTo: () => undefined,
      closePath: () => undefined,
      fill: () => undefined,
      stroke: () => undefined,
      set lineCap(_v: string) {},
      set lineJoin(_v: string) {},
      set lineWidth(_v: number) {},
      set strokeStyle(v: string) {
        estilosUsados.push(v);
      },
      set fillStyle(v: string) {
        estilosUsados.push(v);
      },
    } as unknown as CanvasRenderingContext2D;

    const encuadre: ConfiguracionEncuadreBoveda = {
      activa: true,
      astroId: 'M31',
      nombreObjetivo: 'M31 · Andrómeda',
      etiquetaOptica: '650 mm · APS-C',
      fovPanelAnchoDeg: 2.07,
      fovPanelAltoDeg: 1.37,
      panelesX: 2,
      panelesY: 1,
      solapamientoPct: 20,
      rotacionGrados: 30,
    };

    const parametros: ParametrosProyeccionBoveda = {
      modo: '3d',
      tamanoLogico: 640,
      centroX: 320,
      centroY: 320,
      radioHorizonte: 280,
      azimutCamaraDeg: 180,
      altitudCamaraDeg: 35,
      nivelZoom: 1,
      desplazamientoX: 0,
      desplazamientoY: 0,
    };

    const etiquetas = dibujarReticulaEncuadreBoveda(
      ctxMock,
      encuadre,
      { altitud: 45, acimut: 180 },
      parametros,
      'rojo',
      true,
      1
    );

    expect(etiquetas.length).toBeGreaterThan(0);
    expect(etiquetas[0].texto).toContain('650 mm · APS-C');
    expect(etiquetas[0].texto).toContain('2×1');
    expect(etiquetas[0].color).toBe('#ef4444');
    // Ningún estilo usado en tema rojo debe contener azul, cian, verde, amarillo o blanco
    for (const estilo of estilosUsados) {
      expect(estilo).not.toMatch(/#(?:fff|ffffff|38bdf8|bae6fd|e0f2fe|0369a1|0c4a6e)/i);
    }
  });

  it('evalúa horizonte omitido/despejado, obstrucción parcial, bloqueo total sin NaN, reparto de mosaico 2×2/3×3 y Markdown escapado', () => {
    const baseMs = Date.parse('2026-10-15T20:00:00Z');
    const altitudes = [25, 35, 45, 55, 60, 55, 45, 35, 25]; // 9 muestras cada 15 min => 120 min
    const acimuts = [120, 135, 150, 165, 180, 195, 210, 225, 240];

    const construirCurva = (altitudHorizonteFn: (az: number) => number): DatosCurvaAltitudNocturna => {
      const puntos: PuntoCurvaAltitud[] = altitudes.map((alt, idx) => {
        const instanteMs = baseMs + idx * 15 * 60_000;
        const horas = 22 + Math.floor((idx * 15) / 60);
        const mins = (idx * 15) % 60;
        const horaTexto = `${String(horas % 24).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        const az = acimuts[idx];
        return {
          instanteMs,
          horaLocalTexto: horaTexto,
          altitudAstroDeg: alt,
          acimutAstroDeg: az,
          altitudHorizonteGrados: altitudHorizonteFn(az),
          altitudLunaDeg: -25,
          altitudSolDeg: -24,
          esNocheAstronomica: true,
        };
      });

      return {
        claveDiaCivil: '2026-10-15',
        astroId: 'M31',
        nombreAstro: 'M31 · Andrómeda',
        puntos,
        ventanaOptima: null,
        crepusculos: {
          civilInicioMs: null,
          nauticoInicioMs: null,
          astronomicoInicioMs: null,
          astronomicoFinMs: null,
          nauticoFinMs: null,
          civilFinMs: null,
        },
        esCircumpolar: false,
        nuncaCulminaSobreHorizonte: false,
      };
    };

    const curvaDespejada = construirCurva(() => 0);

    // 1. Horizonte omitido y PERFIL_HORIZONTE_DESPEJADO: retrocompatibilidad exacta
    const resumenOmitido = evaluarObstruccionHorizonteAstrofoto(
      curvaDespejada,
      curvaDespejada,
      undefined,
      1,
      20
    );
    const resumenDespejado = evaluarObstruccionHorizonteAstrofoto(
      curvaDespejada,
      curvaDespejada,
      PERFIL_HORIZONTE_DESPEJADO,
      1,
      20
    );
    expect(resumenOmitido.estado).toBe('despejado');
    expect(resumenOmitido.minutosPerdidosPorHorizonte).toBe(0);
    expect(resumenOmitido.minutosUtilesEfectivos).toBe(120);
    expect(resumenOmitido.minutosPorPanelEfectivos).toBe(120);
    expect(resumenOmitido.avisoCobertura).toBeNull();
    expect(resumenDespejado).toEqual(resumenOmitido);

    // 2. Obstrucción parcial (horizonte a 40° recorta las muestras de 25° y 35° -> quedan 45..60..45 = 60 min)
    const perfilParcial: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [0, 45, 90, 135, 180, 225, 270, 315].map((az) => ({
        acimutGrados: az,
        altitudGrados: 40,
      })),
    };
    const curvaParcial = construirCurva(() => 40);
    const resumenParcial2x2 = evaluarObstruccionHorizonteAstrofoto(
      curvaDespejada,
      curvaParcial,
      perfilParcial,
      4,
      20
    );
    expect(resumenParcial2x2.estado).toBe('parcial_horizonte');
    expect(resumenParcial2x2.altitudHorizonteCulminacionGrados).toBe(40);
    expect(resumenParcial2x2.minutosUtilesEfectivos).toBe(60);
    expect(resumenParcial2x2.minutosPerdidosPorHorizonte).toBe(60);
    expect(resumenParcial2x2.minutosPorPanelEfectivos).toBe(15);
    expect(resumenParcial2x2.avisoCobertura).toContain('60 min');

    // Mosaico 3×3 (9 paneles) sobre 60 min => floor(60/9) = 6 min/panel (< 15 min) con aviso orientativo
    const resumenParcial3x3 = evaluarObstruccionHorizonteAstrofoto(
      curvaDespejada,
      curvaParcial,
      perfilParcial,
      9,
      20
    );
    expect(resumenParcial3x3.estado).toBe('parcial_horizonte');
    expect(resumenParcial3x3.minutosPorPanelEfectivos).toBe(6);
    expect(resumenParcial3x3.avisoCobertura).toContain('< 15 min');

    // 3. Bloqueo total (horizonte a 70° > máximo de 60°) sin NaN ni división por cero
    const perfilBloqueado: PerfilHorizonteLocal = {
      idPreset: 'personalizado',
      puntos: [0, 45, 90, 135, 180, 225, 270, 315].map((az) => ({
        acimutGrados: az,
        altitudGrados: 70,
      })),
    };
    const curvaBloqueada = construirCurva(() => 70);
    const resumenBloqueado = evaluarObstruccionHorizonteAstrofoto(
      curvaDespejada,
      curvaBloqueada,
      perfilBloqueado,
      4,
      20
    );
    expect(resumenBloqueado.estado).toBe('bloqueado_horizonte');
    expect(resumenBloqueado.minutosUtilesEfectivos).toBe(0);
    expect(resumenBloqueado.minutosPorPanelEfectivos).toBe(0);
    expect(resumenBloqueado.minutosPerdidosPorHorizonte).toBe(120);
    expect(resumenBloqueado.altitudHorizonteCulminacionGrados).toBe(70);
    expect(resumenBloqueado.avisoCobertura).toContain('0 min/panel');

    const res2x2 = calcularAstrofotografia(
      CONFIGURACION_OPTICA_A_DEFECTO,
      { panelesX: 2, panelesY: 2, solapamientoPct: 20, rotacionGrados: 0 },
      41.2,
      2.5,
      1,
      sensorImx533
    );
    const planBloqueado = calcularPlanIntegracion(res2x2, {
      modoSeguimiento: 'montura_ecuatorial',
      altitudMinimaDeg: 20,
      ventanaUtilMinutos: 120,
      ventanaInicioLocalTexto: '22:00',
      ventanaFinLocalTexto: '00:00',
      bortle: 4,
      iluminacionLunarPct: 10,
      sensor: sensorImx533,
      perfilHorizonte: perfilBloqueado,
      resumenHorizonte: resumenBloqueado,
    });
    expect(planBloqueado.ventanaUtilMinutos).toBe(0);
    expect(planBloqueado.tomasLightPorPanel).toBe(0);
    expect(planBloqueado.tomasLightTotales).toBe(0);
    expect(Number.isNaN(planBloqueado.integracionTotalMinutos)).toBe(false);
    expect(planBloqueado.notaCielo).toContain('horizonte local');

    // 4. Salida Markdown incluye estado de horizonte, minutos por panel y escapa caracteres `|`
    const mdHorizonte = generarResumenMarkdownAstrofoto({
      nombreObjetivo: 'M31 | Andrómeda',
      astroId: 'M31',
      ubicacionNombre: 'Azotea | Madrid',
      claveDiaCivil: '2026-10-15',
      timezone: 'Europe/Madrid',
      bortle: 5,
      declinacionDeg: 41.27,
      seeingArcsec: 2.5,
      factorToleranciaNpf: 1,
      etiquetaEquipo: 'Newton 150 | IMX533',
      sensor: sensorImx533,
      mosaico: { panelesX: 2, panelesY: 2, solapamientoPct: 20, rotacionGrados: 0 },
      resultado: res2x2,
      plan: calcularPlanIntegracion(res2x2, {
        modoSeguimiento: 'montura_ecuatorial',
        altitudMinimaDeg: 20,
        ventanaUtilMinutos: resumenParcial2x2.minutosUtilesEfectivos,
        ventanaInicioLocalTexto: '22:30',
        ventanaFinLocalTexto: '23:30',
        bortle: 5,
        iluminacionLunarPct: 15,
        sensor: sensorImx533,
        perfilHorizonte: perfilParcial,
        resumenHorizonte: resumenParcial2x2,
      }),
      perfilHorizonte: perfilParcial,
      resumenHorizonte: resumenParcial2x2,
    });

    expect(mdHorizonte).toContain('Horizonte local y cobertura');
    expect(mdHorizonte).toContain('Parcial por horizonte');
    expect(mdHorizonte).toContain('15 min/panel');
    expect(mdHorizonte).toContain('M31 \\| Andrómeda');
    expect(mdHorizonte).toContain('Azotea \\| Madrid');
  });
});

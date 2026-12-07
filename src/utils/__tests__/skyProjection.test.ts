import { describe, expect, it } from 'vitest';
import { CONSTELACIONES_IAU } from '../../data/constelacionesIAU';
import { CATALOGO_ESTRELLAS } from '../../data/estrellasMag4';
import { DEFAULT_STAR_CHART_LOCATION } from '../../hooks/useStarChart';
import type { ProjectedStar, SpectralClass, StarChartObserver } from '../../types/starChart';
import {
  ALTITUD_MINIMA_ESTEREOGRAFICA,
  ZOOM_MAXIMO_BOVEDA,
  ZOOM_MINIMO_BOVEDA,
  adaptarEstrellasParaCarta,
  aplicarTransformacionZoomBoveda,
  calcularDesplazamientoZoomFocal,
  calcularZoomFocalBoveda,
  convertirPunteroACoordenadasLogicas,
  equatorialToHorizontal,
  findNearestStar,
  getLocalSiderealTimeDeg,
  getSpectralColor,
  invertirTransformacionZoomBoveda,
  isValidStarChartObserver,
  projectStereographic,
  proyectarCoordenadasHorizontales,
  proyectarCoordenadasHorizontalesBase,
  recortarSegmentoAlHorizonte,
  toJulianDate,
  type ParametrosProyeccionBoveda,
} from '../skyProjection';

const ESTRELLAS_CARTA = adaptarEstrellasParaCarta(CATALOGO_ESTRELLAS);

describe('Adaptación de catálogos SSOT para la Carta Astronómica', () => {
  it('adapta CATALOGO_ESTRELLAS y consume las 88 constelaciones IAU sin catálogos paralelos', () => {
    expect(ESTRELLAS_CARTA.length).toBeGreaterThanOrEqual(400);
    expect(CONSTELACIONES_IAU).toHaveLength(88);

    const ids = new Set<string>();
    for (const star of ESTRELLAS_CARTA) {
      expect(ids.has(star.id)).toBe(false);
      ids.add(star.id);
      expect(star.raHours).toBeGreaterThanOrEqual(0);
      expect(star.raHours).toBeLessThan(24);
      expect(star.decDeg).toBeGreaterThanOrEqual(-90);
      expect(star.decDeg).toBeLessThanOrEqual(90);
    }
  });
});

describe('Motor de proyección celeste (skyProjection)', () => {
  it('calcula correctamente la Fecha Juliana para J2000 y época Unix', () => {
    expect(toJulianDate(new Date('2000-01-01T12:00:00Z'))).toBeCloseTo(2451545.0, 6);
    expect(toJulianDate(new Date('1970-01-01T00:00:00Z'))).toBeCloseTo(2440587.5, 6);
  });

  it('calcula el Tiempo Sidéreo Local dentro de [0, 360) y avanza ~15.041° por hora', () => {
    const t0 = new Date('2026-11-28T22:00:00Z');
    const t1 = new Date('2026-11-28T23:00:00Z');
    const lst0 = getLocalSiderealTimeDeg(t0, DEFAULT_STAR_CHART_LOCATION.longitude);
    const lst1 = getLocalSiderealTimeDeg(t1, DEFAULT_STAR_CHART_LOCATION.longitude);

    expect(lst0).toBeGreaterThanOrEqual(0);
    expect(lst0).toBeLessThan(360);
    const delta = (lst1 - lst0 + 360) % 360;
    expect(delta).toBeCloseTo(15.041, 2);
  });

  it('ubica a Polaris cerca del Norte a ~40° de altitud desde Madrid', () => {
    const polaris = ESTRELLAS_CARTA.find((s) => s.id === 'Alp UMi');
    expect(polaris).toBeDefined();

    const observer: StarChartObserver = {
      latitude: DEFAULT_STAR_CHART_LOCATION.latitude,
      longitude: DEFAULT_STAR_CHART_LOCATION.longitude,
      date: new Date('2026-11-28T22:30:00Z'),
    };

    const horiz = equatorialToHorizontal(polaris!.raHours, polaris!.decDeg, observer);
    expect(horiz.altitudeDeg).toBeGreaterThan(39);
    expect(horiz.altitudeDeg).toBeLessThan(42);
    const angularDistFromNorth = Math.min(horiz.azimuthDeg, 360 - horiz.azimuthDeg);
    expect(angularDistFromNorth).toBeLessThan(2);
  });

  it('mantiene estabilidad numérica sin NaN en polos, cenit y Hemisferio Sur durante 24 horas', () => {
    const observers: StarChartObserver[] = [
      { latitude: 90, longitude: 0, date: new Date('2026-06-21T00:00:00Z') },
      { latitude: -90, longitude: 0, date: new Date('2026-06-21T00:00:00Z') },
      { latitude: -34.6037, longitude: -58.3816, date: new Date('2026-06-21T02:00:00Z') },
      { latitude: 0, longitude: 0, date: new Date('2026-03-21T00:00:00Z') },
    ];

    for (const baseObserver of observers) {
      for (let hourOffset = 0; hourOffset < 24; hourOffset += 3) {
        const obs: StarChartObserver = {
          ...baseObserver,
          date: new Date(baseObserver.date.getTime() + hourOffset * 3_600_000),
        };
        for (const star of ESTRELLAS_CARTA) {
          const { altitudeDeg, azimuthDeg } = equatorialToHorizontal(
            star.raHours,
            star.decDeg,
            obs
          );
          expect(Number.isFinite(altitudeDeg)).toBe(true);
          expect(Number.isFinite(azimuthDeg)).toBe(true);
          expect(altitudeDeg).toBeGreaterThanOrEqual(-90);
          expect(altitudeDeg).toBeLessThanOrEqual(90);
          expect(azimuthDeg).toBeGreaterThanOrEqual(0);
          expect(azimuthDeg).toBeLessThan(360);
        }
      }
    }

    // En Buenos Aires, Acrux (Dec -63.1°) es circumpolar (siempre sobre el horizonte) y Polaris siempre bajo él
    const buenosAires: StarChartObserver = {
      latitude: -34.6037,
      longitude: -58.3816,
      date: new Date('2026-05-15T02:00:00Z'),
    };
    const acrux = ESTRELLAS_CARTA.find((s) => s.id === 'Alp1 Cru')!;
    const polaris = ESTRELLAS_CARTA.find((s) => s.id === 'Alp UMi')!;
    expect(equatorialToHorizontal(acrux.raHours, acrux.decDeg, buenosAires).altitudeDeg).toBeGreaterThan(0);
    expect(equatorialToHorizontal(polaris.raHours, polaris.decDeg, buenosAires).altitudeDeg).toBeLessThan(0);

    // Polos celestes exactos (dec = ±90°) desde polos geográficos (±90°) sin NaN
    for (const decPolo of [90, -90]) {
      for (const latPolo of [90, -90]) {
        const res = equatorialToHorizontal(0, decPolo, {
          latitude: latPolo,
          longitude: 0,
          date: new Date('2026-06-21T00:00:00Z'),
        });
        expect(Number.isFinite(res.altitudeDeg)).toBe(true);
        expect(Number.isFinite(res.azimuthDeg)).toBe(true);
        expect(res.altitudeDeg).toBeGreaterThanOrEqual(-90);
        expect(res.altitudeDeg).toBeLessThanOrEqual(90);
        expect(res.azimuthDeg).toBeGreaterThanOrEqual(0);
        expect(res.azimuthDeg).toBeLessThan(360);
      }
    }
  });

  it('proyecta con orientación celeste correcta y protege contra la singularidad del nadir (alt <= -85°)', () => {
    const cx = 250;
    const cy = 250;
    const r = 200;

    const zenith = projectStereographic(90, 0, cx, cy, r);
    expect(zenith.x).toBeCloseTo(cx, 5);
    expect(zenith.y).toBeCloseTo(cy, 5);

    const north = projectStereographic(0, 0, cx, cy, r);
    expect(north.x).toBeCloseTo(cx, 5);
    expect(north.y).toBeCloseTo(cy - r, 5);

    const east = projectStereographic(0, 90, cx, cy, r);
    expect(east.x).toBeCloseTo(cx - r, 5);
    expect(east.y).toBeCloseTo(cy, 5);

    const south = projectStereographic(0, 180, cx, cy, r);
    expect(south.x).toBeCloseTo(cx, 5);
    expect(south.y).toBeCloseTo(cy + r, 5);

    const west = projectStereographic(0, 270, cx, cy, r);
    expect(west.x).toBeCloseTo(cx + r, 5);
    expect(west.y).toBeCloseTo(cy, 5);

    // Estabilidad acotada incluso en -85° y -90° (sin división por cero ni estiramiento infinito)
    const limiteNadir = projectStereographic(ALTITUD_MINIMA_ESTEREOGRAFICA, 45, cx, cy, r);
    const nadirExacto = projectStereographic(-90, 45, cx, cy, r);
    expect(Number.isFinite(nadirExacto.x)).toBe(true);
    expect(Number.isFinite(nadirExacto.y)).toBe(true);
    expect(nadirExacto.x).toBeCloseTo(limiteNadir.x, 5);
    expect(nadirExacto.y).toBeCloseTo(limiteNadir.y, 5);
  });

  it('recorta segmentos de constelación que cruzan el horizonte por interpolación lineal en alt = 0°', () => {
    // Cruce normal cruzando el meridiano 0°/360° (350° -> 10°)
    const cruzadoNorte = recortarSegmentoAlHorizonte(
      { altitud: 10, acimut: 350 },
      { altitud: -10, acimut: 10 }
    );
    expect(cruzadoNorte).not.toBeNull();
    expect(cruzadoNorte?.desde).toEqual({ altitud: 10, acimut: 350 });
    expect(cruzadoNorte?.hasta.altitud).toBe(0);
    expect(cruzadoNorte?.hasta.acimut).toBeCloseTo(0, 5);

    // Extremo inicial bajo el horizonte y final sobre el horizonte
    const inverso = recortarSegmentoAlHorizonte(
      { altitud: -5, acimut: 90 },
      { altitud: 15, acimut: 110 }
    );
    expect(inverso?.desde.altitud).toBe(0);
    expect(inverso?.desde.acimut).toBeCloseTo(95, 5);
    expect(inverso?.hasta).toEqual({ altitud: 15, acimut: 110 });

    // Segmento completamente bajo el horizonte se descarta
    expect(
      recortarSegmentoAlHorizonte(
        { altitud: -5, acimut: 90 },
        { altitud: -20, acimut: 110 }
      )
    ).toBeNull();
  });

  it('encuentra la estrella visible más cercana respetando hitRadius y visibilidad', () => {
    const mockStars: ProjectedStar[] = [
      {
        star: ESTRELLAS_CARTA[0],
        horizontal: { altitudeDeg: 45, azimuthDeg: 180 },
        x: 100,
        y: 100,
        radius: 3,
        visible: true,
      },
      {
        star: ESTRELLAS_CARTA[1],
        horizontal: { altitudeDeg: 45, azimuthDeg: 182 },
        x: 108,
        y: 100,
        radius: 3,
        visible: true,
      },
      {
        star: ESTRELLAS_CARTA[2],
        horizontal: { altitudeDeg: -10, azimuthDeg: 180 },
        x: 102,
        y: 100,
        radius: 3,
        visible: false,
      },
    ];

    expect(findNearestStar(101, 100, mockStars, 14)?.star.id).toBe(ESTRELLAS_CARTA[0].id);
    expect(findNearestStar(107, 100, mockStars, 14)?.star.id).toBe(ESTRELLAS_CARTA[1].id);
    expect(findNearestStar(200, 200, mockStars, 14)).toBeNull();
  });

  it('valida observadores y devuelve colores espectrales para todas las clases', () => {
    expect(
      isValidStarChartObserver({ latitude: 40.4, longitude: -3.7, date: new Date() })
    ).toBe(true);
    expect(
      isValidStarChartObserver({ latitude: 95, longitude: 0, date: new Date() })
    ).toBe(false);
    expect(
      isValidStarChartObserver({ latitude: 40, longitude: 190, date: new Date() })
    ).toBe(false);
    expect(
      isValidStarChartObserver({ latitude: 40, longitude: 0, date: new Date('invalid') })
    ).toBe(false);

    const classes: SpectralClass[] = ['O', 'B', 'A', 'F', 'G', 'K', 'M'];
    for (const cls of classes) {
      expect(getSpectralColor(cls)).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('Proyección unificada de la bóveda celeste y transformación inversa de puntero', () => {
  const parametrosBase2D: ParametrosProyeccionBoveda = {
    modo: '2d',
    tamanoLogico: 640,
    centroX: 320,
    centroY: 320,
    radioHorizonte: 280,
    azimutCamaraDeg: 0,
    altitudCamaraDeg: 32,
    nivelZoom: 1,
    desplazamientoX: 0,
    desplazamientoY: 0,
  };

  it('proyecta con exactitud el cenit, el horizonte, los puntos cardinales (N, E, S, O) y bajo horizonte en 2D', () => {
    const cenit = proyectarCoordenadasHorizontales(90, 0, parametrosBase2D);
    expect(cenit.x).toBeCloseTo(320, 6);
    expect(cenit.y).toBeCloseTo(320, 6);
    expect(cenit.visible).toBe(true);

    const norte = proyectarCoordenadasHorizontales(0, 0, parametrosBase2D);
    expect(norte.x).toBeCloseTo(320, 6);
    expect(norte.y).toBeCloseTo(320 - 280, 6);
    expect(norte.visible).toBe(true);

    const este = proyectarCoordenadasHorizontales(0, 90, parametrosBase2D);
    expect(este.x).toBeCloseTo(320 - 280, 6);
    expect(este.y).toBeCloseTo(320, 6);
    expect(este.visible).toBe(true);

    const sur = proyectarCoordenadasHorizontales(0, 180, parametrosBase2D);
    expect(sur.x).toBeCloseTo(320, 6);
    expect(sur.y).toBeCloseTo(320 + 280, 6);
    expect(sur.visible).toBe(true);

    const oeste = proyectarCoordenadasHorizontales(0, 270, parametrosBase2D);
    expect(oeste.x).toBeCloseTo(320 + 280, 6);
    expect(oeste.y).toBeCloseTo(320, 6);
    expect(oeste.visible).toBe(true);

    // Bajo horizonte sin incluir esfera completa: marcado como no visible
    const bajoHorizonteOculto = proyectarCoordenadasHorizontales(-15, 45, parametrosBase2D);
    expect(bajoHorizonteOculto.visible).toBe(false);

    // Bajo horizonte con esfera completa: horizonte a mitad de radio y -15° visible más allá
    const parametrosEsferaCompleta: ParametrosProyeccionBoveda = {
      ...parametrosBase2D,
      incluirBajoHorizonte: true,
    };
    const horizonteEsfera = proyectarCoordenadasHorizontales(0, 0, parametrosEsferaCompleta);
    expect(horizonteEsfera.y).toBeCloseTo(320 - 140, 6);
    expect(horizonteEsfera.visible).toBe(true);

    const bajoHorizonteVisible = proyectarCoordenadasHorizontales(-30, 0, parametrosEsferaCompleta);
    expect(bajoHorizonteVisible.visible).toBe(true);
    expect(bajoHorizonteVisible.y).toBeCloseTo(320 - 280 * (120 / 180), 6);
  });

  it('mantiene coherencia exacta 1:1 entre proyección e inversa con zoom 1.0×, zoom 3.0× y pan en 2D y 3D', () => {
    const casos: ParametrosProyeccionBoveda[] = [
      parametrosBase2D,
      {
        ...parametrosBase2D,
        nivelZoom: 3.0,
        desplazamientoX: 84,
        desplazamientoY: -46,
      },
      {
        modo: '3d',
        tamanoLogico: 840,
        anchoLogico: 1440,
        altoLogico: 840,
        centroX: 720,
        centroY: 420,
        radioHorizonte: 384,
        azimutCamaraDeg: 135,
        altitudCamaraDeg: 42,
        nivelZoom: 1.0,
        desplazamientoX: 0,
        desplazamientoY: 0,
      },
      {
        modo: '3d',
        tamanoLogico: 840,
        anchoLogico: 1440,
        altoLogico: 840,
        centroX: 720,
        centroY: 420,
        radioHorizonte: 384,
        azimutCamaraDeg: 215,
        altitudCamaraDeg: 58,
        nivelZoom: 3.0,
        desplazamientoX: -120,
        desplazamientoY: 65,
      },
    ];

    const muestrasHorizontales = [
      { alt: 90, az: 0 },
      { alt: 45, az: 120 },
      { alt: 12, az: 285 },
      { alt: 0, az: 180 },
    ];

    for (const parametros of casos) {
      const anchoLogico = parametros.anchoLogico ?? parametros.tamanoLogico;
      const altoLogico = parametros.altoLogico ?? parametros.tamanoLogico;
      const rect = {
        left: 24,
        top: 68,
        width: anchoLogico * 0.75,
        height: altoLogico * 0.75,
      };

      for (const muestra of muestrasHorizontales) {
        const puntoBase = proyectarCoordenadasHorizontalesBase(muestra.alt, muestra.az, parametros);
        const puntoPantalla = proyectarCoordenadasHorizontales(muestra.alt, muestra.az, parametros);

        // Simulamos un clic exacto sobre las coordenadas CSS donde se dibujó el astro
        const clientX = rect.left + puntoPantalla.x * (rect.width / anchoLogico);
        const clientY = rect.top + puntoPantalla.y * (rect.height / altoLogico);

        const recuperado = convertirPunteroACoordenadasLogicas(clientX, clientY, rect, parametros);
        expect(recuperado).not.toBeNull();
        expect(recuperado!.xLogico).toBeCloseTo(puntoPantalla.x, 6);
        expect(recuperado!.yLogico).toBeCloseTo(puntoPantalla.y, 6);
        expect(recuperado!.xBase).toBeCloseTo(puntoBase.x, 6);
        expect(recuperado!.yBase).toBeCloseTo(puntoBase.y, 6);
      }
    }
  });

  it('protege convertirPunteroACoordenadasLogicas cuando el lienzo tiene ancho o alto 0', () => {
    expect(
      convertirPunteroACoordenadasLogicas(
        100,
        100,
        { left: 0, top: 0, width: 0, height: 400 },
        parametrosBase2D
      )
    ).toBeNull();
    expect(
      convertirPunteroACoordenadasLogicas(
        100,
        100,
        { left: 0, top: 0, width: 400, height: 0 },
        parametrosBase2D
      )
    ).toBeNull();
  });
});

describe('Zoom focal de la bóveda celeste (calcularDesplazamientoZoomFocal)', () => {
  const anchoLogico = 1200;
  const altoLogico = 800;
  const centroX = anchoLogico / 2;
  const centroY = altoLogico / 2;

  it('mantiene inmóvil el punto del cielo bajo el foco al ampliar y reducir de forma encadenada', () => {
    const focoX = 820;
    const focoY = 260;

    // Estado inicial 1.0× sin pan: el punto base bajo el foco coincide con el foco
    const baseInicial = invertirTransformacionZoomBoveda(focoX, focoY, {
      centroX,
      centroY,
      nivelZoom: 1,
      desplazamientoX: 0,
      desplazamientoY: 0,
    });

    // Ampliar 1.0× → 2.0× sobre (focoX, focoY)
    const paso1 = calcularDesplazamientoZoomFocal({
      nivelZoomActual: 1,
      desplazamientoXActual: 0,
      desplazamientoYActual: 0,
      nuevoZoom: 2.0,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX,
      focoY,
    });
    expect(paso1.nivelZoom).toBe(2.0);
    const pantallaPaso1 = aplicarTransformacionZoomBoveda(baseInicial.x, baseInicial.y, {
      centroX,
      centroY,
      ...paso1,
    });
    expect(pantallaPaso1.x).toBeCloseTo(focoX, 6);
    expect(pantallaPaso1.y).toBeCloseTo(focoY, 6);

    // Ampliar de nuevo 2.0× → 3.5× sobre el mismo foco
    const paso2 = calcularDesplazamientoZoomFocal({
      nivelZoomActual: paso1.nivelZoom,
      desplazamientoXActual: paso1.desplazamientoX,
      desplazamientoYActual: paso1.desplazamientoY,
      nuevoZoom: 3.5,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX,
      focoY,
    });
    expect(paso2.nivelZoom).toBe(3.5);
    const pantallaPaso2 = aplicarTransformacionZoomBoveda(baseInicial.x, baseInicial.y, {
      centroX,
      centroY,
      ...paso2,
    });
    expect(pantallaPaso2.x).toBeCloseTo(focoX, 6);
    expect(pantallaPaso2.y).toBeCloseTo(focoY, 6);

    // Reducir 3.5× → 1.75× manteniendo el mismo punto bajo el foco
    const paso3 = calcularDesplazamientoZoomFocal({
      nivelZoomActual: paso2.nivelZoom,
      desplazamientoXActual: paso2.desplazamientoX,
      desplazamientoYActual: paso2.desplazamientoY,
      nuevoZoom: 1.75,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX,
      focoY,
    });
    expect(paso3.nivelZoom).toBe(1.75);
    const pantallaPaso3 = aplicarTransformacionZoomBoveda(baseInicial.x, baseInicial.y, {
      centroX,
      centroY,
      ...paso3,
    });
    expect(pantallaPaso3.x).toBeCloseTo(focoX, 6);
    expect(pantallaPaso3.y).toBeCloseTo(focoY, 6);
  });

  it('mantiene anclado el punto bajo el punto medio de pellizco incluso con desplazamiento simultáneo', () => {
    const focoInicialX = 480;
    const focoInicialY = 310;
    const focoDestinoX = 530;
    const focoDestinoY = 355;

    const resultado = calcularDesplazamientoZoomFocal({
      nivelZoomActual: 1.5,
      desplazamientoXActual: 40,
      desplazamientoYActual: -25,
      nuevoZoom: 2.4,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX: focoInicialX,
      focoY: focoInicialY,
      focoDestinoX,
      focoDestinoY,
    });

    const puntoBase = invertirTransformacionZoomBoveda(focoInicialX, focoInicialY, {
      centroX,
      centroY,
      nivelZoom: 1.5,
      desplazamientoX: 40,
      desplazamientoY: -25,
    });
    const puntoTrasPellizco = aplicarTransformacionZoomBoveda(puntoBase.x, puntoBase.y, {
      centroX,
      centroY,
      ...resultado,
    });

    expect(puntoTrasPellizco.x).toBeCloseTo(focoDestinoX, 6);
    expect(puntoTrasPellizco.y).toBeCloseTo(focoDestinoY, 6);
  });

  it('respeta los límites de pan ±(lado * (zoom - 1)) / 2, acota el zoom a [1.0, 5.0] y restablece en <= 1.001', () => {
    // En el borde extremo, el desplazamiento nunca supera el límite geométrico
    const borde = calcularDesplazamientoZoomFocal({
      nivelZoomActual: 1,
      desplazamientoXActual: 0,
      desplazamientoYActual: 0,
      nuevoZoom: 8.5,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX: 1500,
      focoY: -300,
    });
    const limiteMaxX = (anchoLogico * (ZOOM_MAXIMO_BOVEDA - 1)) / 2;
    const limiteMaxY = (altoLogico * (ZOOM_MAXIMO_BOVEDA - 1)) / 2;
    expect(borde.nivelZoom).toBe(ZOOM_MAXIMO_BOVEDA);
    expect(borde.desplazamientoX).toBe(-limiteMaxX);
    expect(borde.desplazamientoY).toBe(limiteMaxY);

    // Al volver a <= 1.001 se reinicia exactamente a { 1, 0, 0 }
    const reinicio = calcularDesplazamientoZoomFocal({
      nivelZoomActual: 2.5,
      desplazamientoXActual: 180,
      desplazamientoYActual: -95,
      nuevoZoom: 1.001,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX: 760,
      focoY: 320,
    });
    expect(reinicio).toEqual({
      nivelZoom: ZOOM_MINIMO_BOVEDA,
      desplazamientoX: 0,
      desplazamientoY: 0,
    });

    // Valores no finitos no producen NaN
    const noFinito = calcularDesplazamientoZoomFocal({
      nivelZoomActual: Number.NaN,
      desplazamientoXActual: Number.POSITIVE_INFINITY,
      desplazamientoYActual: Number.NaN,
      nuevoZoom: Number.NaN,
      centroX,
      centroY,
      anchoLogico,
      altoLogico,
      focoX: Number.NaN,
      focoY: Number.NaN,
    });
    expect(noFinito).toEqual({
      nivelZoom: ZOOM_MINIMO_BOVEDA,
      desplazamientoX: 0,
      desplazamientoY: 0,
    });
  });

  it('calcularZoomFocalBoveda mantiene inmóvil el astro bajo el foco y acota desplazamiento y rango [1, 5]', () => {
    const focoX = 910;
    const focoY = 210;
    const estado0 = { nivelZoom: 1, desplazamientoX: 0, desplazamientoY: 0 };

    const estado1 = calcularZoomFocalBoveda(estado0, 2.25, focoX, focoY, anchoLogico, altoLogico);
    expect(estado1.nivelZoom).toBe(2.25);
    const puntoPantalla1 = aplicarTransformacionZoomBoveda(focoX, focoY, {
      centroX,
      centroY,
      ...estado1,
    });
    expect(puntoPantalla1.x).toBeCloseTo(focoX, 6);
    expect(puntoPantalla1.y).toBeCloseTo(focoY, 6);

    const estado2 = calcularZoomFocalBoveda(estado1, 3.5, focoX, focoY, anchoLogico, altoLogico);
    expect(estado2.nivelZoom).toBe(3.5);
    const puntoPantalla2 = aplicarTransformacionZoomBoveda(focoX, focoY, {
      centroX,
      centroY,
      ...estado2,
    });
    expect(puntoPantalla2.x).toBeCloseTo(focoX, 6);
    expect(puntoPantalla2.y).toBeCloseTo(focoY, 6);

    // Restablece a origen en <= 1.001
    const reiniciado = calcularZoomFocalBoveda(estado2, 1.0, focoX, focoY, anchoLogico, altoLogico);
    expect(reiniciado).toEqual({ nivelZoom: 1, desplazamientoX: 0, desplazamientoY: 0 });

    // Acota al máximo 5× y a los límites de pan
    const extremo = calcularZoomFocalBoveda(estado0, 9, 2000, -500, anchoLogico, altoLogico);
    expect(extremo.nivelZoom).toBe(5);
    expect(extremo.desplazamientoX).toBe(-(anchoLogico * 4) / 2);
    expect(extremo.desplazamientoY).toBe((altoLogico * 4) / 2);
  });
});

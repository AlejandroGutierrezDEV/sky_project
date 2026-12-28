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
  calcularEasedOutCubico,
  calcularZoomFocalBoveda,
  convertirPunteroACoordenadasLogicas,
  equatorialToHorizontal,
  evaluarAnimacionCamaraBoveda,
  findNearestStar,
  getLocalSiderealTimeDeg,
  getSpectralColor,
  invertirTransformacionZoomBoveda,
  isValidStarChartObserver,
  normalizarDeltaAngularDeg,
  projectStereographic,
  proyectarCoordenadasHorizontales,
  proyectarCoordenadasHorizontalesBase,
  recortarSegmentoAlHorizonte,
  toJulianDate,
  type EstadoAnimacionCamaraBoveda,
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
  }, 15_000);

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

  it('soporta rotación azimutal libre en modo 2D manteniendo hit-testing 1:1 y cardinales sincronizados', () => {
    // Al orientar al Este (90°), el Este queda arriba (cx, cy - r) y el Sur a la izquierda (cx - r, cy)
    const parametrosEste2D: ParametrosProyeccionBoveda = {
      ...parametrosBase2D,
      azimutCamaraDeg: 90,
    };
    const esteArriba = proyectarCoordenadasHorizontales(0, 90, parametrosEste2D);
    expect(esteArriba.x).toBeCloseTo(320, 6);
    expect(esteArriba.y).toBeCloseTo(320 - 280, 6);

    const surIzquierda = proyectarCoordenadasHorizontales(0, 180, parametrosEste2D);
    expect(surIzquierda.x).toBeCloseTo(320 - 280, 6);
    expect(surIzquierda.y).toBeCloseTo(320, 6);

    // Al orientar al Sur (180°), el Sur queda arriba y el Norte abajo
    const parametrosSur2D: ParametrosProyeccionBoveda = {
      ...parametrosBase2D,
      azimutCamaraDeg: 180,
    };
    const surArriba = proyectarCoordenadasHorizontales(0, 180, parametrosSur2D);
    expect(surArriba.x).toBeCloseTo(320, 6);
    expect(surArriba.y).toBeCloseTo(320 - 280, 6);

    const norteAbajo = proyectarCoordenadasHorizontales(0, 0, parametrosSur2D);
    expect(norteAbajo.x).toBeCloseTo(320, 6);
    expect(norteAbajo.y).toBeCloseTo(320 + 280, 6);

    // Coherencia exacta 1:1 de hit-testing en 2D rotado con zoom 2.5× y pan activo
    const parametrosRotadosZoom: ParametrosProyeccionBoveda = {
      ...parametrosBase2D,
      azimutCamaraDeg: 227.5,
      nivelZoom: 2.5,
      desplazamientoX: -54,
      desplazamientoY: 38,
    };
    const rect = { left: 16, top: 32, width: 480, height: 480 };
    const muestras = [
      { alt: 65, az: 35 },
      { alt: 22, az: 227.5 },
      { alt: 5, az: 315 },
    ];

    for (const muestra of muestras) {
      const puntoBase = proyectarCoordenadasHorizontalesBase(
        muestra.alt,
        muestra.az,
        parametrosRotadosZoom
      );
      const puntoPantalla = proyectarCoordenadasHorizontales(
        muestra.alt,
        muestra.az,
        parametrosRotadosZoom
      );
      const clientX = rect.left + puntoPantalla.x * (rect.width / parametrosRotadosZoom.tamanoLogico);
      const clientY = rect.top + puntoPantalla.y * (rect.height / parametrosRotadosZoom.tamanoLogico);
      const recuperado = convertirPunteroACoordenadasLogicas(
        clientX,
        clientY,
        rect,
        parametrosRotadosZoom
      );
      expect(recuperado).not.toBeNull();
      expect(recuperado!.xBase).toBeCloseTo(puntoBase.x, 6);
      expect(recuperado!.yBase).toBeCloseTo(puntoBase.y, 6);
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

describe('Zoom focal de la bóveda celeste (calcularZoomFocalBoveda)', () => {
  const anchoLogico = 1200;
  const altoLogico = 800;
  const centroX = anchoLogico / 2;
  const centroY = altoLogico / 2;

  it('mantiene inmóvil el punto del cielo bajo el cursor al ampliar y reducir de forma encadenada', () => {
    const focoX = 820;
    const focoY = 260;
    const estado0 = { nivelZoom: 1, desplazamientoX: 0, desplazamientoY: 0 };

    const baseInicial = invertirTransformacionZoomBoveda(focoX, focoY, {
      centroX,
      centroY,
      ...estado0,
    });

    // Ampliar 1.0× → 2.25× sobre (focoX, focoY)
    const paso1 = calcularZoomFocalBoveda(estado0, 2.25, focoX, focoY, anchoLogico, altoLogico);
    expect(paso1.nivelZoom).toBe(2.25);
    const pantallaPaso1 = aplicarTransformacionZoomBoveda(baseInicial.x, baseInicial.y, {
      centroX,
      centroY,
      ...paso1,
    });
    expect(pantallaPaso1.x).toBeCloseTo(focoX, 6);
    expect(pantallaPaso1.y).toBeCloseTo(focoY, 6);

    // Ampliar de nuevo 2.25× → 3.5× sobre el mismo foco
    const paso2 = calcularZoomFocalBoveda(paso1, 3.5, focoX, focoY, anchoLogico, altoLogico);
    expect(paso2.nivelZoom).toBe(3.5);
    const pantallaPaso2 = aplicarTransformacionZoomBoveda(baseInicial.x, baseInicial.y, {
      centroX,
      centroY,
      ...paso2,
    });
    expect(pantallaPaso2.x).toBeCloseTo(focoX, 6);
    expect(pantallaPaso2.y).toBeCloseTo(focoY, 6);

    // Reducir 3.5× → 1.75× manteniendo el mismo punto bajo el cursor
    const paso3 = calcularZoomFocalBoveda(paso2, 1.75, focoX, focoY, anchoLogico, altoLogico);
    expect(paso3.nivelZoom).toBe(1.75);
    const pantallaPaso3 = aplicarTransformacionZoomBoveda(baseInicial.x, baseInicial.y, {
      centroX,
      centroY,
      ...paso3,
    });
    expect(pantallaPaso3.x).toBeCloseTo(focoX, 6);
    expect(pantallaPaso3.y).toBeCloseTo(focoY, 6);

    // Cambiar de punto focal con zoom y pan ya activos mantiene invariante el nuevo punto apuntado
    const nuevoFocoX = 430;
    const nuevoFocoY = 510;
    const baseNuevoFoco = invertirTransformacionZoomBoveda(nuevoFocoX, nuevoFocoY, {
      centroX,
      centroY,
      ...paso3,
    });
    const paso4 = calcularZoomFocalBoveda(paso3, 2.8, nuevoFocoX, nuevoFocoY, anchoLogico, altoLogico);
    const pantallaPaso4 = aplicarTransformacionZoomBoveda(baseNuevoFoco.x, baseNuevoFoco.y, {
      centroX,
      centroY,
      ...paso4,
    });
    expect(pantallaPaso4.x).toBeCloseTo(nuevoFocoX, 6);
    expect(pantallaPaso4.y).toBeCloseTo(nuevoFocoY, 6);
  });

  it('restablece exactamente a { nivelZoom: 1, desplazamientoX: 0, desplazamientoY: 0 } cuando nuevoZoom <= 1.001 y protege valores no finitos', () => {
    const estadoAmpliado = { nivelZoom: 2.5, desplazamientoX: 180, desplazamientoY: -95 };

    for (const zoomReinicio of [1.001, 1.0, 0.5, -2]) {
      const reinicio = calcularZoomFocalBoveda(
        estadoAmpliado,
        zoomReinicio,
        760,
        320,
        anchoLogico,
        altoLogico
      );
      expect(reinicio).toEqual({
        nivelZoom: ZOOM_MINIMO_BOVEDA,
        desplazamientoX: 0,
        desplazamientoY: 0,
      });
      expect(Object.is(reinicio.desplazamientoX, -0)).toBe(false);
      expect(Object.is(reinicio.desplazamientoY, -0)).toBe(false);
    }

    const noFinito = calcularZoomFocalBoveda(
      {
        nivelZoom: Number.NaN,
        desplazamientoX: Number.POSITIVE_INFINITY,
        desplazamientoY: Number.NaN,
      },
      Number.NaN,
      Number.NaN,
      Number.NaN,
      anchoLogico,
      altoLogico
    );
    expect(noFinito).toEqual({
      nivelZoom: ZOOM_MINIMO_BOVEDA,
      desplazamientoX: 0,
      desplazamientoY: 0,
    });
  });

  it('acota el zoom a [1.0, 5.0] y mantiene el pan dentro de los límites ±(lado * (nuevoZoom - 1)) / 2', () => {
    const estado0 = { nivelZoom: 1, desplazamientoX: 0, desplazamientoY: 0 };
    const limiteMaxX = (anchoLogico * (ZOOM_MAXIMO_BOVEDA - 1)) / 2;
    const limiteMaxY = (altoLogico * (ZOOM_MAXIMO_BOVEDA - 1)) / 2;

    const extremoPos = calcularZoomFocalBoveda(estado0, 8.5, 2000, -500, anchoLogico, altoLogico);
    expect(extremoPos.nivelZoom).toBe(ZOOM_MAXIMO_BOVEDA);
    expect(extremoPos.desplazamientoX).toBe(-limiteMaxX);
    expect(extremoPos.desplazamientoY).toBe(limiteMaxY);

    const extremoNeg = calcularZoomFocalBoveda(estado0, 6.2, -900, 1800, anchoLogico, altoLogico);
    expect(extremoNeg.nivelZoom).toBe(ZOOM_MAXIMO_BOVEDA);
    expect(extremoNeg.desplazamientoX).toBe(limiteMaxX);
    expect(extremoNeg.desplazamientoY).toBe(-limiteMaxY);
  });
});

describe('Interpolación pura de cámara de la bóveda (normalizarDeltaAngularDeg, calcularEasedOutCubico y evaluarAnimacionCamaraBoveda)', () => {
  it('calcula el camino angular más corto en cruces 350° → 10° (+20°) y 10° → 350° (-20°) sin NaN', () => {
    expect(normalizarDeltaAngularDeg(350, 10)).toBe(20);
    expect(normalizarDeltaAngularDeg(10, 350)).toBe(-20);
    expect(normalizarDeltaAngularDeg(0, 0)).toBe(0);
    expect(normalizarDeltaAngularDeg(45, 135)).toBe(90);
    expect(normalizarDeltaAngularDeg(135, 45)).toBe(-90);
    expect(normalizarDeltaAngularDeg(-10, 10)).toBe(20);
    expect(normalizarDeltaAngularDeg(730, 350)).toBe(-20);
    expect(normalizarDeltaAngularDeg(Number.NaN, 10)).toBe(0);
    expect(normalizarDeltaAngularDeg(10, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('evalúa calcularEasedOutCubico acotado a [0, 1] y protegido contra NaN', () => {
    expect(calcularEasedOutCubico(0)).toBe(0);
    expect(calcularEasedOutCubico(0.5)).toBeCloseTo(0.875, 6);
    expect(calcularEasedOutCubico(1)).toBe(1);
    expect(calcularEasedOutCubico(-0.4)).toBe(0);
    expect(calcularEasedOutCubico(2.5)).toBe(1);
    expect(calcularEasedOutCubico(Number.NaN)).toBe(0);
  });

  it('evalúa evaluarAnimacionCamaraBoveda en t = 0, t = 0.5, t = 1, fuera de rango y con duracionMs <= 0', () => {
    const animacionCruceNorte: EstadoAnimacionCamaraBoveda = {
      activa: true,
      inicioMs: 1000,
      duracionMs: 500,
      origenZoom: 1.0,
      origenPanX: 0,
      origenPanY: 0,
      origenAzimutDeg: 350,
      destinoZoom: 2.2,
      destinoPanX: 80,
      destinoPanY: -40,
      destinoAzimutDeg: 10,
    };

    // t = 0: instante inicial exacto
    const paso0 = evaluarAnimacionCamaraBoveda(animacionCruceNorte, 1000);
    expect(paso0).toEqual({
      zoom: 1.0,
      panX: 0,
      panY: 0,
      azimutDeg: 350,
      finalizada: false,
    });

    // t = 0.5: ease-out cúbica = 0.875, cruce más corto 350° → 10° (+20° * 0.875 = +17.5° → 7.5°)
    const pasoMitad = evaluarAnimacionCamaraBoveda(animacionCruceNorte, 1250);
    expect(pasoMitad.finalizada).toBe(false);
    expect(pasoMitad.zoom).toBeCloseTo(1.0 + 1.2 * 0.875, 6);
    expect(pasoMitad.panX).toBeCloseTo(80 * 0.875, 6);
    expect(pasoMitad.panY).toBeCloseTo(-40 * 0.875, 6);
    expect(pasoMitad.azimutDeg).toBeCloseTo(7.5, 6);

    // t = 1: destino exacto y finalizada = true
    const pasoFin = evaluarAnimacionCamaraBoveda(animacionCruceNorte, 1500);
    expect(pasoFin).toEqual({
      zoom: 2.2,
      panX: 80,
      panY: -40,
      azimutDeg: 10,
      finalizada: true,
    });

    // Fuera de rango: antes de inicioMs y después de inicioMs + duracionMs
    const antesInicio = evaluarAnimacionCamaraBoveda(animacionCruceNorte, 600);
    expect(antesInicio.zoom).toBe(1.0);
    expect(antesInicio.azimutDeg).toBe(350);
    expect(antesInicio.finalizada).toBe(false);

    const trasFinal = evaluarAnimacionCamaraBoveda(animacionCruceNorte, 2600);
    expect(trasFinal).toEqual({
      zoom: 2.2,
      panX: 80,
      panY: -40,
      azimutDeg: 10,
      finalizada: true,
    });

    // Cruce inverso 10° → 350° (-20° * 0.875 = -17.5° → 352.5°)
    const pasoInverso = evaluarAnimacionCamaraBoveda(
      {
        ...animacionCruceNorte,
        origenAzimutDeg: 10,
        destinoAzimutDeg: 350,
      },
      1250
    );
    expect(pasoInverso.azimutDeg).toBeCloseTo(352.5, 6);

    // duracionMs <= 0 o activa = false: aplica destino inmediatamente sin división por cero
    for (const duracionInvalida of [0, -250, Number.NaN]) {
      const salto = evaluarAnimacionCamaraBoveda(
        { ...animacionCruceNorte, duracionMs: duracionInvalida },
        1100
      );
      expect(salto).toEqual({
        zoom: 2.2,
        panX: 80,
        panY: -40,
        azimutDeg: 10,
        finalizada: true,
      });
    }

    const inactiva = evaluarAnimacionCamaraBoveda(
      { ...animacionCruceNorte, activa: false },
      1100
    );
    expect(inactiva.finalizada).toBe(true);
    expect(inactiva.zoom).toBe(2.2);

    // Protección ante NaN en ahoraMs y campos numéricos
    const conNaN = evaluarAnimacionCamaraBoveda(
      {
        activa: true,
        inicioMs: Number.NaN,
        duracionMs: 500,
        origenZoom: Number.NaN,
        origenPanX: Number.NaN,
        origenPanY: Number.NaN,
        origenAzimutDeg: Number.NaN,
        destinoZoom: Number.NaN,
        destinoPanX: Number.NaN,
        destinoPanY: Number.NaN,
        destinoAzimutDeg: Number.NaN,
      },
      Number.NaN
    );
    expect(Number.isFinite(conNaN.zoom)).toBe(true);
    expect(Number.isFinite(conNaN.panX)).toBe(true);
    expect(Number.isFinite(conNaN.panY)).toBe(true);
    expect(Number.isFinite(conNaN.azimutDeg)).toBe(true);
    expect(conNaN.finalizada).toBe(true);
  });
});

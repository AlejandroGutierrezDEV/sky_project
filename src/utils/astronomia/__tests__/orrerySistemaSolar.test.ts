import { beforeEach, describe, expect, it } from 'vitest';
import type { CuerpoOrreryEstado, EstadoCamaraOrrery } from '../../../types/astronomy';
import {
  CAMARA_ORRERY_INICIAL,
  DIAS_MAX_SCRUBBER_ORRERY,
  OPACIDAD_ORBITA_BASE_SEGURA,
  acotarOffsetDiasOrrery,
  calcularEscalaRadialUa,
  calcularEstadoOrrery,
  calcularFechaConOffsetOrrery,
  calcularGeometriaLeaderLine,
  calcularOpacidadProfundidadOrbita,
  calcularResumenAlineacion,
  calcularTrayectoriasOrbitales,
  construirSegmentosOrbitaProfundidad,
  encontrarIndicePerihelioTrayectoria,
  escalarVectorUaAEscena,
  formatearEtiquetaAlineacion,
  limpiarCacheTrayectoriasOrrery,
  obtenerPaletaOrrery,
  proyectarPuntoOrrery3D,
} from '../orrerySistemaSolar';

describe('orrerySistemaSolar — motor orbital 3D SSOT', () => {
  beforeEach(() => {
    limpiarCacheTrayectoriasOrrery();
  });

  it('mantiene monotonicidad estricta en calcularEscalaRadialUa para escalas comprimida y proporcional', () => {
    const distanciasUa = [0, 0.39, 0.72, 1.0, 1.52, 5.2, 9.58, 19.2, 30.1];

    for (const escala of ['comprimida', 'proporcional'] as const) {
      const radios = distanciasUa.map((d) => calcularEscalaRadialUa(d, escala));
      expect(radios[0]).toBe(0);
      for (let i = 1; i < radios.length; i += 1) {
        expect(Number.isFinite(radios[i])).toBe(true);
        expect(radios[i]).toBeGreaterThan(radios[i - 1]);
      }
    }

    // La escala comprimida da mayor separación visual a los planetas interiores que la proporcional
    expect(calcularEscalaRadialUa(1.0, 'comprimida')).toBeGreaterThan(
      calcularEscalaRadialUa(1.0, 'proporcional') * 3
    );

    // Entradas inválidas o negativas se protegen devolviendo 0
    expect(calcularEscalaRadialUa(-5, 'comprimida')).toBe(0);
    expect(calcularEscalaRadialUa(Number.NaN, 'proporcional')).toBe(0);
    expect(calcularEscalaRadialUa(Number.POSITIVE_INFINITY, 'comprimida')).toBe(0);
  });

  it('calcula coherentemente el Sol y los 8 planetas con astronomy-engine sin NaN ni Infinity', () => {
    const fecha = new Date('2026-06-15T12:00:00Z');
    const estado = calcularEstadoOrrery(fecha, 'comprimida');

    expect(estado.cuerpos).toHaveLength(9);
    expect(estado.cuerpos.map((c) => c.id)).toEqual([
      'Sun',
      'Mercury',
      'Venus',
      'Earth',
      'Mars',
      'Jupiter',
      'Saturn',
      'Uranus',
      'Neptune',
    ]);

    for (const cuerpo of estado.cuerpos) {
      expect(Number.isFinite(cuerpo.xUa)).toBe(true);
      expect(Number.isFinite(cuerpo.yUa)).toBe(true);
      expect(Number.isFinite(cuerpo.zUa)).toBe(true);
      expect(Number.isFinite(cuerpo.distanciaSolUa)).toBe(true);
      expect(Number.isFinite(cuerpo.distanciaTierraUa)).toBe(true);
      expect(cuerpo.distanciaSolUa).toBeGreaterThanOrEqual(0);
      expect(cuerpo.distanciaTierraUa).toBeGreaterThanOrEqual(0);
    }

    const sol = estado.cuerpos.find((c) => c.id === 'Sun');
    const tierra = estado.cuerpos.find((c) => c.id === 'Earth');
    const neptuno = estado.cuerpos.find((c) => c.id === 'Neptune');
    const jupiter = estado.cuerpos.find((c) => c.id === 'Jupiter');

    expect(sol?.distanciaSolUa).toBe(0);
    expect(sol?.magnitudAparente).toBeNull();
    expect(sol?.faseIluminada).toBeNull();

    expect(tierra?.distanciaSolUa).toBeGreaterThan(0.97);
    expect(tierra?.distanciaSolUa).toBeLessThan(1.03);
    expect(tierra?.distanciaTierraUa).toBe(0);
    expect(tierra?.magnitudAparente).toBeNull();
    expect(tierra?.faseIluminada).toBeNull();

    expect(jupiter?.distanciaSolUa).toBeGreaterThan(4.8);
    expect(jupiter?.distanciaSolUa).toBeLessThan(5.6);
    expect(jupiter?.magnitudAparente).not.toBeNull();
    expect(jupiter?.faseIluminada).not.toBeNull();
    expect(jupiter?.faseIluminada ?? -1).toBeGreaterThanOrEqual(0);
    expect(jupiter?.faseIluminada ?? 2).toBeLessThanOrEqual(1);

    expect(neptuno?.distanciaSolUa).toBeGreaterThan(29.0);
    expect(neptuno?.distanciaSolUa).toBeLessThan(31.0);
  });

  it('protege fechas inválidas y acota el scrubber a ±10 años', () => {
    expect(acotarOffsetDiasOrrery(99_999)).toBe(DIAS_MAX_SCRUBBER_ORRERY);
    expect(acotarOffsetDiasOrrery(-99_999)).toBe(-DIAS_MAX_SCRUBBER_ORRERY);
    expect(acotarOffsetDiasOrrery(Number.NaN)).toBe(0);

    const fechaInvalida = new Date('fecha-no-valida');
    const estado = calcularEstadoOrrery(fechaInvalida, 'proporcional');
    expect(Number.isNaN(estado.fecha.getTime())).toBe(false);
    expect(estado.cuerpos).toHaveLength(9);

    const base = new Date('2026-01-01T12:00:00Z');
    const desplazada = calcularFechaConOffsetOrrery(base, 100_000);
    const diferenciaDias = (desplazada.getTime() - base.getTime()) / 86_400_000;
    expect(diferenciaDias).toBe(DIAS_MAX_SCRUBBER_ORRERY);
  });

  it('genera y cachea trayectorias orbitales completas de los 8 planetas por año sin recalcular', () => {
    const fecha1 = new Date('2026-02-10T00:00:00Z');
    const fecha2 = new Date('2026-11-22T00:00:00Z');

    const orb1 = calcularTrayectoriasOrbitales(fecha1);
    const orb2 = calcularTrayectoriasOrbitales(fecha2);

    // Misma referencia cacheada para el mismo año UTC
    expect(orb1).toBe(orb2);
    expect(orb1).toHaveLength(8);
    for (const trayectoria of orb1) {
      expect(trayectoria.puntosUa.length).toBeGreaterThanOrEqual(65);
      expect(trayectoria.puntosUa.length).toBeLessThanOrEqual(97);
      for (const punto of trayectoria.puntosUa) {
        expect(Number.isFinite(punto.x)).toBe(true);
        expect(Number.isFinite(punto.y)).toBe(true);
        expect(Number.isFinite(punto.z)).toBe(true);
      }
    }
  });

  it('proyecta puntos 3D de forma determinista respetando inclinación y depth sorting', () => {
    const camCenital: EstadoCamaraOrrery = {
      ...CAMARA_ORRERY_INICIAL,
      rotacionZRad: 0,
      inclinacionRad: 0.06,
      zoom: 1,
      objetivoX: 0,
      objetivoY: 0,
      objetivoZ: 0,
    };

    const origen = proyectarPuntoOrrery3D({ x: 0, y: 0, z: 0 }, camCenital, 400, 400);
    expect(origen.visible).toBe(true);
    expect(origen.x).toBeCloseTo(200, 3);
    expect(origen.y).toBeCloseTo(200, 3);

    const derecha = proyectarPuntoOrrery3D({ x: 0.8, y: 0, z: 0 }, camCenital, 400, 400);
    expect(derecha.visible).toBe(true);
    expect(derecha.x).toBeGreaterThan(origen.x);

    // En vista inclinada de canto, un punto hacia el observador (-y) tiene menor profundidad
    const camCanto: EstadoCamaraOrrery = {
      ...CAMARA_ORRERY_INICIAL,
      rotacionZRad: 0,
      inclinacionRad: Math.PI / 2 - 0.05,
      zoom: 1,
      objetivoX: 0,
      objetivoY: 0,
      objetivoZ: 0,
    };
    const frente = proyectarPuntoOrrery3D({ x: 0, y: -0.8, z: 0 }, camCanto, 400, 400);
    const fondo = proyectarPuntoOrrery3D({ x: 0, y: 0.8, z: 0 }, camCanto, 400, 400);
    expect(frente.profundidad).toBeLessThan(fondo.profundidad);
    expect(frente.escala).toBeGreaterThan(fondo.escala);

    // Manejo seguro ante dimensiones nulas o coordenadas no finitas
    const invalido = proyectarPuntoOrrery3D({ x: Number.NaN, y: 0, z: 0 }, camCenital, 400, 400);
    expect(invalido.visible).toBe(false);
    expect(escalarVectorUaAEscena(Number.NaN, 1, 0, 'comprimida')).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('detecta oposición, conjunción, cuadratura y elongación intermedia correctamente', () => {
    const crearCuerpo = (id: string, xUa: number, yUa: number, zUa = 0): CuerpoOrreryEstado => ({
      id,
      nombre: id,
      xUa,
      yUa,
      zUa,
      distanciaSolUa: Math.hypot(xUa, yUa, zUa),
      distanciaTierraUa: 1,
      magnitudAparente: 0,
      faseIluminada: 1,
      radioVisualPx: 6,
      colorBaseOscuro: '#38bdf8',
      colorBaseClaro: '#0284c7',
      colorBaseRojo: '#ef4444',
    });

    const tierra = crearCuerpo('Earth', 1, 0, 0);

    // Oposición: Marte en (1.52, 0, 0) opuesto al Sol desde la Tierra (elongación = 180°)
    const oposicion = calcularResumenAlineacion(tierra, crearCuerpo('Mars', 1.52, 0, 0));
    expect(oposicion.etiqueta).toBe('oposicion');
    expect(oposicion.elongacionDeg).toBeCloseTo(180, 1);
    expect(formatearEtiquetaAlineacion(oposicion.etiqueta)).toBe('Oposición');

    // Conjunción superior: Júpiter en (-5.2, 0, 0) detrás del Sol (elongación = 0°)
    const conjuncion = calcularResumenAlineacion(tierra, crearCuerpo('Jupiter', -5.2, 0, 0));
    expect(conjuncion.etiqueta).toBe('conjuncion');
    expect(conjuncion.elongacionDeg).toBeCloseTo(0, 1);
    expect(formatearEtiquetaAlineacion(conjuncion.etiqueta)).toBe('Conjunción');

    // Cuadratura: planeta perpendicular a la línea Tierra–Sol en (1, 2.5, 0) (elongación = 90°)
    const cuadratura = calcularResumenAlineacion(tierra, crearCuerpo('Saturn', 1, 2.5, 0));
    expect(cuadratura.etiqueta).toBe('cuadratura');
    expect(cuadratura.elongacionDeg).toBeCloseTo(90, 1);
    expect(formatearEtiquetaAlineacion(cuadratura.etiqueta)).toBe('Cuadratura');

    // Sol y Tierra siempre devuelven 'ninguna'
    expect(calcularResumenAlineacion(tierra, crearCuerpo('Sun', 0, 0, 0)).etiqueta).toBe('ninguna');
    expect(calcularResumenAlineacion(tierra, tierra).etiqueta).toBe('ninguna');
  });

  it('sella la paleta de Filtro Rojo con fondo #000000 puro y todos los colores en espectro rojo', () => {
    const paletaRoja = obtenerPaletaOrrery('rojo');
    expect(paletaRoja.fondoInicio).toBe('#000000');
    expect(paletaRoja.fondoFin).toBe('#000000');
    expect(paletaRoja.etiquetaHalo).toBe('#000000');

    const esRojoONegro = (valor: string): boolean => {
      const hex = valor.match(/^#([0-9a-f]{6})$/i);
      if (hex) {
        const r = Number.parseInt(hex[1].slice(0, 2), 16);
        const g = Number.parseInt(hex[1].slice(2, 4), 16);
        const b = Number.parseInt(hex[1].slice(4, 6), 16);
        return (r === 0 && g === 0 && b === 0) || (r > g && r > b && g <= 80 && b <= 80);
      }
      const rgb = valor.match(/^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)/i);
      if (rgb) {
        const r = Number(rgb[1]);
        const g = Number(rgb[2]);
        const b = Number(rgb[3]);
        return (r === 0 && g === 0 && b === 0) || (r > g && r > b && g <= 80 && b <= 80);
      }
      return false;
    };

    for (const color of Object.values(paletaRoja)) {
      expect(esRojoONegro(color)).toBe(true);
    }

    const estado = calcularEstadoOrrery(new Date('2026-06-15T12:00:00Z'), 'comprimida');
    for (const cuerpo of estado.cuerpos) {
      expect(esRojoONegro(cuerpo.colorBaseRojo)).toBe(true);
    }
  });

  it('modula calcularOpacidadProfundidadOrbita en extremos Z, realza órbita seleccionada y protege NaN/zMin===zMax', () => {
    // Órbita estándar: zMin (primer plano) -> 0.75, zMax (fondo lejano) -> 0.18
    expect(calcularOpacidadProfundidadOrbita(2.0, 2.0, 5.0, false)).toBeCloseTo(0.75, 4);
    expect(calcularOpacidadProfundidadOrbita(5.0, 2.0, 5.0, false)).toBeCloseTo(0.18, 4);

    // Punto intermedio: estrictamente entre 0.18 y 0.75
    const opacidadMedia = calcularOpacidadProfundidadOrbita(3.5, 2.0, 5.0, false);
    expect(opacidadMedia).toBeGreaterThan(0.18);
    expect(opacidadMedia).toBeLessThan(0.75);

    // Órbita seleccionada: realzada hasta 0.95 en primer plano y superior a la estándar en todo el rango
    const selFrente = calcularOpacidadProfundidadOrbita(2.0, 2.0, 5.0, true);
    const selFondo = calcularOpacidadProfundidadOrbita(5.0, 2.0, 5.0, true);
    expect(selFrente).toBeCloseTo(0.95, 4);
    expect(selFondo).toBeGreaterThan(0.18);
    expect(selFrente).toBeGreaterThan(selFondo);

    // Rangos degenerados o valores no finitos devuelven la opacidad base segura 0.45
    expect(calcularOpacidadProfundidadOrbita(3.0, 3.0, 3.0, false)).toBe(
      OPACIDAD_ORBITA_BASE_SEGURA
    );
    expect(calcularOpacidadProfundidadOrbita(3.0, 3.0, 3.0, true)).toBe(
      OPACIDAD_ORBITA_BASE_SEGURA
    );
    expect(calcularOpacidadProfundidadOrbita(Number.NaN, 2.0, 5.0, false)).toBe(
      OPACIDAD_ORBITA_BASE_SEGURA
    );
    expect(calcularOpacidadProfundidadOrbita(3.0, Number.NEGATIVE_INFINITY, 5.0, true)).toBe(
      OPACIDAD_ORBITA_BASE_SEGURA
    );

    // Construcción de segmentos orbitales con profundidad normalizada y perihelio cacheado
    const camInclinada: EstadoCamaraOrrery = { ...CAMARA_ORRERY_INICIAL, inclinacionRad: 1.1 };
    const trayectorias = calcularTrayectoriasOrbitales(new Date('2026-06-15T00:00:00Z'));
    const orbitaMarte = trayectorias.find((t) => t.id === 'Mars');
    expect(orbitaMarte).toBeDefined();
    if (!orbitaMarte) return;

    const puntosProy = orbitaMarte.puntosUa.map((p) =>
      proyectarPuntoOrrery3D(escalarVectorUaAEscena(p.x, p.y, p.z, 'comprimida'), camInclinada, 400, 320)
    );
    const segmentos = construirSegmentosOrbitaProfundidad(puntosProy, true);
    expect(segmentos.length).toBeGreaterThan(60);
    for (const seg of segmentos) {
      expect(seg.profundidadNorm).toBeGreaterThanOrEqual(0);
      expect(seg.profundidadNorm).toBeLessThanOrEqual(1);
      expect(seg.opacidad).toBeGreaterThanOrEqual(0.34);
      expect(seg.opacidad).toBeLessThanOrEqual(0.95);
    }

    const idxPerihelio = encontrarIndicePerihelioTrayectoria(orbitaMarte.puntosUa);
    expect(idxPerihelio).toBeGreaterThanOrEqual(0);
    expect(idxPerihelio).toBeLessThan(orbitaMarte.puntosUa.length);
  });

  it('calcula calcularGeometriaLeaderLine en centro, borde derecho (quiebre izquierda) y borde izquierdo (quiebre derecha)', () => {
    // Centro del lienzo (<= mitad): quiebra hacia la derecha con alineación 'left'
    const centro = calcularGeometriaLeaderLine({ x: 200, y: 160 }, 400, 320);
    expect(centro.alineacion).toBe('left');
    expect(centro.codoX).toBeGreaterThan(centro.origenX);
    expect(centro.anclaX).toBeGreaterThan(centro.codoX);
    expect(centro.codoY).toBeLessThan(centro.origenY);
    expect(centro.anclaY).toBe(centro.codoY);

    // Borde derecho (> mitad): quiebra automáticamente hacia la izquierda con alineación 'right'
    const derecha = calcularGeometriaLeaderLine({ x: 365, y: 160 }, 400, 320);
    expect(derecha.alineacion).toBe('right');
    expect(derecha.codoX).toBeLessThan(derecha.origenX);
    expect(derecha.anclaX).toBeLessThan(derecha.codoX);
    expect(derecha.anclaX).toBeGreaterThanOrEqual(12);

    // Borde izquierdo (< mitad): quiebra hacia la derecha con alineación 'left'
    const izquierda = calcularGeometriaLeaderLine({ x: 24, y: 160 }, 400, 320);
    expect(izquierda.alineacion).toBe('left');
    expect(izquierda.codoX).toBeGreaterThan(izquierda.origenX);
    expect(izquierda.anclaX).toBeGreaterThan(izquierda.codoX);
    expect(izquierda.anclaX).toBeLessThanOrEqual(388);

    // Borde superior: quiebra hacia abajo para no recortar la etiqueta fuera del canvas
    const superior = calcularGeometriaLeaderLine({ x: 180, y: 18 }, 400, 320);
    expect(superior.codoY).toBeGreaterThan(superior.origenY);
    expect(superior.anclaY).toBe(superior.codoY);
  });
});

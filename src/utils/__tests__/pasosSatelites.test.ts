import { describe, expect, it, vi } from 'vitest';
import { CATALOGO_SATELITES_BRILLANTES } from '../../data/satelitesBrillantes';
import type { ParametrosProyeccionBoveda, PasoVisibleSatelite } from '../../types/astronomy';
import {
  ALTITUD_MINIMA_PASE_SATELITE_DEG,
  ALTITUD_SOL_MAX_OBSERVADOR_DEG,
  RADIO_TIERRA_KM,
  calcularProximosPasosSatelites,
  estaSateliteIluminadoPorSol,
  evaluarEstadoSateliteEnInstante,
  interpolarPosicionSateliteEnPase,
} from '../astronomia/pasosSatelites';
import { formatearHoraEnZona } from '../lunarCalculations';
import { dibujarPaseSatelite } from '../skyCanvasRenderer';

function crearMockCanvasRegistroColores(): {
  ctx: CanvasRenderingContext2D;
  colores: string[];
} {
  const colores: string[] = [];
  const gradiente = {
    addColorStop: vi.fn((_stop: number, color: string) => {
      colores.push(color);
    }),
  };
  let fillActual = '';
  let strokeActual = '';

  const ctx = {
    get fillStyle(): string {
      return fillActual;
    },
    set fillStyle(valor: string) {
      fillActual = valor;
      if (typeof valor === 'string') colores.push(valor);
    },
    get strokeStyle(): string {
      return strokeActual;
    },
    set strokeStyle(valor: string) {
      strokeActual = valor;
      if (typeof valor === 'string') colores.push(valor);
    },
    lineWidth: 1,
    lineCap: 'butt' as CanvasLineCap,
    lineJoin: 'miter' as CanvasLineJoin,
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    createRadialGradient: vi.fn(() => gradiente),
  } as unknown as CanvasRenderingContext2D;

  return { ctx, colores };
}

describe('Propagador offline de pasos visibles de satélites (pasosSatelites)', () => {
  it('verifica la geometría del cono de sombra terrestre en estaSateliteIluminadoPorSol', () => {
    const solEjeX = { x: 1, y: 0, z: 0 };

    // Lado diurno (x > 0): siempre iluminado
    expect(estaSateliteIluminadoPorSol({ x: 6791, y: 0, z: 0 }, solEjeX)).toBe(true);

    // Lado nocturno dentro del cilindro de sombra (distancia perpendicular < RADIO_TIERRA_KM)
    expect(estaSateliteIluminadoPorSol({ x: -6791, y: 1200, z: 500 }, solEjeX)).toBe(false);

    // Lado nocturno fuera del cilindro de sombra (distancia perpendicular > RADIO_TIERRA_KM)
    expect(
      estaSateliteIluminadoPorSol({ x: -2500, y: RADIO_TIERRA_KM + 180, z: 0 }, solEjeX)
    ).toBe(true);
  });

  it('devuelve únicamente pasos observables (noche/crepúsculo, satélite iluminado y Alt máx >= 15°)', () => {
    const pasos = calcularProximosPasosSatelites({
      latitud: 40.4168,
      longitud: -3.7038,
      altitudMetros: 650,
      claveDiaCivil: '2026-06-15',
      timezone: 'Europe/Madrid',
      catalogo: CATALOGO_SATELITES_BRILLANTES,
    });

    expect(pasos.length).toBeGreaterThan(0);

    const catalogoPorId = new Map(CATALOGO_SATELITES_BRILLANTES.map((s) => [s.id, s]));

    for (let i = 0; i < pasos.length; i++) {
      const pase = pasos[i];
      expect(pase.altitudMaximaDeg).toBeGreaterThanOrEqual(ALTITUD_MINIMA_PASE_SATELITE_DEG);
      expect(pase.inicioMs).toBeLessThanOrEqual(pase.culminacionMs);
      expect(pase.culminacionMs).toBeLessThanOrEqual(pase.finMs);
      expect(pase.puntosArco.length).toBeGreaterThanOrEqual(2);
      expect(pase.horaInicioTexto).toMatch(/^\d{2}:\d{2}$/);
      expect(pase.horaCulminacionTexto).toMatch(/^\d{2}:\d{2}$/);
      expect(pase.horaFinTexto).toMatch(/^\d{2}:\d{2}$/);

      if (i > 0) {
        expect(pase.inicioMs).toBeGreaterThanOrEqual(pasos[i - 1].inicioMs);
      }

      // Verificar físicamente las dos condiciones en inicio, culminación y fin
      const satelite = catalogoPorId.get(pase.sateliteId);
      expect(satelite).toBeDefined();
      if (!satelite) continue;

      for (const ts of [pase.inicioMs, pase.culminacionMs, pase.finMs]) {
        const estado = evaluarEstadoSateliteEnInstante(satelite, ts, 40.4168, -3.7038, 650);
        expect(estado.altitudSolDeg).toBeLessThan(ALTITUD_SOL_MAX_OBSERVADOR_DEG);
        expect(estado.iluminadoPorSol).toBe(true);
        expect(estado.altitudDeg).toBeGreaterThanOrEqual(-0.05);
      }
    }
  });

  it('no devuelve pasos durante el sol de medianoche polar (cuando el Sol nunca baja de -6°)', () => {
    const pasosDiaPolar = calcularProximosPasosSatelites({
      latitud: 78.2232,
      longitud: 15.6267,
      claveDiaCivil: '2026-06-21',
      timezone: 'Europe/Oslo',
      catalogo: CATALOGO_SATELITES_BRILLANTES,
    });

    expect(pasosDiaPolar).toEqual([]);
  });

  it('devuelve lista vacía de forma segura ante coordenadas fuera de rango o no finitas', () => {
    expect(
      calcularProximosPasosSatelites({
        latitud: Number.NaN,
        longitud: -3.7,
        claveDiaCivil: '2026-06-15',
        timezone: 'Europe/Madrid',
      })
    ).toEqual([]);

    expect(
      calcularProximosPasosSatelites({
        latitud: 120,
        longitud: 0,
        claveDiaCivil: '2026-06-15',
        timezone: 'UTC',
      })
    ).toEqual([]);
  });

  it('interpolarPosicionSateliteEnPase interpola en O(1) incluyendo cruce circular 350° -> 10°', () => {
    const inicio = Date.UTC(2026, 5, 15, 21, 0, 0);
    const paseSintetico: PasoVisibleSatelite = {
      idPase: 'iss-test',
      sateliteId: 'iss',
      nombreSatelite: 'EEI (Estación Espacial Internacional)',
      categoria: 'estacion_espacial',
      inicioMs: inicio,
      culminacionMs: inicio + 60_000,
      finMs: inicio + 120_000,
      horaInicioTexto: '23:00',
      horaCulminacionTexto: '23:01',
      horaFinTexto: '23:02',
      azimutInicioDeg: 350,
      altitudMaximaDeg: 50,
      azimutCulminacionDeg: 10,
      azimutFinDeg: 30,
      magnitudEstimada: -3.2,
      puntosArco: [
        { timestampMs: inicio, azimutDeg: 350, altitudDeg: 10, iluminadoPorSol: true },
        { timestampMs: inicio + 60_000, azimutDeg: 10, altitudDeg: 50, iluminadoPorSol: true },
        { timestampMs: inicio + 120_000, azimutDeg: 30, altitudDeg: 10, iluminadoPorSol: true },
      ],
    };

    // Fuera de rango -> null
    expect(interpolarPosicionSateliteEnPase(paseSintetico, inicio - 1)).toBeNull();
    expect(interpolarPosicionSateliteEnPase(paseSintetico, inicio + 120_001)).toBeNull();

    // Punto medio entre 350° y 10° debe cruzar por el Norte (0°), nunca por el Sur (180°)
    const puntoMedio = interpolarPosicionSateliteEnPase(paseSintetico, inicio + 30_000);
    expect(puntoMedio).not.toBeNull();
    expect(puntoMedio?.azimutDeg).toBeCloseTo(0, 1);
    expect(puntoMedio?.altitudDeg).toBeCloseTo(30, 1);
    expect(puntoMedio?.iluminadoPorSol).toBe(true);

    // Extremos exactos
    expect(interpolarPosicionSateliteEnPase(paseSintetico, inicio)?.azimutDeg).toBe(350);
    expect(interpolarPosicionSateliteEnPase(paseSintetico, inicio + 120_000)?.azimutDeg).toBe(30);
  });

  it('dibujarPaseSatelite sella estrictamente el canal rojo puro en tema="rojo" sin blancos ni azules', () => {
    const inicio = Date.UTC(2026, 5, 15, 21, 0, 0);
    const pase: PasoVisibleSatelite = {
      idPase: 'iss-rojo',
      sateliteId: 'iss',
      nombreSatelite: 'EEI (Estación Espacial Internacional)',
      categoria: 'estacion_espacial',
      inicioMs: inicio,
      culminacionMs: inicio + 60_000,
      finMs: inicio + 120_000,
      horaInicioTexto: '23:00',
      horaCulminacionTexto: '23:01',
      horaFinTexto: '23:02',
      azimutInicioDeg: 250,
      altitudMaximaDeg: 58,
      azimutCulminacionDeg: 320,
      azimutFinDeg: 45,
      magnitudEstimada: -3.2,
      puntosArco: [
        { timestampMs: inicio, azimutDeg: 250, altitudDeg: 10, iluminadoPorSol: true },
        { timestampMs: inicio + 60_000, azimutDeg: 320, altitudDeg: 58, iluminadoPorSol: true },
        { timestampMs: inicio + 120_000, azimutDeg: 45, altitudDeg: 12, iluminadoPorSol: true },
      ],
    };

    const parametros: ParametrosProyeccionBoveda = {
      modo: '3d',
      tamanoLogico: 640,
      centroX: 320,
      centroY: 320,
      radioHorizonte: 280,
      azimutCamaraDeg: 320,
      altitudCamaraDeg: 40,
      nivelZoom: 1,
      desplazamientoX: 0,
      desplazamientoY: 0,
    };

    const { ctx, colores } = crearMockCanvasRegistroColores();
    const etiquetas = dibujarPaseSatelite(ctx, pase, pase.puntosArco[1], parametros, 'rojo', 1);

    expect(etiquetas.some((e) => e.texto.includes('EEI · Mag -3.2'))).toBe(true);
    expect(colores.length).toBeGreaterThan(0);

    // Ningún color usado en tema rojo puede contener blanco, azul, cian, verde o amarillo
    for (const color of [...colores, ...etiquetas.map((e) => e.color)]) {
      const normalizado = color.toLowerCase();
      expect(normalizado).not.toMatch(/#fff|#f8fafc|#38bdf8|#7dd3fc|#e0f2fe|#0369a1|#0284c7/);
      if (normalizado.startsWith('#')) {
        const g = Number.parseInt(normalizado.slice(3, 5), 16);
        const b = Number.parseInt(normalizado.slice(5, 7), 16);
        expect(g).toBeLessThanOrEqual(70);
        expect(b).toBeLessThanOrEqual(70);
      }
    }
  });

  it('interpolarPosicionSateliteEnPase resuelve bordes exactos, valores no finitos, arco vacío y tramos no uniformes sin NaN', () => {
    const inicio = Date.UTC(2026, 6, 10, 22, 0, 0);
    const paseNoUniforme: PasoVisibleSatelite = {
      idPase: 'iss-no-uniforme',
      sateliteId: 'iss',
      nombreSatelite: 'EEI (Estación Espacial Internacional)',
      categoria: 'estacion_espacial',
      inicioMs: inicio,
      culminacionMs: inicio + 15_000,
      finMs: inicio + 90_000,
      horaInicioTexto: '00:00',
      horaCulminacionTexto: '00:00',
      horaFinTexto: '00:01',
      azimutInicioDeg: 5,
      altitudMaximaDeg: 45,
      azimutCulminacionDeg: 355,
      azimutFinDeg: 340,
      magnitudEstimada: -2.8,
      puntosArco: [
        { timestampMs: inicio, azimutDeg: 5, altitudDeg: 10, iluminadoPorSol: true },
        { timestampMs: inicio + 15_000, azimutDeg: 355, altitudDeg: 45, iluminadoPorSol: true },
        { timestampMs: inicio + 15_000, azimutDeg: 355, altitudDeg: 45, iluminadoPorSol: true },
        { timestampMs: inicio + 90_000, azimutDeg: 340, altitudDeg: 15, iluminadoPorSol: false },
      ],
    };

    // Entradas no finitas y fuera de rango
    expect(interpolarPosicionSateliteEnPase(paseNoUniforme, Number.NaN)).toBeNull();
    expect(interpolarPosicionSateliteEnPase(paseNoUniforme, Number.POSITIVE_INFINITY)).toBeNull();
    expect(interpolarPosicionSateliteEnPase(paseNoUniforme, Number.NEGATIVE_INFINITY)).toBeNull();
    expect(interpolarPosicionSateliteEnPase(paseNoUniforme, inicio - 1)).toBeNull();
    expect(interpolarPosicionSateliteEnPase(paseNoUniforme, inicio + 90_001)).toBeNull();

    // Extremos exactos y punto intermedio en tramo no uniforme (cruce 5° -> 355° por 0°)
    const enInicio = interpolarPosicionSateliteEnPase(paseNoUniforme, inicio);
    const enCruceNorte = interpolarPosicionSateliteEnPase(paseNoUniforme, inicio + 7_500);
    const enTramoDuplicado = interpolarPosicionSateliteEnPase(paseNoUniforme, inicio + 15_000);
    const enFin = interpolarPosicionSateliteEnPase(paseNoUniforme, inicio + 90_000);

    for (const punto of [enInicio, enCruceNorte, enTramoDuplicado, enFin]) {
      expect(punto).not.toBeNull();
      expect(Number.isFinite(punto!.azimutDeg)).toBe(true);
      expect(Number.isFinite(punto!.altitudDeg)).toBe(true);
      expect(punto!.azimutDeg).toBeGreaterThanOrEqual(0);
      expect(punto!.azimutDeg).toBeLessThan(360);
    }

    expect(enInicio!.azimutDeg).toBe(5);
    expect(enCruceNorte!.azimutDeg).toBeCloseTo(0, 1);
    expect(enFin!.azimutDeg).toBe(340);

    // Arco vacío y arco de un solo punto
    const paseVacio: PasoVisibleSatelite = { ...paseNoUniforme, puntosArco: [] };
    expect(interpolarPosicionSateliteEnPase(paseVacio, inicio)).toBeNull();

    const paseUnico: PasoVisibleSatelite = {
      ...paseNoUniforme,
      finMs: inicio,
      puntosArco: [{ timestampMs: inicio, azimutDeg: 120, altitudDeg: 35, iluminadoPorSol: true }],
    };
    const puntoUnico = interpolarPosicionSateliteEnPase(paseUnico, inicio);
    expect(puntoUnico).toEqual({
      timestampMs: inicio,
      azimutDeg: 120,
      altitudDeg: 35,
      iluminadoPorSol: true,
    });
    expect(interpolarPosicionSateliteEnPase(paseUnico, inicio + 1)).toBeNull();
  });

  it('valida culminación >= 15°, formato horario en zona IANA explícita y estabilidad en múltiples observatorios', () => {
    const observatorios = [
      { latitud: 40.4168, longitud: -3.7038, altitudMetros: 650, timezone: 'Europe/Madrid' },
      { latitud: 40.7128, longitud: -74.006, altitudMetros: 10, timezone: 'America/New_York' },
      { latitud: -33.4489, longitud: -70.6693, altitudMetros: 570, timezone: 'America/Santiago' },
    ] as const;

    for (const obs of observatorios) {
      const pasos = calcularProximosPasosSatelites({
        ...obs,
        claveDiaCivil: '2026-09-20',
        catalogo: CATALOGO_SATELITES_BRILLANTES,
      });

      for (const pase of pasos) {
        expect(pase.altitudMaximaDeg).toBeGreaterThanOrEqual(ALTITUD_MINIMA_PASE_SATELITE_DEG);
        expect(Number.isFinite(pase.altitudMaximaDeg)).toBe(true);
        expect(Number.isFinite(pase.magnitudEstimada)).toBe(true);
        expect(pase.horaInicioTexto).toBe(
          formatearHoraEnZona(new Date(pase.inicioMs), obs.timezone)
        );
        expect(pase.horaCulminacionTexto).toBe(
          formatearHoraEnZona(new Date(pase.culminacionMs), obs.timezone)
        );
        expect(pase.horaFinTexto).toBe(formatearHoraEnZona(new Date(pase.finMs), obs.timezone));

        for (const p of pase.puntosArco) {
          expect(Number.isFinite(p.azimutDeg)).toBe(true);
          expect(Number.isFinite(p.altitudDeg)).toBe(true);
        }
      }
    }
  });
});

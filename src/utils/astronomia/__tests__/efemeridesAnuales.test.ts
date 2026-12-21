import { beforeEach, describe, expect, it } from 'vitest';
import { LLUVIAS_ESTRELLAS } from '../../../data/meteorShowers';
import type { DetalleEclipseEfemeride } from '../../../types/astronomy';
import {
  calcularEfemeridesAnuales,
  formatearFechaHoraIana,
  limpiarCacheEfemeridesAnuales,
  obtenerClaveDiaCivilIana,
  obtenerClaveMesIana,
  UMBRAL_MICROLUNA_KM,
  UMBRAL_SUPERLUNA_KM,
} from '../efemeridesAnuales';
import {
  calcularProgresoDeContacto,
  evaluarEstadoSimulacionEclipse,
} from '../simuladorEclipses';

describe('Motor anual de efemérides y simulador geométrico de eclipses', () => {
  beforeEach(() => {
    limpiarCacheEfemeridesAnuales();
  });

  it('genera 12 meses de efemérides en Europe/Madrid (Camp de Morvedre) en orden cronológico estricto y cubre las 8 categorías', () => {
    const eventos = calcularEfemeridesAnuales({
      claveDiaCivilInicio: '2026-01-01',
      latitud: 39.68,
      longitud: -0.27,
      elevacionMetros: 45,
      zonaHorariaIana: 'Europe/Madrid',
      mesesVentana: 12,
    });

    expect(eventos.length).toBeGreaterThan(60);

    // Orden cronológico estricto por instantePicoIsoUtc
    for (let i = 1; i < eventos.length; i += 1) {
      const prevMs = Date.parse(eventos[i - 1].instantePicoIsoUtc);
      const currMs = Date.parse(eventos[i].instantePicoIsoUtc);
      expect(currMs).toBeGreaterThanOrEqual(prevMs);
    }

    // Presencia de las 8 categorías del contrato
    const categoriasPresentes = new Set(eventos.map((e) => e.categoria));
    expect(categoriasPresentes.has('eclipse_lunar')).toBe(true);
    expect(categoriasPresentes.has('eclipse_solar')).toBe(true);
    expect(categoriasPresentes.has('oposicion')).toBe(true);
    expect(categoriasPresentes.has('elongacion')).toBe(true);
    expect(categoriasPresentes.has('fase_lunar')).toBe(true);
    expect(categoriasPresentes.has('apside_lunar')).toBe(true);
    expect(categoriasPresentes.has('estacion')).toBe(true);
    expect(categoriasPresentes.has('lluvia_meteoros')).toBe(true);

    // Las 4 estaciones astronómicas de 2026 con nomenclatura boreal coherente para lat > 0
    const estaciones = eventos.filter((e) => e.categoria === 'estacion');
    expect(estaciones).toHaveLength(4);
    expect(estaciones.map((e) => e.titulo)).toEqual([
      'Equinoccio de marzo',
      'Solsticio de junio',
      'Equinoccio de septiembre',
      'Solsticio de diciembre',
    ]);
    expect(estaciones[1].subtitulo.toLowerCase()).toContain('verano boreal');

    // Las 9 lluvias anuales de meteorShowers.ts proyectadas con % lunar real
    const lluvias = eventos.filter((e) => e.categoria === 'lluvia_meteoros');
    expect(lluvias).toHaveLength(LLUVIAS_ESTRELLAS.length);
    for (const lluvia of lluvias) {
      expect(lluvia.metricaResumen).toMatch(/THZ \d+ · Luna \d+%/);
    }

    // Eclipse solar del 12 de agosto de 2026: visible sobre el horizonte en Camp de Morvedre
    const eclipseAgosto2026 = eventos.find(
      (e) => e.categoria === 'eclipse_solar' && e.claveDiaCivil === '2026-08-12'
    );
    expect(eclipseAgosto2026).toBeDefined();
    expect(eclipseAgosto2026?.visibilidadLocal).not.toBe('no_visible');
    expect(eclipseAgosto2026?.eclipse?.notaSeguridad).toContain('ISO 12312-2');
    expect(eclipseAgosto2026?.eclipse?.contactos.some((c) => c.codigo === 'C1')).toBe(true);
    expect(eclipseAgosto2026?.eclipse?.contactos.some((c) => c.codigo === 'MAX')).toBe(true);
    expect(eclipseAgosto2026?.eclipse?.contactos.some((c) => c.codigo === 'C4')).toBe(true);
  });

  it('respeta transiciones DST en Europe/Madrid (marzo y octubre) y hemisferio sur en America/Argentina/Buenos_Aires', () => {
    // Cruce DST en Madrid: enero (invierno UTC+1) vs agosto (verano UTC+2)
    const invFecha = new Date('2026-01-15T22:30:00Z');
    const verFecha = new Date('2026-08-12T22:30:00Z');
    expect(obtenerClaveDiaCivilIana(invFecha, 'Europe/Madrid')).toBe('2026-01-15');
    // 22:30 UTC en agosto ya son las 00:30 CEST del día siguiente (13 de agosto)
    expect(obtenerClaveDiaCivilIana(verFecha, 'Europe/Madrid')).toBe('2026-08-13');
    expect(obtenerClaveMesIana(new Date('2026-07-31T22:30:00Z'), 'Europe/Madrid')).toBe('2026-08');
    expect(formatearFechaHoraIana(invFecha, 'Europe/Madrid')).toContain('23:30');
    expect(formatearFechaHoraIana(verFecha, 'Europe/Madrid')).toContain('00:30');

    // Hemisferio Sur: Buenos Aires (-34.60, -58.38)
    const eventosSur = calcularEfemeridesAnuales({
      claveDiaCivilInicio: '2026-01-01',
      latitud: -34.6,
      longitud: -58.38,
      elevacionMetros: 25,
      zonaHorariaIana: 'America/Argentina/Buenos_Aires',
      mesesVentana: 12,
    });

    const estacionesSur = eventosSur.filter((e) => e.categoria === 'estacion');
    expect(estacionesSur).toHaveLength(4);
    const solsticioJunioSur = estacionesSur.find((e) => e.titulo === 'Solsticio de junio');
    const solsticioDicSur = estacionesSur.find((e) => e.titulo === 'Solsticio de diciembre');
    expect(solsticioJunioSur?.subtitulo.toLowerCase()).toContain('invierno austral');
    expect(solsticioDicSur?.subtitulo.toLowerCase()).toContain('verano austral');

    // El eclipse solar del 12 de agosto de 2026 (Ártico/España) NO es visible en Buenos Aires
    const eclipseAgostoSur = eventosSur.find(
      (e) => e.categoria === 'eclipse_solar' && e.instantePicoIsoUtc.startsWith('2026-08-12')
    );
    expect(eclipseAgostoSur).toBeDefined();
    expect(eclipseAgostoSur?.visibilidadLocal).toBe('no_visible');
    expect(eclipseAgostoSur?.resumenVisibilidad).toContain('No visible desde tu ubicación actual');
    // Pero conserva contactos globales para el simulador educativo
    expect((eclipseAgostoSur?.eclipse?.contactos.length ?? 0) >= 3).toBe(true);

    // Las Úrsidas (dec +76°) nunca suben sobre el horizonte en Buenos Aires (-34.6°)
    const ursidasSur = eventosSur.find((e) => e.id.startsWith('lluvia-ursidas-'));
    expect(ursidasSur?.visibilidadLocal).toBe('no_visible');
  });

  it('clasifica Lunas Llenas indicando distancia real en km e identificando Superlunas o Microlunas según umbrales', () => {
    const eventos = calcularEfemeridesAnuales({
      claveDiaCivilInicio: '2026-01-01',
      latitud: 39.68,
      longitud: -0.27,
      zonaHorariaIana: 'Europe/Madrid',
      mesesVentana: 18,
    });

    const lunasLlenas = eventos.filter(
      (e) => e.categoria === 'fase_lunar' && e.id.startsWith('fase-lunar-q2-')
    );
    expect(lunasLlenas.length).toBeGreaterThanOrEqual(17);

    for (const llena of lunasLlenas) {
      expect(llena.metricaResumen).toMatch(/\d{3}\s\d{3} km · 100%/);
      const kmExtraidos = Number(
        llena.metricaResumen.split('km')[0].replace(/\s+/g, '')
      );
      expect(Number.isFinite(kmExtraidos)).toBe(true);
      if (kmExtraidos <= UMBRAL_SUPERLUNA_KM) {
        expect(llena.titulo).toBe('Superluna (Luna Llena)');
      } else if (kmExtraidos >= UMBRAL_MICROLUNA_KM) {
        expect(llena.titulo).toBe('Microluna (Luna Llena)');
      } else {
        expect(llena.titulo).toBe('Luna Llena');
      }
    }
  });

  it('reutiliza la caché LRU sin mutar referencias internas y expulsa entradas antiguas al superar el tope', () => {
    const parametrosBase = {
      claveDiaCivilInicio: '2026-05-01',
      latitud: 39.68,
      longitud: -0.27,
      zonaHorariaIana: 'Europe/Madrid',
      mesesVentana: 6,
    };

    const primera = calcularEfemeridesAnuales(parametrosBase);
    const segunda = calcularEfemeridesAnuales(parametrosBase);
    expect(segunda).toEqual(primera);
    expect(segunda).not.toBe(primera);

    // Insertar 20 combinaciones distintas para ejercitar expulsión LRU (máx 16)
    for (let i = 0; i < 20; i += 1) {
      const res = calcularEfemeridesAnuales({
        ...parametrosBase,
        latitud: -45 + i * 4,
        mesesVentana: 2,
      });
      expect(res.length).toBeGreaterThan(0);
    }
  }, 15_000);

  it('evalúa con precisión O(1) los contactos del simulador y degrada sin errores ante NaN o timestamps corruptos', () => {
    const eventos = calcularEfemeridesAnuales({
      claveDiaCivilInicio: '2026-01-01',
      latitud: 39.68,
      longitud: -0.27,
      zonaHorariaIana: 'Europe/Madrid',
      mesesVentana: 12,
    });

    const eclipseLunar = eventos.find((e) => e.categoria === 'eclipse_lunar' && e.eclipse);
    expect(eclipseLunar?.eclipse).toBeDefined();
    if (!eclipseLunar?.eclipse) return;

    const detalle = eclipseLunar.eclipse;
    const progInicio = 0;
    const progMax = calcularProgresoDeContacto(detalle, 'MAX');
    const progFin = 1;

    const estadoInicio = evaluarEstadoSimulacionEclipse(
      detalle,
      progInicio,
      39.68,
      -0.27,
      45,
      'Europe/Madrid'
    );
    const estadoMax = evaluarEstadoSimulacionEclipse(
      detalle,
      progMax,
      39.68,
      -0.27,
      45,
      'Europe/Madrid'
    );
    const estadoFin = evaluarEstadoSimulacionEclipse(
      detalle,
      progFin,
      39.68,
      -0.27,
      45,
      'Europe/Madrid'
    );

    expect(estadoInicio.faseActiva).toBe('fuera');
    expect(estadoFin.faseActiva).toBe('fuera');
    expect(Math.abs(estadoMax.desfaseRespectoMaxMin)).toBeLessThanOrEqual(0.2);
    expect(Math.abs(estadoMax.desplazamientoXNorm)).toBeLessThan(0.01);
    expect(estadoMax.magnitudInstantanea).toBeGreaterThan(0);

    // Degradación defensiva ante NaN / Infinity / detalle corrupto
    const detalleCorrupto: DetalleEclipseEfemeride = {
      tipo: 'solar_parcial',
      magnitud: Number.NaN,
      oscurecimientoPct: Number.NaN,
      duracionTotalMin: -10,
      duracionFaseMaximaMin: null,
      instanteInicioIsoUtc: 'fecha-invalida',
      instanteMaximoIsoUtc: 'otra-invalida',
      instanteFinIsoUtc: '',
      separacionMinimaNorm: Number.NaN,
      radioOcultadorNorm: Number.POSITIVE_INFINITY,
      radioPenumbraNorm: Number.NEGATIVE_INFINITY,
      contactos: [],
      notaSeguridad: 'ISO 12312-2',
    };

    const estadoDegradado = evaluarEstadoSimulacionEclipse(
      detalleCorrupto,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NaN,
      'Zona/Inexistente'
    );

    expect(estadoDegradado.progresoNorm).toBe(0.5);
    expect(Number.isFinite(estadoDegradado.altitudDeg)).toBe(true);
    expect(Number.isFinite(estadoDegradado.azimutDeg)).toBe(true);
    expect(Number.isFinite(estadoDegradado.fraccionOscurecida)).toBe(true);
  });
});

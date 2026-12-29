import { afterEach, describe, expect, it } from 'vitest';
import { CONSTELACIONES_IAU } from '../../../data/constelacionesIAU';
import { CATALOGO_MESSIER } from '../../../data/messier110';
import {
  CATALOGO_NGC_IC_CURADO,
  buscarObjetosNgcIc,
  obtenerObjetoNgcIcPorId,
} from '../../../data/ngcIcCurado';
import {
  formatearSecuenciaOptimizadaMarkdown,
  limpiarCacheOptimizadorSesion,
  optimizarSecuenciaNocturna,
} from '../optimizadorSesion';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  SECTORES_HORIZONTE_CARDINALES,
} from '../perfilHorizonte';

function normalizarDesignacion(texto: string): string {
  return texto.toUpperCase().replace(/\s+/g, '').trim();
}

function convertirHoraNocturnaAMinutos(hhmm: string): number {
  const coincidencia = /^(\d{2}):(\d{2})$/.exec(hhmm);
  expect(coincidencia).not.toBeNull();
  const h = Number(coincidencia?.[1] ?? 0);
  const m = Number(coincidencia?.[2] ?? 0);
  const horasPivote = h < 12 ? h + 24 : h;
  return horasPivote * 60 + m;
}

describe('Catálogo SSOT NGC/IC curado (src/data/ngcIcCurado.ts)', () => {
  it('contiene entre 60 y 90 objetos reales de ambos hemisferios sin duplicados internos ni con messier110.ts', () => {
    expect(CATALOGO_NGC_IC_CURADO.length).toBeGreaterThanOrEqual(60);
    expect(CATALOGO_NGC_IC_CURADO.length).toBeLessThanOrEqual(90);

    const designacionesMessier = new Set(
      CATALOGO_MESSIER.map((m) => normalizarDesignacion(m.nombreNGC))
    );
    const codigosConstelacionValidos = new Set(CONSTELACIONES_IAU.map((c) => c.codigo));
    const idsVistos = new Set<string>();
    const designacionesVistas = new Set<string>();

    let contadorNorte = 0;
    let contadorSurProfundo = 0;

    for (const obj of CATALOGO_NGC_IC_CURADO) {
      const claveId = normalizarDesignacion(obj.id);
      const claveDesig = normalizarDesignacion(obj.designacion);

      expect(idsVistos.has(claveId), `ID duplicado en NGC/IC: ${obj.id}`).toBe(false);
      expect(
        designacionesVistas.has(claveDesig),
        `Designación duplicada en NGC/IC: ${obj.designacion}`
      ).toBe(false);
      expect(
        designacionesMessier.has(claveId),
        `Duplicado con catálogo Messier: ${obj.id}`
      ).toBe(false);
      expect(
        designacionesMessier.has(claveDesig),
        `Duplicado con catálogo Messier: ${obj.designacion}`
      ).toBe(false);

      expect(obj.raHoras).toBeGreaterThanOrEqual(0);
      expect(obj.raHoras).toBeLessThan(24);
      expect(obj.decGrados).toBeGreaterThanOrEqual(-90);
      expect(obj.decGrados).toBeLessThanOrEqual(90);
      expect(
        codigosConstelacionValidos.has(obj.constelacion),
        `Código IAU desconocido para ${obj.id}: ${obj.constelacion}`
      ).toBe(true);
      expect(obj.notaObservacion.trim().length).toBeGreaterThan(10);

      idsVistos.add(claveId);
      designacionesVistas.add(claveDesig);
      if (obj.decGrados >= 0) contadorNorte += 1;
      if (obj.decGrados <= -30) contadorSurProfundo += 1;
    }

    expect(contadorNorte).toBeGreaterThanOrEqual(35);
    expect(contadorSurProfundo).toBeGreaterThanOrEqual(15);
  });

  it('resuelve búsquedas por ID, designación, Caldwell y texto sin tildes', () => {
    const roseta = obtenerObjetoNgcIcPorId('NGC2237');
    expect(roseta?.nombreComun).toBe('Nebulosa de la Roseta');
    expect(obtenerObjetoNgcIcPorId('ngc 2237')?.id).toBe('NGC2237');
    expect(obtenerObjetoNgcIcPorId('C49')?.id).toBe('NGC2237');
    expect(obtenerObjetoNgcIcPorId('ngc_ic-IC434')?.id).toBe('IC434');
    expect(obtenerObjetoNgcIcPorId('INEXISTENTE')).toBeUndefined();

    const porNombreSinTilde = buscarObjetosNgcIc('helice');
    expect(porNombreSinTilde.some((o) => o.id === 'NGC7293')).toBe(true);

    const porAustral = buscarObjetosNgcIc('tarantula');
    expect(porAustral.some((o) => o.id === 'NGC2070')).toBe(true);
  });
});

describe('Optimizador automático de sesiones nocturnas', () => {
  afterEach(() => {
    limpiarCacheOptimizadorSesion();
  });

  it('genera una secuencia ordenada sin solapamientos en Europe/Madrid', () => {
    const resultado = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-01-18', // Luna nueva
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 6,
      incluirNgcIc: true,
    });

    expect(resultado.claveDiaCivil).toBe('2026-01-18');
    expect(resultado.zonaHorariaIana).toBe('Europe/Madrid');
    expect(resultado.aviso).toBeNull();
    expect(resultado.objetivos.length).toBe(6);

    const inicioVentana = convertirHoraNocturnaAMinutos(resultado.inicioVentanaLocal);
    const finVentana = convertirHoraNocturnaAMinutos(resultado.finVentanaLocal);
    expect(finVentana - inicioVentana).toBe(180);

    let finAnterior = inicioVentana;
    for (let i = 0; i < resultado.objetivos.length; i += 1) {
      const obj = resultado.objetivos[i];
      expect(obj.orden).toBe(i + 1);
      expect(obj.altitudMediaDeg).toBeGreaterThanOrEqual(24);
      expect(obj.puntuacion).toBeGreaterThanOrEqual(0);
      expect(obj.puntuacion).toBeLessThanOrEqual(100);
      expect(obj.minutosAsignados).toBeGreaterThanOrEqual(10);
      expect(obj.razonSeleccion.length).toBeGreaterThan(10);

      const ini = convertirHoraNocturnaAMinutos(obj.horaInicioLocal);
      const fin = convertirHoraNocturnaAMinutos(obj.horaFinLocal);
      expect(ini).toBeGreaterThanOrEqual(finAnterior);
      expect(fin).toBeGreaterThan(ini);
      expect(fin).toBeLessThanOrEqual(finVentana);
      finAnterior = fin;
    }
  });

  it('genera una secuencia válida en el hemisferio sur (America/Argentina/Buenos_Aires) incorporando iconos australes', () => {
    const resultado = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-04-17', // Luna nueva en otoño austral (Carina/Centauro altos)
      latitud: -34.6037,
      longitud: -58.3816,
      zonaHorariaIana: 'America/Argentina/Buenos_Aires',
      bortle: 3,
      duracionMinutos: 240,
      altitudMinimaDeg: 25,
      perfil: 'visual_principiante',
      maxObjetivos: 8,
      incluirNgcIc: true,
    });

    expect(resultado.zonaHorariaIana).toBe('America/Argentina/Buenos_Aires');
    expect(resultado.aviso).toBeNull();
    expect(resultado.objetivos.length).toBe(8);
    expect(resultado.objetivos.some((o) => o.catalogo === 'ngc_ic')).toBe(true);

    // Ningún solapamiento horario en horario local argentino
    let finAnterior = convertirHoraNocturnaAMinutos(resultado.inicioVentanaLocal);
    for (const obj of resultado.objetivos) {
      const ini = convertirHoraNocturnaAMinutos(obj.horaInicioLocal);
      const fin = convertirHoraNocturnaAMinutos(obj.horaFinLocal);
      expect(ini).toBeGreaterThanOrEqual(finAnterior);
      expect(fin).toBeGreaterThan(ini);
      finAnterior = fin;
    }
  });

  it('respeta incluirNgcIc=false devolviendo únicamente objetos Messier', () => {
    const resultado = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-01-18',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 120,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 5,
      incluirNgcIc: false,
    });

    expect(resultado.objetivos.length).toBeGreaterThanOrEqual(3);
    expect(resultado.objetivos.every((o) => o.catalogo === 'messier')).toBe(true);
  });

  it('penaliza objetos de bajo brillo superficial con Bortle >= 7 y prioriza objetos más brillantes', () => {
    const cieloOscuro = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-08-12', // Luna nueva de verano (Vía Láctea / Cisne alto)
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 2,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 6,
      incluirNgcIc: true,
    });

    const cieloUrbano = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-08-12',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 8,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 6,
      incluirNgcIc: true,
    });

    expect(cieloOscuro.objetivos.length).toBe(6);
    expect(cieloUrbano.objetivos.length).toBe(6);

    const mediaOscuro =
      cieloOscuro.objetivos.reduce((acc, o) => acc + o.puntuacion, 0) /
      cieloOscuro.objetivos.length;
    const mediaUrbano =
      cieloUrbano.objetivos.reduce((acc, o) => acc + o.puntuacion, 0) /
      cieloUrbano.objetivos.length;

    expect(mediaOscuro).toBeGreaterThan(mediaUrbano);
    expect(
      cieloUrbano.objetivos.some((o) => o.razonSeleccion.toLowerCase().includes('bortle 8'))
    ).toBe(true);
  });

  it('evita o penaliza objetivos con separación lunar menor a 30° en noches con Luna brillante', () => {
    // 2026-02-01: Luna llena muy brillante en Cáncer/Leo
    const nocheLunaLlena = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-02-01',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 6,
      incluirNgcIc: true,
    });

    expect(nocheLunaLlena.objetivos.length).toBeGreaterThan(0);
    // Los objetivos óptimos seleccionados deben mantenerse alejados de la Luna (>= 30°)
    // o, si alguno se cuela por debajo de 30°, reflejar explícitamente la penalización lunar
    for (const obj of nocheLunaLlena.objetivos) {
      if (obj.separacionLunarDeg < 30) {
        expect(obj.razonSeleccion.toLowerCase()).toContain('cercanía lunar');
        expect(obj.puntuacion).toBeLessThan(80);
      } else {
        expect(obj.separacionLunarDeg).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('maneja de forma segura veranos polares sin noche astronómica devolviendo objetivos vacíos y aviso inline', () => {
    // Tromsø en solsticio de verano: sol de medianoche (sin noche astronómica)
    const resultadoPolar = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-06-21',
      latitud: 69.6492,
      longitud: 18.9553,
      zonaHorariaIana: 'Europe/Oslo',
      bortle: 3,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 6,
      incluirNgcIc: true,
    });

    expect(resultadoPolar.objetivos).toEqual([]);
    expect(resultadoPolar.aviso).not.toBeNull();
    expect(resultadoPolar.aviso).toContain('noche astronómica');
  });

  it('exporta la secuencia optimizada en Markdown con zona IANA y tabla completa', () => {
    const resultado = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-01-18',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 120,
      altitudMinimaDeg: 25,
      perfil: 'astrofoto_banda_estrecha',
      maxObjetivos: 4,
      incluirNgcIc: true,
    });

    const md = formatearSecuenciaOptimizadaMarkdown(resultado, {
      ubicacionNombre: 'Madrid',
      perfil: 'astrofoto_banda_estrecha',
      bortle: 4,
    });

    expect(md).toContain('# Secuencia Óptima de Observación — ConSidera Astro');
    expect(md).toContain('Europe/Madrid');
    expect(md).toContain('Astrofoto banda estrecha');
    expect(md).toContain('| # | Objeto | Catálogo |');
    for (const obj of resultado.objetivos) {
      expect(md).toContain(`${obj.horaInicioLocal}–${obj.horaFinLocal}`);
    }
  });

  it('absorbe coordenadas o parámetros numéricos NaN sin lanzar ni emitir valores no finitos', () => {
    const conCoordenadasInvalidas = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-01-18',
      latitud: Number.NaN,
      longitud: Number.NaN,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo',
      maxObjetivos: 6,
      incluirNgcIc: true,
    });

    expect(conCoordenadasInvalidas.objetivos).toEqual([]);
    expect(conCoordenadasInvalidas.aviso).not.toBeNull();

    const conParametrosNaN = optimizarSecuenciaNocturna({
      claveDiaCivil: '2026-01-18',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: Number.NaN,
      duracionMinutos: Number.NaN,
      altitudMinimaDeg: Number.NaN,
      perfil: 'cielo_profundo',
      maxObjetivos: Number.NaN,
      incluirNgcIc: true,
    });

    expect(conParametrosNaN.objetivos.length).toBeGreaterThan(0);
    for (const obj of conParametrosNaN.objetivos) {
      expect(Number.isFinite(obj.altitudMediaDeg)).toBe(true);
      expect(Number.isFinite(obj.separacionLunarDeg)).toBe(true);
      expect(Number.isFinite(obj.puntuacion)).toBe(true);
      expect(Number.isFinite(obj.minutosAsignados)).toBe(true);
    }

    const mdVacio = formatearSecuenciaOptimizadaMarkdown(conCoordenadasInvalidas);
    expect(mdVacio).toContain('No se generaron objetivos');
  });

  it('memoiza resultados en caché LRU por claveDiaCivil y zona IANA devolviendo copia independiente', () => {
    const params = {
      claveDiaCivil: '2026-01-18',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo' as const,
      maxObjetivos: 5,
      incluirNgcIc: true,
    };

    const primero = optimizarSecuenciaNocturna(params);
    const segundo = optimizarSecuenciaNocturna(params);

    expect(segundo).toEqual(primero);
    expect(segundo).not.toBe(primero);
    expect(segundo.objetivos).not.toBe(primero.objetivos);
  });

  it('respeta perfilHorizonte con retrocompatibilidad despejado, evita astros ocultos e invalida caché LRU', () => {
    const base = {
      claveDiaCivil: '2026-01-18',
      latitud: 40.4168,
      longitud: -3.7038,
      zonaHorariaIana: 'Europe/Madrid',
      bortle: 4,
      duracionMinutos: 180,
      altitudMinimaDeg: 25,
      perfil: 'cielo_profundo' as const,
      maxObjetivos: 6,
      incluirNgcIc: true,
    };

    const sinHorizonte = optimizarSecuenciaNocturna(base);
    const conDespejado = optimizarSecuenciaNocturna({
      ...base,
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    });
    expect(conDespejado).toEqual(sinHorizonte);

    // Horizonte obstruido a 72° en todas direcciones: solo pasan objetos cercanos al cenit
    const horizonteMuyAlto = {
      idPreset: 'personalizado' as const,
      puntos: SECTORES_HORIZONTE_CARDINALES.map((s) => ({
        acimutGrados: s.acimutGrados,
        altitudGrados: 72,
      })),
    };
    const conHorizonteAlto = optimizarSecuenciaNocturna({
      ...base,
      perfilHorizonte: horizonteMuyAlto,
    });

    expect(conHorizonteAlto.objetivos).not.toEqual(sinHorizonte.objetivos);
    for (const obj of conHorizonteAlto.objetivos) {
      expect(obj.altitudMediaDeg).toBeGreaterThanOrEqual(70);
    }
  });
});

// @vitest-environment node

import { beforeEach, describe, expect, it } from 'vitest';
import type { MuestraNubosidadExterna } from '../../../types/astronomy';
import { generarContenidoIcsEvento } from '../../exportarCalendarioIcs';
import {
  analizarVentanasOptimasOffline,
  construirEventoIcsVentanaOptima,
  limpiarCacheVentanasOptimas,
} from '../ventanaOptimaOffline';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  construirPerfilDesdePreset,
} from '../perfilHorizonte';

function construirMuestrasNubes(
  fechaInicioUtc: string,
  horas: number,
  nubosidadPorcentaje: number
): MuestraNubosidadExterna[] {
  const baseMs = Date.parse(fechaInicioUtc);
  const lista: MuestraNubosidadExterna[] = [];
  for (let i = 0; i < horas; i += 1) {
    lista.push({
      instanteIso: new Date(baseMs + i * 3_600_000).toISOString(),
      nubosidadPorcentaje,
    });
  }
  return lista;
}

describe('Motor ventanaOptimaOffline (SSOT)', () => {
  beforeEach(() => {
    limpiarCacheVentanasOptimas();
  });

  it('evalúa 7 noches en modo 100% offline (sin Open-Meteo) sin inventar porcentajes de nubes', () => {
    const resumen = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-08-12',
      latitud: 39.68,
      longitud: -0.28,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 3,
    });

    expect(resumen.diasEvaluados).toBe(7);
    expect(resumen.ventanas).toHaveLength(7);
    expect(resumen.tienePrevisionNubes).toBe(false);
    expect(resumen.mejorVentana).not.toBeNull();
    expect(resumen.alertaRecomendada).toBe(true);
    expect(resumen.motivoSinAlerta).toBeNull();

    const mejores = resumen.ventanas.filter((v) => v.esMejorVentana);
    expect(mejores).toHaveLength(1);
    expect(mejores[0]).toEqual(resumen.mejorVentana);

    for (const ventana of resumen.ventanas) {
      expect(ventana.fuenteNubes).toBe('solo_astronomica');
      expect(ventana.nubosidadMediaPorcentaje).toBeNull();
      expect(ventana.puntuacionTotal).toBe(ventana.puntuacionAstronomica);
      expect(ventana.puntuacionTotal).toBeGreaterThanOrEqual(0);
      expect(ventana.puntuacionTotal).toBeLessThanOrEqual(100);
      expect(ventana.duracionMinutos).toBeGreaterThan(0);
    }
  });

  it('combina modo mixto (48 h Open-Meteo + días 3-7 solo astronómica sin extrapolar nubes)', () => {
    const nubes48h = construirMuestrasNubes('2026-08-12T18:00:00Z', 42, 12);

    const resumen = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 7,
      latitud: 40.42,
      longitud: -3.7,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 4,
      horariosNubosidad48h: nubes48h,
    });

    expect(resumen.tienePrevisionNubes).toBe(true);
    expect(resumen.ventanas[0].fuenteNubes).toBe('open_meteo_48h');
    expect(resumen.ventanas[0].nubosidadMediaPorcentaje).toBe(12);
    expect(resumen.ventanas[1].fuenteNubes).toBe('open_meteo_48h');
    expect(resumen.ventanas[1].nubosidadMediaPorcentaje).toBe(12);

    for (let i = 2; i < resumen.ventanas.length; i += 1) {
      expect(resumen.ventanas[i].fuenteNubes).toBe('solo_astronomica');
      expect(resumen.ventanas[i].nubosidadMediaPorcentaje).toBeNull();
    }
  });

  it('penaliza proporcionalmente las noches con nubosidad alta (>= 75%) y selecciona una mejor noche alternativa', () => {
    const nubesNoche1Alta = construirMuestrasNubes('2026-08-12T18:00:00Z', 16, 84);
    const nubesNoche2Despejada = construirMuestrasNubes('2026-08-13T18:00:00Z', 16, 5);

    const resumen = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 3,
      latitud: 40.42,
      longitud: -3.7,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 3,
      horariosNubosidad48h: [...nubesNoche1Alta, ...nubesNoche2Despejada],
    });

    const noche1 = resumen.ventanas[0];
    const noche2 = resumen.ventanas[1];

    expect(noche1.nubosidadMediaPorcentaje).toBe(84);
    expect(noche1.puntuacionTotal).toBeLessThan(noche1.puntuacionAstronomica - 35);
    expect(noche1.factorLimitanteTexto).toContain('Nubosidad prevista alta (84%)');

    expect(noche2.nubosidadMediaPorcentaje).toBe(5);
    expect(noche2.puntuacionTotal).toBe(noche2.puntuacionAstronomica);
    expect(noche2.puntuacionTotal).toBeGreaterThan(noche1.puntuacionTotal + 35);
    expect(resumen.mejorVentana?.claveDiaCivil).not.toBe(noche1.claveDiaCivil);
  });

  it('maneja transiciones DST en Europe/Madrid y America/New_York sin saltos de fecha civil ni NaN', () => {
    const madridDst = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-03-27', // Cambio a CEST el 29 de marzo
      diasHorizonte: 5,
      latitud: 40.42,
      longitud: -3.7,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 4,
    });

    expect(madridDst.ventanas.map((v) => v.claveDiaCivil)).toEqual([
      '2026-03-27',
      '2026-03-28',
      '2026-03-29',
      '2026-03-30',
      '2026-03-31',
    ]);

    const nyDst = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-10-30', // Cambio a EST el 1 de noviembre (noche de 25 h)
      diasHorizonte: 4,
      latitud: 40.71,
      longitud: -74.0,
      zonaHorariaIANA: 'America/New_York',
      escalaBortle: 5,
    });

    expect(nyDst.ventanas.map((v) => v.claveDiaCivil)).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
    ]);

    for (const v of [...madridDst.ventanas, ...nyDst.ventanas]) {
      expect(Number.isNaN(Date.parse(v.inicioIso))).toBe(false);
      expect(Number.isNaN(Date.parse(v.finIso))).toBe(false);
      expect(Date.parse(v.finIso)).toBeGreaterThan(Date.parse(v.inicioIso));
      expect(Number.isFinite(v.puntuacionTotal)).toBe(true);
    }
  });

  it('degrada limpiamente a nivel limitada en verano polar sin oscuridad astronómica ni NaN', () => {
    const svalbardVerano = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-06-21',
      diasHorizonte: 3,
      latitud: 78.22,
      longitud: 15.63,
      zonaHorariaIANA: 'Europe/Oslo',
      escalaBortle: 2,
    });

    expect(svalbardVerano.alertaRecomendada).toBe(false);
    expect(svalbardVerano.motivoSinAlerta).toBeTruthy();

    for (const ventana of svalbardVerano.ventanas) {
      expect(ventana.nivel).toBe('limitada');
      expect(ventana.duracionMinutos).toBe(0);
      expect(Number.isFinite(ventana.puntuacionTotal)).toBe(true);
      expect(ventana.factorLimitanteTexto.toLowerCase()).toContain('sin oscuridad');
    }
  });

  it('sanitiza defensivamente entradas inválidas o fuera de rango sin lanzar errores ni NaN', () => {
    const resumen = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 99,
      latitud: Number.NaN,
      longitud: Number.POSITIVE_INFINITY,
      zonaHorariaIANA: 'Zona/Inventada',
      escalaBortle: 99,
      umbralPuntuacionAlerta: Number.NaN,
      horariosNubosidad48h: [
        { instanteIso: 'fecha-invalida', nubosidadPorcentaje: 50 },
        { instanteIso: '2026-08-12T23:00:00Z', nubosidadPorcentaje: 180 },
        { instanteIso: '2026-08-13T00:00:00Z', nubosidadPorcentaje: -20 },
      ],
    });

    expect(resumen.diasEvaluados).toBe(14);
    expect(resumen.ventanas).toHaveLength(14);
    expect(resumen.ventanas[0].nubosidadMediaPorcentaje).toBe(50); // promedio de 100 acotado y 0 acotado

    const minimo = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 0,
      latitud: -120,
      longitud: 250,
      zonaHorariaIANA: 'UTC',
      escalaBortle: -5,
    });
    expect(minimo.diasEvaluados).toBe(1);
    expect(minimo.ventanas).toHaveLength(1);
  });

  it('reutiliza la caché LRU en consultas idénticas y la vacía con limpiarCacheVentanasOptimas()', () => {
    const params = {
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 5,
      latitud: 39.68,
      longitud: -0.28,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 4,
    };

    const primero = analizarVentanasOptimasOffline(params);
    const segundo = analizarVentanasOptimasOffline(params);
    expect(segundo).toBe(primero);

    limpiarCacheVentanasOptimas();
    const tercero = analizarVentanasOptimasOffline(params);
    expect(tercero).not.toBe(primero);
    expect(tercero).toEqual(primero);
  });

  it('construirEventoIcsVentanaOptima genera un documento RFC 5545 válido con generarContenidoIcsEvento', () => {
    const resumen = analizarVentanasOptimasOffline({
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 3,
      latitud: 39.68,
      longitud: -0.28,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 3,
    });

    const mejor = resumen.mejorVentana;
    expect(mejor).not.toBeNull();
    if (!mejor) return;

    const eventoIcs = construirEventoIcsVentanaOptima(
      mejor,
      'Europe/Madrid',
      'Observatorio Camp de Morvedre'
    );
    const contenidoIcs = generarContenidoIcsEvento(eventoIcs, {
      nombreObservatorio: 'Observatorio Camp de Morvedre',
      zonaHorariaIana: 'Europe/Madrid',
      incluirAlarma: true,
      fechaSelloUtc: new Date('2026-08-12T12:00:00Z'),
    });

    expect(contenidoIcs).toContain('BEGIN:VCALENDAR\r\n');
    expect(contenidoIcs).toContain('BEGIN:VEVENT\r\n');
    expect(contenidoIcs).toMatch(/DTSTART:\d{8}T\d{6}Z\r\n/);
    expect(contenidoIcs).toMatch(/DTEND:\d{8}T\d{6}Z\r\n/);
    expect(contenidoIcs).toContain('BEGIN:VALARM\r\n');
    expect(contenidoIcs).toContain('TRIGGER:-PT60M\r\n');
    expect(contenidoIcs).toContain('END:VCALENDAR\r\n');
    expect(contenidoIcs.replace(/\r\n /g, '')).toContain('Europe/Madrid');
    expect(contenidoIcs.replace(/\r\n /g, '')).toContain('Cálculo astronómico offline');
  });

  it('mantiene retrocompatibilidad bit a bit con despejado, penaliza obstrucción local e invalida caché LRU', () => {
    const base = {
      claveDiaCivilInicio: '2026-08-12',
      diasHorizonte: 5,
      latitud: 39.68,
      longitud: -0.28,
      zonaHorariaIANA: 'Europe/Madrid',
      escalaBortle: 3,
    };

    const sinHorizonte = analizarVentanasOptimasOffline(base);
    const conDespejado = analizarVentanasOptimasOffline({
      ...base,
      perfilHorizonte: PERFIL_HORIZONTE_DESPEJADO,
    });

    expect(conDespejado).toEqual(sinHorizonte);

    const balcon = construirPerfilDesdePreset('urbano_balcon');
    const conBalcon = analizarVentanasOptimasOffline({
      ...base,
      perfilHorizonte: balcon,
    });

    expect(conBalcon).not.toBe(sinHorizonte);
    expect(conBalcon.mejorVentana).not.toBeNull();
    expect(sinHorizonte.mejorVentana).not.toBeNull();
    expect(conBalcon.mejorVentana!.puntuacionAstronomica).toBeLessThan(
      sinHorizonte.mejorVentana!.puntuacionAstronomica
    );
    expect(
      conBalcon.ventanas.every((v) => Number.isFinite(v.puntuacionTotal) && v.fuenteNubes === 'solo_astronomica')
    ).toBe(true);
  });
});

import type { Page, Route } from '@playwright/test';

export type PerfilRedOpenMeteo = 'con_prevision' | 'sin_red';

export interface OpenMeteoHourlyMock {
  time: string[];
  cloud_cover: number[];
  cloud_cover_low: number[];
  cloud_cover_mid: number[];
  cloud_cover_high: number[];
  relative_humidity_2m: number[];
  wind_speed_10m: number[];
  temperature_2m: number[];
  weather_code: number[];
  wind_gusts_10m: number[];
  precipitation_probability: number[];
  precipitation: number[];
  visibility: number[];
}

export interface RespuestaOpenMeteoMock {
  latitude: number;
  longitude: number;
  generationtime_ms: number;
  utc_offset_seconds: number;
  timezone: string;
  timezone_abbreviation: string;
  elevation: number;
  hourly: OpenMeteoHourlyMock;
}

const TOTAL_HORAS_PRONOSTICO_MOCK = 96;
const INICIO_SERIE_UTC_MS = Date.parse('2026-12-30T00:00:00Z');
const MS_POR_HORA = 3_600_000;

/**
 * Formatea una fecha UTC en el formato horario exacto esperado por `weatherService.ts`
 * (`YYYY-MM-DDTHH:00`).
 */
function formatearHoraOpenMeteoUtc(msUtc: number): string {
  const fecha = new Date(msUtc);
  const anio = fecha.getUTCFullYear();
  const mes = String(fecha.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getUTCDate()).padStart(2, '0');
  const hora = String(fecha.getUTCHours()).padStart(2, '0');
  return `${anio}-${mes}-${dia}T${hora}:00`;
}

/**
 * Genera una respuesta JSON determinista compatible con el contrato `OpenMeteoHourly`
 * de `src/core/weatherService.ts`. Incluye 96 horas desde `2026-12-30T00:00` UTC para cubrir
 * 48 h completas desde los escenarios `mediodia` (`11:32Z`) y `noche` (`22:30Z`),
 * con variación realista de nubes bajas/medias/altas y claridad en las 12 cápsulas horarias.
 */
export function construirRespuestaOpenMeteoDeterminista(): RespuestaOpenMeteoMock {
  const patronNubesTotales = [
    12, 18, 25, 42, 64, 78, 55, 32, 16, 10, 8, 14,
    22, 35, 48, 60, 44, 28, 15, 9, 6, 11, 19, 27,
  ];
  const patronViento = [
    9, 11, 14, 18, 24, 28, 22, 16, 12, 10, 8, 9,
    13, 17, 21, 26, 20, 15, 11, 9, 8, 10, 12, 14,
  ];

  const time: string[] = [];
  const cloud_cover: number[] = [];
  const cloud_cover_low: number[] = [];
  const cloud_cover_mid: number[] = [];
  const cloud_cover_high: number[] = [];
  const relative_humidity_2m: number[] = [];
  const wind_speed_10m: number[] = [];
  const temperature_2m: number[] = [];
  const weather_code: number[] = [];
  const wind_gusts_10m: number[] = [];
  const precipitation_probability: number[] = [];
  const precipitation: number[] = [];
  const visibility: number[] = [];

  for (let i = 0; i < TOTAL_HORAS_PRONOSTICO_MOCK; i += 1) {
    const indiceCiclo = i % patronNubesTotales.length;
    const nubes = patronNubesTotales[indiceCiclo];
    const viento = patronViento[indiceCiclo];
    const bajas = Math.round(nubes * 0.45);
    const medias = Math.round(nubes * 0.35);
    const altas = Math.min(100, Math.round(nubes * 0.55));
    const humedad = Math.min(92, Math.max(38, 48 + Math.round(nubes * 0.4)));
    const horaDia = i % 24;
    const temp = Number((4.5 + Math.sin(((horaDia - 6) / 24) * Math.PI * 2) * 5.2).toFixed(1));

    time.push(formatearHoraOpenMeteoUtc(INICIO_SERIE_UTC_MS + i * MS_POR_HORA));
    cloud_cover.push(nubes);
    cloud_cover_low.push(bajas);
    cloud_cover_mid.push(medias);
    cloud_cover_high.push(altas);
    relative_humidity_2m.push(humedad);
    wind_speed_10m.push(viento);
    temperature_2m.push(temp);
    weather_code.push(nubes <= 20 ? 0 : nubes <= 55 ? 2 : 3);
    wind_gusts_10m.push(viento + 6);
    precipitation_probability.push(nubes >= 70 ? 20 : 5);
    precipitation.push(0);
    visibility.push(nubes >= 70 ? 12_000 : 24_000);
  }

  return {
    latitude: 40.4168,
    longitude: -3.7038,
    generationtime_ms: 0.42,
    utc_offset_seconds: 0,
    timezone: 'GMT',
    timezone_abbreviation: 'GMT',
    elevation: 657,
    hourly: {
      time,
      cloud_cover,
      cloud_cover_low,
      cloud_cover_mid,
      cloud_cover_high,
      relative_humidity_2m,
      wind_speed_10m,
      temperature_2m,
      weather_code,
      wind_gusts_10m,
      precipitation_probability,
      precipitation,
      visibility,
    },
  };
}

/**
 * Intercepta todas las peticiones a Open-Meteo para garantizar ejecución 100 % offline
 * y determinista en Playwright sin clientes HTTP paralelos.
 */
export async function configurarMockOpenMeteo(
  page: Page,
  perfil: PerfilRedOpenMeteo
): Promise<void> {
  const respuestaDeterminista = construirRespuestaOpenMeteoDeterminista();

  await page.route('**/*open-meteo.com/**', async (route: Route) => {
    if (perfil === 'sin_red') {
      await route.abort('internetdisconnected');
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json; charset=utf-8',
      body: JSON.stringify(respuestaDeterminista),
    });
  });
}

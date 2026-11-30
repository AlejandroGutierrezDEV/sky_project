import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocksCapacitor = vi.hoisted(() => ({
  isNativePlatform: vi.fn<() => boolean>(() => false),
  getPlatform: vi.fn<() => string>(() => 'web'),
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  getCurrentPosition: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: mocksCapacitor.isNativePlatform,
    getPlatform: mocksCapacitor.getPlatform,
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: mocksCapacitor.checkPermissions,
    requestPermissions: mocksCapacitor.requestPermissions,
    getCurrentPosition: mocksCapacitor.getCurrentPosition,
  },
}));

import {
  CLAVE_UBICACION,
  MENSAJE_GPS_FUERA_DE_RANGO,
  MENSAJE_GPS_TIMEOUT,
  MENSAJE_PERMISO_UBICACION_DENEGADO,
  UBICACION_POR_DEFECTO,
  aGeoCoordinates,
  esUbicacionValida,
  guardarUbicacionEnStorage,
  leerUbicacionGuardada,
  obtenerPlataformaEjecucion,
  obtenerUbicacionGPSDispositivo,
  resolverFallbackGeolocalizacion,
} from '../useLocation';

function crearStorageMemoria() {
  const datos = new Map<string, string>();
  return {
    getItem: vi.fn((clave: string) => datos.get(clave) ?? null),
    setItem: vi.fn((clave: string, valor: string) => {
      datos.set(clave, valor);
    }),
    removeItem: vi.fn((clave: string) => {
      datos.delete(clave);
    }),
    clear: vi.fn(() => {
      datos.clear();
    }),
    key: vi.fn((indice: number) => Array.from(datos.keys())[indice] ?? null),
    get length() {
      return datos.size;
    },
  };
}

describe('useLocation — validación defensiva y persistencia en localStorage', () => {
  let mockStorage: ReturnType<typeof crearStorageMemoria>;

  beforeEach(() => {
    mockStorage = crearStorageMemoria();
    vi.stubGlobal('localStorage', mockStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hace fallback por defecto a Madrid (40.4168, -3.7038, Europe/Madrid) si no hay datos', () => {
    const ubicacion = leerUbicacionGuardada();
    expect(ubicacion.latitud).toBe(40.4168);
    expect(ubicacion.longitud).toBe(-3.7038);
    expect(ubicacion.timezone).toBe('Europe/Madrid');
  });

  it('se recupera sin errores ante JSON corrupto, coordenadas fuera de rango o tipos inválidos', () => {
    mockStorage.setItem(CLAVE_UBICACION, '{corrupto');
    expect(leerUbicacionGuardada()).toEqual(UBICACION_POR_DEFECTO);

    mockStorage.setItem(
      CLAVE_UBICACION,
      JSON.stringify({
        nombre: 'Latitud imposible',
        latitud: 120,
        longitud: -3.7,
        altitud: 600,
        timezone: 'Europe/Madrid',
      })
    );
    expect(leerUbicacionGuardada()).toEqual(UBICACION_POR_DEFECTO);

    mockStorage.setItem(
      CLAVE_UBICACION,
      JSON.stringify({
        nombre: 'Zona falsa',
        latitud: 40.4,
        longitud: -3.7,
        altitud: 600,
        timezone: 'Not/A_Zone',
      })
    );
    expect(leerUbicacionGuardada()).toEqual(UBICACION_POR_DEFECTO);

    expect(
      esUbicacionValida({
        nombre: 'NaN coords',
        latitud: Number.NaN,
        longitud: 0,
        altitud: 0,
      })
    ).toBe(false);
  });

  it('mantiene retrocompatibilidad con ubicaciones antiguas sin campo timezone', () => {
    mockStorage.setItem(
      CLAVE_UBICACION,
      JSON.stringify({
        nombre: 'Teide',
        latitud: 28.3,
        longitud: -16.5,
        altitud: 2390,
      })
    );

    const cargada = leerUbicacionGuardada();
    expect(cargada.nombre).toBe('Teide');
    expect(cargada.latitud).toBe(28.3);
    expect(cargada.timezone).toBe('Atlantic/Canary');
    expect(cargada.bortle).toBe(4);
  });

  it('aplica fallback de geolocalización a la última ubicación válida guardada o Madrid', () => {
    // Sin nada guardado -> Madrid
    expect(resolverFallbackGeolocalizacion()).toEqual(UBICACION_POR_DEFECTO);

    // Con ubicación válida guardada -> recupera esa ubicación
    guardarUbicacionEnStorage({
      nombre: 'Tokio',
      latitud: 35.6762,
      longitud: 139.6503,
      altitud: 40,
      bortle: 8,
      timezone: 'Asia/Tokyo',
    });

    const fallback = resolverFallbackGeolocalizacion();
    expect(fallback.nombre).toBe('Tokio');
    expect(fallback.timezone).toBe('Asia/Tokyo');

    const coords = aGeoCoordinates(fallback);
    expect(coords).toEqual({
      latitude: 35.6762,
      longitude: 139.6503,
      timezone: 'Asia/Tokyo',
      name: 'Tokio',
    });
  });
});

describe('useLocation — geolocalización nativa (@capacitor/geolocation) frente a web', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocksCapacitor.isNativePlatform.mockReturnValue(false);
    mocksCapacitor.getPlatform.mockReturnValue('web');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normaliza la plataforma de ejecución desde Capacitor', () => {
    mocksCapacitor.getPlatform.mockReturnValue('android');
    expect(obtenerPlataformaEjecucion()).toBe('android');

    mocksCapacitor.getPlatform.mockReturnValue('ios');
    expect(obtenerPlataformaEjecucion()).toBe('ios');

    mocksCapacitor.getPlatform.mockReturnValue('web');
    expect(obtenerPlataformaEjecucion()).toBe('web');
  });

  it('en Android solicita permisos cuando están en prompt y normaliza coordenadas y altitud', async () => {
    mocksCapacitor.isNativePlatform.mockReturnValue(true);
    mocksCapacitor.checkPermissions.mockResolvedValue({
      location: 'prompt',
      coarseLocation: 'prompt',
    });
    mocksCapacitor.requestPermissions.mockResolvedValue({
      location: 'granted',
      coarseLocation: 'granted',
    });
    mocksCapacitor.getCurrentPosition.mockResolvedValue({
      timestamp: Date.now(),
      coords: {
        latitude: 37.1773363,
        longitude: -3.5985571,
        altitude: 12000, // Debe acotarse a 9000 m
        accuracy: 12,
        altitudeAccuracy: 5,
        speed: null,
        heading: null,
        magneticHeading: null,
        trueHeading: null,
        headingAccuracy: null,
        course: null,
      },
    });

    const resultado = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 657,
      bortleRespaldo: 5,
    });

    expect(mocksCapacitor.checkPermissions).toHaveBeenCalledTimes(1);
    expect(mocksCapacitor.requestPermissions).toHaveBeenCalledTimes(1);
    expect(mocksCapacitor.getCurrentPosition).toHaveBeenCalledWith({
      enableHighAccuracy: false,
      timeout: 10000,
    });
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.ubicacion.latitud).toBe(37.1773);
      expect(resultado.ubicacion.longitud).toBe(-3.5986);
      expect(resultado.ubicacion.altitud).toBe(9000);
      expect(resultado.ubicacion.bortle).toBe(5);
      expect(resultado.ubicacion.nombre).toBe('Ubicación GPS Actual');
      expect(typeof resultado.ubicacion.timezone).toBe('string');
      expect(resultado.ubicacion.timezone?.length).toBeGreaterThan(0);
    }
  });

  it('en Android no vuelve a pedir permisos si ya están concedidos y traduce permiso denegado', async () => {
    mocksCapacitor.isNativePlatform.mockReturnValue(true);
    mocksCapacitor.checkPermissions.mockResolvedValue({
      location: 'prompt-with-rationale',
      coarseLocation: 'prompt-with-rationale',
    });
    mocksCapacitor.requestPermissions.mockResolvedValue({
      location: 'denied',
      coarseLocation: 'denied',
    });

    const denegado = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 657,
      bortleRespaldo: 4,
    });

    expect(mocksCapacitor.requestPermissions).toHaveBeenCalledTimes(1);
    expect(mocksCapacitor.getCurrentPosition).not.toHaveBeenCalled();
    expect(denegado).toEqual({
      ok: false,
      error: MENSAJE_PERMISO_UBICACION_DENEGADO,
    });
  });

  it('en Android gestiona timeout con mensaje claro y mantiene el fallback seguro', async () => {
    mocksCapacitor.isNativePlatform.mockReturnValue(true);
    mocksCapacitor.checkPermissions.mockResolvedValue({
      location: 'granted',
      coarseLocation: 'granted',
    });
    mocksCapacitor.getCurrentPosition.mockRejectedValue(new Error('Location timeout'));

    const resultado = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 657,
      bortleRespaldo: 4,
    });

    expect(mocksCapacitor.requestPermissions).not.toHaveBeenCalled();
    expect(resultado).toEqual({
      ok: false,
      error: MENSAJE_GPS_TIMEOUT,
    });
  });

  it('en Android descarta continuar si la petición quedó obsoleta por condición de carrera', async () => {
    mocksCapacitor.isNativePlatform.mockReturnValue(true);
    let vigente = true;
    mocksCapacitor.checkPermissions.mockImplementation(async () => {
      vigente = false; // El usuario aplicó ubicación manual mientras se verificaban permisos
      return { location: 'prompt', coarseLocation: 'prompt' };
    });

    const resultado = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 657,
      bortleRespaldo: 4,
      estaVigente: () => vigente,
    });

    expect(resultado.ok).toBe(false);
    expect(mocksCapacitor.requestPermissions).not.toHaveBeenCalled();
    expect(mocksCapacitor.getCurrentPosition).not.toHaveBeenCalled();
  });

  it('en entorno web usa navigator.geolocation sin invocar el plugin nativo', async () => {
    mocksCapacitor.isNativePlatform.mockReturnValue(false);

    const getCurrentPositionWeb = vi.fn(
      (
        exito: (pos: { coords: { latitude: number; longitude: number; altitude: number | null } }) => void
      ) => {
        exito({
          coords: {
            latitude: 28.29161,
            longitude: -16.62912,
            altitude: null,
          },
        });
      }
    );

    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: getCurrentPositionWeb,
      },
    });

    const resultado = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 2390,
      bortleRespaldo: 2,
    });

    expect(mocksCapacitor.checkPermissions).not.toHaveBeenCalled();
    expect(getCurrentPositionWeb).toHaveBeenCalledTimes(1);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.ubicacion.latitud).toBe(28.2916);
      expect(resultado.ubicacion.longitud).toBe(-16.6291);
      expect(resultado.ubicacion.altitud).toBe(2390);
      expect(resultado.ubicacion.bortle).toBe(2);
    }
  });

  it('en entorno web detecta coordenadas fuera de rango y códigos de error estándar', async () => {
    mocksCapacitor.isNativePlatform.mockReturnValue(false);

    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (
          exito: (pos: { coords: { latitude: number; longitude: number; altitude: number | null } }) => void
        ) => {
          exito({ coords: { latitude: 150, longitude: 10, altitude: 100 } });
        },
      },
    });

    const fueraRango = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 657,
      bortleRespaldo: 4,
    });
    expect(fueraRango).toEqual({
      ok: false,
      error: MENSAJE_GPS_FUERA_DE_RANGO,
      restaurarFallbackDirecto: true,
    });

    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (_exito: unknown, fallo: (err: { code: number }) => void) => {
          fallo({ code: 1 });
        },
      },
    });

    const denegadoWeb = await obtenerUbicacionGPSDispositivo({
      altitudRespaldo: 657,
      bortleRespaldo: 4,
    });
    expect(denegadoWeb).toEqual({
      ok: false,
      error: MENSAJE_PERMISO_UBICACION_DENEGADO,
    });
  });
});

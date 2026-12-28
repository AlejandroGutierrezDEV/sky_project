// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CLAVE_CUADERNO_OBSERVACION,
  MAX_REGISTROS_CUADERNO,
  guardarRegistrosCuadernoEnStorage,
  leerRegistrosCuadernoGuardados,
} from '../../hooks/useCuadernoObservacion';
import {
  CLAVE_FAVORITOS,
  MAX_FAVORITOS,
  guardarFavoritosEnStorage,
  leerFavoritosGuardados,
  useFavoritosUbicacion,
} from '../../hooks/useFavoritosUbicacion';
import {
  guardarMaletinOpticoEnStorage,
  leerMaletinOpticoGuardado,
} from '../../hooks/useMaletinOptico';
import {
  guardarPerfilHorizonteEnStorage,
  leerPerfilHorizonteGuardado,
} from '../../hooks/usePerfilHorizonte';
import {
  MALETIN_OPTICO_VACIO,
  agregarOcular,
  agregarTelescopio,
} from '../astronomia/maletinOptico';
import { CLAVE_CONFIGURACION_TELESCOPIO } from '../../data/presetsTelescopio';
import type {
  ConfiguracionTelescopio,
  CopiaSeguridadObservatorio,
  RegistroObservacion,
  UbicacionFavorita,
} from '../../types/astronomy';
import {
  guardarConfiguracionTelescopio,
  leerConfiguracionTelescopioGuardada,
} from '../astronomia/opticaTelescopio';
import {
  PERFIL_HORIZONTE_DESPEJADO,
  construirPerfilDesdePreset,
  esHorizonteDespejado,
} from '../astronomia/perfilHorizonte';
import {
  APLICACION_BACKUP_OBSERVATORIO,
  MAX_BYTES_BACKUP_OBSERVATORIO,
  VERSION_BACKUP_OBSERVATORIO,
  construirCopiaSeguridadObservatorio,
  exportarCopiaSeguridadJson,
  obtenerNombreArchivoBackup,
  restaurarCopiaSeguridadJson,
} from '../backupObservatorio';

function crearFavoritoEjemplo(indice: number, idPersonalizado?: string): UbicacionFavorita {
  return {
    id: idPersonalizado ?? `fav-${indice}`,
    nombre: `Observatorio ${indice}`,
    latitud: 40 + indice * 0.1,
    longitud: -3.7 - indice * 0.1,
    altitud: 650 + indice * 10,
    bortle: 4,
    timezone: 'Europe/Madrid',
  };
}

function crearRegistroEjemplo(indice: number, idPersonalizado?: string): RegistroObservacion {
  const hora = String(indice % 24).padStart(2, '0');
  const minuto = String(indice % 60).padStart(2, '0');
  return {
    id: idPersonalizado ?? `obs-${indice}`,
    astroId: `M${(indice % 110) + 1}`,
    nombreAstro: `Objeto Messier ${(indice % 110) + 1}`,
    categoriaAstro: 'messier',
    fechaIso: `2026-11-28T${hora}:${minuto}:00.000Z`,
    claveDiaCivil: '2026-11-28',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Sierra de Guadarrama',
    latitud: 40.78,
    longitud: -4.02,
    bortle: 3,
    seeing: 4,
    equipoUsado: 'Newton 150/750 · 10 mm',
    notas: `Observación de prueba #${indice}`,
  };
}

const CONFIG_OPTICA_EJEMPLO: ConfiguracionTelescopio = {
  aperturaMm: 200,
  focalTuboMm: 1200,
  focalOcularMm: 12,
  fovAparenteGrados: 68,
  barlow: 2,
};

describe('backupObservatorio', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('exporta e importa una copia de seguridad completa con favoritos, cuaderno y óptica', () => {
    const favorito = crearFavoritoEjemplo(1, 'fav-teide');
    const registro = crearRegistroEjemplo(1, 'obs-m31');
    guardarFavoritosEnStorage([favorito]);
    guardarRegistrosCuadernoEnStorage([registro]);
    guardarConfiguracionTelescopio(CONFIG_OPTICA_EJEMPLO);

    const copia = construirCopiaSeguridadObservatorio(new Date('2026-12-03T11:30:00.000Z'));
    expect(copia.version).toBe(VERSION_BACKUP_OBSERVATORIO);
    expect(copia.aplicacion).toBe(APLICACION_BACKUP_OBSERVATORIO);
    expect(copia.exportadoEnIso).toBe('2026-12-03T11:30:00.000Z');
    expect(copia.favoritos).toHaveLength(1);
    expect(copia.registrosCuaderno).toHaveLength(1);
    expect(copia.configuracionTelescopio).toEqual(CONFIG_OPTICA_EJEMPLO);

    // Simula un navegador limpio y restaura la copia serializada
    localStorage.clear();
    const resultado = restaurarCopiaSeguridadJson(JSON.stringify(copia, null, 2));

    expect(resultado.ok).toBe(true);
    expect(resultado.favoritosImportados).toBe(1);
    expect(resultado.registrosImportados).toBe(1);
    expect(resultado.telescopioRestaurado).toBe(true);

    expect(leerFavoritosGuardados()).toEqual([favorito]);
    expect(leerRegistrosCuadernoGuardados()).toEqual([registro]);
    expect(leerConfiguracionTelescopioGuardada()).toEqual(CONFIG_OPTICA_EJEMPLO);
  });

  it('genera el nombre skyproject-backup-YYYY-MM-DD.json y revoca la URL temporal al exportar', () => {
    vi.useFakeTimers();
    expect(obtenerNombreArchivoBackup('2026-12-03', 'Europe/Madrid')).toBe(
      'skyproject-backup-2026-12-03.json'
    );

    const urlFalsa = 'blob:skyproject-backup-test';
    const crearUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue(urlFalsa);
    const revocarUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clicSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    exportarCopiaSeguridadJson('2026-12-03', 'Europe/Madrid');

    expect(crearUrlSpy).toHaveBeenCalledTimes(1);
    expect(clicSpy).toHaveBeenCalledTimes(1);
    expect(revocarUrlSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1500);
    expect(revocarUrlSpy).toHaveBeenCalledWith(urlFalsa);
  });

  it('fusiona sin duplicar ids existentes y respeta los límites máximos de favoritos (8) y cuaderno (250)', () => {
    const favoritosPrevios = Array.from({ length: 6 }, (_, i) => crearFavoritoEjemplo(i + 1));
    const registrosPrevios = Array.from({ length: 248 }, (_, i) => crearRegistroEjemplo(i + 1));
    guardarFavoritosEnStorage(favoritosPrevios);
    guardarRegistrosCuadernoEnStorage(registrosPrevios);

    const copia: CopiaSeguridadObservatorio = {
      version: 1,
      aplicacion: 'SkyProject',
      exportadoEnIso: '2026-12-03T10:00:00.000Z',
      favoritos: [
        crearFavoritoEjemplo(1), // duplicado por id
        crearFavoritoEjemplo(2), // duplicado por id
        crearFavoritoEjemplo(7), // nuevo (entra: 7)
        crearFavoritoEjemplo(8), // nuevo (entra: 8)
        crearFavoritoEjemplo(9), // excede límite de 8
        crearFavoritoEjemplo(10), // excede límite de 8
      ],
      registrosCuaderno: [
        crearRegistroEjemplo(1), // duplicado por id
        crearRegistroEjemplo(249), // nuevo (entra: 249)
        crearRegistroEjemplo(250), // nuevo (entra: 250)
        crearRegistroEjemplo(251), // excede límite de 250
        crearRegistroEjemplo(252), // excede límite de 250
      ],
      configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
    };

    const resultado = restaurarCopiaSeguridadJson(JSON.stringify(copia));

    expect(resultado.ok).toBe(true);
    expect(resultado.favoritosImportados).toBe(2);
    expect(resultado.registrosImportados).toBe(2);
    expect(leerFavoritosGuardados()).toHaveLength(MAX_FAVORITOS);
    expect(leerRegistrosCuadernoGuardados()).toHaveLength(MAX_REGISTROS_CUADERNO);
  });

  it('rechaza de forma segura JSON malformado, versión incompatible, tamaño > 2 MB y datos fuera de rango sin alterar datos previos', () => {
    const favoritoPrevio = crearFavoritoEjemplo(1, 'fav-previo');
    const registroPrevio = crearRegistroEjemplo(1, 'obs-previo');
    guardarFavoritosEnStorage([favoritoPrevio]);
    guardarRegistrosCuadernoEnStorage([registroPrevio]);
    guardarConfiguracionTelescopio(CONFIG_OPTICA_EJEMPLO);

    const instantaneaFavoritos = localStorage.getItem(CLAVE_FAVORITOS);
    const instantaneaCuaderno = localStorage.getItem(CLAVE_CUADERNO_OBSERVACION);
    const instantaneaTelescopio = localStorage.getItem(CLAVE_CONFIGURACION_TELESCOPIO);

    // 1. JSON malformado
    const resMalformado = restaurarCopiaSeguridadJson('{ "version": 1, ');
    expect(resMalformado.ok).toBe(false);

    // 2. Versión incompatible
    const resVersion = restaurarCopiaSeguridadJson(
      JSON.stringify({
        version: 99,
        aplicacion: 'SkyProject',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: [],
        registrosCuaderno: [],
        configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
      })
    );
    expect(resVersion.ok).toBe(false);

    // 3. Aplicación incompatible
    const resApp = restaurarCopiaSeguridadJson(
      JSON.stringify({
        version: 1,
        aplicacion: 'OtraApp',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: [],
        registrosCuaderno: [],
        configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
      })
    );
    expect(resApp.ok).toBe(false);

    // 4. Tamaño superior a 2 MB
    const cadenaGigante = 'a'.repeat(MAX_BYTES_BACKUP_OBSERVATORIO + 10);
    const resTamano = restaurarCopiaSeguridadJson(cadenaGigante);
    expect(resTamano.ok).toBe(false);

    // 5. Coordenadas y seeing fuera de rango
    const resFueraRango = restaurarCopiaSeguridadJson(
      JSON.stringify({
        version: 1,
        aplicacion: 'SkyProject',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: [
          {
            ...crearFavoritoEjemplo(2, 'fav-corrupto'),
            latitud: 145, // fuera de [-90, 90]
          },
        ],
        registrosCuaderno: [
          {
            ...crearRegistroEjemplo(2, 'obs-corrupto'),
            seeing: 9, // fuera de 1..5
          },
        ],
        configuracionTelescopio: {
          aperturaMm: 9999, // fuera de rango
          focalTuboMm: 1000,
          focalOcularMm: 10,
          fovAparenteGrados: 68,
          barlow: 5,
        },
      })
    );
    expect(resFueraRango.ok).toBe(false);

    // Verifica que localStorage permanece intacto tras todos los rechazos
    expect(localStorage.getItem(CLAVE_FAVORITOS)).toBe(instantaneaFavoritos);
    expect(localStorage.getItem(CLAVE_CUADERNO_OBSERVACION)).toBe(instantaneaCuaderno);
    expect(localStorage.getItem(CLAVE_CONFIGURACION_TELESCOPIO)).toBe(instantaneaTelescopio);
  });

  it('descarta entradas corruptas individuales sin romper las entradas válidas y sincroniza useFavoritosUbicacion en memoria', () => {
    const { result } = renderHook(() => useFavoritosUbicacion());
    expect(result.current.favoritos).toHaveLength(0);

    const backupMixto = {
      version: 1,
      aplicacion: 'SkyProject',
      exportadoEnIso: '2026-12-03T10:00:00.000Z',
      favoritos: [
        crearFavoritoEjemplo(1, 'fav-valido'),
        { ...crearFavoritoEjemplo(2, 'fav-invalido'), latitud: -120 },
      ],
      registrosCuaderno: [
        crearRegistroEjemplo(1, 'obs-valido'),
        { ...crearRegistroEjemplo(2, 'obs-invalido'), seeing: 7 },
      ],
      configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
    };

    let resultado = restaurarCopiaSeguridadJson('{}');
    act(() => {
      resultado = restaurarCopiaSeguridadJson(JSON.stringify(backupMixto));
    });

    expect(resultado.ok).toBe(true);
    expect(resultado.favoritosImportados).toBe(1);
    expect(resultado.registrosImportados).toBe(1);
    expect(resultado.telescopioRestaurado).toBe(true);
    expect(result.current.favoritos).toHaveLength(1);
    expect(result.current.favoritos[0]?.id).toBe('fav-valido');
  });

  it('rechaza cadenas vacías, JSON no objeto, campos obligatorios faltantes, tipos inválidos y exceso UTF-8 > 2 MB', () => {
    const favoritoPrevio = crearFavoritoEjemplo(1, 'fav-intacto');
    guardarFavoritosEnStorage([favoritoPrevio]);

    // Cadenas vacías y primitivos JSON
    for (const entrada of ['', '   ', 'null', '[]', '42', '"solo-texto"']) {
      expect(restaurarCopiaSeguridadJson(entrada).ok).toBe(false);
    }

    // Campos obligatorios faltantes o con tipos incorrectos
    const estructurasInvalidas = [
      { version: 1, aplicacion: 'SkyProject' },
      {
        version: 1,
        aplicacion: 'SkyProject',
        exportadoEnIso: 'no-es-fecha',
        favoritos: [],
        registrosCuaderno: [],
        configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
      },
      {
        version: 1,
        aplicacion: 'SkyProject',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: 'no-es-array',
        registrosCuaderno: [],
        configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
      },
      {
        version: 1,
        aplicacion: 'SkyProject',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: [],
        registrosCuaderno: { invalido: true },
        configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
      },
      {
        version: 1,
        aplicacion: 'SkyProject',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: [],
        registrosCuaderno: [],
        configuracionTelescopio: null,
      },
      {
        version: 1,
        aplicacion: 'SkyProject',
        exportadoEnIso: '2026-12-03T10:00:00.000Z',
        favoritos: [null, 123, 'texto', []],
        registrosCuaderno: [false, 99],
        configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
      },
    ];

    for (const estructura of estructurasInvalidas) {
      expect(restaurarCopiaSeguridadJson(JSON.stringify(estructura)).ok).toBe(false);
    }

    // Multibyte UTF-8: cada carácter 'ñ' ocupa 2 bytes, superando 2 MB con < 2M caracteres
    const cadenaUtf8Excedida = 'ñ'.repeat(Math.floor(MAX_BYTES_BACKUP_OBSERVATORIO / 2) + 5);
    expect(restaurarCopiaSeguridadJson(cadenaUtf8Excedida).ok).toBe(false);

    // Ningún rechazo debe alterar los datos previos
    expect(leerFavoritosGuardados()).toEqual([favoritoPrevio]);
  });

  it('deduplica entradas repetidas por id dentro del propio archivo de respaldo al fusionar', () => {
    const copiaConDuplicadosInternos = {
      version: 1,
      aplicacion: 'SkyProject',
      exportadoEnIso: '2026-12-03T10:00:00.000Z',
      favoritos: [
        crearFavoritoEjemplo(1, 'fav-unico'),
        crearFavoritoEjemplo(2, 'fav-unico'),
      ],
      registrosCuaderno: [
        crearRegistroEjemplo(1, 'obs-unico'),
        crearRegistroEjemplo(2, 'obs-unico'),
      ],
      configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
    };

    const resultado = restaurarCopiaSeguridadJson(JSON.stringify(copiaConDuplicadosInternos));
    expect(resultado.ok).toBe(true);
    expect(resultado.favoritosImportados).toBe(1);
    expect(resultado.registrosImportados).toBe(1);
    expect(leerFavoritosGuardados()).toHaveLength(1);
    expect(leerRegistrosCuadernoGuardados()).toHaveLength(1);
  });

  it('mantiene retrocompatibilidad con respaldos v1 sin perfilHorizonte (conserva el actual o despejado en limpio) y hace round-trip con perfil personalizado', () => {
    const perfilBalcon = construirPerfilDesdePreset('urbano_balcon');
    guardarPerfilHorizonteEnStorage(perfilBalcon);

    // 1. Round-trip con perfil personalizado
    const copiaNueva = construirCopiaSeguridadObservatorio(new Date('2026-12-03T11:30:00.000Z'));
    expect(copiaNueva.perfilHorizonte).toEqual(perfilBalcon);

    localStorage.clear();
    const resRoundTrip = restaurarCopiaSeguridadJson(JSON.stringify(copiaNueva));
    expect(resRoundTrip.ok).toBe(true);
    expect(leerPerfilHorizonteGuardado()).toEqual(perfilBalcon);

    // 2. Respaldo v1 heredado sin propiedad perfilHorizonte -> NO borra el perfil previo del usuario
    const copiaHeredada = {
      version: 1,
      aplicacion: 'SkyProject',
      exportadoEnIso: '2026-12-03T10:00:00.000Z',
      favoritos: [crearFavoritoEjemplo(1, 'fav-legacy')],
      registrosCuaderno: [],
      configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
    };

    const resLegacyConPrevio = restaurarCopiaSeguridadJson(JSON.stringify(copiaHeredada));
    expect(resLegacyConPrevio.ok).toBe(true);
    expect(leerPerfilHorizonteGuardado()).toEqual(perfilBalcon);

    // 3. En un almacenamiento limpio sin perfil previo -> mantiene el valor seguro despejado (0°)
    localStorage.clear();
    const resLegacyLimpio = restaurarCopiaSeguridadJson(JSON.stringify(copiaHeredada));
    expect(resLegacyLimpio.ok).toBe(true);
    expect(esHorizonteDespejado(leerPerfilHorizonteGuardado())).toBe(true);
    expect(leerPerfilHorizonteGuardado()).toEqual(PERFIL_HORIZONTE_DESPEJADO);
  });

  it('hace round-trip con maletinOptico, fusiona sin duplicados y preserva el maletín actual ante respaldos v1 sin maletinOptico', () => {
    let maletinOriginal = agregarTelescopio(MALETIN_OPTICO_VACIO, {
      id: 't-propio',
      nombre: 'APO 80/480',
      aperturaMm: 80,
      focalMm: 480,
    }).maletin;
    maletinOriginal = agregarOcular(maletinOriginal, {
      id: 'o-propio',
      nombre: 'Ocular 10 mm 68°',
      focalMm: 10,
      campoAparenteGrados: 68,
    }).maletin;
    guardarMaletinOpticoEnStorage(maletinOriginal);

    // 1. Round-trip completo
    const copiaConMaletin = construirCopiaSeguridadObservatorio(
      new Date('2026-12-28T20:00:00.000Z')
    );
    expect(copiaConMaletin.maletinOptico?.telescopios).toHaveLength(1);
    expect(copiaConMaletin.maletinOptico?.oculares).toHaveLength(1);

    localStorage.clear();
    const resRoundTrip = restaurarCopiaSeguridadJson(JSON.stringify(copiaConMaletin));
    expect(resRoundTrip.ok).toBe(true);
    expect(leerMaletinOpticoGuardado().telescopios[0]?.id).toBe('t-propio');
    expect(leerMaletinOpticoGuardado().oculares[0]?.id).toBe('o-propio');

    // 2. Respaldo v1 antiguo sin campo maletinOptico -> NO borra el maletín actual
    const copiaSinMaletin = {
      version: 1,
      aplicacion: 'SkyProject',
      exportadoEnIso: '2026-12-03T10:00:00.000Z',
      favoritos: [],
      registrosCuaderno: [],
      configuracionTelescopio: CONFIG_OPTICA_EJEMPLO,
    };

    const resSinMaletin = restaurarCopiaSeguridadJson(JSON.stringify(copiaSinMaletin));
    expect(resSinMaletin.ok).toBe(true);
    expect(leerMaletinOpticoGuardado().telescopios).toHaveLength(1);
    expect(leerMaletinOpticoGuardado().telescopios[0]?.id).toBe('t-propio');
  });
});

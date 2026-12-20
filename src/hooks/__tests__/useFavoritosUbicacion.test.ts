import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ubicacion, UbicacionFavorita } from '../../types/astronomy';
import {
  CLAVE_FAVORITOS,
  MAX_FAVORITOS,
  esUbicacionDuplicada,
  esUbicacionFavoritaValida,
  guardarFavoritosEnStorage,
  intentarAgregarFavorito,
  leerFavoritosGuardados,
  limpiarFavoritosEnStorage,
  parsearFavoritosGuardados,
} from '../useFavoritosUbicacion';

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

const TEIDE: Ubicacion = {
  nombre: 'Observatorio del Teide',
  latitud: 28.3,
  longitud: -16.51,
  altitud: 2390,
  bortle: 2,
  timezone: 'Atlantic/Canary',
};

describe('useFavoritosUbicacion — validación, escala Bortle y persistencia segura', () => {
  let mockStorage: ReturnType<typeof crearStorageMemoria>;

  beforeEach(() => {
    mockStorage = crearStorageMemoria();
    vi.stubGlobal('localStorage', mockStorage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('valida entradas completas y mantiene retrocompatibilidad con favoritos sin bortle ni timezone', () => {
    const favoritoValido: UbicacionFavorita = {
      id: 'fav-teide',
      nombre: 'Teide',
      latitud: 28.3,
      longitud: -16.51,
      altitud: 2390,
      bortle: 2,
      timezone: 'Atlantic/Canary',
    };
    expect(esUbicacionFavoritaValida(favoritoValido)).toBe(true);
    expect(esUbicacionFavoritaValida({ ...favoritoValido, id: '   ' })).toBe(false);
    expect(esUbicacionFavoritaValida({ ...favoritoValido, bortle: 12 })).toBe(false);
    expect(esUbicacionFavoritaValida({ ...favoritoValido, latitud: -95 })).toBe(false);

    const legado = JSON.stringify([
      {
        id: 'legacy-1',
        nombre: 'Roque de los Muchachos',
        latitud: 28.76,
        longitud: -17.89,
        altitud: 2396,
      },
      { id: '', nombre: 'Sin ID', latitud: 40, longitud: -3, altitud: 600 },
      null,
      { id: 'legacy-1', nombre: 'ID repetido', latitud: 41, longitud: -2, altitud: 500 },
    ]);

    const recuperados = parsearFavoritosGuardados(legado);
    expect(recuperados).toHaveLength(1);
    expect(recuperados[0]?.bortle).toBe(4);
    expect(recuperados[0]?.timezone).toBe('Atlantic/Canary');
  });

  it('añade favoritos válidos, actualiza Bortle en duplicados y respeta el límite MAX_FAVORITOS', () => {
    const alta = intentarAgregarFavorito([], TEIDE);
    expect(alta.ok).toBe(true);
    expect(alta.aviso).toBeNull();
    expect(alta.favoritos).toHaveLength(1);
    expect(alta.favoritos[0]?.bortle).toBe(2);

    // Duplicado idéntico -> rechaza con aviso
    const repetido = intentarAgregarFavorito(alta.favoritos, TEIDE);
    expect(repetido.ok).toBe(false);
    expect(repetido.aviso).toContain('Ya existe un favorito');

    // Mismo observatorio cambiando escala Bortle -> actualiza en sitio
    const cambioBortle = intentarAgregarFavorito(alta.favoritos, {
      ...TEIDE,
      bortle: 1,
    });
    expect(cambioBortle.ok).toBe(true);
    expect(cambioBortle.favoritos).toHaveLength(1);
    expect(cambioBortle.favoritos[0]?.bortle).toBe(1);

    // Límite máximo de 8 favoritos
    let lista: UbicacionFavorita[] = [];
    for (let i = 0; i < MAX_FAVORITOS; i += 1) {
      const res = intentarAgregarFavorito(lista, {
        nombre: `Observatorio ${i + 1}`,
        latitud: -30 + i * 5,
        longitud: -70 + i * 5,
        altitud: 1200,
        bortle: 3,
        timezone: 'UTC',
      });
      expect(res.ok).toBe(true);
      lista = res.favoritos;
    }
    expect(lista).toHaveLength(MAX_FAVORITOS);

    const excedido = intentarAgregarFavorito(lista, {
      nombre: 'Extra',
      latitud: 60,
      longitud: 15,
      altitud: 100,
      bortle: 4,
      timezone: 'Europe/Berlin',
    });
    expect(excedido.ok).toBe(false);
    expect(excedido.aviso).toContain(String(MAX_FAVORITOS));
  });

  it('detecta duplicados por nombre sin tildes o por cercanía geográfica (< 0.01°)', () => {
    expect(
      esUbicacionDuplicada(
        { ...TEIDE, nombre: 'Paranal Árido' },
        { ...TEIDE, latitud: 10, longitud: 10, nombre: '  paranal arido ' }
      )
    ).toBe(true);

    expect(
      esUbicacionDuplicada(
        { ...TEIDE, nombre: 'Punto A' },
        { ...TEIDE, nombre: 'Punto B', latitud: 28.305, longitud: -16.512 }
      )
    ).toBe(true);
  });

  it('protege lecturas, escrituras y borrado en localStorage ante JSON corrupto o fallos de cuota', () => {
    mockStorage.setItem(CLAVE_FAVORITOS, '{json-corrupto');
    expect(leerFavoritosGuardados()).toEqual([]);

    const { favoritos } = intentarAgregarFavorito([], TEIDE);
    guardarFavoritosEnStorage(favoritos);
    expect(leerFavoritosGuardados()).toHaveLength(1);

    limpiarFavoritosEnStorage();
    expect(leerFavoritosGuardados()).toEqual([]);

    mockStorage.setItem.mockImplementation(() => {
      throw new DOMException('QuotaExceededError');
    });
    expect(() => guardarFavoritosEnStorage(favoritos)).not.toThrow();
  });

  it('recupera lista vacía sin excepciones ante null, tipos no array, arrays corruptos o bloqueo de almacenamiento', () => {
    const cargasCorruptas: readonly (string | null)[] = [
      null,
      '',
      'null',
      '{}',
      '42',
      '"cadena"',
      'true',
      JSON.stringify([
        null,
        42,
        'invalido',
        [],
        { id: 123, nombre: true, latitud: 'norte', longitud: null, altitud: 'alto', bortle: '4' },
        { id: 'fav-infinito', nombre: 'Mal', latitud: Number.NaN, longitud: 0, altitud: 10 },
      ]),
    ];

    for (const carga of cargasCorruptas) {
      expect(() => parsearFavoritosGuardados(carga)).not.toThrow();
      expect(parsearFavoritosGuardados(carga)).toEqual([]);
    }

    mockStorage.getItem.mockImplementation(() => {
      throw new DOMException('SecurityError');
    });
    expect(() => leerFavoritosGuardados()).not.toThrow();
    expect(leerFavoritosGuardados()).toEqual([]);
  });
});

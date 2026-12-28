import { describe, expect, it } from 'vitest';
import {
  ESTADO_DOBLE_PULSACION_SALIDA_INICIAL,
  MENSAJE_GPS_ERROR_GENERICO,
  MENSAJE_GPS_NO_DISPONIBLE,
  MENSAJE_GPS_TIMEOUT,
  MENSAJE_PERMISO_UBICACION_DENEGADO,
  VENTANA_CONFIRMACION_SALIDA_MS,
  clasificarErrorGeolocalizacion,
  detectarCapacidadesEntornoMovil,
  detectarEntornoMovilOTactil,
  esPlataformaNativaSegura,
  evaluarDoblePulsacionSalida,
  obtenerPlataformaSegura,
  resolverAccionBotonAtras,
} from '../entornoNativo';

describe('resolverAccionBotonAtras', () => {
  it('prioriza modal sobre cualquier otra capa', () => {
    expect(
      resolverAccionBotonAtras({
        hayModalAbierto: true,
        hayHojaDockAbierta: true,
        bovedaExpandida: true,
        enSubpanelSecundario: true,
        seccionActiva: 'herramientas',
      })
    ).toBe('modal');
  });

  it('prioriza hoja_dock sobre bóveda expandida, subpanel y vista secundaria', () => {
    expect(
      resolverAccionBotonAtras({
        hayModalAbierto: false,
        hayHojaDockAbierta: true,
        bovedaExpandida: true,
        enSubpanelSecundario: true,
        seccionActiva: 'explorar',
      })
    ).toBe('hoja_dock');
  });

  it('prioriza boveda_expandida sobre subpanel y vista secundaria', () => {
    expect(
      resolverAccionBotonAtras({
        hayModalAbierto: false,
        hayHojaDockAbierta: false,
        bovedaExpandida: true,
        enSubpanelSecundario: true,
        seccionActiva: 'cielo',
      })
    ).toBe('boveda_expandida');
  });

  it('prioriza subpanel sobre vista secundaria cuando no hay modales ni overlays', () => {
    expect(
      resolverAccionBotonAtras({
        hayModalAbierto: false,
        hayHojaDockAbierta: false,
        bovedaExpandida: false,
        enSubpanelSecundario: true,
        seccionActiva: 'herramientas',
      })
    ).toBe('subpanel');

    expect(
      resolverAccionBotonAtras({
        hayModalAbierto: false,
        hayHojaDockAbierta: false,
        bovedaExpandida: false,
        enSubpanelSecundario: true,
        seccionActiva: 'cielo',
      })
    ).toBe('subpanel');
  });

  it('devuelve vista_secundaria cuando está en explorar, herramientas o guia sin subpanel secundario', () => {
    for (const seccion of ['explorar', 'herramientas', 'guia'] as const) {
      expect(
        resolverAccionBotonAtras({
          hayModalAbierto: false,
          hayHojaDockAbierta: false,
          bovedaExpandida: false,
          enSubpanelSecundario: false,
          seccionActiva: seccion,
        })
      ).toBe('vista_secundaria');
    }
  });

  it('devuelve salir_app únicamente en la raíz cielo sin capas abiertas', () => {
    expect(
      resolverAccionBotonAtras({
        hayModalAbierto: false,
        hayHojaDockAbierta: false,
        bovedaExpandida: false,
        enSubpanelSecundario: false,
        seccionActiva: 'cielo',
      })
    ).toBe('salir_app');
  });
});

describe('evaluarDoblePulsacionSalida', () => {
  it('en la primera pulsación avisa y guarda el instante', () => {
    const res = evaluarDoblePulsacionSalida(ESTADO_DOBLE_PULSACION_SALIDA_INICIAL, 10_000);
    expect(res.accion).toBe('avisar');
    expect(res.siguienteEstado).toEqual({
      ultimoIntentoMs: 10_000,
      mostrarAvisoSalida: true,
      ventanaConfirmacionMs: VENTANA_CONFIRMACION_SALIDA_MS,
    });
  });

  it('en la segunda pulsación dentro de <= 2000 ms permite salir y limpia el estado', () => {
    const primera = evaluarDoblePulsacionSalida(ESTADO_DOBLE_PULSACION_SALIDA_INICIAL, 10_000);
    const segundaExacta = evaluarDoblePulsacionSalida(primera.siguienteEstado, 12_000);
    expect(segundaExacta.accion).toBe('salir');
    expect(segundaExacta.siguienteEstado).toEqual({
      ultimoIntentoMs: null,
      mostrarAvisoSalida: false,
      ventanaConfirmacionMs: VENTANA_CONFIRMACION_SALIDA_MS,
    });

    const segundaRapida = evaluarDoblePulsacionSalida(primera.siguienteEstado, 10_450);
    expect(segundaRapida.accion).toBe('salir');
  });

  it('si la segunda pulsación supera la ventana (> 2000 ms), vuelve a avisar y renueva la marca', () => {
    const primera = evaluarDoblePulsacionSalida(ESTADO_DOBLE_PULSACION_SALIDA_INICIAL, 10_000);
    const expirada = evaluarDoblePulsacionSalida(primera.siguienteEstado, 12_001);
    expect(expirada.accion).toBe('avisar');
    expect(expirada.siguienteEstado.ultimoIntentoMs).toBe(12_001);
    expect(expirada.siguienteEstado.mostrarAvisoSalida).toBe(true);
  });

  it('maneja reloj atrasado o ventana no positiva de forma defensiva', () => {
    const res = evaluarDoblePulsacionSalida(
      {
        ultimoIntentoMs: 5_000,
        mostrarAvisoSalida: true,
        ventanaConfirmacionMs: 0,
      },
      4_500
    );
    expect(res.accion).toBe('avisar');
    expect(res.siguienteEstado.ventanaConfirmacionMs).toBe(VENTANA_CONFIRMACION_SALIDA_MS);
  });
});

describe('clasificarErrorGeolocalizacion', () => {
  it('clasifica permiso denegado por código 1 o mensaje nativo/web', () => {
    expect(clasificarErrorGeolocalizacion({ code: 1 })).toEqual({
      estado: 'denegado',
      mensajeUsuario: MENSAJE_PERMISO_UBICACION_DENEGADO,
    });
    expect(clasificarErrorGeolocalizacion(new Error('User denied location permission'))).toEqual({
      estado: 'denegado',
      mensajeUsuario: MENSAJE_PERMISO_UBICACION_DENEGADO,
    });
  });

  it('clasifica GPS no disponible o desactivado por código 2 o mensaje', () => {
    expect(clasificarErrorGeolocalizacion({ code: 2 })).toEqual({
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_NO_DISPONIBLE,
    });
    expect(clasificarErrorGeolocalizacion(new Error('Location services are not enabled'))).toEqual({
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_NO_DISPONIBLE,
    });
  });

  it('clasifica timeout por código 3 o mensaje', () => {
    expect(clasificarErrorGeolocalizacion({ code: 3 })).toEqual({
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_TIMEOUT,
    });
    expect(clasificarErrorGeolocalizacion('Location request timed out')).toEqual({
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_TIMEOUT,
    });
  });

  it('devuelve mensaje genérico seguro ante errores desconocidos', () => {
    expect(clasificarErrorGeolocalizacion(null)).toEqual({
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_ERROR_GENERICO,
    });
    expect(clasificarErrorGeolocalizacion(new Error('fallo inesperado'))).toEqual({
      estado: 'no_disponible',
      mensajeUsuario: MENSAJE_GPS_ERROR_GENERICO,
    });
  });
});

describe('detectarCapacidadesEntornoMovil y wrappers seguros de Capacitor', () => {
  it('no lanza excepciones si faltan window/navigator o si Capacitor lanza error', () => {
    const capacitorRoto = {
      isNativePlatform: () => {
        throw new Error('bridge no inicializado');
      },
      getPlatform: () => {
        throw new Error('bridge no inicializado');
      },
    };

    expect(esPlataformaNativaSegura(capacitorRoto)).toBe(false);
    expect(obtenerPlataformaSegura(capacitorRoto)).toBe('desconocida');

    const caps = detectarCapacidadesEntornoMovil({
      capacitor: capacitorRoto,
      ventana: null,
      navegador: null,
    });

    expect(caps).toEqual({
      plataforma: 'desconocida',
      esNativo: false,
      esWebViewAndroid: false,
      tieneGeolocalizacionWeb: false,
      tieneVibracionWeb: false,
      movimientoReducido: false,
    });
  });

  it('detecta correctamente un entorno nativo Android con WebView y movimiento reducido', () => {
    const caps = detectarCapacidadesEntornoMovil({
      capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
      },
      ventana: {
        matchMedia: () => ({ matches: true }),
      },
      navegador: {
        userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 9; wv) AppleWebKit/537.36',
        geolocation: {},
        vibrate: () => true,
      },
    });

    expect(caps).toEqual({
      plataforma: 'android',
      esNativo: true,
      esWebViewAndroid: true,
      tieneGeolocalizacionWeb: true,
      tieneVibracionWeb: true,
      movimientoReducido: true,
    });
  });

  it('detecta navegador web estándar sin capacidades móviles ni movimiento reducido', () => {
    const caps = detectarCapacidadesEntornoMovil({
      capacitor: {
        isNativePlatform: () => false,
        getPlatform: () => 'web',
      },
      ventana: {
        matchMedia: () => ({ matches: false }),
      },
      navegador: {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      },
    });

    expect(caps).toEqual({
      plataforma: 'web',
      esNativo: false,
      esWebViewAndroid: false,
      tieneGeolocalizacionWeb: false,
      tieneVibracionWeb: false,
      movimientoReducido: false,
    });
  });

  it('detectarEntornoMovilOTactil reconoce punteros táctiles/lápiz y degrada de forma segura sin window', () => {
    expect(detectarEntornoMovilOTactil('touch')).toBe(true);
    expect(detectarEntornoMovilOTactil('pen')).toBe(true);
    expect(typeof detectarEntornoMovilOTactil('mouse')).toBe('boolean');
  });
});

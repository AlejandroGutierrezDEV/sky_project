// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  descargarArchivoTextoLocal,
  sanitizarSegmentoNombreArchivo,
} from '../descargaArchivo';

describe('descargaArchivo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('sanitiza segmentos de nombre eliminando tildes y símbolos no seguros', () => {
    expect(sanitizarSegmentoNombreArchivo('Observatorio Teide (Cañadas) 2026!')).toBe(
      'observatorio-teide-canadas-2026'
    );
    expect(sanitizarSegmentoNombreArchivo('   ---   ', 'respaldo')).toBe('respaldo');
  });

  it('devuelve false si el contenido está vacío o solo contiene espacios', () => {
    expect(descargarArchivoTextoLocal('   ', 'vacio.txt', 'text/plain')).toBe(false);
  });

  it('dispara la descarga, limpia el nodo <a> y difiere la revocación del Blob 1500 ms', () => {
    const crearUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:skyproject-test');
    const revocarUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    const ok = descargarArchivoTextoLocal('hola cielo', 'sesion.md', 'text/markdown');
    expect(ok).toBe(true);
    expect(crearUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(document.body.querySelectorAll('a').length).toBe(0);

    // No se revoca antes de los 1500 ms (compatibilidad WebView Android)
    vi.advanceTimersByTime(1499);
    expect(revocarUrl).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(revocarUrl).toHaveBeenCalledWith('blob:skyproject-test');
  });

  it('limpia el nodo <a> y revoca el Blob de inmediato si click() falla en un WebView restringido', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:skyproject-fallo');
    const revocarUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {
      throw new Error('revoke bloqueado');
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
      throw new Error('descarga blob bloqueada en WebView');
    });

    expect(() =>
      descargarArchivoTextoLocal('contenido', 'backup.json', 'application/json')
    ).not.toThrow();

    const ok = descargarArchivoTextoLocal('contenido', 'backup.json', 'application/json');
    expect(ok).toBe(false);
    expect(document.body.querySelectorAll('a').length).toBe(0);
    expect(revocarUrl).toHaveBeenCalled();
  });
});

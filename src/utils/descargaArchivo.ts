/**
 * Utilidad única (SSOT) para saneamiento de nombres de archivo y descargas
 * locales offline de texto/datos (`.md`, `.json`, `.ics`) compatibles con
 * navegador estándar y WebView/Capacitor Android.
 */

const RETRASO_REVOCACION_BLOB_MS = 1500;

/**
 * Normaliza un segmento de texto para usarlo con seguridad en un nombre de archivo:
 * elimina tildes/diacríticos, pasa a minúsculas y reemplaza caracteres no seguros por guiones.
 */
export function sanitizarSegmentoNombreArchivo(
  texto: string,
  respaldo = 'archivo'
): string {
  const limpio = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return limpio.length > 0 ? limpio : respaldo;
}

/**
 * Dispara la descarga local offline de un archivo de texto mediante `Blob`,
 * difiriendo la revocación de `URL.revokeObjectURL` 1500 ms para máxima
 * compatibilidad con WebView/Capacitor Android.
 * Devuelve `false` si `contenido` está vacío o no existe soporte DOM/`URL`.
 */
export function descargarArchivoTextoLocal(
  contenido: string,
  nombreArchivo: string,
  tipoMime: string
): boolean {
  if (
    typeof contenido !== 'string' ||
    contenido.trim().length === 0 ||
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  const blob = new Blob([contenido], { type: tipoMime });
  const url = URL.createObjectURL(blob);

  let descargaDisparada = false;
  try {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombreArchivo;
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    descargaDisparada = true;
    return true;
  } finally {
    if (descargaDisparada) {
      const revocar = () => {
        URL.revokeObjectURL(url);
      };
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        window.setTimeout(revocar, RETRASO_REVOCACION_BLOB_MS);
      } else {
        globalThis.setTimeout(revocar, RETRASO_REVOCACION_BLOB_MS);
      }
    } else {
      URL.revokeObjectURL(url);
    }
  }
}

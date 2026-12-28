/**
 * Utilidad única (SSOT) para saneamiento de nombres de archivo y descargas
 * locales offline de texto/datos (`.md`, `.json`, `.ics`, `.csv`) compatibles con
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

function revocarUrlBlobSegura(url: string): void {
  try {
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  } catch {
    // Algunos WebView Android pueden haber liberado o restringido el objeto Blob
  }
}

function eliminarNodoEnlaceSeguro(
  enlace: HTMLAnchorElement | null,
  insertadoEnBody: boolean
): void {
  if (!enlace || !insertadoEnBody) return;
  try {
    if (enlace.parentNode && typeof enlace.parentNode.removeChild === 'function') {
      enlace.parentNode.removeChild(enlace);
    } else if (typeof document !== 'undefined' && document.body) {
      document.body.removeChild(enlace);
    }
  } catch {
    // Evitar errores si el nodo ya fue desconectado del DOM
  }
}

/**
 * Dispara la descarga local offline de un archivo de texto mediante `Blob`,
 * difiriendo la revocación de `URL.revokeObjectURL` 1500 ms para máxima
 * compatibilidad con WebView/Capacitor Android.
 *
 * En entornos WebView Android donde el navegador embebido restringe las descargas
 * `blob:` o falla al crear el enlace, limpia de forma defensiva el nodo `<a>` y el
 * objeto URL sin lanzar excepciones ni recurrir a diálogos nativos, devolviendo `false`.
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
    !document.body ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  let url = '';
  try {
    const blob = new Blob([contenido], { type: tipoMime });
    url = URL.createObjectURL(blob);
  } catch {
    return false;
  }

  let enlace: HTMLAnchorElement | null = null;
  let insertadoEnBody = false;
  let descargaDisparada = false;
  try {
    enlace = document.createElement('a');
    enlace.href = url;
    enlace.download =
      typeof nombreArchivo === 'string' && nombreArchivo.trim().length > 0
        ? nombreArchivo.trim()
        : 'archivo.txt';
    enlace.rel = 'noopener';
    if (enlace.style) {
      enlace.style.display = 'none';
    }
    document.body.appendChild(enlace);
    insertadoEnBody = true;
    enlace.click();
    descargaDisparada = true;
    return true;
  } catch {
    return false;
  } finally {
    eliminarNodoEnlaceSeguro(enlace, insertadoEnBody);
    if (descargaDisparada) {
      const revocar = () => {
        revocarUrlBlobSegura(url);
      };
      try {
        if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
          window.setTimeout(revocar, RETRASO_REVOCACION_BLOB_MS);
        } else {
          globalThis.setTimeout(revocar, RETRASO_REVOCACION_BLOB_MS);
        }
      } catch {
        revocar();
      }
    } else {
      revocarUrlBlobSegura(url);
    }
  }
}

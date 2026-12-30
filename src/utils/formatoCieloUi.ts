/**
 * Helpers puros de presentación para la sección Cielo y Clima.
 * Centralizados fuera de los `.tsx` para preservar Fast Refresh (`react-refresh/only-export-components`).
 */

function normalizarFragmentoSubtitulo(texto: string): string {
  return texto.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Une fragmentos informativos del subtítulo descartando vacíos y duplicados
 * (comparando en minúsculas y sin espacios múltiples, y evitando repetir un
 * fragmento ya contenido literalmente en otro).
 */
export function construirSubtituloVentanaSinDuplicados(
  fragmentos: ReadonlyArray<string | null | undefined>
): string {
  const unicos: Array<{ original: string; normalizado: string }> = [];

  for (const fragmento of fragmentos) {
    if (typeof fragmento !== 'string') continue;
    const limpio = fragmento.trim();
    if (limpio.length === 0) continue;

    const normalizado = normalizarFragmentoSubtitulo(limpio);
    const yaIncluido = unicos.some(
      (item) => item.normalizado === normalizado || item.normalizado.includes(normalizado)
    );
    if (yaIncluido) continue;

    const indiceContenida = unicos.findIndex((item) => normalizado.includes(item.normalizado));
    if (indiceContenida !== -1) {
      unicos[indiceContenida] = { original: limpio, normalizado };
    } else {
      unicos.push({ original: limpio, normalizado });
    }
  }

  return unicos.map((item) => item.original).join(' · ');
}

/**
 * Convierte una etiqueta horaria ("12:00", "00:00", "9:00") en formato compacto
 * ("12h", "00h", "09h") para evitar solapes dentro de las cápsulas de 12 h.
 */
export function formatearEtiquetaHoraCompacta(etiquetaHora: string): string {
  if (typeof etiquetaHora !== 'string') return '--';
  const limpio = etiquetaHora.trim();
  if (limpio.length === 0) return '--';

  const coincidencia = /^(\d{1,2})(?::\d{2})?(?:\s*h)?$/i.exec(limpio);
  if (coincidencia) {
    const hora = Number(coincidencia[1]);
    if (Number.isInteger(hora) && hora >= 0 && hora <= 23) {
      return `${String(hora).padStart(2, '0')}h`;
    }
  }

  return limpio;
}

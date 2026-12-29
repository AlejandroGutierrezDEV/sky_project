import type { ConfiguracionNavegacion, SeccionActiva } from '../types/astronomy';

/** Configuración única (SSOT) de las 4 secciones de la navegación principal. */
export const CONFIGURACION_NAVEGACION: readonly ConfiguracionNavegacion[] = [
  {
    id: 'cielo',
    etiqueta: 'Cielo en Vivo',
    etiquetaCorta: 'Cielo',
    descripcionCorta: 'Bóveda interactiva, índice nocturno y meteorología en vivo',
    atajoTeclado: '1',
  },
  {
    id: 'explorar',
    etiqueta: 'Explorar',
    etiquetaCorta: 'Explorar',
    descripcionCorta: 'Catálogos celestes, carta cenital y planificador nocturno',
    atajoTeclado: '2',
  },
  {
    id: 'herramientas',
    etiqueta: 'Herramientas',
    etiquetaCorta: 'Útiles',
    descripcionCorta: 'Sesión guiada, simulador óptico, astrofoto, efemérides y cuaderno',
    atajoTeclado: '3',
  },
  {
    id: 'guia',
    etiqueta: 'Guía',
    etiquetaCorta: 'Guía',
    descripcionCorta: 'Primeros pasos, diccionario astronómico y mapa de herramientas',
    atajoTeclado: '4',
  },
];

/** Devuelve la configuración SSOT correspondiente a una sección principal. */
export function obtenerConfiguracionSeccion(id: SeccionActiva): ConfiguracionNavegacion {
  return (
    CONFIGURACION_NAVEGACION.find((elemento) => elemento.id === id) ??
    CONFIGURACION_NAVEGACION[0]
  );
}

/** Identificador del panel (`role="tabpanel"`) que muestra la sección activa. */
export const ID_PANEL_SECCION = 'panel-seccion-principal';

/** Prefijo de los identificadores de pestaña de escritorio (`pestana-seccion-cielo`, …). */
export const PREFIJO_ID_PESTANA = 'pestana-seccion-';

/** Etiquetas de elementos donde el usuario escribe y los atajos no deben interferir. */
const ETIQUETAS_EDITABLES: ReadonlySet<string> = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Datos mínimos de una pulsación de teclado necesarios para resolver un atajo de sección. */
export interface EntradaAtajoSeccion {
  /** Valor de `KeyboardEvent.key`. */
  tecla: string;
  /** `true` si se mantiene Ctrl, Meta (⌘) o Alt. */
  conModificador: boolean;
  /** `tagName` del elemento con el foco (en mayúsculas), o `null`. */
  etiquetaObjetivo: string | null;
  /** `true` si el elemento con el foco es `contentEditable`. */
  objetivoEditable: boolean;
  /** `true` si hay un modal bloqueante abierto. */
  hayModalAbierto: boolean;
}

/**
 * Resuelve la sección asociada a una pulsación de las teclas `1`–`4`.
 * Devuelve `null` si el foco está en un `<input>`, `<textarea>`, `<select>` o
 * elemento editable, si hay un modal abierto o si se usan modificadores.
 */
export function resolverAtajoSeccion(entrada: EntradaAtajoSeccion): SeccionActiva | null {
  if (entrada.hayModalAbierto || entrada.conModificador || entrada.objetivoEditable) {
    return null;
  }
  if (
    entrada.etiquetaObjetivo !== null &&
    ETIQUETAS_EDITABLES.has(entrada.etiquetaObjetivo.toUpperCase())
  ) {
    return null;
  }
  const configuracion = CONFIGURACION_NAVEGACION.find(
    (elemento) => elemento.atajoTeclado === entrada.tecla
  );
  return configuracion ? configuracion.id : null;
}

/**
 * Calcula el índice de destino para la navegación con flechas dentro de un
 * `tablist` (roving tabindex): ←/→ circulares, Inicio y Fin.
 * Devuelve `null` si la tecla no es de navegación.
 */
export function calcularIndicePestanaDestino(
  tecla: string,
  indiceActual: number,
  total: number
): number | null {
  if (total <= 0) return null;
  if (tecla === 'ArrowRight') return (indiceActual + 1) % total;
  if (tecla === 'ArrowLeft') return (indiceActual - 1 + total) % total;
  if (tecla === 'Home') return 0;
  if (tecla === 'End') return total - 1;
  return null;
}

/** Estado del desborde horizontal en un contenedor desplazable (ej. `SelectorSubpanel`). */
export interface EstadoDesbordeHorizontal {
  puedeDesplazarIzquierda: boolean;
  puedeDesplazarDerecha: boolean;
}

const DESBORDE_HORIZONTAL_INICIAL: EstadoDesbordeHorizontal = {
  puedeDesplazarIzquierda: false,
  puedeDesplazarDerecha: false,
};

/**
 * Calcula de forma pura si un contenedor horizontal tiene contenido oculto
 * pendiente de desplazamiento en el extremo izquierdo, derecho o ambos.
 */
export function calcularEstadoDesbordeHorizontal(
  scrollLeft: number,
  scrollWidth: number,
  clientWidth: number,
  toleranciaPx = 2
): EstadoDesbordeHorizontal {
  if (
    !Number.isFinite(scrollLeft) ||
    !Number.isFinite(scrollWidth) ||
    !Number.isFinite(clientWidth) ||
    scrollWidth <= clientWidth + toleranciaPx
  ) {
    return DESBORDE_HORIZONTAL_INICIAL;
  }

  return {
    puedeDesplazarIzquierda: scrollLeft > toleranciaPx,
    puedeDesplazarDerecha: scrollLeft + clientWidth < scrollWidth - toleranciaPx,
  };
}

/**
 * Resuelve la clase CSS de máscara lateral correspondiente al desborde detectado,
 * desvaneciendo únicamente el extremo donde queda contenido oculto.
 */
export function resolverClaseMascaraDesborde(
  desborde: Readonly<EstadoDesbordeHorizontal>
): string {
  if (desborde.puedeDesplazarIzquierda && desborde.puedeDesplazarDerecha) {
    return 'mascara-scroll-ambos';
  }
  if (desborde.puedeDesplazarIzquierda) {
    return 'mascara-scroll-izq';
  }
  if (desborde.puedeDesplazarDerecha) {
    return 'mascara-scroll-der';
  }
  return '';
}

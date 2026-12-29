import type { IdentidadMarcaApp } from '../types/astronomy';

/**
 * Única Fuente de Verdad (SSOT) de la identidad visual visible de la aplicación.
 * Mantiene desacoplada la marca de los enlaces sociales de `src/data/comunidad.ts`
 * y conserva el prefijo técnico `skyproject_` para persistencia local y compatibilidad.
 */
export const IDENTIDAD_MARCA: IdentidadMarcaApp = {
  nombreVisible: 'ConSidera Astro',
  nombreCorto: 'ConSidera',
  lemaCorto: 'Observatorio personal y mapa celeste offline-first',
  descripcionWeb:
    'Mapa celeste interactivo, efemérides y meteorología astronómica offline-first.',
  prefijoTecnicoConservado: 'skyproject_',
};

/**
 * Única Fuente de Verdad (SSOT) de los canales públicos de la comunidad ConSidera_astro.
 * Sin dependencias externas ni incrustaciones remotas para preservar el modo 100 % offline.
 */

export type PlataformaComunidad = 'youtube' | 'instagram';

export interface CanalComunidad {
  id: PlataformaComunidad;
  nombre: string;
  handle: string;
  url: string;
  descripcionCorta: string;
  etiquetaBoton: string;
}

export interface ConfiguracionComunidad {
  marca: string;
  handlePrincipal: string;
  lema: string;
  canales: ReadonlyArray<CanalComunidad>;
}

/**
 * URLs oficiales editables en un único punto para toda la aplicación.
 */
export const COMUNIDAD_CONSIDERA_ASTRO: ConfiguracionComunidad = {
  marca: 'ConSidera_astro',
  handlePrincipal: '@ConSidera_astro',
  lema: 'Divulgación astronómica cercana, guías prácticas de observación y fotografía del cielo nocturno paso a paso.',
  canales: [
    {
      id: 'youtube',
      nombre: 'YouTube',
      handle: '@ConSidera_astro',
      url: 'https://www.youtube.com/@ConSidera_astro',
      descripcionCorta: 'Guías visuales del cielo del mes, consejos de equipo y sesiones comentadas.',
      etiquetaBoton: 'Ver canal de YouTube',
    },
    {
      id: 'instagram',
      nombre: 'Instagram',
      handle: '@ConSidera_astro',
      url: 'https://www.instagram.com/ConSidera_astro/',
      descripcionCorta: 'Efemérides rápidas, capturas nocturnas y apuntes breves para tus salidas.',
      etiquetaBoton: 'Seguir en Instagram',
    },
  ],
};

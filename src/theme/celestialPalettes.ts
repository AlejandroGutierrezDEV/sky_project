import type {
  CelestialThemePalette,
  TemaVisual,
  ThemeMode,
  ThemePalettes,
} from '../types/astronomy';

export { isThemeMode, esTemaVisual } from '../types/astronomy';
export type { CelestialThemePalette, ThemeMode, ThemePalettes };

/**
 * Paletas centralizadas para la bóveda celeste 3D y el planisferio 2D.
 * - `dark`: preserva el acabado nocturno profundo actual.
 * - `light`: estilo carta celeste / blueprint técnico de alto contraste (WCAG AA).
 */
export const CELESTIAL_PALETTES: ThemePalettes = {
  dark: {
    background: '#04070f',
    domeSurface: '#0d1b38',
    domeOpacity: 0.62,
    gridPrimary: 'rgba(56, 189, 248, 0.24)',
    gridSecondary: 'rgba(99, 102, 241, 0.20)',
    horizonLine: '#38bdf8',
    labelText: 'rgba(226, 232, 240, 0.9)',
    labelHalo: 'rgba(4, 7, 15, 0.88)',
    starDefault: '#f8fafc',
    constellationLine: 'rgba(56, 189, 248, 0.4)',
    highlightAccent: '#38bdf8',
  },
  light: {
    background: '#e6eef8',
    domeSurface: '#dbeafe',
    domeOpacity: 0.8,
    gridPrimary: 'rgba(2, 132, 199, 0.34)',
    gridSecondary: 'rgba(29, 78, 216, 0.24)',
    horizonLine: '#0c4a6e',
    labelText: '#0f172a',
    labelHalo: '#f8fafc',
    starDefault: '#0f172a',
    constellationLine: 'rgba(29, 78, 216, 0.54)',
    highlightAccent: '#0284c7',
  },
};

/** Paleta específica para el modo de visión nocturna (Filtro Rojo estricto). */
export const PALETA_CELESTE_ROJO: CelestialThemePalette = {
  background: '#000000',
  domeSurface: '#180202',
  domeOpacity: 0.55,
  gridPrimary: 'rgba(220, 38, 38, 0.3)',
  gridSecondary: 'rgba(153, 27, 27, 0.28)',
  horizonLine: '#ef4444',
  labelText: '#ef4444',
  labelHalo: 'rgba(0, 0, 0, 0.92)',
  starDefault: '#ef4444',
  constellationLine: 'rgba(239, 68, 68, 0.42)',
  highlightAccent: '#ef4444',
};

/** Convierte el tema visual de la aplicación al modo binario base cuando aplica. */
export function mapearTemaAMode(tema: TemaVisual): ThemeMode {
  return tema === 'claro' ? 'light' : 'dark';
}

/** Devuelve la paleta celeste activa para cualquiera de los 3 temas visuales. */
export function obtenerPaletaCeleste(tema: TemaVisual): CelestialThemePalette {
  if (tema === 'rojo') return PALETA_CELESTE_ROJO;
  if (tema === 'claro') return CELESTIAL_PALETTES.light;
  return CELESTIAL_PALETTES.dark;
}

import { IDENTIDAD_MARCA } from '../../data/marca';
import type { PropsEmblemaMarca } from '../../types/astronomy';

/**
 * Emblema vectorial minimalista de ConSidera Astro.
 * Utiliza exclusivamente `currentColor` para integrarse en los temas Oscuro, Claro
 * y Filtro Rojo sin introducir colores fijos fuera del sistema de tokens.
 */
export function EmblemaMarca({
  tamanoPx = 26,
  className = '',
  decorativo = true,
}: Readonly<PropsEmblemaMarca>) {
  return (
    <svg
      width={tamanoPx}
      height={tamanoPx}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      aria-hidden={decorativo ? true : undefined}
      role={decorativo ? undefined : 'img'}
      aria-label={decorativo ? undefined : IDENTIDAD_MARCA.nombreVisible}
      className={`shrink-0 ${className}`.trim()}
    >
      <circle cx="16" cy="16" r="10.5" strokeWidth="1.15" strokeOpacity="0.34" />
      <ellipse
        cx="16"
        cy="16"
        rx="13"
        ry="5.2"
        strokeWidth="1.75"
        strokeOpacity="0.88"
        transform="rotate(-26 16 16)"
      />
      <path
        d="M16 4.5L17.6 14.4L27.5 16L17.6 17.6L16 27.5L14.4 17.6L4.5 16L14.4 14.4Z"
        fill="currentColor"
        stroke="none"
      />
      <circle cx="25.6" cy="10.4" r="1.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

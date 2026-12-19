interface CargadorDiferidoProps {
  /** Texto breve accesible que describe el módulo en carga */
  etiqueta?: string;
  /** Cuando es `true`, se muestra como superposición modal centrada */
  modal?: boolean;
}

/**
 * Fallback minimalista para límites `<Suspense>` de vistas y modales diferidos.
 * Usa exclusivamente tokens CSS por tema (`oscuro`, `claro`, `rojo`) y respeta
 * `prefers-reduced-motion: reduce`.
 */
export function CargadorDiferido({
  etiqueta = 'Cargando instrumento…',
  modal = false,
}: Readonly<CargadorDiferidoProps>) {
  const contenido = (
    <div
      role="status"
      aria-live="polite"
      className="panel-observatorio borde-fino rounded-2xl px-4 py-3 inline-flex items-center gap-2.5 text-xs font-mono text-[var(--texto-secundario)]"
    >
      <span
        aria-hidden="true"
        className="w-3.5 h-3.5 rounded-full border-2 border-[var(--borde-sutil)] border-t-[var(--acento-principal)] animate-spin motion-reduce:animate-none shrink-0"
      />
      <span>{etiqueta}</span>
    </div>
  );

  if (modal) {
    return (
      <div className="no-imprimir fixed inset-0 z-[60] grid place-items-center p-4 bg-black/70">
        {contenido}
      </div>
    );
  }

  return <div className="flex-1 min-h-36 grid place-items-center p-4">{contenido}</div>;
}

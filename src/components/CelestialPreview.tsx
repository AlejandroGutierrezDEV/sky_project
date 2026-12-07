import {
  useEffect,
  useId,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Focus, RotateCcw } from 'lucide-react';
import type { TemaVisual } from '../types/astronomy';
import type { CelestialCategory, CelestialVisualSpec } from '../types/celestialDetails';

interface CelestialPreviewProps {
  visual: CelestialVisualSpec;
  category?: CelestialCategory;
  tema: TemaVisual;
  className?: string;
}

type NivelAumento = 1 | 2 | 3;

interface DesplazamientoVisor {
  x: number;
  y: number;
}

const NIVELES_AUMENTO: readonly NivelAumento[] = [1, 2, 3];
export const ID_FILTRO_ROJO_ASTRONOMICO = 'filtro-rojo-astronomico';
export const MATRIZ_FILTRO_ROJO = '0.95 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0';

function acotarValor(valor: number, minimo: number, maximo: number): number {
  return Math.max(minimo, Math.min(maximo, valor));
}

function calcularLimitesDesplazamiento(
  aumento: NivelAumento,
  anchoContenedor: number,
  altoContenedor: number
): DesplazamientoVisor {
  if (aumento <= 1) return { x: 0, y: 0 };
  return {
    x: ((aumento - 1) * anchoContenedor) / 2,
    y: ((aumento - 1) * altoContenedor) / 2,
  };
}

const ESTRELLAS_FONDO = [
  { x: 18, y: 24, r: 1.1, o: 0.55 },
  { x: 46, y: 18, r: 0.9, o: 0.45 },
  { x: 84, y: 28, r: 1.2, o: 0.6 },
  { x: 142, y: 19, r: 0.8, o: 0.4 },
  { x: 186, y: 31, r: 1.3, o: 0.65 },
  { x: 214, y: 20, r: 0.9, o: 0.45 },
  { x: 24, y: 88, r: 0.8, o: 0.4 },
  { x: 218, y: 74, r: 1.1, o: 0.5 },
  { x: 31, y: 152, r: 1.2, o: 0.55 },
  { x: 206, y: 158, r: 0.9, o: 0.45 },
  { x: 42, y: 204, r: 1.0, o: 0.5 },
  { x: 192, y: 212, r: 1.3, o: 0.6 },
  { x: 118, y: 222, r: 0.9, o: 0.4 },
  { x: 158, y: 196, r: 0.8, o: 0.35 },
] as const;

const PUNTOS_CUMULO = [
  { x: 120, y: 120, r: 3.1, o: 1 },
  { x: 112, y: 114, r: 2.2, o: 0.92 },
  { x: 130, y: 112, r: 2.0, o: 0.9 },
  { x: 125, y: 131, r: 2.3, o: 0.88 },
  { x: 105, y: 128, r: 1.9, o: 0.85 },
  { x: 138, y: 126, r: 1.8, o: 0.82 },
  { x: 118, y: 98, r: 2.1, o: 0.85 },
  { x: 96, y: 108, r: 1.6, o: 0.72 },
  { x: 145, y: 104, r: 1.7, o: 0.74 },
  { x: 134, y: 144, r: 1.6, o: 0.7 },
  { x: 102, y: 145, r: 1.5, o: 0.68 },
  { x: 86, y: 124, r: 1.4, o: 0.62 },
  { x: 154, y: 122, r: 1.5, o: 0.64 },
  { x: 116, y: 156, r: 1.4, o: 0.58 },
  { x: 128, y: 86, r: 1.4, o: 0.6 },
  { x: 94, y: 92, r: 1.2, o: 0.52 },
  { x: 150, y: 146, r: 1.3, o: 0.52 },
  { x: 78, y: 104, r: 1.1, o: 0.44 },
  { x: 164, y: 106, r: 1.1, o: 0.44 },
  { x: 84, y: 148, r: 1.0, o: 0.4 },
] as const;

function resolverColorTema(color: string, tema: TemaVisual, fallbackRojo: string): string {
  return tema === 'rojo' ? fallbackRojo : color;
}

interface ImagenConFallbackProps {
  imageUrl: string;
  altText: string;
  tema: TemaVisual;
  fallback: ReactNode;
  onCambioEstado?: (estado: 'loading' | 'loaded' | 'error') => void;
}

function ImagenConFallback({
  imageUrl,
  altText,
  tema,
  fallback,
  onCambioEstado,
}: Readonly<ImagenConFallbackProps>) {
  const [estado, setEstado] = useState<'loading' | 'loaded' | 'error'>('loading');
  const imagenRef = useRef<HTMLImageElement | null>(null);

  const actualizarEstado = (nuevoEstado: 'loaded' | 'error') => {
    setEstado(nuevoEstado);
    onCambioEstado?.(nuevoEstado);
  };

  useEffect(() => {
    if (estado !== 'loading') return;
    const img = imagenRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      const frameId = window.requestAnimationFrame(() => {
        setEstado('loaded');
        onCambioEstado?.('loaded');
      });
      return () => {
        window.cancelAnimationFrame(frameId);
      };
    }
    return undefined;
  }, [estado, imageUrl, onCambioEstado]);

  if (estado === 'error') {
    return <>{fallback}</>;
  }

  const estiloFiltroRojo =
    tema === 'rojo' ? { filter: `url(#${ID_FILTRO_ROJO_ASTRONOMICO})` } : undefined;

  return (
    <div
      data-contenedor-imagen="true"
      style={estiloFiltroRojo}
      className="relative w-full h-full flex items-center justify-center overflow-hidden bg-black"
    >
      {estado === 'loading' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-75 animate-pulse motion-reduce:animate-none"
        >
          {fallback}
        </div>
      )}
      <img
        ref={imagenRef}
        src={imageUrl}
        alt={altText}
        draggable={false}
        decoding="async"
        onLoad={() => actualizarEstado('loaded')}
        onError={() => actualizarEstado('error')}
        style={estiloFiltroRojo}
        className={`relative w-full h-full object-contain bg-black select-none transition-opacity duration-300 motion-reduce:transition-none ${
          estado === 'loaded' ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

function prefiereMovimientoReducido(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Renderizador visual ligero en gran formato para la columna izquierda
 * de la Ficha Técnica Desplegable (planetas, constelaciones, galaxias, estrellas e imágenes).
 * Reinicia automáticamente el aumento, encuadre y auto-enfoque al cambiar de astro.
 */
export function CelestialPreview(props: Readonly<CelestialPreviewProps>) {
  const claveAstro = `${props.visual.imageUrl ?? ''}|${props.visual.altText}`;
  return <CelestialPreviewInterno key={claveAstro} {...props} />;
}

function CelestialPreviewInterno({
  visual,
  category,
  tema,
  className = '',
}: Readonly<CelestialPreviewProps>) {
  const uid = useId();
  const visorRef = useRef<HTMLDivElement | null>(null);
  const estadoArrastreRef = useRef<{
    activo: boolean;
    pointerId: number;
    inicioX: number;
    inicioY: number;
    baseX: number;
    baseY: number;
  } | null>(null);

  const [nivelAumento, setNivelAumento] = useState<NivelAumento>(1);
  const [desplazamiento, setDesplazamiento] = useState<DesplazamientoVisor>({ x: 0, y: 0 });
  const [arrastrando, setArrastrando] = useState(false);
  const [imagenConError, setImagenConError] = useState(false);
  const [enfoqueNitido, setEnfoqueNitido] = useState<boolean>(prefiereMovimientoReducido);

  useEffect(() => {
    if (enfoqueNitido) return;
    const frameId = window.requestAnimationFrame(() => {
      setEnfoqueNitido(true);
    });
    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [enfoqueNitido]);

  const esRojo = tema === 'rojo';
  const esClaro = tema === 'claro';

  const tieneFotografia = visual.kind === 'image' && Boolean(visual.imageUrl);
  const mostrarCreditoFoto =
    tieneFotografia && !imagenConError && Boolean(visual.imageCredit?.trim());

  const cambiarNivelAumento = (nuevoNivel: NivelAumento) => {
    setNivelAumento(nuevoNivel);
    if (nuevoNivel === 1) {
      setDesplazamiento({ x: 0, y: 0 });
      return;
    }
    const rect = visorRef.current?.getBoundingClientRect();
    const ancho = rect && rect.width > 0 ? rect.width : 272;
    const alto = rect && rect.height > 0 ? rect.height : 272;
    const limites = calcularLimitesDesplazamiento(nuevoNivel, ancho, alto);
    setDesplazamiento((prev) => ({
      x: acotarValor(prev.x, -limites.x, limites.x),
      y: acotarValor(prev.y, -limites.y, limites.y),
    }));
  };

  const restablecerEncuadre = () => {
    setNivelAumento(1);
    setDesplazamiento({ x: 0, y: 0 });
  };

  const alternarEnfoqueRapido = () => {
    cambiarNivelAumento(nivelAumento === 1 ? 2 : 1);
  };

  const manejarPointerDown = (evento: ReactPointerEvent<HTMLDivElement>) => {
    if (nivelAumento <= 1 || !evento.isPrimary) return;
    if (evento.pointerType === 'mouse' && evento.button !== 0) return;

    estadoArrastreRef.current = {
      activo: true,
      pointerId: evento.pointerId,
      inicioX: evento.clientX,
      inicioY: evento.clientY,
      baseX: desplazamiento.x,
      baseY: desplazamiento.y,
    };
    setArrastrando(true);
    if (typeof evento.currentTarget.setPointerCapture === 'function') {
      try {
        evento.currentTarget.setPointerCapture(evento.pointerId);
      } catch {
        // Algunos entornos sintéticos no admiten captura de puntero
      }
    }
  };

  const manejarPointerMove = (evento: ReactPointerEvent<HTMLDivElement>) => {
    const arrastre = estadoArrastreRef.current;
    if (!arrastre || !arrastre.activo || arrastre.pointerId !== evento.pointerId) return;

    const rect = visorRef.current?.getBoundingClientRect();
    const ancho = rect && rect.width > 0 ? rect.width : 272;
    const alto = rect && rect.height > 0 ? rect.height : 272;
    const limites = calcularLimitesDesplazamiento(nivelAumento, ancho, alto);

    const deltaX = evento.clientX - arrastre.inicioX;
    const deltaY = evento.clientY - arrastre.inicioY;

    setDesplazamiento({
      x: acotarValor(arrastre.baseX + deltaX, -limites.x, limites.x),
      y: acotarValor(arrastre.baseY + deltaY, -limites.y, limites.y),
    });
  };

  const finalizarArrastre = (evento: ReactPointerEvent<HTMLDivElement>) => {
    const arrastre = estadoArrastreRef.current;
    if (!arrastre || arrastre.pointerId !== evento.pointerId) return;
    estadoArrastreRef.current = null;
    setArrastrando(false);
    if (typeof evento.currentTarget.releasePointerCapture === 'function') {
      try {
        evento.currentTarget.releasePointerCapture(evento.pointerId);
      } catch {
        // Ignorar si ya fue liberado
      }
    }
  };

  const primario = resolverColorTema(visual.primaryColor, tema, '#ef4444');
  const secundario = resolverColorTema(
    visual.secondaryColor ?? visual.primaryColor,
    tema,
    '#7f1d1d'
  );

  // En modo claro, el diagrama de constelación usa estilo carta celeste/blueprint;
  // planetas, galaxias y estrellas se muestran en un visor astronómico oscuro de alto contraste.
  const esCartaClara = esClaro && visual.kind === 'constellation_diagram';

  const claseContenedor = esRojo
    ? 'bg-black border-red-800/80'
    : esCartaClara
      ? 'bg-sky-50 border-slate-300'
      : esClaro
        ? 'bg-slate-900 border-slate-300 shadow-inner'
        : 'bg-slate-950/90 border-cyan-400/20';

  const colorRejilla = esRojo
    ? 'rgba(220, 38, 38, 0.16)'
    : esCartaClara
      ? 'rgba(30, 58, 138, 0.14)'
      : 'rgba(148, 163, 184, 0.12)';

  const colorEstrellaFondo = esRojo
    ? '#dc2626'
    : esCartaClara
      ? '#64748b'
      : '#e2e8f0';

  const renderPlaneta = () => {
    const gradEsfera = `planet-sphere-${uid}`;
    const gradHalo = `planet-halo-${uid}`;
    const gradLimbo = `planet-limb-${uid}`;
    const clipEsfera = `planet-clip-${uid}`;
    const esLuna = category === 'moon';
    const tieneAnillos = Boolean(visual.hasRings);
    const radioPlaneta = tieneAnillos ? 46 : 58;
    const colorAnillo = esRojo ? '#dc2626' : primario;

    return (
      <svg
        viewBox="0 0 240 240"
        className="w-full h-full"
        role="img"
        aria-label={visual.altText}
      >
        <defs>
          <radialGradient id={gradHalo} cx="50%" cy="50%" r="50%">
            <stop offset="40%" stopColor={primario} stopOpacity={esRojo ? 0.24 : 0.3} />
            <stop offset="100%" stopColor={primario} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={gradEsfera} cx="34%" cy="32%" r="72%">
            <stop offset="0%" stopColor={esRojo ? '#f87171' : '#ffffff'} stopOpacity="0.95" />
            <stop offset="28%" stopColor={primario} />
            <stop offset="82%" stopColor={secundario} />
            <stop offset="100%" stopColor={esRojo ? '#1a0000' : '#020617'} />
          </radialGradient>
          <radialGradient id={gradLimbo} cx="62%" cy="62%" r="62%">
            <stop offset="55%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor={esRojo ? 'rgba(0,0,0,0.72)' : 'rgba(2,6,23,0.68)'} />
          </radialGradient>
          <clipPath id={clipEsfera}>
            <circle cx="120" cy="120" r={radioPlaneta} />
          </clipPath>
        </defs>

        {/* Fondo estrellado sutil */}
        {ESTRELLAS_FONDO.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill={colorEstrellaFondo}
            opacity={s.o}
          />
        ))}

        {/* Halo atmosférico */}
        <circle cx="120" cy="120" r={radioPlaneta + 38} fill={`url(#${gradHalo})`} />

        {/* Mitad trasera de anillos */}
        {tieneAnillos && (
          <g transform="rotate(-20 120 120)" opacity="0.72">
            <path
              d="M 28 120 A 92 26 0 0 1 212 120"
              fill="none"
              stroke={colorAnillo}
              strokeWidth="12"
              strokeOpacity="0.48"
            />
            <path
              d="M 42 120 A 78 21 0 0 1 198 120"
              fill="none"
              stroke={secundario}
              strokeWidth="4"
              strokeOpacity="0.65"
            />
          </g>
        )}

        {/* Esfera del astro */}
        <circle cx="120" cy="120" r={radioPlaneta} fill={`url(#${gradEsfera})`} />

        {/* Textura superficial estilizada (bandas atmosféricas o cráteres lunares) */}
        <g clipPath={`url(#${clipEsfera})`}>
          {esLuna ? (
            <g fill={esRojo ? '#450a0a' : '#334155'} opacity="0.28">
              <ellipse cx="104" cy="102" rx="18" ry="13" transform="rotate(-14 104 102)" />
              <ellipse cx="136" cy="112" rx="14" ry="19" transform="rotate(10 136 112)" />
              <ellipse cx="114" cy="138" rx="20" ry="11" transform="rotate(6 114 138)" />
              <circle cx="144" cy="142" r="8" />
              <circle cx="94" cy="134" r="7" />
              <circle cx="126" cy="88" r="6" />
            </g>
          ) : (
            <g opacity="0.22">
              <ellipse cx="120" cy="96" rx="68" ry="8" fill={secundario} />
              <ellipse
                cx="120"
                cy="116"
                rx="70"
                ry="10"
                fill={esRojo ? '#ef4444' : '#ffffff'}
                opacity={esRojo ? '0.45' : '0.55'}
              />
              <ellipse cx="120" cy="136" rx="68" ry="9" fill={secundario} />
              <ellipse cx="120" cy="154" rx="60" ry="7" fill={secundario} />
            </g>
          )}
          <circle cx="120" cy="120" r={radioPlaneta} fill={`url(#${gradLimbo})`} />
        </g>

        {/* Mitad delantera de anillos */}
        {tieneAnillos && (
          <g transform="rotate(-20 120 120)">
            <path
              d="M 28 120 A 92 26 0 0 0 212 120"
              fill="none"
              stroke={colorAnillo}
              strokeWidth="12"
              strokeOpacity="0.72"
            />
            {/* División sutil tipo Cassini */}
            <path
              d="M 38 120 A 82 22.5 0 0 0 202 120"
              fill="none"
              stroke={esRojo ? '#000000' : '#020617'}
              strokeWidth="1.6"
              strokeOpacity="0.65"
            />
            <path
              d="M 46 120 A 74 19.5 0 0 0 194 120"
              fill="none"
              stroke={secundario}
              strokeWidth="5"
              strokeOpacity="0.75"
            />
          </g>
        )}
      </svg>
    );
  };

  const renderConstelacion = () => {
    const puntos = visual.diagramPoints ?? [];
    const aristas = visual.diagramEdges ?? [];
    const padding = 24;
    const area = 240 - padding * 2;
    const colorLinea = esRojo
      ? 'rgba(239, 68, 68, 0.72)'
      : esCartaClara
        ? 'rgba(29, 78, 216, 0.75)'
        : 'rgba(56, 189, 248, 0.72)';
    const colorEstrella = esRojo ? '#ef4444' : esCartaClara ? '#0f172a' : '#f8fafc';
    const colorHaloEstrella = esRojo ? '#dc2626' : esCartaClara ? '#1d4ed8' : primario;

    return (
      <svg
        viewBox="0 0 240 240"
        className="w-full h-full"
        role="img"
        aria-label={visual.altText}
      >
        {/* Rejilla de carta celeste */}
        <g stroke={colorRejilla} strokeWidth="0.9">
          <line x1="60" y1="12" x2="60" y2="228" strokeDasharray="3 4" />
          <line x1="120" y1="12" x2="120" y2="228" strokeDasharray="3 4" />
          <line x1="180" y1="12" x2="180" y2="228" strokeDasharray="3 4" />
          <line x1="12" y1="60" x2="228" y2="60" strokeDasharray="3 4" />
          <line x1="12" y1="120" x2="228" y2="120" strokeDasharray="3 4" />
          <line x1="12" y1="180" x2="228" y2="180" strokeDasharray="3 4" />
        </g>

        {/* Estrellas tenues de fondo */}
        {ESTRELLAS_FONDO.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r * 0.85}
            fill={colorEstrellaFondo}
            opacity={esCartaClara ? s.o * 0.45 : s.o * 0.55}
          />
        ))}

        {/* Líneas del asterismo */}
        <g stroke={colorLinea} strokeWidth="1.9" strokeLinecap="round">
          {aristas.map(([a, b], idx) => {
            const p1 = puntos[a];
            const p2 = puntos[b];
            if (!p1 || !p2) return null;
            return (
              <line
                key={idx}
                x1={padding + p1.x * area}
                y1={padding + p1.y * area}
                x2={padding + p2.x * area}
                y2={padding + p2.y * area}
              />
            );
          })}
        </g>

        {/* Estrellas integrantes escaladas por magnitud */}
        {puntos.map((p, idx) => {
          const cx = padding + p.x * area;
          const cy = padding + p.y * area;
          const mag = typeof p.magnitude === 'number' && Number.isFinite(p.magnitude) ? p.magnitude : 3.0;
          const radio = Math.max(2.2, Math.min(5.2, 4.6 - mag * 0.55));
          const esBrillante = mag <= 1.6;

          return (
            <g key={idx}>
              <circle
                cx={cx}
                cy={cy}
                r={radio * 2.5}
                fill={colorHaloEstrella}
                opacity={esBrillante ? 0.24 : 0.14}
              />
              {esBrillante && (
                <g stroke={colorEstrella} strokeWidth="0.9" opacity="0.75">
                  <line x1={cx - radio * 2.2} y1={cy} x2={cx + radio * 2.2} y2={cy} />
                  <line x1={cx} y1={cy - radio * 2.2} x2={cx} y2={cy + radio * 2.2} />
                </g>
              )}
              <circle cx={cx} cy={cy} r={radio} fill={colorEstrella} />
            </g>
          );
        })}
      </svg>
    );
  };

  const renderGalaxia = () => {
    const gradNucleo = `galaxy-core-${uid}`;
    const gradDisco = `galaxy-disk-${uid}`;
    const esNebulosa = category === 'deep_sky';

    return (
      <svg
        viewBox="0 0 240 240"
        className="w-full h-full"
        role="img"
        aria-label={visual.altText}
      >
        <defs>
          <radialGradient id={gradNucleo} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={esRojo ? '#fca5a5' : '#ffffff'} stopOpacity="0.96" />
            <stop offset="32%" stopColor={primario} stopOpacity="0.82" />
            <stop offset="72%" stopColor={secundario} stopOpacity="0.28" />
            <stop offset="100%" stopColor={secundario} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={gradDisco} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={primario} stopOpacity="0.52" />
            <stop offset="60%" stopColor={secundario} stopOpacity="0.22" />
            <stop offset="100%" stopColor={secundario} stopOpacity="0" />
          </radialGradient>
        </defs>

        {ESTRELLAS_FONDO.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill={colorEstrellaFondo}
            opacity={s.o}
          />
        ))}

        {esNebulosa ? (
          <g>
            <ellipse
              cx="112"
              cy="122"
              rx="76"
              ry="52"
              transform="rotate(-18 112 122)"
              fill={`url(#${gradDisco})`}
            />
            <ellipse
              cx="134"
              cy="114"
              rx="64"
              ry="42"
              transform="rotate(24 134 114)"
              fill={`url(#${gradNucleo})`}
              opacity="0.72"
            />
            <path
              d="M 54 138 Q 108 78 184 98"
              fill="none"
              stroke={primario}
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.45"
            />
            <path
              d="M 68 158 Q 126 146 178 112"
              fill="none"
              stroke={secundario}
              strokeWidth="3.5"
              strokeLinecap="round"
              opacity="0.4"
            />
            <circle cx="120" cy="118" r="2.8" fill={esRojo ? '#fca5a5' : '#ffffff'} />
            <circle cx="111" cy="124" r="2.0" fill={esRojo ? '#f87171' : '#e0f2fe'} />
            <circle cx="128" cy="123" r="1.9" fill={esRojo ? '#f87171' : '#e0f2fe'} />
          </g>
        ) : (
          <g transform="rotate(-26 120 120)">
            <ellipse cx="120" cy="120" rx="92" ry="42" fill={`url(#${gradDisco})`} />
            <path
              d="M 120 120 C 148 94, 188 96, 198 118 C 186 144, 134 152, 86 142"
              fill="none"
              stroke={primario}
              strokeWidth="6.5"
              strokeLinecap="round"
              opacity="0.52"
            />
            <path
              d="M 120 120 C 92 146, 52 144, 42 122 C 54 96, 106 88, 154 98"
              fill="none"
              stroke={secundario}
              strokeWidth="6.5"
              strokeLinecap="round"
              opacity="0.48"
            />
            <ellipse cx="120" cy="120" rx="44" ry="26" fill={`url(#${gradNucleo})`} />
            <circle cx="120" cy="120" r="10" fill={esRojo ? '#fca5a5' : '#ffffff'} opacity="0.92" />
          </g>
        )}
      </svg>
    );
  };

  const renderEstrella = () => {
    const gradCorona = `star-corona-${uid}`;
    const esCumulo = category === 'deep_sky';

    return (
      <svg
        viewBox="0 0 240 240"
        className="w-full h-full"
        role="img"
        aria-label={visual.altText}
      >
        <defs>
          <radialGradient id={gradCorona} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={esRojo ? '#fca5a5' : '#ffffff'} stopOpacity="0.98" />
            <stop offset="22%" stopColor={primario} stopOpacity="0.82" />
            <stop offset="58%" stopColor={secundario} stopOpacity="0.25" />
            <stop offset="100%" stopColor={secundario} stopOpacity="0" />
          </radialGradient>
        </defs>

        {ESTRELLAS_FONDO.map((s, idx) => (
          <circle
            key={idx}
            cx={s.x}
            cy={s.y}
            r={s.r}
            fill={colorEstrellaFondo}
            opacity={s.o}
          />
        ))}

        {esCumulo ? (
          <g>
            <circle cx="120" cy="120" r="64" fill={`url(#${gradCorona})`} opacity="0.6" />
            {PUNTOS_CUMULO.map((p, idx) => (
              <g key={idx}>
                <circle cx={p.x} cy={p.y} r={p.r * 2.2} fill={primario} opacity={p.o * 0.22} />
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={p.r}
                  fill={esRojo ? '#ef4444' : idx % 3 === 0 ? '#ffffff' : primario}
                  opacity={p.o}
                />
              </g>
            ))}
          </g>
        ) : (
          <g>
            <circle
              cx="120"
              cy="120"
              r="78"
              fill="none"
              stroke={colorRejilla}
              strokeWidth="1"
              strokeDasharray="3 5"
            />
            <circle cx="120" cy="120" r="76" fill={`url(#${gradCorona})`} />

            {/* Picos de difracción ópticos */}
            <g stroke={primario} strokeLinecap="round" opacity="0.82">
              <line x1="42" y1="120" x2="198" y2="120" strokeWidth="1.6" />
              <line x1="120" y1="42" x2="120" y2="198" strokeWidth="1.6" />
              <line x1="76" y1="76" x2="164" y2="164" strokeWidth="0.95" opacity="0.55" />
              <line x1="164" y1="76" x2="76" y2="164" strokeWidth="0.95" opacity="0.55" />
            </g>

            <circle cx="120" cy="120" r="14" fill={esRojo ? '#fca5a5' : '#ffffff'} />
          </g>
        )}
      </svg>
    );
  };

  const renderFallbackVectorial = (): ReactNode => {
    if (visual.kind === 'planet_render') return renderPlaneta();
    if (visual.kind === 'constellation_diagram') return renderConstelacion();
    if (visual.kind === 'galaxy_render') return renderGalaxia();
    if (visual.kind === 'image') {
      if (category === 'planet' || category === 'moon' || visual.hasRings) {
        return renderPlaneta();
      }
      if (category === 'galaxy' || category === 'deep_sky') {
        return renderGalaxia();
      }
    }
    return renderEstrella();
  };

  const contenido: ReactNode =
    tieneFotografia && visual.imageUrl ? (
      <ImagenConFallback
        key={visual.imageUrl}
        imageUrl={visual.imageUrl}
        altText={visual.altText}
        tema={tema}
        fallback={renderFallbackVectorial()}
        onCambioEstado={(nuevoEstado) => setImagenConError(nuevoEstado === 'error')}
      />
    ) : (
      renderFallbackVectorial()
    );

  const encuadreModificado =
    nivelAumento > 1 || desplazamiento.x !== 0 || desplazamiento.y !== 0;

  const claseBarraControles = esRojo
    ? 'border-red-900/80 bg-black text-red-400'
    : esClaro
      ? 'border-slate-300 bg-white text-slate-800'
      : 'border-slate-800 bg-slate-900/80 text-slate-200';

  const claseBotonNivelActivo = esRojo
    ? 'border-red-500 bg-red-950/90 text-red-300'
    : esClaro
      ? 'border-sky-700 bg-sky-700 text-white'
      : 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200';

  const claseBotonNivelInactivo = esRojo
    ? 'border-red-900/70 bg-black text-red-500 hover:bg-red-950/60'
    : esClaro
      ? 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-200/70'
      : 'border-slate-700 bg-slate-950/70 text-slate-300 hover:bg-slate-800/80';

  const claseCredito = esRojo
    ? 'border-red-900/80 bg-black/85 text-red-400'
    : esClaro
      ? 'border-slate-700/60 bg-slate-950/75 text-slate-100'
      : 'border-slate-700/70 bg-slate-950/80 text-slate-200';

  const colorReticula = esRojo
    ? 'rgba(220, 38, 38, 0.34)'
    : esCartaClara
      ? 'rgba(30, 58, 138, 0.22)'
      : 'rgba(148, 163, 184, 0.24)';

  const cursorVisor =
    nivelAumento > 1
      ? arrastrando
        ? 'cursor-grabbing touch-none'
        : 'cursor-grab touch-none'
      : 'cursor-zoom-in';

  return (
    <div className={`w-full max-w-68 mx-auto space-y-2 ${className}`}>
      {/* Definición SVG del filtro monocromático rojo estricto para fotografías astronómicas */}
      {esRojo && (
        <svg
          aria-hidden="true"
          width="0"
          height="0"
          className="absolute w-0 h-0 overflow-hidden pointer-events-none"
        >
          <defs>
            <filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
            </filter>
          </defs>
        </svg>
      )}

      {/* Visor astronómico interactivo con enfoque y encuadre acotado */}
      <div
        ref={visorRef}
        onDoubleClick={alternarEnfoqueRapido}
        onPointerDown={manejarPointerDown}
        onPointerMove={manejarPointerMove}
        onPointerUp={finalizarArrastre}
        onPointerCancel={finalizarArrastre}
        data-aumento={`${nivelAumento}x`}
        className={`relative aspect-square w-full rounded-2xl border overflow-hidden select-none ${claseContenedor} ${cursorVisor}`}
      >
        <div
          style={{
            transform: `translate3d(${desplazamiento.x}px, ${desplazamiento.y}px, 0) scale(${nivelAumento})`,
          }}
          className={`w-full h-full will-change-transform ${
            arrastrando
              ? ''
              : 'transition-transform duration-300 ease-out motion-reduce:transition-none'
          }`}
        >
          <div
            data-enfoque-optico={enfoqueNitido ? 'nitido' : 'enfocando'}
            style={{
              filter: enfoqueNitido ? 'blur(0px)' : 'blur(3px)',
              transform: enfoqueNitido ? 'scale(1)' : 'scale(0.96)',
            }}
            className="w-full h-full transition-[filter,transform] duration-[350ms] ease-out motion-reduce:transition-none"
          >
            {contenido}
          </div>
        </div>

        {/* Anillo reticular sutil de instrumento óptico */}
        <svg
          aria-hidden="true"
          viewBox="0 0 240 240"
          className="pointer-events-none absolute inset-0 w-full h-full"
        >
          <circle
            cx="120"
            cy="120"
            r="106"
            fill="none"
            stroke={colorReticula}
            strokeWidth="0.9"
            strokeDasharray="4 5"
          />
          <g stroke={colorReticula} strokeWidth="1">
            <line x1="120" y1="8" x2="120" y2="18" />
            <line x1="120" y1="222" x2="120" y2="232" />
            <line x1="8" y1="120" x2="18" y2="120" />
            <line x1="222" y1="120" x2="232" y2="120" />
          </g>
        </svg>

        {/* Indicador óptico de aumento activo */}
        <span
          aria-live="polite"
          className={`pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-full border font-mono text-[10px] font-semibold backdrop-blur-xs ${claseCredito}`}
        >
          {nivelAumento}×
        </span>

        {/* Crédito institucional discreto cuando se muestra fotografía real */}
        {mostrarCreditoFoto && (
          <span
            className={`pointer-events-none absolute bottom-2 right-2 max-w-[80%] truncate px-2 py-0.5 rounded-md border text-[10px] leading-tight backdrop-blur-xs ${claseCredito}`}
            title={visual.imageCredit}
          >
            {visual.imageCredit}
          </span>
        )}
      </div>

      {/* Barra de control óptica compacta y accesible */}
      <div
        role="group"
        aria-label="Controles de enfoque y aumento óptico"
        className={`flex items-center justify-between gap-1.5 p-1.5 rounded-xl border ${claseBarraControles}`}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={alternarEnfoqueRapido}
            title={nivelAumento === 1 ? 'Enfocar (2×)' : 'Restablecer enfoque (1×)'}
            aria-label={
              nivelAumento === 1
                ? 'Enfocar astro a 2×'
                : 'Volver enfoque óptico a 1×'
            }
            className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg border cursor-pointer transition-colors motion-reduce:transition-none ${claseBotonNivelInactivo}`}
          >
            <Focus className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {NIVELES_AUMENTO.map((nivel) => {
            const activo = nivelAumento === nivel;
            return (
              <button
                key={nivel}
                type="button"
                aria-pressed={activo}
                aria-label={`Aumento ${nivel}×`}
                onClick={() => cambiarNivelAumento(nivel)}
                className={`min-h-11 sm:min-h-8 px-2.5 rounded-lg border font-mono text-xs font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${
                  activo ? claseBotonNivelActivo : claseBotonNivelInactivo
                }`}
              >
                {nivel}×
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={restablecerEncuadre}
          disabled={!encuadreModificado}
          title="Restablecer encuadre"
          aria-label="Restablecer encuadre y aumento"
          className={`min-h-11 min-w-11 sm:min-h-8 sm:min-w-8 inline-flex items-center justify-center rounded-lg border transition-colors motion-reduce:transition-none ${
            encuadreModificado
              ? `${claseBotonNivelInactivo} cursor-pointer`
              : 'border-transparent opacity-40 cursor-not-allowed'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

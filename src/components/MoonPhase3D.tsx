import { useId, useState } from 'react';
import { obtenerUrlFotografiaAstro } from '../data/celestialDetails';
import type { TemaVisual } from '../types/astronomy';
import {
  calcularRotacionHemisferioLunar,
  construirRutaIluminadaLunar,
  construirRutaSombraLunar,
  resolverAnguloFaseLunar,
} from '../utils/lunarCalculations';
import { ID_FILTRO_ROJO_ASTRONOMICO, MATRIZ_FILTRO_ROJO } from './CelestialPreview';

interface MoonPhase3DProps {
  iluminacion: number;
  faseLunar: string;
  anguloFase?: number;
  latitud?: number;
  tema: TemaVisual;
}

export function MoonPhase3D({
  iluminacion,
  faseLunar,
  anguloFase,
  latitud,
  tema,
}: Readonly<MoonPhase3DProps>) {
  const uid = useId();
  const clipId = `luna-clip-${uid}`;
  const gradLuzId = `luna-luz-${uid}`;
  const gradSombraId = `luna-sombra-${uid}`;
  const gradLimboId = `luna-limbo-${uid}`;
  const filtroTerminadorId = `luna-terminador-${uid}`;

  const [errorFoto, setErrorFoto] = useState(false);

  const urlFotoLuna = obtenerUrlFotografiaAstro('Moon');
  const mostrarFotografia = Boolean(urlFotoLuna) && !errorFoto;

  const angulo = resolverAnguloFaseLunar(iluminacion, faseLunar, anguloFase);
  const rotacionHemisferio = calcularRotacionHemisferioLunar(latitud);
  const rutaLuz = construirRutaIluminadaLunar(angulo, 50, 50, 40);
  const rutaSombra = construirRutaSombraLunar(angulo, 50, 50, 40, 100);

  const esRojo = tema === 'rojo';
  const esClaro = tema === 'claro';

  const haloClase = esRojo
    ? 'shadow-[0_0_24px_rgba(220,38,38,0.28)]'
    : esClaro
      ? 'shadow-[0_4px_18px_rgba(15,23,42,0.18)]'
      : 'shadow-[0_0_28px_rgba(148,163,184,0.28)]';

  // Opacidad calibrada para dejar entrever un sutil brillo ceniciento (earthshine) en la cara en sombra
  const colorSombraTerminador = esRojo ? 'rgba(0, 0, 0, 0.88)' : 'rgba(2, 6, 23, 0.86)';

  return (
    <div
      className={`relative shrink-0 w-16 h-16 rounded-full bg-black transition-transform duration-300 motion-reduce:transition-none hover:scale-105 motion-reduce:hover:scale-100 ${haloClase}`}
      title={`${faseLunar} · ${iluminacion}% iluminada`}
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full rounded-full"
        role="img"
        data-hemisferio={rotacionHemisferio === 180 ? 'sur' : 'norte'}
        data-rotacion={rotacionHemisferio}
        aria-label={`Esfera lunar en fase ${faseLunar} con ${iluminacion}% de iluminación`}
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="50" cy="50" r="40" />
          </clipPath>

          <filter id={filtroTerminadorId} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.6" />
          </filter>

          {esRojo && (
            <filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values={MATRIZ_FILTRO_ROJO} />
            </filter>
          )}

          <radialGradient id={gradSombraId} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor={esRojo ? '#1a0202' : '#1e293b'} />
            <stop offset="100%" stopColor={esRojo ? '#050000' : '#020617'} />
          </radialGradient>

          <radialGradient id={gradLuzId} cx="36%" cy="34%" r="68%">
            <stop offset="0%" stopColor={esRojo ? '#ef4444' : '#ffffff'} />
            <stop offset="55%" stopColor={esRojo ? '#b91c1c' : '#e2e8f0'} />
            <stop offset="100%" stopColor={esRojo ? '#7f1d1d' : '#94a3b8'} />
          </radialGradient>

          <radialGradient id={gradLimboId} cx="50%" cy="50%" r="50%">
            <stop offset="72%" stopColor="rgba(0,0,0,0)" />
            <stop offset="100%" stopColor={esRojo ? 'rgba(0,0,0,0.58)' : 'rgba(2,6,23,0.46)'} />
          </radialGradient>
        </defs>

        {/* Anillo atmosférico muy sutil */}
        <circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke={esRojo ? 'rgba(220,38,38,0.35)' : esClaro ? 'rgba(100,116,139,0.28)' : 'rgba(186,230,253,0.22)'}
          strokeWidth="1.5"
        />

        {/* Fondo negro absoluto del disco lunar (o gradiente de respaldo vectorial) */}
        <circle
          cx="50"
          cy="50"
          r="40"
          fill={mostrarFotografia ? '#000000' : `url(#${gradSombraId})`}
        />

        {/* Fotografía lunar real con terminador suave (o respaldo vectorial ante error) orientados según hemisferio */}
        <g clipPath={`url(#${clipId})`}>
          <g transform={rotacionHemisferio === 180 ? 'rotate(180 50 50)' : undefined}>
            {mostrarFotografia && urlFotoLuna ? (
              <>
                <image
                  href={urlFotoLuna}
                  x="10"
                  y="10"
                  width="80"
                  height="80"
                  preserveAspectRatio="xMidYMid slice"
                  filter={esRojo ? `url(#${ID_FILTRO_ROJO_ASTRONOMICO})` : undefined}
                  data-foto-luna={urlFotoLuna}
                  onError={() => setErrorFoto(true)}
                />

                {rutaSombra === 'completa' ? (
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill={colorSombraTerminador}
                    data-terminador-lunar="sombra"
                  />
                ) : (
                  rutaSombra && (
                    <path
                      d={rutaSombra}
                      fill={colorSombraTerminador}
                      filter={`url(#${filtroTerminadorId})`}
                      data-terminador-lunar="sombra"
                    />
                  )
                )}
              </>
            ) : (
              <g data-respaldo-vectorial="luna">
                {rutaLuz && <path d={rutaLuz} fill={`url(#${gradLuzId})`} />}

                {/* Mares y cráteres lunares sutiles */}
                <g opacity={esRojo ? 0.25 : 0.22} fill={esRojo ? '#450a0a' : '#475569'}>
                  <ellipse cx="40" cy="36" rx="11" ry="8" transform="rotate(-15 40 36)" />
                  <ellipse cx="58" cy="42" rx="9" ry="12" transform="rotate(12 58 42)" />
                  <ellipse cx="46" cy="58" rx="13" ry="7" transform="rotate(8 46 58)" />
                  <circle cx="64" cy="60" r="5" />
                  <circle cx="34" cy="54" r="4" />
                  <circle cx="53" cy="27" r="3.5" />
                </g>
              </g>
            )}
          </g>

          {/* Sombreado esférico en el limbo para efecto 3D */}
          <circle cx="50" cy="50" r="40" fill={`url(#${gradLimboId})`} />
        </g>
      </svg>
    </div>
  );
}

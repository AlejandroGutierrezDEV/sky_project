import type { CajaEtiquetaLienzo } from '../types/astronomy';

/**
 * Jerarquía determinista de prioridades para el etiquetado sobre el `<canvas>` de la Bóveda:
 * herramientas activas > astro seleccionado > planetas/Sol/Luna > estrellas mag < 1.5
 * > constelaciones > objetos Messier > estrellas secundarias.
 */
export const PRIORIDAD_ETIQUETA_LIENZO = {
  REGLA_ANGULAR: 110,
  ENCUADRE_ASTROFOTO: 105,
  SATELITE: 100,
  ASTRO_SELECCIONADO: 95,
  PLANETA_SOL_LUNA: 85,
  ESTRELLA_BRILLANTE: 70,
  CONSTELACION: 55,
  MESSIER: 40,
  ESTRELLA_SECUNDARIA: 25,
} as const;

/** Margen mínimo de separación entre cajas de etiquetas (px lógicos). */
export const PAD_COLISION_ETIQUETA_DEFECTO = 4;
export const MARGEN_BORDE_LIENZO_DEFECTO = 10;

export interface LimitesLienzoEtiquetas {
  ancho: number;
  alto: number;
}

export interface RectanguloObstaculoLienzo {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type CuadranteEtiquetaResuelta =
  | 'original'
  | 'arriba-derecha'
  | 'arriba-izquierda'
  | 'abajo-derecha'
  | 'abajo-izquierda';

export interface OpcionesResolucionEtiquetas {
  /** Margen de seguridad alrededor de cada caja (>= 3 recomendado; por defecto 4 px). */
  padPx?: number;
  /** Margen interior respecto a los bordes del lienzo (por defecto 10 px). */
  margenBordePx?: number;
  /** Cajas fijas ocupadas previamente (ej. marcador de observador o badges). */
  obstaculos?: readonly RectanguloObstaculoLienzo[];
  /** Habilita los 4 candidatos cardinales alternativos cuando la posición original colisiona. */
  permitirReubicacion?: boolean;
  /** Desplazamiento horizontal base para candidatos alternativos (px lógicos). */
  desplazamientoCandidatoPx?: number;
  /** Límite máximo opcional de etiquetas resueltas (sin límite cuando se omite). */
  maxEtiquetas?: number;
}

export interface EtiquetaResueltaLienzo extends CajaEtiquetaLienzo {
  xFinal: number;
  yFinal: number;
  alineacionFinal: CanvasTextAlign;
  caja: RectanguloObstaculoLienzo;
  cuadrante: CuadranteEtiquetaResuelta;
}

/**
 * Calcula la caja envolvente `[x1, y1, x2, y2]` de una etiqueta de texto sobre `<canvas>`
 * respetando su alineación horizontal y línea base vertical.
 */
export function calcularCajaBoundingEtiqueta(
  x: number,
  y: number,
  ancho: number,
  alto: number,
  alineacion: CanvasTextAlign,
  lineaBase: CanvasTextBaseline
): RectanguloObstaculoLienzo {
  const anchoSeguro = Math.max(0, Number.isFinite(ancho) ? ancho : 0);
  const altoSeguro = Math.max(0, Number.isFinite(alto) ? alto : 0);

  let x1: number;
  if (alineacion === 'center') {
    x1 = x - anchoSeguro / 2;
  } else if (alineacion === 'right' || alineacion === 'end') {
    x1 = x - anchoSeguro;
  } else {
    x1 = x;
  }
  const x2 = x1 + anchoSeguro;

  let y1: number;
  let y2: number;
  if (lineaBase === 'top' || lineaBase === 'hanging') {
    y1 = y;
    y2 = y + altoSeguro;
  } else if (lineaBase === 'middle') {
    y1 = y - altoSeguro / 2;
    y2 = y + altoSeguro / 2;
  } else {
    // alphabetic / bottom / ideographic
    y1 = y - altoSeguro;
    y2 = y + 2;
  }

  return { x1, y1, x2, y2 };
}

/**
 * Comprueba si dos rectángulos de etiqueta se solapan considerando un margen de seguridad `padPx`.
 */
export function cajasSeSolapan(
  a: Readonly<RectanguloObstaculoLienzo>,
  b: Readonly<RectanguloObstaculoLienzo>,
  padPx: number
): boolean {
  const padSeguro = Number.isFinite(padPx) && padPx > 0 ? padPx : 0;
  const separaX = a.x2 + padSeguro < b.x1 || a.x1 - padSeguro > b.x2;
  const separaY = a.y2 + padSeguro < b.y1 || a.y1 - padSeguro > b.y2;
  return !separaX && !separaY;
}

function estaDentroLimites(
  caja: Readonly<RectanguloObstaculoLienzo>,
  limites: Readonly<LimitesLienzoEtiquetas>,
  margenBordePx: number
): boolean {
  return (
    caja.x1 >= margenBordePx &&
    caja.x2 <= limites.ancho - margenBordePx &&
    caja.y1 >= margenBordePx &&
    caja.y2 <= limites.alto - margenBordePx
  );
}

function puntoDentroDeCaja(
  x: number,
  y: number,
  caja: Readonly<RectanguloObstaculoLienzo>
): boolean {
  return x >= caja.x1 && x <= caja.x2 && y >= caja.y1 && y <= caja.y2;
}

interface CandidatoPosicion {
  readonly cuadrante: CuadranteEtiquetaResuelta;
  readonly x: number;
  readonly y: number;
  readonly alineacion: CanvasTextAlign;
}

function generarCandidatosPosicion(
  etiqueta: Readonly<CajaEtiquetaLienzo>,
  padPx: number,
  permitirReubicacion: boolean,
  desplazamientoBasePx: number
): CandidatoPosicion[] {
  const candidatos: CandidatoPosicion[] = [
    {
      cuadrante: 'original',
      x: etiqueta.x,
      y: etiqueta.y,
      alineacion: etiqueta.alineacion,
    },
  ];

  if (!permitirReubicacion) {
    return candidatos;
  }

  const dx = Math.max(6, desplazamientoBasePx);
  const dy = Math.max(etiqueta.alto + padPx + 4, desplazamientoBasePx + 6);

  candidatos.push(
    {
      cuadrante: 'arriba-derecha',
      x: etiqueta.x + dx,
      y: etiqueta.y - dy,
      alineacion: 'left',
    },
    {
      cuadrante: 'arriba-izquierda',
      x: etiqueta.x - dx,
      y: etiqueta.y - dy,
      alineacion: 'right',
    },
    {
      cuadrante: 'abajo-derecha',
      x: etiqueta.x + dx,
      y: etiqueta.y + dy,
      alineacion: 'left',
    },
    {
      cuadrante: 'abajo-izquierda',
      x: etiqueta.x - dx,
      y: etiqueta.y + dy,
      alineacion: 'right',
    }
  );

  return candidatos;
}

/**
 * Resuelve de forma determinista las colisiones entre etiquetas candidatas sobre el lienzo:
 * 1. Ordena por `prioridad` descendente con desempate determinista por `id` y `texto` (sin parpadeos).
 * 2. Intenta colocar cada etiqueta en su posición original y, si colisiona con otra etiqueta ya
 *    colocada o con los bordes, evalúa 4 candidatos cardinales alternativos
 *    (`arriba-derecha`, `arriba-izquierda`, `abajo-derecha`, `abajo-izquierda`).
 * 3. Descarta limpiamente las etiquetas cuyo ancla cae dentro de un obstáculo fijo o que no hallan
 *    hueco libre respetando `padPx`.
 */
export function resolverColisionesEtiquetas(
  candidatas: readonly CajaEtiquetaLienzo[],
  limites: Readonly<LimitesLienzoEtiquetas>,
  opciones: Readonly<OpcionesResolucionEtiquetas> = {}
): EtiquetaResueltaLienzo[] {
  if (
    candidatas.length === 0 ||
    !Number.isFinite(limites.ancho) ||
    !Number.isFinite(limites.alto) ||
    limites.ancho <= 0 ||
    limites.alto <= 0
  ) {
    return [];
  }

  const padPx =
    typeof opciones.padPx === 'number' && Number.isFinite(opciones.padPx)
      ? Math.max(0, opciones.padPx)
      : PAD_COLISION_ETIQUETA_DEFECTO;
  const margenBordePx =
    typeof opciones.margenBordePx === 'number' && Number.isFinite(opciones.margenBordePx)
      ? Math.max(0, opciones.margenBordePx)
      : MARGEN_BORDE_LIENZO_DEFECTO;
  const permitirReubicacion = opciones.permitirReubicacion ?? true;
  const desplazamientoBasePx =
    typeof opciones.desplazamientoCandidatoPx === 'number' &&
    Number.isFinite(opciones.desplazamientoCandidatoPx) &&
    opciones.desplazamientoCandidatoPx > 0
      ? opciones.desplazamientoCandidatoPx
      : 8;
  const maxEtiquetas =
    typeof opciones.maxEtiquetas === 'number' &&
    Number.isFinite(opciones.maxEtiquetas) &&
    opciones.maxEtiquetas >= 0
      ? Math.floor(opciones.maxEtiquetas)
      : Number.POSITIVE_INFINITY;

  const obstaculosFijos = opciones.obstaculos ?? [];
  const cajasOcupadas: RectanguloObstaculoLienzo[] = [...obstaculosFijos];

  const ordenadas = candidatas
    .map((etiqueta, indiceOriginal) => ({ etiqueta, indiceOriginal }))
    .filter(
      ({ etiqueta }) =>
        etiqueta.texto.length > 0 &&
        Number.isFinite(etiqueta.x) &&
        Number.isFinite(etiqueta.y) &&
        Number.isFinite(etiqueta.ancho) &&
        Number.isFinite(etiqueta.alto) &&
        etiqueta.ancho > 0 &&
        etiqueta.alto > 0
    )
    .sort((a, b) => {
      const diffPrioridad = b.etiqueta.prioridad - a.etiqueta.prioridad;
      if (diffPrioridad !== 0) return diffPrioridad;
      const diffId = a.etiqueta.id.localeCompare(b.etiqueta.id);
      if (diffId !== 0) return diffId;
      const diffTexto = a.etiqueta.texto.localeCompare(b.etiqueta.texto);
      if (diffTexto !== 0) return diffTexto;
      return a.indiceOriginal - b.indiceOriginal;
    });

  const resueltas: EtiquetaResueltaLienzo[] = [];

  for (const { etiqueta } of ordenadas) {
    if (resueltas.length >= maxEtiquetas) {
      break;
    }
    const anclaBloqueadaPorObstaculo = obstaculosFijos.some((obs) =>
      puntoDentroDeCaja(etiqueta.x, etiqueta.y, obs)
    );
    if (anclaBloqueadaPorObstaculo) {
      continue;
    }

    const candidatos = generarCandidatosPosicion(
      etiqueta,
      padPx,
      permitirReubicacion,
      desplazamientoBasePx
    );

    for (const candidato of candidatos) {
      const caja = calcularCajaBoundingEtiqueta(
        candidato.x,
        candidato.y,
        etiqueta.ancho,
        etiqueta.alto,
        candidato.alineacion,
        etiqueta.lineaBase
      );

      if (!estaDentroLimites(caja, limites, margenBordePx)) {
        continue;
      }

      let colisiona = false;
      for (const ocupada of cajasOcupadas) {
        if (cajasSeSolapan(caja, ocupada, padPx)) {
          colisiona = true;
          break;
        }
      }

      if (!colisiona) {
        cajasOcupadas.push(caja);
        resueltas.push({
          ...etiqueta,
          xFinal: candidato.x,
          yFinal: candidato.y,
          alineacionFinal: candidato.alineacion,
          caja,
          cuadrante: candidato.cuadrante,
        });
        break;
      }
    }
  }

  return resueltas;
}

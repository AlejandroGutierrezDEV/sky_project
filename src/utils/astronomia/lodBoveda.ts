import type {
  DensidadBoveda,
  EstrellaMicroFondo,
  FactoresVisibilidadSolarBoveda,
  ParametrosMorfologiaDso,
  PerfilLodBoveda,
  TipoMorfologiaDso,
} from '../../types/astronomy';

export type {
  DensidadBoveda,
  EstrellaMicroFondo,
  FactoresVisibilidadSolarBoveda,
  ParametrosMorfologiaDso,
  PerfilLodBoveda,
  TipoMorfologiaDso,
};

/** Densidad predeterminada al abrir la bóveda: planetario limpio y despejado. */
export const DENSIDAD_BOVEDA_POR_DEFECTO: DensidadBoveda = 'limpia';

/** Clave única persistida en localStorage para el modo de densidad de la bóveda. */
export const CLAVE_DENSIDAD_BOVEDA_STORAGE = 'skyproject_densidad_boveda_v1';

/** Conteos adaptativos del micro-campo estelar ecuatorial de fondo. */
export const CONTEO_MICRO_CAMPO_ESCRITORIO = 360;
export const CONTEO_MICRO_CAMPO_MOVIL = 180;

const ZOOM_LOD_MIN = 1;
const ZOOM_LOD_MAX = 5;
const SEMILLA_MICRO_CAMPO_ESTELAR = 0x534b5932;
const MAX_ENTRADAS_CACHE_MICRO_CAMPO = 8;
const MAX_ESTRELLAS_MICRO_CAMPO = 600;
const RAD_A_DEG = 180 / Math.PI;

const cacheMicroCampoEstelar = new Map<number, readonly EstrellaMicroFondo[]>();

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

function redondear(valor: number, decimales = 3): number {
  const factor = Math.pow(10, decimales);
  return Math.round(valor * factor) / factor;
}

function interpolarLineal(inicio: number, fin: number, t: number): number {
  return inicio + (fin - inicio) * acotar(t, 0, 1);
}

/**
 * Valida y normaliza defensivamente cualquier valor de densidad de bóveda.
 * Cualquier entrada nula, desconocida o corrupta revierte a `'limpia'`.
 */
export function normalizarDensidadBoveda(valor: unknown): DensidadBoveda {
  if (valor === 'limpia' || valor === 'estandar' || valor === 'completa') {
    return valor;
  }
  return DENSIDAD_BOVEDA_POR_DEFECTO;
}

interface ConfiguracionBaseLod {
  readonly magInicioEscritorio: number;
  readonly magFinEscritorio: number;
  readonly magInicioMovil: number;
  readonly magFinMovil: number;
  readonly umbralAnillosZoom: number;
  readonly umbralGraduacionZoom: number;
  readonly opacidadConstInicio: number;
  readonly opacidadConstFin: number;
  readonly opacidadEtiqEstInicio: number;
  readonly opacidadEtiqEstFin: number;
  readonly opacidadEtiqConstInicio: number;
  readonly opacidadEtiqConstFin: number;
  readonly maxEtiqEstInicioEscritorio: number;
  readonly maxEtiqEstFinEscritorio: number;
  readonly maxEtiqEstInicioMovil: number;
  readonly maxEtiqEstFinMovil: number;
  readonly maxEtiqMessierInicioEscritorio: number;
  readonly maxEtiqMessierFinEscritorio: number;
  readonly maxEtiqMessierInicioMovil: number;
  readonly maxEtiqMessierFinMovil: number;
  readonly maxEtiqConstInicioEscritorio: number;
  readonly maxEtiqConstFinEscritorio: number;
  readonly maxEtiqConstInicioMovil: number;
  readonly maxEtiqConstFinMovil: number;
  readonly escalaMessierInicio: number;
  readonly escalaMessierFin: number;
}

const CONFIGURACIONES_LOD: Readonly<Record<DensidadBoveda, ConfiguracionBaseLod>> = {
  limpia: {
    magInicioEscritorio: 3.8,
    magFinEscritorio: 6.0,
    magInicioMovil: 3.6,
    magFinMovil: 5.6,
    umbralAnillosZoom: 1.6,
    umbralGraduacionZoom: 2.2,
    opacidadConstInicio: 0.24,
    opacidadConstFin: 0.56,
    opacidadEtiqEstInicio: 0.78,
    opacidadEtiqEstFin: 0.95,
    opacidadEtiqConstInicio: 0.56,
    opacidadEtiqConstFin: 0.86,
    maxEtiqEstInicioEscritorio: 8,
    maxEtiqEstFinEscritorio: 36,
    maxEtiqEstInicioMovil: 6,
    maxEtiqEstFinMovil: 24,
    maxEtiqMessierInicioEscritorio: 6,
    maxEtiqMessierFinEscritorio: 36,
    maxEtiqMessierInicioMovil: 4,
    maxEtiqMessierFinMovil: 24,
    maxEtiqConstInicioEscritorio: 10,
    maxEtiqConstFinEscritorio: 36,
    maxEtiqConstInicioMovil: 7,
    maxEtiqConstFinMovil: 24,
    escalaMessierInicio: 0.76,
    escalaMessierFin: 1.12,
  },
  estandar: {
    magInicioEscritorio: 4.6,
    magFinEscritorio: 6.3,
    magInicioMovil: 4.3,
    magFinMovil: 5.9,
    umbralAnillosZoom: 1.0,
    umbralGraduacionZoom: 1.35,
    opacidadConstInicio: 0.48,
    opacidadConstFin: 0.76,
    opacidadEtiqEstInicio: 0.86,
    opacidadEtiqEstFin: 0.98,
    opacidadEtiqConstInicio: 0.72,
    opacidadEtiqConstFin: 0.94,
    maxEtiqEstInicioEscritorio: 22,
    maxEtiqEstFinEscritorio: 64,
    maxEtiqEstInicioMovil: 16,
    maxEtiqEstFinMovil: 44,
    maxEtiqMessierInicioEscritorio: 22,
    maxEtiqMessierFinEscritorio: 68,
    maxEtiqMessierInicioMovil: 15,
    maxEtiqMessierFinMovil: 48,
    maxEtiqConstInicioEscritorio: 24,
    maxEtiqConstFinEscritorio: 60,
    maxEtiqConstInicioMovil: 18,
    maxEtiqConstFinMovil: 42,
    escalaMessierInicio: 0.95,
    escalaMessierFin: 1.22,
  },
  completa: {
    magInicioEscritorio: 5.4,
    magFinEscritorio: 6.6,
    magInicioMovil: 5.0,
    magFinMovil: 6.2,
    umbralAnillosZoom: 1.0,
    umbralGraduacionZoom: 1.0,
    opacidadConstInicio: 0.72,
    opacidadConstFin: 0.92,
    opacidadEtiqEstInicio: 0.94,
    opacidadEtiqEstFin: 1.0,
    opacidadEtiqConstInicio: 0.88,
    opacidadEtiqConstFin: 1.0,
    maxEtiqEstInicioEscritorio: 40,
    maxEtiqEstFinEscritorio: 96,
    maxEtiqEstInicioMovil: 28,
    maxEtiqEstFinMovil: 68,
    maxEtiqMessierInicioEscritorio: 44,
    maxEtiqMessierFinEscritorio: 110,
    maxEtiqMessierInicioMovil: 30,
    maxEtiqMessierFinMovil: 80,
    maxEtiqConstInicioEscritorio: 48,
    maxEtiqConstFinEscritorio: 88,
    maxEtiqConstInicioMovil: 34,
    maxEtiqConstFinMovil: 64,
    escalaMessierInicio: 1.08,
    escalaMessierFin: 1.3,
  },
};

/**
 * Calcula de forma pura y determinista el perfil progresivo de nivel de detalle (LOD)
 * para la bóveda celeste en función de la densidad elegida, el nivel de zoom (`[1, 5]`)
 * y si el entorno de renderizado es móvil/táctil.
 */
export function calcularPerfilLodBoveda(
  densidad: DensidadBoveda,
  zoomActual: number,
  esMovil: boolean
): PerfilLodBoveda {
  const densidadSegura = normalizarDensidadBoveda(densidad);
  const zoomSeguro = Number.isFinite(zoomActual)
    ? acotar(zoomActual, ZOOM_LOD_MIN, ZOOM_LOD_MAX)
    : ZOOM_LOD_MIN;
  const progresoZoom = (zoomSeguro - ZOOM_LOD_MIN) / (ZOOM_LOD_MAX - ZOOM_LOD_MIN);
  const cfg = CONFIGURACIONES_LOD[densidadSegura];

  const magnitudLimiteEstrellas = redondear(
    interpolarLineal(
      esMovil ? cfg.magInicioMovil : cfg.magInicioEscritorio,
      esMovil ? cfg.magFinMovil : cfg.magFinEscritorio,
      progresoZoom
    ),
    2
  );

  const opacidadConstelaciones = redondear(
    acotar(interpolarLineal(cfg.opacidadConstInicio, cfg.opacidadConstFin, progresoZoom), 0, 1),
    3
  );
  const opacidadEtiquetasEstrellas = redondear(
    acotar(interpolarLineal(cfg.opacidadEtiqEstInicio, cfg.opacidadEtiqEstFin, progresoZoom), 0, 1),
    3
  );
  const opacidadEtiquetasConstelaciones = redondear(
    acotar(
      interpolarLineal(cfg.opacidadEtiqConstInicio, cfg.opacidadEtiqConstFin, progresoZoom),
      0,
      1
    ),
    3
  );

  const maxEtiquetasEstrellas = Math.round(
    interpolarLineal(
      esMovil ? cfg.maxEtiqEstInicioMovil : cfg.maxEtiqEstInicioEscritorio,
      esMovil ? cfg.maxEtiqEstFinMovil : cfg.maxEtiqEstFinEscritorio,
      progresoZoom
    )
  );
  const maxEtiquetasMessier = Math.round(
    interpolarLineal(
      esMovil ? cfg.maxEtiqMessierInicioMovil : cfg.maxEtiqMessierInicioEscritorio,
      esMovil ? cfg.maxEtiqMessierFinMovil : cfg.maxEtiqMessierFinEscritorio,
      progresoZoom
    )
  );
  const maxEtiquetasConstelaciones = Math.round(
    interpolarLineal(
      esMovil ? cfg.maxEtiqConstInicioMovil : cfg.maxEtiqConstInicioEscritorio,
      esMovil ? cfg.maxEtiqConstFinMovil : cfg.maxEtiqConstFinEscritorio,
      progresoZoom
    )
  );

  const escalaDetalleMessier = redondear(
    acotar(
      interpolarLineal(cfg.escalaMessierInicio, cfg.escalaMessierFin, progresoZoom),
      0.6,
      1.3
    ),
    3
  );

  return {
    densidad: densidadSegura,
    zoomActual: redondear(zoomSeguro, 2),
    magnitudLimiteEstrellas,
    mostrarMicroCampoFondo: true,
    mostrarAnillosCenitales: zoomSeguro >= cfg.umbralAnillosZoom,
    mostrarGraduacionFinaAzimutal: zoomSeguro >= cfg.umbralGraduacionZoom,
    opacidadConstelaciones,
    opacidadEtiquetasEstrellas,
    opacidadEtiquetasConstelaciones,
    maxEtiquetasEstrellas,
    maxEtiquetasMessier,
    maxEtiquetasConstelaciones,
    escalaDetalleMessier,
  };
}

/** Generador Mulberry32 determinista (sin Math.random) para el micro-campo estelar. */
function crearPrngMulberry32(semilla: number): () => number {
  let estado = semilla >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Genera y cachea de forma determinista un micro-campo estelar de fondo en coordenadas
 * ecuatoriales `(raHoras, decGrados)` para que gire solidariamente con la esfera celeste.
 * Usa distribución isotrópica sobre la esfera, magnitudes plausibles `[4.2, 6.2]` e
 * índices de color `B−V` en `[-0.3, 1.8]`.
 */
export function generarMicroCampoEstelar(cantidad: number): readonly EstrellaMicroFondo[] {
  const cantidadSegura = Number.isFinite(cantidad)
    ? Math.max(0, Math.min(MAX_ESTRELLAS_MICRO_CAMPO, Math.floor(cantidad)))
    : 0;

  if (cantidadSegura === 0) {
    return [];
  }

  const cacheado = cacheMicroCampoEstelar.get(cantidadSegura);
  if (cacheado) {
    return cacheado;
  }

  const prng = crearPrngMulberry32(SEMILLA_MICRO_CAMPO_ESTELAR);
  const estrellas: EstrellaMicroFondo[] = [];

  for (let i = 0; i < cantidadSegura; i += 1) {
    // Distribución uniforme sobre la esfera unitaria (sin acumulación artificial en los polos)
    const uRa = prng();
    const uSinDec = prng() * 2 - 1;
    const uMag = prng();
    const uBv1 = prng();
    const uBv2 = prng();

    const raHoras = redondear(uRa * 24, 4) % 24;
    const decGrados = redondear(Math.asin(acotar(uSinDec, -1, 1)) * RAD_A_DEG, 4);
    // Ley de potencia física: hay más estrellas débiles (5.2..6.2) que intermedias (4.2..5.0)
    const magnitudAparente = redondear(acotar(4.2 + Math.pow(uMag, 0.58) * 2.0, 4.2, 6.2), 3);
    // Distribución triangular suave de índice B-V centrada en estrellas blanco-amarillas/naranjas
    const indiceColorBV = redondear(acotar(-0.3 + ((uBv1 + uBv2) * 0.5) * 2.1, -0.3, 1.8), 3);

    estrellas.push({
      raHoras,
      decGrados,
      magnitudAparente,
      indiceColorBV,
    });
  }

  if (cacheMicroCampoEstelar.size >= MAX_ENTRADAS_CACHE_MICRO_CAMPO) {
    const primeraClave = cacheMicroCampoEstelar.keys().next().value;
    if (typeof primeraClave === 'number') {
      cacheMicroCampoEstelar.delete(primeraClave);
    }
  }
  cacheMicroCampoEstelar.set(cantidadSegura, estrellas);
  return estrellas;
}

/** Libera la caché inmutable en memoria del micro-campo estelar. */
export function limpiarCacheMicroCampoEstelar(): void {
  cacheMicroCampoEstelar.clear();
}

function normalizarClaveTipoDso(valor: unknown): string {
  if (typeof valor !== 'string') return '';
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s_-]+/g, '');
}

/**
 * Clasifica el tipo real de catálogo (`messier110.ts` / `ngcIcCurado.ts` o texto libre)
 * en una de las 5 familias morfológicas renderizables sobre `<canvas>`.
 */
export function clasificarMorfologiaDso(tipoCrudo: unknown): TipoMorfologiaDso {
  const clave = normalizarClaveTipoDso(tipoCrudo);
  if (!clave) return 'generico';

  if (clave.includes('galaxia') || clave.includes('galaxy')) {
    return 'galaxia';
  }
  if (
    clave.includes('nebulosa') ||
    clave.includes('nebula') ||
    clave.includes('remanente') ||
    clave.includes('supernova') ||
    clave.includes('planetaria')
  ) {
    return 'nebulosa';
  }
  if (clave.includes('globular')) {
    return 'cumulo_globular';
  }
  if (clave.includes('abierto') || clave.includes('opencluster')) {
    return 'cumulo_abierto';
  }
  return 'generico';
}

function hashCadenaDeterminista(texto: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < texto.length; i += 1) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Calcula los parámetros geométricos y de opacidad deterministas para renderizar
 * la morfología sutil de un objeto de cielo profundo (DSO) sin aleatoriedad por fotograma.
 */
export function calcularParametrosMorfologiaDso(
  id: string,
  tipoCrudo: unknown,
  magnitud: number,
  escalaDetalle = 1,
  factorTrazo = 1
): ParametrosMorfologiaDso {
  const tipo = clasificarMorfologiaDso(tipoCrudo);
  const hash = hashCadenaDeterminista(id || tipo);
  const magSegura = Number.isFinite(magnitud) ? acotar(magnitud, 1, 13) : 8.5;
  const escalaSegura = Number.isFinite(escalaDetalle) ? acotar(escalaDetalle, 0.6, 1.3) : 1;
  const trazoSeguro = Number.isFinite(factorTrazo) && factorTrazo > 0 ? factorTrazo : 1;

  const factorBrillo = acotar((11.2 - magSegura) / 7.5, 0.25, 1);
  const radioBase = (3.1 + factorBrillo * 2.1) * escalaSegura * trazoSeguro;
  const anguloPosicionRad = redondear(((hash % 180) * Math.PI) / 180, 4);

  let elipticidad = 1;
  if (tipo === 'galaxia') {
    elipticidad = redondear(0.38 + ((hash >>> 8) % 34) / 100, 3);
  } else if (tipo === 'nebulosa') {
    elipticidad = redondear(0.68 + ((hash >>> 8) % 26) / 100, 3);
  }

  const opacidadBase =
    tipo === 'galaxia'
      ? 0.56
      : tipo === 'nebulosa'
        ? 0.52
        : tipo === 'cumulo_globular'
          ? 0.68
          : tipo === 'cumulo_abierto'
            ? 0.64
            : 0.58;

  return {
    tipo,
    radioPx: redondear(Math.max(2.4, radioBase), 3),
    anguloPosicionRad,
    elipticidad: acotar(elipticidad, 0.35, 1.0),
    opacidad: redondear(acotar(opacidadBase + factorBrillo * 0.26, 0, 1), 3),
  };
}

/**
 * Calcula los factores continuos de visibilidad solar/crepuscular de la bóveda celeste
 * a partir de la altitud solar en grados (sin depender de `Date.now()`):
 * - Noche astronómica (`Sol <= -18°`): todos los factores a `1`, `esDia = false`.
 * - Crepúsculo (`-18° < Sol < 0°`): transición suave y monótona.
 * - Día (`Sol > 0°`): `esDia = true`, `factorCieloProfundo = 0`, `factorHalosEstelares = 0`
 *   y `factorEstrellasDebiles` degradado hasta `0` en día brillante (`>= 6°`).
 */
export function calcularFactoresVisibilidadSolarBoveda(
  altitudSolGrados: number
): FactoresVisibilidadSolarBoveda {
  if (!Number.isFinite(altitudSolGrados)) {
    return {
      factorCieloProfundo: 1,
      factorEstrellasDebiles: 1,
      factorHalosEstelares: 1,
      esDia: false,
    };
  }

  const esDia = altitudSolGrados > 0;

  let factorCieloProfundo: number;
  if (altitudSolGrados <= -18) {
    factorCieloProfundo = 1;
  } else if (altitudSolGrados >= 0) {
    factorCieloProfundo = 0;
  } else {
    const progreso = acotar((altitudSolGrados + 18) / 18, 0, 1);
    factorCieloProfundo = redondear(acotar(Math.pow(1 - progreso, 1.75), 0, 1), 4);
  }

  let factorEstrellasDebiles: number;
  if (altitudSolGrados <= -12) {
    factorEstrellasDebiles = 1;
  } else if (altitudSolGrados >= 6) {
    factorEstrellasDebiles = 0;
  } else {
    const progreso = acotar((altitudSolGrados + 12) / 18, 0, 1);
    factorEstrellasDebiles = redondear(acotar(Math.pow(1 - progreso, 1.5), 0, 1), 4);
  }

  let factorHalosEstelares: number;
  if (altitudSolGrados <= -12) {
    factorHalosEstelares = 1;
  } else if (altitudSolGrados >= 0) {
    factorHalosEstelares = 0;
  } else {
    const progreso = acotar((altitudSolGrados + 12) / 12, 0, 1);
    factorHalosEstelares = redondear(acotar(Math.pow(1 - progreso, 1.4), 0, 1), 4);
  }

  return {
    factorCieloProfundo,
    factorEstrellasDebiles,
    factorHalosEstelares,
    esDia,
  };
}

/**
 * Calcula un factor de transmisión/contraste por extinción atmosférica cerca del horizonte:
 * - `alt <= 0°` (o `NaN`): devuelve `0.15` (fuerte atenuación por masa de aire).
 * - `0° < alt < 15°`: transición suave *smoothstep* (atenuación progresiva en `0°–12°` y cierre suave hasta `15°`).
 * - `alt >= 15°`: devuelve `1`.
 */
export function calcularFactorExtincionAtmosferica(altitudGrados: number): number {
  if (!Number.isFinite(altitudGrados) || altitudGrados <= 0) {
    return 0.15;
  }
  if (altitudGrados >= 15) {
    return 1;
  }

  // Smoothstep cúbico sobre [0°, 15°] con ligera curvatura para destacar la bruma en 0°–12°
  const u = acotar(altitudGrados / 15, 0, 1);
  const suavizado = u * u * (3 - 2 * u);
  const factor = 0.15 + 0.85 * Math.pow(suavizado, 0.88);
  return redondear(acotar(factor, 0.15, 1), 4);
}

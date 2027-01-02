import { CATALOGO_ESTRELLAS } from '../../data/estrellasMag4';
import { CATALOGO_MESSIER } from '../../data/messier110';
import { obtenerObjetoNgcIcPorId } from '../../data/ngcIcCurado';
import {
  CLAVE_CONFIGURACION_TELESCOPIO,
  CONFIGURACION_TELESCOPIO_POR_DEFECTO,
  DIAMETROS_SISTEMA_SOLAR_ARCMIN,
  PRESETS_TELESCOPIOS,
  RANGOS_TELESCOPIO,
  extraerEjeMayorArcmin,
} from '../../data/presetsTelescopio';
import type {
  AstroSeleccionado,
  ComparativaOcularResumen,
  ConfiguracionTelescopio,
  CuerpoCeleste,
  EvaluacionObservabilidadObjeto,
  FormaAstroVisor,
  MetricasOpticas,
  MultiplicadorBarlow,
  NivelDegradacionVisualOcular,
  ObjetivoReferenciaTelescopio,
  ObjetivoVisorOptico,
  ObjetoMessier,
  ObjetoNgcIcCurado,
  ParametrosVisibilidadOcularSimulada,
  ResultadoVisibilidadOcularSimulada,
  TipoObjetoMessier,
  TipoObjetoNgcIc,
} from '../../types/astronomy';
import {
  NELM_BASE_POR_BORTLE,
  calcularCalidadCielo,
  normalizarEscalaBortle,
} from './calidadCielo';
import { normalizarIdMessier } from './maratonMessier';
import { normalizarIdNgcIc } from './progresoNgcIc';

const DIAMETRO_ESTRELLA_ARCMIN = 0.05;
const DIAMETRO_MESSIER_FALLBACK_ARCMIN = 5;
export const RADIO_MINIMO_OBJETO_SVG_PX = 2.5;

const NOMBRES_CUERPOS_ES: Readonly<Record<string, string>> = {
  Sun: 'Sol',
  Moon: 'Luna',
  Mercury: 'Mercurio',
  Venus: 'Venus',
  Mars: 'Marte',
  Jupiter: 'Júpiter',
  Saturn: 'Saturno',
  Uranus: 'Urano',
  Neptune: 'Neptuno',
};

const ETIQUETA_TIPO_MESSIER: Readonly<Record<TipoObjetoMessier, string>> = {
  Galaxia: 'Galaxia',
  Nebulosa: 'Nebulosa',
  CumuloGlobular: 'Cúmulo globular',
  CumuloAbierto: 'Cúmulo abierto',
  RemanenteSupernova: 'Remanente de supernova',
  Asterismo: 'Asterismo',
};

const MAPA_MESSIER_POR_ID: ReadonlyMap<string, ObjetoMessier> = new Map(
  CATALOGO_MESSIER.map((obj) => [obj.id.toUpperCase(), obj])
);

const MAPA_ESTRELLAS_POR_ID = new Map(
  CATALOGO_ESTRELLAS.map((estrella) => [estrella.id.toUpperCase(), estrella])
);

function acotarRango(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor));
}

function estaEnRango(valor: unknown, min: number, max: number): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= min && valor <= max;
}

export function esMultiplicadorBarlowValido(valor: unknown): valor is MultiplicadorBarlow {
  return valor === 1 || valor === 2 || valor === 3;
}

/**
 * Type guard estricto para validar configuraciones ópticas desde localStorage o inputs externos.
 */
export function esConfiguracionTelescopioValida(
  valor: unknown
): valor is ConfiguracionTelescopio {
  if (typeof valor !== 'object' || valor === null) return false;
  const obj = valor as Record<string, unknown>;

  return (
    estaEnRango(
      obj.aperturaMm,
      RANGOS_TELESCOPIO.aperturaMm.min,
      RANGOS_TELESCOPIO.aperturaMm.max
    ) &&
    estaEnRango(
      obj.focalTuboMm,
      RANGOS_TELESCOPIO.focalTuboMm.min,
      RANGOS_TELESCOPIO.focalTuboMm.max
    ) &&
    estaEnRango(
      obj.focalOcularMm,
      RANGOS_TELESCOPIO.focalOcularMm.min,
      RANGOS_TELESCOPIO.focalOcularMm.max
    ) &&
    estaEnRango(
      obj.fovAparenteGrados,
      RANGOS_TELESCOPIO.fovAparenteGrados.min,
      RANGOS_TELESCOPIO.fovAparenteGrados.max
    ) &&
    esMultiplicadorBarlowValido(obj.barlow)
  );
}

/**
 * Normaliza y acota cualquier entrada desconocida a una ConfiguracionTelescopio segura.
 */
export function normalizarConfiguracionTelescopio(valor: unknown): ConfiguracionTelescopio {
  if (typeof valor !== 'object' || valor === null) {
    return { ...CONFIGURACION_TELESCOPIO_POR_DEFECTO };
  }
  const obj = valor as Record<string, unknown>;

  const aperturaMm =
    typeof obj.aperturaMm === 'number' && Number.isFinite(obj.aperturaMm)
      ? acotarRango(
          obj.aperturaMm,
          RANGOS_TELESCOPIO.aperturaMm.min,
          RANGOS_TELESCOPIO.aperturaMm.max
        )
      : CONFIGURACION_TELESCOPIO_POR_DEFECTO.aperturaMm;

  const focalTuboMm =
    typeof obj.focalTuboMm === 'number' && Number.isFinite(obj.focalTuboMm)
      ? acotarRango(
          obj.focalTuboMm,
          RANGOS_TELESCOPIO.focalTuboMm.min,
          RANGOS_TELESCOPIO.focalTuboMm.max
        )
      : CONFIGURACION_TELESCOPIO_POR_DEFECTO.focalTuboMm;

  const focalOcularMm =
    typeof obj.focalOcularMm === 'number' && Number.isFinite(obj.focalOcularMm)
      ? acotarRango(
          obj.focalOcularMm,
          RANGOS_TELESCOPIO.focalOcularMm.min,
          RANGOS_TELESCOPIO.focalOcularMm.max
        )
      : CONFIGURACION_TELESCOPIO_POR_DEFECTO.focalOcularMm;

  const fovAparenteGrados =
    typeof obj.fovAparenteGrados === 'number' && Number.isFinite(obj.fovAparenteGrados)
      ? acotarRango(
          obj.fovAparenteGrados,
          RANGOS_TELESCOPIO.fovAparenteGrados.min,
          RANGOS_TELESCOPIO.fovAparenteGrados.max
        )
      : CONFIGURACION_TELESCOPIO_POR_DEFECTO.fovAparenteGrados;

  const barlow: MultiplicadorBarlow = esMultiplicadorBarlowValido(obj.barlow)
    ? obj.barlow
    : CONFIGURACION_TELESCOPIO_POR_DEFECTO.barlow;

  return {
    aperturaMm,
    focalTuboMm,
    focalOcularMm,
    fovAparenteGrados,
    barlow,
  };
}

/**
 * Lee la configuración del telescopio guardada en localStorage de forma segura.
 */
export function leerConfiguracionTelescopioGuardada(): ConfiguracionTelescopio {
  try {
    const raw = localStorage.getItem(CLAVE_CONFIGURACION_TELESCOPIO);
    if (!raw) return { ...CONFIGURACION_TELESCOPIO_POR_DEFECTO };
    const parsed: unknown = JSON.parse(raw);
    if (esConfiguracionTelescopioValida(parsed)) {
      return parsed;
    }
    return normalizarConfiguracionTelescopio(parsed);
  } catch {
    return { ...CONFIGURACION_TELESCOPIO_POR_DEFECTO };
  }
}

type EscuchaConfiguracionTelescopio = (config: ConfiguracionTelescopio) => void;
const escuchasConfiguracionTelescopio = new Set<EscuchaConfiguracionTelescopio>();

/**
 * Suscribe un componente a restauraciones externas de la configuración óptica.
 */
export function suscribirConfiguracionTelescopio(
  escucha: EscuchaConfiguracionTelescopio
): () => void {
  escuchasConfiguracionTelescopio.add(escucha);
  return () => {
    escuchasConfiguracionTelescopio.delete(escucha);
  };
}

/**
 * Recarga la configuración óptica desde `localStorage` y notifica a los suscriptores activos.
 */
export function sincronizarConfiguracionTelescopioDesdeStorage(): ConfiguracionTelescopio {
  const actual = leerConfiguracionTelescopioGuardada();
  for (const escucha of escuchasConfiguracionTelescopio) {
    escucha(actual);
  }
  return actual;
}

/**
 * Persiste la configuración del telescopio en localStorage ignorando errores de cuota/modo privado.
 */
export function guardarConfiguracionTelescopio(config: ConfiguracionTelescopio): void {
  try {
    const segura = normalizarConfiguracionTelescopio(config);
    localStorage.setItem(CLAVE_CONFIGURACION_TELESCOPIO, JSON.stringify(segura));
  } catch {
    // Ignora fallos de escritura en navegación privada o cuota llena
  }
}

/**
 * Calcula todas las métricas ópticas del conjunto tubo + ocular + Barlow.
 */
export function calcularMetricasOpticas(config: ConfiguracionTelescopio): MetricasOpticas {
  const segura = normalizarConfiguracionTelescopio(config);
  const aumentos = (segura.focalTuboMm / segura.focalOcularMm) * segura.barlow;
  const aumentoMaximoUtil = 2 * segura.aperturaMm;
  const pupilaSalidaMm = segura.aperturaMm / aumentos;
  const campoRealGrados = segura.fovAparenteGrados / aumentos;
  const campoRealArcmin = campoRealGrados * 60;
  const relacionFocal = segura.focalTuboMm / segura.aperturaMm;
  const resolucionRayleighArcsec = 138 / segura.aperturaMm;
  const magnitudLimiteEquipo = 2 + 5 * Math.log10(segura.aperturaMm);
  const excedeLimiteOptico = aumentos > aumentoMaximoUtil;

  return {
    aumentos,
    aumentoMaximoUtil,
    pupilaSalidaMm,
    campoRealGrados,
    campoRealArcmin,
    relacionFocal,
    resolucionRayleighArcsec,
    magnitudLimiteEquipo,
    excedeLimiteOptico,
  };
}

export const PUPILA_SALIDA_MIN_RECOMENDADA_MM = 0.5;
export const PUPILA_SALIDA_MAX_RECOMENDADA_MM = 7;

const PUPILA_ADAPTADA_REFERENCIA_MM = 7;
const NELM_MIN_SEGURA = 1;
const NELM_MAX_SEGURA = 7.5;
const NELM_RESPALDO_SEGURA = 5.5;
const MAGNITUD_LIMITE_OPTICA_MAX = 18;
const PENALIZACION_EXTENSION_MAX_MAG = 3.0;
const EJE_MAYOR_UMBRAL_EXTENSION_ARCMIN = 10;

const TIPOS_OBJETO_COMPACTO_O_ESTELAR = new Set([
  'cumuloglobular',
  'cumuloabierto',
  'cumulo_globular',
  'cumulo_abierto',
  'asterismo',
  'nebulosa_planetaria',
]);

const TIPOS_OBJETO_DIFUSO_EXTENSO = new Set([
  'galaxia',
  'nebulosa',
  'nebulosa_emision',
  'nebulosa_reflexion',
  'nebulosa_oscura',
  'remanentesupernova',
  'remanente_supernova',
]);

/**
 * Estima de forma orientativa la magnitud límite observable combinando la magnitud
 * límite a simple vista del cielo (NELM) y la apertura del telescopio activo.
 * - Si `aperturaMm` es `null` o `<= 7 mm` (pupila adaptada de referencia), devuelve `nelmBase` acotada a `[1, 7.5]`.
 * - Si `aperturaMm > 7 mm`, aplica `nelmBase + 5 * log10(aperturaMm / 7)` acotada defensivamente a `[1, 18]`.
 */
export function calcularMagnitudLimiteObservacion(
  aperturaMm: number | null,
  nelmBase: number
): number {
  const nelmSegura =
    typeof nelmBase === 'number' && Number.isFinite(nelmBase)
      ? acotarRango(nelmBase, NELM_MIN_SEGURA, NELM_MAX_SEGURA)
      : NELM_RESPALDO_SEGURA;

  if (
    aperturaMm === null ||
    typeof aperturaMm !== 'number' ||
    !Number.isFinite(aperturaMm) ||
    aperturaMm <= PUPILA_ADAPTADA_REFERENCIA_MM
  ) {
    return Number(nelmSegura.toFixed(2));
  }

  const gananciaApertura = 5 * Math.log10(aperturaMm / PUPILA_ADAPTADA_REFERENCIA_MM);
  const magnitudLimite = acotarRango(
    nelmSegura + gananciaApertura,
    NELM_MIN_SEGURA,
    MAGNITUD_LIMITE_OPTICA_MAX
  );
  return Number(magnitudLimite.toFixed(2));
}

/**
 * Calcula una penalización conservadora de magnitud (en `[0, 3.0]`) para objetos
 * difusos extensos (galaxias y nebulosas de bajo brillo superficial con `ejeMayorArcmin > 10'`),
 * devolviendo `0` para cúmulos estelares compactos o entradas sin tamaño angular válido.
 */
export function calcularPenalizacionExtensionObjetoMag(
  ejeMayorArcmin: number | null,
  tipoObjeto?: string
): number {
  if (
    ejeMayorArcmin === null ||
    typeof ejeMayorArcmin !== 'number' ||
    !Number.isFinite(ejeMayorArcmin) ||
    ejeMayorArcmin <= EJE_MAYOR_UMBRAL_EXTENSION_ARCMIN
  ) {
    return 0;
  }

  const tipoNormalizado =
    typeof tipoObjeto === 'string' ? tipoObjeto.trim().toLowerCase() : '';

  if (tipoNormalizado.length > 0 && TIPOS_OBJETO_COMPACTO_O_ESTELAR.has(tipoNormalizado)) {
    return 0;
  }

  const factorEscala =
    tipoNormalizado.length === 0 || TIPOS_OBJETO_DIFUSO_EXTENSO.has(tipoNormalizado)
      ? 1.8
      : 1.2;

  const penalizacion = factorEscala * Math.log10(ejeMayorArcmin / EJE_MAYOR_UMBRAL_EXTENSION_ARCMIN);
  return Number(acotarRango(penalizacion, 0, PENALIZACION_EXTENSION_MAX_MAG).toFixed(2));
}

export interface AlertaOpticaOcular {
  codigo: 'aumento_excesivo' | 'pupila_pequena' | 'pupila_grande';
  mensaje: string;
}

/**
 * Evalúa condiciones ópticas extremas para un conjunto tubo + ocular + Barlow:
 * aumento por encima del límite teórico (2× apertura) o pupila de salida fuera de [0.5, 7] mm.
 */
export function evaluarAlertasOpticasOcular(metricas: MetricasOpticas): AlertaOpticaOcular[] {
  const alertas: AlertaOpticaOcular[] = [];

  if (metricas.excedeLimiteOptico) {
    alertas.push({
      codigo: 'aumento_excesivo',
      mensaje: `Supera el aumento máximo útil (${metricas.aumentoMaximoUtil.toFixed(0)}×): pérdida de nitidez por difracción.`,
    });
  }

  if (metricas.pupilaSalidaMm < PUPILA_SALIDA_MIN_RECOMENDADA_MM) {
    alertas.push({
      codigo: 'pupila_pequena',
      mensaje: `Pupila de salida muy pequeña (${metricas.pupilaSalidaMm.toFixed(2)} mm < 0.5 mm): imagen tenue y sensible a flotadores oculares.`,
    });
  } else if (metricas.pupilaSalidaMm > PUPILA_SALIDA_MAX_RECOMENDADA_MM) {
    alertas.push({
      codigo: 'pupila_grande',
      mensaje: `Pupila de salida muy grande (${metricas.pupilaSalidaMm.toFixed(1)} mm > 7 mm): parte de la luz se desaprovecha fuera de la pupila.`,
    });
  }

  return alertas;
}

/**
 * Construye el resumen comparativo de un ocular reutilizando `calcularMetricasOpticas`
 * para el modo lado a lado del Simulador de Telescopio.
 */
export function calcularComparativaOcular(
  config: ConfiguracionTelescopio,
  diametroAstroArcmin: number,
  etiquetaOcular?: string
): ComparativaOcularResumen {
  const segura = normalizarConfiguracionTelescopio(config);
  const metricas = calcularMetricasOpticas(segura);
  const coberturaAstroPct =
    Number.isFinite(diametroAstroArcmin) &&
    diametroAstroArcmin > 0 &&
    metricas.campoRealArcmin > 0
      ? (diametroAstroArcmin / metricas.campoRealArcmin) * 100
      : 0;

  return {
    etiquetaOcular:
      etiquetaOcular?.trim() || `${segura.focalOcularMm} mm · ${segura.fovAparenteGrados}°`,
    aumento: metricas.aumentos,
    campoRealGrados: metricas.campoRealGrados,
    campoRealArcmin: metricas.campoRealArcmin,
    pupilaSalidaMm: metricas.pupilaSalidaMm,
    coberturaAstroPct,
  };
}

/**
 * Extrae el eje mayor en minutos de arco (arcmin) a partir de la cadena `tamanoArcmin`
 * del catálogo Messier (ej. "178×63" -> 178, "1.4×1.0" -> 1.4, "110" -> 110).
 */
export function parsearDiametroMessierArcmin(tamanoArcmin: string): number {
  return extraerEjeMayorArcmin(tamanoArcmin, DIAMETRO_MESSIER_FALLBACK_ARCMIN);
}

function mapearFormaMessier(tipo: TipoObjetoMessier): FormaAstroVisor {
  switch (tipo) {
    case 'Galaxia':
      return 'galaxia';
    case 'Nebulosa':
    case 'RemanenteSupernova':
      return 'nebulosa';
    case 'CumuloGlobular':
      return 'cumulo_globular';
    case 'CumuloAbierto':
    case 'Asterismo':
      return 'cumulo_abierto';
  }
}

function mapearFormaCuerpo(id: string): FormaAstroVisor {
  if (id === 'Moon') return 'luna';
  if (id === 'Saturn') return 'saturno';
  if (id === 'Jupiter') return 'jupiter';
  return 'planeta';
}

const ETIQUETA_TIPO_NGC_IC_VISOR: Readonly<Record<TipoObjetoNgcIc, string>> = {
  galaxia: 'Galaxia',
  nebulosa_emision: 'Nebulosa de emisión',
  nebulosa_planetaria: 'Nebulosa planetaria',
  nebulosa_reflexion: 'Nebulosa de reflexión',
  remanente_supernova: 'Remanente de supernova',
  cumulo_abierto: 'Cúmulo abierto',
  cumulo_globular: 'Cúmulo globular',
  nebulosa_oscura: 'Nebulosa oscura',
};

function mapearFormaNgcIc(tipo: TipoObjetoNgcIc): FormaAstroVisor {
  switch (tipo) {
    case 'galaxia':
      return 'galaxia';
    case 'cumulo_globular':
      return 'cumulo_globular';
    case 'cumulo_abierto':
      return 'cumulo_abierto';
    case 'nebulosa_emision':
    case 'nebulosa_planetaria':
    case 'nebulosa_reflexion':
    case 'remanente_supernova':
    case 'nebulosa_oscura':
      return 'nebulosa';
  }
}

function construirObjetivoNgcIc(objeto: ObjetoNgcIcCurado): ObjetivoVisorOptico {
  const diametroArcmin = extraerEjeMayorArcmin(
    objeto.tamanoArcmin,
    DIAMETRO_MESSIER_FALLBACK_ARCMIN
  );
  const nombre = objeto.nombreComun
    ? `${objeto.designacion} · ${objeto.nombreComun}`
    : objeto.designacion;
  return {
    id: objeto.id,
    nombre,
    subtitulo: `${ETIQUETA_TIPO_NGC_IC_VISOR[objeto.tipo]} · ${objeto.tamanoArcmin}`,
    diametroArcmin,
    magnitud: Number.isFinite(objeto.magnitud) ? objeto.magnitud : null,
    forma: mapearFormaNgcIc(objeto.tipo),
  };
}

function construirObjetivoMessier(objeto: ObjetoMessier): ObjetivoVisorOptico {
  const diametroArcmin = parsearDiametroMessierArcmin(objeto.tamanoArcmin);
  const nombre = objeto.nombreComun
    ? `${objeto.id} · ${objeto.nombreComun}`
    : `${objeto.id} · ${objeto.nombreNGC}`;
  return {
    id: objeto.id,
    nombre,
    subtitulo: `${ETIQUETA_TIPO_MESSIER[objeto.tipo]} · ${objeto.tamanoArcmin}'`,
    diametroArcmin,
    magnitud: objeto.magnitud,
    forma: mapearFormaMessier(objeto.tipo),
  };
}

function construirObjetivoCuerpo(
  id: string,
  cuerpos: readonly CuerpoCeleste[],
  nombreAlternativo?: string
): ObjetivoVisorOptico {
  const cuerpoEncontrado = cuerpos.find((c) => c.id.toLowerCase() === id.toLowerCase());
  const claveCanon = cuerpoEncontrado?.id ?? id;
  const diametroArcmin =
    DIAMETROS_SISTEMA_SOLAR_ARCMIN[claveCanon] ?? DIAMETROS_SISTEMA_SOLAR_ARCMIN.Moon;
  const nombre =
    cuerpoEncontrado?.nombre ?? NOMBRES_CUERPOS_ES[claveCanon] ?? nombreAlternativo ?? 'Luna';
  const esSol = claveCanon === 'Sun';
  const esLuna = claveCanon === 'Moon';
  const subtitulo = esSol
    ? `Estrella · ${diametroArcmin.toFixed(1)}' · Requiere filtro solar homologado`
    : esLuna
      ? `Satélite natural · ${diametroArcmin.toFixed(1)}'`
      : `Sistema Solar · ${diametroArcmin < 1 ? `${(diametroArcmin * 60).toFixed(0)}"` : `${diametroArcmin.toFixed(1)}'`}`;

  return {
    id: claveCanon,
    nombre,
    subtitulo,
    diametroArcmin,
    magnitud: cuerpoEncontrado ? cuerpoEncontrado.magnitud : esSol ? -26.7 : null,
    forma: mapearFormaCuerpo(claveCanon),
  };
}

/**
 * Resuelve el objetivo activo del visor óptico priorizando `astroSeleccionado`
 * (si no es una constelación) y leyendo tamaños angulares reales desde los catálogos SSOT.
 */
export function resolverObjetivoVisor(
  astroSeleccionado: AstroSeleccionado | null,
  cuerpos: readonly CuerpoCeleste[],
  objetivoManualId?: string
): ObjetivoVisorOptico {
  if (astroSeleccionado && astroSeleccionado.categoria !== 'constelacion') {
    if (astroSeleccionado.categoria === 'cuerpo') {
      return construirObjetivoCuerpo(astroSeleccionado.id, cuerpos, astroSeleccionado.nombre);
    }

    if (astroSeleccionado.categoria === 'messier') {
      const messier = MAPA_MESSIER_POR_ID.get(astroSeleccionado.id.toUpperCase());
      if (messier) {
        return construirObjetivoMessier(messier);
      }
    }

    if (astroSeleccionado.categoria === 'estrella') {
      const estrella = MAPA_ESTRELLAS_POR_ID.get(astroSeleccionado.id.toUpperCase());
      const nombre = estrella?.nombre
        ? `${estrella.nombre} (${estrella.id})`
        : astroSeleccionado.nombre;
      return {
        id: estrella?.id ?? astroSeleccionado.id,
        nombre,
        subtitulo: 'Estrella puntual · < 0.1"',
        diametroArcmin: DIAMETRO_ESTRELLA_ARCMIN,
        magnitud: estrella?.magnitud ?? null,
        forma: 'estrella',
      };
    }
  }

  const idManual = objetivoManualId?.trim() || 'Moon';
  const messierManual = MAPA_MESSIER_POR_ID.get(idManual.toUpperCase());
  if (messierManual) {
    return construirObjetivoMessier(messierManual);
  }

  const ngcIcManual = obtenerObjetoNgcIcPorId(idManual);
  if (ngcIcManual) {
    return construirObjetivoNgcIc(ngcIcManual);
  }

  if (idManual in DIAMETROS_SISTEMA_SOLAR_ARCMIN) {
    return construirObjetivoCuerpo(idManual, cuerpos);
  }

  return construirObjetivoCuerpo('Moon', cuerpos);
}

export interface EscalaObjetoVisorSvg {
  radioPx: number;
  desbordaCampo: boolean;
  esPuntual: boolean;
}

/**
 * Calcula el radio en píxeles SVG del objeto dentro del círculo de campo real,
 * garantizando un radio mínimo visible de 2.5 px y señalando desbordamiento de campo.
 */
export function calcularEscalaObjetoVisor(
  diametroArcmin: number,
  campoRealArcmin: number,
  radioCampoSvgPx: number
): EscalaObjetoVisorSvg {
  if (
    !Number.isFinite(diametroArcmin) ||
    !Number.isFinite(campoRealArcmin) ||
    campoRealArcmin <= 0 ||
    radioCampoSvgPx <= 0
  ) {
    return {
      radioPx: RADIO_MINIMO_OBJETO_SVG_PX,
      desbordaCampo: false,
      esPuntual: true,
    };
  }

  const proporcion = diametroArcmin / campoRealArcmin;
  const radioRealPx = proporcion * radioCampoSvgPx;
  const desbordaCampo = diametroArcmin > campoRealArcmin;
  const esPuntual = radioRealPx < RADIO_MINIMO_OBJETO_SVG_PX;

  return {
    radioPx: Math.max(RADIO_MINIMO_OBJETO_SVG_PX, radioRealPx),
    desbordaCampo,
    esPuntual,
  };
}

/**
 * Construye una cadena compacta y legible del equipo óptico activo (tubo, ocular,
 * Barlow y aumentos resultantes) reutilizable en el Simulador y el Cuaderno de Campo.
 */
export function formatearResumenEquipoOptico(
  config: ConfiguracionTelescopio,
  longitudMaxima = 120
): string {
  const segura = normalizarConfiguracionTelescopio(config);
  const metricas = calcularMetricasOpticas(segura);
  const preset = PRESETS_TELESCOPIOS.find(
    (p) =>
      p.configuracion.aperturaMm === segura.aperturaMm &&
      p.configuracion.focalTuboMm === segura.focalTuboMm
  );
  const nombreTubo = preset
    ? preset.nombre
    : `Telescopio ${segura.aperturaMm}/${segura.focalTuboMm}`;
  const barlowTexto = segura.barlow > 1 ? ` · Barlow ${segura.barlow}×` : '';
  return `${nombreTubo} · Ocular ${segura.focalOcularMm} mm${barlowTexto} (${Math.round(metricas.aumentos)}×)`.slice(
    0,
    Math.max(20, longitudMaxima)
  );
}

/**
 * Genera una recomendación óptica concisa según la categoría del objetivo, su tamaño
 * angular y la contaminación lumínica (escala Bortle), apoyándose en los criterios
 * ópticos del observatorio.
 */
export function sugerirConsejoOpticoObjetivo(params: {
  categoria: 'planeta' | 'luna' | 'messier' | 'estrella';
  id: string;
  magnitud: number;
  diametroArcmin?: number;
  escalaBortle?: number;
}): string {
  const { categoria, id, magnitud, diametroArcmin, escalaBortle = 4 } = params;

  if (categoria === 'luna') {
    return 'Ocular 25 mm para disco completo; 10 mm para relieve junto al terminador.';
  }

  if (categoria === 'planeta') {
    if (id === 'Saturn' || id === 'Jupiter') {
      return 'Aumentos medios-altos (120×–180×, ocular 6–10 mm o Barlow 2×) para anillos y bandas.';
    }
    if (id === 'Venus' || id === 'Mercury') {
      return 'Ocular 10–15 mm en crepúsculo para apreciar la fase sin deslumbramiento.';
    }
    return 'Ocular 6–10 mm con buen seeing para resolver disco planetario.';
  }

  if (categoria === 'messier') {
    const tamano =
      typeof diametroArcmin === 'number' && Number.isFinite(diametroArcmin) && diametroArcmin > 0
        ? diametroArcmin
        : DIAMETRO_MESSIER_FALLBACK_ARCMIN;

    if (tamano >= 30) {
      return `Campo amplio (ocular 25 mm o prismáticos 10×50) para encuadrar sus ${Math.round(tamano)}'.`;
    }
    if (escalaBortle >= 6) {
      return 'Ocular 15–25 mm con visión lateral para ganar contraste frente al cielo urbano.';
    }
    if (tamano <= 5) {
      return 'Ocular 10–15 mm (80×–130×) para separar detalles del núcleo compacto.';
    }
    return 'Ocular 15–25 mm (40×–80×) para equilibrar brillo superficial y campo.';
  }

  if (magnitud <= 0.5) {
    return 'Ocular 25 mm para apreciar el color espectral y el campo estelar cercano.';
  }
  return 'Ocular 15–25 mm para enfocar nitidez puntual y estrellas vecinas.';
}

const ALTITUD_LUNA_REFERENCIA_SIMULADOR_DEG = 35;
const CONTRASTE_MINIMO_OCULAR = 0.08;
const DESENFOQUE_MAXIMO_OCULAR_PX = 2.5;
const AVISO_FILTRO_SOLAR_ISO =
  'Seguridad solar: usa siempre un filtro solar homologado ISO 12312-2 delante del objetivo';
const AVISO_PUPILA_PEQUENA =
  'Pupila < 0,5 mm: pérdida de nitidez por difracción';
const AVISO_PUPILA_GRANDE =
  'Pupila > 7 mm: la pupila humana recorta parte de la apertura';
const AVISO_CIELO_BRILLANTE_EXTENSO =
  'Cielo muy brillante (Bortle alto / Luna) para este objeto extenso';

const ETIQUETA_NIVEL_DEGRADACION: Readonly<Record<NivelDegradacionVisualOcular, string>> = {
  optima: 'Contraste visual óptimo',
  moderada: 'Contraste moderado',
  severa: 'Contraste muy limitado',
  no_observable_estimado: 'No observable estimado',
};

/**
 * Evalúa en `O(1)` la visibilidad y el contraste visual orientativos dentro del ocular
 * combinando apertura, pupila de salida, contaminación lumínica (Bortle 1–9), brillo lunar,
 * magnitud aparente y tamaño angular del objetivo.
 * Reutiliza `calcularCalidadCielo`, `calcularMagnitudLimiteObservacion` y
 * `calcularPenalizacionExtensionObjetoMag` como única fuente de verdad.
 */
export function evaluarVisibilidadVisualEnOcular(
  params: ParametrosVisibilidadOcularSimulada
): ResultadoVisibilidadOcularSimulada {
  const aperturaSegura =
    typeof params.aperturaMm === 'number' &&
    Number.isFinite(params.aperturaMm) &&
    params.aperturaMm >= 1
      ? acotarRango(params.aperturaMm, 1, 5000)
      : CONFIGURACION_TELESCOPIO_POR_DEFECTO.aperturaMm;

  const aumentoSeguro =
    typeof params.aumento === 'number' &&
    Number.isFinite(params.aumento) &&
    params.aumento >= 1
      ? acotarRango(params.aumento, 1, 5000)
      : Math.max(1, aperturaSegura / 2);

  const pupilaSegura =
    typeof params.pupilaSalidaMm === 'number' &&
    Number.isFinite(params.pupilaSalidaMm) &&
    params.pupilaSalidaMm > 0
      ? acotarRango(params.pupilaSalidaMm, 0.1, 20)
      : acotarRango(aperturaSegura / aumentoSeguro, 0.1, 20);

  const bortleAcotado =
    typeof params.escalaBortle === 'number' && Number.isFinite(params.escalaBortle)
      ? Math.round(acotarRango(params.escalaBortle, 1, 9))
      : 4;
  const bortleSeguro = normalizarEscalaBortle(bortleAcotado);

  const iluminacionLunar =
    typeof params.iluminacionLunarPorcentaje === 'number' &&
    Number.isFinite(params.iluminacionLunarPorcentaje)
      ? acotarRango(params.iluminacionLunarPorcentaje, 0, 100)
      : 0;

  const magnitudSegura =
    typeof params.magnitudAparente === 'number' && Number.isFinite(params.magnitudAparente)
      ? params.magnitudAparente
      : null;

  const ejeMayorSeguro =
    typeof params.ejeMayorArcmin === 'number' &&
    Number.isFinite(params.ejeMayorArcmin) &&
    params.ejeMayorArcmin > 0
      ? params.ejeMayorArcmin
      : null;

  const tipoObjeto = typeof params.tipoObjeto === 'string' ? params.tipoObjeto.trim() : '';

  const nelmBase = NELM_BASE_POR_BORTLE[bortleSeguro];
  const calidadConLuna = calcularCalidadCielo(0, bortleSeguro, {
    iluminacion: iluminacionLunar / 100,
    altitudGrados: iluminacionLunar > 0 ? ALTITUD_LUNA_REFERENCIA_SIMULADOR_DEG : -20,
    faseNombre: 'Luna',
  });
  const nelmConLuna = Math.min(nelmBase, calidadConLuna.magnitudLimiteVisible);
  const magnitudLimiteEfectiva = calcularMagnitudLimiteObservacion(aperturaSegura, nelmConLuna);

  const esPupilaPequena = pupilaSegura < PUPILA_SALIDA_MIN_RECOMENDADA_MM;
  const esPupilaGrande = pupilaSegura > PUPILA_SALIDA_MAX_RECOMENDADA_MM;

  // Caso 1: Sol (cero velo nocturno Bortle/Luna + aviso obligatorio ISO 12312-2)
  if (params.esSolar === true) {
    const avisos: string[] = [AVISO_FILTRO_SOLAR_ISO];
    let nivel: NivelDegradacionVisualOcular = 'optima';
    let factorContrasteVisual = 1;
    let desenfoqueOpticoSugeridoPx = 0;

    if (esPupilaPequena) {
      nivel = 'severa';
      factorContrasteVisual = 0.78;
      desenfoqueOpticoSugeridoPx = Number(
        acotarRango(0.35 + (PUPILA_SALIDA_MIN_RECOMENDADA_MM - pupilaSegura) * 3.0, 0.35, 1.6).toFixed(2)
      );
      avisos.push(AVISO_PUPILA_PEQUENA);
    } else if (esPupilaGrande) {
      nivel = 'moderada';
      factorContrasteVisual = 0.88;
      avisos.push(AVISO_PUPILA_GRANDE);
    }

    const margenMagnitud =
      magnitudSegura !== null
        ? Number((magnitudLimiteEfectiva - magnitudSegura).toFixed(2))
        : null;

    return {
      nivel,
      factorFondoCielo: 0,
      factorContrasteVisual,
      opacidadObjetivoSugerida: 1,
      desenfoqueOpticoSugeridoPx,
      magnitudLimiteEfectiva,
      penalizacionExtensionMag: 0,
      margenMagnitud,
      etiquetaResumen: ETIQUETA_NIVEL_DEGRADACION[nivel],
      avisos,
      esEstimacionOrientativa: true,
    };
  }

  // Caso 2: Luna o planeta brillante (impacto mínimo de Bortle/Luna sobre el disco)
  if (params.esLunaOPlanetaBrillante === true) {
    const bortleNorm = (bortleSeguro - 1) / 8;
    const lunaNorm = iluminacionLunar / 100;
    const factorFondoCielo = Number(
      acotarRango(bortleNorm * 0.14 + lunaNorm * 0.06, 0, 0.22).toFixed(3)
    );

    const avisos: string[] = [];
    let nivel: NivelDegradacionVisualOcular = 'optima';
    let factorContrasteVisual = 1 - factorFondoCielo * 0.45;
    let opacidadObjetivoSugerida = 0.98 - factorFondoCielo * 0.2;
    let desenfoqueOpticoSugeridoPx = 0;

    if (esPupilaPequena) {
      nivel = 'severa';
      factorContrasteVisual *= 0.78;
      opacidadObjetivoSugerida *= 0.88;
      desenfoqueOpticoSugeridoPx = Number(
        acotarRango(0.35 + (PUPILA_SALIDA_MIN_RECOMENDADA_MM - pupilaSegura) * 3.0, 0.35, 1.6).toFixed(2)
      );
      avisos.push(AVISO_PUPILA_PEQUENA);
    } else if (esPupilaGrande) {
      nivel = 'moderada';
      factorContrasteVisual *= 0.9;
      avisos.push(AVISO_PUPILA_GRANDE);
    }

    const margenMagnitud =
      magnitudSegura !== null
        ? Number((magnitudLimiteEfectiva - magnitudSegura).toFixed(2))
        : null;

    return {
      nivel,
      factorFondoCielo,
      factorContrasteVisual: Number(
        acotarRango(factorContrasteVisual, CONTRASTE_MINIMO_OCULAR, 1).toFixed(3)
      ),
      opacidadObjetivoSugerida: Number(
        acotarRango(opacidadObjetivoSugerida, CONTRASTE_MINIMO_OCULAR, 1).toFixed(3)
      ),
      desenfoqueOpticoSugeridoPx,
      magnitudLimiteEfectiva,
      penalizacionExtensionMag: 0,
      margenMagnitud,
      etiquetaResumen: ETIQUETA_NIVEL_DEGRADACION[nivel],
      avisos,
      esEstimacionOrientativa: true,
    };
  }

  // Caso 3: Cielo profundo (Messier, NGC/IC y objetos tenues)
  const penalizacionExtensionMag = calcularPenalizacionExtensionObjetoMag(
    ejeMayorSeguro,
    tipoObjeto
  );
  const margenMagnitud =
    magnitudSegura !== null
      ? Number((magnitudLimiteEfectiva - (magnitudSegura + penalizacionExtensionMag)).toFixed(2))
      : null;

  const bortleNorm = (bortleSeguro - 1) / 8;
  const lunaNorm = iluminacionLunar / 100;
  const veloBase = bortleNorm * 0.62 + lunaNorm * 0.38;
  const modulacionPupila = 0.45 + 0.55 * acotarRango(pupilaSegura / 5, 0.15, 1.25);
  const factorFondoCielo = Number(acotarRango(veloBase * modulacionPupila, 0, 1).toFixed(3));

  let nivel: NivelDegradacionVisualOcular;
  if (margenMagnitud !== null && margenMagnitud < -0.5) {
    nivel = 'no_observable_estimado';
  } else if (
    (margenMagnitud !== null && margenMagnitud < 0.8) ||
    esPupilaPequena ||
    factorFondoCielo >= 0.72
  ) {
    nivel = 'severa';
  } else if (
    (margenMagnitud !== null && margenMagnitud < 2.2) ||
    esPupilaGrande ||
    factorFondoCielo >= 0.42
  ) {
    nivel = 'moderada';
  } else {
    nivel = 'optima';
  }

  let contrasteBruto = 1 - factorFondoCielo * 0.72;
  if (margenMagnitud !== null) {
    if (margenMagnitud < -0.5) {
      contrasteBruto *= 0.22;
    } else if (margenMagnitud < 0.8) {
      contrasteBruto *= 0.52;
    } else if (margenMagnitud < 2.2) {
      contrasteBruto *= 0.78;
    }
  }
  if (esPupilaPequena) {
    contrasteBruto *= 0.72;
  } else if (esPupilaGrande) {
    contrasteBruto *= 0.82;
  }

  const factorContrasteVisual = Number(
    acotarRango(contrasteBruto, CONTRASTE_MINIMO_OCULAR, 1).toFixed(3)
  );

  let opacidadBruta = 0.12 + factorContrasteVisual * 0.88;
  if (nivel === 'no_observable_estimado') {
    opacidadBruta = Math.min(opacidadBruta, 0.18);
  } else if (nivel === 'severa') {
    opacidadBruta = Math.min(opacidadBruta, 0.52);
  }
  const opacidadObjetivoSugerida = Number(
    acotarRango(opacidadBruta, CONTRASTE_MINIMO_OCULAR, 1).toFixed(3)
  );

  let desenfoqueBruto = 0;
  if (esPupilaPequena) {
    desenfoqueBruto += 0.45 + (PUPILA_SALIDA_MIN_RECOMENDADA_MM - pupilaSegura) * 3.0;
  }
  if (factorFondoCielo >= 0.42) {
    desenfoqueBruto += (factorFondoCielo - 0.35) * 1.1;
  }
  if (margenMagnitud !== null && margenMagnitud < 0.8) {
    desenfoqueBruto += margenMagnitud < -0.5 ? 0.85 : 0.4;
  }
  const desenfoqueOpticoSugeridoPx = Number(
    acotarRango(desenfoqueBruto, 0, DESENFOQUE_MAXIMO_OCULAR_PX).toFixed(2)
  );

  const avisos: string[] = [];
  if (esPupilaPequena) {
    avisos.push(AVISO_PUPILA_PEQUENA);
  } else if (esPupilaGrande) {
    avisos.push(AVISO_PUPILA_GRANDE);
  }
  if (factorFondoCielo >= 0.42 && (penalizacionExtensionMag > 0 || factorFondoCielo >= 0.72)) {
    avisos.push(AVISO_CIELO_BRILLANTE_EXTENSO);
  }
  if (margenMagnitud !== null && margenMagnitud < -0.5) {
    avisos.push('Por debajo de la magnitud límite estimada para este cielo y apertura');
  } else if (margenMagnitud !== null && margenMagnitud < 0.8) {
    avisos.push('Al límite visual orientativo: requiere visión lateral y buena adaptación oscura');
  }

  return {
    nivel,
    factorFondoCielo,
    factorContrasteVisual,
    opacidadObjetivoSugerida,
    desenfoqueOpticoSugeridoPx,
    magnitudLimiteEfectiva,
    penalizacionExtensionMag,
    margenMagnitud,
    etiquetaResumen: ETIQUETA_NIVEL_DEGRADACION[nivel],
    avisos,
    esEstimacionOrientativa: true,
  };
}

/**
 * Cruza un objetivo del Simulador de Telescopio con los mapas de observabilidad real
 * (`observabilidadReal.ts`) sin recalcular curvas ni acceder a reloj ni `localStorage`.
 * Devuelve `null` para objetos del Sistema Solar o si el objetivo no está evaluado.
 */
export function obtenerEvaluacionObservabilidadDeObjetivo(
  objetivo: Pick<ObjetivoReferenciaTelescopio, 'id' | 'origenCatalogo'>,
  evaluacionesMessier: Readonly<Record<string, EvaluacionObservabilidadObjeto>>,
  evaluacionesNgcIc: Readonly<Record<string, EvaluacionObservabilidadObjeto>>
): EvaluacionObservabilidadObjeto | null {
  if (objetivo.origenCatalogo === 'sistema_solar') {
    return null;
  }

  if (objetivo.origenCatalogo === 'messier') {
    const idMessier = normalizarIdMessier(objetivo.id);
    if (!idMessier) return null;
    return evaluacionesMessier[idMessier] ?? evaluacionesMessier[objetivo.id] ?? null;
  }

  if (objetivo.origenCatalogo === 'ngc_ic') {
    const idNgcIc = normalizarIdNgcIc(objetivo.id);
    if (!idNgcIc) return null;
    const idCompacto = idNgcIc.replace(/\s+/g, '');
    return (
      evaluacionesNgcIc[idNgcIc] ??
      evaluacionesNgcIc[idCompacto] ??
      evaluacionesNgcIc[objetivo.id] ??
      null
    );
  }

  return null;
}

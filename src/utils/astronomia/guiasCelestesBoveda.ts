import * as Astronomy from 'astronomy-engine';
import type {
  ConfiguracionGuiasCelestesBoveda,
  DatosReticulaOpticaBoveda,
  MaletinOpticoUsuario,
  ModoReticulaVisualBoveda,
  PerfilHorizonteLocal,
  PuntoHorizontalGuia,
  SegmentoGuiaCeleste,
} from '../../types/astronomy';
import {
  clamp,
  normalizarDeltaAngularDeg,
  normalizeDegrees,
  proyectarLoteEcuatorialAHorizontal,
  recortarSegmentoAlHorizonte,
  type PuntoHorizontal,
} from '../skyProjection';
import {
  MALETIN_OPTICO_VACIO,
  construirResumenTrenOpticoActivo,
  evaluarOcularDesdeMaletin,
} from './maletinOptico';
import {
  esHorizonteDespejado,
  evaluarOcultacionHorizonte,
  interpolarAltitudHorizonte,
} from './perfilHorizonte';

/** Diámetros angulares verdaderos (en grados) de los tres anillos concéntricos del buscador Telrad. */
export const DIAMETROS_TELRAD_GRADOS: readonly [0.5, 2.0, 4.0] = [0.5, 2.0, 4.0];

/** Diámetro mínimo en píxeles CSS del anillo exterior Telrad (4°) antes de degradar a mira discreta. */
export const DIAMETRO_MINIMO_TELRAD_ESCALA_PX = 14;

/** Número determinista de divisiones en [0..360°] para ecuador celeste y eclíptica (paso 3.75°). */
export const MUESTRAS_CURVA_GUIA_CELESTE = 96;

/** Configuración inicial en sesión: guías desactivadas para preservar el cielo despejado por defecto. */
export const CONFIGURACION_GUIAS_CELESTES_INICIAL: ConfiguracionGuiasCelestesBoveda = {
  mostrarMeridianoLocal: false,
  mostrarEcuadorCeleste: false,
  mostrarEcliptica: false,
};

/** Modo inicial en sesión de la retícula óptica visual sobre la bóveda. */
export const MODO_RETICULA_VISUAL_INICIAL: ModoReticulaVisualBoveda = 'ninguna';

const PASO_MERIDIANO_GRADOS = 3;
const OBLICUIDAD_MEDIA_RESPALDO_DEG = 23.4393;

const NODOS_ECUADOR_J2000: ReadonlyArray<{
  readonly raHoras: number;
  readonly decGrados: number;
}> = Array.from({ length: MUESTRAS_CURVA_GUIA_CELESTE + 1 }, (_, indice) => ({
  raHoras: ((indice % MUESTRAS_CURVA_GUIA_CELESTE) * 24) / MUESTRAS_CURVA_GUIA_CELESTE,
  decGrados: 0,
}));

export interface MarcaAngularMeridiano {
  readonly azimut: number;
  readonly altitud: 30 | 60 | 90;
  readonly etiqueta: string;
  readonly sobreHorizonteLocal: boolean;
}

export interface ParametrosCalculoGuiasCelestes {
  readonly configuracion: ConfiguracionGuiasCelestesBoveda;
  readonly fecha: Date;
  readonly latitud: number;
  readonly longitud: number;
  readonly perfilHorizonte?: PerfilHorizonteLocal | null;
}

export interface ParametrosConstruccionReticulaOptica {
  readonly modoSolicitado: ModoReticulaVisualBoveda;
  readonly maletinOptico?: MaletinOpticoUsuario | null;
  readonly objetivoSeleccionado?: {
    readonly id: string;
    readonly azimut: number;
    readonly altitud: number;
  } | null;
  readonly centroCamara: {
    readonly azimut: number;
    readonly altitud: number;
  };
}

function normalizarCero(valor: number): number {
  return Object.is(valor, -0) || Math.abs(valor) < 1e-12 ? 0 : valor;
}

function redondear(valor: number, decimales = 3): number {
  const factor = Math.pow(10, decimales);
  return normalizarCero(Math.round(valor * factor) / factor);
}

function formatearDecimalEs(valor: number, decimales: number): string {
  const redondeado = Number(valor.toFixed(decimales));
  return valor.toFixed(decimales) === String(Math.trunc(redondeado))
    ? String(Math.trunc(redondeado))
    : redondeado.toFixed(decimales).replace(/\.?0+$/, (coincidencia) =>
        coincidencia.startsWith('.') ? '' : coincidencia
      ).replace('.', ',');
}

function formatearCampoGradosEs(grados: number): string {
  const decimales = grados >= 2 ? 1 : 2;
  return `${grados.toFixed(decimales).replace('.', ',')}°`;
}

export function esModoReticulaVisualValido(
  valor: unknown
): valor is ModoReticulaVisualBoveda {
  return (
    valor === 'ninguna' ||
    valor === 'telrad' ||
    valor === 'ocular_maletin' ||
    valor === 'ambas'
  );
}

/**
 * Obtiene la oblicuidad verdadera de la eclíptica (en grados, ~23.44°) para `fecha`
 * delegando directamente en `Astronomy.e_tilt` (`astronomy-engine`).
 */
export function obtenerOblicuidadVerdaderaEclipticaGrados(fecha: Date): number {
  if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
    return OBLICUIDAD_MEDIA_RESPALDO_DEG;
  }
  const tiempo = Astronomy.MakeTime(fecha);
  const inclinacion = Astronomy.e_tilt(tiempo);
  return Number.isFinite(inclinacion.tobl)
    ? inclinacion.tobl
    : OBLICUIDAD_MEDIA_RESPALDO_DEG;
}

/**
 * Calcula las marcas angulares discretas cada 30° (`30°`, `60°`, `90°`) sobre el meridiano local
 * indicando si cada marca queda despejada o bajo un obstáculo de `perfilHorizonte`.
 */
export function calcularMarcasMeridianoLocal(
  perfilHorizonte?: PerfilHorizonteLocal | null
): MarcaAngularMeridiano[] {
  const definiciones: ReadonlyArray<{ readonly azimut: number; readonly altitud: 30 | 60 | 90 }> = [
    { azimut: 0, altitud: 30 },
    { azimut: 0, altitud: 60 },
    { azimut: 0, altitud: 90 },
    { azimut: 180, altitud: 60 },
    { azimut: 180, altitud: 30 },
  ];

  return definiciones.map(({ azimut, altitud }) => ({
    azimut,
    altitud,
    etiqueta: `${altitud}°`,
    sobreHorizonteLocal: !evaluarOcultacionHorizonte(azimut, altitud, perfilHorizonte).oculto,
  }));
}

function puntosHorizontalesCoinciden(
  a: PuntoHorizontalGuia,
  b: PuntoHorizontalGuia
): boolean {
  if (Math.abs(a.altitud - b.altitud) > 0.02) {
    return false;
  }
  if (a.altitud >= 89.95 && b.altitud >= 89.95) {
    return true;
  }
  return Math.abs(normalizarDeltaAngularDeg(a.azimut, b.azimut)) <= 0.05;
}

/**
 * Subdivide un tramo contiguo ya recortado sobre el horizonte matemático (`altitud >= 0°`)
 * según la silueta de `perfilHorizonte`, interpolando con exactitud la frontera de ocultación
 * para marcar `sobreHorizonteLocal: true | false`.
 */
function subdividirTramoPorPerfilHorizonte(
  tipo: SegmentoGuiaCeleste['tipo'],
  tramo: readonly PuntoHorizontalGuia[],
  perfilHorizonte?: PerfilHorizonteLocal | null
): SegmentoGuiaCeleste[] {
  if (tramo.length < 2) return [];

  if (esHorizonteDespejado(perfilHorizonte)) {
    return [
      {
        tipo,
        puntos: tramo,
        sobreHorizonteLocal: true,
      },
    ];
  }

  const segmentos: SegmentoGuiaCeleste[] = [];
  let puntosActuales: PuntoHorizontalGuia[] = [tramo[0]];
  let margenPrevio =
    tramo[0].altitud - interpolarAltitudHorizonte(tramo[0].azimut, perfilHorizonte);
  let estadoActualSobre = margenPrevio >= -1e-6;

  for (let i = 1; i < tramo.length; i += 1) {
    const previo = tramo[i - 1];
    const actual = tramo[i];
    const margenActual =
      actual.altitud - interpolarAltitudHorizonte(actual.azimut, perfilHorizonte);
    const sobreActual = margenActual >= -1e-6;

    if (sobreActual === estadoActualSobre) {
      puntosActuales.push(actual);
    } else {
      const denom = margenPrevio - margenActual;
      const t = Math.abs(denom) > 1e-9 ? clamp(margenPrevio / denom, 0, 1) : 0.5;
      const deltaAz = normalizarDeltaAngularDeg(previo.azimut, actual.azimut);
      const puntoFrontera: PuntoHorizontalGuia = {
        azimut: redondear(normalizeDegrees(previo.azimut + deltaAz * t), 3),
        altitud: redondear(clamp(previo.altitud + (actual.altitud - previo.altitud) * t, 0, 90), 3),
      };

      if (
        !puntosHorizontalesCoinciden(
          puntosActuales[puntosActuales.length - 1],
          puntoFrontera
        )
      ) {
        puntosActuales.push(puntoFrontera);
      }

      if (puntosActuales.length >= 2) {
        segmentos.push({
          tipo,
          puntos: puntosActuales,
          sobreHorizonteLocal: estadoActualSobre,
        });
      }

      estadoActualSobre = sobreActual;
      puntosActuales = puntosHorizontalesCoinciden(puntoFrontera, actual)
        ? [actual]
        : [puntoFrontera, actual];
    }

    margenPrevio = margenActual;
  }

  if (puntosActuales.length >= 2) {
    segmentos.push({
      tipo,
      puntos: puntosActuales,
      sobreHorizonteLocal: estadoActualSobre,
    });
  }

  return segmentos;
}

/**
 * Recorta una polilínea esférica cerrada (p. ej. Ecuador `0..24 h` o Eclíptica `0..360°`)
 * al plano `altitud >= 0°` en tramos contiguos sin líneas falsas que crucen bajo el horizonte,
 * uniendo limpiamente la costura cíclica si el nodo inicial está sobre el horizonte.
 */
function recortarCurvaCerradaSobreHorizonte(
  tipo: 'ecuador' | 'ecliptica',
  muestrasCerradas: readonly PuntoHorizontal[],
  perfilHorizonte?: PerfilHorizonteLocal | null
): SegmentoGuiaCeleste[] {
  if (muestrasCerradas.length < 2) return [];

  const tramosSobreCero: PuntoHorizontalGuia[][] = [];
  let tramoActivo: PuntoHorizontalGuia[] | null = null;

  for (let i = 0; i < muestrasCerradas.length - 1; i += 1) {
    const recortado = recortarSegmentoAlHorizonte(
      muestrasCerradas[i],
      muestrasCerradas[i + 1]
    );

    if (!recortado) {
      if (tramoActivo && tramoActivo.length >= 2) {
        tramosSobreCero.push(tramoActivo);
      }
      tramoActivo = null;
      continue;
    }

    const desdeGuia: PuntoHorizontalGuia = {
      azimut: redondear(normalizeDegrees(recortado.desde.acimut), 3),
      altitud: redondear(clamp(recortado.desde.altitud, 0, 90), 3),
    };
    const hastaGuia: PuntoHorizontalGuia = {
      azimut: redondear(normalizeDegrees(recortado.hasta.acimut), 3),
      altitud: redondear(clamp(recortado.hasta.altitud, 0, 90), 3),
    };

    if (!tramoActivo) {
      tramoActivo = puntosHorizontalesCoinciden(desdeGuia, hastaGuia)
        ? [desdeGuia]
        : [desdeGuia, hastaGuia];
      continue;
    }

    const ultimo = tramoActivo[tramoActivo.length - 1];
    if (puntosHorizontalesCoinciden(ultimo, desdeGuia)) {
      if (!puntosHorizontalesCoinciden(ultimo, hastaGuia)) {
        tramoActivo.push(hastaGuia);
      }
    } else {
      if (tramoActivo.length >= 2) {
        tramosSobreCero.push(tramoActivo);
      }
      tramoActivo = puntosHorizontalesCoinciden(desdeGuia, hastaGuia)
        ? [desdeGuia]
        : [desdeGuia, hastaGuia];
    }
  }

  if (tramoActivo && tramoActivo.length >= 2) {
    tramosSobreCero.push(tramoActivo);
  }

  // Si hay varios tramos y el nodo 0/N cayó en mitad del cielo visible, cosemos último + primero
  if (tramosSobreCero.length >= 2) {
    const primero = tramosSobreCero[0];
    const ultimo = tramosSobreCero[tramosSobreCero.length - 1];
    const inicioPrimero = primero[0];
    const finUltimo = ultimo[ultimo.length - 1];

    if (
      inicioPrimero.altitud > 0.01 &&
      puntosHorizontalesCoinciden(finUltimo, inicioPrimero)
    ) {
      const cosido = [...ultimo, ...primero.slice(1)];
      tramosSobreCero.splice(tramosSobreCero.length - 1, 1);
      tramosSobreCero[0] = cosido;
    }
  }

  const resultado: SegmentoGuiaCeleste[] = [];
  for (const tramo of tramosSobreCero) {
    resultado.push(...subdividirTramoPorPerfilHorizonte(tipo, tramo, perfilHorizonte));
  }
  return resultado;
}

/**
 * Construye los tramos del meridiano celeste local:
 * arco exacto `az = 0° (N, alt = 0°..90°)` → cenit (`alt = +90°`) → `az = 180° (S, alt = 90°..0°)`,
 * separando la fracción oculta tras `perfilHorizonte` con `sobreHorizonteLocal: false`.
 */
export function calcularSegmentosMeridianoLocal(
  perfilHorizonte?: PerfilHorizonteLocal | null
): SegmentoGuiaCeleste[] {
  const hNorte = clamp(interpolarAltitudHorizonte(0, perfilHorizonte), 0, 89.5);
  const hSur = clamp(interpolarAltitudHorizonte(180, perfilHorizonte), 0, 89.5);

  const construirRamaAscendente = (
    azimut: number,
    altInicio: number,
    altFin: number
  ): PuntoHorizontalGuia[] => {
    if (altFin - altInicio < 1e-4) return [];
    const puntos: PuntoHorizontalGuia[] = [{ azimut, altitud: redondear(altInicio, 3) }];
    const primerMultiplo =
      Math.ceil((altInicio + 1e-4) / PASO_MERIDIANO_GRADOS) * PASO_MERIDIANO_GRADOS;
    for (let alt = primerMultiplo; alt < altFin - 1e-4; alt += PASO_MERIDIANO_GRADOS) {
      puntos.push({ azimut, altitud: redondear(alt, 3) });
    }
    puntos.push({ azimut, altitud: redondear(altFin, 3) });
    return puntos;
  };

  const construirRamaDescendente = (
    azimut: number,
    altInicio: number,
    altFin: number,
    omitirPrimero = false
  ): PuntoHorizontalGuia[] => {
    if (altInicio - altFin < 1e-4) return [];
    const puntos: PuntoHorizontalGuia[] = [];
    if (!omitirPrimero) {
      puntos.push({ azimut, altitud: redondear(altInicio, 3) });
    }
    const primerMultiplo =
      Math.floor((altInicio - 1e-4) / PASO_MERIDIANO_GRADOS) * PASO_MERIDIANO_GRADOS;
    for (let alt = primerMultiplo; alt > altFin + 1e-4; alt -= PASO_MERIDIANO_GRADOS) {
      puntos.push({ azimut, altitud: redondear(alt, 3) });
    }
    puntos.push({ azimut, altitud: redondear(altFin, 3) });
    return puntos;
  };

  const segmentos: SegmentoGuiaCeleste[] = [];

  if (hNorte > 0.05) {
    const ocultoNorte = construirRamaAscendente(0, 0, hNorte);
    if (ocultoNorte.length >= 2) {
      segmentos.push({
        tipo: 'meridiano',
        puntos: ocultoNorte,
        sobreHorizonteLocal: false,
      });
    }
  }

  const visibleNorte = construirRamaAscendente(0, hNorte, 90);
  const visibleSur = construirRamaDescendente(180, 90, hSur, visibleNorte.length > 0);
  const arcoVisibleCompleto = [...visibleNorte, ...visibleSur];
  if (arcoVisibleCompleto.length >= 2) {
    segmentos.push({
      tipo: 'meridiano',
      puntos: arcoVisibleCompleto,
      sobreHorizonteLocal: true,
    });
  }

  if (hSur > 0.05) {
    const ocultoSur = construirRamaDescendente(180, hSur, 0, false);
    if (ocultoSur.length >= 2) {
      segmentos.push({
        tipo: 'meridiano',
        puntos: ocultoSur,
        sobreHorizonteLocal: false,
      });
    }
  }

  return segmentos;
}

/**
 * Calcula los tramos visibles del ecuador celeste (`Dec = 0°`, `AR = 0..24 h`)
 * proyectados a coordenadas horizontales mediante `proyectarLoteEcuatorialAHorizontal` (`astronomy-engine`).
 */
export function calcularSegmentosEcuadorCeleste(
  fecha: Date,
  latitud: number,
  longitud: number,
  perfilHorizonte?: PerfilHorizonteLocal | null
): SegmentoGuiaCeleste[] {
  if (
    !(fecha instanceof Date) ||
    Number.isNaN(fecha.getTime()) ||
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud)
  ) {
    return [];
  }

  const proyectados = proyectarLoteEcuatorialAHorizontal(NODOS_ECUADOR_J2000, {
    latitude: clamp(latitud, -90, 90),
    longitude: clamp(longitud, -180, 180),
    date: fecha,
  });
  if (proyectados.length < 2) return [];

  const muestras: PuntoHorizontal[] = proyectados.map((hor) => ({
    altitud: hor.altitudeDeg,
    acimut: hor.azimuthDeg,
  }));

  return recortarCurvaCerradaSobreHorizonte('ecuador', muestras, perfilHorizonte);
}

/**
 * Calcula los tramos visibles de la eclíptica (`Lat. eclíptica = 0°`, `Lon. eclíptica = 0..360°`)
 * aplicando la matriz real `Rotation_ECT_EQJ` (oblicuidad verdadera de la fecha en `astronomy-engine`)
 * seguida de `Rotation_EQJ_HOR` y `HorizonFromVector(..., 'normal')`.
 */
export function calcularSegmentosEcliptica(
  fecha: Date,
  latitud: number,
  longitud: number,
  perfilHorizonte?: PerfilHorizonteLocal | null
): SegmentoGuiaCeleste[] {
  if (
    !(fecha instanceof Date) ||
    Number.isNaN(fecha.getTime()) ||
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud)
  ) {
    return [];
  }

  const latAcotada = clamp(latitud, -90, 90);
  const lonAcotada = clamp(longitud, -180, 180);
  const tiempo = Astronomy.MakeTime(fecha);
  const observador = new Astronomy.Observer(latAcotada, lonAcotada, 0);
  const rotacionEctEqj = Astronomy.Rotation_ECT_EQJ(tiempo);
  const rotacionEqjHor = Astronomy.Rotation_EQJ_HOR(tiempo, observador);
  const rotacionEctHor = Astronomy.CombineRotation(rotacionEctEqj, rotacionEqjHor);

  const muestras: PuntoHorizontal[] = new Array(MUESTRAS_CURVA_GUIA_CELESTE + 1);
  for (let i = 0; i <= MUESTRAS_CURVA_GUIA_CELESTE; i += 1) {
    const lonEclipticaDeg =
      ((i % MUESTRAS_CURVA_GUIA_CELESTE) * 360) / MUESTRAS_CURVA_GUIA_CELESTE;
    const esferaEct = new Astronomy.Spherical(0, lonEclipticaDeg, 1);
    const vectorEct = Astronomy.VectorFromSphere(esferaEct, tiempo);
    const vectorHor = Astronomy.RotateVector(rotacionEctHor, vectorEct);
    const horizontal = Astronomy.HorizonFromVector(vectorHor, 'normal');

    muestras[i] = {
      altitud: Number.isFinite(horizontal.lat) ? clamp(horizontal.lat, -90, 90) : -90,
      acimut: Number.isFinite(horizontal.lon) ? normalizeDegrees(horizontal.lon) : 0,
    };
  }

  return recortarCurvaCerradaSobreHorizonte('ecliptica', muestras, perfilHorizonte);
}

/**
 * Calcula todos los segmentos activos de guías celestes de planetario solicitados por `configuracion`.
 * Cuando las tres guías están desactivadas devuelve `[]` en `O(1)` sin asignaciones.
 */
export function calcularSegmentosGuiasCelestesBoveda({
  configuracion,
  fecha,
  latitud,
  longitud,
  perfilHorizonte,
}: ParametrosCalculoGuiasCelestes): SegmentoGuiaCeleste[] {
  if (
    !configuracion.mostrarMeridianoLocal &&
    !configuracion.mostrarEcuadorCeleste &&
    !configuracion.mostrarEcliptica
  ) {
    return [];
  }

  const segmentos: SegmentoGuiaCeleste[] = [];

  if (configuracion.mostrarMeridianoLocal) {
    segmentos.push(...calcularSegmentosMeridianoLocal(perfilHorizonte));
  }
  if (configuracion.mostrarEcuadorCeleste) {
    segmentos.push(
      ...calcularSegmentosEcuadorCeleste(fecha, latitud, longitud, perfilHorizonte)
    );
  }
  if (configuracion.mostrarEcliptica) {
    segmentos.push(
      ...calcularSegmentosEcliptica(fecha, latitud, longitud, perfilHorizonte)
    );
  }

  return segmentos;
}

/**
 * Indica si el maletín óptico del usuario cuenta simultáneamente con un telescopio
 * activo y un ocular principal activo válidos para proyectar su parada de campo real.
 */
export function tieneTrenOpticoVisualDisponible(
  maletinOptico?: MaletinOpticoUsuario | null
): boolean {
  if (!maletinOptico) return false;
  const tren = construirResumenTrenOpticoActivo(maletinOptico);
  return tren.telescopio !== null && tren.ocularA !== null;
}

/**
 * Resuelve de forma pura y determinista los datos de la retícula óptica visual (`Telrad`
 * y/o `Ocular del maletín`), delegando todas las métricas ópticas en `maletinOptico.ts`
 * y `opticaTelescopio.ts`:
 * - Si el objetivo seleccionado es visible (`altitud >= 0°`), centra la retícula en él;
 *   en caso contrario la centra en la dirección actual de la cámara/cenit.
 * - Si el maletín carece de telescopio u ocular activo (`MALETIN_OPTICO_VACIO`), degrada
 *   `'ambas'` → `'telrad'` y `'ocular_maletin'` → `'ninguna'` sin inventar ópticas por defecto.
 */
export function construirDatosReticulaOpticaBoveda({
  modoSolicitado,
  maletinOptico,
  objetivoSeleccionado,
  centroCamara,
}: ParametrosConstruccionReticulaOptica): DatosReticulaOpticaBoveda {
  const modoBase: ModoReticulaVisualBoveda = esModoReticulaVisualValido(modoSolicitado)
    ? modoSolicitado
    : 'ninguna';

  const tren = construirResumenTrenOpticoActivo(maletinOptico ?? MALETIN_OPTICO_VACIO);
  const ocularDisponible = tren.telescopio !== null && tren.ocularA !== null;

  let modoEfectivo: ModoReticulaVisualBoveda = modoBase;
  if (!ocularDisponible) {
    if (modoBase === 'ambas') {
      modoEfectivo = 'telrad';
    } else if (modoBase === 'ocular_maletin') {
      modoEfectivo = 'ninguna';
    }
  }

  const usarObjetivo =
    objetivoSeleccionado !== null &&
    objetivoSeleccionado !== undefined &&
    typeof objetivoSeleccionado.id === 'string' &&
    objetivoSeleccionado.id.trim().length > 0 &&
    Number.isFinite(objetivoSeleccionado.altitud) &&
    Number.isFinite(objetivoSeleccionado.azimut) &&
    objetivoSeleccionado.altitud >= 0;

  const centroAzimut = usarObjetivo
    ? redondear(normalizeDegrees(objetivoSeleccionado.azimut), 3)
    : redondear(
        normalizeDegrees(
          Number.isFinite(centroCamara.azimut) ? centroCamara.azimut : 180
        ),
        3
      );
  const centroAltitud = usarObjetivo
    ? redondear(clamp(objetivoSeleccionado.altitud, 0, 90), 3)
    : redondear(
        clamp(Number.isFinite(centroCamara.altitud) ? centroCamara.altitud : 45, 0, 90),
        3
      );
  const objetivoId = usarObjetivo ? objetivoSeleccionado.id.trim() : null;

  let campoOcularGrados: number | null = null;
  let aumentoOcular: number | null = null;
  let pupilaSalidaMm: number | null = null;
  let etiquetaOcular: string | null = null;

  if (
    ocularDisponible &&
    tren.telescopio &&
    tren.ocularA &&
    (modoEfectivo === 'ocular_maletin' || modoEfectivo === 'ambas')
  ) {
    const evaluacion = evaluarOcularDesdeMaletin(
      tren.telescopio,
      tren.ocularA,
      tren.barlow
    );
    campoOcularGrados = redondear(evaluacion.metricas.campoRealGrados, 4);
    aumentoOcular = redondear(evaluacion.metricas.aumentos, 1);
    pupilaSalidaMm = redondear(evaluacion.metricas.pupilaSalidaMm, 2);

    const focalOcularTxt = `${formatearDecimalEs(tren.ocularA.focalMm, 1)} mm`;
    const barlowTxt = tren.barlow
      ? ` + ${formatearDecimalEs(tren.barlow.factor, 1)}×`
      : '';
    const aumentoTxt = `${Math.round(evaluacion.metricas.aumentos)}×`;
    const campoTxt = formatearCampoGradosEs(evaluacion.metricas.campoRealGrados);
    etiquetaOcular = `${focalOcularTxt}${barlowTxt} · ${aumentoTxt} · ${campoTxt}`;
  }

  return {
    modo: modoEfectivo,
    objetivoId,
    centroAzimut,
    centroAltitud,
    diametrosTelradGrados: DIAMETROS_TELRAD_GRADOS,
    campoOcularGrados,
    aumentoOcular,
    pupilaSalidaMm,
    etiquetaOcular,
  };
}

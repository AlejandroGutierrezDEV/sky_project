import type {
  CalidadCieloCalculada,
  DatosLunares,
  EscalaBortle,
  EstadoNelmEfectivaBoveda,
} from '../../types/astronomy';

export const BORTLE_POR_DEFECTO: EscalaBortle = 4;

/**
 * Magnitud límite cenital a simple vista (NELM) en cielo despejado sin Luna
 * según la escala de cielo oscuro de Bortle (1 a 9).
 */
export const NELM_BASE_POR_BORTLE: Readonly<Record<EscalaBortle, number>> = {
  1: 7.6,
  2: 7.1,
  3: 6.6,
  4: 6.2,
  5: 5.7,
  6: 5.2,
  7: 4.8,
  8: 4.4,
  9: 4.0,
};

export const DESCRIPCIONES_BORTLE: Readonly<Record<EscalaBortle, string>> = {
  1: 'Bortle 1 · Cielo oscuro excelente',
  2: 'Bortle 2 · Cielo oscuro típico',
  3: 'Bortle 3 · Cielo rural',
  4: 'Bortle 4 · Transición rural/suburbana',
  5: 'Bortle 5 · Cielo suburbano',
  6: 'Bortle 6 · Suburbano brillante',
  7: 'Bortle 7 · Transición suburbana/urbana',
  8: 'Bortle 8 · Cielo urbano',
  9: 'Bortle 9 · Centro urbano',
};

export const NIVELES_BORTLE: readonly EscalaBortle[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const PENALIZACION_LUNAR_MAXIMA_MAG = 2.7;
const MAGNITUD_LIMITE_MINIMA = 0.5;
const VEREDICTOS_POR_NIVEL: readonly CalidadCieloCalculada['veredicto'][] = [
  'Malo',
  'Regular',
  'Bueno',
  'Excelente',
];

export function esEscalaBortleValida(valor: unknown): valor is EscalaBortle {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 1 && valor <= 9;
}

export function normalizarEscalaBortle(valor: unknown): EscalaBortle {
  return esEscalaBortleValida(valor) ? valor : BORTLE_POR_DEFECTO;
}

function acotar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor));
}

/**
 * Calcula la calidad real de observación astronómica combinando cobertura nubosa,
 * escala Bortle del observatorio y brillo/altitud de la Luna.
 */
export function calcularCalidadCielo(
  nubesPct: number,
  bortle: EscalaBortle,
  luna: DatosLunares
): CalidadCieloCalculada {
  const nubes = Number.isFinite(nubesPct) ? acotar(nubesPct, 0, 100) : 0;
  const escalaBortle = normalizarEscalaBortle(bortle);
  const iluminacion = Number.isFinite(luna.iluminacion) ? acotar(luna.iluminacion, 0, 1) : 0;
  const altitudGrados = Number.isFinite(luna.altitudGrados)
    ? acotar(luna.altitudGrados, -90, 90)
    : -90;
  const faseNombre =
    typeof luna.faseNombre === 'string' && luna.faseNombre.trim().length > 0
      ? luna.faseNombre.trim()
      : 'Luna';

  const nelmBase = NELM_BASE_POR_BORTLE[escalaBortle];

  let penalizacionLunar = 0;
  if (altitudGrados > 0 && iluminacion > 0) {
    const altitudRadianes = (altitudGrados * Math.PI) / 180;
    const perdidaBruta = PENALIZACION_LUNAR_MAXIMA_MAG * iluminacion * Math.sin(altitudRadianes);
    penalizacionLunar = Number(perdidaBruta.toFixed(2));
  }

  const magnitudLimiteVisible = Number(
    Math.max(MAGNITUD_LIMITE_MINIMA, nelmBase - penalizacionLunar).toFixed(1)
  );

  // Evaluación por nubosidad
  let nivelNubes = 3;
  let motivoNubes = '';
  if (nubes > 65) {
    nivelNubes = 0;
    motivoNubes = `Nubosidad densa (${Math.round(nubes)}%) impide la observación`;
  } else if (nubes > 35) {
    nivelNubes = 1;
    motivoNubes = `Nubosidad parcial (${Math.round(nubes)}%) limita la sesión`;
  } else if (nubes > 15) {
    nivelNubes = 2;
    motivoNubes = `Intervalos de nubes ligeras (${Math.round(nubes)}%)`;
  }

  // Evaluación por interferencia lunar en cielo profundo
  const lunaAltaEIluminada = altitudGrados > 20 && iluminacion > 0.6;
  let nivelLuna = 3;
  let motivoLuna = '';
  if (lunaAltaEIluminada) {
    nivelLuna = 1;
    motivoLuna = `Brillo de ${faseNombre} (${Math.round(iluminacion * 100)}%, alt ${Math.round(
      altitudGrados
    )}°) limita el cielo profundo`;
  } else if (altitudGrados > 0 && penalizacionLunar >= 0.45) {
    nivelLuna = 2;
    motivoLuna = `Presencia de ${faseNombre} (${Math.round(iluminacion * 100)}%) reduce el contraste`;
  }

  // Evaluación por contaminación lumínica (escala Bortle)
  let nivelBortle = 3;
  let motivoBortle = '';
  if (escalaBortle === 9) {
    nivelBortle = 0;
    motivoBortle = 'Contaminación lumínica extrema (Bortle 9)';
  } else if (escalaBortle >= 7) {
    nivelBortle = 1;
    motivoBortle = `Contaminación lumínica urbana (Bortle ${escalaBortle})`;
  } else if (escalaBortle >= 5) {
    nivelBortle = 2;
    motivoBortle = `Contaminación lumínica moderada (Bortle ${escalaBortle})`;
  }

  let nivelFinal = Math.min(nivelNubes, nivelLuna, nivelBortle);

  // Degradación compuesta cuando concurre Luna alta brillante con cielo urbano o nuboso
  if (lunaAltaEIluminada && (nubes > 35 || escalaBortle >= 8)) {
    nivelFinal = 0;
  }

  let motivoPrincipal: string;
  if (nivelFinal === 3) {
    motivoPrincipal =
      altitudGrados <= 0 && iluminacion > 0.5
        ? 'Cielo despejado y oscuro (Luna bajo el horizonte)'
        : 'Cielo despejado y oscuro, óptimo para cielo profundo';
  } else if (nivelNubes <= nivelFinal && motivoNubes) {
    motivoPrincipal = motivoNubes;
  } else if (lunaAltaEIluminada && (nivelFinal <= 1 || nivelLuna <= nivelFinal)) {
    motivoPrincipal = motivoLuna;
  } else if (nivelLuna <= nivelFinal && motivoLuna) {
    motivoPrincipal = motivoLuna;
  } else if (motivoBortle) {
    motivoPrincipal = motivoBortle;
  } else {
    motivoPrincipal = motivoNubes || motivoLuna || 'Condiciones limitadas de observación';
  }

  return {
    magnitudLimiteVisible,
    penalizacionLunar,
    veredicto: VEREDICTOS_POR_NIVEL[nivelFinal],
    motivoPrincipal,
  };
}

export interface ParametrosIndiceNocturno {
  escalaBortle: number;
  nubosidadPorcentaje: number | null;
  iluminacionLunarPorcentaje: number;
  tieneVentanaAstronomica: boolean;
}

export interface ResultadoIndiceNocturno {
  puntuacion: number;
  etiqueta: 'Excepcional' | 'Muy favorable' | 'Moderada' | 'Comprometida';
  resumenBreve: string;
  factorLimitanteTexto: string;
}

const PESO_BORTLE = 0.4;
const PESO_NUBOSIDAD = 0.35;
const PESO_LUNA = 0.15;
const PESO_VENTANA = 0.1;
const PUNTUACION_NUBOSIDAD_NEUTRA = 70;
const PUNTUACION_VENTANA_ASTRONOMICA = 100;
const PUNTUACION_CREPUSCULO_CONTINUO = 45;

function determinarFactorLimitanteNocturno(params: {
  puntuacion: number;
  bortle: number;
  nubosidad: number | null;
  iluminacionLunar: number;
  tieneVentanaAstronomica: boolean;
  puntosBortle: number;
  puntosNubes: number;
  puntosLuna: number;
  puntosVentana: number;
}): string {
  if (params.puntuacion >= 85) {
    return 'Condiciones óptimas de cielo oscuro';
  }

  const perdidaVentana = (100 - params.puntosVentana) * PESO_VENTANA;
  const perdidaNubes = (100 - params.puntosNubes) * PESO_NUBOSIDAD;
  const perdidaLuna = (100 - params.puntosLuna) * PESO_LUNA;
  const perdidaBortle = (100 - params.puntosBortle) * PESO_BORTLE;

  const candidatos: readonly { perdida: number; texto: string }[] = [
    {
      perdida: params.tieneVentanaAstronomica ? 0 : perdidaVentana,
      texto: 'Sin ventana astronómica (crepúsculo)',
    },
    {
      perdida: perdidaNubes,
      texto:
        params.nubosidad === null
          ? 'Sin previsión de nubosidad disponible'
          : params.nubosidad >= 40
            ? `Nubosidad alta prevista (${Math.round(params.nubosidad)} %)`
            : `Nubosidad prevista (${Math.round(params.nubosidad)} %)`,
    },
    {
      perdida: perdidaLuna,
      texto:
        params.iluminacionLunar >= 50
          ? `Brillo lunar intenso (${Math.round(params.iluminacionLunar)} %)`
          : `Brillo lunar (${Math.round(params.iluminacionLunar)} %)`,
    },
    {
      perdida: perdidaBortle,
      texto: `Contaminación lumínica Bortle ${Math.round(params.bortle)}`,
    },
  ];

  let ganador = candidatos[0];
  for (let i = 1; i < candidatos.length; i += 1) {
    if (candidatos[i].perdida > ganador.perdida) {
      ganador = candidatos[i];
    }
  }

  return ganador.perdida > 0 ? ganador.texto : 'Condiciones óptimas de cielo oscuro';
}

/**
 * Calcula un índice compuesto de observación nocturna (0–100) ponderando
 * oscuridad Bortle (40%), despeje de nubes (35%), brillo lunar (15%)
 * y disponibilidad de noche astronómica (10%).
 */
export function calcularIndiceObservacionNocturna(
  parametros: ParametrosIndiceNocturno
): ResultadoIndiceNocturno {
  const bortleSanitizado = Number.isFinite(parametros.escalaBortle)
    ? acotar(parametros.escalaBortle, 1, 9)
    : BORTLE_POR_DEFECTO;
  const puntosBortle = 100 - ((bortleSanitizado - 1) * 90) / 8;

  const nubosidadSanitizada =
    typeof parametros.nubosidadPorcentaje === 'number' &&
    Number.isFinite(parametros.nubosidadPorcentaje)
      ? acotar(parametros.nubosidadPorcentaje, 0, 100)
      : null;
  const puntosNubes =
    nubosidadSanitizada !== null
      ? 100 - nubosidadSanitizada
      : PUNTUACION_NUBOSIDAD_NEUTRA;

  const iluminacionLunar = Number.isFinite(parametros.iluminacionLunarPorcentaje)
    ? acotar(parametros.iluminacionLunarPorcentaje, 0, 100)
    : 0;
  const puntosLuna = 100 - iluminacionLunar * 0.75;

  const puntosVentana = parametros.tieneVentanaAstronomica
    ? PUNTUACION_VENTANA_ASTRONOMICA
    : PUNTUACION_CREPUSCULO_CONTINUO;

  const puntuacionBruta =
    puntosBortle * PESO_BORTLE +
    puntosNubes * PESO_NUBOSIDAD +
    puntosLuna * PESO_LUNA +
    puntosVentana * PESO_VENTANA;

  const puntuacion = Math.round(acotar(puntuacionBruta, 0, 100));
  const factorLimitanteTexto = determinarFactorLimitanteNocturno({
    puntuacion,
    bortle: bortleSanitizado,
    nubosidad: nubosidadSanitizada,
    iluminacionLunar,
    tieneVentanaAstronomica: parametros.tieneVentanaAstronomica,
    puntosBortle,
    puntosNubes,
    puntosLuna,
    puntosVentana,
  });

  if (puntuacion >= 85) {
    return {
      puntuacion,
      etiqueta: 'Excepcional',
      resumenBreve:
        nubosidadSanitizada === null
          ? 'Cielo muy oscuro; confirma la nubosidad local antes de observar'
          : 'Noche óptima para cielo profundo y fotografía astronómica',
      factorLimitanteTexto,
    };
  }

  if (puntuacion >= 75) {
    return {
      puntuacion,
      etiqueta: 'Muy favorable',
      resumenBreve:
        nubosidadSanitizada === null
          ? 'Buenas condiciones estimadas sin previsión de nubes disponible'
          : 'Buenas condiciones para cúmulos, nebulosas y planetas',
      factorLimitanteTexto,
    };
  }

  if (puntuacion >= 45) {
    let resumenBreve = 'Condiciones aceptables para objetos brillantes y planetas';
    if (!parametros.tieneVentanaAstronomica) {
      resumenBreve = 'Crepúsculo prolongado limita el contraste de cielo profundo';
    } else if (nubosidadSanitizada !== null && nubosidadSanitizada > 45) {
      resumenBreve = 'Nubosidad variable; aprovecha claros para Luna y planetas';
    } else if (iluminacionLunar > 60) {
      resumenBreve = 'Brillo lunar apreciable; ideal para Luna, planetas y dobles';
    }
    return {
      puntuacion,
      etiqueta: 'Moderada',
      resumenBreve,
      factorLimitanteTexto,
    };
  }

  const resumenBreve =
    nubosidadSanitizada !== null && nubosidadSanitizada > 65
      ? 'Nubosidad densa dificulta la observación visual esta noche'
      : 'Contraste limitado; prioriza Luna y planetas brillantes';

  return {
    puntuacion,
    etiqueta: 'Comprometida',
    resumenBreve,
    factorLimitanteTexto,
  };
}

const NELM_EFECTIVA_MIN = 1.0;
const NELM_EFECTIVA_MAX = 7.5;

function formatearMagnitudEs(valor: number): string {
  return valor.toFixed(1).replace('.', ',');
}

function sanitizarBortleAcotado(escalaBortle: number): EscalaBortle {
  if (!Number.isFinite(escalaBortle)) {
    return BORTLE_POR_DEFECTO;
  }
  const redondeado = Math.round(acotar(escalaBortle, 1, 9));
  return esEscalaBortleValida(redondeado) ? redondeado : BORTLE_POR_DEFECTO;
}

/**
 * Calcula en `O(1)` el estado real de magnitud límite efectiva (NELM) de la bóveda celeste
 * modulada por la altura solar instantánea:
 * - `alturaSolarGrados >= 0°`: `'diurno'` (`nelmEfectivaActual: null`, `esDiurno: true`), evitando
 *   mostrar una NELM nocturna engañosa a pleno día.
 * - `-6° <= alt < 0°`: `'crepusculo_civil'` (degradación conservadora con referencia orientativa).
 * - `-12° <= alt < -6°`: `'crepusculo_nautico'` (interpolación continua hacia oscuridad nocturna).
 * - `-18° <= alt < -12°`: `'crepusculo_astronomico'` (cercano a `nelmNocturnaReferencia`).
 * - `alt < -18°`: `'noche_astronomica'` (`nelmEfectivaActual = nelmNocturnaReferencia`).
 */
export function calcularNelmEfectivaPorAlturaSolar(
  nelmNocturnaBase: number,
  alturaSolarGrados: number,
  escalaBortle: number
): EstadoNelmEfectivaBoveda {
  const bortleSeguro = sanitizarBortleAcotado(escalaBortle);
  const nelmRespaldoBortle = acotar(
    NELM_BASE_POR_BORTLE[bortleSeguro],
    NELM_EFECTIVA_MIN,
    NELM_EFECTIVA_MAX
  );
  const nelmNocturnaReferencia = Number(
    (Number.isFinite(nelmNocturnaBase)
      ? acotar(nelmNocturnaBase, NELM_EFECTIVA_MIN, NELM_EFECTIVA_MAX)
      : nelmRespaldoBortle
    ).toFixed(1)
  );

  const altSolarSegura = Number.isFinite(alturaSolarGrados)
    ? acotar(alturaSolarGrados, -90, 90)
    : -24;

  const referenciaNocturnaTexto = `Noche: B${bortleSeguro} · ≤ ${formatearMagnitudEs(
    nelmNocturnaReferencia
  )} mag`;

  if (altSolarSegura >= 0) {
    const altRedondeada = Math.max(0, Math.round(altSolarSegura));
    return {
      faseLuminosidad: 'diurno',
      nelmNocturnaReferencia,
      nelmEfectivaActual: null,
      etiquetaPrincipal: `Día · Sol +${altRedondeada}°`,
      subetiquetaReferencia: referenciaNocturnaTexto,
      esDiurno: true,
    };
  }

  if (altSolarSegura < -18) {
    return {
      faseLuminosidad: 'noche_astronomica',
      nelmNocturnaReferencia,
      nelmEfectivaActual: nelmNocturnaReferencia,
      etiquetaPrincipal: `NELM ≤ ${formatearMagnitudEs(
        nelmNocturnaReferencia
      )} mag · B${bortleSeguro}`,
      subetiquetaReferencia: DESCRIPCIONES_BORTLE[bortleSeguro],
      esDiurno: false,
    };
  }

  const pisoCivil = Math.min(1.2, nelmNocturnaReferencia);
  const amplitudTotal = Math.max(0, nelmNocturnaReferencia - pisoCivil);
  const topeCivil = pisoCivil + amplitudTotal * 0.32;
  const topeNautico = pisoCivil + amplitudTotal * 0.78;

  if (altSolarSegura >= -6) {
    const t = acotar(-altSolarSegura / 6, 0, 1);
    const nelmCivil = Number(
      acotar(pisoCivil + (topeCivil - pisoCivil) * t, NELM_EFECTIVA_MIN, nelmNocturnaReferencia).toFixed(1)
    );
    return {
      faseLuminosidad: 'crepusculo_civil',
      nelmNocturnaReferencia,
      nelmEfectivaActual: nelmCivil,
      etiquetaPrincipal: `Crep. civil · ~${formatearMagnitudEs(nelmCivil)} mag`,
      subetiquetaReferencia: referenciaNocturnaTexto,
      esDiurno: false,
    };
  }

  if (altSolarSegura >= -12) {
    const t = acotar((-6 - altSolarSegura) / 6, 0, 1);
    const nelmNautico = Number(
      acotar(
        topeCivil + (topeNautico - topeCivil) * t,
        NELM_EFECTIVA_MIN,
        nelmNocturnaReferencia
      ).toFixed(1)
    );
    return {
      faseLuminosidad: 'crepusculo_nautico',
      nelmNocturnaReferencia,
      nelmEfectivaActual: nelmNautico,
      etiquetaPrincipal: `Crep. náutico · ≤ ${formatearMagnitudEs(nelmNautico)} mag`,
      subetiquetaReferencia: referenciaNocturnaTexto,
      esDiurno: false,
    };
  }

  const t = acotar((-12 - altSolarSegura) / 6, 0, 1);
  const nelmAstronomico = Number(
    acotar(
      topeNautico + (nelmNocturnaReferencia - topeNautico) * t,
      NELM_EFECTIVA_MIN,
      nelmNocturnaReferencia
    ).toFixed(1)
  );
  return {
    faseLuminosidad: 'crepusculo_astronomico',
    nelmNocturnaReferencia,
    nelmEfectivaActual: nelmAstronomico,
    etiquetaPrincipal: `Crep. astron. · ≤ ${formatearMagnitudEs(nelmAstronomico)} mag`,
    subetiquetaReferencia: referenciaNocturnaTexto,
    esDiurno: false,
  };
}

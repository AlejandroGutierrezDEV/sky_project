import type {
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
} from '../../types/astronomy';
import type {
  MapaOListaEvaluacionesObservabilidad,
  MarcadorCatalogoCartaEvaluado,
  ModoPaletaCartaEstelar,
  ObjetoMessierCartaEntrada,
  ObjetoNgcIcCartaEntrada,
  PaletaRenderCartaEstelar,
  ParametrosClaveMemoCartaObservabilidad,
  ParametrosFiltroObjetosCarta,
  ParametrosPoligonoHorizonteCarta,
  PoligonoHorizonteCarta,
  PuntoPlanoCarta,
  ResultadoFiltroObjetosCarta,
} from '../../types/starChart';
import { normalizarEscalaBortle } from './calidadCielo';
import {
  cumpleFiltroObservabilidad,
  ETIQUETA_ESTADO_OBSERVABILIDAD,
} from './observabilidadReal';
import {
  esHorizonteDespejado,
  generarFirmaPerfilHorizonte,
  interpolarAltitudHorizonte,
  normalizarAcimutGrados,
} from './perfilHorizonte';

/** Paso angular por defecto (en grados) para muestrear el horizonte local en la carta estelar (120 segmentos). */
export const PASO_HORIZONTE_CARTA_DEFECTO = 3;

const PASO_HORIZONTE_MINIMO_GRADOS = 1;
const PASO_HORIZONTE_MAXIMO_GRADOS = 15;
const PUPILA_SIMPLE_VISTA_MAX_MM = 7;

const PALETAS_CARTA_ESTELAR: Readonly<Record<ModoPaletaCartaEstelar, PaletaRenderCartaEstelar>> = {
  oscuro: {
    modo: 'oscuro',
    fondoLienzo: '#020617',
    fondoCupula: '#071128',
    bordeCupula: 'rgba(148, 163, 184, 0.72)',
    rejillaPrincipal: 'rgba(148, 163, 184, 0.28)',
    rejillaSecundaria: 'rgba(148, 163, 184, 0.16)',
    lineaHorizonteRelleno: 'rgba(15, 23, 42, 0.62)',
    lineaHorizonteTrazo: 'rgba(245, 158, 11, 0.85)',
    estrellaColor: '#f8fafc',
    constelacionTrazo: 'rgba(56, 189, 248, 0.42)',
    dsoVisibleTrazo: '#22d3ee',
    dsoRetoTrazo: '#f59e0b',
    etiquetaTexto: 'rgba(241, 245, 249, 0.92)',
    etiquetaFondo: 'rgba(2, 6, 23, 0.86)',
    cardinalTexto: '#cbd5e1',
    esAhorroTinta: false,
  },
  claro: {
    modo: 'claro',
    fondoLienzo: '#f8fafc',
    fondoCupula: '#0e1d38',
    bordeCupula: '#0f172a',
    rejillaPrincipal: 'rgba(186, 230, 253, 0.30)',
    rejillaSecundaria: 'rgba(186, 230, 253, 0.16)',
    lineaHorizonteRelleno: 'rgba(15, 23, 42, 0.54)',
    lineaHorizonteTrazo: 'rgba(217, 119, 6, 0.88)',
    estrellaColor: '#f8fafc',
    constelacionTrazo: 'rgba(125, 211, 252, 0.48)',
    dsoVisibleTrazo: '#38bdf8',
    dsoRetoTrazo: '#fbbf24',
    etiquetaTexto: 'rgba(248, 250, 252, 0.95)',
    etiquetaFondo: 'rgba(9, 19, 38, 0.88)',
    cardinalTexto: '#0f172a',
    esAhorroTinta: false,
  },
  rojo: {
    modo: 'rojo',
    fondoLienzo: '#000000',
    fondoCupula: '#000000',
    bordeCupula: '#cc0000',
    rejillaPrincipal: 'rgba(204, 0, 0, 0.34)',
    rejillaSecundaria: 'rgba(153, 0, 0, 0.22)',
    lineaHorizonteRelleno: 'rgba(127, 0, 0, 0.36)',
    lineaHorizonteTrazo: '#dc0000',
    estrellaColor: '#ff0000',
    constelacionTrazo: 'rgba(220, 0, 0, 0.45)',
    dsoVisibleTrazo: '#ef0000',
    dsoRetoTrazo: '#990000',
    etiquetaTexto: '#ef0000',
    etiquetaFondo: 'rgba(0, 0, 0, 0.92)',
    cardinalTexto: '#ef0000',
    esAhorroTinta: false,
  },
  impresion_a4: {
    modo: 'impresion_a4',
    fondoLienzo: '#ffffff',
    fondoCupula: '#ffffff',
    bordeCupula: '#0f172a',
    rejillaPrincipal: '#94a3b8',
    rejillaSecundaria: '#cbd5e1',
    lineaHorizonteRelleno: 'rgba(148, 163, 184, 0.22)',
    lineaHorizonteTrazo: '#334155',
    estrellaColor: '#0f172a',
    constelacionTrazo: '#64748b',
    dsoVisibleTrazo: '#0f172a',
    dsoRetoTrazo: '#475569',
    etiquetaTexto: '#0f172a',
    etiquetaFondo: 'rgba(255, 255, 255, 0.92)',
    cardinalTexto: '#0f172a',
    esAhorroTinta: true,
  },
};

function esPuntoPlanoValido(punto: PuntoPlanoCarta | null | undefined): punto is PuntoPlanoCarta {
  return (
    punto !== null &&
    punto !== undefined &&
    typeof punto.x === 'number' &&
    typeof punto.y === 'number' &&
    Number.isFinite(punto.x) &&
    Number.isFinite(punto.y)
  );
}

function esListaEvaluaciones(
  fuente: MapaOListaEvaluacionesObservabilidad
): fuente is ReadonlyArray<EvaluacionObservabilidadObjeto> {
  return Array.isArray(fuente);
}

function indexarEvaluacionesPorId(
  fuente: MapaOListaEvaluacionesObservabilidad | null | undefined
): Readonly<Record<string, EvaluacionObservabilidadObjeto>> {
  if (!fuente) {
    return {};
  }
  if (esListaEvaluaciones(fuente)) {
    const mapa: Record<string, EvaluacionObservabilidadObjeto> = {};
    for (const evaluacion of fuente) {
      if (evaluacion && typeof evaluacion.id === 'string' && evaluacion.id.length > 0) {
        mapa[evaluacion.id] = evaluacion;
      }
    }
    return mapa;
  }
  return fuente;
}

function formatearCoordenadaDosDecimales(valor: number): string {
  if (!Number.isFinite(valor)) {
    return '0.00';
  }
  const redondeado = Math.round(valor * 100) / 100;
  const sinCeroNegativo = Object.is(redondeado, -0) || redondeado === 0 ? 0 : redondeado;
  return sinCeroNegativo.toFixed(2);
}

function extraerNumeroFinito(...candidatos: ReadonlyArray<number | null | undefined>): number | null {
  for (const valor of candidatos) {
    if (typeof valor === 'number' && Number.isFinite(valor)) {
      return valor;
    }
  }
  return null;
}

function resolverNombreMessier(objeto: ObjetoMessierCartaEntrada): string {
  const comun = objeto.nombreComun?.trim();
  if (comun) return comun;
  const nombre = objeto.nombre?.trim();
  if (nombre) return nombre;
  const ngc = objeto.nombreNGC?.trim();
  if (ngc) return ngc;
  return objeto.id;
}

function resolverNombreNgcIc(objeto: ObjetoNgcIcCartaEntrada): string {
  const comun = objeto.nombreComun?.trim();
  if (comun) return comun;
  const nombre = objeto.nombre?.trim();
  if (nombre) return nombre;
  const designacion = objeto.designacion?.trim();
  if (designacion) return designacion;
  return objeto.id;
}

/**
 * Calcula el polígono anular cerrado del horizonte local proyectado sobre la carta estelar,
 * muestreando de `0°` a `360°` con envoltura circular sobre el Norte y desacoplado de la
 * orientación (espejo E–O, hemisferio sur o rotación) mediante la función `proyectar`.
 */
export function calcularPoligonoHorizonteCarta(
  parametros: ParametrosPoligonoHorizonteCarta
): PoligonoHorizonteCarta {
  const { perfilHorizonte, pasoGrados, proyectar } = parametros;
  const firmaPerfil = generarFirmaPerfilHorizonte(perfilHorizonte);

  if (!perfilHorizonte || esHorizonteDespejado(perfilHorizonte) || firmaPerfil === 'despejado') {
    return {
      activo: false,
      firmaPerfil: 'despejado',
      puntosHorizonte: [],
      puntosBordeExterior: [],
      altitudMediaGrados: 0,
      altitudMaximaGrados: 0,
    };
  }

  const pasoCrudo =
    typeof pasoGrados === 'number' && Number.isFinite(pasoGrados)
      ? pasoGrados
      : PASO_HORIZONTE_CARTA_DEFECTO;
  const paso = Math.min(
    PASO_HORIZONTE_MAXIMO_GRADOS,
    Math.max(PASO_HORIZONTE_MINIMO_GRADOS, pasoCrudo)
  );

  // Construimos las muestras únicas en [0, 360) y cerramos explícitamente con 360° (= 0°)
  const azimutsMuestra: number[] = [];
  for (let az = 0; az < 360; az += paso) {
    azimutsMuestra.push(az);
  }

  let sumaAltitudes = 0;
  let altitudMaxima = 0;
  const muestrasBase: Array<{ azimutGrados: number; altitudGrados: number }> = [];

  for (const az of azimutsMuestra) {
    const azNorm = normalizarAcimutGrados(az);
    const altCruda = interpolarAltitudHorizonte(azNorm, perfilHorizonte);
    const altitud = Number.isFinite(altCruda) && altCruda > 0 ? altCruda : 0;
    sumaAltitudes += altitud;
    if (altitud > altitudMaxima) {
      altitudMaxima = altitud;
    }
    muestrasBase.push({ azimutGrados: azNorm, altitudGrados: altitud });
  }

  if (altitudMaxima <= 0 || muestrasBase.length === 0) {
    return {
      activo: false,
      firmaPerfil: 'despejado',
      puntosHorizonte: [],
      puntosBordeExterior: [],
      altitudMediaGrados: 0,
      altitudMaximaGrados: 0,
    };
  }

  const muestrasCerradas = [...muestrasBase, muestrasBase[0]];
  const puntosHorizonte: PuntoPlanoCarta[] = [];
  const puntosBordeExterior: PuntoPlanoCarta[] = [];

  for (const muestra of muestrasCerradas) {
    const puntoHorizonte = proyectar({
      azimutGrados: muestra.azimutGrados,
      altitudGrados: muestra.altitudGrados,
    });
    const puntoExterior = proyectar({
      azimutGrados: muestra.azimutGrados,
      altitudGrados: 0,
    });

    if (esPuntoPlanoValido(puntoHorizonte) && esPuntoPlanoValido(puntoExterior)) {
      puntosHorizonte.push({ x: puntoHorizonte.x, y: puntoHorizonte.y });
      puntosBordeExterior.push({ x: puntoExterior.x, y: puntoExterior.y });
    }
  }

  if (puntosHorizonte.length < 3) {
    return {
      activo: false,
      firmaPerfil,
      puntosHorizonte: [],
      puntosBordeExterior: [],
      altitudMediaGrados: 0,
      altitudMaximaGrados: 0,
    };
  }

  // Garantiza cierre explícito incluso si la función `proyectar` omitió el primer punto (az = 0°)
  const primeroHor = puntosHorizonte[0];
  const ultimoHor = puntosHorizonte[puntosHorizonte.length - 1];
  const primeroExt = puntosBordeExterior[0];
  const ultimoExt = puntosBordeExterior[puntosBordeExterior.length - 1];
  if (
    primeroHor.x !== ultimoHor.x ||
    primeroHor.y !== ultimoHor.y ||
    primeroExt.x !== ultimoExt.x ||
    primeroExt.y !== ultimoExt.y
  ) {
    puntosHorizonte.push({ x: primeroHor.x, y: primeroHor.y });
    puntosBordeExterior.push({ x: primeroExt.x, y: primeroExt.y });
  }

  const altitudMediaGrados = Number((sumaAltitudes / muestrasBase.length).toFixed(1));
  const altitudMaximaGrados = Number(altitudMaxima.toFixed(1));

  return {
    activo: true,
    firmaPerfil,
    puntosHorizonte,
    puntosBordeExterior,
    altitudMediaGrados,
    altitudMaximaGrados,
  };
}

/**
 * Genera una clave determinista de memoización para la capa de observabilidad real
 * de la carta estelar, anclada al día civil IANA y completamente aislada del reloj
 * por segundo del Time-Lapse.
 */
export function generarClaveMemoCartaObservabilidad(
  parametros: ParametrosClaveMemoCartaObservabilidad
): string {
  const claveDia = parametros.claveDiaCivil.trim() || 'sin-fecha';
  const zona = parametros.zonaHorariaIana.trim() || 'UTC';
  const lat = formatearCoordenadaDosDecimales(parametros.latitud);
  const lon = formatearCoordenadaDosDecimales(parametros.longitud);
  const bortle = normalizarEscalaBortle(parametros.escalaBortle);

  const lunaCruda = Number.isFinite(parametros.iluminacionLunarPorcentaje)
    ? parametros.iluminacionLunarPorcentaje
    : 0;
  const lunaPaso5 = Math.min(100, Math.max(0, Math.round(lunaCruda / 5) * 5));

  const aperturaClave =
    parametros.aperturaMm !== null &&
    Number.isFinite(parametros.aperturaMm) &&
    parametros.aperturaMm > PUPILA_SIMPLE_VISTA_MAX_MM
      ? String(Math.round(parametros.aperturaMm))
      : 'vista';

  const firmaHorizonte = parametros.firmaPerfilHorizonte.trim() || 'despejado';

  return [
    claveDia,
    zona,
    lat,
    lon,
    `b${bortle}`,
    `l${lunaPaso5}`,
    `a${aperturaClave}`,
    firmaHorizonte,
  ].join('|');
}

/**
 * Filtra y enriquece los catálogos Messier y NGC/IC con su estado de observabilidad real
 * sin asumir tamaños fijos de catálogo ni inventar telescopios cuando no hay apertura activa.
 */
export function filtrarYEnriquecerObjetosCarta(
  parametros: ParametrosFiltroObjetosCarta
): ResultadoFiltroObjetosCarta {
  const {
    objetosMessier,
    objetosNgcIc,
    evaluacionesMessier,
    evaluacionesNgcIc,
    filtro,
    aperturaMm,
  } = parametros;

  const mapaMessier = indexarEvaluacionesPorId(evaluacionesMessier);
  const mapaNgcIc = indexarEvaluacionesPorId(evaluacionesNgcIc);

  const modoSimpleVista =
    aperturaMm === null ||
    !Number.isFinite(aperturaMm) ||
    aperturaMm <= PUPILA_SIMPLE_VISTA_MAX_MM;

  const visibles: MarcadorCatalogoCartaEvaluado[] = [];
  let totalBloqueadosHorizonte = 0;
  let totalNoAlcanzaHorizonte = 0;

  const procesarObjeto = (
    catalogo: 'messier' | 'ngc_ic',
    id: string,
    nombre: string,
    raHoras: number,
    decGrados: number,
    magnitud: number | null,
    evaluacion: EvaluacionObservabilidadObjeto | undefined
  ): void => {
    const estadoObservabilidad: EstadoObservabilidadReal = evaluacion
      ? evaluacion.estado
      : 'sin_datos';
    const observableEstaNoche = evaluacion ? Boolean(evaluacion.observableEstaNoche) : false;
    const altitudMaximaGrados =
      evaluacion && Number.isFinite(evaluacion.altitudMaximaGrados)
        ? evaluacion.altitudMaximaGrados
        : 0;
    const ocultoPorHorizonte =
      estadoObservabilidad === 'oculta_horizonte' ||
      estadoObservabilidad === 'parcial_horizonte';

    if (ocultoPorHorizonte) {
      totalBloqueadosHorizonte += 1;
    }
    if (estadoObservabilidad === 'no_alcanza_horizonte') {
      totalNoAlcanzaHorizonte += 1;
    }

    if (!cumpleFiltroObservabilidad(evaluacion, filtro)) {
      return;
    }

    const etiquetaCorta =
      evaluacion && evaluacion.etiquetaCorta.trim().length > 0
        ? evaluacion.etiquetaCorta.trim()
        : ETIQUETA_ESTADO_OBSERVABILIDAD[estadoObservabilidad];

    visibles.push({
      id,
      catalogo,
      nombre,
      raHoras,
      decGrados,
      magnitud,
      estadoObservabilidad,
      observableEstaNoche,
      altitudMaximaGrados,
      ocultoPorHorizonte,
      etiquetaCorta,
    });
  };

  for (const obj of objetosMessier) {
    const raHoras = extraerNumeroFinito(obj.raHoras, obj.ra) ?? 0;
    const decGrados = extraerNumeroFinito(obj.decGrados, obj.dec) ?? 0;
    const magnitud = extraerNumeroFinito(obj.magnitud, obj.mag);
    procesarObjeto(
      'messier',
      obj.id,
      resolverNombreMessier(obj),
      raHoras,
      decGrados,
      magnitud,
      mapaMessier[obj.id]
    );
  }

  for (const obj of objetosNgcIc) {
    const raHoras = extraerNumeroFinito(obj.raHoras, obj.ra) ?? 0;
    const decGrados = extraerNumeroFinito(obj.decGrados, obj.dec) ?? 0;
    const magnitud = extraerNumeroFinito(obj.magnitud, obj.mag);
    procesarObjeto(
      'ngc_ic',
      obj.id,
      resolverNombreNgcIc(obj),
      raHoras,
      decGrados,
      magnitud,
      mapaNgcIc[obj.id]
    );
  }

  const totalCatalogo = objetosMessier.length + objetosNgcIc.length;

  return {
    visibles,
    resumen: {
      filtroAplicado: filtro,
      totalCatalogo,
      totalVisibles: visibles.length,
      totalOcultosPorFiltro: totalCatalogo - visibles.length,
      totalBloqueadosHorizonte,
      totalNoAlcanzaHorizonte,
      modoSimpleVista,
    },
  };
}

/**
 * Construye una copia inmutable de la paleta de renderizado de la carta estelar para
 * los modos visuales (`oscuro`, `claro`, `rojo` puro sin canales G/B) e `impresion_a4`
 * (fondo blanco de alto contraste y ahorro de tóner).
 */
export function construirPaletaCartaEstelar(
  modo: ModoPaletaCartaEstelar
): PaletaRenderCartaEstelar {
  return { ...PALETAS_CARTA_ESTELAR[modo] };
}

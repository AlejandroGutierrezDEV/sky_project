import type {
  CategoriaAstroObjetivo,
  MetadatosExportacionSesion,
  NivelRiesgoLunarPlan,
  ObjetivoPlanificado,
  RegistroObservacion,
  ResumenVentanaPlanObjetivo,
} from '../types/astronomy';
import { compararResumenVentanaPlan } from './astronomia/curvaAltitud';
import {
  formatearHoraEnZona,
  normalizarZonaHoraria,
  obtenerClaveDiaCivil,
} from './lunarCalculations';

const ETIQUETA_CATEGORIA: Readonly<Record<CategoriaAstroObjetivo, string>> = {
  messier: 'Messier',
  estrella: 'Estrella',
  planeta: 'Planeta',
};

const ETIQUETA_CATEGORIA_CUADERNO: Readonly<
  Record<RegistroObservacion['categoriaAstro'], string>
> = {
  planeta: 'Planeta',
  estrella: 'Estrella',
  messier: 'Messier',
  constelacion: 'Constelación',
  luna: 'Luna',
};

const ETIQUETA_RIESGO_LUNAR: Readonly<Record<NivelRiesgoLunarPlan, string>> = {
  bajo: 'Bajo',
  moderado: 'Moderado',
  alto: 'Alto',
};

export function formatearEtiquetaRiesgoLunar(riesgo: NivelRiesgoLunarPlan): string {
  return ETIQUETA_RIESGO_LUNAR[riesgo];
}

export function formatearVentanaOptimaPlan(
  resumen: Pick<ResumenVentanaPlanObjetivo, 'horaInicioOptima' | 'horaFinOptima'>
): string {
  if (resumen.horaInicioOptima && resumen.horaFinOptima) {
    return `${resumen.horaInicioOptima}–${resumen.horaFinOptima}`;
  }
  return 'Sin ventana óptima';
}

/**
 * Ordena los objetivos del plan según orden cronológico de ataque nocturno:
 * `horaInicioOptima` ascendente (desempate por `horaCulminacion`), dejando al final
 * los objetivos sin ventana óptima.
 */
export function ordenarObjetivosPorVentanaOptima(
  objetivos: readonly ObjetivoPlanificado[],
  resumenesPorId: ReadonlyMap<string, ResumenVentanaPlanObjetivo>
): ObjetivoPlanificado[] {
  return [...objetivos].sort((a, b) => {
    const resA = resumenesPorId.get(a.id);
    const resB = resumenesPorId.get(b.id);
    if (resA && resB) {
      return compararResumenVentanaPlan(resA, resB);
    }
    if (resA && !resB) return -1;
    if (!resA && resB) return 1;
    return 0;
  });
}

/**
 * Formatea Ascensión Recta (horas decimales) a formato "HHh MM.Mm".
 */
export function formatearRA(raHoras: number): string {
  if (!Number.isFinite(raHoras)) return '—';
  const normalizada = ((raHoras % 24) + 24) % 24;
  let horas = Math.floor(normalizada);
  let minutos = Math.round((normalizada - horas) * 600) / 10;
  if (minutos >= 60) {
    minutos = 0;
    horas = (horas + 1) % 24;
  }
  const hStr = String(horas).padStart(2, '0');
  const mStr = minutos.toFixed(1).padStart(4, '0');
  return `${hStr}h ${mStr}m`;
}

/**
 * Formatea Declinación (grados decimales) a formato "+DD° MM'".
 */
export function formatearDec(decGrados: number): string {
  if (!Number.isFinite(decGrados)) return '—';
  const signo = decGrados >= 0 ? '+' : '-';
  const abs = Math.abs(decGrados);
  let grados = Math.floor(abs);
  let minutos = Math.round((abs - grados) * 60);
  if (minutos >= 60) {
    minutos = 0;
    grados += 1;
  }
  const gStr = String(grados).padStart(2, '0');
  const mStr = String(minutos).padStart(2, '0');
  return `${signo}${gStr}° ${mStr}'`;
}

function escaparCeldaMarkdown(texto: string): string {
  return texto.replace(/\r?\n/g, ' ').replace(/\|/g, '\\|').trim();
}

function formatearFechaArchivo(fecha: Date, timezone: string): string {
  const valida = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  const tzSegura = normalizarZonaHoraria(timezone);
  return obtenerClaveDiaCivil(valida, tzSegura);
}

function formatearFechaLegible(fecha: Date, timezone: string): string {
  const valida = Number.isNaN(fecha.getTime()) ? new Date() : fecha;
  const tzSegura = normalizarZonaHoraria(timezone);
  try {
    return new Intl.DateTimeFormat('es-ES', {
      dateStyle: 'full',
      timeZone: tzSegura,
    }).format(valida);
  } catch {
    return formatearFechaArchivo(valida, tzSegura);
  }
}

/**
 * Formatea la etiqueta horaria de culminación de un objetivo planificado
 * en la zona horaria IANA del observatorio.
 */
export function formatearEtiquetaCulminacionEnZona(
  objetivo: ObjetivoPlanificado,
  timezone: string
): string {
  if (objetivo.estadoVisibilidad === 'nunca_sale' || !objetivo.horaCulminacion) {
    return objetivo.etiquetaHoraria;
  }

  const tzSegura = normalizarZonaHoraria(timezone);
  const horaLocal = formatearHoraEnZona(objetivo.horaCulminacion, tzSegura);
  const altRedondeada = Math.round(objetivo.altitudMaximaGrados);

  if (objetivo.estadoVisibilidad === 'optimo_noche') {
    return `${horaLocal} (Alt. máx ${altRedondeada}°)`;
  }

  const esAnochecer = objetivo.etiquetaHoraria.toLowerCase().includes('anochecer');
  return esAnochecer
    ? `Tras el anochecer (poniéndose · Culm. ${horaLocal})`
    : `Antes del amanecer (saliendo · Culm. ${horaLocal})`;
}

/**
 * Genera el contenido completo en formato Markdown (.md) de la hoja de observación nocturna.
 * Cuando recibe `resumenesVentana`, ordena los objetivos por orden cronológico de ataque
 * (`horaInicioOptima` → `horaCulminacion`) e incluye ventana óptima IANA, altura máx. y riesgo lunar.
 */
export function generarMarkdownSesion(
  objetivos: readonly ObjetivoPlanificado[],
  metadatos: MetadatosExportacionSesion,
  timezone: string = metadatos.timezone,
  resumenesVentana?: ReadonlyMap<string, ResumenVentanaPlanObjetivo>,
  claveDiaCivil?: string
): string {
  const tzSegura = normalizarZonaHoraria(timezone ?? metadatos.timezone);
  const claveDiaEfectiva =
    claveDiaCivil && claveDiaCivil.trim().length > 0
      ? claveDiaCivil.trim()
      : formatearFechaArchivo(metadatos.fecha, tzSegura);
  const fechaLegible = formatearFechaLegible(metadatos.fecha, tzSegura);
  const ubicacionLimpia = metadatos.ubicacionNombre.trim() || 'Observatorio sin nombre';
  const faseLimpia = metadatos.faseLunar.trim() || 'Sin datos';
  const bortleSeguro = Number.isFinite(metadatos.bortle) ? Math.round(metadatos.bortle) : 4;
  const observados = objetivos.filter((o) => o.observado).length;

  const lineas: string[] = [
    '# Hoja de Observación Nocturna — SkyProject',
    '',
    `- **Fecha:** ${fechaLegible}`,
    `- **Fecha civil:** ${claveDiaEfectiva}`,
    `- **Ubicación:** ${ubicacionLimpia}`,
    `- **Zona horaria:** ${tzSegura}`,
    `- **Escala Bortle:** Bortle ${bortleSeguro}`,
    `- **Fase lunar:** ${faseLimpia}`,
    `- **Progreso:** ${observados} / ${objetivos.length} observados`,
    '',
  ];

  if (objetivos.length === 0) {
    lineas.push('_No hay objetivos añadidos en esta sesión._', '');
    return lineas.join('\n');
  }

  if (resumenesVentana && resumenesVentana.size > 0) {
    const objetivosOrdenados = ordenarObjetivosPorVentanaOptima(objetivos, resumenesVentana);

    lineas.push(
      `## Orden sugerido de observación (ventanas óptimas en ${tzSegura})`,
      '',
      `| Estado | Objeto | Categoría | Ventana óptima (${tzSegura}) | Culminación | Altitud máx. (°) | Riesgo lunar | Coordenadas (AR / Dec) | Notas |`,
      '| --- | --- | --- | --- | --- | ---: | --- | --- | --- |'
    );

    for (const obj of objetivosOrdenados) {
      const resumen = resumenesVentana.get(obj.id);
      const casilla = obj.observado ? '- [x]' : '- [ ]';
      const tituloAstro =
        obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
          ? obj.nombre
          : `${obj.codigo} · ${obj.nombre}`;
      const categoria = ETIQUETA_CATEGORIA[obj.categoria];
      const ventanaTexto = resumen ? formatearVentanaOptimaPlan(resumen) : 'Sin ventana óptima';
      const culminacionTexto = resumen
        ? resumen.horaCulminacion
        : formatearEtiquetaCulminacionEnZona(obj, tzSegura);
      const altitudMaxTexto = `${Math.round(
        resumen ? resumen.altitudMaximaGrados : obj.altitudMaximaGrados
      )}°`;
      const riesgoTexto = resumen ? formatearEtiquetaRiesgoLunar(resumen.riesgoLunar) : 'Bajo';
      const coords = `AR ${formatearRA(obj.raHoras)} / Dec ${formatearDec(obj.decGrados)}`;
      const notas = obj.notas && obj.notas.trim().length > 0 ? obj.notas : '—';

      lineas.push(
        `| ${casilla} | ${escaparCeldaMarkdown(tituloAstro)} | ${categoria} | ${escaparCeldaMarkdown(ventanaTexto)} | ${escaparCeldaMarkdown(culminacionTexto)} | ${altitudMaxTexto} | ${riesgoTexto} | ${coords} | ${escaparCeldaMarkdown(notas)} |`
      );
    }

    lineas.push('');
    return lineas.join('\n');
  }

  lineas.push(
    '## Lista de objetivos (ordenados por culminación nocturna)',
    '',
    '| Estado | Astro | Categoría | Constelación | Mag | Coordenadas (AR / Dec) | Hora óptima / Culminación | Notas |',
    '| --- | --- | --- | --- | ---: | --- | --- | --- |'
  );

  for (const obj of objetivos) {
    const casilla = obj.observado ? '- [x]' : '- [ ]';
    const tituloAstro =
      obj.nombre.toLowerCase() === obj.codigo.toLowerCase()
        ? obj.nombre
        : `${obj.codigo} · ${obj.nombre}`;
    const categoria = ETIQUETA_CATEGORIA[obj.categoria];
    const constelacion = obj.constelacion || '—';
    const mag = Number.isFinite(obj.magnitud) ? obj.magnitud.toFixed(1) : '—';
    const coords = `AR ${formatearRA(obj.raHoras)} / Dec ${formatearDec(obj.decGrados)}`;
    const etiquetaHoraria = formatearEtiquetaCulminacionEnZona(obj, tzSegura);
    const notas = obj.notas && obj.notas.trim().length > 0 ? obj.notas : '—';

    lineas.push(
      `| ${casilla} | ${escaparCeldaMarkdown(tituloAstro)} | ${categoria} | ${escaparCeldaMarkdown(constelacion)} | ${mag} | ${coords} | ${escaparCeldaMarkdown(etiquetaHoraria)} | ${escaparCeldaMarkdown(notas)} |`
    );
  }

  lineas.push('');
  return lineas.join('\n');
}

/**
 * Descarga la hoja de observación nocturna como archivo Markdown (.md)
 * difiriendo la revocación de la URL del Blob para compatibilidad con WebViews móviles.
 */
export function descargarSesionMarkdown(
  objetivos: ObjetivoPlanificado[],
  metadatos: MetadatosExportacionSesion,
  timezone: string = metadatos.timezone,
  resumenesVentana?: ReadonlyMap<string, ResumenVentanaPlanObjetivo>,
  claveDiaCivil?: string
): void {
  const tzSegura = normalizarZonaHoraria(timezone ?? metadatos.timezone);
  const sufijoFecha =
    claveDiaCivil && claveDiaCivil.trim().length > 0
      ? claveDiaCivil.trim()
      : formatearFechaArchivo(metadatos.fecha, tzSegura);
  const contenido = generarMarkdownSesion(
    objetivos,
    metadatos,
    tzSegura,
    resumenesVentana,
    sufijoFecha
  );
  const blob = new Blob([contenido], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  let descargaDisparada = false;
  try {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `sesion-observacion-${sufijoFecha}.md`;
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    descargaDisparada = true;
  } finally {
    if (descargaDisparada) {
      const revocar = () => {
        URL.revokeObjectURL(url);
      };
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        window.setTimeout(revocar, 1500);
      } else {
        globalThis.setTimeout(revocar, 1500);
      }
    } else {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * Prepara la vista imprimible dedicada (hoja @media print) y lanza la impresión/exportación a PDF.
 */
export function imprimirHojaObservacionPDF(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const cuerpo = document.body;
  cuerpo.classList.add('imprimiendo-sesion');

  const restaurar = () => {
    cuerpo.classList.remove('imprimiendo-sesion');
    window.removeEventListener('afterprint', restaurar);
  };

  window.addEventListener('afterprint', restaurar, { once: true });

  try {
    window.print();
  } finally {
    // Garantiza limpieza incluso en entornos donde afterprint no se dispara de forma síncrona
    window.setTimeout(restaurar, 500);
  }
}

/**
 * Formatea la fecha y hora de un registro del cuaderno usando siempre su zona horaria IANA.
 */
export function formatearFechaHoraRegistroIANA(
  fechaIso: string,
  timezone: string,
  latitud?: number,
  longitud?: number
): string {
  const fecha = new Date(fechaIso);
  const tzSegura = normalizarZonaHoraria(timezone, latitud, longitud);
  if (Number.isNaN(fecha.getTime())) {
    return `— (${tzSegura})`;
  }

  try {
    const formateado = new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: tzSegura,
    }).format(fecha);
    return `${formateado} (${tzSegura})`;
  } catch {
    return `${obtenerClaveDiaCivil(fecha, tzSegura)} ${formatearHoraEnZona(fecha, tzSegura)} (${tzSegura})`;
  }
}

/**
 * Genera el contenido Markdown (.md) de la bitácora completa del Cuaderno de Campo Astronómico.
 */
export function generarMarkdownCuaderno(
  registros: readonly RegistroObservacion[]
): string {
  const unicos = new Set<string>();
  const messierUnicos = new Set<string>();

  for (const registro of registros) {
    unicos.add(registro.astroId.trim().toLowerCase());
    if (registro.categoriaAstro === 'messier') {
      messierUnicos.add(registro.astroId.trim().toUpperCase());
    }
  }

  const lineas: string[] = [
    '# Cuaderno de Campo Astronómico — SkyProject',
    '',
    `- **Total de observaciones:** ${registros.length}`,
    `- **Objetos distintos observados:** ${unicos.size}`,
    `- **Progreso Messier:** ${messierUnicos.size} / 110`,
    '',
  ];

  if (registros.length === 0) {
    lineas.push('_Aún no hay observaciones registradas en el cuaderno._', '');
    return lineas.join('\n');
  }

  lineas.push(
    '## Bitácora de observaciones',
    '',
    '| Fecha y hora (IANA) | Astro | Categoría | Observatorio | Bortle | Seeing | Equipo | Notas |',
    '| --- | --- | --- | --- | ---: | ---: | --- | --- |'
  );

  for (const registro of registros) {
    const fechaFormateada = formatearFechaHoraRegistroIANA(
      registro.fechaIso,
      registro.timezone,
      registro.latitud,
      registro.longitud
    );
    const categoria = ETIQUETA_CATEGORIA_CUADERNO[registro.categoriaAstro];
    const observatorio = `${registro.observatorioNombre} (${registro.latitud.toFixed(2)}°, ${registro.longitud.toFixed(2)}°)`;
    const seeingTexto = `${registro.seeing}/5`;
    const equipo =
      registro.equipoUsado && registro.equipoUsado.trim().length > 0
        ? registro.equipoUsado
        : '—';
    const notas = registro.notas.trim().length > 0 ? registro.notas : '—';

    lineas.push(
      `| ${escaparCeldaMarkdown(fechaFormateada)} | ${escaparCeldaMarkdown(registro.nombreAstro)} | ${categoria} | ${escaparCeldaMarkdown(observatorio)} | ${Math.round(registro.bortle)} | ${seeingTexto} | ${escaparCeldaMarkdown(equipo)} | ${escaparCeldaMarkdown(notas)} |`
    );
  }

  lineas.push('');
  return lineas.join('\n');
}

/**
 * Descarga el Cuaderno de Campo Astronómico como archivo Markdown (.md),
 * difiriendo la revocación de `URL.revokeObjectURL` 1500 ms para WebView/Capacitor.
 */
export function exportarCuadernoMarkdown(
  registros: readonly RegistroObservacion[]
): void {
  const contenido = generarMarkdownCuaderno(registros);
  const blob = new Blob([contenido], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const registroReciente = registros[0];
  const sufijoFecha = registroReciente
    ? registroReciente.claveDiaCivil
    : obtenerClaveDiaCivil(new Date(), 'UTC');

  let descargaDisparada = false;
  try {
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `cuaderno-campo-astronomico-${sufijoFecha}.md`;
    enlace.rel = 'noopener';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    descargaDisparada = true;
  } finally {
    if (descargaDisparada) {
      const revocar = () => {
        URL.revokeObjectURL(url);
      };
      if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
        window.setTimeout(revocar, 1500);
      } else {
        globalThis.setTimeout(revocar, 1500);
      }
    } else {
      URL.revokeObjectURL(url);
    }
  }
}

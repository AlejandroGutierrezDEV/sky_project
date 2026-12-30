import type { ConsoleMessage, Locator, Page } from '@playwright/test';
import { configurarMockOpenMeteo, type PerfilRedOpenMeteo } from './mockOpenMeteo.ts';

export interface ViolacionContencion {
  selector: string;
  texto: string;
  borde: 'izquierdo' | 'derecho' | 'superior' | 'inferior';
  excesoPx: number;
}

export interface ColisionRects {
  textoA: string;
  textoB: string;
  solapeAnchoPx: number;
  solapeAltoPx: number;
}

export interface ResultadoEscaneoFiltroRojo {
  pixelesEvaluados: number;
  pixelesInfractorColor: number;
  muestraInfractorRgb: [number, number, number] | null;
}

export interface MetricasNitidezCanvas {
  anchoCss: number;
  altoCss: number;
  anchoFisico: number;
  altoFisico: number;
  dprEsperado: number;
  cumpleParidadDpr: boolean;
}

export interface MuestraColorZonaCanvas {
  zona: string;
  rMedio: number;
  gMedio: number;
  bMedio: number;
  varianzaLuminancia: number;
}

export type TemaPruebaVisual = 'oscuro' | 'claro' | 'rojo';

export interface EscenarioTiempoPrueba {
  etiqueta: 'mediodia' | 'noche';
  isoUtc: string;
  zonaIana: 'Europe/Madrid';
}

export interface ResultadoFuentesCargadas {
  fuentesCargadas: string[];
  faltantes: string[];
}

export interface ResultadoDesbordeHorizontal {
  ok: boolean;
  scrollWidth: number;
  innerWidth: number;
  excesoPx: number;
}

export interface ResultadoPlaceholderInput {
  placeholder: string;
  anchoTextoPx: number;
  anchoUtilPx: number;
  cabe: boolean;
}

export interface ResultadoSubtituloUnico {
  texto: string;
  segmentos: string[];
  duplicados: string[];
}

export interface MonitorErroresEjecucion {
  erroresPagina: string[];
  erroresConsola: string[];
  obtenerTodos: () => string[];
}

export interface OpcionesEntornoPrueba {
  tema: TemaPruebaVisual;
  escenario: EscenarioTiempoPrueba;
  perfilMeteo: PerfilRedOpenMeteo;
  modoMapa?: '2D' | '3D';
  onboardingCompletado?: boolean;
}

/**
 * Escenarios temporales fijos en zona horaria `Europe/Madrid`:
 * - `mediodia`: `12:32 CET` (Sol sobre el horizonte).
 * - `noche`: `23:30 CET` (noche astronómica cerrada).
 */
export const ESCENARIOS_TIEMPO: Readonly<
  Record<EscenarioTiempoPrueba['etiqueta'], EscenarioTiempoPrueba>
> = {
  mediodia: {
    etiqueta: 'mediodia',
    isoUtc: '2026-12-30T11:32:00Z',
    zonaIana: 'Europe/Madrid',
  },
  noche: {
    etiqueta: 'noche',
    isoUtc: '2026-12-30T22:30:00Z',
    zonaIana: 'Europe/Madrid',
  },
};

/** Claves reales de `localStorage` verificadas en `useLocation`, `useTemaVisual`, `usePreferenciasMapa`, `SeccionCielo` y `weatherService`. */
export const CLAVES_STORAGE_OBSERVATORIO = {
  ubicacion: 'skyproject_ubicacion',
  tema: 'skyproject_tema',
  onboardingCielo: 'skyproject_onboarding_cielo_v1',
  preferenciasMapa: 'skyproject_preferencias_mapa_v1',
  meteoCache: 'skyproject_meteo_cache_v3',
} as const;

export const UBICACION_MADRID_PRUEBA = {
  latitud: 40.4168,
  longitud: -3.7038,
  altitud: 657,
  nombre: 'Madrid (Observatorio)',
  bortle: 4,
  timezone: 'Europe/Madrid',
} as const;

/** Familias locales cargadas desde `@fontsource-variable/*` y declaradas en `src/index.css`. */
export const FUENTES_LOCALES_REQUERIDAS: readonly string[] = [
  'Inter Variable',
  'JetBrains Mono Variable',
  'Space Grotesk Variable',
];

/**
 * Umbral técnico de espectro rojo para el escaneo real de píxeles PNG en `[data-tema="rojo"]`:
 * - Acepta negro puro OLED (`#000000`) y ruido subpíxel oscuro (`max(r,g,b) <= 6`).
 * - Acepta espectro rojo de la paleta oficial de `src/index.css` y `regresionFiltroRojo.test.ts`
 *   (hasta `#ef4444` = `rgb(239, 68, 68)` con holgura mínima por suavizado de fuentes en Chromium:
 *   `g <= 80`, `b <= 80` y predominancia clara del canal rojo `r >= max(g, b)` con
 *   `r - max(g, b) >= 16` cuando `max(g, b) > 12`).
 * - Rechaza de inmediato blancos, grises neutros, azules, cianes, verdes, amarillos y naranjas.
 */
export const UMBRAL_NEGRO_SUBPIXEL_ROJO = 6;
export const MAX_CANAL_VERDE_AZUL_FILTRO_ROJO = 80;
export const MIN_DOMINANCIA_ROJO_SOBRE_GB = 16;
export const UMBRAL_GB_EXIGE_DOMINANCIA = 12;

/**
 * Registra captura estricta de `pageerror` y `console.error`.
 * Cuando `permitirErrorRedOpenMeteo` es `true`, ignora exclusivamente el error de red esperado
 * provocado por abortar Open-Meteo en el escenario `sin_red`.
 */
export function registrarMonitorErrores(
  page: Page,
  opciones: { permitirErrorRedOpenMeteo?: boolean } = {}
): MonitorErroresEjecucion {
  const erroresPagina: string[] = [];
  const erroresConsola: string[] = [];

  page.on('pageerror', (error: Error) => {
    erroresPagina.push(error.message || String(error));
  });

  page.on('console', (mensaje: ConsoleMessage) => {
    if (mensaje.type() !== 'error') return;
    const texto = mensaje.text();
    const ubicacionUrl = mensaje.location().url;

    if (
      opciones.permitirErrorRedOpenMeteo &&
      (ubicacionUrl.includes('open-meteo.com') ||
        texto.includes('ERR_INTERNET_DISCONNECTED') ||
        texto.includes('open-meteo.com'))
    ) {
      return;
    }

    erroresConsola.push(ubicacionUrl ? `${texto} (${ubicacionUrl})` : texto);
  });

  return {
    erroresPagina,
    erroresConsola,
    obtenerTodos: () => [...erroresPagina, ...erroresConsola],
  };
}

/**
 * Prepara la página antes de navegar a `/`:
 * - Congela el reloj en el escenario UTC solicitado (`mediodia` o `noche`).
 * - Siembra `localStorage` con las claves reales del observatorio.
 * - Intercepta Open-Meteo de forma 100 % offline.
 * - Bloquea cualquier petición externa accidental para blindar determinismo.
 */
export async function prepararPaginaObservatorio(
  page: Page,
  opciones: OpcionesEntornoPrueba
): Promise<MonitorErroresEjecucion> {
  const monitor = registrarMonitorErrores(page, {
    permitirErrorRedOpenMeteo: opciones.perfilMeteo === 'sin_red',
  });

  await page.clock.install({ time: new Date(opciones.escenario.isoUtc) });
  await page.clock.setFixedTime(new Date(opciones.escenario.isoUtc));

  // Bloqueo defensivo de red externa distinta de localhost/127.0.0.1 y Open-Meteo
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (
      url.startsWith('http://127.0.0.1:') ||
      url.startsWith('http://localhost:') ||
      url.startsWith('data:') ||
      url.startsWith('blob:') ||
      url.includes('open-meteo.com')
    ) {
      await route.fallback();
      return;
    }
    await route.abort('blockedbyclient');
  });

  await configurarMockOpenMeteo(page, opciones.perfilMeteo);

  const preferenciasMapa = {
    modoMapa: opciones.modoMapa ?? '3D',
    capas: {
      constelaciones: true,
      estrellas: true,
      messier: true,
    },
  };

  const payloadInit = {
    claves: CLAVES_STORAGE_OBSERVATORIO,
    ubicacionJson: JSON.stringify(UBICACION_MADRID_PRUEBA),
    tema: opciones.tema,
    preferenciasJson: JSON.stringify(preferenciasMapa),
    onboardingJson:
      opciones.onboardingCompletado !== false
        ? JSON.stringify({ version: 1, completado: true, motivo: 'descartado' })
        : null,
  };

  await page.addInitScript((datos) => {
    window.localStorage.removeItem(datos.claves.meteoCache);
    window.localStorage.setItem(datos.claves.ubicacion, datos.ubicacionJson);
    window.localStorage.setItem(datos.claves.tema, datos.tema);
    window.localStorage.setItem(datos.claves.preferenciasMapa, datos.preferenciasJson);
    if (datos.onboardingJson !== null) {
      window.localStorage.setItem(datos.claves.onboardingCielo, datos.onboardingJson);
    } else {
      window.localStorage.removeItem(datos.claves.onboardingCielo);
    }
  }, payloadInit);

  return monitor;
}

/**
 * Espera a que `document.fonts.ready` resuelva, verifica que las familias locales
 * `@fontsource-variable/*` estén en estado `'loaded'` y aguarda dos `requestAnimationFrame`
 * para estabilizar layout y pintado tras cambios de tema, vista o tamaño de ventana.
 */
export async function esperarFuentesYEstabilidad(
  page: Page,
  fuentesEsperadas: readonly string[] = FUENTES_LOCALES_REQUERIDAS
): Promise<ResultadoFuentesCargadas> {
  const fuentesCargadas = await page.evaluate(async () => {
    await document.fonts.ready;

    await new Promise<void>((resolve) => {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => resolve());
      });
    });

    const familias = new Set<string>();
    for (const face of document.fonts) {
      if (face.status === 'loaded') {
        familias.add(face.family.replace(/^['"]|['"]$/g, '').trim());
      }
    }
    return Array.from(familias).sort();
  });

  const conjunto = new Set(fuentesCargadas);
  const faltantes = fuentesEsperadas.filter((familia) => !conjunto.has(familia));

  return { fuentesCargadas, faltantes };
}

/**
 * Verifica que el documento no presente desborde horizontal global.
 */
export async function verificarSinDesbordeHorizontal(
  page: Page,
  toleranciaPx = 1
): Promise<ResultadoDesbordeHorizontal> {
  return page.evaluate((tol) => {
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const excesoPx = Number(Math.max(0, scrollWidth - innerWidth).toFixed(2));
    return {
      ok: scrollWidth <= innerWidth + tol,
      scrollWidth,
      innerWidth,
      excesoPx,
    };
  }, toleranciaPx);
}

/**
 * Audita que todos los descendientes visibles seleccionados dentro de `contenedor`
 * permanezcan dentro de los 4 bordes del contenedor con tolerancia `<= toleranciaPx`.
 */
export async function verificarContencionEnContenedor(
  contenedor: Locator,
  selectorHijos = 'button, a, [data-cuenta-atras], [data-cuenta-atras-ventana], span.rounded-full',
  toleranciaPx = 1.5
): Promise<ViolacionContencion[]> {
  return contenedor.evaluate(
    (nodoContenedor, parametros) => {
      const rectCont = nodoContenedor.getBoundingClientRect();
      const violaciones: ViolacionContencion[] = [];
      const hijos = nodoContenedor.querySelectorAll<HTMLElement>(parametros.selector);

      for (const hijo of hijos) {
        const estilo = window.getComputedStyle(hijo);
        if (estilo.display === 'none' || estilo.visibility === 'hidden' || estilo.opacity === '0') {
          continue;
        }
        const rectHijo = hijo.getBoundingClientRect();
        if (rectHijo.width <= 1 && rectHijo.height <= 1) {
          continue;
        }

        const etiqueta =
          hijo.getAttribute('aria-label')?.trim() ||
          hijo.textContent?.replace(/\s+/g, ' ').trim().slice(0, 60) ||
          hijo.tagName.toLowerCase();
        const selectorDesc = `${hijo.tagName.toLowerCase()}${
          hijo.id ? `#${hijo.id}` : ''
        }`;

        const excesoIzq = rectCont.left - rectHijo.left;
        if (excesoIzq > parametros.tolerancia) {
          violaciones.push({
            selector: selectorDesc,
            texto: etiqueta,
            borde: 'izquierdo',
            excesoPx: Number(excesoIzq.toFixed(2)),
          });
        }

        const excesoDer = rectHijo.right - rectCont.right;
        if (excesoDer > parametros.tolerancia) {
          violaciones.push({
            selector: selectorDesc,
            texto: etiqueta,
            borde: 'derecho',
            excesoPx: Number(excesoDer.toFixed(2)),
          });
        }

        const excesoSup = rectCont.top - rectHijo.top;
        if (excesoSup > parametros.tolerancia) {
          violaciones.push({
            selector: selectorDesc,
            texto: etiqueta,
            borde: 'superior',
            excesoPx: Number(excesoSup.toFixed(2)),
          });
        }

        const excesoInf = rectHijo.bottom - rectCont.bottom;
        if (excesoInf > parametros.tolerancia) {
          violaciones.push({
            selector: selectorDesc,
            texto: etiqueta,
            borde: 'inferior',
            excesoPx: Number(excesoInf.toFixed(2)),
          });
        }
      }

      return violaciones;
    },
    { selector: selectorHijos, tolerancia: toleranciaPx }
  );
}

/**
 * Comprueba que los rectángulos visibles de un conjunto de elementos no colisionen entre sí
 * superando `toleranciaPx` tanto en ancho como en alto.
 */
export async function verificarSinColisionRects(
  elementos: Locator,
  toleranciaPx = 1
): Promise<ColisionRects[]> {
  return elementos.evaluateAll((nodos, tol) => {
    const cajas: Array<{
      texto: string;
      left: number;
      right: number;
      top: number;
      bottom: number;
    }> = [];

    for (const nodo of nodos) {
      if (!(nodo instanceof HTMLElement)) continue;
      const estilo = window.getComputedStyle(nodo);
      if (estilo.display === 'none' || estilo.visibility === 'hidden') continue;
      const rect = nodo.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      cajas.push({
        texto: nodo.textContent?.replace(/\s+/g, ' ').trim() || nodo.tagName.toLowerCase(),
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      });
    }

    const colisiones: ColisionRects[] = [];
    for (let i = 0; i < cajas.length; i += 1) {
      const a = cajas[i];
      for (let j = i + 1; j < cajas.length; j += 1) {
        const b = cajas[j];
        const solapeAncho = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const solapeAlto = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (solapeAncho > tol && solapeAlto > tol) {
          colisiones.push({
            textoA: a.texto,
            textoB: b.texto,
            solapeAnchoPx: Number(solapeAncho.toFixed(2)),
            solapeAltoPx: Number(solapeAlto.toFixed(2)),
          });
        }
      }
    }

    return colisiones;
  }, toleranciaPx);
}

/**
 * Mide con `CanvasRenderingContext2D.measureText` y la tipografía real computada
 * si el `placeholder` cabe íntegro dentro del ancho útil del `<input>`.
 */
export async function verificarPlaceholderCabeEnInput(
  input: Locator
): Promise<ResultadoPlaceholderInput> {
  return input.evaluate((nodo) => {
    if (!(nodo instanceof HTMLInputElement)) {
      throw new Error('El selector proporcionado no corresponde a un HTMLInputElement.');
    }

    const placeholder = nodo.placeholder ?? '';
    const rect = nodo.getBoundingClientRect();
    const estilo = window.getComputedStyle(nodo);
    const padIzq = Number.parseFloat(estilo.paddingLeft) || 0;
    const padDer = Number.parseFloat(estilo.paddingRight) || 0;
    const bordeIzq = Number.parseFloat(estilo.borderLeftWidth) || 0;
    const bordeDer = Number.parseFloat(estilo.borderRightWidth) || 0;
    const anchoUtilPx = Math.max(0, rect.width - padIzq - padDer - bordeIzq - bordeDer);

    const lienzo = document.createElement('canvas');
    const ctx = lienzo.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo obtener contexto 2D para medir el placeholder.');
    }

    const fuente =
      estilo.font && estilo.font.trim().length > 0
        ? estilo.font
        : `${estilo.fontWeight} ${estilo.fontSize} ${estilo.fontFamily}`;
    ctx.font = fuente;

    const trackingPx = Number.parseFloat(estilo.letterSpacing);
    const ajusteTracking =
      Number.isFinite(trackingPx) && placeholder.length > 1
        ? trackingPx * (placeholder.length - 1)
        : 0;
    const anchoTextoPx = ctx.measureText(placeholder).width + ajusteTracking;

    return {
      placeholder,
      anchoTextoPx: Number(anchoTextoPx.toFixed(2)),
      anchoUtilPx: Number(anchoUtilPx.toFixed(2)),
      cabe: anchoTextoPx <= anchoUtilPx + 1,
    };
  });
}

/**
 * Divide un subtítulo por `'·'` y verifica que no existan segmentos repetidos.
 */
export async function verificarSubtituloSinDuplicados(
  elemento: Locator
): Promise<ResultadoSubtituloUnico> {
  const textoBruto = (await elemento.textContent()) ?? '';
  const texto = textoBruto.replace(/\s+/g, ' ').trim();
  const segmentos = texto
    .split('·')
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0);

  const vistos = new Set<string>();
  const duplicados: string[] = [];

  for (const segmento of segmentos) {
    const normalizado = segmento
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ');
    if (vistos.has(normalizado)) {
      duplicados.push(segmento);
    } else {
      vistos.add(normalizado);
    }
  }

  return { texto, segmentos, duplicados };
}

/**
 * Comprueba la paridad real de nitidez HiDPI del buffer `<canvas>` respecto a `rect × dpr`.
 */
export async function verificarNitidezCanvas(
  canvas: Locator,
  dprEsperado: number,
  toleranciaPx = 2
): Promise<MetricasNitidezCanvas> {
  return canvas.evaluate(
    (nodo, parametros) => {
      if (!(nodo instanceof HTMLCanvasElement)) {
        throw new Error('El selector proporcionado no corresponde a un HTMLCanvasElement.');
      }
      const rect = nodo.getBoundingClientRect();
      const anchoEsperado = Math.round(rect.width * parametros.dpr);
      const altoEsperado = Math.round(rect.height * parametros.dpr);
      const cumpleAncho = Math.abs(nodo.width - anchoEsperado) <= parametros.tolerancia;
      const cumpleAlto = Math.abs(nodo.height - altoEsperado) <= parametros.tolerancia;

      return {
        anchoCss: Number(rect.width.toFixed(2)),
        altoCss: Number(rect.height.toFixed(2)),
        anchoFisico: nodo.width,
        altoFisico: nodo.height,
        dprEsperado: parametros.dpr,
        cumpleParidadDpr: cumpleAncho && cumpleAlto,
      };
    },
    { dpr: dprEsperado, tolerancia: toleranciaPx }
  );
}

/**
 * Muestrea un bloque cuadrado (`ladoBloquePx × ladoBloquePx`) del buffer físico de un `<canvas>`
 * en coordenadas normalizadas `[0..1] × [0..1]` mediante `getImageData` en Chromium.
 */
export async function muestrearZonaCanvas(
  canvas: Locator,
  zona: string,
  xNorm: number,
  yNorm: number,
  ladoBloquePx = 12
): Promise<MuestraColorZonaCanvas> {
  return canvas.evaluate(
    (nodo, parametros) => {
      if (!(nodo instanceof HTMLCanvasElement)) {
        throw new Error('El selector proporcionado no corresponde a un HTMLCanvasElement.');
      }
      const ctx = nodo.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        throw new Error('No se pudo obtener contexto 2D para muestrear el lienzo.');
      }

      const lado = Math.max(1, Math.min(parametros.lado, nodo.width, nodo.height));
      const xCentro = Math.round(nodo.width * parametros.xNorm);
      const yCentro = Math.round(nodo.height * parametros.yNorm);
      const xInicio = Math.max(0, Math.min(nodo.width - lado, xCentro - Math.floor(lado / 2)));
      const yInicio = Math.max(0, Math.min(nodo.height - lado, yCentro - Math.floor(lado / 2)));

      const datos = ctx.getImageData(xInicio, yInicio, lado, lado).data;
      const totalPixeles = lado * lado;
      let sumaR = 0;
      let sumaG = 0;
      let sumaB = 0;
      const luminancias: number[] = [];

      for (let i = 0; i < datos.length; i += 4) {
        const r = datos[i];
        const g = datos[i + 1];
        const b = datos[i + 2];
        sumaR += r;
        sumaG += g;
        sumaB += b;
        luminancias.push(0.2126 * r + 0.7152 * g + 0.0722 * b);
      }

      const lumMedia =
        luminancias.reduce((acc, valor) => acc + valor, 0) / Math.max(1, totalPixeles);
      const varianzaLuminancia =
        luminancias.reduce((acc, valor) => acc + (valor - lumMedia) ** 2, 0) /
        Math.max(1, totalPixeles);

      return {
        zona: parametros.zona,
        rMedio: Number((sumaR / totalPixeles).toFixed(2)),
        gMedio: Number((sumaG / totalPixeles).toFixed(2)),
        bMedio: Number((sumaB / totalPixeles).toFixed(2)),
        varianzaLuminancia: Number(varianzaLuminancia.toFixed(2)),
      };
    },
    { zona, xNorm, yNorm, lado: ladoBloquePx }
  );
}

/**
 * Decodifica una captura PNG dentro del propio Chromium (`createImageBitmap` + `<canvas>` +
 * `getImageData`) sin dependencias externas y audita cada píxel muestreado contra el
 * espectro rojo puro permitido en `[data-tema="rojo"]`.
 */
export async function escanearFiltroRojoEnPng(
  page: Page,
  capturaPng: Buffer,
  pasoMuestreo = 1
): Promise<ResultadoEscaneoFiltroRojo> {
  const base64 = capturaPng.toString('base64');

  return page.evaluate(
    async (parametros) => {
      const binario = window.atob(parametros.base64);
      const bytes = new Uint8Array(binario.length);
      for (let i = 0; i < binario.length; i += 1) {
        bytes[i] = binario.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'image/png' });
      const bitmap = await createImageBitmap(blob);

      try {
        const lienzo = document.createElement('canvas');
        lienzo.width = bitmap.width;
        lienzo.height = bitmap.height;
        const ctx = lienzo.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          throw new Error('No se pudo crear contexto 2D para decodificar la captura PNG.');
        }

        ctx.drawImage(bitmap, 0, 0);
        const { data, width, height } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        const paso = Math.max(1, Math.floor(parametros.paso));

        let pixelesEvaluados = 0;
        let pixelesInfractorColor = 0;
        let muestraInfractorRgb: [number, number, number] | null = null;
        let peorDesviacion = -1;

        for (let y = 0; y < height; y += paso) {
          for (let x = 0; x < width; x += paso) {
            const idx = (y * width + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const a = data[idx + 3];

            if (a === 0) continue;
            pixelesEvaluados += 1;

            const maxCanal = Math.max(r, g, b);
            if (maxCanal <= parametros.umbralNegro) {
              continue;
            }

            const maxGB = Math.max(g, b);
            const violaDominancia =
              r < maxGB ||
              (maxGB > parametros.umbralGbDominancia &&
                r - maxGB < parametros.minDominanciaRojo);
            const violaTechoGB = maxGB > parametros.maxCanalGB;

            if (violaDominancia || violaTechoGB) {
              pixelesInfractorColor += 1;
              const desviacion = maxGB - Math.max(0, r - maxGB);
              if (desviacion > peorDesviacion) {
                peorDesviacion = desviacion;
                muestraInfractorRgb = [r, g, b];
              }
            }
          }
        }

        return {
          pixelesEvaluados,
          pixelesInfractorColor,
          muestraInfractorRgb,
        };
      } finally {
        bitmap.close();
      }
    },
    {
      base64,
      paso: pasoMuestreo,
      umbralNegro: UMBRAL_NEGRO_SUBPIXEL_ROJO,
      maxCanalGB: MAX_CANAL_VERDE_AZUL_FILTRO_ROJO,
      minDominanciaRojo: MIN_DOMINANCIA_ROJO_SOBRE_GB,
      umbralGbDominancia: UMBRAL_GB_EXIGE_DOMINANCIA,
    }
  );
}

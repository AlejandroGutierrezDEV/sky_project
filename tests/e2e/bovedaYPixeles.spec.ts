import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  muestrearZonaCanvas,
  prepararPaginaObservatorio,
  verificarNitidezCanvas,
  verificarPlaceholderCabeEnInput,
  verificarSinDesbordeHorizontal,
  type EscenarioTiempoPrueba,
} from './utilidadesVisuales.ts';

const DIR_EVIDENCIAS = path.join(process.cwd(), 'test-results', 'evidencias');
const VIEWPORT_BOVEDA = { width: 1280, height: 720 } as const;
const DPR_ESCRITORIO = 2;

async function esperarCanvasListoHiDpi(page: Page, canvas: Locator): Promise<void> {
  await expect(canvas).toBeVisible();
  // Espera al debounce de ResizeObserver (120 ms en SkyMap / 100 ms en Orrery) + dos rAF
  await page.waitForTimeout(220);
  await esperarFuentesYEstabilidad(page);
}

/**
 * Resuelve el DPR efectivo esperado para el lienzo de la bóveda siguiendo el contrato SSOT
 * de `src/utils/rendimientoMovil.ts` (en móvil/táctil con <= 4 núcleos o <= 3 GB RAM aplica
 * el perfil `'ahorro'` con techo `1.5×`, como ocurre en runners Linux CI de 4 vCPUs).
 */
async function resolverDprEsperadoBoveda(
  page: Page,
  canvas: Locator,
  dprBase: number,
  esMovil: boolean
): Promise<number> {
  if (!esMovil) {
    return dprBase;
  }

  const [capacidades, caja] = await Promise.all([
    page.evaluate(() => {
      const nav = navigator as Navigator & { readonly deviceMemory?: number };
      return {
        nucleosCpu: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
        memoriaRamGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
      };
    }),
    canvas.boundingBox(),
  ]);

  const perfilAhorro =
    (capacidades.nucleosCpu !== null && capacidades.nucleosCpu <= 4) ||
    (capacidades.memoriaRamGb !== null && capacidades.memoriaRamGb <= 3);

  let dprEfectivo = Math.min(dprBase, perfilAhorro ? 1.5 : 2);
  if (caja && caja.width > 0 && caja.height > 0) {
    const areaCss = caja.width * caja.height;
    if (areaCss * dprEfectivo * dprEfectivo > 3_000_000) {
      dprEfectivo = Math.max(
        0.25,
        Math.floor(Math.sqrt(3_000_000 / areaCss) * 1000) / 1000
      );
    }
  }
  return dprEfectivo;
}

test.describe('Auditoría de Bóveda Celeste, nitidez HiDPI, píxeles y Filtro Rojo real', () => {
  test('oscuro a mediodía (12:32 CET, 3D): paridad DPR 2×, esquinas exteriores oscuras, placeholder íntegro y cabecera diurna coherente', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: VIEWPORT_BOVEDA,
      deviceScaleFactor: DPR_ESCRITORIO,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const page = await contexto.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.mediodia,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.goto('/');

      const seccionBoveda = page.locator('section[aria-label="Bóveda Celeste en Tiempo Real"]');
      const canvasBoveda = seccionBoveda.locator('canvas').first();
      await esperarCanvasListoHiDpi(page, canvasBoveda);

      // 1. Paridad real HiDPI (width/height = rect × dpr ± 2 px)
      const nitidez = await verificarNitidezCanvas(canvasBoveda, DPR_ESCRITORIO, 2);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);
      console.info(
        `[telemetria] mediodia 3D · fuentes=[${fuentes.fuentesCargadas.join(', ')}] · canvas=${nitidez.anchoCss}x${nitidez.altoCss} css -> ${nitidez.anchoFisico}x${nitidez.altoFisico} px (dpr=${nitidez.dprEsperado})`
      );
      expect(
        nitidez.cumpleParidadDpr,
        `Pérdida de nitidez HiDPI en bóveda 3D: css=${nitidez.anchoCss}x${nitidez.altoCss}, fisico=${nitidez.anchoFisico}x${nitidez.altoFisico}, dpr=${nitidez.dprEsperado}`
      ).toBe(true);

      // 2. Placeholder del buscador cabe entero en el ancho útil del <input>
      const buscador = seccionBoveda.getByRole('combobox', {
        name: 'Buscar astro en el catálogo',
      });
      await expect(buscador).toBeVisible();
      const medidaPlaceholder = await verificarPlaceholderCabeEnInput(buscador);
      expect(
        medidaPlaceholder.cabe,
        `Placeholder truncado: "${medidaPlaceholder.placeholder}" mide ${medidaPlaceholder.anchoTextoPx} px > útil ${medidaPlaceholder.anchoUtilPx} px`
      ).toBe(true);

      // 3. Sin botón Expandir duplicado en bóveda compacta
      const botonesExpandirVisibles = await seccionBoveda
        .locator('button')
        .evaluateAll((botones) => {
          let visibles = 0;
          for (const boton of botones) {
            if (!(boton instanceof HTMLElement)) continue;
            const estilo = window.getComputedStyle(boton);
            if (estilo.display === 'none' || estilo.visibility === 'hidden') continue;
            const rect = boton.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) continue;
            const texto = `${boton.getAttribute('aria-label') ?? ''} ${boton.textContent ?? ''}`;
            if (/expandir/i.test(texto)) {
              visibles += 1;
            }
          }
          return visibles;
        });
      expect(botonesExpandirVisibles).toBe(1);

      // 4. Píldora de estado en cabecera coherente con cielo diurno (muestra Día · Sol +XX° y nunca NELM ≤)
      const pildoraEstado = seccionBoveda.locator('[data-pildora-calidad-cielo]').first();
      await expect(pildoraEstado).toBeVisible();
      await expect(pildoraEstado).toHaveAttribute('data-pildora-calidad-cielo', 'diurno');
      const textoPildora = ((await pildoraEstado.textContent()) ?? '').trim();
      expect(textoPildora).toMatch(/Día\s*·\s*Sol\s*\+\d+°/);
      expect(textoPildora).not.toMatch(/NELM\s*≤/i);

      // 5. Esquinas exteriores del <canvas> 3D a mediodía en tema oscuro permanecen en luminancia oscura de consola
      const esquinas = [
        { zona: 'superior-izquierda', x: 0.03, y: 0.04 },
        { zona: 'superior-derecha', x: 0.97, y: 0.04 },
        { zona: 'inferior-izquierda', x: 0.03, y: 0.96 },
        { zona: 'inferior-derecha', x: 0.97, y: 0.96 },
      ] as const;

      const resumenEsquinas: string[] = [];
      for (const esquina of esquinas) {
        const muestra = await muestrearZonaCanvas(
          canvasBoveda,
          esquina.zona,
          esquina.x,
          esquina.y,
          12
        );
        const luminancia =
          0.2126 * muestra.rMedio + 0.7152 * muestra.gMedio + 0.0722 * muestra.bMedio;
        resumenEsquinas.push(
          `${esquina.zona}=rgb(${muestra.rMedio},${muestra.gMedio},${muestra.bMedio}) lum=${luminancia.toFixed(1)}`
        );
        expect(
          luminancia,
          `Esquina exterior ${esquina.zona} demasiado clara a mediodía (rgb=${muestra.rMedio},${muestra.gMedio},${muestra.bMedio}, lum=${luminancia.toFixed(1)})`
        ).toBeLessThan(45);
        expect(
          muestra.bMedio,
          `Canal azul elevado (rectángulo azul cielo fuera de cúpula) en esquina ${esquina.zona}: b=${muestra.bMedio}`
        ).toBeLessThan(70);
      }
      console.info(`[telemetria] esquinas mediodia 3D · ${resumenEsquinas.join(' | ')}`);

      fs.mkdirSync(DIR_EVIDENCIAS, { recursive: true });
      await page.screenshot({
        path: path.join(DIR_EVIDENCIAS, 'boveda-oscuro-mediodia-3d-1280x720.png'),
        fullPage: false,
      });

      expect(monitor.obtenerTodos(), 'Errores inesperados en mediodía 3D').toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('oscuro de noche (23:30 CET, vistas 3D y 2D): paridad DPR 2× y cúpula activa con varianza > 0', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: VIEWPORT_BOVEDA,
      deviceScaleFactor: DPR_ESCRITORIO,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const page = await contexto.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.goto('/');

      const seccionBoveda = page.locator('section[aria-label="Bóveda Celeste en Tiempo Real"]');
      const canvasBoveda = seccionBoveda.locator('canvas').first();
      await esperarCanvasListoHiDpi(page, canvasBoveda);

      // Vista 3D nocturna
      const nitidez3d = await verificarNitidezCanvas(canvasBoveda, DPR_ESCRITORIO, 2);
      expect(nitidez3d.cumpleParidadDpr).toBe(true);

      const centro3d = await muestrearZonaCanvas(canvasBoveda, 'centro-noche-3d', 0.5, 0.5, 160);
      console.info(
        `[telemetria] noche 3D · canvas=${nitidez3d.anchoCss}x${nitidez3d.altoCss}->${nitidez3d.anchoFisico}x${nitidez3d.altoFisico} · centro varLum=${centro3d.varianzaLuminancia}`
      );
      expect(
        centro3d.varianzaLuminancia,
        'La cúpula 3D nocturna aparece vacía o congelada (varianza de luminancia <= 0)'
      ).toBeGreaterThan(0);

      fs.mkdirSync(DIR_EVIDENCIAS, { recursive: true });
      await page.screenshot({
        path: path.join(DIR_EVIDENCIAS, 'boveda-oscuro-noche-3d-1280x720.png'),
        fullPage: false,
      });

      // Cambiar a vista 2D mediante el control real de la cabecera
      await seccionBoveda.getByRole('button', { name: 'Vista 2D Planisferio' }).click();
      await esperarCanvasListoHiDpi(page, canvasBoveda);

      const nitidez2d = await verificarNitidezCanvas(canvasBoveda, DPR_ESCRITORIO, 2);
      expect(nitidez2d.cumpleParidadDpr).toBe(true);

      const centro2d = await muestrearZonaCanvas(canvasBoveda, 'centro-noche-2d', 0.5, 0.5, 160);
      console.info(
        `[telemetria] noche 2D · canvas=${nitidez2d.anchoCss}x${nitidez2d.altoCss}->${nitidez2d.anchoFisico}x${nitidez2d.altoFisico} · centro varLum=${centro2d.varianzaLuminancia}`
      );
      expect(
        centro2d.varianzaLuminancia,
        'La cúpula 2D nocturna aparece vacía o congelada (varianza de luminancia <= 0)'
      ).toBeGreaterThan(0);

      await page.screenshot({
        path: path.join(DIR_EVIDENCIAS, 'boveda-oscuro-noche-2d-1280x720.png'),
        fullPage: false,
      });

      expect(monitor.obtenerTodos(), 'Errores inesperados en noche 3D/2D').toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  const escenariosFiltroRojo: readonly EscenarioTiempoPrueba[] = [
    ESCENARIOS_TIEMPO.mediodia,
    ESCENARIOS_TIEMPO.noche,
  ];

  for (const escenario of escenariosFiltroRojo) {
    test(`Filtro Rojo real ([data-tema="rojo"], ${escenario.etiqueta}): escaneo PNG sin píxeles blancos, verdes, azules ni cianes`, async ({
      browser,
    }) => {
      const contexto = await browser.newContext({
        viewport: VIEWPORT_BOVEDA,
        deviceScaleFactor: DPR_ESCRITORIO,
        locale: 'es-ES',
        timezoneId: 'Europe/Madrid',
      });
      const page = await contexto.newPage();

      try {
        const monitor = await prepararPaginaObservatorio(page, {
          tema: 'oscuro',
          escenario,
          perfilMeteo: 'con_prevision',
          modoMapa: '3D',
          onboardingCompletado: true,
        });

        await page.goto('/');
        await expect(page.locator('button[aria-label^="Ver cielo a las "]')).toHaveCount(12);

        // Activar Filtro Rojo mediante clic real en la interfaz
        const botonFiltroRojo = page.getByRole('button', {
          name: 'Activar Filtro Rojo de visión nocturna en un toque',
        });
        await expect(botonFiltroRojo).toBeVisible();
        await botonFiltroRojo.click();

        await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');
        // Esperar asentamiento de transiciones CSS (200 ms) y redibujado de Canvas
        await page.waitForTimeout(350);
        await esperarFuentesYEstabilidad(page);

        const capturaSuperior = await page.screenshot({ type: 'png', fullPage: false });
        const escaneoSuperior = await escanearFiltroRojoEnPng(page, capturaSuperior, 1);
        console.info(
          `[telemetria] filtro-rojo (${escenario.etiqueta}) superior · evaluados=${escaneoSuperior.pixelesEvaluados} · infractores=${escaneoSuperior.pixelesInfractorColor} · muestra=${JSON.stringify(escaneoSuperior.muestraInfractorRgb)}`
        );

        expect(escaneoSuperior.pixelesEvaluados).toBeGreaterThan(0);
        expect(
          escaneoSuperior.pixelesInfractorColor,
          `Fuga de color fuera del espectro rojo en vista superior (${escenario.etiqueta}): ${escaneoSuperior.pixelesInfractorColor} píxeles infractores, muestra RGB=${JSON.stringify(escaneoSuperior.muestraInfractorRgb)}`
        ).toBe(0);

        fs.mkdirSync(DIR_EVIDENCIAS, { recursive: true });
        fs.writeFileSync(
          path.join(DIR_EVIDENCIAS, `filtro-rojo-${escenario.etiqueta}-1280x720.png`),
          capturaSuperior
        );

        // Desplazar hasta ResumenProximosHitos y AlertaVentanaOptima para auditar también la franja inferior
        const seccionHitos = page.locator('[data-resumen-proximos-hitos="true"]');
        await seccionHitos.scrollIntoViewIfNeeded();
        await page.waitForTimeout(150);
        await esperarFuentesYEstabilidad(page);

        const capturaInferior = await page.screenshot({ type: 'png', fullPage: false });
        const escaneoInferior = await escanearFiltroRojoEnPng(page, capturaInferior, 1);

        expect(escaneoInferior.pixelesEvaluados).toBeGreaterThan(0);
        expect(
          escaneoInferior.pixelesInfractorColor,
          `Fuga de color fuera del espectro rojo en franja inferior (${escenario.etiqueta}): ${escaneoInferior.pixelesInfractorColor} píxeles infractores, muestra RGB=${JSON.stringify(escaneoInferior.muestraInfractorRgb)}`
        ).toBe(0);

        expect(monitor.obtenerTodos(), `Errores inesperados en Filtro Rojo (${escenario.etiqueta})`).toEqual(
          []
        );
      } finally {
        await contexto.close();
      }
    });
  }

  test('Orrery 3D del Sistema Solar: carga diferida sin errores, paridad DPR 2× y lienzo renderizado', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: VIEWPORT_BOVEDA,
      deviceScaleFactor: DPR_ESCRITORIO,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const page = await contexto.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.goto('/');
      await esperarFuentesYEstabilidad(page);

      // Abrir subpanel Sistema Solar y pestaña Orrery 3D
      await page.getByRole('tab', { name: /Sistema Solar/i }).click();
      await page.getByRole('tab', { name: /Orrery 3D/i }).click();

      const canvasOrrery = page.locator('[data-orrery-lienzo="true"] canvas');
      await esperarCanvasListoHiDpi(page, canvasOrrery);

      const nitidezOrrery = await verificarNitidezCanvas(canvasOrrery, DPR_ESCRITORIO, 2);
      expect(
        nitidezOrrery.cumpleParidadDpr,
        `Pérdida de nitidez HiDPI en Orrery3DCanvas: css=${nitidezOrrery.anchoCss}x${nitidezOrrery.altoCss}, fisico=${nitidezOrrery.anchoFisico}x${nitidezOrrery.altoFisico}`
      ).toBe(true);

      const muestraCentro = await muestrearZonaCanvas(
        canvasOrrery,
        'centro-orrery-3d',
        0.5,
        0.5,
        120
      );
      expect(
        muestraCentro.varianzaLuminancia,
        'El lienzo Orrery 3D aparece vacío o sin renderizado solar/orbital'
      ).toBeGreaterThan(0);

      fs.mkdirSync(DIR_EVIDENCIAS, { recursive: true });
      await page.screenshot({
        path: path.join(DIR_EVIDENCIAS, 'orrery-3d-1280x720.png'),
        fullPage: false,
      });

      // Comprobar sellado de espectro rojo puro y paridad DPR 2× también bajo tema === 'rojo'
      await page
        .getByRole('button', { name: 'Activar Filtro Rojo de visión nocturna en un toque' })
        .click();
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');
      await page.waitForTimeout(250);
      await esperarFuentesYEstabilidad(page);

      const nitidezOrreryRojo = await verificarNitidezCanvas(canvasOrrery, DPR_ESCRITORIO, 2);
      expect(
        nitidezOrreryRojo.cumpleParidadDpr,
        `Pérdida de nitidez HiDPI en Orrery3DCanvas (rojo): css=${nitidezOrreryRojo.anchoCss}x${nitidezOrreryRojo.altoCss}, fisico=${nitidezOrreryRojo.anchoFisico}x${nitidezOrreryRojo.altoFisico}`
      ).toBe(true);

      const capturaOrreryRojo = await canvasOrrery.screenshot({ type: 'png' });
      const escaneoOrreryRojo = await escanearFiltroRojoEnPng(page, capturaOrreryRojo, 1);
      expect(escaneoOrreryRojo.pixelesEvaluados).toBeGreaterThan(0);
      expect(
        escaneoOrreryRojo.pixelesInfractorColor,
        `Fuga de color fuera del espectro rojo en Orrery3DCanvas: ${escaneoOrreryRojo.pixelesInfractorColor} píxeles infractores, muestra RGB=${JSON.stringify(escaneoOrreryRojo.muestraInfractorRgb)}`
      ).toBe(0);

      expect(monitor.obtenerTodos(), 'Errores inesperados en Orrery3DCanvas').toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  for (const vp of [
    { nombre: '1440x900', width: 1440, height: 900, esMovil: false },
    { nombre: '390x844', width: 390, height: 844, esMovil: true },
  ] as const) {
    test(`Guías celestes, Telrad, estado vacío de maletín y paridad DPR a 1.0× y >= 2.0× (2D y 3D) en ${vp.nombre}`, async ({
      browser,
    }) => {
      const contexto = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: DPR_ESCRITORIO,
        isMobile: vp.esMovil,
        hasTouch: vp.esMovil,
        locale: 'es-ES',
        timezoneId: 'Europe/Madrid',
      });
      const page = await contexto.newPage();

      try {
        const monitor = await prepararPaginaObservatorio(page, {
          tema: 'oscuro',
          escenario: ESCENARIOS_TIEMPO.noche,
          perfilMeteo: 'con_prevision',
          modoMapa: '3D',
          onboardingCompletado: true,
        });

        await page.goto('/');

        const seccionBoveda = page.locator('section[aria-label="Bóveda Celeste en Tiempo Real"]');
        const canvasBoveda = seccionBoveda.locator('canvas').first();
        await esperarCanvasListoHiDpi(page, canvasBoveda);

        // Píldora nocturna visible y contenida sin truncamiento ni desborde en 390x844 y 1440x900
        const pildoraNocturna = seccionBoveda.locator('[data-pildora-calidad-cielo]').first();
        await expect(pildoraNocturna).toBeVisible();
        await expect(pildoraNocturna).toHaveAttribute(
          'data-pildora-calidad-cielo',
          'nocturno'
        );
        await expect(pildoraNocturna).toHaveAttribute(
          'data-fase-luminosidad',
          'noche_astronomica'
        );
        expect(((await pildoraNocturna.textContent()) ?? '').trim()).toMatch(
          /NELM\s*≤\s*\d+,\d\s*mag\s*·\s*B\d/
        );

        // Abrir hoja desplegable de Capas y herramientas desde el dock minimalista (3 botones principales)
        const dockToolbar = seccionBoveda.locator(
          '[data-dock-boveda="minimalista"] [role="toolbar"]'
        );
        await expect(dockToolbar.locator('button')).toHaveCount(3);
        await dockToolbar.getByRole('button', { name: /Capas/i }).click();

        const hojaCapas = seccionBoveda.locator('[data-hoja-capas="abierta"]');
        await expect(hojaCapas).toBeVisible();

        const btnMeridiano = hojaCapas.getByRole('button', {
          name: 'Alternar guía del meridiano local',
        });
        const btnEcuador = hojaCapas.getByRole('button', {
          name: 'Alternar guía del ecuador celeste',
        });
        const btnEcliptica = hojaCapas.getByRole('button', {
          name: 'Alternar guía de la eclíptica',
        });
        const grupoReticula = hojaCapas.getByRole('radiogroup', {
          name: 'Retícula visual óptica',
        });
        const radioTelrad = grupoReticula.getByRole('radio', { name: /^Retícula Telrad:/ });
        const radioOcular = grupoReticula.getByRole('radio', {
          name: /^Retícula Ocular maletín:/,
        });

        // Verificar estado vacío claro sin maletín configurado y altura táctil >= 44 px (43.5 px tolerancia subpíxel)
        await expect(radioOcular).toBeDisabled();
        const avisoMaletin = hojaCapas.locator('[data-aviso-maletin-vacio="true"]');
        await expect(avisoMaletin).toBeVisible();
        const btnConfigurarMaletin = avisoMaletin.getByRole('button', {
          name: 'Configurar maletín óptico en Herramientas',
        });
        await expect(btnConfigurarMaletin).toBeVisible();

        for (const control of [
          btnMeridiano,
          btnEcuador,
          btnEcliptica,
          radioTelrad,
          radioOcular,
          btnConfigurarMaletin,
        ]) {
          await control.scrollIntoViewIfNeeded();
          const caja = await control.boundingBox();
          expect(caja).not.toBeNull();
          expect(caja?.height ?? 0).toBeGreaterThanOrEqual(43.5);
        }

        // Activar las 3 guías celestes y Telrad
        await btnMeridiano.click();
        await btnEcuador.click();
        await btnEcliptica.click();
        await radioTelrad.click();

        await expect(btnMeridiano).toHaveAttribute('aria-pressed', 'true');
        await expect(btnEcuador).toHaveAttribute('aria-pressed', 'true');
        await expect(btnEcliptica).toHaveAttribute('aria-pressed', 'true');
        await expect(radioTelrad).toHaveAttribute('aria-checked', 'true');

        // Contención de la hoja y ausencia de desborde horizontal global
        // La hoja es desplazable (overflow-y-auto): cada botón se desplaza a la vista y se audita
        // contra los 4 bordes del contenedor con la misma tolerancia de 1,5 px (una sola evaluación).
        const violacionesHoja = await hojaCapas.evaluate((hoja) => {
          const tol = 1.5;
          const lista: string[] = [];
          for (const el of hoja.querySelectorAll<HTMLElement>('button')) {
            el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
            const rc = hoja.getBoundingClientRect();
            const rb = el.getBoundingClientRect();
            const etiqueta = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 60);
            if (rc.left - rb.left > tol) lista.push(`${etiqueta} → izquierdo`);
            if (rb.right - rc.right > tol) lista.push(`${etiqueta} → derecho`);
            if (rc.top - rb.top > tol) lista.push(`${etiqueta} → superior`);
            if (rb.bottom - rc.bottom > tol) lista.push(`${etiqueta} → inferior`);
          }
          hoja.scrollTop = 0;
          return lista;
        });
        expect(violacionesHoja).toEqual([]);
        const desborde = await verificarSinDesbordeHorizontal(page, 1);
        expect(desborde.ok).toBe(true);

        // Cerrar hoja y verificar paridad DPR en 3D a 1.0× y con zoom >= 2.0× (tecla '+')
        await hojaCapas
          .getByRole('button', { name: 'Cerrar hoja de capas y herramientas' })
          .click();
        await expect(hojaCapas).toHaveCount(0);

        const dprEsperado3d = await resolverDprEsperadoBoveda(
          page,
          canvasBoveda,
          DPR_ESCRITORIO,
          vp.esMovil
        );
        const nitidez3d1x = await verificarNitidezCanvas(canvasBoveda, dprEsperado3d, 2);
        expect(
          nitidez3d1x.cumpleParidadDpr,
          `Paridad DPR 3D 1.0× en ${vp.nombre}: css=${nitidez3d1x.anchoCss}x${nitidez3d1x.altoCss}, fisico=${nitidez3d1x.anchoFisico}x${nitidez3d1x.altoFisico}, dpr=${nitidez3d1x.dprEsperado}`
        ).toBe(true);

        await canvasBoveda.focus();
        for (let paso = 0; paso < 5; paso += 1) {
          await page.keyboard.press('+');
        }
        await page.waitForTimeout(120);
        const nitidez3dZoom = await verificarNitidezCanvas(canvasBoveda, dprEsperado3d, 2);
        expect(
          nitidez3dZoom.cumpleParidadDpr,
          `Paridad DPR 3D zoom en ${vp.nombre}: css=${nitidez3dZoom.anchoCss}x${nitidez3dZoom.altoCss}, fisico=${nitidez3dZoom.anchoFisico}x${nitidez3dZoom.altoFisico}, dpr=${nitidez3dZoom.dprEsperado}`
        ).toBe(true);

        // Cambiar a proyección 2D desde la hoja y verificar paridad DPR con zoom >= 2.0× y a 1.0×
        await dockToolbar.getByRole('button', { name: /Capas/i }).click();
        await seccionBoveda
          .locator('[data-hoja-capas="abierta"]')
          .getByRole('button', { name: 'Proyección 2D Planisferio' })
          .click();
        await seccionBoveda
          .locator('[data-hoja-capas="abierta"]')
          .getByRole('button', { name: 'Cerrar hoja de capas y herramientas' })
          .click();
        await esperarCanvasListoHiDpi(page, canvasBoveda);

        const dprEsperado2d = await resolverDprEsperadoBoveda(
          page,
          canvasBoveda,
          DPR_ESCRITORIO,
          vp.esMovil
        );
        const nitidez2dZoom = await verificarNitidezCanvas(canvasBoveda, dprEsperado2d, 2);
        expect(
          nitidez2dZoom.cumpleParidadDpr,
          `Paridad DPR 2D zoom en ${vp.nombre}: css=${nitidez2dZoom.anchoCss}x${nitidez2dZoom.altoCss}, fisico=${nitidez2dZoom.anchoFisico}x${nitidez2dZoom.altoFisico}, dpr=${nitidez2dZoom.dprEsperado}`
        ).toBe(true);

        await canvasBoveda.focus();
        await page.keyboard.press('0');
        await page.waitForTimeout(100);
        const nitidez2d1x = await verificarNitidezCanvas(canvasBoveda, dprEsperado2d, 2);
        expect(
          nitidez2d1x.cumpleParidadDpr,
          `Paridad DPR 2D 1.0× en ${vp.nombre}: css=${nitidez2d1x.anchoCss}x${nitidez2d1x.altoCss}, fisico=${nitidez2d1x.anchoFisico}x${nitidez2d1x.altoFisico}, dpr=${nitidez2d1x.dprEsperado}`
        ).toBe(true);

        expect(monitor.obtenerTodos()).toEqual([]);
      } finally {
        await contexto.close();
      }
    });
  }

  test('Filtro Rojo real ([data-tema="rojo"]): 3 guías celestes y Telrad activos simultáneamente con fondo #000000 y cero píxeles fuera del espectro rojo', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: VIEWPORT_BOVEDA,
      deviceScaleFactor: DPR_ESCRITORIO,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const page = await contexto.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'rojo',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');

      const seccionBoveda = page.locator('section[aria-label="Bóveda Celeste en Tiempo Real"]');
      const canvasBoveda = seccionBoveda.locator('canvas').first();
      await esperarCanvasListoHiDpi(page, canvasBoveda);

      // Activar las 3 guías celestes y Telrad desde la hoja de capas
      const dockToolbar = seccionBoveda.locator(
        '[data-dock-boveda="minimalista"] [role="toolbar"]'
      );
      await dockToolbar.getByRole('button', { name: /Capas/i }).click();
      const hojaCapas = seccionBoveda.locator('[data-hoja-capas="abierta"]');
      await hojaCapas
        .getByRole('button', { name: 'Alternar guía del meridiano local' })
        .click();
      await hojaCapas
        .getByRole('button', { name: 'Alternar guía del ecuador celeste' })
        .click();
      await hojaCapas.getByRole('button', { name: 'Alternar guía de la eclíptica' }).click();
      await hojaCapas
        .getByRole('radiogroup', { name: 'Retícula visual óptica' })
        .getByRole('radio', { name: /^Retícula Telrad:/ })
        .click();

      // Escanear con la hoja abierta en modo rojo
      await page.waitForTimeout(200);
      await esperarFuentesYEstabilidad(page);
      const capturaConHoja = await page.screenshot({ type: 'png', fullPage: false });
      const escaneoConHoja = await escanearFiltroRojoEnPng(page, capturaConHoja, 1);
      expect(escaneoConHoja.pixelesEvaluados).toBeGreaterThan(0);
      expect(escaneoConHoja.pixelesInfractorColor).toBe(0);

      // Cerrar hoja, acercar zoom >= 2.0× para renderizar los 3 anillos Telrad a escala real y escanear PNG
      await hojaCapas
        .getByRole('button', { name: 'Cerrar hoja de capas y herramientas' })
        .click();
      await canvasBoveda.focus();
      for (let paso = 0; paso < 5; paso += 1) {
        await page.keyboard.press('+');
      }
      await page.waitForTimeout(200);
      await esperarFuentesYEstabilidad(page);

      const fondoBody = await page.evaluate(
        () => window.getComputedStyle(document.body).backgroundColor
      );
      expect(fondoBody).toBe('rgb(0, 0, 0)');

      const capturaBovedaZoom = await page.screenshot({ type: 'png', fullPage: false });
      const escaneoZoom = await escanearFiltroRojoEnPng(page, capturaBovedaZoom, 1);
      expect(escaneoZoom.pixelesEvaluados).toBeGreaterThan(0);
      expect(
        escaneoZoom.pixelesInfractorColor,
        `Fuga de color en Filtro Rojo con guías celestes + Telrad: muestra=${JSON.stringify(escaneoZoom.muestraInfractorRgb)}`
      ).toBe(0);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });
});

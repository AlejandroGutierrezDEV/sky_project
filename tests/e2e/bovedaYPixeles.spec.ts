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

      // 4. Píldora de estado en cabecera coherente con cielo diurno (no muestra NELM ≤)
      const pildoraEstado = seccionBoveda.locator('[data-pildora-calidad-cielo]').first();
      await expect(pildoraEstado).toBeVisible();
      await expect(pildoraEstado).toHaveAttribute('data-pildora-calidad-cielo', 'diurno');
      const textoPildora = ((await pildoraEstado.textContent()) ?? '').trim();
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
});

import { expect, test, type Page } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarSinDesbordeHorizontal,
} from './utilidadesVisuales.ts';

const CLAVE_CUADERNO_STORAGE = 'skyproject_cuaderno_v1';

const REGISTROS_CUADERNO_E2E = [
  {
    id: 'e2e-an-1',
    astroId: 'M42',
    nombreAstro: 'M42 · Nebulosa de Orión',
    categoriaAstro: 'messier',
    fechaIso: '2026-12-28T22:15:00.000Z',
    claveDiaCivil: '2026-12-28',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid (Observatorio)',
    latitud: 40.4168,
    longitud: -3.7038,
    bortle: 4,
    seeing: 4,
    equipoUsado: 'Prismáticos 10×50',
    notas: 'Región central del Trapecio bien definida',
  },
  {
    id: 'e2e-an-2',
    astroId: 'M31',
    nombreAstro: 'M31 · Galaxia de Andrómeda',
    categoriaAstro: 'messier',
    fechaIso: '2026-12-29T21:45:00.000Z',
    claveDiaCivil: '2026-12-29',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid (Observatorio)',
    latitud: 40.4168,
    longitud: -3.7038,
    bortle: 4,
    seeing: 5,
    equipoUsado: 'Dobson 200/1200',
    notas: 'Núcleo brillante con galaxias satélite',
  },
  {
    id: 'e2e-an-3',
    astroId: 'NGC 869',
    nombreAstro: 'NGC 869 · Doble Cúmulo de Perseo',
    categoriaAstro: 'estrella',
    fechaIso: '2026-12-30T21:10:00.000Z',
    claveDiaCivil: '2026-12-30',
    timezone: 'Europe/Madrid',
    observatorioNombre: 'Madrid (Observatorio)',
    latitud: 40.4168,
    longitud: -3.7038,
    bortle: 4,
    seeing: 3,
    equipoUsado: 'Dobson 200/1200',
    notas: 'Abundantes gigantes azules en el campo',
  },
];

async function abrirPestanaAnaliticaCuaderno(page: Page) {
  await page.goto('/');

  const botonHerramientas = page
    .getByRole('tab', { name: /Herramientas/i })
    .or(page.getByRole('button', { name: /Herramientas/i }))
    .first();
  await expect(botonHerramientas).toBeVisible();
  await botonHerramientas.click();

  const botonCuaderno = page.getByRole('tab', { name: /Cuaderno/i }).first();
  await expect(botonCuaderno).toBeVisible();
  await botonCuaderno.click();

  const pestanaAnalitica = page.getByRole('tab', { name: /Analítica/i }).first();
  await expect(pestanaAnalitica).toBeVisible();
  await pestanaAnalitica.click();

  const panelAnalitica = page.locator('[data-panel-analitica-cuaderno="true"]');
  await expect(panelAnalitica).toBeVisible();
  return panelAnalitica;
}

test.describe('Cuaderno Vivo — Analítica histórica, Atlas de 88 constelaciones y ranking diario', () => {
  test('estados vacíos claros en 1440x900 con cuaderno vacío y atlas 88 / 110 / NGC-IC', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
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

      await page.addInitScript((clave) => {
        window.localStorage.removeItem(clave);
      }, CLAVE_CUADERNO_STORAGE);

      const panel = await abrirPestanaAnaliticaCuaderno(page);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(
        fuentes.faltantes,
        `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
      ).toEqual([]);

      await expect(
        panel.getByText(/Registra al menos 2 noches con seeing \(1–5\)/i)
      ).toBeVisible();
      await expect(panel.getByText(/Atlas de 88 constelaciones/i)).toBeVisible();
      await expect(panel.getByText(/Messier 0\/110 · NGC\/IC 0\/\d+/i)).toBeVisible();

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en escritorio vacío: ${desborde.excesoPx}px`).toBe(
        true
      );
      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('mapa de calor interactivo, filtro del atlas y puente Planificar con datos precargados en 1440x900', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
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

      await page.addInitScript(
        ({ clave, registrosJson }) => {
          window.localStorage.setItem(clave, registrosJson);
        },
        {
          clave: CLAVE_CUADERNO_STORAGE,
          registrosJson: JSON.stringify(REGISTROS_CUADERNO_E2E),
        }
      );

      const panel = await abrirPestanaAnaliticaCuaderno(page);
      await esperarFuentesYEstabilidad(page);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en 1440x900: ${desborde.excesoPx}px`).toBe(true);

      // Interacción con celda del mapa de calor y lectura aria-live="polite"
      const celdaDia29 = panel.locator('[data-clave-dia="2026-12-29"]');
      await expect(celdaDia29).toBeVisible();
      await celdaDia29.click();

      const detalleMapa = panel.locator('[data-mapa-calor-detalle="true"]');
      await expect(detalleMapa).toContainText('2026-12-29');
      await expect(detalleMapa).toContainText(/1 observación/i);
      await expect(detalleMapa).toContainText('5.00/5');

      // Filtro sin tildes en el Atlas de constelaciones
      const buscadorAtlas = panel.getByLabel('Buscar constelación en el atlas');
      await buscadorAtlas.fill('orion');
      const seccionAtlas = panel.getByLabel('Atlas unificado de 88 constelaciones');
      await expect(seccionAtlas.getByText('Orión')).toBeVisible();

      // Botón Planificar en sugerencias diarias con confirmación role="status"
      const seccionSugerencias = panel.getByLabel('¿Qué me falta observar hoy?');
      const botonPlanificar = seccionSugerencias
        .getByRole('button', { name: /^Planificar /i })
        .first();
      await expect(botonPlanificar).toBeVisible();
      await botonPlanificar.click();
      await expect(seccionSugerencias.getByRole('status')).toBeVisible();

      // Verifica áreas táctiles >= 44 px en todos los botones visibles del panel
      const botonesPequenos = await panel.locator('button').evaluateAll((botones) => {
        const problemas: Array<{ texto: string; altoPx: number }> = [];
        for (const boton of botones) {
          if (!(boton instanceof HTMLElement)) continue;
          const rect = boton.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (rect.height < 43.5) {
            problemas.push({
              texto: boton.textContent?.trim() || 'button',
              altoPx: Number(rect.height.toFixed(2)),
            });
          }
        }
        return problemas;
      });
      expect(botonesPequenos, 'Botones < 43.5 px en 1440x900').toEqual([]);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('contención móvil 390x844 sin desborde horizontal y targets táctiles >= 44 px', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });

    const page = await contexto.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'claro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.addInitScript(
        ({ clave, registrosJson }) => {
          window.localStorage.setItem(clave, registrosJson);
        },
        {
          clave: CLAVE_CUADERNO_STORAGE,
          registrosJson: JSON.stringify(REGISTROS_CUADERNO_E2E),
        }
      );

      const panel = await abrirPestanaAnaliticaCuaderno(page);
      await esperarFuentesYEstabilidad(page);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en móvil 390x844: ${desborde.excesoPx}px`).toBe(
        true
      );

      // Interacción móvil con mapa de calor, filtro de constelación y Planificar
      const celdaDia29 = panel.locator('[data-clave-dia="2026-12-29"]');
      await celdaDia29.click();
      await expect(panel.locator('[data-mapa-calor-detalle="true"]')).toContainText('2026-12-29');

      await panel.getByLabel('Buscar constelación en el atlas').fill('andromeda');
      await expect(
        panel.getByLabel('Atlas unificado de 88 constelaciones').getByText('Andrómeda')
      ).toBeVisible();

      const seccionSugerencias = panel.getByLabel('¿Qué me falta observar hoy?');
      const botonPlanificar = seccionSugerencias
        .getByRole('button', { name: /^Planificar /i })
        .first();
      await botonPlanificar.click();
      await expect(seccionSugerencias.getByRole('status')).toBeVisible();

      const botonesPequenos = await panel.locator('button').evaluateAll((botones) => {
        const problemas: Array<{ texto: string; altoPx: number }> = [];
        for (const boton of botones) {
          if (!(boton instanceof HTMLElement)) continue;
          const rect = boton.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (rect.height < 43.5) {
            problemas.push({
              texto: boton.textContent?.trim() || 'button',
              altoPx: Number(rect.height.toFixed(2)),
            });
          }
        }
        return problemas;
      });
      expect(botonesPequenos, 'Botones < 43.5 px en móvil 390x844').toEqual([]);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('blindaje estricto de Filtro Rojo (fondo #000000 y 0 píxeles fuera del espectro rojo) en Analítica', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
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

      await page.addInitScript(
        ({ clave, registrosJson }) => {
          window.localStorage.setItem(clave, registrosJson);
        },
        {
          clave: CLAVE_CUADERNO_STORAGE,
          registrosJson: JSON.stringify(REGISTROS_CUADERNO_E2E),
        }
      );

      const panel = await abrirPestanaAnaliticaCuaderno(page);
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');
      await esperarFuentesYEstabilidad(page);

      const fondoBody = await page.evaluate(
        () => window.getComputedStyle(document.body).backgroundColor
      );
      expect(fondoBody).toBe('rgb(0, 0, 0)');

      const celdaDia29 = panel.locator('[data-clave-dia="2026-12-29"]');
      await celdaDia29.click();
      await page.waitForTimeout(150);

      const png = await page.screenshot({ fullPage: false });
      const escaneo = await escanearFiltroRojoEnPng(page, png, 2);
      expect(escaneo.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneo.pixelesInfractorColor,
        `Píxeles fuera del espectro rojo en Analítica (muestra RGB: ${JSON.stringify(
          escaneo.muestraInfractorRgb
        )})`
      ).toBe(0);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });
});

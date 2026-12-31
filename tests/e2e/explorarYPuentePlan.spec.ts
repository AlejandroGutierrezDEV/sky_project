import { expect, test } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarContencionEnContenedor,
  verificarSinColisionRects,
  verificarSinDesbordeHorizontal,
} from './utilidadesVisuales.ts';

async function navegarACatalogosExplorar(page: import('@playwright/test').Page) {
  await page.goto('/');
  const botonExplorar = page
    .getByRole('tab', { name: /Explorar/i })
    .or(page.getByRole('button', { name: /Explorar/i }))
    .first();
  await botonExplorar.click();

  const botonCatalogos = page.getByRole('tab', { name: /Catálogos/i }).first();
  await expect(botonCatalogos).toBeVisible();
  await botonCatalogos.click();

  const barraObs = page.locator('[aria-label="Filtro de observabilidad real esta noche"]');
  await expect(barraObs).toBeVisible();
  return barraObs;
}

test.describe('Puente Explorar → Planificador y Hoja de Campo (Messier y NGC/IC)', () => {
  test('envío en lote, planificación individual idempotente, Hoja de Campo y Planificador en escritorio 1440x900', async ({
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

      const barraObs = await navegarACatalogosExplorar(page);

      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(
        fuentes.faltantes,
        `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
      ).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en escritorio: ${desborde.excesoPx}px`).toBe(true);

      const violacionesBarra = await verificarContencionEnContenedor(barraObs);
      expect(violacionesBarra, 'Contención de BarraObservabilidadCatalogo').toEqual([]);

      const botonesBarra = barraObs.locator('button');
      const colisionesBarra = await verificarSinColisionRects(botonesBarra, 1);
      expect(colisionesBarra, 'Colisión entre botones de BarraObservabilidadCatalogo').toEqual([]);

      // 1. Enviar top N al plan en Messier y comprobar aviso role="status" e idempotencia al repetir
      const botonLote = barraObs.getByRole('button', { name: /Enviar top \d+ al plan/i });
      await expect(botonLote).toBeEnabled();
      await botonLote.click();

      const avisoEstado = barraObs.getByRole('status');
      await expect(avisoEstado).toBeVisible();
      await expect(avisoEstado).toContainText(/añadido/i);

      await botonLote.click();
      await expect(avisoEstado).toContainText(/ya estaba/i);

      // 2. Planificar individual en Messier y repetir sin duplicar
      const botonPlanificarMessier = page
        .getByRole('button', { name: /^Planificar M\d+/i })
        .first();
      await expect(botonPlanificarMessier).toBeVisible();
      await botonPlanificarMessier.click();
      await expect(avisoEstado).toBeVisible();

      // 3. Cambiar a pestaña NGC/IC, planificar uno y enviar lote
      const pestanaNgcIc = page.getByRole('button', { name: /NGC\/IC/i }).first();
      await pestanaNgcIc.click();

      const botonPlanificarNgc = page
        .getByRole('button', { name: /^Planificar (NGC|IC)\s+\d+/i })
        .first();
      await expect(botonPlanificarNgc).toBeVisible();
      await botonPlanificarNgc.click();
      await expect(avisoEstado).toContainText(/añadido al plan/i);

      // Repetir el mismo botón NGC/IC -> no duplica
      await botonPlanificarNgc.click();
      await expect(avisoEstado).toContainText(/ya estaba en el plan/i);

      // 4. Abrir HojaCampoModal directamente desde la barra
      const botonHojaCampo = barraObs.getByRole('button', { name: /Hoja de campo/i });
      await expect(botonHojaCampo).toBeEnabled();
      await botonHojaCampo.click();

      const dialogoHoja = page.locator('[data-hoja-campo-modal="true"] [role="dialog"]');
      await expect(dialogoHoja).toBeVisible();
      await esperarFuentesYEstabilidad(page);

      const desbordeHoja = await verificarSinDesbordeHorizontal(page, 1);
      expect(desbordeHoja.ok).toBe(true);

      // Cerrar con Escape
      await page.keyboard.press('Escape');
      await expect(dialogoHoja).toBeHidden();

      // 5. Cambiar al subpanel Planificador y verificar que los objetivos están presentes sin desborde
      const tabPlanificador = page.getByRole('tab', { name: /Planificador/i }).first();
      await tabPlanificador.click();
      await expect(page.getByText(/Hoja de observación/i).first()).toBeVisible();

      const desbordePlan = await verificarSinDesbordeHorizontal(page, 1);
      expect(desbordePlan.ok).toBe(true);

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

      const barraObs = await navegarACatalogosExplorar(page);
      await esperarFuentesYEstabilidad(page);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en móvil 390px: ${desborde.excesoPx}px`).toBe(true);

      const violacionesBarra = await verificarContencionEnContenedor(barraObs);
      expect(violacionesBarra, 'Contención móvil de BarraObservabilidadCatalogo').toEqual([]);

      const alturasInvalidas = await barraObs.locator('button').evaluateAll((botones) => {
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
      expect(alturasInvalidas, 'Botones de puente por debajo de 43.5 px en 390x844').toEqual([]);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('blindaje estricto de Filtro Rojo (0 píxeles no rojos) en Explorar y HojaCampoModal', async ({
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

      await page.goto('/');
      const botonFiltroRojo = page.getByRole('button', {
        name: 'Activar Filtro Rojo de visión nocturna en un toque',
      });
      await expect(botonFiltroRojo).toBeVisible();
      await botonFiltroRojo.click();
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');
      await page.waitForTimeout(350);

      const botonExplorar = page
        .getByRole('tab', { name: /Explorar/i })
        .or(page.getByRole('button', { name: /Explorar/i }))
        .first();
      await botonExplorar.click();

      const botonCatalogos = page.getByRole('tab', { name: /Catálogos/i }).first();
      await expect(botonCatalogos).toBeVisible();
      await botonCatalogos.click();

      const barraObs = page.locator('[aria-label="Filtro de observabilidad real esta noche"]');
      await expect(barraObs).toBeVisible();
      await esperarFuentesYEstabilidad(page);

      const botonLote = barraObs.getByRole('button', { name: /Enviar top \d+ al plan/i });
      await botonLote.click();
      await expect(barraObs.getByRole('status')).toBeVisible();
      await page.waitForTimeout(150);
      await esperarFuentesYEstabilidad(page);

      const pngExplorar = await page.screenshot({ fullPage: false });
      const escaneoExplorar = await escanearFiltroRojoEnPng(page, pngExplorar, 2);
      expect(escaneoExplorar.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneoExplorar.pixelesInfractorColor,
        `Píxeles no rojos en Explorar (muestra RGB: ${JSON.stringify(
          escaneoExplorar.muestraInfractorRgb
        )})`
      ).toBe(0);

      // Abrir HojaCampoModal en tema rojo y escanear píxeles PNG
      await barraObs.getByRole('button', { name: /Hoja de campo/i }).click();
      const dialogoHoja = page.locator('[data-hoja-campo-modal="true"] [role="dialog"]');
      await expect(dialogoHoja).toBeVisible();
      await esperarFuentesYEstabilidad(page);

      const pngHoja = await page.screenshot({ fullPage: false });
      const escaneoHoja = await escanearFiltroRojoEnPng(page, pngHoja, 2);
      expect(escaneoHoja.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneoHoja.pixelesInfractorColor,
        `Píxeles no rojos en HojaCampoModal (muestra RGB: ${JSON.stringify(
          escaneoHoja.muestraInfractorRgb
        )})`
      ).toBe(0);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });
});

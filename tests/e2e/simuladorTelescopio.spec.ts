import { expect, test, type Page, type Response } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarSinDesbordeHorizontal,
} from './utilidadesVisuales.ts';

async function navegarASimuladorTelescopio(page: Page) {
  await page.goto('/');

  const botonHerramientas = page
    .getByRole('tab', { name: /Herramientas/i })
    .or(page.getByRole('button', { name: /Herramientas/i }))
    .first();
  await expect(botonHerramientas).toBeVisible();
  await botonHerramientas.click();

  const tabTelescopio = page.getByRole('tab', { name: /Telescopio/i }).first();
  if (await tabTelescopio.isVisible()) {
    await tabTelescopio.click();
  }

  const encabezado = page.getByRole('heading', {
    name: /Simulador de Telescopio y FOV Real/i,
  });
  await expect(encabezado).toBeVisible();

  const seccion = encabezado.locator('xpath=ancestor::section[1]');
  await expect(seccion).toBeVisible();
  return seccion;
}

test.describe('Simulador de Telescopio Pro — Catálogo NGC/IC, Velo de Cielo y Filtro Rojo', () => {
  test('escritorio 1440×900: filtro NGC/IC (76), objeto sin 404, Sol ISO 12312-2, Simular cielo real y comparador A vs B', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });

    const page = await contexto.newPage();
    const respuestas404: string[] = [];
    page.on('response', (resp: Response) => {
      if (resp.status() === 404) {
        respuestas404.push(resp.url());
      }
    });

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      const seccion = await navegarASimuladorTelescopio(page);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(
        fuentes.faltantes,
        `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
      ).toEqual([]);

      const desbordeInicial = await verificarSinDesbordeHorizontal(page, 1);
      expect(
        desbordeInicial.ok,
        `Desborde horizontal en escritorio: ${desbordeInicial.excesoPx}px`
      ).toBe(true);

      // 1. Verificar botón Anotar en Cuaderno visible y altura táctil >= 44 px
      const botonCuaderno = seccion.getByRole('button', { name: /Anotar en Cuaderno/i });
      await expect(botonCuaderno).toBeVisible();

      // 2. Filtro NGC/IC con conteo real (>= 76) y selección de un objeto sin foto ni 404
      const grupoOrigen = seccion.getByRole('group', {
        name: /Filtrar objetivos por catálogo de origen/i,
      });
      const chipNgcIc = grupoOrigen.getByRole('button', { name: /NGC\/IC/i });
      const textoChipNgc = (await chipNgcIc.textContent()) ?? '';
      const matchConteoNgc = /\((\d+)\)/.exec(textoChipNgc);
      const conteoNgc = matchConteoNgc ? Number(matchConteoNgc[1]) : 0;
      expect(conteoNgc).toBeGreaterThanOrEqual(76);
      await chipNgcIc.click();
      await expect(chipNgcIc).toHaveAttribute('aria-pressed', 'true');
      await expect(seccion.getByText(`${conteoNgc} visibles`)).toBeVisible();

      const buscador = seccion.getByRole('searchbox', {
        name: /Buscar objetivo en el simulador de telescopio/i,
      });
      await buscador.fill('NGC 7000');
      const botonNgc7000 = seccion.getByRole('button', { name: /NGC 7000/i }).first();
      await expect(botonNgc7000).toBeVisible();
      await botonNgc7000.click();

      const bloqueObs = seccion.locator('[data-observabilidad-simulador="true"]');
      await expect(bloqueObs).toContainText(/Esta noche/i);
      await expect(bloqueObs).toContainText(/Alt\. máx\./i);

      // 3. Toggle Simular cielo real y etiqueta Estimación orientativa
      const toggleCieloReal = seccion.getByRole('button', { name: /Simular cielo real/i });
      await expect(toggleCieloReal).toHaveAttribute('aria-pressed', 'true');
      await expect(seccion.getByText(/Estimación orientativa/i).first()).toBeVisible();

      // 4. Activar comparador A vs B y comprobar fila Visibilidad estimada
      const botonComparar = seccion.getByRole('button', { name: /Comparar oculares/i });
      await botonComparar.click();
      await expect(botonComparar).toHaveAttribute('aria-pressed', 'true');

      const tablaComparativa = seccion.getByRole('table', {
        name: /Comparativa óptica entre Ocular A y Ocular B/i,
      });
      await expect(tablaComparativa).toBeVisible();
      await expect(tablaComparativa).toContainText('Visibilidad estimada');

      // 5. Seleccionar el Sol y confirmar aviso obligatorio ISO 12312-2
      await grupoOrigen.getByRole('button', { name: /Sistema Solar/i }).click();
      await buscador.fill('Sol');
      const botonSol = seccion.getByRole('button', { name: /^Sol\s/i }).first();
      await expect(botonSol).toBeVisible();
      await botonSol.click();

      await expect(seccion.getByRole('alert').first()).toContainText(/ISO 12312-2/i);
      await expect(seccion.locator('[data-velo-cielo-ocular="activo"]')).toHaveCount(0);

      // 6. Verificar controles táctiles clave >= 44 px y cero desborde horizontal
      const alturasInvalidas = await seccion
        .locator(
          '[role="group"][aria-label="Filtrar objetivos por catálogo de origen"] button, button:has-text("Simular cielo real"), button:has-text("Anotar en Cuaderno")'
        )
        .evaluateAll((botones) => {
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
      expect(alturasInvalidas, 'Controles táctiles < 43.5 px en escritorio').toEqual([]);

      const desbordeFinal = await verificarSinDesbordeHorizontal(page, 1);
      expect(desbordeFinal.ok).toBe(true);
      expect(respuestas404, 'Se detectaron respuestas HTTP 404').toEqual([]);
      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('móvil 390×844: sin desborde horizontal, fuentes locales, controles >= 44 px y visibilidad de Anotar en Cuaderno', async ({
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

      const seccion = await navegarASimuladorTelescopio(page);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en móvil 390px: ${desborde.excesoPx}px`).toBe(true);

      await expect(seccion.getByRole('button', { name: /Anotar en Cuaderno/i })).toBeVisible();
      await expect(seccion.getByRole('button', { name: /Simular cielo real/i })).toBeVisible();

      // Activar modo comparador en móvil 390×844 y validar cero overflow horizontal
      await seccion.getByRole('button', { name: /Comparar oculares/i }).click();
      await esperarFuentesYEstabilidad(page);
      const desbordeComparador = await verificarSinDesbordeHorizontal(page, 1);
      expect(
        desbordeComparador.ok,
        `Desborde horizontal en comparador móvil 390px: ${desbordeComparador.excesoPx}px`
      ).toBe(true);

      const alturasInvalidas = await seccion
        .locator(
          '[role="group"][aria-label="Filtrar objetivos por catálogo de origen"] button, button:has-text("Simular cielo real"), button:has-text("Anotar en Cuaderno")'
        )
        .evaluateAll((botones) => {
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
      expect(alturasInvalidas, 'Controles táctiles < 43.5 px en móvil 390×844').toEqual([]);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('Filtro Rojo real ([data-tema="rojo"]): 0 píxeles fuera del espectro rojo con Simular cielo real sobre NGC/IC y fotografía real (M31)', async ({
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

      const seccion = await navegarASimuladorTelescopio(page);
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');
      await esperarFuentesYEstabilidad(page);

      const fondoBody = await page.evaluate(
        () => window.getComputedStyle(document.body).backgroundColor
      );
      expect(fondoBody).toBe('rgb(0, 0, 0)');

      // 1. Objeto NGC/IC (sin foto, con velo de cielo real activo)
      const grupoOrigen = seccion.getByRole('group', {
        name: /Filtrar objetivos por catálogo de origen/i,
      });
      await grupoOrigen.getByRole('button', { name: /NGC\/IC/i }).click();
      const buscador = seccion.getByRole('searchbox', {
        name: /Buscar objetivo en el simulador de telescopio/i,
      });
      await buscador.fill('NGC 7000');
      await seccion.getByRole('button', { name: /NGC 7000/i }).first().click();

      const visor = seccion.locator('[data-visor-ocular-svg="true"]').first();
      await visor.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      await esperarFuentesYEstabilidad(page);

      const capturaNgc = await page.screenshot({ type: 'png', fullPage: false });
      const escaneoNgc = await escanearFiltroRojoEnPng(page, capturaNgc, 2);
      expect(escaneoNgc.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneoNgc.pixelesInfractorColor,
        `Píxeles no rojos detectados con NGC 7000 en Filtro Rojo (muestra RGB: ${JSON.stringify(
          escaneoNgc.muestraInfractorRgb
        )})`
      ).toBe(0);

      // 2. Objeto con fotografía real local (M31) y Simular cielo real activo
      await grupoOrigen.getByRole('button', { name: /Messier/i }).click();
      await buscador.fill('M31');
      await seccion.getByRole('button', { name: /M31/i }).first().click();
      await visor.scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      await esperarFuentesYEstabilidad(page);

      const capturaM31 = await page.screenshot({ type: 'png', fullPage: false });
      const escaneoM31 = await escanearFiltroRojoEnPng(page, capturaM31, 2);
      expect(escaneoM31.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneoM31.pixelesInfractorColor,
        `Píxeles no rojos detectados con M31 (foto real) en Filtro Rojo (muestra RGB: ${JSON.stringify(
          escaneoM31.muestraInfractorRgb
        )})`
      ).toBe(0);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });
});

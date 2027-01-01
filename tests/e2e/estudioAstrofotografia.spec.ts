import { expect, test, type Page } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarContencionEnContenedor,
  verificarSinColisionRects,
  verificarSinDesbordeHorizontal,
} from './utilidadesVisuales.ts';

const CLAVE_HORIZONTE_STORAGE = 'skyproject_horizonte_v1';

const PERFIL_HORIZONTE_ELEVADO_JSON = JSON.stringify({
  idPreset: 'personalizado',
  puntos: [0, 45, 90, 135, 180, 225, 270, 315].map((acimutGrados) => ({
    acimutGrados,
    altitudGrados: 70,
  })),
});

async function navegarAEstudioAstrofoto(page: Page) {
  await page.goto('/');

  const botonHerramientas = page
    .getByRole('tab', { name: /Herramientas/i })
    .or(page.getByRole('button', { name: /Herramientas/i }))
    .first();
  await expect(botonHerramientas).toBeVisible();
  await botonHerramientas.click();

  const tabAstrofoto = page.getByRole('tab', { name: /Astrofoto/i }).first();
  await expect(tabAstrofoto).toBeVisible();
  await tabAstrofoto.click();

  const seccionEstudio = page.locator(
    'section[aria-label="Estudio de Astrofotografía y Encuadre"]'
  );
  await expect(seccionEstudio).toBeVisible();
  await expect(seccionEstudio.locator('[data-resumen-horizonte-astrofoto]')).toBeVisible();

  return seccionEstudio;
}

test.describe('Estudio de Astrofotografía consciente del horizonte local y Filtro Rojo', () => {
  test('escritorio 1440×900: fuentes locales, sin desborde/solapes, sin NaN y reacción al horizonte elevado en localStorage', async ({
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

      // 1. Escenario con horizonte despejado por defecto
      const seccionEstudio = await navegarAEstudioAstrofoto(page);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(
        fuentes.faltantes,
        `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
      ).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en escritorio: ${desborde.excesoPx}px`).toBe(true);

      const resumenHorizonte = seccionEstudio.locator('[data-resumen-horizonte-astrofoto]');
      const textoDespejado = ((await resumenHorizonte.textContent()) ?? '').trim();
      expect(textoDespejado).not.toContain('NaN');
      expect(textoDespejado).toMatch(/\d+\s*min\s*útiles/i);
      expect(textoDespejado).toMatch(/\d+\s*min\/panel/i);

      const estadoInicial = await resumenHorizonte.getAttribute('data-resumen-horizonte-astrofoto');
      expect(estadoInicial).toBe('despejado');

      const violacionesResumen = await verificarContencionEnContenedor(resumenHorizonte);
      expect(violacionesResumen, 'Contención de la franja de horizonte en escritorio').toEqual([]);

      const grupoColumnas = seccionEstudio.locator(
        '[role="group"][aria-label="Paneles horizontales del mosaico"] button'
      );
      const colisionesMosaico = await verificarSinColisionRects(grupoColumnas, 1);
      expect(colisionesMosaico, 'Colisión entre botones de columnas del mosaico').toEqual([]);

      // 2. Configurar horizonte elevado (70°) en localStorage y recargar
      await page.evaluate(
        ({ clave, valor }) => {
          window.localStorage.setItem(clave, valor);
        },
        { clave: CLAVE_HORIZONTE_STORAGE, valor: PERFIL_HORIZONTE_ELEVADO_JSON }
      );

      const seccionConHorizonte = await navegarAEstudioAstrofoto(page);
      await esperarFuentesYEstabilidad(page);

      const resumenConHorizonte = seccionConHorizonte.locator('[data-resumen-horizonte-astrofoto]');
      const textoConHorizonte = ((await resumenConHorizonte.textContent()) ?? '').trim();
      const estadoConHorizonte = await resumenConHorizonte.getAttribute(
        'data-resumen-horizonte-astrofoto'
      );

      expect(textoConHorizonte).not.toContain('NaN');
      expect(textoConHorizonte).not.toBe(textoDespejado);
      expect(['parcial_horizonte', 'bloqueado_horizonte']).toContain(estadoConHorizonte);

      const desbordeElevado = await verificarSinDesbordeHorizontal(page, 1);
      expect(desbordeElevado.ok).toBe(true);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('móvil 390×844: sin desborde horizontal, contención y botones >= 44 px', async ({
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

      const seccionEstudio = await navegarAEstudioAstrofoto(page);
      await esperarFuentesYEstabilidad(page);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal en móvil 390px: ${desborde.excesoPx}px`).toBe(true);

      const resumenHorizonte = seccionEstudio.locator('[data-resumen-horizonte-astrofoto]');
      const violacionesResumen = await verificarContencionEnContenedor(resumenHorizonte);
      expect(violacionesResumen, 'Contención de resumen de horizonte en 390px').toEqual([]);

      const textoResumen = ((await resumenHorizonte.textContent()) ?? '').trim();
      expect(textoResumen).not.toContain('NaN');

      const botonesMosaicoYAcciones = seccionEstudio.locator(
        '[role="group"][aria-label="Paneles horizontales del mosaico"] button, [role="group"][aria-label="Paneles verticales del mosaico"] button'
      );
      const alturasInvalidas = await botonesMosaicoYAcciones.evaluateAll((botones) => {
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
      expect(
        alturasInvalidas,
        'Botones del mosaico por debajo de 43.5 px en móvil 390×844'
      ).toEqual([]);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('Filtro Rojo real ([data-tema="rojo"]): 0 píxeles no rojos en EstudioAstrofotografia con horizonte elevado', async ({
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
        ({ clave, valor }) => {
          window.localStorage.setItem(clave, valor);
        },
        { clave: CLAVE_HORIZONTE_STORAGE, valor: PERFIL_HORIZONTE_ELEVADO_JSON }
      );

      await page.goto('/');
      const botonFiltroRojo = page.getByRole('button', {
        name: 'Activar Filtro Rojo de visión nocturna en un toque',
      });
      await expect(botonFiltroRojo).toBeVisible();
      await botonFiltroRojo.click();
      await expect(page.locator('html')).toHaveAttribute('data-tema', 'rojo');
      await page.waitForTimeout(300);

      const botonHerramientas = page
        .getByRole('tab', { name: /Herramientas/i })
        .or(page.getByRole('button', { name: /Herramientas/i }))
        .first();
      await botonHerramientas.click();

      const tabAstrofoto = page.getByRole('tab', { name: /Astrofoto/i }).first();
      await expect(tabAstrofoto).toBeVisible();
      await tabAstrofoto.click();

      const resumenHorizonte = page.locator('[data-resumen-horizonte-astrofoto]');
      await expect(resumenHorizonte).toBeVisible();
      await resumenHorizonte.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      await esperarFuentesYEstabilidad(page);

      const capturaPng = await page.screenshot({ type: 'png', fullPage: false });
      const escaneo = await escanearFiltroRojoEnPng(page, capturaPng, 2);
      expect(escaneo.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneo.pixelesInfractorColor,
        `Píxeles no rojos detectados en EstudioAstrofotografia (muestra RGB: ${JSON.stringify(
          escaneo.muestraInfractorRgb
        )})`
      ).toBe(0);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });
});

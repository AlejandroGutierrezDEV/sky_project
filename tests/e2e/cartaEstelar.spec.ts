import { expect, test, type Page } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarContencionEnContenedor,
  verificarNitidezCanvas,
  verificarSinColisionRects,
  verificarSinDesbordeHorizontal,
} from './utilidadesVisuales.ts';

const CLAVE_HORIZONTE_STORAGE = 'skyproject_horizonte_v1';

const PERFIL_HORIZONTE_PRUEBA = {
  idPreset: 'urbano_balcon',
  puntos: [
    { acimutGrados: 0, altitudGrados: 5 },
    { acimutGrados: 45, altitudGrados: 10 },
    { acimutGrados: 90, altitudGrados: 15 },
    { acimutGrados: 135, altitudGrados: 28 },
    { acimutGrados: 180, altitudGrados: 35 },
    { acimutGrados: 225, altitudGrados: 25 },
    { acimutGrados: 270, altitudGrados: 12 },
    { acimutGrados: 315, altitudGrados: 8 },
  ],
};

async function navegarACartaEstelar(page: Page) {
  await page.goto('/');
  const botonExplorar = page
    .getByRole('tab', { name: /Explorar/i })
    .or(page.getByRole('button', { name: /Explorar/i }))
    .first();
  await expect(botonExplorar).toBeVisible();
  await botonExplorar.click();

  const botonCarta = page.getByRole('button', { name: /Carta Astronómica/i }).first();
  await expect(botonCarta).toBeVisible();
  await botonCarta.click();

  const barraCarta = page.locator('[data-barra-carta-imprimible="true"]');
  await expect(barraCarta).toBeVisible();
  const canvasCarta = page.locator('[data-carta-estelar-contenedor="true"] canvas');
  await expect(canvasCarta).toBeVisible();
  return { barraCarta, canvasCarta };
}

test.describe('Carta Estelar Imprimible — Horizonte, Observabilidad, A4 y Filtro Rojo', () => {
  test('escritorio 1440x900 (DPR 2x): horizonte local, observabilidad simple_vista, impresión A4 y limpieza afterprint', async ({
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
        (datos) => {
          window.localStorage.setItem(datos.clave, datos.valor);
          window.print = () => {};
        },
        {
          clave: CLAVE_HORIZONTE_STORAGE,
          valor: JSON.stringify(PERFIL_HORIZONTE_PRUEBA),
        }
      );

      const { barraCarta, canvasCarta } = await navegarACartaEstelar(page);

      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(
        fuentes.faltantes,
        `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
      ).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal escritorio: ${desborde.excesoPx}px`).toBe(true);

      const violacionesBarra = await verificarContencionEnContenedor(barraCarta);
      expect(violacionesBarra, 'Contención de barra de Carta Estelar').toEqual([]);

      const colisionesBarra = await verificarSinColisionRects(barraCarta.locator('button'), 1);
      expect(colisionesBarra, 'Colisiones entre botones de barra de Carta Estelar').toEqual([]);

      // Paridad DPR 2x en el lienzo de la Carta Estelar
      const nitidez = await verificarNitidezCanvas(canvasCarta, 2, 3);
      expect(nitidez.anchoCss).toBeGreaterThan(240);
      expect(
        nitidez.cumpleParidadDpr,
        `Paridad DPR 2x incumplida: ${JSON.stringify(nitidez)}`
      ).toBe(true);

      // Maletín vacío -> modo simple_vista
      await expect(barraCarta).toContainText(/Evaluando a simple vista \(sin telescopio activo\)/i);

      const conteo = barraCarta.locator('[data-conteo-objetos-carta="true"]');
      await expect(conteo).toHaveText('188 / 188 objetos');

      // Activar Horizonte local
      const botonHorizonte = barraCarta.getByRole('button', { name: /Horizonte local/i });
      await expect(botonHorizonte).toBeEnabled();
      await botonHorizonte.click();
      await expect(botonHorizonte).toHaveAttribute('aria-pressed', 'true');

      // Cambiar filtro de observabilidad y comprobar actualización real de conteos .dato-tabular
      const botonObservables = barraCarta.getByRole('button', { name: /Observables hoy/i });
      await botonObservables.click();
      await expect(botonObservables).toHaveAttribute('aria-pressed', 'true');

      const textoFiltrado = (await conteo.textContent())?.trim() ?? '';
      expect(textoFiltrado).toMatch(/^\d+ \/ 188 objetos$/);
      expect(textoFiltrado).not.toBe('188 / 188 objetos');

      // Flujo Imprimir A4 con window.print interceptado
      const botonImprimir = barraCarta.getByRole('button', { name: /Imprimir A4/i });
      await botonImprimir.click();

      await expect(page.locator('body')).toHaveAttribute('data-imprimiendo-carta', 'true');

      const hojaImpresion = page.locator('[data-hoja-impresion-carta="true"]');
      await expect(hojaImpresion).toContainText('ConSidera Astro');
      await expect(hojaImpresion).toContainText('Europe/Madrid');

      const srcImagenA4 = await hojaImpresion.locator('img').getAttribute('src');
      expect(srcImagenA4).toBeTruthy();
      expect(srcImagenA4?.startsWith('data:image/png;base64,')).toBe(true);
      expect((srcImagenA4 ?? '').length).toBeGreaterThan(200);

      // Emitir afterprint y confirmar limpieza de data-imprimiendo-carta
      await page.evaluate(() => {
        window.dispatchEvent(new Event('afterprint'));
      });
      await expect(page.locator('body')).not.toHaveAttribute('data-imprimiendo-carta', 'true');

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('móvil 390x844 (DPR 1x): contención sin desborde, targets >= 44 px y paridad DPR 1x', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1,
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

      const { barraCarta, canvasCarta } = await navegarACartaEstelar(page);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal móvil 390px: ${desborde.excesoPx}px`).toBe(true);

      const violacionesBarra = await verificarContencionEnContenedor(barraCarta);
      expect(violacionesBarra, 'Contención móvil barra Carta Estelar').toEqual([]);

      const alturasInvalidas = await barraCarta.locator('button').evaluateAll((botones) => {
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
      expect(alturasInvalidas, 'Botones de Carta Estelar < 43.5 px en 390x844').toEqual([]);

      // Paridad DPR 1x en el lienzo de la Carta Estelar
      const nitidez = await verificarNitidezCanvas(canvasCarta, 1, 2);
      expect(nitidez.anchoCss).toBeGreaterThan(240);
      expect(
        nitidez.cumpleParidadDpr,
        `Paridad DPR 1x incumplida: ${JSON.stringify(nitidez)}`
      ).toBe(true);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('blindaje estricto de Filtro Rojo (0 píxeles no rojos) con horizonte local y filtros activos', async ({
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
        (datos) => {
          window.localStorage.setItem(datos.clave, datos.valor);
        },
        {
          clave: CLAVE_HORIZONTE_STORAGE,
          valor: JSON.stringify(PERFIL_HORIZONTE_PRUEBA),
        }
      );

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

      const botonCarta = page.getByRole('button', { name: /Carta Astronómica/i }).first();
      await expect(botonCarta).toBeVisible();
      await botonCarta.click();

      const barraCarta = page.locator('[data-barra-carta-imprimible="true"]');
      await expect(barraCarta).toBeVisible();
      await expect(page.locator('[data-carta-estelar-contenedor="true"] canvas')).toBeVisible();

      // Activar Horizonte local y filtro Observables hoy en tema rojo
      await barraCarta.getByRole('button', { name: /Horizonte local/i }).click();
      await barraCarta.getByRole('button', { name: /Observables hoy/i }).click();
      await esperarFuentesYEstabilidad(page);

      const pngCartaRoja = await page.screenshot({ fullPage: false });
      const escaneo = await escanearFiltroRojoEnPng(page, pngCartaRoja, 2);
      expect(escaneo.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneo.pixelesInfractorColor,
        `Píxeles no rojos en Carta Estelar (muestra RGB: ${JSON.stringify(
          escaneo.muestraInfractorRgb
        )})`
      ).toBe(0);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });
});

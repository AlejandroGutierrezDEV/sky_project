import fs from 'node:fs';
import { expect, test, type Download, type Locator, type Page } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarContencionEnContenedor,
  verificarSinColisionRects,
  verificarSinDesbordeHorizontal,
} from './utilidadesVisuales.ts';

const CLAVE_PLANIFICADOR_STORAGE = 'skyproject_planificador_sesion_v1';

const OBJETIVOS_PLANIFICADOR_PRUEBA = [
  {
    id: 'M42',
    codigo: 'M42',
    nombre: 'Nebulosa de Orión',
    categoria: 'messier',
    magnitud: 4.0,
    constelacion: 'Orión',
    raHoras: 5.5881,
    decGrados: -5.3911,
    observado: false,
    notas: 'Observar el Trapecio con ocular medio',
  },
  {
    id: 'M31',
    codigo: 'M31',
    nombre: 'Galaxia de Andrómeda',
    categoria: 'messier',
    magnitud: 3.4,
    constelacion: 'Andrómeda',
    raHoras: 0.7122,
    decGrados: 41.2689,
    observado: false,
    notas: 'Comprobar núcleo y satélites M32/M110',
  },
] as const;

async function leerContenidoDescargaUtf8(descarga: Download): Promise<string> {
  const ruta = await descarga.path();
  expect(ruta, 'La descarga de Playwright debe producir una ruta temporal válida').toBeTruthy();
  return fs.readFileSync(ruta as string, 'utf8');
}

function validarDocumentoIcsRfc5545(contenido: string): void {
  expect(contenido).toContain('BEGIN:VCALENDAR\r\n');
  expect(contenido).toContain('END:VCALENDAR\r\n');
  // Saltos de línea estrictamente CRLF
  expect(contenido.replace(/\r\n/g, '').includes('\n')).toBe(false);

  const desplegado = contenido.replace(/\r\n /g, '');
  const eventos = desplegado.match(/BEGIN:VEVENT/g) ?? [];
  expect(eventos.length).toBeGreaterThanOrEqual(1);

  const iniciosUtc = desplegado.match(/DTSTART:\d{8}T\d{6}Z/g) ?? [];
  const finesUtc = desplegado.match(/DTEND:\d{8}T\d{6}Z/g) ?? [];
  expect(iniciosUtc.length).toBe(eventos.length);
  expect(finesUtc.length).toBe(eventos.length);

  // Exactamente 1 VALARM (-PT60M) en el primer bloque de la secuencia
  const alarmas = desplegado.match(/BEGIN:VALARM/g) ?? [];
  expect(alarmas).toHaveLength(1);
  expect(desplegado).toContain('TRIGGER:-PT60M\r\n');
}

async function abrirPlanificadorDesdeHerramientas(page: Page): Promise<Locator> {
  await page.goto('/');
  const tabHerramientas = page
    .getByRole('tab', { name: /Herramientas/i })
    .or(page.getByRole('button', { name: /Herramientas/i }))
    .first();
  await expect(tabHerramientas).toBeVisible();
  await tabHerramientas.click();

  const botonPlanificador = page.getByRole('button', { name: /Planificador Nocturno/i }).first();
  await expect(botonPlanificador).toBeVisible();
  await botonPlanificador.click();

  const dialogoPlanificador = page.getByRole('dialog', {
    name: /Planificador de sesión nocturna/i,
  });
  await expect(dialogoPlanificador).toBeVisible();
  return dialogoPlanificador;
}

async function verificarAlturasBotonesMin44(contenedor: Locator, contexto: string): Promise<void> {
  const alturasInvalidas = await contenedor.locator('button').evaluateAll((botones) => {
    const problemas: Array<{ texto: string; altoPx: number }> = [];
    for (const boton of botones) {
      if (!(boton instanceof HTMLElement)) continue;
      const estilo = window.getComputedStyle(boton);
      if (estilo.display === 'none' || estilo.visibility === 'hidden') continue;
      const rect = boton.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.height < 43.5) {
        problemas.push({
          texto: boton.textContent?.replace(/\s+/g, ' ').trim() || boton.getAttribute('aria-label') || 'button',
          altoPx: Number(rect.height.toFixed(2)),
        });
      }
    }
    return problemas;
  });
  expect(alturasInvalidas, `Botones < 43.5 px en ${contexto}`).toEqual([]);
}

test.describe('Planificador Nocturno, Exportación .ics y Hoja de Campo A4', () => {
  test('escritorio 1440x900: pestañas, exportación .ics (Hoja, Optimizador, Hoja de Campo) e impresión A4 sin colisiones', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
      acceptDownloads: true,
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
          clave: CLAVE_PLANIFICADOR_STORAGE,
          valor: JSON.stringify(OBJETIVOS_PLANIFICADOR_PRUEBA),
        }
      );

      const dialogo = await abrirPlanificadorDesdeHerramientas(page);

      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(
        fuentes.faltantes,
        `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
      ).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal escritorio: ${desborde.excesoPx}px`).toBe(true);

      // Botón Exportar .ics en Hoja de observación: altura >= 44 px, descarga y aviso role="status"
      const botonExportarIcsHoja = dialogo.getByRole('button', { name: /Exportar \.ics/i });
      await expect(botonExportarIcsHoja).toBeEnabled();
      const cajaBotonIcs = await botonExportarIcsHoja.boundingBox();
      expect(cajaBotonIcs?.height ?? 0).toBeGreaterThanOrEqual(43.5);

      const [descargaHoja] = await Promise.all([
        page.waitForEvent('download'),
        botonExportarIcsHoja.click(),
      ]);
      expect(descargaHoja.suggestedFilename()).toMatch(/^considera-astro-sesion-.*\.ics$/);
      const contenidoHojaIcs = await leerContenidoDescargaUtf8(descargaHoja);
      validarDocumentoIcsRfc5545(contenidoHojaIcs);

      await expect(dialogo.locator('[role="status"]').first()).toContainText(
        /considera-astro-sesion-.*\.ics/i
      );

      // Recorrido humo por pestañas del planificador sin solapes ni desborde
      const tablist = dialogo.getByRole('tablist', {
        name: /Vistas del planificador de sesión nocturna/i,
      });
      const colisionesTabs = await verificarSinColisionRects(tablist.getByRole('tab'), 1);
      expect(colisionesTabs, 'Colisiones entre pestañas del Planificador').toEqual([]);

      // Pestaña 7 noches
      await tablist.getByRole('tab', { name: /7 noches/i }).click();
      await esperarFuentesYEstabilidad(page);
      expect((await verificarSinDesbordeHorizontal(page, 1)).ok).toBe(true);

      // Pestaña Comparador
      await tablist.getByRole('tab', { name: /Comparar noches/i }).click();
      await esperarFuentesYEstabilidad(page);
      expect((await verificarSinDesbordeHorizontal(page, 1)).ok).toBe(true);

      // Pestaña Optimizador auto -> generar secuencia -> Exportar .ics
      await tablist.getByRole('tab', { name: /Optimizador auto/i }).click();
      await esperarFuentesYEstabilidad(page);

      const botonGenerar = dialogo.getByRole('button', { name: /Generar secuencia óptima/i });
      await expect(botonGenerar).toBeVisible();
      await botonGenerar.click();

      const panelOptimizador = dialogo.locator(
        'section[aria-label="Optimizador automático de sesión nocturna"]'
      );
      const botonIcsOptimizador = panelOptimizador.getByRole('button', { name: /Exportar \.ics/i });
      await expect(botonIcsOptimizador).toBeEnabled();

      const [descargaOpt] = await Promise.all([
        page.waitForEvent('download'),
        botonIcsOptimizador.click(),
      ]);
      expect(descargaOpt.suggestedFilename()).toMatch(
        /^considera-astro-sesion-.*-optimizada\.ics$/
      );
      const contenidoOptIcs = await leerContenidoDescargaUtf8(descargaOpt);
      validarDocumentoIcsRfc5545(contenidoOptIcs);

      await expect(panelOptimizador.locator('[role="status"]').last()).toContainText(
        /considera-astro-sesion-.*-optimizada\.ics/i
      );

      // Volver a Hoja de observación y abrir Hoja de campo (carga diferida)
      await tablist.getByRole('tab', { name: /Hoja de observación/i }).click();
      await dialogo.getByRole('button', { name: /^Hoja de campo$/i }).click();

      const dialogoHojaCampo = page.getByRole('dialog', {
        name: /Hoja de campo nocturna imprimible/i,
      });
      await expect(dialogoHojaCampo).toBeVisible();
      await expect(dialogoHojaCampo).toContainText('ConSidera Astro');
      await expect(dialogoHojaCampo).toContainText(/M42/);
      await expect(dialogoHojaCampo).toContainText(/M31/);

      // Exportar .ics desde HojaCampoModal
      const botonIcsCampo = dialogoHojaCampo.getByRole('button', { name: /Exportar \.ics/i });
      await expect(botonIcsCampo).toBeEnabled();
      const [descargaCampo] = await Promise.all([
        page.waitForEvent('download'),
        botonIcsCampo.click(),
      ]);
      expect(descargaCampo.suggestedFilename()).toMatch(
        /^considera-astro-sesion-.*-hoja-campo\.ics$/
      );
      const contenidoCampoIcs = await leerContenidoDescargaUtf8(descargaCampo);
      validarDocumentoIcsRfc5545(contenidoCampoIcs);

      // Simulación de impresión A4 ahorro de tinta sin colisión con Carta Estelar
      await dialogoHojaCampo.getByRole('button', { name: /Imprimir \/ Guardar PDF/i }).click();
      await expect(page.locator('body')).toHaveAttribute('data-imprimiendo-hoja-campo', 'true');
      await expect(page.locator('body')).toHaveAttribute(
        'data-modo-impresion-hoja-campo',
        'tinta_ahorro'
      );

      await page.emulateMedia({ media: 'print' });
      const hojaImprimible = dialogoHojaCampo.locator('[data-hoja-campo-imprimible="true"]');
      await expect(hojaImprimible).toBeVisible();

      const estilosPrint = await page.evaluate(() => {
        const hoja = document.querySelector<HTMLElement>('[data-hoja-campo-imprimible="true"]');
        const nav = document.querySelector<HTMLElement>('nav');
        const cartaImpresion = document.querySelector<HTMLElement>(
          '[data-hoja-impresion-carta="true"]'
        );
        return {
          fondoHoja: hoja ? window.getComputedStyle(hoja).backgroundColor : null,
          colorHoja: hoja ? window.getComputedStyle(hoja).color : null,
          navDisplay: nav ? window.getComputedStyle(nav).display : null,
          cartaVisible: cartaImpresion
            ? window.getComputedStyle(cartaImpresion).display !== 'none'
            : false,
        };
      });

      expect(estilosPrint.fondoHoja).toBe('rgb(255, 255, 255)');
      expect(estilosPrint.colorHoja).toBe('rgb(0, 0, 0)');
      expect(estilosPrint.navDisplay).toBe('none');
      expect(estilosPrint.cartaVisible).toBe(false);

      // Volver a pantalla, emitir afterprint y cerrar con Escape
      await page.emulateMedia({ media: 'screen' });
      await page.evaluate(() => {
        window.dispatchEvent(new Event('afterprint'));
      });
      await expect(page.locator('body')).not.toHaveAttribute('data-imprimiendo-hoja-campo', 'true');

      await page.keyboard.press('Escape');
      await expect(dialogoHojaCampo).toBeHidden();

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('móvil 390x844: Planificador y Hoja de Campo sin desborde horizontal, targets >= 44 px y contención limpia', async ({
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

      await page.addInitScript(
        (datos) => {
          window.localStorage.setItem(datos.clave, datos.valor);
        },
        {
          clave: CLAVE_PLANIFICADOR_STORAGE,
          valor: JSON.stringify(OBJETIVOS_PLANIFICADOR_PRUEBA),
        }
      );

      const dialogo = await abrirPlanificadorDesdeHerramientas(page);
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok, `Desborde horizontal móvil 390px: ${desborde.excesoPx}px`).toBe(true);

      // Comprobar que el botón Exportar .ics y los controles principales respetan >= 44 px
      const botonExportarIcs = dialogo.getByRole('button', { name: /Exportar \.ics/i });
      await expect(botonExportarIcs).toBeVisible();
      const cajaIcs = await botonExportarIcs.boundingBox();
      expect(cajaIcs?.height ?? 0).toBeGreaterThanOrEqual(43.5);

      const tablist = dialogo.getByRole('tablist', {
        name: /Vistas del planificador de sesión nocturna/i,
      });
      const colisionesTabs = await verificarSinColisionRects(tablist.getByRole('tab'), 1);
      expect(colisionesTabs, 'Colisiones entre pestañas en móvil 390px').toEqual([]);

      // Abrir Hoja de Campo y comprobar targets >= 44 px y cero desborde
      await dialogo.getByRole('button', { name: /^Hoja de campo$/i }).click();
      const dialogoHoja = page.getByRole('dialog', {
        name: /Hoja de campo nocturna imprimible/i,
      });
      await expect(dialogoHoja).toBeVisible();
      await esperarFuentesYEstabilidad(page);

      const desbordeHoja = await verificarSinDesbordeHorizontal(page, 1);
      expect(desbordeHoja.ok, `Desborde móvil en Hoja de Campo: ${desbordeHoja.excesoPx}px`).toBe(
        true
      );

      const cabeceraHoja = dialogoHoja.locator('.oculto-impresion').first();
      await verificarAlturasBotonesMin44(cabeceraHoja, 'cabecera móvil de HojaCampoModal');
      const violacionesCabecera = await verificarContencionEnContenedor(cabeceraHoja, 'button', 1.5);
      expect(violacionesCabecera, 'Contención de botones en HojaCampoModal móvil').toEqual([]);

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('blindaje estricto de Filtro Rojo (0 píxeles no rojos) en PlanificadorSesionModal y HojaCampoModal', async ({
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
          clave: CLAVE_PLANIFICADOR_STORAGE,
          valor: JSON.stringify(OBJETIVOS_PLANIFICADOR_PRUEBA),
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

      // 1. Escaneo PNG real con PlanificadorSesionModal abierto en Filtro Rojo
      const tabHerramientas = page
        .getByRole('tab', { name: /Herramientas/i })
        .or(page.getByRole('button', { name: /Herramientas/i }))
        .first();
      await tabHerramientas.click();

      await page.getByRole('button', { name: /Planificador Nocturno/i }).first().click();
      const dialogoPlanificador = page.getByRole('dialog', {
        name: /Planificador de sesión nocturna/i,
      });
      await expect(dialogoPlanificador).toBeVisible();
      await esperarFuentesYEstabilidad(page);

      const pngPlanificadorRojo = await page.screenshot({ fullPage: false });
      const escaneoPlanificador = await escanearFiltroRojoEnPng(page, pngPlanificadorRojo, 2);
      expect(escaneoPlanificador.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneoPlanificador.pixelesInfractorColor,
        `Píxeles no rojos en PlanificadorSesionModal (muestra RGB: ${JSON.stringify(
          escaneoPlanificador.muestraInfractorRgb
        )})`
      ).toBe(0);

      // 2. Escaneo PNG real con HojaCampoModal abierto en Filtro Rojo
      await dialogoPlanificador.getByRole('button', { name: /^Hoja de campo$/i }).click();
      const dialogoHojaCampo = page.getByRole('dialog', {
        name: /Hoja de campo nocturna imprimible/i,
      });
      await expect(dialogoHojaCampo).toBeVisible();
      await esperarFuentesYEstabilidad(page);

      const pngHojaRoja = await page.screenshot({ fullPage: false });
      const escaneoHoja = await escanearFiltroRojoEnPng(page, pngHojaRoja, 2);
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

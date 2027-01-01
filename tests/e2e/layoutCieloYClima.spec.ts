import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
  escanearFiltroRojoEnPng,
  esperarFuentesYEstabilidad,
  prepararPaginaObservatorio,
  verificarContencionEnContenedor,
  verificarSinColisionRects,
  verificarSinDesbordeHorizontal,
  verificarSubtituloSinDuplicados,
  type TemaPruebaVisual,
} from './utilidadesVisuales.ts';

interface ConfiguracionViewportPrueba {
  nombre: string;
  width: number;
  height: number;
  esMovil: boolean;
}

const VIEWPORTS_AUDITORIA: readonly ConfiguracionViewportPrueba[] = [
  { nombre: '1440x900', width: 1440, height: 900, esMovil: false },
  { nombre: '1280x720', width: 1280, height: 720, esMovil: false },
  { nombre: '390x844', width: 390, height: 844, esMovil: true },
];

const TEMAS_AUDITORIA: readonly TemaPruebaVisual[] = ['oscuro', 'claro', 'rojo'];
const DIR_EVIDENCIAS = path.join(process.cwd(), 'test-results', 'evidencias');

test.describe('Auditoría visual de layout, contención y meteorología en SeccionCielo', () => {
  for (const vp of VIEWPORTS_AUDITORIA) {
    for (const tema of TEMAS_AUDITORIA) {
      test(`contención, 12 cápsulas horarias y fuentes locales en ${vp.nombre} · tema ${tema}`, async ({
        browser,
      }) => {
        const contexto = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: 2,
          isMobile: vp.esMovil,
          hasTouch: vp.esMovil,
          locale: 'es-ES',
          timezoneId: 'Europe/Madrid',
        });

        const page = await contexto.newPage();

        try {
          const monitor = await prepararPaginaObservatorio(page, {
            tema,
            escenario: ESCENARIOS_TIEMPO.noche,
            perfilMeteo: 'con_prevision',
            modoMapa: '3D',
            onboardingCompletado: true,
          });

          await page.goto('/');

          // Esperar a que carguen las 12 cápsulas horarias de WeatherPanel y las secciones de Cielo
          const capsulasHorarias = page.locator('button[aria-label^="Ver cielo a las "]');
          await expect(capsulasHorarias).toHaveCount(12);

          const seccionAlerta = page.locator('[data-alerta-ventana-optima="resumen"]');
          const seccionHitos = page.locator('[data-resumen-proximos-hitos="true"]');
          await expect(seccionAlerta).toBeVisible();
          await expect(seccionHitos).toBeVisible();

          const fuentes = await esperarFuentesYEstabilidad(page);
          expect(
            fuentes.faltantes,
            `Fuentes locales faltantes (cargadas: ${fuentes.fuentesCargadas.join(', ')})`
          ).toEqual([]);

          // 1. Sin desborde horizontal global
          const desborde = await verificarSinDesbordeHorizontal(page, 1);
          expect(
            desborde.ok,
            `Desborde horizontal en ${vp.nombre} (${tema}): scrollWidth=${desborde.scrollWidth} > innerWidth=${desborde.innerWidth}`
          ).toBe(true);

          // 2. Contención estricta en AlertaVentanaOptima y subtítulo sin duplicados
          const violacionesAlerta = await verificarContencionEnContenedor(seccionAlerta);
          expect(
            violacionesAlerta,
            `Violaciones de contención en AlertaVentanaOptima (${vp.nombre}, ${tema})`
          ).toEqual([]);

          const subtituloAlerta = seccionAlerta.locator('p').first();
          if (await subtituloAlerta.isVisible()) {
            const resultadoSubtitulo = await verificarSubtituloSinDuplicados(subtituloAlerta);
            expect(
              resultadoSubtitulo.duplicados,
              `Subtítulo duplicado en AlertaVentanaOptima: "${resultadoSubtitulo.texto}"`
            ).toEqual([]);
          }

          // 3. Contención estricta en cada tarjeta de ResumenProximosHitos (incluye Ver en Efemérides y Meteoros)
          const tarjetasHitos = seccionHitos.locator('article');
          const totalTarjetas = await tarjetasHitos.count();
          expect(totalTarjetas).toBeGreaterThan(0);

          for (let i = 0; i < totalTarjetas; i += 1) {
            const tarjeta = tarjetasHitos.nth(i);
            const violacionesTarjeta = await verificarContencionEnContenedor(tarjeta);
            expect(
              violacionesTarjeta,
              `Violaciones de contención en tarjeta de hito #${i + 1} (${vp.nombre}, ${tema})`
            ).toEqual([]);
          }

          // 4. Sin colisión entre las 12 etiquetas horarias de WeatherPanel y fuente JetBrains Mono activa
          const etiquetasHora = capsulasHorarias.locator('span.dato-tabular');
          await expect(etiquetasHora).toHaveCount(12);

          const colisionesHoras = await verificarSinColisionRects(etiquetasHora, 1);
          expect(
            colisionesHoras,
            `Colisión entre etiquetas horarias de WeatherPanel (${vp.nombre}, ${tema})`
          ).toEqual([]);

          for (let i = 0; i < 12; i += 1) {
            const capsula = capsulasHorarias.nth(i);
            const violacionesCapsula = await verificarContencionEnContenedor(
              capsula,
              'span.dato-tabular',
              1
            );
            expect(
              violacionesCapsula,
              `Etiqueta horaria desbordada en cápsula #${i + 1} (${vp.nombre}, ${tema})`
            ).toEqual([]);
          }

          const familiaHora = await etiquetasHora.first().evaluate((nodo) => {
            return window.getComputedStyle(nodo).fontFamily;
          });
          expect(familiaHora).toContain('JetBrains Mono Variable');

          // 5. En móvil (390x844): scroll táctil contenido y altura táctil mínima >= 43.5 px
          if (vp.esMovil) {
            const contenedorScrollMeteo = page.locator('.scroll-horizontal-tactil').first();
            await expect(contenedorScrollMeteo).toBeVisible();
            const desbordeMovil = await verificarSinDesbordeHorizontal(page, 1);
            expect(desbordeMovil.ok).toBe(true);

            const selectoresTactiles = [
              '[data-alerta-ventana-optima="resumen"] button',
              '[data-resumen-proximos-hitos="true"] article button',
              '[data-dock-boveda="minimalista"] [role="toolbar"] button',
              'button[aria-label^="Ver cielo a las "]',
            ];

            for (const selector of selectoresTactiles) {
              const alturasInvalidas = await page.locator(selector).evaluateAll((botones) => {
                const problemas: Array<{ texto: string; altoPx: number }> = [];
                for (const boton of botones) {
                  if (!(boton instanceof HTMLElement)) continue;
                  const estilo = window.getComputedStyle(boton);
                  if (estilo.display === 'none' || estilo.visibility === 'hidden') continue;
                  const rect = boton.getBoundingClientRect();
                  if (rect.width <= 0 || rect.height <= 0) continue;
                  if (rect.height < 43.5) {
                    problemas.push({
                      texto:
                        boton.getAttribute('aria-label') ||
                        boton.textContent?.trim() ||
                        'button',
                      altoPx: Number(rect.height.toFixed(2)),
                    });
                  }
                }
                return problemas;
              });

              expect(
                alturasInvalidas,
                `Controles por debajo de 43.5 px en 390x844 (${selector}, ${tema})`
              ).toEqual([]);
            }
          }

          // Guardar evidencia de las vistas clave (ignorado por Git en test-results/)
          if (tema === 'oscuro' || (vp.nombre === '390x844' && tema === 'rojo')) {
            fs.mkdirSync(DIR_EVIDENCIAS, { recursive: true });
            await page.screenshot({
              path: path.join(DIR_EVIDENCIAS, `cielo-layout-${vp.nombre}-${tema}.png`),
              fullPage: false,
            });
          }

          expect(monitor.obtenerTodos(), 'Errores inesperados en consola o página').toEqual([]);
        } finally {
          await contexto.close();
        }
      });
    }
  }

  test('modo sin_red en AlertaVentanaOptima muestra Offline astronómico sin subtítulo duplicado', async ({
    browser,
  }) => {
    const contexto = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 2,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });

    const page = await contexto.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'sin_red',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.goto('/');

      const seccionAlerta = page.locator('[data-alerta-ventana-optima="resumen"]');
      await expect(seccionAlerta).toBeVisible();
      await expect(seccionAlerta).toContainText('Offline astronómico');

      // Esperar a que termine la consulta fallida (debounce 400 ms en ObservatoryContext)
      await expect(
        page.getByText('No se pudo obtener la previsión meteorológica.')
      ).toBeVisible();

      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);

      const subtituloAlerta = seccionAlerta.locator('p').first();
      await expect(subtituloAlerta).toBeVisible();
      const resultadoSubtitulo = await verificarSubtituloSinDuplicados(subtituloAlerta);
      expect(
        resultadoSubtitulo.duplicados,
        `Subtítulo offline duplicado: "${resultadoSubtitulo.texto}"`
      ).toEqual([]);

      const violacionesAlerta = await verificarContencionEnContenedor(seccionAlerta);
      expect(violacionesAlerta).toEqual([]);

      expect(monitor.obtenerTodos(), 'Errores inesperados en modo sin_red').toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('consola de escritorio 1440x900: Bóveda y columna de decisión lado a lado sin solapamientos y Navbar en una línea', async ({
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
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);

      const colBoveda = page.locator('[data-consola-boveda="true"]');
      const colDecision = page.locator('[data-consola-decision="true"]');
      await expect(colBoveda).toBeVisible();
      await expect(colDecision).toBeVisible();

      const cajaBoveda = await colBoveda.boundingBox();
      const cajaDecision = await colDecision.boundingBox();
      expect(cajaBoveda).not.toBeNull();
      expect(cajaDecision).not.toBeNull();
      if (cajaBoveda && cajaDecision) {
        expect(cajaDecision.x).toBeGreaterThanOrEqual(cajaBoveda.x + cajaBoveda.width - 1);
        expect(Math.abs(cajaDecision.y - cajaBoveda.y)).toBeLessThanOrEqual(4);
      }

      // Navbar en una sola línea sin saltos ni desbordes
      const barraNav = page.locator('nav[aria-label="Navegación principal"]');
      const rectNav = await barraNav.boundingBox();
      expect(rectNav).not.toBeNull();
      if (rectNav) {
        expect(rectNav.height).toBeLessThanOrEqual(66);
      }

      // Tarjetas inferiores contenidas sin desbordes
      const seccionHitos = page.locator('[data-resumen-proximos-hitos="true"]');
      await expect(seccionHitos).toBeVisible();
      expect(await verificarContencionEnContenedor(seccionHitos)).toEqual([]);

      const desborde = await verificarSinDesbordeHorizontal(page, 1);
      expect(desborde.ok).toBe(true);
      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contexto.close();
    }
  });

  test('Paleta Global Ctrl+K: teclado, filtros (M31, Filtro rojo, glosario), restauración de foco y 390x844 táctil', async ({
    browser,
  }) => {
    // 1. Escritorio 1440x900: teclado, filtrado, vista previa glosario y restauración de foco
    const contextoEscritorio = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const page = await contextoEscritorio.newPage();

    try {
      const monitor = await prepararPaginaObservatorio(page, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await page.goto('/');
      const fuentes = await esperarFuentesYEstabilidad(page);
      expect(fuentes.faltantes).toEqual([]);

      const botonDisparador = page.locator('[data-disparador-paleta="true"]');
      await expect(botonDisparador).toBeVisible();
      await botonDisparador.focus();

      // Abrir con Ctrl+K
      await page.keyboard.press('Control+k');
      const dialogoPaleta = page.locator('[data-paleta-comandos="abierta"]');
      await expect(dialogoPaleta).toBeVisible();

      const combobox = dialogoPaleta.getByRole('combobox');
      await expect(combobox).toBeFocused();

      // Filtrar M31
      await combobox.fill('M31');
      await expect(dialogoPaleta.getByRole('option', { name: /M31/i }).first()).toBeVisible();

      // Filtrar término del glosario (NELM) y comprobar vista previa contextual
      await combobox.fill('NELM');
      const vistaPrevia = dialogoPaleta.locator('[data-glosario-vista-previa="true"]');
      await expect(vistaPrevia).toBeVisible();

      // Filtrar Filtro rojo, navegar con teclado y ejecutar con Enter
      await combobox.fill('Filtro rojo');
      const opcionFiltroRojo = dialogoPaleta.getByRole('option', { name: /Filtro Rojo/i }).first();
      await expect(opcionFiltroRojo).toBeVisible();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');

      await expect(dialogoPaleta).toBeHidden();
      const temaAplicado = await page.evaluate(() => document.documentElement.dataset.tema);
      expect(temaAplicado).toBe('rojo');

      // Abrir con el botón de Navbar y cerrar con Escape comprobando restauración de foco
      await botonDisparador.click();
      await expect(dialogoPaleta).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialogoPaleta).toBeHidden();
      await expect(botonDisparador).toBeFocused();

      expect(monitor.obtenerTodos()).toEqual([]);
    } finally {
      await contextoEscritorio.close();
    }

    // 2. Móvil 390x844: botón disparador y filas de paleta >= 43.5 px sin desborde horizontal
    const contextoMovil = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const pageMovil = await contextoMovil.newPage();

    try {
      const monitorMovil = await prepararPaginaObservatorio(pageMovil, {
        tema: 'oscuro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await pageMovil.goto('/');
      await esperarFuentesYEstabilidad(pageMovil);

      const disparadorMovil = pageMovil.locator('[data-disparador-paleta="true"]');
      await expect(disparadorMovil).toBeVisible();
      const cajaDisparador = await disparadorMovil.boundingBox();
      expect(cajaDisparador).not.toBeNull();
      if (cajaDisparador) {
        expect(cajaDisparador.height).toBeGreaterThanOrEqual(43.5);
        expect(cajaDisparador.width).toBeGreaterThanOrEqual(43.5);
      }

      await disparadorMovil.click();
      const dialogoMovil = pageMovil.locator('[data-paleta-comandos="abierta"]');
      await expect(dialogoMovil).toBeVisible();

      const desbordeMovil = await verificarSinDesbordeHorizontal(pageMovil, 1);
      expect(desbordeMovil.ok).toBe(true);

      const alturasInvalidas = await dialogoMovil.locator('button').evaluateAll((botones) => {
        const problemas: Array<{ texto: string; altoPx: number }> = [];
        for (const boton of botones) {
          if (!(boton instanceof HTMLElement)) continue;
          const estilo = window.getComputedStyle(boton);
          if (estilo.display === 'none' || estilo.visibility === 'hidden') continue;
          const rect = boton.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          if (rect.height < 43.5) {
            problemas.push({
              texto: boton.getAttribute('aria-label') || boton.textContent?.trim() || 'button',
              altoPx: Number(rect.height.toFixed(2)),
            });
          }
        }
        return problemas;
      });
      expect(alturasInvalidas).toEqual([]);
      expect(monitorMovil.obtenerTodos()).toEqual([]);
    } finally {
      await contextoMovil.close();
    }
  });

  test('escaneo real PNG con paleta abierta: Filtro Rojo #000000 puro y Tema Claro #dbeafe con contraste legible', async ({
    browser,
  }) => {
    // 1. Tema Rojo: cero píxeles fuera del espectro rojo puro con paleta abierta
    const ctxRojo = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 2,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const pageRojo = await ctxRojo.newPage();

    try {
      const monitorRojo = await prepararPaginaObservatorio(pageRojo, {
        tema: 'rojo',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await pageRojo.goto('/');
      await esperarFuentesYEstabilidad(pageRojo);
      await pageRojo.keyboard.press('Control+k');
      const dialogoRojo = pageRojo.locator('[data-paleta-comandos="abierta"]');
      await expect(dialogoRojo).toBeVisible();
      await esperarFuentesYEstabilidad(pageRojo);

      const capturaRoja = await pageRojo.screenshot({ fullPage: false });
      const escaneoRojo = await escanearFiltroRojoEnPng(pageRojo, capturaRoja, 2);
      expect(escaneoRojo.pixelesEvaluados).toBeGreaterThan(10_000);
      expect(
        escaneoRojo.pixelesInfractorColor,
        `Píxel no rojo detectado en paleta tema rojo: rgb=${JSON.stringify(escaneoRojo.muestraInfractorRgb)}`
      ).toBe(0);
      expect(monitorRojo.obtenerTodos()).toEqual([]);
    } finally {
      await ctxRojo.close();
    }

    // 2. Tema Claro: fondo #dbeafe real y contraste WCAG legible (>= 4.5:1) en paleta abierta
    const ctxClaro = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 2,
      locale: 'es-ES',
      timezoneId: 'Europe/Madrid',
    });
    const pageClaro = await ctxClaro.newPage();

    try {
      const monitorClaro = await prepararPaginaObservatorio(pageClaro, {
        tema: 'claro',
        escenario: ESCENARIOS_TIEMPO.noche,
        perfilMeteo: 'con_prevision',
        modoMapa: '3D',
        onboardingCompletado: true,
      });

      await pageClaro.goto('/');
      await esperarFuentesYEstabilidad(pageClaro);

      const fondoRaizClaro = await pageClaro.evaluate(() => ({
        htmlBg: window.getComputedStyle(document.documentElement).backgroundColor,
        bodyBg: window.getComputedStyle(document.body).backgroundColor,
      }));
      expect(fondoRaizClaro.htmlBg).toBe('rgb(219, 234, 254)');
      expect(fondoRaizClaro.bodyBg).toBe('rgb(219, 234, 254)');

      await pageClaro.keyboard.press('Control+k');
      const dialogoClaro = pageClaro.locator('[data-paleta-comandos="abierta"]');
      await expect(dialogoClaro).toBeVisible();
      await esperarFuentesYEstabilidad(pageClaro);

      const contrasteClaro = await dialogoClaro.evaluate((nodoDialogo) => {
        const parsearRgb = (cadena: string): [number, number, number] => {
          const m = cadena.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
          if (!m) return [0, 0, 0];
          return [Number(m[1]), Number(m[2]), Number(m[3])];
        };
        const luminancia = ([r, g, b]: [number, number, number]): number => {
          const canales = [r, g, b].map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * canales[0] + 0.7152 * canales[1] + 0.0722 * canales[2];
        };
        const ratio = (c1: [number, number, number], c2: [number, number, number]): number => {
          const l1 = luminancia(c1);
          const l2 = luminancia(c2);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };

        const panel = nodoDialogo.querySelector<HTMLElement>('.paleta-comandos-panel');
        const opcionActiva = nodoDialogo.querySelector<HTMLElement>('.paleta-comandos-opcion-activa');
        const pie = nodoDialogo.querySelector<HTMLElement>('.paleta-comandos-pie');
        if (!panel || !opcionActiva || !pie) {
          return { ratioPanelTexto: 0, ratioActivaTexto: 0, ratioPieTexto: 0 };
        }
        const estiloPanel = window.getComputedStyle(panel);
        const estiloActiva = window.getComputedStyle(opcionActiva);
        const estiloPie = window.getComputedStyle(pie);

        return {
          ratioPanelTexto: Number(
            ratio(parsearRgb(estiloPanel.backgroundColor), parsearRgb(estiloPanel.color)).toFixed(2)
          ),
          ratioActivaTexto: Number(
            ratio(parsearRgb(estiloActiva.backgroundColor), parsearRgb(estiloActiva.color)).toFixed(2)
          ),
          ratioPieTexto: Number(
            ratio(parsearRgb(estiloPie.backgroundColor), parsearRgb(estiloPie.color)).toFixed(2)
          ),
        };
      });

      expect(contrasteClaro.ratioPanelTexto).toBeGreaterThanOrEqual(4.5);
      expect(contrasteClaro.ratioActivaTexto).toBeGreaterThanOrEqual(4.5);
      expect(contrasteClaro.ratioPieTexto).toBeGreaterThanOrEqual(4.5);

      const capturaClara = await pageClaro.screenshot({ fullPage: false });
      expect(capturaClara.byteLength).toBeGreaterThan(5_000);
      expect(monitorClaro.obtenerTodos()).toEqual([]);
    } finally {
      await ctxClaro.close();
    }
  });
});

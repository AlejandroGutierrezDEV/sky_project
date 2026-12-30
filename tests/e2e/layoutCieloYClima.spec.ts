import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ESCENARIOS_TIEMPO,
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
});

// @vitest-environment node
/// <reference types="node" />

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLOSARIO_ASTRONOMICO } from '../../data/glosarioAstronomico';

const DIRECTORIO_ACTUAL = path.dirname(fileURLToPath(import.meta.url));
const RAIZ_PROYECTO = path.resolve(DIRECTORIO_ACTUAL, '../../..');
const DIRECTORIO_SRC = path.join(RAIZ_PROYECTO, 'src');

const COMPONENTES_CRITICOS_FILTRO_ROJO = [
  'src/App.tsx',
  'src/components/Navbar.tsx',
  'src/components/PanelConfiguracionUbicacion.tsx',
  'src/components/SkyMap.tsx',
  'src/components/boveda/DockBovedaMinimalista.tsx',
  'src/components/CelestialDetailSheet.tsx',
  'src/components/CuadernoObservacionModal.tsx',
  'src/components/cuaderno/PanelAnaliticaCuaderno.tsx',
  'src/components/cuaderno/ResumenProgresoNgcIcPanel.tsx',
  'src/components/GraficaCurvaAltitud.tsx',
  'src/components/MaratonMessierPanel.tsx',
  'src/components/PanelSistemaSolar.tsx',
  'src/components/PanelFenomenosPlanetarios.tsx',
  'src/components/sistema-solar/Orrery3DCanvas.tsx',
  'src/components/PlanificadorSesionModal.tsx',
  'src/components/planificador/ComparadorNochesPanel.tsx',
  'src/components/planificador/HojaCampoModal.tsx',
  'src/components/planificador/OptimizadorSesionPanel.tsx',
  'src/components/planificador/PerfilHorizontePanel.tsx',
  'src/components/SimuladorTelescopio.tsx',
  'src/components/herramientas/MaletinOpticoPanel.tsx',
  'src/components/EstudioAstrofotografia.tsx',
  'src/components/SimuladorEclipses.tsx',
  'src/components/EfemeridesAnualesPanel.tsx',
  'src/components/SesionGuiadaPanel.tsx',
  'src/components/cielo/AlertaVentanaOptima.tsx',
  'src/components/cielo/ResumenProximosHitos.tsx',
  'src/components/WeatherPanel.tsx',
  'src/components/secciones/SeccionCielo.tsx',
  'src/components/secciones/SeccionExplorar.tsx',
  'src/components/explorar/BarraObservabilidadCatalogo.tsx',
  'src/components/star-chart/StarChartCanvas.tsx',
  'src/components/star-chart/StarChartTab.tsx',
  'src/components/widgets/TodayHighlightsWidget.tsx',
  'src/components/AstronomyGuide.tsx',
  'src/components/ui/DialTelemetriaHero.tsx',
  'src/components/ui/PaletaComandosModal.tsx',
  'src/utils/astronomia/orrerySistemaSolar.ts',
  'src/utils/skyCanvasRenderer.ts',
] as const;

const MODULOS_CINETICOS_SIN_FUGAS_COLOR = [
  'src/utils/entornoNativo.ts',
  'src/utils/rendimientoMovil.ts',
  'src/utils/descargaArchivo.ts',
  'src/utils/exportarCalendarioIcs.ts',
  'src/utils/movimientoCinetico.ts',
  'src/utils/etiquetasLienzo.ts',
  'src/utils/medicionAngular.ts',
  'src/utils/analiticaCuaderno.ts',
  'src/utils/paletaComandos.ts',
  'src/utils/astronomia/astrofotografia.ts',
  'src/utils/astronomia/calidadCielo.ts',
  'src/utils/astronomia/cartaEstelarAvanzada.ts',
  'src/utils/astronomia/guiasCelestesBoveda.ts',
  'src/utils/astronomia/hojaCampo.ts',
  'src/utils/astronomia/lodBoveda.ts',
  'src/utils/astronomia/observabilidadReal.ts',
  'src/utils/astronomia/opticaTelescopio.ts',
  'src/data/presetsTelescopio.ts',
  'src/hooks/useBotonAtrasAndroid.ts',
  'src/hooks/usePantallaActiva.ts',
  'src/hooks/useLocation.ts',
  'src/hooks/useTemaVisual.ts',
  'src/hooks/useViewportMovil.ts',
  'src/hooks/useSecuenciaCinetica.ts',
  'src/hooks/boveda/useGestosBoveda.ts',
  'src/hooks/boveda/useOverlaysBoveda.ts',
  'src/hooks/boveda/useSeleccionBoveda.ts',
  'src/components/Navbar.tsx',
  'src/components/secciones/SelectorSubpanel.tsx',
  'src/components/secciones/SeccionHerramientas.tsx',
  'src/components/ui/EmblemaMarca.tsx',
  'src/components/ui/TrazadoSvgAnimado.tsx',
  'src/components/ui/RejillaEscalonada.tsx',
  'src/components/ui/DialTelemetriaHero.tsx',
  'src/components/ui/TarjetaSpotlight.tsx',
  'src/components/ui/NumeroAnimado.tsx',
  'src/components/ui/PestanaDeslizante.tsx',
  'src/components/ui/CargadorDiferido.tsx',
  'src/components/ui/AyudaGlosario.tsx',
] as const;

const PATRON_CLASE_TAILWIND_PROHIBIDA =
  /(?:^|[\s:'"`])(?:(?:hover|focus|focus-visible|active|placeholder|disabled|sm|md|lg|xl|dark):)*(?:bg|text|border|ring|ring-offset|accent|fill|stroke|from|via|to|shadow)-(?:white|slate|gray|zinc|neutral|stone|sky|cyan|blue|indigo|violet|purple|fuchsia|pink|emerald|green|teal|lime|yellow|amber|orange)(?:-\d{2,3})?(?:\/\d{1,3})?(?=$|[\s'"`])/g;

const PATRON_HEX = /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g;
const PATRON_RGB =
  /rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*[\d.]+%?)?\s*\)/gi;

function esTripleteRojoONegroSeguro(r: number, g: number, b: number): boolean {
  // Negro puro (#000000) siempre permitido para fondo OLED nocturno
  if (r === 0 && g === 0 && b === 0) return true;
  // Espectro rojo puro: canal rojo claramente dominante y verde/azul acotados (<= 80, ej. #ef4444 = 239,68,68)
  return r > g && r > b && g <= 80 && b <= 80;
}

function parsearHexARgb(hex: string): { r: number; g: number; b: number } | null {
  const limpio = hex.slice(1);
  if (limpio.length === 3) {
    const r = Number.parseInt(limpio[0] + limpio[0], 16);
    const g = Number.parseInt(limpio[1] + limpio[1], 16);
    const b = Number.parseInt(limpio[2] + limpio[2], 16);
    return { r, g, b };
  }
  if (limpio.length === 6) {
    const r = Number.parseInt(limpio.slice(0, 2), 16);
    const g = Number.parseInt(limpio.slice(2, 4), 16);
    const b = Number.parseInt(limpio.slice(4, 6), 16);
    return { r, g, b };
  }
  return null;
}

function detectarColoresProhibidosEnFragmentoRojo(fragmento: string): string[] {
  const hallazgos: string[] = [];

  for (const coincidencia of fragmento.matchAll(PATRON_HEX)) {
    const hex = coincidencia[0];
    const rgb = parsearHexARgb(hex);
    if (rgb && !esTripleteRojoONegroSeguro(rgb.r, rgb.g, rgb.b)) {
      hallazgos.push(`hex prohibido ${hex}`);
    }
  }

  for (const coincidencia of fragmento.matchAll(PATRON_RGB)) {
    const r = Number(coincidencia[1]);
    const g = Number(coincidencia[2]);
    const b = Number(coincidencia[3]);
    if (!esTripleteRojoONegroSeguro(r, g, b)) {
      hallazgos.push(`rgb prohibido ${coincidencia[0]}`);
    }
  }

  for (const coincidencia of fragmento.matchAll(PATRON_CLASE_TAILWIND_PROHIBIDA)) {
    hallazgos.push(`clase Tailwind prohibida ${coincidencia[0].trim()}`);
  }

  return hallazgos;
}

/**
 * Extrae el contenido balanceado entre `{` y `}` comenzando en `indiceLlaveInicio`.
 */
function extraerBloqueLlavesBalanceado(texto: string, indiceLlaveInicio: number): string {
  if (texto[indiceLlaveInicio] !== '{') return '';
  let profundidad = 0;
  let enComilla: "'" | '"' | '`' | null = null;

  for (let i = indiceLlaveInicio; i < texto.length; i += 1) {
    const ch = texto[i];
    const previo = i > 0 ? texto[i - 1] : '';

    if (enComilla !== null) {
      if (ch === enComilla && previo !== '\\') {
        enComilla = null;
      }
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      enComilla = ch;
      continue;
    }

    if (ch === '{') {
      profundidad += 1;
    } else if (ch === '}') {
      profundidad -= 1;
      if (profundidad === 0) {
        return texto.slice(indiceLlaveInicio, i + 1);
      }
    }
  }

  return '';
}

/**
 * Extrae todas las reglas CSS cuyo selector incluye `[data-tema='rojo']`,
 * `[data-tema="rojo"]` o `.hud-rojo`.
 */
function extraerBloquesCssFiltroRojo(contenidoCss: string): Array<{ selector: string; cuerpo: string }> {
  const sinComentarios = contenidoCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const bloques: Array<{ selector: string; cuerpo: string }> = [];
  const patronSelectorRojo =
    /(?:^|[}\n;])([^{};@]*(?:\[data-tema=['"]rojo['"]\]|\.hud-rojo)[^{};]*)\{/g;

  for (const coincidencia of sinComentarios.matchAll(patronSelectorRojo)) {
    const selector = coincidencia[1].trim();
    const indiceLlave = (coincidencia.index ?? 0) + coincidencia[0].length - 1;
    const cuerpo = extraerBloqueLlavesBalanceado(sinComentarios, indiceLlave);
    if (cuerpo.length > 0) {
      bloques.push({ selector, cuerpo });
    }
  }

  return bloques;
}

/**
 * Extrae la rama verdadera de un operador ternario comenzando justo tras `?`,
 * deteniéndose en el `:` del mismo nivel de anidamiento.
 */
function extraerRamaVerdaderaTernario(texto: string, indiceInicio: number): string {
  let profundidadParen = 0;
  let profundidadLlave = 0;
  let profundidadCorchete = 0;
  let ternariosAnidados = 0;
  let enComilla: "'" | '"' | '`' | null = null;

  for (let i = indiceInicio; i < texto.length; i += 1) {
    const ch = texto[i];
    const previo = i > 0 ? texto[i - 1] : '';

    if (enComilla !== null) {
      if (ch === enComilla && previo !== '\\') {
        enComilla = null;
      }
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      enComilla = ch;
      continue;
    }

    if (ch === '(') profundidadParen += 1;
    else if (ch === ')') profundidadParen = Math.max(0, profundidadParen - 1);
    else if (ch === '{') profundidadLlave += 1;
    else if (ch === '}') profundidadLlave = Math.max(0, profundidadLlave - 1);
    else if (ch === '[') profundidadCorchete += 1;
    else if (ch === ']') profundidadCorchete = Math.max(0, profundidadCorchete - 1);
    else if (
      profundidadParen === 0 &&
      profundidadLlave === 0 &&
      profundidadCorchete === 0
    ) {
      if (ch === '?') {
        ternariosAnidados += 1;
      } else if (ch === ':') {
        if (ternariosAnidados === 0) {
          return texto.slice(indiceInicio, i);
        }
        ternariosAnidados -= 1;
      }
    }
  }

  return '';
}

/**
 * Extrae bloques de código activos únicamente en modo rojo dentro de componentes TSX:
 * - `if (tema === 'rojo') { ... }`
 * - `if (tema === 'rojo') return ...;`
 * - Ternarios `tema === 'rojo' ? ... : ...`
 * - Entradas `rojo: { ... }` y `rojo: '...'` en mapas de tema.
 */
function extraerBloquesModoRojoTsx(contenidoTsx: string): string[] {
  const sinComentarios = contenidoTsx
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

  const fragmentos: string[] = [];

  // 1. Bloques `if (tema === 'rojo') { ... }`
  const patronIfBloque = /if\s*\(\s*tema\s*===\s*['"]rojo['"]\s*\)\s*\{/g;
  for (const m of sinComentarios.matchAll(patronIfBloque)) {
    const indiceLlave = (m.index ?? 0) + m[0].length - 1;
    const bloque = extraerBloqueLlavesBalanceado(sinComentarios, indiceLlave);
    if (bloque) fragmentos.push(bloque);
  }

  // 2. Sentencias en una línea `if (tema === 'rojo') return ...;`
  const patronIfLinea = /if\s*\(\s*tema\s*===\s*['"]rojo['"]\s*\)\s*return\s+([^;\n]+);/g;
  for (const m of sinComentarios.matchAll(patronIfLinea)) {
    if (m[1]) fragmentos.push(m[1]);
  }

  // 3. Ternarios `tema === 'rojo' ? <ramaRoja> : ...`
  const patronTernario = /tema\s*===\s*['"]rojo['"]\s*\?/g;
  for (const m of sinComentarios.matchAll(patronTernario)) {
    const inicio = (m.index ?? 0) + m[0].length;
    const rama = extraerRamaVerdaderaTernario(sinComentarios, inicio);
    if (rama.trim().length > 0) fragmentos.push(rama);
  }

  // 4. Paletas/mapas `rojo: { ... }` y `rojo: '...'`
  const patronMapaObjeto = /\brojo\s*:\s*\{/g;
  for (const m of sinComentarios.matchAll(patronMapaObjeto)) {
    const indiceLlave = (m.index ?? 0) + m[0].length - 1;
    const bloque = extraerBloqueLlavesBalanceado(sinComentarios, indiceLlave);
    if (bloque) fragmentos.push(bloque);
  }

  const patronMapaCadena = /\brojo\s*:\s*(['"`])((?:\\.|(?!\1)[\s\S])*)\1/g;
  for (const m of sinComentarios.matchAll(patronMapaCadena)) {
    if (m[2]) fragmentos.push(m[2]);
  }

  return fragmentos;
}

function recolectarArchivosTsEnSrc(directorio: string): string[] {
  const resultado: string[] = [];
  const entradas = fs.readdirSync(directorio, { withFileTypes: true });

  for (const entrada of entradas) {
    const rutaCompleta = path.join(directorio, entrada.name);
    if (entrada.isDirectory()) {
      resultado.push(...recolectarArchivosTsEnSrc(rutaCompleta));
    } else if (entrada.isFile() && /\.(ts|tsx)$/.test(entrada.name)) {
      resultado.push(rutaCompleta);
    }
  }

  return resultado;
}

function eliminarComentariosCodigo(fuente: string): string {
  return fuente.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
}

describe('Suite automatizada de regresión de Filtro Rojo y gobernanza de código', () => {
  it('el detector de espectro rojo rechaza blancos, azules, cianes, verdes y amarillos pero acepta negro puro y espectro rojo', () => {
    expect(detectarColoresProhibidosEnFragmentoRojo('bg-[#000000] border-[#991b1b] text-[#ef4444]')).toEqual([]);
    expect(detectarColoresProhibidosEnFragmentoRojo('color: rgb(220 38 38 / 0.45); background: #000;')).toEqual([]);
    expect(detectarColoresProhibidosEnFragmentoRojo('bg-black border-red-800 text-red-500')).toEqual([]);

    expect(detectarColoresProhibidosEnFragmentoRojo('color: #ffffff;').length).toBeGreaterThan(0);
    expect(detectarColoresProhibidosEnFragmentoRojo('color: #fff;').length).toBeGreaterThan(0);
    expect(detectarColoresProhibidosEnFragmentoRojo('stroke: #38bdf8;').length).toBeGreaterThan(0);
    expect(detectarColoresProhibidosEnFragmentoRojo('fill: rgb(52, 211, 153);').length).toBeGreaterThan(0);
    expect(detectarColoresProhibidosEnFragmentoRojo('bg-white text-cyan-300 border-emerald-400 text-amber-300').length).toBe(4);
  });

  describe('src/index.css — blindaje de [data-tema="rojo"] sobre fondo #000000 puro', () => {
    const rutaIndexCss = path.join(RAIZ_PROYECTO, 'src/index.css');
    const contenidoCss = fs.readFileSync(rutaIndexCss, 'utf8');
    const bloquesRojo = extraerBloquesCssFiltroRojo(contenidoCss);

    it('declara fondo #000000 puro en los tokens principales de [data-tema="rojo"]', () => {
      expect(bloquesRojo.length).toBeGreaterThan(0);

      const bloquePrincipal = bloquesRojo.find(
        (b) => b.selector === "[data-tema='rojo']" || b.selector === '[data-tema="rojo"]'
      );
      expect(bloquePrincipal).toBeDefined();
      if (!bloquePrincipal) return;

      for (const token of [
        '--superficie-base: #000000',
        '--superficie-elevada: #000000',
        '--superficie-hud: #000000',
        '--borde-hud: #991b1b',
        '--reflejo-hud-superior: none',
        '--sombra-hud: 0 0 0 1px #450a0a',
        '--fondo-app: #000000',
        '--superficie-lienzo: #000000',
        '--superficie-panel: #000000',
        '--superficie-vidrio: #000000',
        '--superficie-secundaria: #000000',
        '--dock-fondo: #000000',
      ]) {
        expect(bloquePrincipal.cuerpo).toContain(token);
      }
    });

    it('no contiene ningún hexadecimal ni rgb/rgba prohibido en las reglas de [data-tema="rojo"] ni .hud-rojo', () => {
      const infracciones: string[] = [];

      for (const bloque of bloquesRojo) {
        const hallazgos = detectarColoresProhibidosEnFragmentoRojo(bloque.cuerpo);
        for (const hallazgo of hallazgos) {
          infracciones.push(`${bloque.selector}: ${hallazgo}`);
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('sella las nuevas animaciones SVG y destellos (.destello-hito-messier, .curva-capa-sutil, .tarjeta-interactiva-escritorio) en rojo, movimiento reducido e impresión', () => {
      const bloqueDestelloRojo = contenidoCss.match(
        /@keyframes\s+destello-hito-perimetral-rojo\s*\{[\s\S]*?\n\}/
      );
      expect(bloqueDestelloRojo).toBeTruthy();
      if (bloqueDestelloRojo) {
        expect(detectarColoresProhibidosEnFragmentoRojo(bloqueDestelloRojo[0])).toEqual([]);
      }

      const seccionMovimientoReducido = contenidoCss.slice(
        contenidoCss.indexOf('@media (prefers-reduced-motion: reduce)'),
        contenidoCss.indexOf('@media print')
      );
      expect(seccionMovimientoReducido).toContain('.entrada-cinetica');
      expect(seccionMovimientoReducido).toContain('.trazo-svg-animado');
      expect(seccionMovimientoReducido).toContain('.dial-telemetria-capa');
      expect(seccionMovimientoReducido).toContain("[data-hoja-capas='abierta']");
      expect(seccionMovimientoReducido).toContain('.curva-capa-sutil');
      expect(seccionMovimientoReducido).toContain('.tarjeta-interactiva-escritorio');
      expect(seccionMovimientoReducido).toContain('.destello-hito-messier');
      expect(seccionMovimientoReducido).toContain('.corona-eclipse-activa');
      expect(seccionMovimientoReducido).toContain('.lienzo-encuadre-astrofoto');
      expect(seccionMovimientoReducido).toContain('.ayuda-glosario-panel');
      expect(seccionMovimientoReducido).toContain('.paleta-comandos-panel');
      expect(seccionMovimientoReducido).toContain('.cargador-orbital-giro');
      expect(seccionMovimientoReducido).toContain('.superficie-elevada');
      expect(seccionMovimientoReducido).toContain('.superficie-hud');
      expect(seccionMovimientoReducido).toContain('.boveda-inmersiva-entrada');
      expect(seccionMovimientoReducido).toContain('.boveda-compacta-transicion');
      expect(seccionMovimientoReducido).toContain('.tarjeta-inferior-boveda-entrada');

      const seccionPrint = contenidoCss.slice(contenidoCss.indexOf('@media print'));
      expect(seccionPrint).toContain('.entrada-cinetica');
      expect(seccionPrint).toContain('.trazo-svg-animado');
      expect(seccionPrint).toContain('.dial-telemetria-fondo');
      expect(seccionPrint).toContain('.curva-capa-sutil');
      expect(seccionPrint).toContain('.tarjeta-interactiva-escritorio');
      expect(seccionPrint).toContain('.destello-hito-messier');
      expect(seccionPrint).toContain('.corona-eclipse-activa');
      expect(seccionPrint).toContain('.lienzo-encuadre-astrofoto');
      expect(seccionPrint).toContain("[data-orrery-lienzo='true']");
      expect(seccionPrint).toContain("[data-fenomenos-visor='true']");
      expect(seccionPrint).toContain("[data-regla-angular='activa']");
      expect(seccionPrint).toContain('.ayuda-glosario-contenedor');
      expect(seccionPrint).toContain('.ayuda-glosario-panel');
      expect(seccionPrint).toContain('.paleta-comandos-backdrop');
      expect(seccionPrint).toContain('.paleta-comandos-panel');
      expect(seccionPrint).toContain("[data-disparador-paleta='true']");
      expect(seccionPrint).toContain('.superficie-hud');
      expect(seccionPrint).toContain('.mascara-scroll-izq');
      expect(seccionPrint).toContain('.mascara-scroll-der');
      expect(seccionPrint).toContain('.mascara-scroll-ambos');
      expect(seccionPrint).toContain('.cargador-orbital-giro');
      expect(seccionPrint).toContain('.boveda-inmersiva-entrada');
      expect(seccionPrint).toContain('.boveda-compacta-transicion');
      expect(seccionPrint).toContain('.tarjeta-inferior-boveda-entrada');
    });

    it('sella explícitamente las micro-ayudas del glosario y los controles nativos (search, date, select) en [data-tema="rojo"]', () => {
      const selectoresEsperados = [
        '.superficie-elevada',
        '.superficie-hud',
        '.marca-considera',
        '.cabecera-seccion-limpia',
        '.dock-boveda-flotante',
        '.barra-telemetria',
        '.ayuda-glosario-boton',
        '.ayuda-glosario-icono',
        '.ayuda-glosario-panel',
        '.ayuda-glosario-categoria',
        '.ayuda-glosario-bloque',
        '.ayuda-glosario-cerrar',
        '.ayuda-glosario-enlace',
        '.paleta-comandos-backdrop',
        '.paleta-comandos-panel',
        '.paleta-comandos-kbd',
        '.navbar-kbd',
        '::-webkit-search-cancel-button',
        '::-webkit-calendar-picker-indicator',
        'select option',
      ];

      for (const fragmentoSelector of selectoresEsperados) {
        const encontrado = bloquesRojo.some((b) => b.selector.includes(fragmentoSelector));
        expect(encontrado, `falta regla [data-tema='rojo'] para ${fragmentoSelector}`).toBe(true);
      }
    });

    it('sella las transiciones de la Bóveda v1.6.16 y garantiza overflow visible en @media print', () => {
      for (const nombreKeyframes of [
        'boveda-inmersiva-emerger',
        'boveda-compacta-emerger',
        'tarjeta-inferior-emerger',
      ]) {
        const bloque = contenidoCss.match(
          new RegExp(`@keyframes\\s+${nombreKeyframes}\\s*\\{[\\s\\S]*?\\n\\}`)
        );
        expect(bloque, `falta @keyframes ${nombreKeyframes}`).toBeTruthy();
        if (bloque) {
          expect(detectarColoresProhibidosEnFragmentoRojo(bloque[0])).toEqual([]);
        }
      }

      const seccionPrint = contenidoCss.slice(contenidoCss.indexOf('@media print'));
      expect(seccionPrint).toContain('overflow: visible !important');
    });

    it('verifica las reglas móviles v1.6.17 (viewport visible, touch-action, overscroll y max-height: 440px) sin colores prohibidos ni ruptura de @media print', () => {
      expect(contenidoCss).toContain('--alto-viewport-visible: 100dvh;');
      expect(contenidoCss).toContain('--offset-teclado-movil: 0px;');
      expect(contenidoCss).toContain('.lienzo-tactil-interactivo');
      expect(contenidoCss).toContain('touch-action: none;');
      expect(contenidoCss).toContain('overscroll-behavior: none;');
      expect(contenidoCss).toContain('.scroll-horizontal-tactil');
      expect(contenidoCss).toContain('.modal-desplazable-movil');

      const inicioMediaLandscape = contenidoCss.indexOf('@media (max-height: 440px)');
      expect(inicioMediaLandscape).toBeGreaterThan(-1);
      const llaveLandscape = contenidoCss.indexOf('{', inicioMediaLandscape);
      const bloqueLandscape = extraerBloqueLlavesBalanceado(contenidoCss, llaveLandscape);
      expect(bloqueLandscape).toContain('min-height: 2.75rem');
      expect(detectarColoresProhibidosEnFragmentoRojo(bloqueLandscape)).toEqual([]);
    });
  });

  describe('Blindaje específico v1.6.16 en Bóveda Celeste (SkyMap y skyCanvasRenderer)', () => {
    it('aplica url(#filtro-rojo-astronomico) con sRGB en la miniatura offline y sella el marco en #000000/rojo', () => {
      const contenidoSkyMap = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/SkyMap.tsx'),
        'utf8'
      );

      expect(contenidoSkyMap).toContain('url(#${ID_FILTRO_ROJO_ASTRONOMICO})');
      expect(contenidoSkyMap).toContain(
        '<filter id={ID_FILTRO_ROJO_ASTRONOMICO} colorInterpolationFilters="sRGB">'
      );

      const bloqueMiniatura = contenidoSkyMap.match(
        /function\s+obtenerClaseMarcoMiniaturaAstro\b[\s\S]*?\n\}/
      );
      expect(bloqueMiniatura).toBeTruthy();
      if (bloqueMiniatura) {
        const ramasRojas = extraerBloquesModoRojoTsx(bloqueMiniatura[0]);
        expect(ramasRojas.length).toBeGreaterThan(0);
        for (const rama of ramasRojas) {
          expect(rama).toContain('#000000');
          expect(detectarColoresProhibidosEnFragmentoRojo(rama)).toEqual([]);
        }
      }
    });

    it('sella el anillo de adquisición y los corchetes de enfoque de dibujarReticulaSeleccion al espectro rojo puro', () => {
      const contenidoRenderer = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/utils/skyCanvasRenderer.ts'),
        'utf8'
      );
      const inicioFuncion = contenidoRenderer.indexOf('export function dibujarReticulaSeleccion(');
      expect(inicioFuncion).toBeGreaterThan(-1);
      const llaveInicio = contenidoRenderer.indexOf('{', inicioFuncion);
      const cuerpoFuncion = extraerBloqueLlavesBalanceado(contenidoRenderer, llaveInicio);
      expect(cuerpoFuncion.length).toBeGreaterThan(0);

      const ramasRojas = extraerBloquesModoRojoTsx(cuerpoFuncion);
      expect(ramasRojas.length).toBeGreaterThanOrEqual(4);
      for (const rama of ramasRojas) {
        expect(detectarColoresProhibidosEnFragmentoRojo(rama)).toEqual([]);
      }
    });
  });

  describe('Componentes críticos de campo y UI — blindaje en tema === "rojo"', () => {
    for (const rutaRelativa of COMPONENTES_CRITICOS_FILTRO_ROJO) {
      it(`${rutaRelativa} sella sus ramas de modo rojo sin colores blancos, azules, cianes, verdes ni amarillos`, () => {
        const rutaAbsoluta = path.join(RAIZ_PROYECTO, rutaRelativa);
        expect(fs.existsSync(rutaAbsoluta)).toBe(true);

        const contenido = fs.readFileSync(rutaAbsoluta, 'utf8');
        const bloquesRojo = extraerBloquesModoRojoTsx(contenido);

        // Todos los componentes críticos deben declarar explícitamente estilos de modo rojo
        expect(bloquesRojo.length).toBeGreaterThan(0);

        const infracciones: string[] = [];
        for (const bloque of bloquesRojo) {
          const hallazgos = detectarColoresProhibidosEnFragmentoRojo(bloque);
          infracciones.push(...hallazgos);
        }

        expect(infracciones).toEqual([]);
      });
    }
  });

  describe('Motor cinético y primitivos UI — sin fugas de color fuera del espectro rojo', () => {
    for (const rutaRelativa of MODULOS_CINETICOS_SIN_FUGAS_COLOR) {
      it(`${rutaRelativa} no filtra colores prohibidos ni viola el blindaje del Filtro Rojo`, () => {
        const rutaAbsoluta = path.join(RAIZ_PROYECTO, rutaRelativa);
        expect(fs.existsSync(rutaAbsoluta)).toBe(true);

        const contenido = fs.readFileSync(rutaAbsoluta, 'utf8');
        const bloquesRojo = extraerBloquesModoRojoTsx(contenido);

        if (bloquesRojo.length > 0) {
          const infracciones: string[] = [];
          for (const bloque of bloquesRojo) {
            infracciones.push(...detectarColoresProhibidosEnFragmentoRojo(bloque));
          }
          expect(infracciones).toEqual([]);
        } else {
          // Los módulos agnósticos de tema (utilidades o primitivos por tokens) no deben hardcodear colores prohibidos
          const sinComentarios = eliminarComentariosCodigo(contenido);
          expect(detectarColoresProhibidosEnFragmentoRojo(sinComentarios)).toEqual([]);
        }
      });
    }
  });

  describe('Reglas globales de gobernanza en src/', () => {
    const rutaEsteArchivo = path.resolve(fileURLToPath(import.meta.url));
    const archivosSrc = recolectarArchivosTsEnSrc(DIRECTORIO_SRC).filter(
      (ruta) => path.resolve(ruta) !== rutaEsteArchivo
    );

    it('prohíbe diálogos nativos (window.alert, window.confirm, window.prompt) en todo src/', () => {
      const patronDialogos = /\bwindow\.(?:alert|confirm|prompt)\s*\(/g;
      const infracciones: string[] = [];

      for (const archivo of archivosSrc) {
        const sinComentarios = eliminarComentariosCodigo(fs.readFileSync(archivo, 'utf8'));
        const coincidencias = sinComentarios.match(patronDialogos);
        if (coincidencias) {
          infracciones.push(
            `${path.relative(RAIZ_PROYECTO, archivo)}: ${coincidencias.join(', ')}`
          );
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('prohíbe any explícito, directivas ts-ignore y eslint-disable en todo src/', () => {
      const patronAny = /(?::\s*any\b|\bas\s+any\b|<any>|Array<any>)/;
      const patronDirectivaTs = new RegExp(`@${'ts-ignore'}`);
      const patronDirectivaEslint = new RegExp(`${'eslint'}-disable`);
      const infracciones: string[] = [];

      for (const archivo of archivosSrc) {
        const contenido = fs.readFileSync(archivo, 'utf8');
        const sinComentarios = eliminarComentariosCodigo(contenido);
        const rutaRel = path.relative(RAIZ_PROYECTO, archivo);

        if (patronAny.test(sinComentarios)) {
          infracciones.push(`${rutaRel}: uso de any explícito`);
        }
        if (patronDirectivaTs.test(contenido)) {
          infracciones.push(`${rutaRel}: directiva ts-ignore`);
        }
        if (patronDirectivaEslint.test(contenido)) {
          infracciones.push(`${rutaRel}: directiva eslint-disable`);
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('prohíbe getHours(), setHours(), toLocaleTimeString() y toLocaleDateString() sin zona IANA en código de producción', () => {
      const patronHorasLocales =
        /\.(?:getHours|setHours|toLocaleTimeString|toLocaleDateString)\s*\(/g;
      const archivosProduccion = archivosSrc.filter(
        (ruta) => !ruta.includes(`${path.sep}__tests__${path.sep}`)
      );
      const infracciones: string[] = [];

      for (const archivo of archivosProduccion) {
        const sinComentarios = eliminarComentariosCodigo(fs.readFileSync(archivo, 'utf8'));
        const coincidencias = sinComentarios.match(patronHorasLocales);
        if (coincidencias) {
          infracciones.push(
            `${path.relative(RAIZ_PROYECTO, archivo)}: ${coincidencias.join(', ')}`
          );
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('garantiza que cada terminoId pasado a <AyudaGlosario /> en producción existe en GLOSARIO_ASTRONOMICO', () => {
      const idsValidos = new Set(GLOSARIO_ASTRONOMICO.map((item) => item.id));
      const archivosProduccion = archivosSrc.filter(
        (ruta) =>
          !ruta.includes(`${path.sep}__tests__${path.sep}`) &&
          !ruta.endsWith(`${path.sep}AyudaGlosario.tsx`)
      );
      const patronAyuda = /<AyudaGlosario\b[\s\S]*?terminoId\s*=\s*['"]([^'"]+)['"]/g;
      const encontrados: Array<{ archivo: string; id: string }> = [];
      const invalidos: string[] = [];

      for (const archivo of archivosProduccion) {
        const sinComentarios = eliminarComentariosCodigo(fs.readFileSync(archivo, 'utf8'));
        for (const coincidencia of sinComentarios.matchAll(patronAyuda)) {
          const id = coincidencia[1];
          const rutaRel = path.relative(RAIZ_PROYECTO, archivo);
          encontrados.push({ archivo: rutaRel, id });
          if (!idsValidos.has(id)) {
            invalidos.push(`${rutaRel}: terminoId inexistente "${id}"`);
          }
        }
      }

      // Verifica que las 4 integraciones esperadas siguen activas y con IDs válidos
      expect(encontrados.length).toBeGreaterThanOrEqual(11);
      for (const archivoEsperado of [
        'EstudioAstrofotografia.tsx',
        'SimuladorTelescopio.tsx',
        'GraficaCurvaAltitud.tsx',
        'PlanificadorSesionModal.tsx',
      ]) {
        expect(
          encontrados.some((e) => e.archivo.endsWith(archivoEsperado)),
          `se esperaba al menos un <AyudaGlosario /> en ${archivoEsperado}`
        ).toBe(true);
      }
      expect(invalidos).toEqual([]);
    });

    it('centraliza descargas Blob y URL.createObjectURL exclusivamente en src/utils/descargaArchivo.ts (SSOT)', () => {
      const rutaDescargaSsot = path.resolve(RAIZ_PROYECTO, 'src/utils/descargaArchivo.ts');
      const archivosProduccion = archivosSrc.filter(
        (ruta) =>
          !ruta.includes(`${path.sep}__tests__${path.sep}`) &&
          path.resolve(ruta) !== rutaDescargaSsot
      );
      const patronDescargaDuplicada = /\b(?:new\s+Blob|URL\.createObjectURL)\s*\(/g;
      const infracciones: string[] = [];

      for (const archivo of archivosProduccion) {
        const sinComentarios = eliminarComentariosCodigo(fs.readFileSync(archivo, 'utf8'));
        const coincidencias = sinComentarios.match(patronDescargaDuplicada);
        if (coincidencias) {
          infracciones.push(
            `${path.relative(RAIZ_PROYECTO, archivo)}: ${coincidencias.join(', ')}`
          );
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('centraliza las rutas locales /astros/*.jpg exclusivamente en src/data/celestialDetails.ts (SSOT)', () => {
      const rutaDetallesSsot = path.resolve(RAIZ_PROYECTO, 'src/data/celestialDetails.ts');
      const archivosProduccion = archivosSrc.filter(
        (ruta) =>
          !ruta.includes(`${path.sep}__tests__${path.sep}`) &&
          path.resolve(ruta) !== rutaDetallesSsot
      );
      const patronRutaAstro = /\/astros\/[a-z0-9_-]+\.(?:jpg|jpeg|png|webp)/gi;
      const infracciones: string[] = [];

      for (const archivo of archivosProduccion) {
        const sinComentarios = eliminarComentariosCodigo(fs.readFileSync(archivo, 'utf8'));
        const coincidencias = sinComentarios.match(patronRutaAstro);
        if (coincidencias) {
          infracciones.push(
            `${path.relative(RAIZ_PROYECTO, archivo)}: ${coincidencias.join(', ')}`
          );
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('mantiene un único conHazBorde en SeccionCielo.tsx y ninguno en ResumenProximosHitos.tsx ni AlertaVentanaOptima.tsx', () => {
      const contenidoCielo = eliminarComentariosCodigo(
        fs.readFileSync(path.join(RAIZ_PROYECTO, 'src/components/secciones/SeccionCielo.tsx'), 'utf8')
      );
      const contenidoHitos = eliminarComentariosCodigo(
        fs.readFileSync(path.join(RAIZ_PROYECTO, 'src/components/cielo/ResumenProximosHitos.tsx'), 'utf8')
      );
      const contenidoVentana = eliminarComentariosCodigo(
        fs.readFileSync(path.join(RAIZ_PROYECTO, 'src/components/cielo/AlertaVentanaOptima.tsx'), 'utf8')
      );

      expect(contenidoCielo.match(/\bconHazBorde\b/g) ?? []).toHaveLength(1);
      expect(contenidoHitos.match(/\bconHazBorde\b/g) ?? []).toHaveLength(0);
      expect(contenidoVentana.match(/\bconHazBorde\b/g) ?? []).toHaveLength(0);
    });

    it('mantiene src/App.tsx ligero (< 450 líneas y como máximo 1 useState local) y sella el aviso de salida en Filtro Rojo', () => {
      const rutaApp = path.join(RAIZ_PROYECTO, 'src/App.tsx');
      const contenidoApp = fs.readFileSync(rutaApp, 'utf8');
      const totalLineas = contenidoApp.split(/\r?\n/).length;
      const sinComentarios = eliminarComentariosCodigo(contenidoApp);
      const llamadasUseState = sinComentarios.match(/\buseState\s*(?:<[^>]+>)?\s*\(/g) ?? [];

      expect(totalLineas).toBeLessThan(450);
      expect(llamadasUseState.length).toBeLessThanOrEqual(1);

      const bloqueAvisoSalida = contenidoApp.match(
        /function\s+obtenerClaseAvisoSalida\b[\s\S]*?\n\}/
      );
      expect(bloqueAvisoSalida).toBeTruthy();
      if (bloqueAvisoSalida) {
        const ramasRojas = extraerBloquesModoRojoTsx(bloqueAvisoSalida[0]);
        expect(ramasRojas.length).toBeGreaterThan(0);
        for (const rama of ramasRojas) {
          expect(rama).toContain('#000000');
          expect(detectarColoresProhibidosEnFragmentoRojo(rama)).toEqual([]);
        }
      }
    });

    it('centraliza Capacitor.isNativePlatform/getPlatform y (pointer: coarse) exclusivamente en src/utils/entornoNativo.ts (SSOT)', () => {
      const rutaEntornoSsot = path.resolve(RAIZ_PROYECTO, 'src/utils/entornoNativo.ts');
      const archivosProduccion = archivosSrc.filter(
        (ruta) =>
          !ruta.includes(`${path.sep}__tests__${path.sep}`) &&
          path.resolve(ruta) !== rutaEntornoSsot
      );
      const patronDuplicadoNativo =
        /\bCapacitor\.(?:isNativePlatform|getPlatform)\s*\(|\(\s*pointer\s*:\s*coarse\s*\)/g;
      const infracciones: string[] = [];

      for (const archivo of archivosProduccion) {
        const sinComentarios = eliminarComentariosCodigo(fs.readFileSync(archivo, 'utf8'));
        const coincidencias = sinComentarios.match(patronDuplicadoNativo);
        if (coincidencias) {
          infracciones.push(
            `${path.relative(RAIZ_PROYECTO, archivo)}: ${coincidencias.join(', ')}`
          );
        }
      }

      expect(infracciones).toEqual([]);
    });

    it('preserva áreas táctiles mínimas min-h-11 y avisos inline blindados en los componentes móviles de v1.6.17 y v1.6.18', () => {
      for (const rutaRelativa of [
        'src/App.tsx',
        'src/components/PanelConfiguracionUbicacion.tsx',
        'src/components/Navbar.tsx',
        'src/components/boveda/DockBovedaMinimalista.tsx',
        'src/components/CuadernoObservacionModal.tsx',
        'src/components/PlanificadorSesionModal.tsx',
        'src/components/planificador/HojaCampoModal.tsx',
        'src/components/planificador/PerfilHorizontePanel.tsx',
        'src/components/explorar/BarraObservabilidadCatalogo.tsx',
        'src/components/secciones/SeccionExplorar.tsx',
        'src/components/star-chart/StarChartTab.tsx',
        'src/components/EstudioAstrofotografia.tsx',
        'src/components/SimuladorTelescopio.tsx',
        'src/components/cielo/AlertaVentanaOptima.tsx',
        'src/components/cuaderno/PanelAnaliticaCuaderno.tsx',
        'src/components/cuaderno/ResumenProgresoNgcIcPanel.tsx',
        'src/components/ui/PaletaComandosModal.tsx',
      ]) {
        const contenido = fs.readFileSync(path.join(RAIZ_PROYECTO, rutaRelativa), 'utf8');
        expect(contenido, `${rutaRelativa} debe preservar áreas táctiles min-h-11`).toContain(
          'min-h-11'
        );
      }

      for (const rutaMotor of [
        'src/utils/astronomia/ventanaOptimaOffline.ts',
        'src/utils/astronomia/progresoNgcIc.ts',
        'src/utils/astronomia/perfilHorizonte.ts',
        'src/utils/astronomia/lodBoveda.ts',
        'src/utils/astronomia/calidadCielo.ts',
        'src/utils/astronomia/cartaEstelarAvanzada.ts',
        'src/utils/astronomia/guiasCelestesBoveda.ts',
        'src/utils/astronomia/hojaCampo.ts',
        'src/utils/astronomia/observabilidadReal.ts',
        'src/utils/analiticaCuaderno.ts',
        'src/utils/paletaComandos.ts',
      ]) {
        const sinComentarios = eliminarComentariosCodigo(
          fs.readFileSync(path.join(RAIZ_PROYECTO, rutaMotor), 'utf8')
        );
        expect(sinComentarios, `${rutaMotor} no debe crear claves en localStorage`).not.toMatch(
          /\blocalStorage\b/
        );
        expect(sinComentarios, `${rutaMotor} no debe disparar fetch HTTP`).not.toMatch(
          /\bfetch\s*\(/
        );
        expect(sinComentarios, `${rutaMotor} no debe depender de Date.now()`).not.toMatch(
          /\bDate\.now\s*\(/
        );
      }

      const contenidoAlerta = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/cielo/AlertaVentanaOptima.tsx'),
        'utf8'
      );
      expect(contenidoAlerta).toContain('clearTimeout');
      expect(contenidoAlerta).toContain('dato-tabular');
      expect(contenidoAlerta).toContain('min-w-0');

      const contenidoProgreso = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/cuaderno/ResumenProgresoNgcIcPanel.tsx'),
        'utf8'
      );
      expect(contenidoProgreso).toContain('dato-tabular');
      expect(contenidoProgreso).toContain('min-w-0');

      const contenidoAnalitica = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/cuaderno/PanelAnaliticaCuaderno.tsx'),
        'utf8'
      );
      expect(contenidoAnalitica).toContain('dato-tabular');
      expect(contenidoAnalitica).toContain('min-w-0');
      expect(contenidoAnalitica).toContain('clearTimeout');
      expect(contenidoAnalitica).toContain('role="status"');
      expect(contenidoAnalitica).toContain('aria-live="polite"');

      const contenidoHorizonte = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/planificador/PerfilHorizontePanel.tsx'),
        'utf8'
      );
      expect(contenidoHorizonte).toContain('dato-tabular');
      expect(contenidoHorizonte).toContain('min-w-0');
      expect(contenidoHorizonte).toContain('clearTimeout');
      expect(contenidoHorizonte).toContain('role="status"');

      const contenidoExplorar = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/secciones/SeccionExplorar.tsx'),
        'utf8'
      );
      expect(contenidoExplorar).toContain('clearTimeout');

      const contenidoBarraObs = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/explorar/BarraObservabilidadCatalogo.tsx'),
        'utf8'
      );
      expect(contenidoBarraObs).toContain('dato-tabular');
      expect(contenidoBarraObs).toContain('min-w-0');
      expect(contenidoBarraObs).toContain('role="status"');

      const contenidoAstrofoto = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/EstudioAstrofotografia.tsx'),
        'utf8'
      );
      expect(contenidoAstrofoto).toContain('dato-tabular');
      expect(contenidoAstrofoto).toContain('min-w-0');
      expect(contenidoAstrofoto).toContain('role="status"');

      const contenidoStarChart = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/star-chart/StarChartCanvas.tsx'),
        'utf8'
      );
      const bloqueEstrellaRoja = contenidoStarChart.match(
        /function\s+getRedFilterStarColor\b[\s\S]*?\n\}/
      );
      expect(bloqueEstrellaRoja).toBeTruthy();
      if (bloqueEstrellaRoja) {
        expect(detectarColoresProhibidosEnFragmentoRojo(bloqueEstrellaRoja[0])).toEqual([]);
      }

      const contenidoStarChartTab = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/star-chart/StarChartTab.tsx'),
        'utf8'
      );
      expect(contenidoStarChartTab).toContain('dato-tabular');
      expect(contenidoStarChartTab).toContain('min-w-0');
      expect(contenidoStarChartTab).toContain('clearTimeout');
      expect(contenidoStarChartTab).toContain('role="status"');
      expect(contenidoStarChartTab).toContain('aria-live="polite"');

      const contenidoStarfield = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/StarfieldBackground.tsx'),
        'utf8'
      );
      expect(contenidoStarfield).toContain("tema === 'rojo'");
      const inicioBaseRoja = contenidoStarfield.indexOf('function pintarBaseRoja(');
      expect(inicioBaseRoja).toBeGreaterThan(-1);
      const llaveBaseRoja = contenidoStarfield.indexOf('{', inicioBaseRoja);
      const cuerpoBaseRoja = extraerBloqueLlavesBalanceado(contenidoStarfield, llaveBaseRoja);
      expect(cuerpoBaseRoja).toContain('#000000');
      expect(detectarColoresProhibidosEnFragmentoRojo(cuerpoBaseRoja)).toEqual([]);
    });

    it('renombra la identidad visible a ConSidera Astro sin alterar claves técnicas skyproject_* de localStorage', () => {
      const archivosVisibles = [
        'index.html',
        'vite.config.ts',
        'src/components/Navbar.tsx',
        'src/components/AstronomyGuide.tsx',
        'src/components/secciones/SeccionCielo.tsx',
        'src/components/secciones/SeccionExplorar.tsx',
        'src/components/secciones/SeccionHerramientas.tsx',
        'src/components/PlanificadorSesionModal.tsx',
        'src/components/EstudioAstrofotografia.tsx',
        'src/utils/importarCuadernoCsv.ts',
      ];

      for (const rutaRel of archivosVisibles) {
        const contenido = fs.readFileSync(path.join(RAIZ_PROYECTO, rutaRel), 'utf8');
        const sinClavesTecnicas = contenido.replace(/skyproject_[a-z0-9_]+/gi, '');
        const sinComentarios = eliminarComentariosCodigo(sinClavesTecnicas);
        expect(
          sinComentarios,
          `${rutaRel} no debe contener la marca antigua SkyProject en texto visible`
        ).not.toMatch(/\bSky\s?Project\b/i);
      }

      const indexHtml = fs.readFileSync(path.join(RAIZ_PROYECTO, 'index.html'), 'utf8');
      expect(indexHtml).toContain('<title>ConSidera Astro — Mapa Celeste</title>');

      // Verifica que las claves persistentes skyproject_* siguen intactas
      const clavesPersistentes: Array<[string, string]> = [
        ['src/hooks/useTemaVisual.ts', 'skyproject_tema'],
        ['src/hooks/useLocation.ts', 'skyproject_ubicacion'],
        ['src/hooks/useCuadernoObservacion.ts', 'skyproject_cuaderno_v1'],
        ['src/hooks/useFavoritosUbicacion.ts', 'skyproject_favoritos_v1'],
        ['src/hooks/usePerfilHorizonte.ts', 'skyproject_horizonte_v1'],
        ['src/hooks/useMaletinOptico.ts', 'skyproject_maletin_optico_v1'],
        ['src/utils/astronomia/lodBoveda.ts', 'skyproject_densidad_boveda_v1'],
        ['src/components/secciones/SeccionCielo.tsx', 'skyproject_onboarding_cielo_v1'],
      ];

      for (const [rutaRel, clave] of clavesPersistentes) {
        const contenido = fs.readFileSync(path.join(RAIZ_PROYECTO, rutaRel), 'utf8');
        expect(contenido, `${rutaRel} debe conservar la clave ${clave}`).toContain(clave);
      }
    });

    it('blinda los módulos de Bóveda Realista y LOD (lodBoveda, skyCanvasRenderer, etiquetasLienzo, SkyMap, useOverlaysBoveda y DockBovedaMinimalista) en tema rojo', () => {
      const contenidoRenderer = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/utils/skyCanvasRenderer.ts'),
        'utf8'
      );

      for (const firma of [
        'export function dibujarMicroCampoEstelar(',
        'function dibujarMorfologiaDsoSutil(',
        'export function dibujarSiluetaHorizonteLocal(',
        'function obtenerEstilosGuiasCelestes(',
        'export function dibujarGuiasCelestesBoveda(',
        'export function dibujarReticulaOpticaVisualBoveda(',
      ]) {
        const inicio = contenidoRenderer.indexOf(firma);
        expect(inicio, `falta ${firma} en skyCanvasRenderer.ts`).toBeGreaterThan(-1);
        const llave = contenidoRenderer.indexOf('{', inicio);
        const cuerpo = extraerBloqueLlavesBalanceado(contenidoRenderer, llave);
        const ramasRojas = extraerBloquesModoRojoTsx(cuerpo);
        expect(ramasRojas.length, `${firma} debe sellar rama tema === "rojo"`).toBeGreaterThan(0);
        for (const rama of ramasRojas) {
          expect(detectarColoresProhibidosEnFragmentoRojo(rama)).toEqual([]);
        }
      }

      const contenidoDock = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/boveda/DockBovedaMinimalista.tsx'),
        'utf8'
      );
      expect(contenidoDock).toContain('role="radiogroup"');
      expect(contenidoDock).toContain('Densidad de detalle de la bóveda');
      expect(contenidoDock).toContain('Retícula visual óptica');
      expect(contenidoDock).toContain('Guías celestes');

      const contenidoOverlays = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/hooks/boveda/useOverlaysBoveda.ts'),
        'utf8'
      );
      expect(contenidoOverlays).toContain('CLAVE_DENSIDAD_BOVEDA_STORAGE');
      expect(contenidoOverlays).toContain('normalizarDensidadBoveda');
      expect(contenidoOverlays).not.toContain('skyproject_guias');
      expect(contenidoOverlays).not.toContain('skyproject_reticula');

      const contenidoSkyMap = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/SkyMap.tsx'),
        'utf8'
      );
      expect(contenidoSkyMap).toContain('limpiarCacheViaLacteaOffscreen');
      expect(contenidoSkyMap).toContain('limpiarCacheMicroCampoEstelar');
      expect(contenidoSkyMap).toContain('calcularPerfilLodBoveda');
      expect(contenidoSkyMap).toContain('calcularNelmEfectivaPorAlturaSolar');
      expect(contenidoSkyMap).toContain('dibujarGuiasCelestesBoveda');
      expect(contenidoSkyMap).toContain('dibujarReticulaOpticaVisualBoveda');
    });

    it('blinda la Hoja de Campo imprimible (A4 portrait @media print) y la observabilidad real SSOT en v1.6.21', () => {
      const contenidoCss = fs.readFileSync(path.join(RAIZ_PROYECTO, 'src/index.css'), 'utf8');
      const seccionPrint = contenidoCss.slice(contenidoCss.indexOf('@media print'));
      expect(seccionPrint).toContain('@page hoja-campo-a4');
      expect(seccionPrint).toContain('size: A4 portrait;');
      expect(seccionPrint).toContain("body[data-imprimiendo-hoja-campo='true']");
      expect(seccionPrint).toContain('.hoja-campo-tarjeta');
      expect(seccionPrint).toContain('break-inside: avoid');
      expect(seccionPrint).toContain('@page carta-estelar-a4');
      expect(seccionPrint).toContain("body[data-imprimiendo-carta='true']");
      expect(contenidoCss).toContain(
        "html[data-tema='rojo'] [data-barra-carta-imprimible='true']"
      );
      const inicioReglaBarraCarta = contenidoCss.indexOf(
        "html[data-tema='rojo'] [data-barra-carta-imprimible='true']"
      );
      expect(inicioReglaBarraCarta).toBeGreaterThan(-1);
      const llaveBarraCarta = contenidoCss.indexOf('{', inicioReglaBarraCarta);
      const bloqueBarraCarta = extraerBloqueLlavesBalanceado(contenidoCss, llaveBarraCarta);
      expect(bloqueBarraCarta).toContain('will-change: transform');
      expect(contenidoCss).toContain(
        "html[data-tema='rojo'] [data-carta-estelar-contenedor='true']"
      );

      const contenidoObservabilidad = eliminarComentariosCodigo(
        fs.readFileSync(
          path.join(RAIZ_PROYECTO, 'src/utils/astronomia/observabilidadReal.ts'),
          'utf8'
        )
      );
      expect(contenidoObservabilidad).toContain('calcularMagnitudLimiteObservacion');
      expect(contenidoObservabilidad).toContain('calcularPenalizacionExtensionObjetoMag');
      expect(contenidoObservabilidad).not.toMatch(/Math\.log10\s*\(/);
    });

    it('sella html y body en #000000 fuera de @layer en src/index.css y sincroniza document.body en useTemaVisual.ts para evitar fuga de #020617 en tema rojo', () => {
      const contenidoCss = fs.readFileSync(path.join(RAIZ_PROYECTO, 'src/index.css'), 'utf8');
      const indiceLayerUtilities = contenidoCss.indexOf('@layer utilities');
      expect(indiceLayerUtilities).toBeGreaterThan(-1);

      const patronReglaRaizRoja =
        /html\[data-tema=['"]rojo['"]\]\s*,\s*html\[data-tema=['"]rojo['"]\]\s+body\s*\{[\s\S]*?\}/;
      const coincidencia = contenidoCss.match(patronReglaRaizRoja);
      expect(coincidencia, 'falta regla sin capa para html[data-tema="rojo"] body en src/index.css').toBeTruthy();

      if (coincidencia && coincidencia.index !== undefined) {
        // Debe declararse fuera de @layer base para prevalecer sobre el <style> inicial de index.html
        const inicioLayerBase = contenidoCss.indexOf('@layer base');
        const llaveLayerBase = contenidoCss.indexOf('{', inicioLayerBase);
        const bloqueLayerBase = extraerBloqueLlavesBalanceado(contenidoCss, llaveLayerBase);
        expect(coincidencia.index).toBeGreaterThan(llaveLayerBase + bloqueLayerBase.length - 1);
        expect(coincidencia.index).toBeLessThan(indiceLayerUtilities);
        expect(coincidencia[0]).toContain('background-color: #000000;');
        expect(detectarColoresProhibidosEnFragmentoRojo(coincidencia[0])).toEqual([]);
      }

      const contenidoHookTema = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/hooks/useTemaVisual.ts'),
        'utf8'
      );
      expect(contenidoHookTema).toContain("rojo: '#000000'");
      expect(contenidoHookTema).toContain('document.body.style.backgroundColor');
      expect(contenidoHookTema).toContain("document.body.style.removeProperty('background-color')");

      // Sella los tokens claros red-50..400 de Tailwind v4 (OKLCH con G/B > 80) bajo [data-tema='rojo']
      for (const tokenEscalaRoja of [
        '--color-red-50: #ef4444;',
        '--color-red-100: #ef4444;',
        '--color-red-200: #ef4444;',
        '--color-red-300: #ef4444;',
        '--color-red-400: #ef4444;',
      ]) {
        expect(contenidoCss).toContain(tokenEscalaRoja);
      }

      // Sella datetime-local y checkboxes nativos en [data-tema='rojo'] (cero ticks o iconos blancos)
      expect(contenidoCss).toContain(
        "[data-tema='rojo'] input[type='datetime-local']::-webkit-calendar-picker-indicator"
      );
      expect(contenidoCss).toContain("[data-tema='rojo'] input[type='checkbox']:not(.sr-only)");

      // Sella :focus y :focus-visible de celdas SVG del mapa de calor (evita el anillo nativo rgb(238,238,238) al pulsar en Chromium)
      expect(contenidoCss).toContain('.mapa-calor-celda:focus {');
      expect(contenidoCss).toContain("[data-tema='rojo'] .mapa-calor-celda:focus {");
      expect(contenidoCss).toContain("[data-tema='rojo'] .mapa-calor-celda:focus-visible {");

      // Sella el visor SVG del Simulador de Telescopio en modo rojo (suavizado sin fuga LCD y velo rojo puro)
      expect(contenidoCss).toContain("html[data-tema='rojo'] [data-visor-ocular-svg]");
      const contenidoSimulador = fs.readFileSync(
        path.join(RAIZ_PROYECTO, 'src/components/SimuladorTelescopio.tsx'),
        'utf8'
      );
      expect(contenidoSimulador).toContain("if (tema === 'rojo') return '#3b0000';");
      expect(contenidoSimulador).toContain('InsigniaObservabilidadObjeto');
      expect(contenidoSimulador).toContain('evaluarVisibilidadVisualEnOcular');
      expect(contenidoSimulador).toContain('obtenerEvaluacionObservabilidadDeObjetivo');
    });
  });
});

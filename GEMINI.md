# Contrato de Arquitectura — SkyProject

Este archivo define el mapa técnico, los módulos activos (SSOT) y las restricciones de dominio de `sky_project`. Léelo completo antes de crear o modificar archivos en `src/`.

## 1. Stack Tecnológico y Plataforma Nativa
- **Stack:** React 19, TypeScript (`strict: true`), Vite, Tailwind CSS v4, `astronomy-engine`, `lucide-react`, `vite-plugin-pwa`, Vitest y Capacitor 8 (`@capacitor/core`, `@capacitor/android`, `@capacitor/geolocation`, `@capacitor/haptics`, `@capacitor-community/keep-awake`).
- **Enfoque:** Aplicación astronómica *offline-first* (`v1.5.0`) preparada para web, PWA instalable (`public/icon-192.png`, `public/icon-512.png`, `public/astros/*.jpg`) y plataforma nativa `android/` (`com.skyproject.app`).

## 2. Única Fuente de Verdad (SSOT — Prohibido Duplicar)
Antes de crear un archivo nuevo en `src/`, reutiliza obligatoriamente los módulos activos:

- **Tipos de dominio:** Centralizados en `src/types/astronomy.ts` (incluyendo `SeccionActiva = 'cielo' | 'explorar' | 'herramientas' | 'guia'`, subpaneles `SubpanelCielo` / `SubpanelExplorar` / `SubpanelHerramientas`, `normalizarSeccionActiva`, `ControlBovedaExpandidaProps`, `InterferenciaLunarLluvia`, `CopiaSeguridadObservatorio` y `ResultadoRestauracionBackup`) y `src/types/observatorio.ts` (`EstadoObservatorio`, `ValorContextoObservatorio`), junto a contratos específicos en `src/types/`.
- **Estado global, navegación y hooks de dominio (`src/context/`, `src/utils/` y `src/hooks/`):**
  - `src/context/ObservatoryContext.tsx`: **fuente única de verdad del estado global** (`ObservatoryProvider` + `useObservatorio()`). Centraliza ubicación, instante/día civil (`claveDiaCivil`), *Time-Lapse*, tema (`<meta name="theme-color">`), selección de astro, sección activa (`cielo`, `explorar`, `herramientas`, `guia`), subpaneles internos y apertura de modales, manteniendo `src/App.tsx` como ensamblador ligero (`< 450` líneas). **Prohibido** crear contextos paralelos de estado del observatorio.
  - `src/utils/navegacion.ts`: configuración SSOT de las 4 secciones (`CONFIGURACION_NAVEGACION`), atajos de teclado `1`–`4` (`resolverAtajoSeccion`) y navegación *roving tabindex* (`calcularIndicePestanaDestino`).
  - `src/utils/backupObservatorio.ts`: **fuente única de verdad** para la copia de seguridad y restauración local (`.json`, máx. `2 MB`, esquema versionado `CopiaSeguridadObservatorio` v1), con exportación `skyproject-backup-YYYY-MM-DD.json` y fusión validada sin duplicados por `id` sobre observatorios favoritos, Cuaderno de Campo y configuración óptica del telescopio, integrada en `PanelConfiguracionUbicacion.tsx`.
  - `src/hooks/useFavoritosUbicacion.ts`: gestión y persistencia validada de hasta 8 observatorios favoritos en `localStorage` (incluyendo nivel Bortle 1–9 y zona IANA).
  - `src/hooks/useBuscadorAstros.ts`: búsqueda global con normalización de tildes y límite acotado directamente sobre los catálogos únicos SSOT, sin índices estáticos paralelos.
  - `src/hooks/usePantallaActiva.ts`: gestor compartido con conteo de retenciones para mantener la pantalla encendida (`@capacitor-community/keep-awake` en nativo y Screen Wake Lock API en web).
  - `src/hooks/useCuadernoObservacion.ts`: **fuente única de verdad** para el almacenamiento *offline* de observaciones en `localStorage` (`skyproject_cuaderno_v1`, hasta 250 registros validados), valoración de *seeing* (1–5), equipo óptico, seguimiento de progreso Messier (`/110`) y exportación Markdown (`exportarCuadernoMarkdown` en `src/utils/exportarSesion.ts`). **Prohibido** crear almacenes o hooks paralelos de observaciones.
  - `src/hooks/useContadorMeteoros.ts`: gestión única de sesión de conteo de meteoros en vivo (`skyproject_sesion_meteoros_v1`, categorías `lluvia_activa`, `esporadico` y `bolido`), temporizador persistente de adaptación ocular (20 min en `localStorage`), respuesta háptica (`@capacitor/haptics`) y volcado directo al cuaderno mediante `construirResumenSesionMeteorosParaCuaderno`.
- **Catálogos astronómicos únicos (`src/data/`):**
  - `src/data/estrellasMag4.ts`: catálogo único de estrellas saneado.
  - `src/data/messier110.ts`: catálogo completo de los 110 objetos Messier.
  - `src/data/constelacionesIAU.ts`: trazos de las 88 constelaciones IAU.
  - `src/data/meteorShowers.ts`: lluvias de estrellas anuales.
  - `src/data/presetsTelescopio.ts`: presets de tubos ópticos, oculares y referencias angulares.
  - `src/data/celestialDetails.ts`: fichas técnicas con generación perezosa (*lazy*) mediante `obtenerFichaTecnica(id)`, proyección tangente 3D para asterismos polares (`UMI`, `OCT`) e índice SSOT de **fotografías astronómicas reales *offline* (`public/astros/*.jpg`)** consultado vía `obtenerUrlFotografiaAstro(id)` (planetas, Luna y objetos Messier destacados con `imageCredit` y respaldo vectorial). **Prohibido** ejecutar cálculos masivos en el nivel superior al importar o duplicar mapas de rutas `/astros/*.jpg` en componentes.
  - *(Legacy eliminados — NO recrear: `brightStars.ts`, `messierCatalog.ts`, `starCatalog.ts`)*.
- **Motor astronómico, óptico y renderizado Canvas único (`src/core/` y `src/utils/`):**
  - `src/core/skyCalculator.ts`, `src/core/eventsCalculator.ts`, `src/utils/lunarCalculations.ts`, `src/utils/skyProjection.ts`, `src/utils/skyCanvasRenderer.ts`, `src/utils/astronomia/culminacion.ts`, `src/utils/astronomia/calidadCielo.ts`, `src/utils/astronomia/declinacionMagnetica.ts`, `src/utils/astronomia/opticaTelescopio.ts` y `src/utils/astronomia/tasaMeteoros.ts`.
  - `src/core/eventsCalculator.ts`: cálculo de próximos eclipses locales y lluvias de estrellas anuales incluyendo iluminación lunar (%) e interferencia lunar práctica (`evaluarCondicionLunarLluvia`: `favorable`, `moderada`, `desfavorable`) en la noche del máximo, visualizada en `EventsPanel.tsx`.
  - `src/utils/skyProjection.ts`: motor único de proyección celeste (`equatorialToHorizontal`, `projectStereographic`, `proyectarCoordenadasHorizontales`, `recortarSegmentoAlHorizonte`) y **zoom focal tipo Stellarium** (`calcularZoomFocalBoveda`, `EstadoZoomBoveda`), acotando `1.0×–5.0×` y pan `±(lado * (zoom - 1)) / 2` con invariancia del punto focal y reinicio en `<= 1.001`.
  - `src/utils/skyCanvasRenderer.ts`: funciones puras de trazado 2D/3D sobre `CanvasRenderingContext2D` (`dibujarMarcadorObservador`, `dibujarHaloAtmosferico`, `dibujarBaseMapa2D`, `dibujarBaseMapa3D`, `dibujarConstelaciones`, `dibujarEstrellas`, `dibujarMessier`, `dibujarCuerpos`, `dibujarEtiquetasPrioritarias`, `dibujarTrayectoria`, `dibujarReticulaSeleccion`), desacopladas de `SkyMap.tsx` y alineadas 1:1 con `skyProjection.ts`; incluye doble anillo azimutal graduado cada 15°/45° con mira orbital, **retícula cenital `+ 90°`** en vista `2d` y **marcador vectorial del observador centrado en el plano del horizonte** en `3d`.
  - `src/utils/astronomia/tasaMeteoros.ts`: **fuente única de verdad** para el cálculo puro de tasa horaria observable de meteoros (`calcularTasaMeteorosObservable`, `calcularAltitudRadiante`), ajustando el THZ nominal por elevación del radiante (`astronomy-engine`), escala Bortle, brillo lunar y nubosidad. **Prohibido** duplicar fórmulas de THZ efectivo en otros módulos.
  - Todo cálculo de posición, precesión desde época J2000, tránsitos (`ms >= inicioMs && ms < finMs`), fases lunares y eclipses debe pasar por `astronomy-engine`. Prohibido escribir fórmulas trigonométricas aproximadas paralelas.
- **Meteorología unificada (`src/core/weatherService.ts`):**
  - Cliente único de Open-Meteo con petición combinada, validación estricta de arrays (`<= 400`), *timeout* y caché LRU *offline* compartida entre `WeatherPanel` y `WeatherAlertsPanel`. Prohibido crear clientes HTTP duplicados.
- **Navegación panorámica, Mapas celestes, Brújula 3D y Herramientas (`src/components/`):**
  - `src/components/Navbar.tsx`: cabecera única en 3 bloques en escritorio (marca + ubicación/Bortle, control segmentado de 4 secciones y utilidades globales con Brújula 3D y selector de 3 temas) y barra inferior fija en móvil/tableta con soporte de atajos `1`–`4`.
  - `src/components/secciones/`: vistas panorámicas por secciones (`SeccionCielo.tsx`, `SeccionExplorar.tsx` con paginación incremental `TAMANO_PAGINA_CATALOGO = 40`, `SeccionHerramientas.tsx` y `SelectorSubpanel.tsx`) junto a `src/components/AstronomyGuide.tsx`.
  - `src/components/SkyMap.tsx`: **renderizado celeste principal único (2D/3D)** conectado a `ObservatoryContext` y apoyado en `src/utils/skyCanvasRenderer.ts` y `src/utils/skyProjection.ts`, con encuadre responsivo (`ResizeObserver`), doble búfer (`CacheEscenaCanvas`) HiDPI hasta `3×` (`DPR_MAXIMO = 3`), **Modo Bóveda Inmersiva directa (`95vw × 94dvh`)** (`ControlBovedaExpandidaProps`) abierto al pulsar sin arrastre sobre el lienzo compacto (`< 6 px`, un solo puntero) con guarda de `Escape` ante modales superiores (`z-[60]`), **retícula cenital `+ 90°` en 2D** y **observador centrado en el plano del horizonte en 3D**, reloj local simulado IANA con estado solar y selector de velocidad (`+15 min/s`, `+1 h/s`), **zoom focal tipo Stellarium `1.0×–5.0×`** (`calcularZoomFocalBoveda`) activo tanto en vista normal como inmersiva (2D y 3D) por cursor, pellizco táctil, astro seleccionado, botones `−`/`1.0×`/`+` y teclas `+`/`-`/`0`, arrastre con `requestAnimationFrame` y recorte al horizonte `alt = 0`. **Prohibido** duplicar mapas celestes principales paralelos.
  - `src/components/CelestialPreview.tsx`, `src/components/PanelSistemaSolar.tsx` y `src/components/WeatherPanel.tsx`: visor astronómico de ficha con **fotografías reales *offline*** (`/astros/*.jpg`), auto-enfoque óptico, aumento `1×–3×`, arrastre acotado, degradación vectorial automática ante `onError` y filtro SVG monocromático rojo (`ID_FILTRO_ROJO_ASTRONOMICO = 'filtro-rojo-astronomico'`); tarjetas planetarias con miniaturas *offline* y barras de elevación HUD (`.barra-telemetria`), y panel meteorológico con medidores segmentados HUD de nubosidad, humedad y viento.
  - `src/components/star-chart/StarChartTab.tsx` y `StarChartCanvas.tsx`: carta astronómica cenital integrada en `SeccionExplorar` sincronizada con ubicación y fecha globales.
  - `src/components/Compass3DModal.tsx`: brújula 3D única con declinación magnética (WMM2025), matriz sin *gimbal lock*, respuesta háptica (`src/utils/hapticaBrujula.ts`) y prioridad para `objetivoSeleccionado` *(legacy `CompassWidget.tsx` eliminado — NO recrear)*.
  - `src/components/SimuladorTelescopio.tsx`: simulador interactivo de telescopio, oculares, lentes de Barlow y campo visual real apoyado en `src/utils/astronomia/opticaTelescopio.ts`, con fotografías reales *offline* escaladas al diámetro angular real (`obtenerUrlFotografiaAstro`), *fallback* vectorial y sellado monocromático rojo (`url(#filtro-rojo-astronomico)`).
  - `src/components/PlanificadorSesionModal.tsx`: planificador de sesión nocturna ordenado por culminación meridiana con exportación Markdown y hoja imprimible PDF.
  - `src/components/CuadernoObservacionModal.tsx`: interfaz única del cuaderno de campo astronómico *offline* conectada a `useCuadernoObservacion` (registro de observaciones, *seeing*, equipo óptico, progreso Messier `/110` y exportación `.md`). **Prohibido** crear vistas o almacenes de cuaderno paralelos.
  - `src/components/ContadorMeteorosModal.tsx`: contador de meteoros en vivo apoyado en `useContadorMeteoros` y `tasaMeteoros.ts`, con temporizador de adaptación ocular de 20 min, háptica y volcado al cuaderno.
  - `src/components/MoonPhase3D.tsx`: fase lunar con orientación hemisférica (`latitud < 0`) y ángulo esférico $\arccos(1 - 2 \cdot \text{iluminacion})$.

## 3. Estructura de Carpetas del Proyecto (`src/`)
```text
src/
├── components/
│   ├── secciones/        # SeccionCielo, SeccionExplorar, SeccionHerramientas, SelectorSubpanel
│   ├── star-chart/       # StarChartTab, StarChartCanvas
│   ├── weather/          # WeatherAlertsPanel
│   ├── widgets/          # TodayHighlightsWidget
│   └── ...               # SkyMap, Navbar, AstronomyGuide, modales y paneles compartidos
├── context/              # ObservatoryContext.tsx (SSOT global)
├── core/                 # skyCalculator, eventsCalculator, weatherService
├── data/                 # Catálogos SSOT (estrellasMag4, messier110, constelacionesIAU, meteorShowers, presetsTelescopio, celestialDetails)
├── hooks/                # Hooks de dominio y persistencia (useCuadernoObservacion, useContadorMeteoros, useBuscadorAstros, useFavoritosUbicacion, etc.)
├── services/             # weatherAlertService.ts
├── theme/                # celestialPalettes.ts
├── types/                # astronomy.ts, observatorio.ts, celestialDetails.ts, starChart.ts, weatherAlerts.ts
└── utils/                # astronomia/ (tasaMeteoros, calidadCielo, culminacion, declinacionMagnetica, opticaTelescopio), backupObservatorio, exportarSesion, hapticaBrujula, lunarCalculations, navegacion, skyCanvasRenderer, skyProjection
```

## 4. Zonas Horarias IANA y Rendimiento en *Time-Lapse*
- **Zonas horarias IANA obligatorias:** Usa siempre la zona horaria del observatorio (`useLocation` / `ubicacion.timezone` / `coordinates.timezone`) y formatea con `formatearHoraEnZona(..., timezone)` (incluyendo `src/utils/exportarSesion.ts`). **Prohibido** usar `getHours()`, `setHours()` o `toLocaleTimeString()` sin zona explícita.
- **Separación de frecuencia de cálculo:** Los cálculos dependientes del día civil (eclipses, tránsitos, culminaciones del planificador y efemérides diarias) deben memoizarse por clave de día civil (`claveDiaCivil` en formato `YYYY-MM-DD` calculada con `Intl.DateTimeFormat` en zona IANA), nunca por el *timestamp* por segundo del reloj en *Time-Lapse*.

## 5. Temas Visuales, Seguridad y Accesibilidad
- **Sistema visual Consola Orbital HUD (`src/index.css`) y tres temas (`oscuro`, `claro`, `rojo`):** Consola aeroespacial basada en tokens CSS por tema (`.panel-observatorio`, `.hud-esquinas`, `.barra-telemetria`, `.dato-tabular`), sincronizando `<meta name="theme-color">` (`#020617`, `#dbeafe`, `#000000`). En modo **Filtro Rojo** (`tema === 'rojo'`), queda estrictamente prohibido renderizar píxeles blancos (`#fff` / `#ffffff`), azules, cianes, verdes o amarillos (incluyendo `<canvas>`, SVG, fotografías filtradas con `url(#filtro-rojo-astronomico)`, bordes y `focus-visible`); usar solo espectro rojo sobre negro puro (`#000000`).
- **Fronteras externas y ciclo de vida:** Protege lecturas/escrituras de `localStorage`, inputs y respuestas API con `try/catch` y *type guards* (acotando longitudes y rangos). Usa `AbortController` en fetches y limpia `requestAnimationFrame`, `setInterval` y listeners de `DeviceOrientationEvent` al desmontar.
- **UI y Accesibilidad (WCAG 2.1 AA):** Prohibido usar `window.alert()`, `window.confirm()` o `window.prompt()` (usar avisos inline). Respeta `prefers-reduced-motion: reduce`, usa `useId()` en controles reutilizables, *roving tabindex* en `radiogroup`/`tablist`, áreas táctiles mínimas de `44×44 px` (`min-h-11`) en móvil y conserva `@media print` en `src/index.css`.

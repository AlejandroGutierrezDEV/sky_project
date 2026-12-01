# Contrato de Arquitectura — SkyProject

Este archivo define el mapa técnico, los módulos activos (SSOT) y las restricciones de dominio de `sky_project`. Léelo completo antes de crear o modificar archivos en `src/`.

## 1. Stack Tecnológico y Plataforma Nativa
- **Stack:** React 19, TypeScript (`strict: true`), Vite, Tailwind CSS v4, `astronomy-engine`, `lucide-react`, `vite-plugin-pwa`, Vitest y Capacitor 8 (`@capacitor/core`, `@capacitor/android`, `@capacitor/geolocation`, `@capacitor/haptics`, `@capacitor-community/keep-awake`).
- **Enfoque:** Aplicación astronómica *offline-first* (`v1.3.0`) preparada para web, PWA instalable (`public/icon-192.png`, `public/icon-512.png`) y plataforma nativa `android/` (`com.skyproject.app`).

## 2. Única Fuente de Verdad (SSOT — Prohibido Duplicar)
Antes de crear un archivo nuevo en `src/`, reutiliza obligatoriamente los módulos activos:

- **Tipos de dominio:** Centralizados en `src/types/astronomy.ts` y `src/types/observatorio.ts` (junto a contratos específicos en `src/types/`).
- **Estado global y hooks de dominio (`src/context/` y `src/hooks/`):**
  - `src/context/ObservatoryContext.tsx`: proveedor único (`ObservatoryProvider` + `useObservatorio()`) que centraliza ubicación, instante/día civil (`claveDiaCivil`), *Time-Lapse*, tema (`<meta name="theme-color">`), selección de astro, pestaña activa y apertura de modales, manteniendo `src/App.tsx` como ensamblador ligero (`< 450` líneas).
  - `src/hooks/useFavoritosUbicacion.ts`: gestión y persistencia validada de observatorios favoritos en `localStorage` (incluyendo nivel Bortle 1–9).
  - `src/hooks/useBuscadorAstros.ts`: búsqueda global con normalización de tildes y límite acotado directamente sobre los catálogos únicos SSOT, sin índices estáticos paralelos.
  - `src/hooks/usePantallaActiva.ts`: gestor compartido con conteo de retenciones para mantener la pantalla encendida (`@capacitor-community/keep-awake` en nativo y Screen Wake Lock API en web).
  - `src/hooks/useCuadernoObservacion.ts`: fuente única de verdad para el almacenamiento *offline* de observaciones en `localStorage` (`skyproject_cuaderno_v1`, hasta 250 registros validados), valoración de *seeing* (1–5), equipo óptico, seguimiento de progreso Messier (`/110`) y exportación Markdown (`exportarCuadernoMarkdown` en `src/utils/exportarSesion.ts`). **Prohibido** crear almacenes paralelos de observaciones.
  - `src/hooks/useContadorMeteoros.ts`: gestión de sesión de conteo de meteoros en vivo (`skyproject_sesion_meteoros_v1`, categorías `lluvia_activa`, `esporadico` y `bolido`), respuesta háptica (`@capacitor/haptics`) y volcado directo al cuaderno mediante `construirResumenCuaderno`.
- **Catálogos astronómicos únicos (`src/data/`):**
  - `src/data/estrellasMag4.ts`: catálogo único de estrellas saneado.
  - `src/data/messier110.ts`: catálogo completo de los 110 objetos Messier.
  - `src/data/constelacionesIAU.ts`: trazos de las 88 constelaciones IAU.
  - `src/data/meteorShowers.ts`: lluvias de estrellas anuales.
  - `src/data/presetsTelescopio.ts`: presets de tubos ópticos, oculares y referencias angulares.
  - `src/data/celestialDetails.ts`: fichas técnicas con generación perezosa (*lazy*) mediante `obtenerFichaTecnica(id)` y proyección tangente 3D para asterismos polares (`UMI`, `OCT`). **Prohibido** ejecutar cálculos masivos en el nivel superior al importar.
  - *(Legacy eliminados — NO recrear: `brightStars.ts`, `messierCatalog.ts`, `starCatalog.ts`)*.
- **Motor astronómico y óptico único (`src/core/` y `src/utils/`):**
  - `src/core/skyCalculator.ts`, `src/core/eventsCalculator.ts`, `src/utils/lunarCalculations.ts`, `src/utils/astronomia/culminacion.ts`, `src/utils/astronomia/calidadCielo.ts`, `src/utils/astronomia/declinacionMagnetica.ts`, `src/utils/astronomia/opticaTelescopio.ts` y `src/utils/astronomia/tasaMeteoros.ts`.
  - `src/utils/astronomia/tasaMeteoros.ts`: fuente única de verdad para el cálculo puro de tasa horaria observable de meteoros (`calcularTasaMeteorosObservable`, `calcularAltitudRadiante`), ajustando el THZ nominal por elevación del radiante (`astronomy-engine`), escala Bortle, brillo lunar y nubosidad. **Prohibido** duplicar fórmulas de THZ efectivo en otros módulos.
  - Todo cálculo de posición, precesión desde época J2000, tránsitos (`ms >= inicioMs && ms < finMs`), fases lunares y eclipses debe pasar por `astronomy-engine`. Prohibido escribir fórmulas trigonométricas aproximadas paralelas.
- **Meteorología unificada (`src/core/weatherService.ts`):**
  - Cliente único de Open-Meteo con petición combinada, validación estricta de arrays (`<= 400`), *timeout* y caché LRU *offline* compartida entre `WeatherPanel` y `WeatherAlertsPanel`. Prohibido crear clientes HTTP duplicados.
- **Mapas celestes, Brújula 3D y Simulador Óptico (`src/components/`):**
  - `src/components/SkyMap.tsx`: mapa celeste 2D/3D principal conectado a `ObservatoryContext` (arrastre con `requestAnimationFrame` y recorte al horizonte `alt = 0`).
  - `src/components/star-chart/StarChartTab.tsx` y `StarChartCanvas.tsx`: carta astronómica sincronizada con ubicación y fecha globales.
  - `src/components/Compass3DModal.tsx`: brújula 3D única con declinación magnética (WMM2025), matriz sin *gimbal lock*, respuesta háptica (`src/utils/hapticaBrujula.ts`) y prioridad para `objetivoSeleccionado` *(legacy `CompassWidget.tsx` eliminado — NO recrear)*.
  - `src/components/SimuladorTelescopio.tsx`: simulador interactivo de telescopio, oculares, lentes de Barlow y campo visual real apoyado en `src/utils/astronomia/opticaTelescopio.ts`.
  - `src/components/PlanificadorSesionModal.tsx`: planificador de sesión nocturna ordenado por culminación meridiana con exportación Markdown y hoja imprimible PDF.
  - `src/components/CuadernoObservacionModal.tsx`: cuaderno de campo astronómico *offline* conectado a `useCuadernoObservacion` (registro de observaciones, *seeing*, equipo óptico, progreso Messier `/110` y exportación `.md`).
  - `src/components/ContadorMeteorosModal.tsx`: contador de meteoros en vivo apoyado en `useContadorMeteoros` y `tasaMeteoros.ts`, con temporizador de adaptación ocular de 20 min, háptica y volcado al cuaderno.
  - `src/components/MoonPhase3D.tsx`: fase lunar con orientación hemisférica (`latitud < 0`) y ángulo esférico $\arccos(1 - 2 \cdot \text{iluminacion})$.

## 3. Zonas Horarias IANA y Rendimiento en *Time-Lapse*
- **Zonas horarias IANA obligatorias:** Usa siempre la zona horaria del observatorio (`useLocation` / `ubicacion.timezone` / `coordinates.timezone`) y formatea con `formatearHoraEnZona(..., timezone)` (incluyendo `src/utils/exportarSesion.ts`). **Prohibido** usar `getHours()`, `setHours()` o `toLocaleTimeString()` sin zona explícita.
- **Separación de frecuencia de cálculo:** Los cálculos dependientes del día civil (eclipses, tránsitos, culminaciones del planificador y efemérides diarias) deben memoizarse por clave de día civil (`claveDiaCivil` en formato `YYYY-MM-DD` calculada con `Intl.DateTimeFormat` en zona IANA), nunca por el *timestamp* por segundo del reloj en *Time-Lapse*.

## 4. Temas Visuales, Seguridad y Accesibilidad
- **Tres temas (`oscuro`, `claro`, `rojo`):** Todo componente nuevo debe soportar los tres temas y sincronizar `<meta name="theme-color">` (`#020617`, `#dbeafe`, `#000000`). En modo **Filtro Rojo** (`tema === 'rojo'`), queda estrictamente prohibido renderizar píxeles blancos (`#fff` / `#ffffff`), azules, cianes, verdes o amarillos (incluyendo `<canvas>`, SVG, bordes y `focus-visible`); usar solo espectro rojo sobre negro puro.
- **Fronteras externas y ciclo de vida:** Protege lecturas/escrituras de `localStorage`, inputs y respuestas API con `try/catch` y *type guards* (acotando longitudes y rangos). Usa `AbortController` en fetches y limpia `requestAnimationFrame`, `setInterval` y listeners de `DeviceOrientationEvent` al desmontar.
- **UI y Accesibilidad (WCAG 2.1 AA):** Prohibido usar `window.alert()`, `window.confirm()` o `window.prompt()` (usar avisos inline). Respeta `prefers-reduced-motion: reduce`, usa `useId()` en controles reutilizables, *roving tabindex* en `radiogroup`, áreas táctiles mínimas de `44×44 px` (`min-h-11`) en móvil y conserva `@media print` en `src/index.css`.

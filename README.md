# ✨ SkyProject

[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)](https://capacitorjs.com/)
[![Vitest](https://img.shields.io/badge/Vitest-Tested-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)
[![Offline First](https://img.shields.io/badge/Architecture-Offline--First-10B981?style=for-the-badge)](#arquitectura-del-proyecto)

Aplicación **offline-first** (`v1.6.11`) de astronomía observacional preparada para web (con *code-splitting* en Vite y carga diferida de herramientas/modales), PWA instalable y Android nativo (`com.skyproject.app`, con soporte `safe-area-inset` y cierre ordenado de capas por botón físico Atrás). Combina una **Consola Orbital HUD** minimalista con **motor cinético nativo y coreografía SVG** de 0 KB externos (`movimientoCinetico`, `useSecuenciaCinetica`, `TrazadoSvgAnimado`, `RejillaEscalonada`, `DialTelemetriaHero`, `TarjetaSpotlight`, `NumeroAnimado`, `PestanaDeslizante`, `CargadorDiferido`, `AyudaGlosario`, `.dock-boveda-flotante`, `.reloj-boveda-flotante`), **guía rápida contextual de primera visita** en *Cielo en Vivo*, **Guía para principiantes en 3 pestañas (*Empieza aquí*, *Diccionario* con buscador sin tildes y *Herramientas*), micro-ayudas contextuales `?` conectadas al glosario SSOT y bloque editorial de la comunidad `ConSidera_astro` (YouTube e Instagram, 100 % offline)**, unificación de tokens editoriales, `focus-visible` y `min-h-11` en los 3 temas, transiciones suaves entre vistas y telemetría tabular en vivo, cabecera simplificada con ciclo nocturno seguro de tema (`Oscuro → Rojo → Claro`), resumen accionable en 2 filas adaptables con dial orbital de telemetría, **Índice radial de observación nocturna (`0–100`) y factor limitante**, acceso en un toque al **Filtro Rojo** y a la **Sesión Nocturna Guiada en 4 fases** (con anillo SVG segmentado de progreso), bóveda celeste 2D/3D con **planetario cinematográfico** (cielo crepuscular dinámico según altura y acimut solar, temperatura de color espectral estelar, puntas de difracción ópticas en estrellas brillantes `mag < 0.8`, halo de fase lunar, bruma difusa de la Vía Láctea y anillos cenitales graduados `30°`/`60°`), **dock flotante minimalista** (`DockBovedaMinimalista`) con hoja desplegable de capas, micro-etiquetas de descubrimiento y reloj local IANA en tipografía flotante, **Bóveda Inmersiva estilo Stellarium (`100vw × 100dvh`)** con blindaje táctil móvil (`safe-area-inset`, botón persistente `Controles HUD` y overlays exclusivos), rotación libre 2D/3D, **zoom focal (`1.0×–5.0×`)** y *hover* estabilizado con histéresis, **constelaciones interactivas con Tour nocturno guiado y rutas de *star-hopping*** hacia los 110 objetos Messier, **modo "Apuntar al cielo" (sensores AR 1:1 con WMM2025 e indicador de calibración del magnetómetro)** y **pasos visibles *offline* de la EEI (ISS), Tiangong, Hubble y NOAA-19**, **Motor Anual de Efemérides (8 categorías en 12 meses), Simulador Interactivo de Eclipses (`P1..P4`/`C1..C4`, ISO 12312-2) y exportación de calendario RFC 5545 (`.ics`)**, **Estudio de Astrofotografía (catálogo SSOT de sensores, FOV exacto `arctan`, Regla NPF vs. 500, mosaicos `1×1`–`3×3`, comparativa A/B, plan de integración nocturna y retícula angular proyectada en vivo sobre la Bóveda Celeste)**, **Planificador de Campo 2.0** con curvas horarias de altitud (`0°–90°`) trazadas progresivamente y desacopladas del reloj *Time-Lapse*, ventanas óptimas (`HH:mm–HH:mm` IANA), mini-línea de tiempo visual, riesgo lunar, **Comparador de noches y observatorios (escenarios A vs. B, Δ de altitud y exportación `.md`)** y exportación `.md`/PDF ordenada cronológicamente, **fase lunar fotorrealista** (`/astros/moon.jpg` con terminador curvo suave y brillo ceniciento), **fotografías astronómicas reales *offline*** (`public/astros/`) precargadas en memoria en 0 ms con auras ópticas y arcos SVG de elevación por planeta, **simulador de telescopio con Comparador de Oculares lado a lado (Ocular A vs. Ocular B)** y óptica realista de ocular (viñeteado, escala en `arcmin`, retícula de centrado, simulación opcional de *seeing*, alertas de pupila de salida, catálogo SSOT de ~119 objetivos y pre-rellenado directo al cuaderno), brújula 3D asistida por sensores, **cuaderno de campo astronómico con filtros combinados, búsqueda sin tildes, exportación selectiva `.md`/`.csv` y Desafío Maratón Messier interactivo (`/110`), anillo radial progresivo, destello de hito y puente directo al Planificador/Bóveda**, contador de meteoros en vivo, lluvias de estrellas con interferencia lunar, copia de seguridad JSON y meteorología astronómica para cualquier observatorio y zona horaria IANA.

---

## 🚀 Funcionalidades principales

- **Estado global unificado (`ObservatoryContext`):** arquitectura reactiva centralizada con separación estricta entre el instante en tiempo real y la clave de día civil (`YYYY-MM-DD` en zona horaria IANA), garantizando un reproductor *Time-Lapse* fluido sin recalcular eclipses, tránsitos ni efemérides diarias cada segundo.
- **Interfaz panorámica por secciones y resumen nocturno (`Navbar` + `SeccionCielo` / `SeccionExplorar` / `SeccionHerramientas` / `AstronomyGuide`):**
  - **Cabecera simplificada en una sola línea y ciclo nocturno seguro:** logo `SkyProject` inteligente (navega a *Cielo en Vivo* o hace *scroll* suave arriba si ya estás dentro), 4 pestañas (`1` *Cielo en Vivo*, `2` *Explorar*, `3` *Herramientas*, `4` *Guía*), píldora compacta de estación (ubicación + Bortle), acceso a Brújula 3D y botón cíclico único de tema en secuencia segura **`Oscuro → Rojo → Claro`** (evita destellos blancos accidentales de noche) en escritorio, con barra inferior fija y 3 botones independientes de tema (`min-h-11`) en móvil/tableta, selector segmentado de subpaneles (`SelectorSubpanel`) con *roving tabindex* y paginación incremental en catálogos (`40` elementos por bloque).
  - **Onboarding contextual, Índice Radial de Observación Nocturna (`0–100`), factor limitante y accesos rápidos (`calidadCielo` + `SeccionCielo`):** guía rápida descartable de primera visita persistida defensivamente en `localStorage` (`skyproject_onboarding_cielo_v1`) junto a una franja responsiva en 2 filas bajo la bóveda memoizada por `claveDiaCivil` (zona IANA, sin recalcular por segundo en *Time-Lapse*) con anillo SVG de puntuación nocturna ponderada (`40 %` Bortle, `35 %` nubosidad, `15 %` brillo lunar y `10 %` ventana astronómica), cifra animada (`NumeroAnimado`), indicación directa del **factor limitante principal** (`factorLimitanteTexto`) sin truncados, accesos directos **`Iniciar sesión guiada`** (con haz de borde en `TarjetaSpotlight`) y **`Activar Filtro Rojo`** en un toque, y rejilla inferior de 3 celdas con calidad de cielo Bortle/NELM, nubosidad nocturna y mejor ventana de crepúsculo astronómico.
- **Motor Cinético Nativo, Coreografía SVG y Micro-Interacciones (`index.css` + `movimientoCinetico` + `useSecuenciaCinetica` + `src/components/ui/` + `GraficaCurvaAltitud` + `PanelSistemaSolar` + `TodayHighlightsWidget` + `SesionGuiadaPanel` + `MaratonMessierPanel`):** Consola Orbital HUD con primitivos reutilizables de 0 KB externos (`TrazadoSvgAnimado`, `RejillaEscalonada`, `DialTelemetriaHero`, `TarjetaSpotlight`, `NumeroAnimado`, `PestanaDeslizante` y `CargadorDiferido`) gobernados por curvas calibradas (`--curva-resorte-preciso`, `--curva-desaceleracion-orbital`) y disparo único en *viewport* sin re-renders por fotograma ni acoplamiento al reloj de *Time-Lapse*. Incluye **trazado secuencial SVG** en curvas horarias de altitud (`GraficaCurvaAltitud`), **anillos radiales progresivos** en la Sesión Nocturna Guiada (4 fases) y el Maratón Messier (`/110` con destello perimetral de hito `.destello-hito-messier`), **arcos SVG + barras de elevación planetaria (`0°–90°`)** con auras ópticas en `PanelSistemaSolar`, barras progresivas de relevancia en `TodayHighlightsWidget`, **dial geométrico orbital** con paralaje sutil en `SeccionCielo` y degradación inmediata ante `prefers-reduced-motion: reduce`, `@media print` y modo **Filtro Rojo** (`#000000`).
- **Mapa celeste interactivo (`SkyMap` + `skyCanvasRenderer` + `skyProjection`) y Carta Astronómica (`StarChartTab`):**
  - **Planetario Cinematográfico en la Bóveda Celeste (`skyCanvasRenderer` + `SkyMap`):** **cielo crepuscular dinámico** interpolado según altura y acimut solar (`EstadoCrepusculoBoveda`), bruma galáctica difusa (`dibujarViaLacteaSutil`) atenuada progresivamente hacia el horizonte y recortada al disco de la bóveda, **temperatura de color espectral (`B−V`)** en estrellas, halos radiales suaves en estrellas brillantes (`mag < 1.6`) y **puntas de difracción ópticas** en estrellas más brillantes (`mag < 0.8`), **halo atmosférico de fase lunar** proporcional a su iluminación y **anillos cenitales graduados (`30°`, `60°`)** en vista 2D, todo sellado estrictamente en espectro rojo puro en `tema === 'rojo'`.
  - **Dock flotante minimalista y reloj IANA (`DockBovedaMinimalista` + `SkyMap`):** cápsula flotante con 3 controles principales en móvil y vista compacta (*Expandir*, *Apuntar AR* y *Capas / Herramientas*), hoja desplegable con proyección `2D/3D`, *Tour*, *Satélites*, *Time-Lapse* (con **micro-etiquetas de descubrimiento** accesibles) y capas celestes, pausa automática del auto-ocultado (`3.5 s`) mientras la hoja está abierta, reloj local IANA como tipografía flotante (`.reloj-boveda-flotante`) y sellado estricto en `[data-tema="rojo"]`.
  - **Bóveda Celeste Inmersiva estilo Stellarium (`100vw × 100dvh`), blindaje táctil móvil, 2D Planisferio rotatorio y 3D Bóveda:** proyección estereográfica/hemisférica con recorte exacto al horizonte (`alt = 0°`), encuadre responsivo (`ResizeObserver`), renderizado Canvas modularizado en `skyCanvasRenderer.ts` con doble búfer HiDPI hasta `3×`, apertura directa a pantalla completa al pulsar cielo vacío sin arrastre (`< 6 px`, un solo puntero; `Esc` o *Salir* para contraer) con **controles flotantes auto-ocultables (`3.5 s`)**, **botón persistente `Controles HUD`** cuando el HUD se oculta, márgenes **`safe-area-inset`**, **exclusividad mutua de tarjetas inferiores (`OverlayInferiorBoveda`)** y **radios táctiles ampliados (`22 px` astros / `32 px` constelaciones)** en móvil/táctil con `zoom < 1.5`, **rotación azimutal libre también en 2D** sincronizada 1:1 con *hit-testing*, **accesos rápidos cardinales (`N` / `E` / `S` / `O`)**, **histéresis de captura en *hover*** (`12 px` captura / `24 px` retención + estabilización `70 ms` con anillo en `<canvas>`), **tarjeta flotante compacta de astro** al seleccionar antes de abrir la ficha técnica completa (`CelestialDetailSheet`), **retícula cenital `+ 90°`** en vista 2D y **marcador vectorial del observador centrado en el plano del horizonte** en 3D, **reloj local simulado IANA** con estado solar y selector de velocidad (`+15 min/s`, `+1 h/s`), **zoom focal tipo Stellarium (`1.0×–5.0×`)** mediante `calcularZoomFocalBoveda` activo en vista normal e inmersiva (2D y 3D) por cursor, pellizco táctil, astro seleccionado, botones o teclado (`+`/`-`/`0`), arrastre con `requestAnimationFrame` y trayectorias ±6 h.
  - **Constelaciones Interactivas, Tour Nocturno y *Star-Hopping* (`starHopping` + `useTourConstelaciones` + `skyCanvasRenderer` + `SkyMap`):** selección directa de constelaciones visibles sobre el lienzo con vuelo suave de cámara (respetando `prefers-reduced-motion`), resaltado de aristas/vértices IAU y tarjeta flotante con historia IAU y píldoras clicables hacia sus objetos Messier visibles; **Tour nocturno** guiado paso a paso por las 6–8 constelaciones más prominentes sobre `16°` ordenadas de Oeste a Este (memoizado por `claveDiaCivil` IANA), y trazado automático de rutas de **salto de estrellas (*star-hopping*)** hacia cualquiera de los 110 objetos Messier desde una estrella guía brillante (`mag ≤ 3.2`, encadenando hasta 2 estrellas puente) con flechas direccionales, separación angular en grados y toggle de visibilidad.
  - **Modo "Apuntar al Cielo" (Sensores AR 1:1 con calibración del magnetómetro) y Pasos Visibles de Satélites / ISS (`useOrientacionCielo` + `satelitesBrillantes` + `pasosSatelites` + `SkyMap` + `Compass3DModal`):** acoplamiento 3D en tiempo real al giroscopio y magnetómetro del dispositivo con corrección de declinación magnética local `WMM2025`, suavizado circular paso-bajo sin saltos en `0°/360°`, **píldora de calibración y precisión del magnetómetro (`EstadoCalibracionSensorAR`)** que avisa si conviene calibrar en forma de «8» o si opera en modo relativo, pantalla activa automática y degradación accesible en escritorio sin sensores; propagación 100 % *offline* (con regresión nodal J2, cono de sombra solar vía `astronomy-engine` y caché LRU por `claveDiaCivil` + ubicación) de pasos crepusculares/nocturnos iluminados (`Alt máx ≥ 15°`) de la **EEI (ISS)**, **Tiangong**, **Telescopio Espacial Hubble** y **NOAA-19**, con arco orbital sobre la bóveda, hitos de *Entrada* / *Culminación* / *Salida*, marcas por minuto, icono vectorial interpolado en `O(1)`, simulación temporal y puntería directa en **Brújula 3D**.
  - **Fase Lunar Fotorrealista y Fotografías astronómicas reales *offline* (`MoonPhase3D` + `public/astros/` + `celestialDetails` + `CelestialPreview` + `PanelSistemaSolar` + `SimuladorTelescopio`):** representación fotorrealista de la Luna en `MoonPhase3D` sobre `/astros/moon.jpg` con terminador lunar curvo suave, brillo ceniciento (*earthshine*), rotación hemisférica y respaldo vectorial SVG en `onError`; imágenes locales precacheadas para PWA de los planetas, la Luna y objetos Messier destacados (M13, M31, M42, M45 y M57) centralizadas en `celestialDetails.ts` (`obtenerUrlFotografiaAstro` + `precargarFotografiasPlanetarias` en memoria sin *flash* SVG previo), con visor de auto-enfoque óptico, aumento `1×–3×`, arrastre acotado, degradación vectorial automática en `onError` y sellado monocromático rojo (`url(#filtro-rojo-astronomico)`).
  - **Catálogos astronómicos completos SSOT:** estrellas visibles hasta magnitud 4.0 con índice de color espectral B-V, los **110 objetos Messier** filtrables por tipo e instrumento y las **88 constelaciones oficiales de la IAU**.
- **Buscador global de astros (`useBuscadorAstros`):** búsqueda instantánea accesible (`combobox`/`listbox`) sobre planetas, Luna, estrellas, objetos Messier y constelaciones con normalización de tildes, activación automática de capas y autoenfoque 3D.
- **Sesión Nocturna Guiada en 4 fases (`useSesionGuiada` + `SesionGuiadaPanel`):** protocolo paso a paso persistido por `claveDiaCivil` IANA con **1) Preparación de campo** (checklist, Filtro Rojo y Pantalla Activa), **2) Adaptación ocular de 20 min** sincronizada con el temporizador de `useContadorMeteoros` sin duplicar cronómetros, **3) Ruta de 5–8 objetivos** sobre `15°` adaptados a tu escala Bortle y ordenados por culminación meridiana con saltos directos a Bóveda, Brújula 3D y Cuaderno, y **4) Cierre y resumen** con notas rápidas y reinicio seguro inline.
- **Motor Anual de Efemérides, Simulador de Eclipses y Calendario `.ics` (`efemeridesAnuales` + `simuladorEclipses` + `exportarCalendarioIcs` + `EfemeridesAnualesPanel` + `SimuladorEclipses`):** catálogo anual de 12 meses en 8 categorías (eclipses lunares y solares, oposiciones, elongaciones, fases lunares, ápsides, estaciones y lluvias de meteoros) memoizado mediante caché LRU por `claveDiaCivil` + ubicación IANA con evaluación real de visibilidad local (`Óptima`, `Parcial / Horizonte`, `No visible`); simulador interactivo SVG fase a fase cargado de forma diferida (`React.lazy`/`CargadorDiferido`) con contactos reales `P1..P4`/`U1..U4` y `C1..C4`, aviso obligatorio ISO 12312-2 en solares, salto directo al instante en la Bóveda y exportación 100 % *offline* a calendario estándar RFC 5545 (`.ics` con `CRLF`, plegado `≤ 75` octets UTF-8 y `UTC` estricto).
- **Estudio de Astrofotografía y Retícula de Encuadre en Bóveda (`sensoresAstrofoto` + `astrofotografia` + `EstudioAstrofotografia` + `skyProjection` + `skyCanvasRenderer`):** catálogo SSOT de sensores (Full Frame, APS-C, Micro 4/3, Astro CMOS IMX533/IMX571/IMX585 y móvil) combinado con `presetsTelescopio` y objetivos fotográficos; cálculo exacto de FOV (`arctan`), escala de placa (`"/px`), límite de Dawes, muestreo frente a *seeing*, Regla NPF vs. Regla del 500 por declinación real, mosaicos `1×1`–`3×3` con rotación de cámara y comparativa A vs. B; plan de integración nocturna (`Lights`/`Darks`/`Flats`/`Bias` y almacenamiento orientativo) cruzando `curvaAltitud` y `calidadCielo`, exportación `.md`/`.json`, puente al Cuaderno de Campo y proyección en vivo de la retícula angular sobre el `<canvas>` 2D/3D de `SkyMap` con recorte al horizonte y sellado total en Filtro Rojo.
- **Simulador interactivo de Telescopio, Comparador de Oculares lado a lado y Óptica Realista (`SimuladorTelescopio` + `opticaTelescopio` + `presetsTelescopio`):** cálculo de aumentos, aumento máximo útil, pupila de salida (con alertas inline si es `< 0.5 mm` o `> 7 mm`), relación focal, límite de Rayleigh, magnitud límite instrumental y **vista comparativa *Ocular A vs. Ocular B*** con doble visor SVG y tabla `.dato-tabular` (aumento, campo real en `°`/`arcmin`, pupila de salida y porcentaje de encuadre del astro); previsualización a escala del campo real con **viñeteado periférico de ocular**, **escala angular calibrada en `arcmin`**, anillo graduado perimetral, **retícula de centrado** activable, **simulación opcional de *seeing*** atmosférico (respetando `prefers-reduced-motion`), oculares, lentes de Barlow ($1\times$, $2\times$, $3\times$), **catálogo completo SSOT de ~119 objetivos** (Sol con advertencia de filtro solar homologado, Luna, 7 planetas y los 110 objetos Messier con filtro por categoría y buscador) y botón **`Anotar en Cuaderno`** que pre-rellena automáticamente el objeto y el equipo óptico activo (`Ocular A` o `Ocular B`, `ContextoRegistroCuaderno`).
- **Planificador de Campo 2.0, Curvas Horarias de Altitud y Comparador de Noches/Observatorios (`curvaAltitud` + `comparadorNoches` + `GraficaCurvaAltitud` + `ComparadorNochesPanel` + `CelestialDetailSheet` + `PlanificadorSesionModal`):** gráfica SVG interactiva `0°–90°` con `astronomy-engine` que muestra la trayectoria nocturna del astro, franjas de crepúsculo (civil, náutico y astronómico), curva lunar secundaria, ventana óptima con penalización lunar (`nula / baja / moderada / alta`) y marcador vertical de hora actual memoizada por `claveDiaCivil` en zona IANA; el Planificador ordena los objetivos cronológicamente por ventana óptima nocturna (`HH:mm–HH:mm` IANA) e incluye **mini-línea de tiempo visual `18:00–08:00`**, badges de riesgo lunar (`bajo / moderado / alto`), culminación, altitud máxima, notas persistentes, exportación a Markdown (`.md`) y hoja vectorial imprimible en PDF (`@media print`). Además integra la pestaña **Comparar noches / lugares** para enfrentar dos fechas o dos observatorios favoritos (con manejo de husos horarios IANA y cruces DST), comparar puntuación del plan (`0–100`), iluminación lunar, barras paralelas de ventana óptima y Δ de altitud máxima por objetivo, aplicar el escenario recomendado en un toque y exportar la comparativa en `.md`.
- **Cuaderno de Campo Astronómico, Filtros/Exportación Selectiva y Desafío Maratón Messier (`/110`) (`CuadernoObservacionModal` + `filtrosCuaderno` + `MaratonMessierPanel` + `maratonMessier` + `useCuadernoObservacion`):** bitácora *offline* en `localStorage` (`skyproject_cuaderno_v1`, SSOT sin almacenes paralelos) con pre-rellenado automático desde la Sesión Guiada, el Simulador de Telescopio o el Maratón Messier (`ContextoRegistroCuaderno`), valoración de *seeing* (1–5), registro del equipo óptico usado, **búsqueda instantánea sin tildes ni mayúsculas** sobre astro, notas, ubicación y equipo, **filtros combinados** (categoría, *seeing* mínimo y rango de fechas en zona horaria IANA con aviso de rango invertido) y **exportación completa o selectiva a Markdown (`.md`) y CSV (`.csv`, RFC 4180 con BOM UTF-8 y protección contra inyección de fórmulas)**; junto a la **pestaña interactiva Maratón Messier (`/110`)** con progreso global, barra porcentual, recomendación nocturna del siguiente objetivo sobre `15°` memoizada por `claveDiaCivil` IANA, filtros `Todos / Pendientes / Observados`, búsqueda, filtro por constelación IAU con avance parcial y **puente directo** (*Ver siguiente en Bóveda* / *Ver en Bóveda*, *Enviar al Planificador* sin duplicados y *Anotar en Cuaderno*).
- **Lluvias de estrellas con fase lunar y Contador de Meteoros (`eventsCalculator` + `EventsPanel` + `ContadorMeteorosModal`):** evaluación automática de iluminación lunar (%) e interferencia práctica (`favorable`, `moderada`, `desfavorable`) en la noche del máximo considerando la altitud local de la Luna; conteo táctil con respuesta háptica (`@capacitor/haptics`) por categoría (lluvia activa, esporádico, bólido), tasa horaria observable real ajustada por altura del radiante (`astronomy-engine`), escala Bortle, Luna y nubosidad, cronómetro persistente de adaptación ocular de 20 minutos y volcado directo al cuaderno.
- **Brújula Astronómica 3D (`Compass3DModal`):** apuntado celeste con corrección de declinación magnética local (WMM2025), matriz 3D libre de *gimbal lock*, confirmación háptica en móvil (`@capacitor/haptics`) y modo simulación manual.
- **Copia de seguridad local JSON (`backupObservatorio` + `PanelConfiguracionUbicacion`):** exportación (`skyproject-backup-YYYY-MM-DD.json`) e importación validada (`.json`, máx. `2 MB`, fusión sin duplicados por `id`) de observatorios favoritos, Cuaderno de Campo y configuración óptica del telescopio, sin corromper datos locales ante archivos inválidos.
- **Sesión de campo móvil y Pantalla Activa (`usePantallaActiva`):** geolocalización nativa/web con fallback seguro, gestión de hasta 8 observatorios favoritos con escala Bortle (1–9) y retención de pantalla encendida mediante `@capacitor-community/keep-awake` y Screen Wake Lock API.
- **Meteorología astronómica unificada (`weatherService`) y Destacados de Hoy:** cliente único de Open-Meteo con caché LRU *offline*, nubosidad por capas, alertas meteorológicas (`WeatherAlertsPanel`), cálculo de calidad de cielo (Bortle + brillo lunar) y resumen priorizado de la noche (`TodayHighlightsWidget`).
- **Guía para principiantes, Glosario SSOT, Micro-ayudas contextuales y Comunidad `ConSidera_astro` (`AstronomyGuide` + `glosarioAstronomico` + `comunidad` + `AyudaGlosario`):** guía reorganizada en 3 pestañas (*Empieza aquí* en 4 pasos, *Diccionario* conectado al catálogo SSOT `glosarioAstronomico.ts` con buscador sin tildes ni guiones y filtros por categoría, y *Herramientas* con mapa de uso práctico), bloque editorial discreto de la comunidad **ConSidera_astro** (YouTube e Instagram en `comunidad.ts`, 100 % *offline* sin `<iframe>`, con iconos vectoriales `currentColor` y `rel="noopener noreferrer"`), y primitivo contextual **`AyudaGlosario`** (`?`, accesible por teclado con cierre `Escape` sin propagación, enlace opcional al diccionario y oculto en `@media print`) integrado en `EstudioAstrofotografia`, `SimuladorTelescopio`, `GraficaCurvaAltitud` y `PlanificadorSesionModal`, todo blindado en los 3 temas y espectro rojo puro sobre `#000000`.
- **Tres temas visuales, accesibilidad WCAG 2.1 AA y blindaje de pruebas:** `Oscuro`, `Claro` y modo **Filtro Rojo** estricto sobre negro puro (`#000000`) para preservar la adaptación escotópica nocturna, tokens editoriales unificados (`.superficie-editorial`, `.foco-editorial`), sincronización de `<meta name="theme-color">`, respeto a `prefers-reduced-motion`, áreas táctiles mínimas de `44×44 px` (`min-h-11`) y cobertura automatizada en bordes astronómicos, zonas IANA/DST, `claveDiaCivil`, persistencia defensiva ante datos corruptos y regresión del Filtro Rojo (`regresionFiltroRojo.test.ts`).

---

## 🛠️ Stack tecnológico

| Categoría | Tecnología | Uso en el proyecto |
| :--- | :--- | :--- |
| **Frontend** | React 19 + TypeScript 6 (`strict: true`) | UI reactiva, `ObservatoryContext` y tipado estricto sin `any` |
| **Build, PWA & Estilos** | Vite 8 + `vite-plugin-pwa` + Tailwind CSS v4 | *Code-splitting* por grupos y carga diferida (`React.lazy`), Service Worker offline y diseño adaptable |
| **Astronomía** | `astronomy-engine` | Efemérides, precesión J2000, tránsitos, fases lunares y eclipses locales |
| **Meteorología** | Open-Meteo API | Petición combinada con caché LRU en `localStorage` y modo offline |
| **Móvil Nativo** | Capacitor 8 (`com.skyproject.app`) | Plataforma Android nativa, GPS, vibración háptica y pantalla activa |
| **Testing & Calidad** | Vitest 5 + ESLint 10 (`typescript-eslint`) | Batería de tests unitarios y verificación estática sin advertencias |

---

## 📜 Scripts disponibles

| Comando | Descripción |
| :--- | :--- |
| `npm run dev` | Inicia el servidor de desarrollo local con Vite |
| `npm run lint` | Ejecuta ESLint sobre todo el repositorio |
| `npx tsc --noEmit` | Verifica tipos de TypeScript sin emitir artefactos |
| `npm test` | Ejecuta la batería completa de tests unitarios con Vitest (`vitest run`) |
| `npm run build` | Compila TypeScript (`tsc -b`) y genera el bundle web/PWA en `dist/` |
| `npm run preview` | Previsualiza localmente la compilación de producción |

---

## 📱 Compilación móvil con Capacitor (Android)

El repositorio incluye el proyecto nativo Android configurado bajo el identificador `com.skyproject.app` en `android/`. Para sincronizar los activos web compilados y abrir el proyecto en Android Studio:

```bash
# 1. Generar el bundle web de producción en dist/
npm run build

# 2. Copiar activos web y sincronizar plugins nativos con la plataforma Android
npx cap sync android

# 3. Abrir el proyecto nativo en Android Studio para ejecutar en dispositivo o generar APK/AAB
npx cap open android
```

---

## 🏗️ Arquitectura del proyecto

```text
sky_project/
├── android/                                # Proyecto nativo Android (Capacitor · com.skyproject.app)
├── public/
│   ├── astros/                             # Fotografías astronómicas reales offline (planetas, Luna y Messier)
│   └── ...                                 # Iconos PWA (192/512) y recursos estáticos precacheados
├── src/
│   ├── components/
│   │   ├── boveda/                         # Dock flotante minimalista y hoja de capas (DockBovedaMinimalista)
│   │   ├── planificador/                   # Comparador de noches y observatorios (ComparadorNochesPanel)
│   │   ├── secciones/                      # Vistas panorámicas (SeccionCielo, SeccionExplorar, SeccionHerramientas, SelectorSubpanel)
│   │   ├── star-chart/                     # Carta Astronómica 2D (StarChartTab y StarChartCanvas)
│   │   ├── ui/                             # Primitivos cinéticos y UI nativos (TarjetaSpotlight, NumeroAnimado, PestanaDeslizante, CargadorDiferido, TrazadoSvgAnimado, RejillaEscalonada, DialTelemetriaHero, AyudaGlosario)
│   │   ├── weather/                        # Panel de alertas meteorológicas (WeatherAlertsPanel)
│   │   ├── widgets/                        # Destacados astronómicos del día con entrada escalonada (TodayHighlightsWidget)
│   │   ├── AstronomyGuide.tsx              # Guía para principiantes en 3 pestañas (Empieza aquí, Diccionario SSOT, Herramientas) y bloque Comunidad ConSidera_astro
│   │   ├── BarraControlTiempoCapas.tsx     # Selector IANA, atajos horarios, Time-Lapse y capas
│   │   ├── BarraFiltrosCatalogo.tsx        # Filtros por tipo de objeto Messier e instrumento
│   │   ├── BuscadorAstrosCombobox.tsx      # Combobox accesible conectado a useBuscadorAstros
│   │   ├── CelestialDetailSheet.tsx        # Ficha técnica desplegable con telemetría tabular, curva nocturna y efemérides en vivo
│   │   ├── CelestialPreview.tsx            # Visor óptico con fotos reales offline (0 ms), enfoque 1×–3×, fallback SVG y filtro rojo
│   │   ├── Compass3DModal.tsx              # Brújula 3D con declinación WMM2025 y háptica
│   │   ├── ContadorMeteorosModal.tsx       # Contador de meteoros en vivo y adaptación ocular (20 min)
│   │   ├── CuadernoObservacionModal.tsx    # Cuaderno de campo offline con filtros combinados, exportación selectiva .md/.csv y Maratón Messier
│   │   ├── EfemeridesAnualesPanel.tsx      # Motor anual de efemérides (8 categorías, 12 meses), filtros y exportación .ics
│   │   ├── EstudioAstrofotografia.tsx      # Estudio de astrofotografía (NPF, mosaicos, A/B, integración y retícula en Bóveda)
│   │   ├── EventsPanel.tsx                 # Próximas lluvias (con interferencia lunar) y eclipses locales
│   │   ├── GraficaCurvaAltitud.tsx         # Gráfica SVG accesible 0°–90° con coreografía secuencial, crepúsculos, Luna y ventana óptima
│   │   ├── MaratonMessierPanel.tsx         # Desafío Maratón Messier (/110) con anillo radial progresivo, destello de hito y lista escalonada
│   │   ├── MoonPhase3D.tsx                 # Fase lunar fotorrealista (/astros/moon.jpg), terminador curvo suave, brillo ceniciento y respaldo SVG
│   │   ├── Navbar.tsx                      # Cabecera simplificada en 1 línea, ciclo nocturno seguro (Oscuro → Rojo → Claro) y barra móvil
│   │   ├── PanelConfiguracionUbicacion.tsx # Formulario validado de observatorio, Bortle, favoritos y backup JSON
│   │   ├── PanelSistemaSolar.tsx           # Tarjetas planetarias escalonadas con fotos offline, auras ópticas, arcos/barras de elevación 0°–90° y tránsitos
│   │   ├── PlanificadorSesionModal.tsx     # Planificador de Campo 2.0 (ventanas óptimas IANA, mini-línea de tiempo, riesgo lunar, comparador A/B, .md y PDF)
│   │   ├── SesionGuiadaPanel.tsx           # Sesión Nocturna Guiada en 4 fases con anillo SVG segmentado y transiciones entre fases
│   │   ├── SimuladorEclipses.tsx           # Simulador interactivo SVG fase a fase (P1..P4 / C1..C4, ISO 12312-2) cargado en diferido
│   │   ├── SimuladorTelescopio.tsx         # Simulador óptico y Comparador de Oculares A/B (~119 objetivos SSOT, tabla tabular, alertas, retícula, seeing y filtro rojo)
│   │   ├── SkyMap.tsx                      # Bóveda 2D/3D con crepúsculo dinámico, modo inmersivo 100vw×100dvh, blindaje táctil, calibración AR, tour, star-hopping y satélites/ISS
│   │   ├── StarfieldBackground.tsx         # Fondo estelar adaptable a prefers-reduced-motion
│   │   └── WeatherPanel.tsx                # Medidores HUD de nubosidad por capas, calidad de cielo y ventana 12 h
│   ├── context/
│   │   └── ObservatoryContext.tsx          # Estado global del observatorio (Provider + useObservatorio)
│   ├── core/
│   │   ├── skyCalculator.ts                # Motor astronómico J2000, tránsitos y trayectorias
│   │   ├── eventsCalculator.ts             # Eclipses locales y lluvias anuales con fase/interferencia lunar
│   │   └── weatherService.ts               # Cliente único Open-Meteo con caché LRU offline
│   ├── data/
│   │   ├── estrellasMag4.ts                # Catálogo estelar único hasta magnitud 4.0
│   │   ├── messier110.ts                   # Catálogo completo de los 110 objetos Messier
│   │   ├── constelacionesIAU.ts            # Trazos de las 88 constelaciones oficiales IAU
│   │   ├── celestialDetails.ts             # Fichas técnicas perezosas (obtenerFichaTecnica) y precarga fotográfica 0 ms
│   │   ├── comunidad.ts                    # Canales SSOT offline de la comunidad ConSidera_astro (YouTube e Instagram)
│   │   ├── glosarioAstronomico.ts          # Catálogo SSOT del glosario astronómico y búsqueda sin tildes ni guiones
│   │   ├── meteorShowers.ts                # Calendario anual de lluvias de estrellas
│   │   ├── presetsTelescopio.ts            # Presets ópticos de tubos/oculares y catálogo SSOT completo (~119 objetivos)
│   │   ├── satelitesBrillantes.ts          # Catálogo SSOT de satélites brillantes (EEI, Tiangong, Hubble, NOAA-19)
│   │   └── sensoresAstrofoto.ts            # Catálogo SSOT de sensores fotográficos/CMOS y ópticas para astrofotografía
│   ├── hooks/
│   │   ├── boveda/                         # Hooks cohesivos de Bóveda Celeste (useGestosBoveda, useOverlaysBoveda, useSeleccionBoveda)
│   │   ├── useBotonAtrasAndroid.ts         # Cierre ordenado por prioridad de modales, overlays y Bóveda Inmersiva (Atrás/Escape)
│   │   ├── useBuscadorAstros.ts            # Búsqueda global sobre catálogos SSOT sin duplicidad
│   │   ├── useContadorMeteoros.ts          # Sesión de conteo de meteoros, háptica y volcado al cuaderno
│   │   ├── useCuadernoObservacion.ts       # Almacenamiento offline de observaciones y progreso Messier
│   │   ├── useFavoritosUbicacion.ts        # Persistencia validada de observatorios favoritos
│   │   ├── useLocation.ts                  # Ubicación activa y GPS nativo/web con fallback
│   │   ├── useOrientacionCielo.ts          # Orientación AR 1:1 ("Apuntar al cielo") con WMM2025, calibración y suavizado circular
│   │   ├── usePantallaActiva.ts            # Gestor KeepAwake / Screen Wake Lock con retenciones
│   │   ├── usePlanificadorSesion.ts        # Planificación por culminación y notas en localStorage
│   │   ├── useSecuenciaCinetica.ts         # Disparo único en viewport (IntersectionObserver) y movimiento reducido
│   │   ├── useSesionGuiada.ts              # Sesión Nocturna Guiada en 4 fases persistida por claveDiaCivil IANA
│   │   ├── useTemaVisual.ts                # Temas oscuro, claro y filtro rojo + meta theme-color
│   │   ├── useTourConstelaciones.ts        # Tour nocturno guiado de constelaciones (Oeste → Este) memoizado por día civil
│   │   └── ...                             # Hooks especializados (foco, filtros, luna, alertas)
│   ├── services/
│   │   └── weatherAlertService.ts          # Análisis de alertas meteorológicas a 48 h
│   ├── theme/
│   │   └── celestialPalettes.ts            # Paletas celestes para Oscuro, Claro y Filtro Rojo estricto
│   ├── types/
│   │   ├── astronomy.ts                    # Contratos generales de dominio astronómico y navegación
│   │   └── observatorio.ts                 # Contratos EstadoObservatorio y ValorContextoObservatorio
│   ├── utils/
│   │   ├── astronomia/                     # Efemérides anuales, simulador de eclipses, astrofotografía (NPF/mosaicos), comparador de noches/observatorios, curvas de altitud, calidad de cielo, culminación, WMM2025, óptica, tasa de meteoros, star-hopping, pasos de satélites y Maratón Messier
│   │   ├── backupObservatorio.ts           # Copia de seguridad y restauración JSON validada (máx. 2 MB)
│   │   ├── descargaArchivo.ts              # Helper SSOT de saneamiento de nombres y descarga local offline de Blob (WebView/Capacitor)
│   │   ├── exportarCalendarioIcs.ts        # Generador y exportador RFC 5545 (.ics) con CRLF, plegado <= 75 octets UTF-8 y UTC
│   │   ├── exportarSesion.ts               # Exportación Markdown/CSV RFC 4180 (sesión y cuaderno selectivo) e impresión PDF IANA
│   │   ├── filtrosCuaderno.ts              # Filtros combinados puros del Cuaderno (búsqueda sin tildes, categoría, seeing y fechas IANA)
│   │   ├── hapticaBrujula.ts               # Control de vibración con histéresis y cooldown
│   │   ├── lunarCalculations.ts            # Zonas horarias IANA, claveDiaCivil y datos lunares
│   │   ├── movimientoCinetico.ts           # Motor cinético nativo SSOT (curvas, escalonado lineal/radial y movimiento reducido)
│   │   ├── navegacion.ts                   # Configuración SSOT de secciones, atajos 1–4 y roving tabindex
│   │   ├── skyCanvasRenderer.ts            # Renderizado Canvas 2D/3D: crepúsculo solar, Vía Láctea, color B−V, difracción, halo lunar, anillos 30°/60°, star-hopping, satélites y retícula de encuadre
│   │   └── skyProjection.ts                # Proyección celeste, rotación 2D con hit-testing, recorte horizonte, plano tangente gnomónico y zoom focal
│   ├── App.tsx                             # Ensamblador principal ligero de vistas y paneles
│   └── main.tsx                            # Punto de entrada envuelto en ObservatoryProvider
├── capacitor.config.ts                     # Configuración de Capacitor (com.skyproject.app)
├── GEMINI.md                               # Contrato de arquitectura SSOT y reglas técnicas
└── AGENTS.md                               # Convenciones operativas, flujo Git y validación
```

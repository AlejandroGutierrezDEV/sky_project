export type TemaVisual = 'oscuro' | 'claro' | 'rojo';

export type ThemeMode = 'dark' | 'light';

export interface CelestialThemePalette {
  /** Color de fondo del canvas/escena */
  background: string;
  /** Color base de la esfera/cúpula celeste */
  domeSurface: string;
  /** Opacidad de la cúpula (0 a 1) */
  domeOpacity: number;
  /** Líneas de cuadrícula (azimut, altitud, eclíptica) */
  gridPrimary: string;
  gridSecondary: string;
  horizonLine: string;
  /** Puntos cardinales y etiquetas de texto en la bóveda */
  labelText: string;
  labelHalo: string;
  /** Colores por defecto de astros y constelaciones */
  starDefault: string;
  constellationLine: string;
  highlightAccent: string;
}

export interface ThemePalettes {
  dark: CelestialThemePalette;
  light: CelestialThemePalette;
}

/** Type guard obligatorio para validar lectura desde localStorage */
export function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

/** Type guard para los tres temas visuales soportados por SkyProject */
export function esTemaVisual(valor: unknown): valor is TemaVisual {
  return valor === 'oscuro' || valor === 'claro' || valor === 'rojo';
}

export type EscalaBortle = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

/** Clave de día civil en zona horaria IANA del observatorio (ej. "2026-11-28"). */
export type ClaveDiaCivil = string;

export interface GeoCoordinates {
  latitude: number; // Rango válido: [-90, 90]
  longitude: number; // Rango válido: [-180, 180]
  timezone: string; // Formato IANA (ej. "Europe/Madrid")
  name?: string;
}

export type MoonPhaseName =
  | 'Luna Nueva'
  | 'Luna Creciente'
  | 'Cuarto Creciente'
  | 'Gibosa Creciente'
  | 'Luna Llena'
  | 'Gibosa Menguante'
  | 'Cuarto Menguante'
  | 'Luna Menguante';

export interface LunarData {
  phase: number; // Normalizado [0, 1)
  phaseName: MoonPhaseName;
  illumination: number; // Porcentaje [0, 100]
  ageDays: number; // Días del ciclo sinódico (~0 - 29.53)
  moonrise: Date | null; // null si es circumpolar o no sale ese día
  moonset: Date | null; // null si no se pone ese día
  nextFullMoon: Date;
  nextNewMoon: Date;
}

export interface DailyHighlightItem {
  id: string;
  category: 'lunar' | 'solar' | 'planetary' | 'meteor' | 'visibility';
  title: string;
  subtitle: string;
  timestamp?: Date;
  priority: 1 | 2 | 3; // 1 = Máxima relevancia hoy
  badgeText?: string;
}

export interface TodayHighlightsState {
  items: DailyHighlightItem[];
  isLoading: boolean;
  error: string | null;
  lastUpdated: Date | null;
}

export interface DatosLunares {
  iluminacion: number; // 0 a 1 (0% a 100%)
  altitudGrados: number; // -90 a +90
  faseNombre: string;
}

export interface CalidadCieloCalculada {
  magnitudLimiteVisible: number; // Ej: 6.8 en Bortle 2 sin Luna -> 4.1 con Luna llena
  penalizacionLunar: number; // Magnitudes perdidas por brillo lunar
  veredicto: 'Excelente' | 'Bueno' | 'Regular' | 'Malo';
  motivoPrincipal: string;
}

export interface Ubicacion {
  latitud: number;
  longitud: number;
  altitud: number;
  nombre: string;
  bortle?: EscalaBortle;
  timezone?: string;
}

export interface UbicacionFavorita extends Ubicacion {
  id: string;
  bortle: EscalaBortle;
  perfilHorizonte?: PerfilHorizonteLocal;
}

export interface CuerpoCeleste {
  id: string;
  nombre: string;
  tipo: 'planeta' | 'luna';
  altitud: number;
  acimut: number;
  direccion: string;
  magnitud: number;
  raHoras?: number;
  decGrados?: number;
  constelacionIAU?: string;
  iluminacion?: number;
  faseLunar?: MoonPhaseName;
  anguloFase?: number;
  visible: boolean;
  color: string;
}

export type TipoObjetoMessier =
  | 'Galaxia'
  | 'Nebulosa'
  | 'CumuloGlobular'
  | 'CumuloAbierto'
  | 'RemanenteSupernova'
  | 'Asterismo';

export type FiltroTipoUI = 'Todos' | 'Galaxia' | 'Nebulosa' | 'Cumulo';

export type InstrumentoObservacion = 'Ojo desnudo' | 'Prismaticos' | 'Telescopio';

export type EstacionAstronomica =
  | 'Invierno'
  | 'Primavera'
  | 'Verano'
  | 'Otono'
  | 'Circumpolar';

export interface EstrellaCatalogo {
  id: string; // Código Bayer/Flamsteed o HIP
  nombre?: string;
  magnitud: number; // Magnitud aparente visual real
  raHoras: number;
  decGrados: number;
  indiceColorBV?: number;
}

export interface EstrellaCalculada extends EstrellaCatalogo {
  altitud: number;
  acimut: number;
  visible: boolean;
}

export interface ConstelacionIAU {
  codigo: string; // Código oficial IAU 3 letras
  nombreEs: string;
  nombreLatin: string;
  estacion: EstacionAstronomica;
  // Pares de coordenadas [raHoras, decGrados] para dibujar los asterismos
  segmentos: Array<[[number, number], [number, number]]>;
}

export interface SegmentoHorizontalConstelacion {
  desde: { altitud: number; acimut: number };
  hasta: { altitud: number; acimut: number };
}

export interface ConstelacionCalculada {
  codigo: string;
  nombreEs: string;
  nombreLatin: string;
  estacion: EstacionAstronomica;
  segmentos: SegmentoHorizontalConstelacion[];
  centroAltitud: number;
  centroAcimut: number;
  visible: boolean;
}

export interface FiltrosCatalogo {
  tipo: FiltroTipoUI;
  instrumento: InstrumentoObservacion | 'Todos';
  soloPorEncimaHorizonte: boolean;
}
export interface FranjaHorariaMeteo {
  fechaISO: string;
  horaLocal: string;
  nubesTotal: number;
  vientoKmh: number;
  veredicto: CondicionesMeteo['veredicto'];
  esNoche: boolean;
}

export interface CondicionesMeteo {
  horaPronostico: string;
  nubesTotal: number;
  nubesBajas: number;
  nubesMedias: number;
  nubesAltas: number;
  humedad: number;
  vientoKmh: number;
  temperatura: number;
  veredicto: 'Excelente' | 'Aceptable' | 'Desfavorable';
  esCache?: boolean;
  proximasHoras: FranjaHorariaMeteo[];
  /** Muestras horarias de nubosidad Open-Meteo hasta 48 h sin peticiones adicionales (SSOT). */
  horariosNubosidad48h?: ReadonlyArray<MuestraNubosidadExterna>;
}
export interface ObjetoMessier {
  id: string; // 'M1' .. 'M110'
  nombreNGC: string;
  nombreComun?: string;
  tipo: TipoObjetoMessier;
  magnitud: number;
  raHoras: number; // Ascensión Recta J2000 (0 a 24)
  decGrados: number; // Declinación J2000 (-90 a +90)
  constelacionIAU: string; // Código 3 letras (ej. 'ORI', 'AND')
  instrumentoMinimo: InstrumentoObservacion;
  tamanoArcmin: string;
}

export interface MessierCalculado extends ObjetoMessier {
  altitud: number;
  acimut: number;
  visible: boolean;
}

export type InterferenciaLunarLluvia = 'favorable' | 'moderada' | 'desfavorable';

export interface EventoCeleste {
  id: string;
  titulo: string;
  tipo: 'lluvia' | 'eclipse';
  lluviaId?: string;
  fechaPico: Date;
  diasRestantes: number;
  resumen: string;
  detalle: string;
  /** Porcentaje entero [0..100] de iluminación lunar en el instante/noche del máximo (solo lluvias) */
  iluminacionLunarPico?: number;
  /** Clasificación práctica de interferencia lunar para observar meteoros en el máximo */
  interferenciaLunar?: InterferenciaLunarLluvia;
}

export interface LluviaAnual {
  readonly id: string;
  readonly nombre: string;
  readonly mesPico: number; // 1-12
  readonly diaPico: number;
  readonly thz: number; // Meteoros por hora en condiciones ideales
  readonly radiante: string;
  readonly raRadiante: number; // Ascensión Recta J2000 (horas, 0 a 24)
  readonly decRadiante: number; // Declinación J2000 (grados, -90 a +90)
}

export type CategoriaMeteoro = 'esporadico' | 'lluvia_activa' | 'bolido';

export interface AvistamientoMeteoro {
  id: string;
  instanteIso: string;
  categoria: CategoriaMeteoro;
  lluviaId?: string;
}

export interface ResultadoTasaHorariaReal {
  zhrNominal: number;
  tasaEstimadaHora: number; // Ajustada por altitud del radiante, magnitud límite visible (Bortle + Luna) y nubosidad
  altitudRadianteGrados: number;
  factorVisibilidad: number; // 0 a 1
}

export type FaseCrepusculo =
  | 'Día'
  | 'Crepúsculo civil'
  | 'Crepúsculo náutico'
  | 'Crepúsculo astronómico'
  | 'Noche astronómica';

export interface EstadoCieloSolar {
  altitudSol: number;
  azimutSol?: number;
  fase: FaseCrepusculo;
}

export type CategoriaAstro = 'cuerpo' | 'estrella' | 'messier' | 'constelacion';

export interface AstroSeleccionado {
  id: string;
  nombre: string;
  categoria: CategoriaAstro;
}

export interface PuntoTrayectoria {
  altitud: number;
  acimut: number;
  horaEtiqueta: string;
}

export interface EfemeridesTransito {
  salida: Date | null;
  culminacion: Date | null;
  puesta: Date | null;
  alturaMaxima: number | null;
}

/** Secciones principales de la aplicación (navegación sin router). */
export type SeccionActiva = 'cielo' | 'explorar' | 'herramientas' | 'guia';

/** Subpaneles internos de la columna lateral en Cielo en Vivo. */
export type SubpanelCielo = 'meteorologia' | 'sistema-solar' | 'eventos';

/** Subpaneles internos de la sección Explorar. */
export type SubpanelExplorar = 'destacados' | 'catalogo' | 'planificador';

/** Subpaneles internos de la sección Herramientas de campo. */
export type SubpanelHerramientas =
  | 'sesion_guiada'
  | 'telescopio'
  | 'astrofoto'
  | 'efemerides'
  | 'meteoros'
  | 'cuaderno';

/** Identificadores heredados de la navegación anterior (v1.3.0), migrados al vuelo. */
export type SeccionHeredada = 'observatorio' | 'carta';

/** Identidad visual única (SSOT) de la aplicación visible al usuario. */
export interface IdentidadMarcaApp {
  readonly nombreVisible: 'ConSidera Astro';
  readonly nombreCorto: 'ConSidera';
  readonly lemaCorto: string;
  readonly descripcionWeb: string;
  readonly prefijoTecnicoConservado: 'skyproject_';
}

/** Propiedades del emblema vectorial minimalista de marca. */
export interface PropsEmblemaMarca {
  tamanoPx?: number;
  className?: string;
  decorativo?: boolean;
}

/** Contrato base de descripción y atajo de cada sección principal. */
export interface DescripcionNavegacionSeccion {
  readonly etiqueta: string;
  readonly descripcionCorta: string;
  readonly atajoTeclado: '1' | '2' | '3' | '4';
}

/** Configuración declarativa de cada pestaña de la navegación principal. */
export interface ConfiguracionNavegacion extends DescripcionNavegacionSeccion {
  id: SeccionActiva;
  etiqueta: string;
  etiquetaCorta: string;
  descripcionCorta: string;
  atajoTeclado: '1' | '2' | '3' | '4';
}

export function esSeccionActiva(valor: unknown): valor is SeccionActiva {
  return (
    valor === 'cielo' || valor === 'explorar' || valor === 'herramientas' || valor === 'guia'
  );
}

/**
 * Normaliza un valor arbitrario a una `SeccionActiva` válida, migrando los
 * identificadores heredados ('observatorio' → 'cielo', 'carta' → 'explorar').
 * Devuelve `null` si el valor no es reconocible.
 */
export function normalizarSeccionActiva(valor: unknown): SeccionActiva | null {
  if (esSeccionActiva(valor)) return valor;
  if (valor === 'observatorio') return 'cielo';
  if (valor === 'carta') return 'explorar';
  return null;
}

/** Resultado de la solicitud de permiso de sensores (Safari iOS 13+). */
export type PermisoOrientacion = 'granted' | 'denied' | 'default';

/** Evento de orientación con la extensión propietaria de Safari iOS. */
export interface EventoOrientacionDispositivo extends DeviceOrientationEvent {
  /** Rumbo magnético en grados (0 = Norte), solo en WebKit/iOS. */
  readonly webkitCompassHeading?: number;
  /** Precisión estimada del rumbo en grados, solo en WebKit/iOS. */
  readonly webkitCompassAccuracy?: number;
}

/** Constructor de DeviceOrientationEvent con el método estático opcional de iOS. */
export interface ConstructorOrientacionConPermiso {
  requestPermission?: () => Promise<PermisoOrientacion>;
}

export type EstadoSensorBrujula =
  | 'inactivo'
  | 'solicitando'
  | 'buscando'
  | 'activo'
  | 'denegado'
  | 'no-disponible'
  | 'inseguro'
  | 'sin-lecturas';

export type EstadoCalibracionSensorAR =
  | 'inactivo'
  | 'calibrado'
  | 'precision_media'
  | 'sin_brujula_relativo'
  | 'no_disponible';

export type OverlayInferiorBoveda =
  | 'ninguno'
  | 'satelite'
  | 'astro'
  | 'constelacion'
  | 'tour';

export interface OrientacionBrujula {
  /** Rumbo magnético/geográfico en grados [0, 360). */
  rumbo: number;
  /** Inclinación visual para la perspectiva 3D del disco en grados [-65, 65]. */
  inclinacion: number;
  /** Altitud real de apuntado sobre el horizonte en grados [-90, 90]. */
  altitudApuntado: number;
}

export interface ObjetivoBrujula {
  id: string;
  nombre: string;
  acimut: number;
  altitud: number;
  color: string;
  bajoHorizonte?: boolean;
}

export const SOLAR_SYSTEM_PLANET_IDS = [
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
] as const;

export type PlanetId = (typeof SOLAR_SYSTEM_PLANET_IDS)[number];

/** 'all' muestra todos los planetas en la brújula; un PlanetId enfoca solo ese planeta */
export type CompassPlanetFilter = PlanetId | 'all';

export interface CompassPlanetOption {
  id: PlanetId;
  name: string;
  /** Azimut en grados [0, 360) */
  azimuthDeg: number;
  /** Altitud en grados [-90, 90] */
  altitudeDeg: number;
  /** True si altitudeDeg > 0 */
  isAboveHorizon: boolean;
  /** Color identificativo consistente con el mapa/bóveda */
  accentColor?: string;
}

export interface UseCompassFilterResult {
  selectedFilter: CompassPlanetFilter;
  setSelectedFilter: (filter: CompassPlanetFilter) => void;
  planetOptions: CompassPlanetOption[];
  activePlanets: CompassPlanetOption[];
  isLoading: boolean;
  error: string | null;
}

/** Type guard para validar entradas externas o persistencia en localStorage */
export function isCompassPlanetFilter(value: unknown): value is CompassPlanetFilter {
  return (
    value === 'all' ||
    (typeof value === 'string' &&
      (SOLAR_SYSTEM_PLANET_IDS as readonly string[]).includes(value))
  );
}

export type ModoMapa = '2D' | '3D';

export interface CapasMapa {
  constelaciones: boolean;
  estrellas: boolean;
  messier: boolean;
}

export interface PreferenciasVisualizacion {
  modoMapa: ModoMapa;
  capas: CapasMapa;
}

export interface ControlBovedaExpandidaProps {
  bovedaExpandida?: boolean;
  alAlternarBovedaExpandida?: (expandida: boolean) => void;
}

export interface AccionesDockBovedaProps {
  /** Estado expandido/inmersivo actual de la bóveda */
  bovedaExpandida: boolean;
  onAlternarExpansion: () => void;
  /** Modo Apuntar al cielo AR 1:1 */
  modoARActivo: boolean;
  onAlternarModoAR: () => void;
  /** Estado de la hoja/panel compacto de capas y herramientas */
  panelCapasAbierto: boolean;
  onAlternarPanelCapas: () => void;
  /** Modo de proyección actual */
  modoProyeccion: '2d' | '3d';
  onCambiarModoProyeccion: (modo: '2d' | '3d') => void;
  /** Controles secundarios agrupados en la hoja */
  tourActivo: boolean;
  onAlternarTour: () => void;
  satelitesVisibles: boolean;
  onAlternarSatelites: () => void;
  mostrarTimeLapse: boolean;
  onAlternarTimeLapse: () => void;
  /** Herramienta opcional de regla de medición angular sobre la bóveda */
  reglaAngularActiva?: boolean;
  onAlternarReglaAngular?: () => void;
}

export interface EstadoCapasActivasDock {
  /** Tour nocturno en curso */
  tourActivo: boolean;
  /** Capa de satélites/EEI activada */
  satelitesActivos: boolean;
  /** Reloj Time-Lapse en reproducción */
  timeLapseActivo: boolean;
  /** Regla de medición angular activada */
  reglaAngularActiva: boolean;
  /** Retícula astrofotográfica encuadreBoveda activa */
  encuadreAstrofotoActivo: boolean;
  /** Configuración opcional de guías celestes de planetario */
  guiasCelestes?: ConfiguracionGuiasCelestesBoveda;
  /** Modo opcional de retícula visual (Telrad / Ocular del maletín) */
  modoReticulaVisual?: ModoReticulaVisualBoveda;
}

export interface ResumenBadgeCapasDock {
  totalActivas: number;
  nombresActivos: ReadonlyArray<string>;
  ariaLabelBotonCapas: string;
}

/** Parámetros de proyección unificados entre renderizado de bóveda y hit-testing. */
export interface ParametrosProyeccionBoveda {
  modo: '2d' | '3d';
  tamanoLogico: number;
  centroX: number;
  centroY: number;
  radioHorizonte: number;
  azimutCamaraDeg: number;
  altitudCamaraDeg: number;
  nivelZoom: number;
  desplazamientoX: number;
  desplazamientoY: number;
  incluirBajoHorizonte?: boolean;
  factorRadio?: number;
  anchoLogico?: number;
  altoLogico?: number;
}

/** Punto proyectado en coordenadas lógicas del lienzo de la bóveda celeste. */
export interface PuntoProyectadoBoveda {
  x: number;
  y: number;
  visible: boolean;
  profundidad?: number;
  escala?: number;
}

/** Estado inmutable de una animación fluida de cámara (vuelo orbital) en la bóveda celeste. */
export interface EstadoAnimacionCamaraBoveda {
  activa: boolean;
  inicioMs: number;
  duracionMs: number;
  origenZoom: number;
  origenPanX: number;
  origenPanY: number;
  origenAzimutDeg: number;
  destinoZoom: number;
  destinoPanX: number;
  destinoPanY: number;
  destinoAzimutDeg: number;
}

/** Fotograma evaluado de una animación de cámara de la bóveda celeste. */
export interface ResultadoPasoAnimacionCamara {
  zoom: number;
  panX: number;
  panY: number;
  azimutDeg: number;
  finalizada: boolean;
}

export type CategoriaAstroObjetivo = 'messier' | 'estrella' | 'planeta' | 'ngc_ic';

export type EstadoVisibilidadObjetivo = 'optimo_noche' | 'visible_parcial' | 'nunca_sale';

export interface ObjetivoSesion {
  id: string; // Ej: 'messier-M31', 'estrella-HIP32349'
  codigo: string; // 'M31', 'Sirio'
  nombre: string;
  categoria: CategoriaAstroObjetivo;
  magnitud: number;
  constelacion: string;
  raHoras: number;
  decGrados: number;
  observado: boolean;
  notas?: string;
}

export interface ObjetivoPlanificado extends ObjetivoSesion {
  horaCulminacion: Date | null; // Paso por el meridiano local
  altitudMaximaGrados: number; // 90 - |latitud - decGrados|
  estadoVisibilidad: EstadoVisibilidadObjetivo;
  etiquetaHoraria: string; // Ej: '01:42 (Alt. máx 78°)' o 'No visible desde esta latitud'
}

export interface MetadatosExportacionSesion {
  ubicacionNombre: string;
  bortle: number;
  faseLunar: string;
  fecha: Date;
  timezone: string;
}

export type MultiplicadorBarlow = 1 | 2 | 3;

export type FormaAstroVisor =
  | 'luna'
  | 'saturno'
  | 'jupiter'
  | 'planeta'
  | 'galaxia'
  | 'nebulosa'
  | 'cumulo_globular'
  | 'cumulo_abierto'
  | 'estrella';

export interface ConfiguracionTelescopio {
  aperturaMm: number; // Rango válido: 30 - 600 mm
  focalTuboMm: number; // Rango válido: 100 - 5000 mm
  focalOcularMm: number; // Rango válido: 2 - 60 mm
  fovAparenteGrados: number; // Rango válido: 30 - 100 grados
  barlow: MultiplicadorBarlow;
}

export interface MetricasOpticas {
  aumentos: number;
  aumentoMaximoUtil: number; // 2 * aperturaMm
  pupilaSalidaMm: number; // aperturaMm / aumentos
  campoRealGrados: number; // fovAparenteGrados / aumentos
  campoRealArcmin: number; // campoRealGrados * 60
  relacionFocal: number; // focalTuboMm / aperturaMm
  resolucionRayleighArcsec: number; // 138 / aperturaMm
  magnitudLimiteEquipo: number; // ~2 + 5 * log10(aperturaMm)
  excedeLimiteOptico: boolean; // aumentos > aumentoMaximoUtil
}

export interface ComparativaOcularResumen {
  etiquetaOcular: string;
  aumento: number;
  campoRealGrados: number;
  campoRealArcmin: number;
  pupilaSalidaMm: number;
  /** Porcentaje relativo del eje mayor del astro respecto al campo visual real */
  coberturaAstroPct: number;
}

export type CategoriaObjetivoTelescopio =
  | 'todos'
  | 'sistema_solar'
  | 'galaxias'
  | 'nebulosas'
  | 'cumulos';

export type OrigenCatalogoObjetivoTelescopio =
  | 'sistema_solar'
  | 'messier'
  | 'ngc_ic';

export interface ObjetivoReferenciaTelescopio {
  id: string;
  nombre: string;
  subtitulo: string;
  categoria: Exclude<CategoriaObjetivoTelescopio, 'todos'>;
  /** Diámetro angular aparente en minutos de arco (arcmin) */
  diametroArcmin: number;
  magnitud?: number;
  /** Identificador SSOT en celestialDetails.ts para fotografía local /astros/*.jpg */
  astroId?: string;
  /** Catálogo de origen SSOT del objetivo en el simulador */
  origenCatalogo: OrigenCatalogoObjetivoTelescopio;
  /** Código IAU de la constelación (3 letras), cuando aplica */
  codigoConstelacion?: string;
  /** Magnitud aparente del objetivo (null si no está disponible) */
  magnitudAparente?: number | null;
  /** Eje mayor angular en minutos de arco (arcmin) */
  ejeMayorArcmin?: number | null;
  /** Tipo de objeto en el catálogo SSOT para evaluar penalización por extensión */
  tipoObjetoCatalogo?: string;
}

export type NivelDegradacionVisualOcular =
  | 'optima'
  | 'moderada'
  | 'severa'
  | 'no_observable_estimado';

export interface ParametrosVisibilidadOcularSimulada {
  readonly aperturaMm: number;
  readonly pupilaSalidaMm: number;
  readonly aumento: number;
  readonly escalaBortle: number; // 1..9
  readonly iluminacionLunarPorcentaje: number; // 0..100
  readonly magnitudAparente: number | null;
  readonly ejeMayorArcmin: number | null;
  readonly tipoObjeto: string;
  readonly esSolar?: boolean;
  readonly esLunaOPlanetaBrillante?: boolean;
}

export interface ResultadoVisibilidadOcularSimulada {
  readonly nivel: NivelDegradacionVisualOcular;
  readonly factorFondoCielo: number; // 0 (negro) .. 1 (máximo velo lumínico visual)
  readonly factorContrasteVisual: number; // 0.08 .. 1
  readonly opacidadObjetivoSugerida: number; // 0.08 .. 1
  readonly desenfoqueOpticoSugeridoPx: number; // 0 .. 2.5 (degradación orientativa)
  readonly magnitudLimiteEfectiva: number;
  readonly penalizacionExtensionMag: number;
  readonly margenMagnitud: number | null;
  readonly etiquetaResumen: string;
  readonly avisos: readonly string[];
  readonly esEstimacionOrientativa: true;
}

export interface ObjetivoVisorOptico {
  id: string;
  nombre: string;
  subtitulo: string;
  diametroArcmin: number;
  magnitud: number | null;
  forma: FormaAstroVisor;
}

export type PlataformaEjecucion = 'web' | 'android' | 'ios' | 'desconocida';

export type EstadoPermisoUbicacion =
  | 'concedido'
  | 'denegado'
  | 'pendiente'
  | 'no_disponible';

export interface CapacidadesEntornoMovil {
  plataforma: PlataformaEjecucion;
  esNativo: boolean;
  esWebViewAndroid: boolean;
  tieneGeolocalizacionWeb: boolean;
  tieneVibracionWeb: boolean;
  movimientoReducido: boolean;
}

export type NivelCierreBotonAtras =
  | 'modal'
  | 'hoja_dock'
  | 'boveda_expandida'
  | 'subpanel'
  | 'vista_secundaria'
  | 'salir_app';

export interface ContextoBotonAtras {
  hayModalAbierto: boolean;
  hayHojaDockAbierta: boolean;
  bovedaExpandida: boolean;
  enSubpanelSecundario: boolean;
  seccionActiva: SeccionActiva;
}

export interface EstadoDoblePulsacionSalida {
  ultimoIntentoMs: number | null;
  mostrarAvisoSalida: boolean;
  ventanaConfirmacionMs: number;
}

export interface EstadoPantallaActiva {
  activa: boolean;
  soportada: boolean;
  error: string | null;
}

export interface OpcionesVibracionAlineacion {
  habilitada: boolean;
  precisionAlta: boolean; // true cuando acimut y altitud están alineados
}

export type ValoracionSeeing = 1 | 2 | 3 | 4 | 5;

export interface RegistroObservacion {
  id: string;
  astroId: string;
  nombreAstro: string;
  categoriaAstro: 'planeta' | 'estrella' | 'messier' | 'constelacion' | 'luna';
  fechaIso: string; // Instante ISO 8601 de la observación
  claveDiaCivil: string; // YYYY-MM-DD en la zona horaria IANA del observatorio
  timezone: string; // Zona horaria IANA explícita
  observatorioNombre: string;
  latitud: number;
  longitud: number;
  bortle: number;
  seeing: ValoracionSeeing;
  equipoUsado?: string; // Ej. "Newton 150/750 · Ocular 10 mm (75x)"
  notas: string;
}

export interface NuevoRegistroObservacion {
  astroId: string;
  nombreAstro: string;
  categoriaAstro: RegistroObservacion['categoriaAstro'];
  seeing: ValoracionSeeing;
  equipoUsado?: string;
  notas: string;
}

export interface ResumenCategoriaCuaderno {
  categoria: string;
  etiqueta: string;
  cantidad: number;
  porcentaje: number;
}

export interface EstadisticasCuaderno {
  totalRegistros: number;
  nochesRegistradas: number;
  seeingMedio: number | null;
  categoriaPrincipal: string | null;
  distribucionCategorias: ReadonlyArray<ResumenCategoriaCuaderno>;
  astrosUnicos: number;
}

export interface ResultadoImportacionCsv<TRegistro = RegistroObservacion> {
  validos: TRegistro[];
  duplicadosOmitidos: number;
  filasInvalidas: number;
  recortadosPorLimite: number;
  erroresDetalle: ReadonlyArray<string>;
}

export interface CopiaSeguridadObservatorio {
  version: 1;
  aplicacion: 'SkyProject';
  exportadoEnIso: string;
  favoritos: UbicacionFavorita[];
  registrosCuaderno: RegistroObservacion[];
  configuracionTelescopio: ConfiguracionTelescopio;
  perfilHorizonte?: PerfilHorizonteLocal;
  maletinOptico?: MaletinOpticoUsuario;
}

export interface ResultadoRestauracionBackup {
  ok: boolean;
  mensaje: string;
  favoritosImportados: number;
  registrosImportados: number;
  telescopioRestaurado: boolean;
}

export interface PasoStarHopping {
  idOrigen: string;
  nombreOrigen: string;
  raOrigenHoras: number;
  decOrigenDeg: number;
  magnitudOrigen: number;
  idDestino: string;
  nombreDestino: string;
  raDestinoHoras: number;
  decDestinoDeg: number;
  separacionAngularDeg: number;
}

export interface RutaStarHopping {
  objetivoId: string;
  objetivoNombre: string;
  estrellaGuiaNombre: string;
  pasos: ReadonlyArray<PasoStarHopping>;
  separacionTotalDeg: number;
}

export interface ConstelacionInteractivaMapa {
  id: string;
  nombre: string;
  codigoIAU: string;
  xEtiqueta: number;
  yEtiqueta: number;
  azimutCentroDeg: number;
  altitudCentroDeg: number;
  objetosMessierVisibles: ReadonlyArray<{ id: string; nombre: string; magnitud: number }>;
}

export interface SateliteCatalogoSSOT {
  id: string;
  nombre: string;
  codigoNorad: string;
  categoria: 'estacion_espacial' | 'telescopio' | 'satelite_brillante';
  altitudMediaKm: number;
  inclinacionDeg: number;
  periodoMinutos: number;
  magnitudBase: number;
  /** Época de referencia J2000 / nodo ascendente base para propagación orbital offline */
  raanReferenciaDeg: number;
  anomaliaMediaReferenciaDeg: number;
  epocaReferenciaMs: number;
}

export interface PuntoTrayectoriaSatelite {
  timestampMs: number;
  azimutDeg: number;
  altitudDeg: number;
  iluminadoPorSol: boolean;
}

export interface PasoVisibleSatelite {
  idPase: string;
  sateliteId: string;
  nombreSatelite: string;
  categoria: SateliteCatalogoSSOT['categoria'];
  inicioMs: number;
  culminacionMs: number;
  finMs: number;
  horaInicioTexto: string;
  horaCulminacionTexto: string;
  horaFinTexto: string;
  azimutInicioDeg: number;
  altitudMaximaDeg: number;
  azimutCulminacionDeg: number;
  azimutFinDeg: number;
  magnitudEstimada: number;
  puntosArco: ReadonlyArray<PuntoTrayectoriaSatelite>;
}

export type FaseSesionGuiada =
  | 'preparacion'
  | 'adaptacion_ocular'
  | 'observacion_objetivos'
  | 'cierre_cuaderno';

export interface ObjetivoSesionGuiada {
  id: string;
  nombre: string;
  categoria: 'planeta' | 'luna' | 'messier' | 'estrella';
  magnitud: number;
  altitudActualDeg: number;
  azimutActualDeg: number;
  horaCulminacionTexto: string;
  consejoOptico: string;
  observado: boolean;
}

export interface EstadoSesionGuiadaPersistido {
  claveDiaCivil: string;
  faseActiva: FaseSesionGuiada;
  checklistPreparacion: Record<string, boolean>;
  idsObjetivosObservados: string[];
  notasRapidasSesion: string;
}

export interface ContextoRegistroCuaderno {
  astroId?: string;
  nombreAstro?: string;
  equipoOptico?: string;
  notasIniciales?: string;
  /** Filtro de texto inicial opcional al abrir el cuaderno para revisar registros existentes. */
  filtroTextoInicial?: string;
}

export type FiltroEstadoMessier = 'todos' | 'pendientes' | 'observados';

export type CategoriaObjetoMessierMaraton =
  | 'galaxia'
  | 'nebulosa'
  | 'cumulo_abierto'
  | 'cumulo_globular'
  | 'otro';

export interface ProgresoConstelacionMessier {
  codigoIAU: string;
  nombreConstelacion: string;
  total: number;
  observados: number;
  porcentaje: number;
}

export interface ObjetivoMaratonMessier {
  id: string;
  nombre: string;
  codigoConstelacion: string;
  nombreConstelacion: string;
  tipo: string;
  categoriaTipo: CategoriaObjetoMessierMaraton;
  magnitud: number;
  observado: boolean;
  /** Altitud actual sobre el horizonte (o en la hora de referencia del día civil) en grados. */
  altitudDeg: number;
  /** Azimut en grados. */
  azimutDeg: number;
  /** Orden recomendado para observar (prioriza pendientes visibles y más altos/cercanos al ocaso). */
  prioridadMaraton: number;
}

export interface ResumenMaratonMessier {
  totalCatalogo: number;
  observados: number;
  pendientes: number;
  porcentajeGlobal: number;
  siguienteRecomendado: ObjetivoMaratonMessier | null;
  progresoPorConstelacion: ReadonlyArray<ProgresoConstelacionMessier>;
  objetivos: ReadonlyArray<ObjetivoMaratonMessier>;
}

export interface PuntoCurvaAltitud {
  /** Marca temporal UTC en milisegundos */
  instanteMs: number;
  /** Etiqueta formateada HH:mm en la zona horaria IANA del observatorio */
  horaLocalTexto: string;
  /** Altitud del astro en grados (-90 a +90) */
  altitudAstroDeg: number;
  /** Acimut del astro en grados [0, 360) */
  acimutAstroDeg?: number;
  /** Altura del perfil de horizonte local en el acimut del astro (grados [0, 75]) */
  altitudHorizonteGrados?: number;
  /** Altitud de la Luna en grados (-90 a +90) */
  altitudLunaDeg: number;
  /** Altitud del Sol en grados (-90 a +90) */
  altitudSolDeg: number;
  /** Indica si el instante pertenece a noche astronómica (Sol <= -18°) */
  esNocheAstronomica: boolean;
}

export interface VentanaOptimaAstro {
  inicioMs: number;
  finMs: number;
  horaInicioTexto: string;
  horaFinTexto: string;
  duracionMinutos: number;
  altitudMaximaDeg: number;
  horaPicoTexto: string;
  penalizacionLunar: 'nula' | 'baja' | 'moderada' | 'alta';
}

export interface DatosCurvaAltitudNocturna {
  claveDiaCivil: string;
  astroId: string;
  nombreAstro: string;
  puntos: PuntoCurvaAltitud[];
  ventanaOptima: VentanaOptimaAstro | null;
  crepusculos: {
    civilInicioMs: number | null;
    nauticoInicioMs: number | null;
    astronomicoInicioMs: number | null;
    astronomicoFinMs: number | null;
    nauticoFinMs: number | null;
    civilFinMs: number | null;
  };
  esCircumpolar: boolean;
  nuncaCulminaSobreHorizonte: boolean;
}

export type NivelRiesgoLunarPlan = 'bajo' | 'moderado' | 'alto';

export interface ResumenVentanaPlanObjetivo {
  id: string;
  nombre: string;
  tipoEtiqueta: string;
  /** Hora local IANA en formato HH:mm, o null si no alcanza la altitud mínima observable */
  horaInicioOptima: string | null;
  horaFinOptima: string | null;
  horaCulminacion: string;
  altitudMaximaGrados: number;
  riesgoLunar: NivelRiesgoLunarPlan;
  /** Porcentaje relativo (0–100) dentro del rango nocturno 18:00–08:00 para la barra visual */
  inicioBarraPct: number | null;
  anchoBarraPct: number | null;
  /** Instantes UTC exactos (ms) de la ventana óptima si existe */
  ventanaInicioMs?: number | null;
  ventanaFinMs?: number | null;
}

export type ModoComparacionPlan = 'dos_noches' | 'dos_observatorios';

export interface EscenarioComparacionInput {
  id: 'A' | 'B';
  etiqueta: string;
  /** Clave de día civil YYYY-MM-DD en la zona horaria IANA del escenario */
  claveDiaCivil: string;
  latitud: number;
  longitud: number;
  zonaHorariaIana: string;
  altitudMetros?: number;
  escalaBortle?: EscalaBortle;
  perfilHorizonte?: PerfilHorizonteLocal;
}

export interface ResumenObjetivoComparado {
  id: string;
  nombre: string;
  altitudMaximaA: number;
  altitudMaximaB: number;
  /** Diferencia de altitud máxima (B - A) en grados */
  deltaAltitudGrados: number;
  ventanaOptimaA: string | null;
  ventanaOptimaB: string | null;
  riesgoLunarA: NivelRiesgoLunarPlan;
  riesgoLunarB: NivelRiesgoLunarPlan;
  inicioBarraPctA: number | null;
  anchoBarraPctA: number | null;
  inicioBarraPctB: number | null;
  anchoBarraPctB: number | null;
  ganador: 'A' | 'B' | 'empate';
}

export interface ResumenEscenarioPlan {
  id: 'A' | 'B';
  etiqueta: string;
  claveDiaCivil: string;
  zonaHorariaIana: string;
  iluminacionLunarPct: number;
  objetivosConVentanaOptima: number;
  totalObjetivos: number;
  altitudMediaMaximaGrados: number;
  /** Puntuación compuesta 0–100 para comparación rápida entre noches/lugares */
  puntuacionPlan: number;
  /** Aviso explícito cuando no hay pronóstico meteorológico fiable en la ventana local de 48h */
  notaMeteorologia: string | null;
}

export interface ResultadoComparacionNoches {
  modo: ModoComparacionPlan;
  escenarioA: ResumenEscenarioPlan;
  escenarioB: ResumenEscenarioPlan;
  objetivos: ResumenObjetivoComparado[];
  recomendado: 'A' | 'B' | 'empate';
  motivoRecomendacion: string;
}

export type CategoriaEfemeride =
  | 'eclipse_lunar'
  | 'eclipse_solar'
  | 'oposicion'
  | 'elongacion'
  | 'fase_lunar'
  | 'apside_lunar'
  | 'estacion'
  | 'lluvia_meteoros';

export type EstadoVisibilidadLocal =
  | 'optima'
  | 'parcial_horizonte'
  | 'no_visible';

export type TipoEclipse =
  | 'lunar_total'
  | 'lunar_parcial'
  | 'lunar_penumbral'
  | 'solar_total'
  | 'solar_anular'
  | 'solar_hibrido'
  | 'solar_parcial';

export type FaseContactoEclipse =
  | 'P1'
  | 'U1'
  | 'U2'
  | 'MAX'
  | 'U3'
  | 'U4'
  | 'P4'
  | 'C1'
  | 'C2'
  | 'C3'
  | 'C4';

export interface ContactoEclipse {
  codigo: FaseContactoEclipse;
  etiqueta: string;
  instanteIsoUtc: string;
  horaLocalTexto: string;
  altitudDeg: number;
}

export interface DetalleEclipseEfemeride {
  tipo: TipoEclipse;
  magnitud: number;
  oscurecimientoPct: number;
  duracionTotalMin: number;
  duracionFaseMaximaMin: number | null;
  instanteInicioIsoUtc: string;
  instanteMaximoIsoUtc: string;
  instanteFinIsoUtc: string;
  /** Separación mínima angular relativa normalizada al radio del disco principal para fidelidad visual del simulador */
  separacionMinimaNorm: number;
  /** Radio relativo de sombra (umbra para lunar; disco lunar / solar para solar) */
  radioOcultadorNorm: number;
  /** Radio relativo de penumbra (solo eclipses lunares; 0 en solares) */
  radioPenumbraNorm: number;
  /** Lista ordenada cronológicamente de contactos reales disponibles */
  contactos: ReadonlyArray<ContactoEclipse>;
  /** Nota breve de seguridad ocular (obligatoria en eclipses solares) */
  notaSeguridad: string;
}

export interface EfemerideAnual {
  id: string;
  categoria: CategoriaEfemeride;
  titulo: string;
  subtitulo: string;
  /** Fecha civil YYYY-MM-DD en la zona horaria IANA del observatorio */
  claveDiaCivil: string;
  /** Clave mensual YYYY-MM en la zona horaria IANA del observatorio */
  claveMes: string;
  instanteInicioIsoUtc: string;
  instantePicoIsoUtc: string;
  instanteFinIsoUtc: string;
  /** Rango legible en zona IANA (ej. "02:14–05:48 CET") */
  horarioLocalTexto: string;
  /** Métrica principal compacta para tabla/tarjeta (ej. "Mag 1.36", "Elong. 46.8°", "THZ 100 · Luna 12%") */
  metricaResumen: string;
  /** ID del astro en el catálogo de SkyProject si aplica para seleccionarlo en la Bóveda */
  astroIdBoveda: string | null;
  visibilidadLocal: EstadoVisibilidadLocal;
  altitudPicoDeg: number | null;
  resumenVisibilidad: string;
  descripcionDetalle: string;
  eclipse?: DetalleEclipseEfemeride;
}

export interface ParametrosEfemeridesAnuales {
  /** Fecha civil inicial YYYY-MM-DD (por defecto hoy en la zona del observatorio) */
  claveDiaCivilInicio: string;
  latitud: number;
  longitud: number;
  elevacionMetros?: number;
  zonaHorariaIana: string;
  /** Número de meses hacia adelante (por defecto 12, acotado entre 1 y 18) */
  mesesVentana?: number;
}

export interface HitoProximoResumen {
  efemeride: EfemerideAnual;
  /** Diferencia en días civiles IANA respecto a hoy (0 = hoy, 1 = mañana) */
  diasHastaHito: number;
  /** Etiqueta compacta en español: "Hoy", "Mañana" o "En N días" */
  etiquetaCuentaAtras: string;
  /** true si es un eclipse que puede abrirse en SimuladorEclipses */
  esSimulable: boolean;
}

export interface ResumenProximosHitos {
  claveDiaCivilReferencia: string;
  hitos: ReadonlyArray<HitoProximoResumen>;
  totalEclipsesVisiblesProximos: number;
}

export type FaseInstantaneaEclipse =
  | 'fuera'
  | 'penumbral_inicio'
  | 'parcial_inicio'
  | 'totalidad'
  | 'anularidad'
  | 'parcial_fin'
  | 'penumbral_fin';

export interface EstadoSimulacionEclipse {
  progresoNorm: number;
  instanteIsoUtc: string;
  fechaHoraLocalTexto: string;
  desfaseRespectoMaxMin: number;
  /** Coordenadas relativas normalizadas (eje X horizontal, eje Y vertical respecto al centro del disco principal = 0,0) */
  desplazamientoXNorm: number;
  desplazamientoYNorm: number;
  radioOcultadorNorm: number;
  radioPenumbraNorm: number;
  fraccionOscurecida: number;
  magnitudInstantanea: number;
  faseActiva: FaseInstantaneaEclipse;
  etiquetaFase: string;
  altitudDeg: number;
  azimutDeg: number;
  visibleEnObservador: boolean;
}

export type CategoriaSensorAstrofoto =
  | 'full_frame'
  | 'apsc'
  | 'micro_4_3'
  | 'astro_cmos'
  | 'movil';

export type ModoSeguimientoAstrofoto =
  | 'tripode_sin_seguimiento'
  | 'montura_ecuatorial';

export type FactorToleranciaNPF = 1 | 2;

export type EvaluacionMuestreoSeeing =
  | 'submuestreado'
  | 'optimo'
  | 'sobremuestreado';

export interface SensorAstrofotoPreset {
  id: string;
  nombre: string;
  categoria: CategoriaSensorAstrofoto;
  anchoMm: number;
  altoMm: number;
  resolucionX: number;
  resolucionY: number;
  /** Tamaño de píxel en micrómetros (µm) */
  tamanoPixelUm: number;
  /** Factor de recorte respecto a Full Frame (36×24 mm) */
  factorRecorte: number;
  esMonocromo: boolean;
  bitsProfundidad: 12 | 14 | 16;
  descripcionCorta: string;
}

export interface ConfiguracionOpticaAstrofoto {
  id: string;
  etiqueta: string;
  sensorId: string;
  tuboId: string;
  distanciaFocalMm: number;
  aperturaMm: number;
  /** Multiplicador focal: < 1 reductor (ej. 0.8), 1 nativo, > 1 Barlow (ej. 2.0) */
  factorFocal: number;
  /** Número f efectivo cuando se usa objetivo/móvil o tubo */
  numeroFManual?: number;
}

export interface ParametrosMosaicoAstrofoto {
  panelesX: 1 | 2 | 3;
  panelesY: 1 | 2 | 3;
  /** Porcentaje de solapamiento entre paneles contiguos (0–50) */
  solapamientoPct: number;
  /** Rotación de la cámara / ángulo de posición en grados (0–360) */
  rotacionGrados: number;
}

export interface PanelMosaicoRect {
  idPanel: string;
  fila: number;
  columna: number;
  /** Desplazamiento angular del centro del panel respecto al centro del mosaico (grados) */
  desplazamientoXDeg: number;
  desplazamientoYDeg: number;
  anchoDeg: number;
  altoDeg: number;
}

export interface ResultadoCalculoAstrofoto {
  distanciaFocalEfectivaMm: number;
  relacionFocal: number;
  fovPanelAnchoDeg: number;
  fovPanelAltoDeg: number;
  fovPanelAnchoArcmin: number;
  fovPanelAltoArcmin: number;
  fovTotalAnchoDeg: number;
  fovTotalAltoDeg: number;
  escalaPlacaArcsecPx: number;
  resolucionDawesArcsec: number;
  evaluacionMuestreo: EvaluacionMuestreoSeeing;
  exposicionNpfSeg: number;
  exposicionRegla500Seg: number;
  cercaPoloCeleste: boolean;
  paneles: ReadonlyArray<PanelMosaicoRect>;
}

export type EstadoViabilidadHorizonteAstrofoto =
  | 'despejado'
  | 'parcial_horizonte'
  | 'bloqueado_horizonte'
  | 'sin_ventana';

export interface ResumenObstruccionAstrofoto {
  readonly estado: EstadoViabilidadHorizonteAstrofoto;
  readonly firmaPerfilHorizonte: string;
  readonly altitudHorizonteCulminacionGrados: number;
  readonly minutosPerdidosPorHorizonte: number;
  readonly minutosUtilesEfectivos: number;
  readonly minutosPorPanelEfectivos: number;
  readonly avisoCobertura: string | null;
}

export interface PlanIntegracionAstrofoto {
  modoSeguimiento: ModoSeguimientoAstrofoto;
  altitudMinimaDeg: 20 | 30;
  ventanaUtilMinutos: number;
  ventanaInicioLocalTexto: string | null;
  ventanaFinLocalTexto: string | null;
  subexposicionSeg: number;
  tomasLightPorPanel: number;
  tomasLightTotales: number;
  tomasDark: number;
  tomasFlat: number;
  tomasBias: number;
  integracionTotalMinutos: number;
  espacioEstimadoMb: number;
  notaCielo: string;
  resumenHorizonte?: ResumenObstruccionAstrofoto;
}

/** Estado compartido SSOT en ObservatoryContext para proyectar el encuadre sobre SkyMap */
export interface ConfiguracionEncuadreBoveda {
  activa: boolean;
  astroId: string | null;
  nombreObjetivo: string;
  etiquetaOptica: string;
  fovPanelAnchoDeg: number;
  fovPanelAltoDeg: number;
  panelesX: 1 | 2 | 3;
  panelesY: 1 | 2 | 3;
  solapamientoPct: number;
  rotacionGrados: number;
}

export interface CajaEtiquetaLienzo {
  id: string;
  texto: string;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  prioridad: number;
  alineacion: CanvasTextAlign;
  lineaBase: CanvasTextBaseline;
  colorTexto: string;
  colorHalo: string;
  fuente: string;
}

export interface PuntoMedicionAngular {
  /** Coordenadas horizontales celestes en grados */
  altitudDeg: number;
  azimutDeg: number;
  /** Etiqueta opcional si el punto coincide con un astro */
  etiqueta?: string;
}

export interface EstadoReglaAngularBoveda {
  activa: boolean;
  origen: PuntoMedicionAngular | null;
  destino: PuntoMedicionAngular | null;
}

export interface ResultadoMedicionAngular {
  separacionGrados: number;
  separacionArcmin: number;
  anguloPosicionDeg: number;
}

export interface OpcionesIconoObservador {
  /** true cuando se usa modo 2D/cenital o AR activo y aporta referencia espacial */
  visibleEnContexto: boolean;
  /** Nivel de zoom actual (1.0–5.0) para atenuar u ocultar al acercar */
  zoom: number;
  /** true si existe un astro seleccionado o la regla angular está activa */
  hayInteraccionActiva: boolean;
}

export type EscalaOrrery = 'comprimida' | 'proporcional';

export type VelocidadOrreryDiasSeg = 1 | 7 | 30 | 180;

export interface EstadoCamaraOrrery {
  /** Rotación azimutal en radianes alrededor del eje eclíptico */
  rotacionZRad: number;
  /** Inclinación polar en radianes (0 = vista cenital, PI/2 = plano eclíptico) */
  inclinacionRad: number;
  /** Nivel de zoom interactivo (0.55–4.0) */
  zoom: number;
  /** Desplazamiento del punto de interés respecto al Sol (unidades de escena) */
  objetivoX: number;
  objetivoY: number;
  objetivoZ: number;
}

export interface CuerpoOrreryEstado {
  id: string;
  nombre: string;
  /** Coordenadas heliocéntricas eclípticas en UA (J2000 / fecha) */
  xUa: number;
  yUa: number;
  zUa: number;
  distanciaSolUa: number;
  distanciaTierraUa: number;
  /** Magnitud visual aparente vista desde la Tierra (null para Sol/Tierra) */
  magnitudAparente: number | null;
  /** Fracción iluminada 0..1 (null para Sol/Tierra) */
  faseIluminada: number | null;
  /** Radio visual de referencia en la escena */
  radioVisualPx: number;
  colorBaseOscuro: string;
  colorBaseClaro: string;
  colorBaseRojo: string;
}

export interface TrayectoriaOrbitalOrrery {
  id: string;
  puntosUa: ReadonlyArray<{ x: number; y: number; z: number }>;
}

export interface ResumenAlineacionOrrery {
  planetaId: string;
  etiqueta: 'oposicion' | 'conjuncion' | 'cuadratura' | 'ninguna';
  elongacionDeg: number;
}

export interface SegmentoOrbitaProfundidad {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Profundidad normalizada [0 = fondo lejano, 1 = primer plano] */
  profundidadNorm: number;
  /** Opacidad calculada en función de profundidad Z */
  opacidad: number;
}

export interface GeometriaLeaderLineOrrery {
  /** Centro proyectado del planeta seleccionado */
  origenX: number;
  origenY: number;
  /** Punto de quiebre diagonal */
  codoX: number;
  codoY: number;
  /** Extremo horizontal donde ancla la etiqueta/telemetría */
  anclaX: number;
  anclaY: number;
  alineacion: 'left' | 'right';
}

export type TipoObjetoNgcIc =
  | 'galaxia'
  | 'nebulosa_emision'
  | 'nebulosa_planetaria'
  | 'nebulosa_reflexion'
  | 'remanente_supernova'
  | 'cumulo_abierto'
  | 'cumulo_globular'
  | 'nebulosa_oscura';

export interface ObjetoNgcIcCurado {
  id: string; // ej. "NGC2237", "IC434", "NGC7293"
  designacion: string; // ej. "NGC 2237"
  nombreComun: string; // ej. "Nebulosa de la Roseta"
  caldwell?: string; // ej. "C49"
  tipo: TipoObjetoNgcIc;
  constelacion: string; // Código IAU 3 letras
  raHoras: number;
  decGrados: number;
  magnitud: number;
  tamanoArcmin: string; // ej. "80' × 60'"
  equipoSugerido: 'prismaticos' | 'telescopio_pequeno' | 'telescopio_medio' | 'astrofoto';
  notaObservacion: string;
}

export type FiltroEstadoCatalogoNgcIc = 'todos' | 'pendientes' | 'observados';

export type FiltroPrefijoNgcIc = 'todos' | 'NGC' | 'IC';

export interface ResumenPrefijoNgcIc {
  observados: number;
  total: number;
  porcentaje: number; // entero acotado 0..100
}

export interface ResumenConstelacionNgcIc {
  constelacion: string;
  observados: number;
  total: number;
  porcentaje: number; // entero acotado 0..100
}

export interface ResumenTipoNgcIc {
  tipo: TipoObjetoNgcIc;
  etiqueta: string;
  observados: number;
  total: number;
  porcentaje: number; // entero acotado 0..100
}

export interface ResumenProgresoNgcIc {
  claveDiaCivil: string;
  totalCatalogo: number;
  observadosTotal: number;
  pendientesTotal: number;
  porcentajeTotal: number; // entero acotado 0..100
  idsObservados: ReadonlyArray<string>; // IDs normalizados SSOT (ej. "NGC 7000", "IC 434")
  porPrefijo: {
    ngc: ResumenPrefijoNgcIc;
    ic: ResumenPrefijoNgcIc;
  };
  porTipo: ReadonlyArray<ResumenTipoNgcIc>;
  porConstelacion: ReadonlyArray<ResumenConstelacionNgcIc>;
}

export interface ParametrosFiltroNgcIc {
  estado?: FiltroEstadoCatalogoNgcIc;
  prefijo?: FiltroPrefijoNgcIc;
  constelacion?: string; // '' o 'todas' para no filtrar
  textoBusqueda?: string;
}

export type PerfilSesionAuto =
  | 'visual_principiante'
  | 'cielo_profundo'
  | 'astrofoto_banda_estrecha';

export interface ParametrosOptimizadorSesion {
  claveDiaCivil: string;
  latitud: number;
  longitud: number;
  zonaHorariaIana: string;
  bortle: number;
  duracionMinutos: number; // 60..360
  altitudMinimaDeg: number; // por defecto 25
  perfil: PerfilSesionAuto;
  maxObjetivos: number; // 3..12
  incluirNgcIc: boolean;
  perfilHorizonte?: PerfilHorizonteLocal;
}

export interface ObjetivoSecuenciaOptimizada {
  orden: number;
  id: string;
  nombre: string;
  catalogo: 'messier' | 'ngc_ic';
  horaInicioLocal: string; // HH:mm en zona IANA
  horaFinLocal: string; // HH:mm en zona IANA
  inicioMs?: number; // Instante UTC exacto (ms) de inicio de la franja
  finMs?: number; // Instante UTC exacto (ms) de fin de la franja
  minutosAsignados: number;
  altitudMediaDeg: number;
  separacionLunarDeg: number;
  puntuacion: number; // 0..100
  razonSeleccion: string;
}

export interface ResultadoOptimizacionSesion {
  claveDiaCivil: string;
  zonaHorariaIana: string;
  inicioVentanaLocal: string;
  finVentanaLocal: string;
  objetivos: ObjetivoSecuenciaOptimizada[];
  aviso: string | null;
}

export type NombreLunaGalileana = 'Io' | 'Europa' | 'Ganímedes' | 'Calisto';

export type EstadoVisualLunaJupiter =
  | 'visible'
  | 'transito_disco'
  | 'ocultacion_detras'
  | 'eclipse_sombra';

export interface EstadoLunaGalileana {
  nombre: NombreLunaGalileana;
  /** Coordenadas proyectadas en radios jovianos respecto al centro del disco (+X = Este/Oeste celestial) */
  xRadios: number;
  yRadios: number;
  /** Posición Z en radios jovianos (> 0 delante hacia la Tierra, < 0 detrás) */
  zRadios: number;
  estado: EstadoVisualLunaJupiter;
  enTransito: boolean;
  /** Ángulo aproximado de elongación visible */
  distanciaAparenteRadios: number;
}

export interface SnapshotJupiterSaturno {
  instanteIsoUtc: string;
  horaLocalTexto: string;
  jupiter: {
    lunas: ReadonlyArray<EstadoLunaGalileana>;
    /** Longitud estimada del meridiano central Sistema II (0..360°) para orientación de la Gran Mancha Roja */
    meridianoCentralSysIIDeg: number;
    granManchaRojaVisible: boolean;
    diametroAngularArcsec: number;
  };
  saturno: {
    /** Ángulo de apertura/inclinación de los anillos visto desde la Tierra (-27°..+27°) */
    inclinacionAnillosDeg: number;
    hemisferioVisible: 'norte' | 'sur' | 'canto';
    diametroAngularArcsec: number;
    /** Proporción visual del semieje menor respecto al mayor (|sin(inclinacion)|) */
    razonAspectoAnillo: number;
  };
}

export interface EventoGalileanoDia {
  id: string;
  luna: NombreLunaGalileana;
  tipo: 'inicio_transito' | 'fin_transito' | 'inicio_ocultacion' | 'fin_ocultacion';
  instanteIsoUtc: string;
  horaLocalTexto: string;
  descripcion: string;
}

export type TipoFuenteNubesVentana = 'open_meteo_48h' | 'solo_astronomica';

export type NivelRecomendacionVentana =
  | 'optima'
  | 'favorable'
  | 'aceptable'
  | 'limitada';

export interface MuestraNubosidadExterna {
  instanteIso: string;
  nubosidadPorcentaje: number;
}

export interface ParametrosAnalisisVentanaOptima {
  claveDiaCivilInicio: string; // YYYY-MM-DD en zonaHorariaIANA
  diasHorizonte?: number; // por defecto 7, acotado en [1, 14]
  latitud: number;
  longitud: number;
  zonaHorariaIANA: string;
  escalaBortle: number;
  horariosNubosidad48h?: ReadonlyArray<MuestraNubosidadExterna>;
  objetivosIds?: ReadonlyArray<string>; // opcional: IDs del Planificador si existen
  umbralPuntuacionAlerta?: number; // por defecto 65
  perfilHorizonte?: PerfilHorizonteLocal;
}

export interface CandidatoVentanaNocturna {
  claveDiaCivil: string;
  inicioIso: string;
  finIso: string;
  duracionMinutos: number;
  puntuacionTotal: number; // entero acotado 0..100
  puntuacionAstronomica: number; // entero acotado 0..100 (sin nubes)
  nivel: NivelRecomendacionVentana;
  iluminacionLunarPorcentaje: number; // 0..100
  lunaBajoHorizontePorcentaje: number; // 0..100
  fuenteNubes: TipoFuenteNubesVentana;
  nubosidadMediaPorcentaje: number | null; // null cuando fuenteNubes === 'solo_astronomica'
  factorLimitanteTexto: string;
  esMejorVentana: boolean;
}

export interface ResumenVentanasOptimas {
  claveDiaCivilBase: string;
  zonaHorariaIANA: string;
  diasEvaluados: number;
  mejorVentana: CandidatoVentanaNocturna | null;
  ventanas: ReadonlyArray<CandidatoVentanaNocturna>;
  alertaRecomendada: boolean;
  motivoSinAlerta: string | null;
  tienePrevisionNubes: boolean;
}

export type IdPresetHorizonte =
  | 'despejado'
  | 'campo_abierto'
  | 'urbano_balcon'
  | 'azotea_edificios'
  | 'montana_valle'
  | 'personalizado';

export interface PuntoHorizonteLocal {
  acimutGrados: number; // [0, 360)
  altitudGrados: number; // acotado en [0, 75]
}

export interface PerfilHorizonteLocal {
  idPreset: IdPresetHorizonte;
  puntos: ReadonlyArray<PuntoHorizonteLocal>; // ordenados ascendentemente por acimutGrados
}

export interface PresetHorizonteLocal {
  id: Exclude<IdPresetHorizonte, 'personalizado'>;
  nombre: string;
  descripcion: string;
  puntos: ReadonlyArray<PuntoHorizonteLocal>;
}

export interface EvaluacionOcultacionHorizonte {
  acimutGrados: number;
  altitudAstroGrados: number;
  altitudHorizonteGrados: number;
  margenGrados: number; // altitudAstroGrados - altitudHorizonteGrados
  oculto: boolean; // altitudAstroGrados < altitudHorizonteGrados
}

export interface ResumenPerfilHorizonte {
  esDespejado: boolean;
  firma: string; // clave determinista para invalidación de cachés LRU
  altitudMinimaGrados: number;
  altitudMaximaGrados: number;
  altitudMediaGrados: number;
  porcentajeCieloObstruido: number; // 0..100 ponderado por ángulo sólido
}

export type TipoElementoMaletinOptico =
  | 'telescopio'
  | 'ocular'
  | 'barlow'
  | 'camara';

export interface TelescopioMaletin {
  id: string;
  nombre: string;
  aperturaMm: number; // rango validado [20, 1000]
  focalMm: number; // rango validado [100, 10000]
  idPresetOrigen?: string;
  notas?: string;
}

export interface OcularMaletin {
  id: string;
  nombre: string;
  focalMm: number; // rango validado [1, 100]
  campoAparenteGrados: number; // rango validado [20, 120]
  barriletePulgadas?: 1.25 | 2;
  idPresetOrigen?: string;
  notas?: string;
}

export interface BarlowMaletin {
  id: string;
  nombre: string;
  factor: number; // rango validado [1.1, 5]
  notas?: string;
}

export interface CamaraMaletin {
  id: string;
  nombre: string;
  anchoSensorMm: number; // rango validado [1, 80]
  altoSensorMm: number; // rango validado [1, 80]
  tamanoPixelUm: number; // rango validado [0.5, 25]
  idSensorOrigen?: string;
  notas?: string;
}

export interface MaletinOpticoUsuario {
  version: 1;
  telescopios: ReadonlyArray<TelescopioMaletin>;
  oculares: ReadonlyArray<OcularMaletin>;
  barlows: ReadonlyArray<BarlowMaletin>;
  camaras: ReadonlyArray<CamaraMaletin>;
  telescopioActivoId: string | null;
  ocularAId: string | null;
  ocularBId: string | null;
  barlowActivoId: string | null;
  camaraActivaId: string | null;
  actualizadoIso: string;
}

export interface ResultadoValidacionElementoMaletin {
  valido: boolean;
  errores: ReadonlyArray<string>;
}

export interface ResumenTrenOpticoActivo {
  telescopio: TelescopioMaletin | null;
  ocularA: OcularMaletin | null;
  ocularB: OcularMaletin | null;
  barlow: BarlowMaletin | null;
  camara: CamaraMaletin | null;
  focalEfectivaMm: number | null;
  relacionFocalEfectiva: number | null;
  etiquetaVisualCuaderno: string | null;
  etiquetaAstrofotoCuaderno: string | null;
}

export type DensidadBoveda = 'limpia' | 'estandar' | 'completa';

export interface PerfilLodBoveda {
  readonly densidad: DensidadBoveda;
  readonly zoomActual: number;
  readonly magnitudLimiteEstrellas: number;
  readonly mostrarMicroCampoFondo: boolean;
  readonly mostrarAnillosCenitales: boolean;
  readonly mostrarGraduacionFinaAzimutal: boolean;
  readonly opacidadConstelaciones: number; // [0, 1]
  readonly opacidadEtiquetasEstrellas: number; // [0, 1]
  readonly opacidadEtiquetasConstelaciones: number; // [0, 1]
  readonly maxEtiquetasEstrellas: number;
  readonly maxEtiquetasMessier: number;
  readonly maxEtiquetasConstelaciones: number;
  readonly escalaDetalleMessier: number; // [0.6, 1.3]
}

export interface EstrellaMicroFondo {
  readonly raHoras: number; // [0, 24)
  readonly decGrados: number; // [-90, 90]
  readonly magnitudAparente: number; // [4.2, 6.2]
  readonly indiceColorBV: number; // [-0.3, 1.8]
}

export type TipoMorfologiaDso =
  | 'galaxia'
  | 'nebulosa'
  | 'cumulo_abierto'
  | 'cumulo_globular'
  | 'generico';

export interface ParametrosMorfologiaDso {
  readonly tipo: TipoMorfologiaDso;
  readonly radioPx: number;
  readonly anguloPosicionRad: number;
  readonly elipticidad: number; // [0.35, 1.0]
  readonly opacidad: number; // [0, 1]
}

export interface FactoresVisibilidadSolarBoveda {
  /** 1 en noche astronómica (Sol <= -18°), degradado progresivo hasta 0 en pleno día (Sol >= 0°). */
  readonly factorCieloProfundo: number;
  /** 1 en noche/crepúsculo oscuro, degradado progresivo hasta 0 en día brillante. */
  readonly factorEstrellasDebiles: number;
  /** 1 en noche cerrada, degradado para halos/difracción durante el día. */
  readonly factorHalosEstelares: number;
  /** Indica si la bóveda se encuentra en cielo diurno (Sol > 0°). */
  readonly esDia: boolean;
}

export interface DimensionesBufferBoveda {
  readonly anchoCss: number;
  readonly altoCss: number;
  readonly dprEfectivo: number;
  readonly anchoFisico: number;
  readonly altoFisico: number;
}

export type FaseLuminosidadCieloBoveda =
  | 'diurno'
  | 'crepusculo_civil'
  | 'crepusculo_nautico'
  | 'crepusculo_astronomico'
  | 'noche_astronomica';

export interface EstadoNelmEfectivaBoveda {
  readonly faseLuminosidad: FaseLuminosidadCieloBoveda;
  readonly nelmNocturnaReferencia: number;
  readonly nelmEfectivaActual: number | null; // null en día pleno para evitar lectura engañosa
  readonly etiquetaPrincipal: string;
  readonly subetiquetaReferencia: string;
  readonly esDiurno: boolean;
}

export interface ConfiguracionGuiasCelestesBoveda {
  readonly mostrarMeridianoLocal: boolean;
  readonly mostrarEcuadorCeleste: boolean;
  readonly mostrarEcliptica: boolean;
}

export type ModoReticulaVisualBoveda =
  | 'ninguna'
  | 'telrad'
  | 'ocular_maletin'
  | 'ambas';

export interface PuntoHorizontalGuia {
  readonly azimut: number;
  readonly altitud: number;
}

export interface SegmentoGuiaCeleste {
  readonly tipo: 'meridiano' | 'ecuador' | 'ecliptica';
  readonly puntos: readonly PuntoHorizontalGuia[];
  readonly sobreHorizonteLocal: boolean;
}

export interface DatosReticulaOpticaBoveda {
  readonly modo: ModoReticulaVisualBoveda;
  readonly objetivoId: string | null;
  readonly centroAzimut: number;
  readonly centroAltitud: number;
  readonly diametrosTelradGrados: readonly [0.5, 2.0, 4.0];
  readonly campoOcularGrados: number | null;
  readonly aumentoOcular: number | null;
  readonly pupilaSalidaMm: number | null;
  readonly etiquetaOcular: string | null;
}

export type ModoImpresionHojaCampo = 'tinta_ahorro' | 'fiel_tema';

export type EstadoVisibilidadHojaCampo =
  | 'optima'
  | 'parcial_horizonte'
  | 'baja_altitud'
  | 'oculta_horizonte';

export interface OpcionesHojaCampo {
  readonly incluirMiniCurvas: boolean;
  readonly incluirStarHopping: boolean;
  readonly incluirResumenEquipo: boolean;
  readonly filasManuscritasExtra: 0 | 4 | 8;
  readonly modoImpresion: ModoImpresionHojaCampo;
}

export interface PuntoMiniCurvaHojaCampo {
  readonly progreso: number; // [0, 1] a lo largo de la ventana nocturna
  readonly altitudAstroGrados: number; // [-90, 90]
  readonly altitudHorizonteGrados: number; // [0, 75]
}

export interface RecomendacionOcularHojaCampo {
  readonly idOcular: string;
  readonly nombreOcular: string;
  readonly focalOcularMm: number;
  readonly factorBarlow: number | null;
  readonly aumentos: number;
  readonly pupilaSalidaMm: number;
  readonly campoRealGrados: number;
  readonly etiquetaCorta: string;
  readonly motivo: string;
}

export interface FilaObjetivoHojaCampo {
  readonly orden: number;
  readonly id: string;
  readonly nombre: string;
  readonly categoriaEtiqueta: string;
  readonly constelacion: string | null;
  readonly magnitud: number | null;
  readonly ejeMayorArcmin: number | null;
  readonly ventanaInicioHora: string | null;
  readonly ventanaFinHora: string | null;
  readonly ventanaInicioMs?: number | null;
  readonly ventanaFinMs?: number | null;
  readonly horaCulminacion: string | null;
  readonly altitudMaximaGrados: number;
  readonly altitudHorizonteEnCulminacionGrados: number;
  readonly estadoVisibilidad: EstadoVisibilidadHojaCampo;
  readonly riesgoLunarEtiqueta: string;
  readonly recomendacionOcular: RecomendacionOcularHojaCampo | null;
  readonly resumenStarHopping: string | null;
  readonly miniCurva: ReadonlyArray<PuntoMiniCurvaHojaCampo>;
  readonly notas: string | null;
}

export interface ResumenEntornoHojaCampo {
  readonly nombreObservatorio: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly zonaHorariaIana: string;
  readonly claveDiaCivil: string;
  readonly escalaBortle: number;
  readonly nelmEstimada: number;
  readonly iluminacionLunarPorcentaje: number;
  readonly crepusculoAstronomicoInicio: string | null;
  readonly crepusculoAstronomicoFin: string | null;
  readonly horizonteEsDespejado: boolean;
  readonly horizonteResumenTexto: string;
  readonly firmaPerfilHorizonte: string;
  readonly resumenEquipoActivo: string | null;
}

export interface DocumentoHojaCampo {
  readonly marcaVisible: string;
  readonly entorno: ResumenEntornoHojaCampo;
  readonly objetivos: ReadonlyArray<FilaObjetivoHojaCampo>;
  readonly totalObjetivosOcultosHorizonte: number;
  readonly filasManuscritasExtra: 0 | 4 | 8;
  readonly generadoClaveDiaCivil: string;
}

export type CatalogoObservabilidad = 'messier' | 'ngc_ic';

export type ModoEquipoObservabilidad = 'telescopio_maletin' | 'simple_vista';

export type EstadoObservabilidadReal =
  | 'facil'
  | 'moderada'
  | 'reto_cielo_equipo'
  | 'parcial_horizonte'
  | 'oculta_horizonte'
  | 'no_alcanza_horizonte'
  | 'sin_datos';

export type FiltroObservabilidadCatalogo =
  | 'todos'
  | 'observables_noche'
  | 'facil_o_moderada'
  | 'bloqueados_horizonte'
  | 'reto_apertura';

export interface ContextoObservabilidadReal {
  readonly claveDiaCivil: string;
  readonly zonaHorariaIana: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly escalaBortle: number;
  readonly nelmEstimada: number;
  readonly iluminacionLunarPorcentaje: number;
  readonly aperturaMm: number | null; // null => evaluación a simple vista (7 mm)
  readonly nombreEquipoActivo: string | null;
  readonly firmaPerfilHorizonte: string;
  readonly horizonteEsDespejado: boolean;
}

export interface EvaluacionObservabilidadObjeto {
  readonly id: string;
  readonly catalogo: CatalogoObservabilidad;
  readonly estado: EstadoObservabilidadReal;
  readonly etiquetaCorta: string;
  readonly motivoPrincipal: string;
  readonly observableEstaNoche: boolean;
  readonly altitudMaximaGrados: number;
  readonly altitudHorizonteEnCulminacionGrados: number;
  readonly horaCulminacion: string | null;
  readonly ventanaInicioHora: string | null;
  readonly ventanaFinHora: string | null;
  readonly magnitudAparente: number | null;
  readonly magnitudLimiteEstimada: number;
  readonly margenMagnitud: number | null; // positivo => holgura estimada
  readonly penalizacionExtensionMag: number; // >= 0 para objetos extensos
  readonly riesgoLunarEtiqueta: string;
}

export interface ResumenObservabilidadCatalogo {
  readonly catalogo: CatalogoObservabilidad;
  readonly contexto: ContextoObservabilidadReal;
  readonly modoEquipo: ModoEquipoObservabilidad;
  readonly magnitudLimiteBase: number;
  readonly totalCatalogo: number;
  readonly totalObservablesNoche: number;
  readonly totalFacilOModerada: number;
  readonly totalRetoApertura: number;
  readonly totalParcialHorizonte: number;
  readonly totalBloqueadosHorizonte: number;
  readonly totalNoAlcanzaHorizonte: number;
  readonly evaluacionesPorId: Readonly<Record<string, EvaluacionObservabilidadObjeto>>;
}

export interface OpcionesSeleccionLoteExplorar {
  readonly maximoObjetivos?: number;
  readonly soloObservablesHoy?: boolean;
}

export interface ResultadoEnvioPuentePlan {
  readonly anadidos: number;
  readonly omitidosDuplicados: number;
  readonly omitidosPorTope: number;
  readonly totalCandidatos: number;
  readonly mensajeEstado: string;
}

export type CategoriaComandoPaleta = 'vista' | 'accion' | 'astro' | 'glosario';

export interface ComandoPaleta {
  readonly id: string;
  readonly categoria: CategoriaComandoPaleta;
  readonly titulo: string;
  readonly subtitulo: string;
  readonly palabrasClave: readonly string[];
  readonly atajo?: string;
  readonly destinoTipo:
    | 'seccion'
    | 'subpanel_explorar'
    | 'subpanel_herramientas'
    | 'modal'
    | 'tema_ciclo'
    | 'filtro_rojo'
    | 'astro'
    | 'glosario';
  readonly destinoId: string;
}

export interface GrupoResultadosPaleta {
  readonly categoria: CategoriaComandoPaleta;
  readonly etiqueta: string;
  readonly comandos: readonly ComandoPaleta[];
}

export interface ResultadoBusquedaPaleta {
  readonly total: number;
  readonly grupos: readonly GrupoResultadosPaleta[];
  readonly listaPlana: readonly ComandoPaleta[];
}

export type NivelActividadDiaMapaCalor = 0 | 1 | 2 | 3 | 4;

export type EstadoCoberturaConstelacion =
  | 'completa'
  | 'en_progreso'
  | 'pendiente'
  | 'sin_catalogo_curado';

export interface CeldaMapaCalorCuaderno {
  readonly claveDiaCivil: string; // YYYY-MM-DD en zona IANA del observatorio
  readonly etiquetaFechaCorta: string; // ej. "2 ene" formateado con zona IANA
  readonly semanaIndice: number; // 0..52 (columna)
  readonly diaSemanaIndice: number; // 0 = Lun .. 6 = Dom (fila)
  readonly totalRegistros: number;
  readonly seeingMedio: number | null;
  readonly nivel: NivelActividadDiaMapaCalor;
  readonly enRango: boolean; // false solo en relleno inicial/final de la rejilla semanal
  readonly esHoy: boolean;
}

export interface ResumenRachasCuaderno {
  readonly rachaActualNoches: number;
  readonly mejorRachaNoches: number;
  readonly totalNochesActivasPeriodo: number;
  readonly fechaInicioPeriodo: string; // clave YYYY-MM-DD
  readonly fechaFinPeriodo: string; // clave YYYY-MM-DD
  readonly ultimaNocheClave: string | null;
}

export interface PuntoEvolucionSeeing {
  readonly claveDiaCivil: string;
  readonly etiquetaCorta: string;
  readonly seeingMedio: number;
  readonly registros: number;
  readonly astrosUnicos: number;
}

export interface ResumenUsoEquipoCuaderno {
  readonly equipoEtiqueta: string;
  readonly claveNormalizada: string;
  readonly registros: number;
  readonly nochesDistintas: number;
  readonly seeingMedio: number | null;
  readonly porcentajeRegistros: number; // 0..100 (1 decimal)
  readonly esSinEspecificar: boolean;
}

export interface ResumenConstelacionUnificado {
  readonly codigoIau: string;
  readonly nombre: string;
  readonly messierTotal: number;
  readonly messierObservados: number;
  readonly ngcIcTotal: number;
  readonly ngcIcObservados: number;
  readonly totalCurado: number;
  readonly totalObservados: number;
  readonly porcentaje: number; // 0..100 entero
  readonly estado: EstadoCoberturaConstelacion;
  readonly idsPendientes: readonly string[];
}

export interface ResumenAtlasConstelaciones {
  readonly totalConstelacionesIau: number; // 88
  readonly conCatalogoCurado: number;
  readonly completadas: number;
  readonly enProgreso: number;
  readonly pendientes: number;
  readonly totalMessier: number; // 110
  readonly messierObservados: number;
  readonly totalNgcIc: number; // 78
  readonly ngcIcObservados: number;
  readonly constelaciones: readonly ResumenConstelacionUnificado[];
}

export interface SugerenciaPendienteHoy {
  readonly id: string;
  readonly nombre: string;
  readonly catalogo: CatalogoObservabilidad;
  readonly codigoConstelacion: string;
  readonly nombreConstelacion: string;
  readonly tipo: string;
  readonly magnitud: number | null;
  readonly evaluacion: EvaluacionObservabilidadObjeto;
  readonly prioridadPuntuacion: number;
  readonly motivoSugerencia: string;
}

export interface ParametrosAnaliticaCuaderno {
  readonly registros: readonly RegistroObservacion[];
  readonly claveDiaCivilReferencia: string;
  readonly zonaHorariaIana: string;
}

export interface ParametrosSugerenciasPendientesHoy {
  readonly atlas: ResumenAtlasConstelaciones;
  readonly evaluacionesMessier: Readonly<Record<string, EvaluacionObservabilidadObjeto>>;
  readonly evaluacionesNgcIc: Readonly<Record<string, EvaluacionObservabilidadObjeto>>;
  readonly limite?: number;
}

export interface ResumenAnaliticaCuaderno {
  readonly claveDiaCivilReferencia: string;
  readonly zonaHorariaIana: string;
  readonly totalRegistrosValidos: number;
  readonly mapaCalor: readonly CeldaMapaCalorCuaderno[];
  readonly totalSemanasMapa: number;
  readonly rachas: ResumenRachasCuaderno;
  readonly evolucionSeeing: readonly PuntoEvolucionSeeing[];
  readonly usoEquipos: readonly ResumenUsoEquipoCuaderno[];
  readonly atlasConstelaciones: ResumenAtlasConstelaciones;
}

export type OrigenSecuenciaIcs =
  | 'hoja_observacion'
  | 'secuencia_optimizada'
  | 'hoja_campo';

export interface BloqueHorarioIcsSesion {
  readonly idObjetivo: string;
  readonly nombreObjetivo: string;
  readonly inicioMs: number;
  readonly finMs: number;
  readonly constelacion?: string;
  readonly altitudMaximaGrados?: number;
  readonly magnitud?: number | null;
  readonly ocularSugerido?: string | null;
  readonly riesgoLunarEtiqueta?: string | null;
  readonly notas?: string | null;
}

export interface ParametrosExportacionIcsSesion {
  readonly origen: OrigenSecuenciaIcs;
  readonly claveDiaCivil: string; // YYYY-MM-DD en zona IANA
  readonly zonaHorariaIana: string;
  readonly nombreObservatorio: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly bloques: readonly BloqueHorarioIcsSesion[];
  readonly incluirAlarmaInicio?: boolean; // por defecto true (-PT60M SOLO en el 1.er bloque)
  readonly duracionMinimaMinutos?: number; // por defecto 10
}

export interface ResultadoExportacionIcsSesion {
  readonly ok: boolean;
  readonly nombreArchivo: string;
  readonly contenidoIcs: string;
  readonly eventosIncluidos: number;
  readonly omitidosPorVentanaInvalida: number;
  readonly mensajeEstado: string;
}

export type {
  EstadoObservatorio,
  ItemResultadoBuscadorAstros,
  ResultadoBuscadorAstros,
  VelocidadTimeLapse,
} from './observatorio';

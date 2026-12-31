import type { EntradaObjetivoSesion } from '../hooks/usePlanificadorSesion';
import type {
  CelestialTechnicalSheet,
  LiveEphemerisSnapshot,
  OpcionesSeleccionAstro,
  SheetLoadStatus,
} from './celestialDetails';
import type { WeatherAlertCoordinates } from './weatherAlerts';
import type {
  AstroSeleccionado,
  BarlowMaletin,
  CalidadCieloCalculada,
  CamaraMaletin,
  CapasMapa,
  CondicionesMeteo,
  ConfiguracionEncuadreBoveda,
  ConstelacionCalculada,
  ContextoRegistroCuaderno,
  CuerpoCeleste,
  DailyHighlightItem,
  DatosLunares,
  EfemeridesTransito,
  EscalaBortle,
  EstadoCieloSolar,
  EstadoPermisoUbicacion,
  EstrellaCalculada,
  EventoCeleste,
  FiltrosCatalogo,
  GeoCoordinates,
  IdPresetHorizonte,
  LunarData,
  MaletinOpticoUsuario,
  MessierCalculado,
  MetadatosExportacionSesion,
  ModoMapa,
  ObjetivoBrujula,
  ObjetivoPlanificado,
  OcularMaletin,
  PerfilHorizonteLocal,
  PreferenciasVisualizacion,
  PuntoTrayectoria,
  ResultadoEnvioPuentePlan,
  ResultadoValidacionElementoMaletin,
  ResumenPerfilHorizonte,
  ResumenTrenOpticoActivo,
  SeccionActiva,
  SeccionHeredada,
  SubpanelCielo,
  SubpanelExplorar,
  SubpanelHerramientas,
  TelescopioMaletin,
  TemaVisual,
  TipoElementoMaletinOptico,
  Ubicacion,
  UbicacionFavorita,
} from './astronomy';

export interface EstadoObservatorio {
  ubicacion: Ubicacion;
  actualizarUbicacion: (nueva: Ubicacion) => void;
  fechaSeleccionada: Date;
  establecerFecha: (nuevaFecha: Date) => void;
  timeLapseActivo: boolean;
  alternarTimeLapse: () => void;
  tema: TemaVisual;
  cambiarTema: (nuevoTema: TemaVisual) => void;
  astroSeleccionadoId: string | null;
  seleccionarAstro: (id: string | null, opciones?: OpcionesSeleccionAstro) => void;
  claveDiaCivil: string; // Formato YYYY-MM-DD calculado explícitamente en ubicacion.timezone (IANA)
}

export interface ResultadoBuscadorAstros {
  id: string;
  nombre: string;
  categoria: 'planeta' | 'estrella' | 'messier' | 'constelacion';
  magnitud?: number;
  subtitulo: string;
}

export interface ItemResultadoBuscadorAstros extends ResultadoBuscadorAstros {
  altitud: number;
  sobreHorizonte: boolean;
}

export type VelocidadTimeLapse = 15 | 60;

export interface ContextoSeleccionadoDetalle {
  astro: AstroSeleccionado | null;
  ephemeris: LiveEphemerisSnapshot | null;
  fallbackName: string;
  fallbackSubtitle: string;
}

export interface ValorContextoObservatorio extends EstadoObservatorio {
  coordinates: GeoCoordinates;
  coordenadasEstables: Ubicacion;
  coordenadasAvisosMeteo: WeatherAlertCoordinates;
  bortleActual: EscalaBortle;
  fechaInicioDiaCivil: Date;
  fechaMediodiaCivil: Date;
  velocidadTimeLapse: VelocidadTimeLapse;
  cambiarVelocidadTimeLapse: (velocidad: VelocidadTimeLapse) => void;
  ajustarTiempoRapido: (modo: 'ahora' | 'noche' | 'mas1h') => void;
  /** Sección principal visible (Cielo en Vivo, Explorar, Herramientas o Guía). */
  seccionActiva: SeccionActiva;
  /** Cambia de sección; acepta identificadores heredados ('observatorio', 'carta') y los migra. */
  setSeccionActiva: (seccion: SeccionActiva | SeccionHeredada) => void;
  /** Subpanel activo en la columna lateral de Cielo en Vivo. */
  subpanelCielo: SubpanelCielo;
  setSubpanelCielo: (subpanel: SubpanelCielo) => void;
  /** Subpanel activo en la sección Explorar. */
  subpanelExplorar: SubpanelExplorar;
  setSubpanelExplorar: (subpanel: SubpanelExplorar) => void;
  /** Subpanel activo en la sección Herramientas. */
  subpanelHerramientas: SubpanelHerramientas;
  setSubpanelHerramientas: (subpanel: SubpanelHerramientas) => void;
  /** Cambia a 'cielo', aplica fecha opcional y enfoca el astro indicado si existe. */
  irACieloConAstro: (
    astroId?: string,
    fecha?: Date,
    opciones?: OpcionesSeleccionAstro
  ) => void;
  /** `true` si hay algún modal bloqueante abierto (brújula, planificador, cuaderno o meteoros). */
  hayModalAbierto: boolean;
  brujulaAbierta: boolean;
  abrirBrujula: () => void;
  cerrarBrujula: () => void;
  apuntarEnBrujulaDesdeFicha: () => void;
  apuntarObjetivoEnBrujula: (objetivo: ObjetivoBrujula) => void;
  planificadorAbierto: boolean;
  abrirPlanificador: () => void;
  cerrarPlanificador: () => void;
  hojaCampoAbierta: boolean;
  abrirHojaCampo: () => void;
  cerrarHojaCampo: () => void;
  cuadernoAbierto: boolean;
  contextoInicialCuaderno: ContextoRegistroCuaderno | null;
  abrirCuaderno: () => void;
  abrirCuadernoConContexto: (contexto: ContextoRegistroCuaderno) => void;
  cerrarCuaderno: () => void;
  abrirCuadernoDesdeFicha: () => void;
  contadorMeteorosAbierto: boolean;
  lluviaPreseleccionadaId: string | null;
  abrirContadorMeteoros: (lluviaId?: string) => void;
  cerrarContadorMeteoros: () => void;
  irASimuladorTelescopio: () => void;
  irAEstudioAstrofoto: (astroId?: string) => void;
  irASesionGuiada: () => void;
  /** Retícula activa de encuadre/mosaico proyectada sobre la Bóveda Celeste (SSOT) */
  encuadreBoveda: ConfiguracionEncuadreBoveda | null;
  setEncuadreBoveda: (config: ConfiguracionEncuadreBoveda | null) => void;
  limpiarEncuadreBoveda: () => void;
  /** Perfil de horizonte local y ocultación real (SSOT en skyproject_horizonte_v1) */
  perfilHorizonte: PerfilHorizonteLocal;
  resumenPerfilHorizonte: ResumenPerfilHorizonte;
  aplicarPresetHorizonte: (idPreset: Exclude<IdPresetHorizonte, 'personalizado'>) => void;
  actualizarSectorHorizonte: (acimutGrados: number, altitudGrados: number) => void;
  rotarPerfilHorizonte: (desplazamientoGrados: number) => void;
  restablecerPerfilHorizonte: () => void;
  /** Maletín óptico propio del usuario (SSOT en skyproject_maletin_optico_v1) */
  maletinOptico: MaletinOpticoUsuario;
  resumenTrenOpticoActivo: ResumenTrenOpticoActivo;
  errorAlmacenamientoMaletin: string | null;
  limpiarErrorAlmacenamientoMaletin: () => void;
  agregarTelescopioMaletin: (entrada: Omit<TelescopioMaletin, 'id'> & { id?: string }) => ResultadoValidacionElementoMaletin;
  actualizarTelescopioMaletin: (telescopio: TelescopioMaletin) => ResultadoValidacionElementoMaletin;
  eliminarTelescopioMaletin: (id: string) => void;
  agregarOcularMaletin: (entrada: Omit<OcularMaletin, 'id'> & { id?: string }) => ResultadoValidacionElementoMaletin;
  actualizarOcularMaletin: (ocular: OcularMaletin) => ResultadoValidacionElementoMaletin;
  eliminarOcularMaletin: (id: string) => void;
  agregarBarlowMaletin: (entrada: Omit<BarlowMaletin, 'id'> & { id?: string }) => ResultadoValidacionElementoMaletin;
  actualizarBarlowMaletin: (barlow: BarlowMaletin) => ResultadoValidacionElementoMaletin;
  eliminarBarlowMaletin: (id: string) => void;
  agregarCamaraMaletin: (entrada: Omit<CamaraMaletin, 'id'> & { id?: string }) => ResultadoValidacionElementoMaletin;
  actualizarCamaraMaletin: (camara: CamaraMaletin) => ResultadoValidacionElementoMaletin;
  eliminarCamaraMaletin: (id: string) => void;
  seleccionarEquipoActivoMaletin: (
    tipo: TipoElementoMaletinOptico | 'ocularA' | 'ocularB',
    id: string | null
  ) => void;
  intercambiarOcularesActivosMaletin: () => void;
  restablecerMaletinOptico: () => void;
  pantallaActiva: boolean;
  pantallaActivaSoportada: boolean;
  errorPantallaActiva: string | null;
  alternarPantallaActiva: () => Promise<void>;
  cargandoGPS: boolean;
  errorGPS: string | null;
  estadoPermisoUbicacion: EstadoPermisoUbicacion;
  detectarGPS: (onUbicacionResuelta?: (nueva: Ubicacion) => void) => void;
  limpiarErrorGPS: () => void;
  avisoBortleGPS: string | null;
  cerrarAvisoBortleGPS: () => void;
  avisoReset: string | null;
  limpiarAvisosUbicacion: () => void;
  restablecerDatosObservatorio: () => Ubicacion;
  favoritos: UbicacionFavorita[];
  avisoFavorito: string | null;
  guardarFavorito: (candidata: Ubicacion | null) => boolean;
  eliminarFavorito: (id: string) => void;
  seleccionarFavorito: (favoritoOId: UbicacionFavorita | string) => Ubicacion | null;
  restablecerFavoritos: () => void;
  preferencias: PreferenciasVisualizacion;
  toggleCapa: (capa: keyof CapasMapa, valor?: boolean) => void;
  setModoMapa: (modo: ModoMapa) => void;
  filtrosCatalogo: FiltrosCatalogo;
  actualizarFiltrosCatalogo: (actualizacion: Partial<FiltrosCatalogo>) => void;
  resetearFiltrosCatalogo: () => void;
  estadoSolar: EstadoCieloSolar | null;
  cuerpos: CuerpoCeleste[];
  lunarData: LunarData | null;
  datosLunares: DatosLunares;
  calidadCielo: CalidadCieloCalculada;
  meteo: CondicionesMeteo | null;
  avisoMeteo: string | null;
  cargandoMeteo: boolean;
  destacadosHoy: DailyHighlightItem[];
  cargandoDestacados: boolean;
  errorDestacados: string | null;
  destacadosActualizadosEn: Date | null;
  recargarDestacados: () => void;
  estrellas: EstrellaCalculada[];
  messier: MessierCalculado[];
  constelaciones: ConstelacionCalculada[];
  estrellasCompletas: EstrellaCalculada[];
  messierCompletos: MessierCalculado[];
  constelacionesCompletas: ConstelacionCalculada[];
  magnitudLimiteEfectiva: number;
  totalMessierSobreHorizonte: number;
  astroSeleccionado: AstroSeleccionado | null;
  contextoSeleccionado: ContextoSeleccionadoDetalle;
  contadorFoco: number;
  isFocusActive: boolean;
  isSheetOpen: boolean;
  sheetStatus: SheetLoadStatus;
  sheetData: CelestialTechnicalSheet | null;
  errorMessage: string | null;
  toggleSheet: (open?: boolean) => void;
  clearFocus: () => void;
  trayectoriaAstro: PuntoTrayectoria[];
  transitoSeleccionado: EfemeridesTransito | null;
  eventos: EventoCeleste[];
  objetivoBrujula: ObjetivoBrujula | null;
  objetivoDetalleSeleccionado: EntradaObjetivoSesion | null;
  objetivosPlanificados: ObjetivoPlanificado[];
  idsEnSesion: ReadonlySet<string>;
  totalObjetivosSesion: number;
  metadatosSesion: MetadatosExportacionSesion;
  toggleObjetivo: (objetivo: EntradaObjetivoSesion | ObjetivoPlanificado) => void;
  anadirObjetivosAlPlan: (
    entradas: ReadonlyArray<EntradaObjetivoSesion>
  ) => ResultadoEnvioPuentePlan;
  marcarObservado: (id: string) => void;
  actualizarNota: (id: string, texto: string) => void;
  limpiarSesion: () => void;
  localizarObjetivoEnMapa: (objetivo: ObjetivoPlanificado) => void;
}

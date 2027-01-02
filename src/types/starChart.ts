import type {
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
  FiltroObservabilidadCatalogo,
  PerfilHorizonteLocal,
  TemaVisual,
} from './astronomy';

export type SpectralClass = 'O' | 'B' | 'A' | 'F' | 'G' | 'K' | 'M';

export interface StarCatalogEntry {
  id: string;
  name: string;
  constellation: string; // Código IAU de 3 letras (ej. "ORI", "UMA")
  raHours: number; // Ascensión recta en horas [0, 24)
  decDeg: number; // Declinación en grados [-90, 90]
  magnitude: number; // Magnitud aparente (menor = más brillante)
  spectralClass: SpectralClass;
}

export interface ConstellationDefinition {
  id: string; // Código IAU (ej. "ORI")
  name: string; // Nombre en español (ej. "Orión")
  segments: ReadonlyArray<readonly [string, string]>; // Pares de IDs de estrellas
}

export interface SegmentoConstelacionProyectado {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  altitudDesde: number;
  altitudHasta: number;
}

export interface ConstelacionCartaProyectada {
  codigo: string;
  nombreEs: string;
  segmentos: ReadonlyArray<SegmentoConstelacionProyectado>;
  etiquetaX: number;
  etiquetaY: number;
  mostrarEtiqueta: boolean;
}

export interface HorizontalCoordinates {
  altitudeDeg: number; // [-90, 90]
  azimuthDeg: number; // [0, 360) desde el Norte hacia el Este
}

export interface ProjectedPoint {
  x: number;
  y: number;
}

export interface ProjectedStar {
  star: StarCatalogEntry;
  horizontal: HorizontalCoordinates;
  x: number; // Coordenada X en píxeles CSS del canvas
  y: number; // Coordenada Y en píxeles CSS del canvas
  radius: number; // Radio visual derivado de la magnitud
  visible: boolean; // altitudeDeg >= 0 y dentro del límite de magnitud
}

export interface StarChartLayers {
  showConstellations: boolean;
  showStarLabels: boolean;
  showConstellationLabels: boolean;
  showAltAzGrid: boolean;
  maxMagnitude: number; // Filtro de brillo (ej. 1.5 a 5.0)
}

export interface StarChartObserver {
  latitude: number; // [-90, 90]
  longitude: number; // [-180, 180]
  date: Date;
}

export type ModoPaletaCartaEstelar = TemaVisual | 'impresion_a4';

export interface PuntoHorizontalCarta {
  readonly azimutGrados: number;
  readonly altitudGrados: number;
}

export interface PuntoPlanoCarta {
  readonly x: number;
  readonly y: number;
}

export interface PoligonoHorizonteCarta {
  readonly activo: boolean;
  readonly firmaPerfil: string;
  readonly puntosHorizonte: readonly PuntoPlanoCarta[];
  readonly puntosBordeExterior: readonly PuntoPlanoCarta[];
  readonly altitudMediaGrados: number;
  readonly altitudMaximaGrados: number;
}

export interface ParametrosPoligonoHorizonteCarta {
  readonly perfilHorizonte: PerfilHorizonteLocal | null | undefined;
  readonly pasoGrados?: number; // por defecto 3° (120 segmentos)
  readonly proyectar: (punto: PuntoHorizontalCarta) => PuntoPlanoCarta | null;
}

export interface ParametrosClaveMemoCartaObservabilidad {
  readonly claveDiaCivil: string;
  readonly zonaHorariaIana: string;
  readonly latitud: number;
  readonly longitud: number;
  readonly escalaBortle: number;
  readonly iluminacionLunarPorcentaje: number;
  readonly aperturaMm: number | null;
  readonly firmaPerfilHorizonte: string;
}

export type MapaOListaEvaluacionesObservabilidad =
  | Readonly<Record<string, EvaluacionObservabilidadObjeto>>
  | ReadonlyArray<EvaluacionObservabilidadObjeto>;

export interface ObjetoMessierCartaEntrada {
  readonly id: string;
  readonly nombreNGC?: string;
  readonly nombreComun?: string;
  readonly nombre?: string;
  readonly raHoras?: number;
  readonly ra?: number;
  readonly decGrados?: number;
  readonly dec?: number;
  readonly magnitud?: number | null;
  readonly mag?: number | null;
}

export interface ObjetoNgcIcCartaEntrada {
  readonly id: string;
  readonly designacion?: string;
  readonly nombreComun?: string;
  readonly nombre?: string;
  readonly raHoras?: number;
  readonly ra?: number;
  readonly decGrados?: number;
  readonly dec?: number;
  readonly magnitud?: number | null;
  readonly mag?: number | null;
}

export interface ParametrosFiltroObjetosCarta {
  readonly objetosMessier: ReadonlyArray<ObjetoMessierCartaEntrada>;
  readonly objetosNgcIc: ReadonlyArray<ObjetoNgcIcCartaEntrada>;
  readonly evaluacionesMessier?: MapaOListaEvaluacionesObservabilidad | null;
  readonly evaluacionesNgcIc?: MapaOListaEvaluacionesObservabilidad | null;
  readonly filtro: FiltroObservabilidadCatalogo;
  readonly aperturaMm: number | null;
}

export interface MarcadorCatalogoCartaEvaluado {
  readonly id: string;
  readonly catalogo: 'messier' | 'ngc_ic';
  readonly nombre: string;
  readonly raHoras: number;
  readonly decGrados: number;
  readonly magnitud: number | null;
  readonly estadoObservabilidad: EstadoObservabilidadReal;
  readonly observableEstaNoche: boolean;
  readonly altitudMaximaGrados: number;
  readonly ocultoPorHorizonte: boolean;
  readonly etiquetaCorta: string;
}

export interface ResumenFiltroCartaEstelar {
  readonly filtroAplicado: FiltroObservabilidadCatalogo;
  readonly totalCatalogo: number;
  readonly totalVisibles: number;
  readonly totalOcultosPorFiltro: number;
  readonly totalBloqueadosHorizonte: number;
  readonly totalNoAlcanzaHorizonte: number;
  readonly modoSimpleVista: boolean;
}

export interface ResultadoFiltroObjetosCarta {
  readonly visibles: readonly MarcadorCatalogoCartaEvaluado[];
  readonly resumen: ResumenFiltroCartaEstelar;
}

export interface PaletaRenderCartaEstelar {
  readonly modo: ModoPaletaCartaEstelar;
  readonly fondoLienzo: string;
  readonly fondoCupula: string;
  readonly bordeCupula: string;
  readonly rejillaPrincipal: string;
  readonly rejillaSecundaria: string;
  readonly lineaHorizonteRelleno: string;
  readonly lineaHorizonteTrazo: string;
  readonly estrellaColor: string;
  readonly constelacionTrazo: string;
  readonly dsoVisibleTrazo: string;
  readonly dsoRetoTrazo: string;
  readonly etiquetaTexto: string;
  readonly etiquetaFondo: string;
  readonly cardinalTexto: string;
  readonly esAhorroTinta: boolean;
}

import {
  useCallback,
  useId,
  useMemo,
  useState,
  type KeyboardEvent as EventoTecladoReact,
} from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Disc3,
  FlipVertical2,
  Orbit,
  RotateCcw,
} from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import type {
  CajaEtiquetaLienzo,
  EstadoLunaGalileana,
  EstadoVisualLunaJupiter,
  EventoGalileanoDia,
  NombreLunaGalileana,
  TemaVisual,
} from '../types/astronomy';
import {
  LONGITUD_GMR_SISTEMA_II_DEG,
  calcularEventosGalileanosDia,
  calcularSnapshotJupiterSaturno,
} from '../utils/astronomia/fenomenosPlanetarios';
import {
  PRIORIDAD_ETIQUETA_LIENZO,
  resolverColisionesEtiquetas,
  type RectanguloObstaculoLienzo,
} from '../utils/etiquetasLienzo';
import { formatearFechaCortaEnZona } from '../utils/lunarCalculations';
import { NumeroAnimado } from './ui/NumeroAnimado';
import { PestanaDeslizante, type OpcionPestanaDeslizante } from './ui/PestanaDeslizante';

type PestanaFenomeno = 'jupiter' | 'saturno';

const MINUTOS_MAX_SCRUBBER = 1440; // ±24 horas
const PASO_MINUTOS_SCRUBBER = 15;
const MS_POR_MINUTO = 60_000;

const ANCHO_SVG = 640;
const ALTO_SVG = 248;
const CENTRO_X = 320;
const CENTRO_Y = 118;
const ESCALA_RJ_PX = 10.5;
const RADIO_JUPITER_X_PX = ESCALA_RJ_PX;
const RADIO_JUPITER_Y_PX = Number((ESCALA_RJ_PX * 0.9351).toFixed(2));
const MARCAS_REGLA_RJ = [-25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25] as const;

const OPCIONES_PESTANA_FENOMENO: ReadonlyArray<OpcionPestanaDeslizante<PestanaFenomeno>> = [
  {
    id: 'jupiter',
    etiqueta: 'Júpiter · Lunas Galileanas',
    icono: <Orbit className="w-3.5 h-3.5" aria-hidden="true" />,
  },
  {
    id: 'saturno',
    etiqueta: 'Saturno · Anillos',
    icono: <Disc3 className="w-3.5 h-3.5" aria-hidden="true" />,
  },
];

interface PaletaFenomenosSvg {
  fondoLienzo: string;
  rejilla: string;
  reglaPrincipal: string;
  reglaSecundaria: string;
  textoGuia: string;
  textoDestacado: string;
  jupiterBase: string;
  jupiterBandaOscura: string;
  jupiterBandaClara: string;
  jupiterBorde: string;
  jupiterGmr: string;
  jupiterGmrBorde: string;
  lunas: Readonly<Record<NombreLunaGalileana, string>>;
  lunaTransitoAro: string;
  lunaOcultaBorde: string;
  lunaSombraRelleno: string;
  lunaLineaGuia: string;
  saturnoGlobo: string;
  saturnoBanda: string;
  saturnoBorde: string;
  saturnoSombraAnillo: string;
  anilloA: string;
  anilloB: string;
  anilloC: string;
  anilloFilamento: string;
}

const PALETA_FENOMENOS_POR_TEMA: Readonly<Record<TemaVisual, PaletaFenomenosSvg>> = {
  oscuro: {
    fondoLienzo: '#030712',
    rejilla: 'rgba(148, 163, 184, 0.14)',
    reglaPrincipal: '#38bdf8',
    reglaSecundaria: 'rgba(148, 163, 184, 0.35)',
    textoGuia: '#94a3b8',
    textoDestacado: '#e2e8f0',
    jupiterBase: '#e2c49f',
    jupiterBandaOscura: '#9a5b3c',
    jupiterBandaClara: '#f2dec2',
    jupiterBorde: '#f6d5a9',
    jupiterGmr: '#c2410c',
    jupiterGmrBorde: '#fdba74',
    lunas: {
      Io: '#fde047',
      Europa: '#bae6fd',
      Ganímedes: '#cbd5e1',
      Calisto: '#a8a29e',
    },
    lunaTransitoAro: '#38bdf8',
    lunaOcultaBorde: '#64748b',
    lunaSombraRelleno: '#334155',
    lunaLineaGuia: 'rgba(148, 163, 184, 0.45)',
    saturnoGlobo: '#e7cf9d',
    saturnoBanda: '#b5925d',
    saturnoBorde: '#f5e1b6',
    saturnoSombraAnillo: 'rgba(15, 23, 42, 0.55)',
    anilloA: 'rgba(226, 211, 178, 0.72)',
    anilloB: 'rgba(246, 231, 196, 0.9)',
    anilloC: 'rgba(148, 163, 184, 0.34)',
    anilloFilamento: '#f3dfb5',
  },
  claro: {
    fondoLienzo: '#0f172a',
    rejilla: 'rgba(148, 163, 184, 0.18)',
    reglaPrincipal: '#38bdf8',
    reglaSecundaria: 'rgba(203, 213, 225, 0.4)',
    textoGuia: '#cbd5e1',
    textoDestacado: '#f8fafc',
    jupiterBase: '#e6c9a5',
    jupiterBandaOscura: '#9a5b3c',
    jupiterBandaClara: '#f5e4cb',
    jupiterBorde: '#f8dcb8',
    jupiterGmr: '#c2410c',
    jupiterGmrBorde: '#fed7aa',
    lunas: {
      Io: '#fde047',
      Europa: '#bae6fd',
      Ganímedes: '#e2e8f0',
      Calisto: '#cbd5e1',
    },
    lunaTransitoAro: '#38bdf8',
    lunaOcultaBorde: '#94a3b8',
    lunaSombraRelleno: '#475569',
    lunaLineaGuia: 'rgba(203, 213, 225, 0.48)',
    saturnoGlobo: '#ebd4a6',
    saturnoBanda: '#ba9762',
    saturnoBorde: '#f8e6c2',
    saturnoSombraAnillo: 'rgba(2, 6, 23, 0.58)',
    anilloA: 'rgba(232, 218, 188, 0.76)',
    anilloB: 'rgba(248, 235, 204, 0.92)',
    anilloC: 'rgba(203, 213, 225, 0.36)',
    anilloFilamento: '#f7e5be',
  },
  // Blindaje absoluto de visión nocturna: fondo #000000 puro y estrictamente espectro rojo
  rojo: {
    fondoLienzo: '#000000',
    rejilla: 'rgba(153, 27, 27, 0.32)',
    reglaPrincipal: '#ef4444',
    reglaSecundaria: '#7f1d1d',
    textoGuia: '#dc2626',
    textoDestacado: '#ef4444',
    jupiterBase: '#991b1b',
    jupiterBandaOscura: '#450a0a',
    jupiterBandaClara: '#dc2626',
    jupiterBorde: '#ef4444',
    jupiterGmr: '#ef4444',
    jupiterGmrBorde: '#7f1d1d',
    lunas: {
      Io: '#ef4444',
      Europa: '#dc2626',
      Ganímedes: '#ef4444',
      Calisto: '#dc2626',
    },
    lunaTransitoAro: '#ef4444',
    lunaOcultaBorde: '#991b1b',
    lunaSombraRelleno: '#450a0a',
    lunaLineaGuia: 'rgba(220, 38, 38, 0.52)',
    saturnoGlobo: '#991b1b',
    saturnoBanda: '#450a0a',
    saturnoBorde: '#ef4444',
    saturnoSombraAnillo: 'rgba(69, 10, 10, 0.72)',
    anilloA: 'rgba(153, 27, 27, 0.82)',
    anilloB: 'rgba(220, 38, 38, 0.92)',
    anilloC: 'rgba(127, 29, 29, 0.45)',
    anilloFilamento: '#ef4444',
  },
};

function acotarMinutosScrubber(minutos: number): number {
  if (!Number.isFinite(minutos)) return 0;
  return Math.max(-MINUTOS_MAX_SCRUBBER, Math.min(MINUTOS_MAX_SCRUBBER, Math.round(minutos)));
}

function formatearDesfaseHoras(minutos: number): string {
  const limpio = Math.round(minutos);
  if (limpio === 0) return 'T 0h 00m';
  const signo = limpio > 0 ? '+' : '−';
  const abs = Math.abs(limpio);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return `${signo}${h}h ${String(m).padStart(2, '0')}m`;
}

function etiquetarEstadoLuna(estado: EstadoVisualLunaJupiter): string {
  switch (estado) {
    case 'transito_disco':
      return 'En tránsito';
    case 'ocultacion_detras':
      return 'Oculta';
    case 'eclipse_sombra':
      return 'Eclipsada';
    default:
      return 'Visible';
  }
}

function etiquetarHemisferioSaturno(hemisferio: 'norte' | 'sur' | 'canto'): string {
  if (hemisferio === 'norte') return 'Norte';
  if (hemisferio === 'sur') return 'Sur';
  return 'De canto';
}

function obtenerClaseChipControl(tema: TemaVisual, activo: boolean): string {
  if (tema === 'rojo') {
    return activo
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626] hover:border-[#ef4444] hover:text-[#ef4444]';
  }
  if (!activo) {
    return 'boton-hud text-[var(--texto-secundario)] hover:text-[var(--texto-principal)]';
  }
  if (tema === 'claro') {
    return 'border-sky-700 bg-sky-700 text-slate-50';
  }
  return 'border-sky-400/75 bg-sky-500/20 text-sky-200';
}

function obtenerClaseBadgeEstadoLuna(
  tema: TemaVisual,
  estado: EstadoVisualLunaJupiter
): string {
  if (tema === 'rojo') {
    return estado === 'transito_disco'
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (estado === 'transito_disco') {
    return tema === 'claro'
      ? 'border-sky-700/45 bg-sky-50 text-sky-800'
      : 'border-sky-400/50 bg-sky-500/15 text-sky-300';
  }
  if (estado === 'ocultacion_detras' || estado === 'eclipse_sombra') {
    return tema === 'claro'
      ? 'border-amber-700/45 bg-amber-50 text-amber-800'
      : 'border-amber-400/45 bg-amber-500/15 text-amber-300';
  }
  return 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)] text-[var(--texto-secundario)]';
}

function obtenerClaseBadgeTipoEvento(
  tema: TemaVisual,
  tipo: EventoGalileanoDia['tipo']
): string {
  const esTransito = tipo === 'inicio_transito' || tipo === 'fin_transito';
  if (tema === 'rojo') {
    return esTransito
      ? 'border-[#ef4444] bg-[#450a0a] text-[#ef4444]'
      : 'border-[#991b1b] bg-[#000000] text-[#dc2626]';
  }
  if (esTransito) {
    return tema === 'claro'
      ? 'border-sky-700/45 bg-sky-50 text-sky-800'
      : 'border-sky-400/50 bg-sky-500/15 text-sky-300';
  }
  return tema === 'claro'
    ? 'border-amber-700/45 bg-amber-50 text-amber-800'
    : 'border-amber-400/50 bg-amber-500/15 text-amber-300';
}

function describirArcoElipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  mitadSuperior: boolean
): string {
  const rySegura = Math.max(1, ry);
  const sweep = mitadSuperior ? 1 : 0;
  return `M ${(cx - rx).toFixed(2)} ${cy.toFixed(2)} A ${rx.toFixed(2)} ${rySegura.toFixed(
    2
  )} 0 0 ${sweep} ${(cx + rx).toFixed(2)} ${cy.toFixed(2)}`;
}

interface LunaProyectadaSvg {
  readonly luna: EstadoLunaGalileana;
  readonly xSvg: number;
  readonly ySvg: number;
  readonly radioPx: number;
  readonly orden: number;
}

export interface PanelFenomenosPlanetariosProps {
  /** Pestaña inicial opcional (por defecto Júpiter). */
  pestanaInicial?: PestanaFenomeno;
}

/**
 * Panel instrumental NASA/JPL de Fenómenos Planetarios:
 * - Lunas Galileanas de Júpiter en escala de radios jovianos (±15 Rj y alcance completo hasta Calisto),
 *   Gran Mancha Roja estimada (Sistema II), toggle de inversión óptica newtoniana, scrubber ±24 h y
 *   tabla de eventos de tránsito/ocultación del día civil en zona IANA explícita.
 * - Anillos de Saturno en proyección elíptica real con división de Cassini, apertura en grados,
 *   hemisferio visible (`Norte`, `Sur`, `De canto`) y garantía de grosor mínimo >= 1 px.
 */
export function PanelFenomenosPlanetarios({
  pestanaInicial = 'jupiter',
}: Readonly<PanelFenomenosPlanetariosProps>) {
  const {
    tema,
    coordinates,
    claveDiaCivil,
    fechaMediodiaCivil,
    fechaSeleccionada,
  } = useObservatorio();

  const idPanelPestana = useId();
  const idScrubber = useId();
  const idClipJupiter = useId();
  const idClipSaturno = useId();

  const [pestana, setPestana] = useState<PestanaFenomeno>(pestanaInicial);
  const [vistaInvertida, setVistaInvertida] = useState<boolean>(false);

  // Calculamos el desfase inicial una sola vez respecto al mediodía civil para aislar del Time-Lapse
  const [desfaseMinutos, setDesfaseMinutos] = useState<number>(() => {
    const diffMin = Math.round(
      (fechaSeleccionada.getTime() - fechaMediodiaCivil.getTime()) / MS_POR_MINUTO
    );
    const ajustado = Math.round(diffMin / PASO_MINUTOS_SCRUBBER) * PASO_MINUTOS_SCRUBBER;
    return acotarMinutosScrubber(ajustado);
  });

  const paleta = PALETA_FENOMENOS_POR_TEMA[tema];
  const claseHudTema = tema === 'rojo' ? 'hud-rojo' : tema === 'claro' ? 'hud-claro' : 'hud-oscuro';

  // Instante evaluado por el scrubber (anclado a fechaMediodiaCivil, inmune al reloj por segundo del Time-Lapse)
  const fechaScrubber = useMemo(
    () => new Date(fechaMediodiaCivil.getTime() + desfaseMinutos * MS_POR_MINUTO),
    [fechaMediodiaCivil, desfaseMinutos]
  );

  // Evaluación instantánea O(1) para el instante del scrubber
  const snapshot = useMemo(
    () => calcularSnapshotJupiterSaturno(fechaScrubber, coordinates.timezone),
    [fechaScrubber, coordinates.timezone]
  );

  // Tabla de eventos galileanos del día civil memoizada estrictamente por día civil + zona IANA
  const eventosDia = useMemo(
    () => calcularEventosGalileanosDia(claveDiaCivil, coordinates.timezone),
    [claveDiaCivil, coordinates.timezone]
  );

  const fechaLocalCorta = useMemo(
    () => formatearFechaCortaEnZona(fechaScrubber, coordinates.timezone),
    [fechaScrubber, coordinates.timezone]
  );

  const ajustarDesfase = useCallback((deltaMinutos: number) => {
    setDesfaseMinutos((prev) => acotarMinutosScrubber(prev + deltaMinutos));
  }, []);

  const restablecerScrubber = useCallback(() => {
    const diffMin = Math.round(
      (fechaSeleccionada.getTime() - fechaMediodiaCivil.getTime()) / MS_POR_MINUTO
    );
    const ajustado = Math.round(diffMin / PASO_MINUTOS_SCRUBBER) * PASO_MINUTOS_SCRUBBER;
    setDesfaseMinutos(acotarMinutosScrubber(ajustado));
  }, [fechaSeleccionada, fechaMediodiaCivil]);

  const manejarTecladoScrubber = useCallback(
    (evento: EventoTecladoReact<HTMLInputElement>) => {
      if (evento.key === 'ArrowLeft') {
        evento.preventDefault();
        ajustarDesfase(-PASO_MINUTOS_SCRUBBER);
      } else if (evento.key === 'ArrowRight') {
        evento.preventDefault();
        ajustarDesfase(PASO_MINUTOS_SCRUBBER);
      } else if (evento.key === 'Home') {
        evento.preventDefault();
        setDesfaseMinutos(-MINUTOS_MAX_SCRUBBER);
      } else if (evento.key === 'End') {
        evento.preventDefault();
        setDesfaseMinutos(MINUTOS_MAX_SCRUBBER);
      }
    },
    [ajustarDesfase]
  );

  const saltarAEvento = useCallback(
    (evento: EventoGalileanoDia) => {
      const instanteEventoMs = Date.parse(evento.instanteIsoUtc);
      if (!Number.isFinite(instanteEventoMs)) return;
      const diffMin = Math.round(
        (instanteEventoMs - fechaMediodiaCivil.getTime()) / MS_POR_MINUTO
      );
      setDesfaseMinutos(acotarMinutosScrubber(diffMin));
    },
    [fechaMediodiaCivil]
  );

  // Proyección SVG de las 4 lunas con soporte de inversión óptica newtoniana (180°)
  const lunasProyectadas = useMemo<ReadonlyArray<LunaProyectadaSvg>>(() => {
    const signoOptico = vistaInvertida ? -1 : 1;
    return snapshot.jupiter.lunas.map((luna, orden) => {
      const xSvg = Math.max(
        26,
        Math.min(ANCHO_SVG - 26, CENTRO_X + luna.xRadios * signoOptico * ESCALA_RJ_PX)
      );
      const ySvg = Math.max(
        46,
        Math.min(ALTO_SVG - 62, CENTRO_Y - luna.yRadios * signoOptico * ESCALA_RJ_PX)
      );
      const radioPx =
        luna.nombre === 'Ganímedes'
          ? 4.2
          : luna.nombre === 'Calisto'
            ? 3.8
            : luna.nombre === 'Io'
              ? 3.5
              : 3.1;
      return { luna, xSvg, ySvg, radioPx, orden };
    });
  }, [snapshot.jupiter.lunas, vistaInvertida]);

  // Etiquetas anticolisión deterministas reutilizando el motor SSOT etiquetasLienzo.ts
  const etiquetasLunas = useMemo(() => {
    const obstaculos: RectanguloObstaculoLienzo[] = [
      {
        x1: CENTRO_X - RADIO_JUPITER_X_PX - 6,
        y1: CENTRO_Y - RADIO_JUPITER_Y_PX - 6,
        x2: CENTRO_X + RADIO_JUPITER_X_PX + 6,
        y2: CENTRO_Y + RADIO_JUPITER_Y_PX + 6,
      },
    ];

    const candidatas: CajaEtiquetaLienzo[] = lunasProyectadas.map((item, idx) => {
      const arriba = idx % 2 === 0;
      const offsetY = arriba ? -26 - (idx === 2 ? 12 : 0) : 28 + (idx === 3 ? 12 : 0);
      const texto = item.luna.nombre;
      const anchoAprox = texto.length * 6.8 + 8;
      return {
        id: `luna-${item.luna.nombre}`,
        texto,
        x: item.xSvg,
        y: item.ySvg + offsetY,
        ancho: anchoAprox,
        alto: 14,
        prioridad: PRIORIDAD_ETIQUETA_LIENZO.PLANETA_SOL_LUNA - idx,
        alineacion: 'center',
        lineaBase: 'middle',
        colorTexto: paleta.textoDestacado,
        colorHalo: paleta.fondoLienzo,
        fuente: '11px monospace',
      };
    });

    const resueltas = resolverColisionesEtiquetas(
      candidatas,
      { ancho: ANCHO_SVG, alto: ALTO_SVG - 44 },
      {
        padPx: 5,
        margenBordePx: 14,
        obstaculos,
        permitirReubicacion: true,
        desplazamientoCandidatoPx: 16,
      }
    );

    const porId = new Map(resueltas.map((r) => [r.id, r]));
    return lunasProyectadas.map((item, idx) => {
      const resuelta = porId.get(`luna-${item.luna.nombre}`);
      if (resuelta) {
        return {
          luna: item,
          xEtiqueta: resuelta.xFinal,
          yEtiqueta: resuelta.yFinal,
          anclaTexto:
            resuelta.alineacionFinal === 'right'
              ? ('end' as const)
              : resuelta.alineacionFinal === 'left'
                ? ('start' as const)
                : ('middle' as const),
        };
      }
      // Respaldo garantizado para que las 4 etiquetas siempre sean legibles
      const escalonY = idx % 2 === 0 ? 34 + idx * 9 : ALTO_SVG - 58 - (idx - 1) * 9;
      return {
        luna: item,
        xEtiqueta: Math.max(44, Math.min(ANCHO_SVG - 44, item.xSvg)),
        yEtiqueta: escalonY,
        anclaTexto: 'middle' as const,
      };
    });
  }, [lunasProyectadas, paleta.fondoLienzo, paleta.textoDestacado]);

  const lunasDetras = useMemo(
    () => lunasProyectadas.filter((item) => item.luna.zRadios < 0),
    [lunasProyectadas]
  );
  const lunasDelante = useMemo(
    () => lunasProyectadas.filter((item) => item.luna.zRadios >= 0),
    [lunasProyectadas]
  );

  // Posición horizontal estimada de la Gran Mancha Roja sobre el disco de Júpiter
  const gmrPosicionX = useMemo(() => {
    if (!snapshot.jupiter.granManchaRojaVisible) return null;
    let deltaDeg = snapshot.jupiter.meridianoCentralSysIIDeg - LONGITUD_GMR_SISTEMA_II_DEG;
    if (deltaDeg > 180) deltaDeg -= 360;
    if (deltaDeg < -180) deltaDeg += 360;
    const signoOptico = vistaInvertida ? -1 : 1;
    const desplazamiento = Math.sin((deltaDeg * Math.PI) / 180) * (RADIO_JUPITER_X_PX * 0.72);
    return CENTRO_X + desplazamiento * signoOptico;
  }, [snapshot.jupiter.granManchaRojaVisible, snapshot.jupiter.meridianoCentralSysIIDeg, vistaInvertida]);

  const gmrPosicionY = vistaInvertida
    ? CENTRO_Y - RADIO_JUPITER_Y_PX * 0.34
    : CENTRO_Y + RADIO_JUPITER_Y_PX * 0.34;

  // Geometría de anillos de Saturno con garantía de grosor mínimo >= 1px en vista de canto
  const geometriaSaturno = useMemo(() => {
    const rxGlobo = 58;
    const ryGlobo = 52.3;
    const rxAnilloA = 136;
    const rxCassini = 115;
    const rxAnilloB = 109;
    const rxAnilloC = 78;

    const factorAspecto = snapshot.saturno.razonAspectoAnillo;
    const esCanto = snapshot.saturno.hemisferioVisible === 'canto';
    const inclinacionEfectiva = vistaInvertida
      ? -snapshot.saturno.inclinacionAnillosDeg
      : snapshot.saturno.inclinacionAnillosDeg;
    const frentePorAbajo = inclinacionEfectiva >= 0;

    return {
      rxGlobo,
      ryGlobo,
      rxAnilloA,
      ryAnilloA: Math.max(1, Number((rxAnilloA * factorAspecto).toFixed(2))),
      rxCassini,
      ryCassini: Math.max(1, Number((rxCassini * factorAspecto).toFixed(2))),
      rxAnilloB,
      ryAnilloB: Math.max(1, Number((rxAnilloB * factorAspecto).toFixed(2))),
      rxAnilloC,
      ryAnilloC: Math.max(1, Number((rxAnilloC * factorAspecto).toFixed(2))),
      esCanto,
      frentePorAbajo,
      diametroAnillosArcsec: Number((snapshot.saturno.diametroAngularArcsec * 2.27).toFixed(1)),
    };
  }, [snapshot.saturno, vistaInvertida]);

  const renderizarLunaSvg = (item: LunaProyectadaSvg) => {
    const { luna, xSvg, ySvg, radioPx } = item;
    const colorLuna = paleta.lunas[luna.nombre];
    const estaOculta = luna.estado === 'ocultacion_detras';
    const estaEclipsada = luna.estado === 'eclipse_sombra';
    const enTransito = luna.estado === 'transito_disco';

    return (
      <g key={luna.nombre} data-luna-galileana={luna.nombre} data-estado-luna={luna.estado}>
        {enTransito && (
          <circle
            cx={xSvg}
            cy={ySvg}
            r={radioPx + 3.5}
            fill="none"
            stroke={paleta.lunaTransitoAro}
            strokeWidth={1.25}
          />
        )}
        {estaOculta ? (
          <circle
            cx={xSvg}
            cy={ySvg}
            r={radioPx + 1}
            fill="none"
            stroke={paleta.lunaOcultaBorde}
            strokeWidth={1.2}
            strokeDasharray="2 2"
          />
        ) : (
          <circle
            cx={xSvg}
            cy={ySvg}
            r={radioPx}
            fill={estaEclipsada ? paleta.lunaSombraRelleno : colorLuna}
            stroke={estaEclipsada ? colorLuna : paleta.fondoLienzo}
            strokeWidth={estaEclipsada ? 1.2 : 0.9}
          />
        )}
      </g>
    );
  };

  const orientacionIzquierda = vistaInvertida ? 'O' : 'E';
  const orientacionDerecha = vistaInvertida ? 'E' : 'O';
  const orientacionSuperior = vistaInvertida ? 'S' : 'N';
  const orientacionInferior = vistaInvertida ? 'N' : 'S';

  return (
    <section
      aria-label="Fenómenos planetarios de Júpiter y Saturno"
      className="space-y-3"
    >
      {/* Cabecera de subpestañas (Júpiter / Saturno) y toggle de inversión óptica */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PestanaDeslizante
          opciones={OPCIONES_PESTANA_FENOMENO}
          valorActivo={pestana}
          onChange={setPestana}
          ariaLabel="Selector de planeta en fenómenos planetarios"
          idPanelDestino={idPanelPestana}
          alturaTactilCompleta
          className="flex-1 min-w-0 w-full sm:w-auto sm:min-w-[240px]"
        />

        <button
          type="button"
          aria-pressed={vistaInvertida}
          onClick={() => setVistaInvertida((prev) => !prev)}
          className={`foco-editorial inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipControl(
            tema,
            vistaInvertida
          )}`}
        >
          <FlipVertical2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{vistaInvertida ? 'Invertida (newtoniano)' : 'Vista directa'}</span>
        </button>
      </div>

      {/* Visor SVG instrumental NASA/JPL */}
      <div
        id={idPanelPestana}
        role="tabpanel"
        aria-label={
          pestana === 'jupiter'
            ? 'Configuración de las lunas galileanas de Júpiter'
            : 'Inclinación y apertura de los anillos de Saturno'
        }
        className="space-y-3"
      >
        <div
          data-fenomenos-visor="true"
          className={`superficie-hud hud-esquinas ${claseHudTema} rounded-2xl p-3 sm:p-4 space-y-2.5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="etiqueta-telemetria text-[10px] text-[var(--acento-texto)]">
              {pestana === 'jupiter'
                ? 'Telemetría Galileana · Escala Rj'
                : 'Geometría de Anillos · IAU'}
            </span>
            <span className="dato-tabular text-[var(--texto-secundario)]">
              {fechaLocalCorta} · {snapshot.horaLocalTexto} ({coordinates.timezone})
            </span>
          </div>

          {pestana === 'jupiter' ? (
            <svg
              viewBox={`0 0 ${ANCHO_SVG} ${ALTO_SVG}`}
              role="img"
              aria-label={`Diagrama instrumental de Júpiter y sus cuatro lunas galileanas a las ${snapshot.horaLocalTexto} (${coordinates.timezone}), vista ${
                vistaInvertida ? 'invertida newtoniana' : 'directa'
              }. Io a ${snapshot.jupiter.lunas[0]?.distanciaAparenteRadios.toFixed(1)} radios jovianos, Europa a ${snapshot.jupiter.lunas[1]?.distanciaAparenteRadios.toFixed(1)}, Ganímedes a ${snapshot.jupiter.lunas[2]?.distanciaAparenteRadios.toFixed(1)} y Calisto a ${snapshot.jupiter.lunas[3]?.distanciaAparenteRadios.toFixed(1)}.`}
              className="w-full h-auto rounded-xl border border-[var(--borde-sutil)] select-none block"
              style={{ backgroundColor: paleta.fondoLienzo }}
            >
              <defs>
                <clipPath id={idClipJupiter}>
                  <ellipse
                    cx={CENTRO_X}
                    cy={CENTRO_Y}
                    rx={RADIO_JUPITER_X_PX}
                    ry={RADIO_JUPITER_Y_PX}
                  />
                </clipPath>
              </defs>

              {/* Fondo y retícula instrumental de 1 px */}
              <rect x={0} y={0} width={ANCHO_SVG} height={ALTO_SVG} fill={paleta.fondoLienzo} />
              <line
                x1={20}
                y1={CENTRO_Y}
                x2={ANCHO_SVG - 20}
                y2={CENTRO_Y}
                stroke={paleta.rejilla}
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              <line
                x1={CENTRO_X}
                y1={20}
                x2={CENTRO_X}
                y2={ALTO_SVG - 46}
                stroke={paleta.rejilla}
                strokeWidth={1}
                strokeDasharray="3 4"
              />

              {/* Marcas cardinales de orientación óptica */}
              <text
                x={22}
                y={CENTRO_Y - 8}
                fill={paleta.textoGuia}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="start"
              >
                {orientacionIzquierda}
              </text>
              <text
                x={ANCHO_SVG - 22}
                y={CENTRO_Y - 8}
                fill={paleta.textoGuia}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="end"
              >
                {orientacionDerecha}
              </text>
              <text
                x={CENTRO_X + 6}
                y={26}
                fill={paleta.textoGuia}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="start"
              >
                {orientacionSuperior}
              </text>
              <text
                x={CENTRO_X + 6}
                y={ALTO_SVG - 50}
                fill={paleta.textoGuia}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="start"
              >
                {orientacionInferior}
              </text>

              {/* Lunas por detrás del disco (Z < 0) */}
              {lunasDetras.map(renderizarLunaSvg)}

              {/* Disco achatado de Júpiter con bandas ecuatoriales y Gran Mancha Roja */}
              <g data-disco-jupiter="true">
                <ellipse
                  cx={CENTRO_X}
                  cy={CENTRO_Y}
                  rx={RADIO_JUPITER_X_PX}
                  ry={RADIO_JUPITER_Y_PX}
                  fill={paleta.jupiterBase}
                />
                <g clipPath={`url(#${idClipJupiter})`}>
                  <rect
                    x={CENTRO_X - RADIO_JUPITER_X_PX - 2}
                    y={CENTRO_Y - RADIO_JUPITER_Y_PX * 0.52}
                    width={RADIO_JUPITER_X_PX * 2 + 4}
                    height={RADIO_JUPITER_Y_PX * 0.28}
                    fill={paleta.jupiterBandaOscura}
                    opacity={0.78}
                  />
                  <rect
                    x={CENTRO_X - RADIO_JUPITER_X_PX - 2}
                    y={CENTRO_Y - RADIO_JUPITER_Y_PX * 0.16}
                    width={RADIO_JUPITER_X_PX * 2 + 4}
                    height={RADIO_JUPITER_Y_PX * 0.32}
                    fill={paleta.jupiterBandaClara}
                    opacity={0.55}
                  />
                  <rect
                    x={CENTRO_X - RADIO_JUPITER_X_PX - 2}
                    y={CENTRO_Y + RADIO_JUPITER_Y_PX * 0.22}
                    width={RADIO_JUPITER_X_PX * 2 + 4}
                    height={RADIO_JUPITER_Y_PX * 0.28}
                    fill={paleta.jupiterBandaOscura}
                    opacity={0.82}
                  />
                  {gmrPosicionX !== null && (
                    <ellipse
                      data-gmr-visible="true"
                      cx={gmrPosicionX}
                      cy={gmrPosicionY}
                      rx={2.8}
                      ry={1.7}
                      fill={paleta.jupiterGmr}
                      stroke={paleta.jupiterGmrBorde}
                      strokeWidth={0.55}
                    />
                  )}
                </g>
                <ellipse
                  cx={CENTRO_X}
                  cy={CENTRO_Y}
                  rx={RADIO_JUPITER_X_PX}
                  ry={RADIO_JUPITER_Y_PX}
                  fill="none"
                  stroke={paleta.jupiterBorde}
                  strokeWidth={1}
                />
              </g>

              {/* Lunas delante del disco o en tránsito (Z >= 0) */}
              {lunasDelante.map(renderizarLunaSvg)}

              {/* Etiquetas anticolisión y líneas guía */}
              {etiquetasLunas.map(({ luna: item, xEtiqueta, yEtiqueta, anclaTexto }) => (
                <g key={`etiqueta-${item.luna.nombre}`}>
                  <line
                    x1={item.xSvg}
                    y1={item.ySvg}
                    x2={xEtiqueta}
                    y2={yEtiqueta > item.ySvg ? yEtiqueta - 8 : yEtiqueta + 7}
                    stroke={paleta.lunaLineaGuia}
                    strokeWidth={0.85}
                  />
                  <text
                    x={xEtiqueta}
                    y={yEtiqueta}
                    fill={paleta.textoDestacado}
                    fontSize="11"
                    fontFamily="monospace"
                    textAnchor={anclaTexto}
                    dominantBaseline="middle"
                  >
                    {item.luna.nombre}
                  </text>
                </g>
              ))}

              {/* Línea graduada de distancia en radios jovianos (±15 Rj resaltado, extensión ±25 Rj) */}
              <g data-regla-rj="true">
                <line
                  x1={CENTRO_X - 25 * ESCALA_RJ_PX}
                  y1={ALTO_SVG - 28}
                  x2={CENTRO_X + 25 * ESCALA_RJ_PX}
                  y2={ALTO_SVG - 28}
                  stroke={paleta.reglaSecundaria}
                  strokeWidth={1}
                />
                <line
                  x1={CENTRO_X - 15 * ESCALA_RJ_PX}
                  y1={ALTO_SVG - 28}
                  x2={CENTRO_X + 15 * ESCALA_RJ_PX}
                  y2={ALTO_SVG - 28}
                  stroke={paleta.reglaPrincipal}
                  strokeWidth={1.5}
                />
                {MARCAS_REGLA_RJ.map((rj) => {
                  const xMarca = CENTRO_X + rj * ESCALA_RJ_PX;
                  const esRangoPrincipal = Math.abs(rj) <= 15;
                  const mostrarTexto = rj === 0 || Math.abs(rj) === 5 || Math.abs(rj) === 10 || Math.abs(rj) === 15 || Math.abs(rj) === 25;
                  return (
                    <g key={rj}>
                      <line
                        x1={xMarca}
                        y1={ALTO_SVG - 28 - (esRangoPrincipal ? 5 : 3)}
                        x2={xMarca}
                        y2={ALTO_SVG - 28 + (esRangoPrincipal ? 5 : 3)}
                        stroke={esRangoPrincipal ? paleta.reglaPrincipal : paleta.reglaSecundaria}
                        strokeWidth={rj === 0 || Math.abs(rj) === 15 ? 1.4 : 1}
                      />
                      {mostrarTexto && (
                        <text
                          x={xMarca}
                          y={ALTO_SVG - 10}
                          fill={esRangoPrincipal ? paleta.textoDestacado : paleta.textoGuia}
                          fontSize="9.5"
                          fontFamily="monospace"
                          textAnchor="middle"
                        >
                          {rj === 0
                            ? '0'
                            : rj === 15
                              ? '+15 Rj'
                              : rj === -15
                                ? '−15 Rj'
                                : rj > 0
                                  ? `+${rj}`
                                  : `−${Math.abs(rj)}`}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            </svg>
          ) : (
            <svg
              viewBox={`0 0 ${ANCHO_SVG} ${ALTO_SVG}`}
              role="img"
              aria-label={`Diagrama instrumental de Saturno y sus anillos a las ${snapshot.horaLocalTexto} (${coordinates.timezone}). Inclinación de anillos ${snapshot.saturno.inclinacionAnillosDeg.toFixed(1)} grados, hemisferio visible ${etiquetarHemisferioSaturno(snapshot.saturno.hemisferioVisible)}, diámetro angular ${snapshot.saturno.diametroAngularArcsec.toFixed(1)} segundos de arco.`}
              className="w-full h-auto rounded-xl border border-[var(--borde-sutil)] select-none block"
              style={{ backgroundColor: paleta.fondoLienzo }}
            >
              <defs>
                <clipPath id={idClipSaturno}>
                  <ellipse
                    cx={CENTRO_X}
                    cy={CENTRO_Y}
                    rx={geometriaSaturno.rxGlobo}
                    ry={geometriaSaturno.ryGlobo}
                  />
                </clipPath>
              </defs>

              <rect x={0} y={0} width={ANCHO_SVG} height={ALTO_SVG} fill={paleta.fondoLienzo} />

              {/* Retícula ecuatorial y polar instrumental */}
              <line
                x1={32}
                y1={CENTRO_Y}
                x2={ANCHO_SVG - 32}
                y2={CENTRO_Y}
                stroke={paleta.rejilla}
                strokeWidth={1}
                strokeDasharray="3 4"
              />
              <line
                x1={CENTRO_X}
                y1={18}
                x2={CENTRO_X}
                y2={ALTO_SVG - 24}
                stroke={paleta.rejilla}
                strokeWidth={1}
                strokeDasharray="3 4"
              />

              {/* Mitad posterior de los anillos (detrás del globo) */}
              <g data-anillos-saturno="trasero">
                <path
                  d={describirArcoElipse(
                    CENTRO_X,
                    CENTRO_Y,
                    geometriaSaturno.rxAnilloA,
                    geometriaSaturno.ryAnilloA,
                    geometriaSaturno.frentePorAbajo
                  )}
                  fill="none"
                  stroke={paleta.anilloA}
                  strokeWidth={geometriaSaturno.esCanto ? 1.5 : 10}
                />
                {!geometriaSaturno.esCanto && (
                  <>
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxCassini,
                        geometriaSaturno.ryCassini,
                        geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.fondoLienzo}
                      strokeWidth={3.5}
                    />
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxAnilloB,
                        geometriaSaturno.ryAnilloB,
                        geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.anilloB}
                      strokeWidth={13}
                    />
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxAnilloC,
                        geometriaSaturno.ryAnilloC,
                        geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.anilloC}
                      strokeWidth={6}
                    />
                  </>
                )}
              </g>

              {/* Globo achatado de Saturno con bandas atmosféricas */}
              <g data-globo-saturno="true">
                <ellipse
                  cx={CENTRO_X}
                  cy={CENTRO_Y}
                  rx={geometriaSaturno.rxGlobo}
                  ry={geometriaSaturno.ryGlobo}
                  fill={paleta.saturnoGlobo}
                />
                <g clipPath={`url(#${idClipSaturno})`}>
                  <rect
                    x={CENTRO_X - geometriaSaturno.rxGlobo - 2}
                    y={CENTRO_Y - geometriaSaturno.ryGlobo * 0.45}
                    width={geometriaSaturno.rxGlobo * 2 + 4}
                    height={geometriaSaturno.ryGlobo * 0.24}
                    fill={paleta.saturnoBanda}
                    opacity={0.45}
                  />
                  <rect
                    x={CENTRO_X - geometriaSaturno.rxGlobo - 2}
                    y={CENTRO_Y + geometriaSaturno.ryGlobo * 0.16}
                    width={geometriaSaturno.rxGlobo * 2 + 4}
                    height={geometriaSaturno.ryGlobo * 0.26}
                    fill={paleta.saturnoBanda}
                    opacity={0.48}
                  />
                  <line
                    x1={CENTRO_X - geometriaSaturno.rxGlobo}
                    y1={
                      geometriaSaturno.frentePorAbajo
                        ? CENTRO_Y + Math.max(2, geometriaSaturno.ryAnilloB * 0.45)
                        : CENTRO_Y - Math.max(2, geometriaSaturno.ryAnilloB * 0.45)
                    }
                    x2={CENTRO_X + geometriaSaturno.rxGlobo}
                    y2={
                      geometriaSaturno.frentePorAbajo
                        ? CENTRO_Y + Math.max(2, geometriaSaturno.ryAnilloB * 0.45)
                        : CENTRO_Y - Math.max(2, geometriaSaturno.ryAnilloB * 0.45)
                    }
                    stroke={paleta.saturnoSombraAnillo}
                    strokeWidth={geometriaSaturno.esCanto ? 1.5 : 4}
                  />
                </g>
                <ellipse
                  cx={CENTRO_X}
                  cy={CENTRO_Y}
                  rx={geometriaSaturno.rxGlobo}
                  ry={geometriaSaturno.ryGlobo}
                  fill="none"
                  stroke={paleta.saturnoBorde}
                  strokeWidth={1}
                />
              </g>

              {/* Mitad frontal de los anillos (delante del globo) */}
              <g data-anillos-saturno="frontal">
                {geometriaSaturno.esCanto ? (
                  <line
                    data-anillos-canto="true"
                    x1={CENTRO_X - geometriaSaturno.rxAnilloA}
                    y1={CENTRO_Y}
                    x2={CENTRO_X + geometriaSaturno.rxAnilloA}
                    y2={CENTRO_Y}
                    stroke={paleta.anilloFilamento}
                    strokeWidth={1.6}
                  />
                ) : (
                  <>
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxAnilloA,
                        geometriaSaturno.ryAnilloA,
                        !geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.anilloA}
                      strokeWidth={10}
                    />
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxCassini,
                        geometriaSaturno.ryCassini,
                        !geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.fondoLienzo}
                      strokeWidth={3.5}
                    />
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxAnilloB,
                        geometriaSaturno.ryAnilloB,
                        !geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.anilloB}
                      strokeWidth={13}
                    />
                    <path
                      d={describirArcoElipse(
                        CENTRO_X,
                        CENTRO_Y,
                        geometriaSaturno.rxAnilloC,
                        geometriaSaturno.ryAnilloC,
                        !geometriaSaturno.frentePorAbajo
                      )}
                      fill="none"
                      stroke={paleta.anilloC}
                      strokeWidth={6}
                    />
                  </>
                )}
              </g>

              {/* Anotaciones técnicas de apertura y escala */}
              <text
                x={24}
                y={28}
                fill={paleta.textoGuia}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="start"
              >
                B = {snapshot.saturno.inclinacionAnillosDeg >= 0 ? '+' : ''}
                {snapshot.saturno.inclinacionAnillosDeg.toFixed(1)}°
              </text>
              <text
                x={ANCHO_SVG - 24}
                y={28}
                fill={paleta.textoDestacado}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="end"
              >
                {etiquetarHemisferioSaturno(snapshot.saturno.hemisferioVisible)}
              </text>

              {/* Regla angular inferior del diámetro de anillos */}
              <line
                x1={CENTRO_X - geometriaSaturno.rxAnilloA}
                y1={ALTO_SVG - 24}
                x2={CENTRO_X + geometriaSaturno.rxAnilloA}
                y2={ALTO_SVG - 24}
                stroke={paleta.reglaPrincipal}
                strokeWidth={1.25}
              />
              <line
                x1={CENTRO_X - geometriaSaturno.rxAnilloA}
                y1={ALTO_SVG - 29}
                x2={CENTRO_X - geometriaSaturno.rxAnilloA}
                y2={ALTO_SVG - 19}
                stroke={paleta.reglaPrincipal}
                strokeWidth={1.25}
              />
              <line
                x1={CENTRO_X + geometriaSaturno.rxAnilloA}
                y1={ALTO_SVG - 29}
                x2={CENTRO_X + geometriaSaturno.rxAnilloA}
                y2={ALTO_SVG - 19}
                stroke={paleta.reglaPrincipal}
                strokeWidth={1.25}
              />
              <text
                x={CENTRO_X}
                y={ALTO_SVG - 9}
                fill={paleta.textoDestacado}
                fontSize="10"
                fontFamily="monospace"
                textAnchor="middle"
              >
                Envergadura anillos ≈ {geometriaSaturno.diametroAnillosArcsec.toFixed(1)}&quot; ·
                Globo {snapshot.saturno.diametroAngularArcsec.toFixed(1)}&quot;
              </text>
            </svg>
          )}
        </div>

        {/* Scrubber horario ±24 h (O(1) aislado del Time-Lapse de la Bóveda) */}
        <div
          className={`superficie-elevada rounded-2xl border border-[var(--borde-sutil)] p-3.5 space-y-2.5 ${
            tema === 'rojo' ? 'bg-[#000000] border-[#991b1b]' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)]">
                Control horario (±24 h · {coordinates.timezone})
              </p>
              <p className="dato-tabular font-mono text-sm font-semibold text-[var(--texto-principal)]">
                {snapshot.horaLocalTexto}{' '}
                <span className="text-xs font-normal text-[var(--texto-secundario)]">
                  ({formatearDesfaseHoras(desfaseMinutos)})
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => ajustarDesfase(-60)}
                aria-label="Retroceder una hora en fenómenos planetarios"
                className={`foco-editorial dato-tabular inline-flex items-center gap-1 px-2.5 min-h-11 rounded-xl border text-xs font-mono whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipControl(
                  tema,
                  false
                )}`}
              >
                <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>−1 h</span>
              </button>

              <button
                type="button"
                onClick={restablecerScrubber}
                className={`foco-editorial inline-flex items-center gap-1.5 px-3 min-h-11 rounded-xl border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipControl(
                  tema,
                  false
                )}`}
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ahora</span>
              </button>

              <button
                type="button"
                onClick={() => ajustarDesfase(60)}
                aria-label="Avanzar una hora en fenómenos planetarios"
                className={`foco-editorial dato-tabular inline-flex items-center gap-1 px-2.5 min-h-11 rounded-xl border text-xs font-mono whitespace-nowrap cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseChipControl(
                  tema,
                  false
                )}`}
              >
                <span>+1 h</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor={idScrubber} className="sr-only">
              Desplazamiento horario en fenómenos planetarios (±24 horas)
            </label>
            <input
              id={idScrubber}
              type="range"
              min={-MINUTOS_MAX_SCRUBBER}
              max={MINUTOS_MAX_SCRUBBER}
              step={PASO_MINUTOS_SCRUBBER}
              value={desfaseMinutos}
              onChange={(evento) => setDesfaseMinutos(acotarMinutosScrubber(Number(evento.target.value)))}
              onKeyDown={manejarTecladoScrubber}
              aria-label="Desplazamiento horario en fenómenos planetarios (±24 horas)"
              className={`rango-hud foco-editorial w-full min-h-11 ${
                tema === 'rojo' ? 'text-[#ef4444]' : 'text-[var(--acento-principal)]'
              }`}
            />
            <div className="dato-tabular flex items-center justify-between font-mono text-[10px] text-[var(--texto-secundario)]">
              <span>−24 h</span>
              <span>Mediodía civil</span>
              <span>+24 h</span>
            </div>
          </div>
        </div>

        {/* Consola de telemetría tabular según pestaña activa */}
        {pestana === 'jupiter' ? (
          <div className="space-y-3">
            <div
              className={`superficie-hud hud-esquinas ${claseHudTema} rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3`}
            >
              <div className="min-w-0">
                <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                  Meridiano Central (Sist. II)
                </p>
                <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                  <NumeroAnimado
                    valor={snapshot.jupiter.meridianoCentralSysIIDeg}
                    decimales={1}
                    sufijo="°"
                  />
                </p>
              </div>
              <div className="min-w-0">
                <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                  Gran Mancha Roja
                </p>
                <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                  {snapshot.jupiter.granManchaRojaVisible ? 'Visible' : 'Cara oculta'}
                </p>
              </div>
              <div className="min-w-0">
                <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                  Diámetro Angular
                </p>
                <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                  <NumeroAnimado
                    valor={snapshot.jupiter.diametroAngularArcsec}
                    decimales={1}
                    sufijo='"'
                  />
                </p>
              </div>
            </div>

            {/* Estado instantáneo de las 4 lunas galileanas */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {snapshot.jupiter.lunas.map((luna) => (
                <div
                  key={luna.nombre}
                  className={`min-w-0 rounded-xl border p-2.5 space-y-1.5 ${
                    tema === 'rojo'
                      ? 'border-[#991b1b] bg-[#000000]'
                      : 'border-[var(--borde-sutil)] bg-[var(--superficie-elevada)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 min-w-0">
                    <span className="font-display text-xs font-semibold text-[var(--texto-principal)] flex items-center gap-1.5 min-w-0 truncate">
                      <span
                        aria-hidden="true"
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: paleta.lunas[luna.nombre] }}
                      />
                      <span className="truncate">{luna.nombre}</span>
                    </span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${obtenerClaseBadgeEstadoLuna(
                        tema,
                        luna.estado
                      )}`}
                    >
                      {etiquetarEstadoLuna(luna.estado)}
                    </span>
                  </div>
                  <p className="dato-tabular font-mono text-[11px] text-[var(--texto-secundario)] truncate">
                    Elongación: {luna.distanciaAparenteRadios.toFixed(1)} Rj
                  </p>
                </div>
              ))}
            </div>

            {/* Tabla de eventos galileanos del día civil (memoizada por claveDiaCivil + zona IANA) */}
            <div
              className={`superficie-elevada rounded-2xl border p-3.5 space-y-2.5 ${
                tema === 'rojo' ? 'bg-[#000000] border-[#991b1b]' : 'border-[var(--borde-sutil)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="etiqueta-telemetria text-[10px] text-[var(--texto-secundario)] flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[var(--acento-texto)]" aria-hidden="true" />
                  <span>Eventos galileanos del día ({claveDiaCivil})</span>
                </h3>
                <span className="dato-tabular font-mono text-[10px] text-[var(--texto-secundario)]">
                  {eventosDia.length} {eventosDia.length === 1 ? 'evento' : 'eventos'} ·{' '}
                  {coordinates.timezone}
                </span>
              </div>

              {eventosDia.length === 0 ? (
                <p className="text-xs text-[var(--texto-secundario)]">
                  No se registran inicios ni finales de tránsito u ocultación para este día civil.
                </p>
              ) : (
                <ul className="space-y-1.5" aria-label="Lista de eventos galileanos del día civil">
                  {eventosDia.map((ev) => (
                    <li key={ev.id}>
                      <button
                        type="button"
                        onClick={() => saltarAEvento(ev)}
                        className={`foco-editorial w-full min-h-11 px-3 py-2 rounded-xl border text-left flex flex-wrap items-center justify-between gap-2 cursor-pointer transition-colors motion-reduce:transition-none ${
                          tema === 'rojo'
                            ? 'border-[#991b1b] bg-[#000000] hover:border-[#ef4444]'
                            : 'border-[var(--borde-sutil)] bg-[var(--superficie-panel)]/70 hover:border-[var(--borde-activo)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="dato-tabular font-mono text-xs font-semibold text-[var(--texto-principal)] shrink-0">
                            {ev.horaLocalTexto}
                          </span>
                          <span className="text-xs text-[var(--texto-secundario)] truncate">
                            {ev.descripcion}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${obtenerClaseBadgeTipoEvento(
                            tema,
                            ev.tipo
                          )}`}
                        >
                          {ev.luna}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div
            className={`superficie-hud hud-esquinas ${claseHudTema} rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3`}
          >
            <div className="min-w-0">
              <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                Apertura Anillos
              </p>
              <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                <NumeroAnimado
                  valor={snapshot.saturno.inclinacionAnillosDeg}
                  decimales={1}
                  sufijo="°"
                />
              </p>
            </div>
            <div className="min-w-0">
              <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                Hemisferio Visible
              </p>
              <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                {etiquetarHemisferioSaturno(snapshot.saturno.hemisferioVisible)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                Diámetro Angular
              </p>
              <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                <NumeroAnimado
                  valor={snapshot.saturno.diametroAngularArcsec}
                  decimales={1}
                  sufijo='"'
                />
              </p>
            </div>
            <div className="min-w-0">
              <p className="etiqueta-telemetria text-[9px] text-[var(--texto-secundario)] truncate">
                Razón de Aspecto
              </p>
              <p className="dato-telemetria-xl text-xl sm:text-2xl text-[var(--texto-principal)] mt-1">
                <NumeroAnimado
                  valor={snapshot.saturno.razonAspectoAnillo}
                  decimales={2}
                />
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

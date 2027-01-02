import { describe, expect, it } from 'vitest';
import { CATALOGO_MESSIER } from '../../../data/messier110';
import { CATALOGO_NGC_IC_CURADO } from '../../../data/ngcIcCurado';
import type {
  EstadoObservabilidadReal,
  EvaluacionObservabilidadObjeto,
  FiltroObservabilidadCatalogo,
  PerfilHorizonteLocal,
} from '../../../types/astronomy';
import type { PuntoHorizontalCarta, PuntoPlanoCarta } from '../../../types/starChart';
import {
  calcularPoligonoHorizonteCarta,
  construirPaletaCartaEstelar,
  filtrarYEnriquecerObjetosCarta,
  generarClaveMemoCartaObservabilidad,
  PASO_HORIZONTE_CARTA_DEFECTO,
} from '../cartaEstelarAvanzada';
import { ETIQUETA_ESTADO_OBSERVABILIDAD } from '../observabilidadReal';
import { PERFIL_HORIZONTE_DESPEJADO } from '../perfilHorizonte';

const DEG_A_RAD = Math.PI / 180;

function crearProyectorEstereografico(opciones?: {
  espejoEsteOeste?: boolean;
  omitirAzimuts?: ReadonlySet<number>;
}): (punto: PuntoHorizontalCarta) => PuntoPlanoCarta | null {
  const signoX = opciones?.espejoEsteOeste === false ? 1 : -1;
  const centro = 300;
  const radioDisco = 240;

  return ({ azimutGrados, altitudGrados }) => {
    if (opciones?.omitirAzimuts?.has(Math.round(azimutGrados))) {
      return null;
    }
    const r = radioDisco * Math.tan(((90 - altitudGrados) / 2) * DEG_A_RAD);
    const azRad = azimutGrados * DEG_A_RAD;
    return {
      x: centro + signoX * r * Math.sin(azRad),
      y: centro - r * Math.cos(azRad),
    };
  };
}

function crearEvaluacionSintetica(
  id: string,
  catalogo: 'messier' | 'ngc_ic',
  estado: EstadoObservabilidadReal,
  altitudMaximaGrados = 42
): EvaluacionObservabilidadObjeto {
  const observableEstaNoche =
    estado === 'facil' || estado === 'moderada' || estado === 'parcial_horizonte';

  return {
    id,
    catalogo,
    estado,
    etiquetaCorta: ETIQUETA_ESTADO_OBSERVABILIDAD[estado],
    motivoPrincipal: 'Evaluación sintética de prueba',
    observableEstaNoche,
    altitudMaximaGrados,
    altitudHorizonteEnCulminacionGrados: estado === 'oculta_horizonte' ? 50 : 0,
    horaCulminacion: '23:30',
    ventanaInicioHora: observableEstaNoche ? '21:30' : null,
    ventanaFinHora: observableEstaNoche ? '02:00' : null,
    magnitudAparente: 6.5,
    magnitudLimiteEstimada: 10.2,
    margenMagnitud: estado === 'reto_cielo_equipo' ? -0.4 : 3.1,
    penalizacionExtensionMag: 0,
    riesgoLunarEtiqueta: 'Bajo',
  };
}

function extraerCanalesRgb(color: string): { r: number; g: number; b: number } {
  const limpio = color.trim().toLowerCase();
  const hexLargo = /^#([0-9a-f]{6})$/.exec(limpio);
  if (hexLargo) {
    const valor = hexLargo[1];
    return {
      r: Number.parseInt(valor.slice(0, 2), 16),
      g: Number.parseInt(valor.slice(2, 4), 16),
      b: Number.parseInt(valor.slice(4, 6), 16),
    };
  }

  const hexCorto = /^#([0-9a-f]{3})$/.exec(limpio);
  if (hexCorto) {
    const valor = hexCorto[1];
    return {
      r: Number.parseInt(valor[0] + valor[0], 16),
      g: Number.parseInt(valor[1] + valor[1], 16),
      b: Number.parseInt(valor[2] + valor[2], 16),
    };
  }

  const rgbaMatch =
    /^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*[\d.]+)?\s*\)$/.exec(
      limpio
    );
  if (rgbaMatch) {
    return {
      r: Number(rgbaMatch[1]),
      g: Number(rgbaMatch[2]),
      b: Number(rgbaMatch[3]),
    };
  }

  throw new Error(`Formato de color no reconocido en prueba de paleta: ${color}`);
}

describe('cartaEstelarAvanzada', () => {
  describe('calcularPoligonoHorizonteCarta', () => {
    it('devuelve activo=false y arrays vacíos ante perfil nulo, indefinido o despejado', () => {
      const proyectar = crearProyectorEstereografico();

      for (const perfil of [null, undefined, PERFIL_HORIZONTE_DESPEJADO] as const) {
        const resultado = calcularPoligonoHorizonteCarta({
          perfilHorizonte: perfil,
          proyectar,
        });

        expect(resultado.activo).toBe(false);
        expect(resultado.firmaPerfil).toBe('despejado');
        expect(resultado.puntosHorizonte).toEqual([]);
        expect(resultado.puntosBordeExterior).toEqual([]);
        expect(resultado.altitudMaximaGrados).toBe(0);
        expect(resultado.altitudMediaGrados).toBe(0);
      }
    });

    it('envuelve correctamente un obstáculo sobre el Norte (330° -> 30°), cierra el polígono y acota pasoGrados', () => {
      const perfilNorte: PerfilHorizonteLocal = {
        idPreset: 'personalizado',
        puntos: [
          { acimutGrados: 30, altitudGrados: 30 },
          { acimutGrados: 90, altitudGrados: 0 },
          { acimutGrados: 180, altitudGrados: 0 },
          { acimutGrados: 270, altitudGrados: 0 },
          { acimutGrados: 330, altitudGrados: 30 },
        ],
      };

      const resultado = calcularPoligonoHorizonteCarta({
        perfilHorizonte: perfilNorte,
        proyectar: crearProyectorEstereografico({ espejoEsteOeste: true }),
      });

      expect(PASO_HORIZONTE_CARTA_DEFECTO).toBe(3);
      expect(resultado.activo).toBe(true);
      // 120 segmentos => 121 vértices con cierre 0°..360°
      expect(resultado.puntosHorizonte).toHaveLength(121);
      expect(resultado.puntosBordeExterior).toHaveLength(121);
      expect(resultado.puntosHorizonte[0]).toEqual(
        resultado.puntosHorizonte[resultado.puntosHorizonte.length - 1]
      );
      expect(resultado.puntosBordeExterior[0]).toEqual(
        resultado.puntosBordeExterior[resultado.puntosBordeExterior.length - 1]
      );
      expect(resultado.altitudMaximaGrados).toBe(30);
      expect(resultado.altitudMediaGrados).toBeGreaterThan(0);
      expect(resultado.altitudMediaGrados).toBeLessThan(30);

      // En az = 0° (Norte), el vértice del horizonte debe estar más cerca del cenit que el borde 0°
      const distanciaNorteHorizonte = Math.hypot(
        resultado.puntosHorizonte[0].x - 300,
        resultado.puntosHorizonte[0].y - 300
      );
      const distanciaNorteExterior = Math.hypot(
        resultado.puntosBordeExterior[0].x - 300,
        resultado.puntosBordeExterior[0].y - 300
      );
      expect(distanciaNorteHorizonte).toBeLessThan(distanciaNorteExterior);

      // Acotación de pasoGrados fuera de [1, 15]
      const pasoGrande = calcularPoligonoHorizonteCarta({
        perfilHorizonte: perfilNorte,
        pasoGrados: 90,
        proyectar: crearProyectorEstereografico(),
      });
      // Acotado a 15° => 360 / 15 + 1 = 25 vértices
      expect(pasoGrande.puntosHorizonte).toHaveLength(25);
      expect(pasoGrande.puntosBordeExterior).toHaveLength(25);
    });

    it('mantiene paridad geométrica en modo espejo E–O y tolera valores null o NaN en proyectar', () => {
      const perfilAsimetrico: PerfilHorizonteLocal = {
        idPreset: 'personalizado',
        puntos: [
          { acimutGrados: 0, altitudGrados: 10 },
          { acimutGrados: 90, altitudGrados: 40 },
          { acimutGrados: 180, altitudGrados: 5 },
          { acimutGrados: 270, altitudGrados: 15 },
        ],
      };

      const celeste = calcularPoligonoHorizonteCarta({
        perfilHorizonte: perfilAsimetrico,
        pasoGrados: 15,
        proyectar: crearProyectorEstereografico({ espejoEsteOeste: true }),
      });
      const invertido = calcularPoligonoHorizonteCarta({
        perfilHorizonte: perfilAsimetrico,
        pasoGrados: 15,
        proyectar: crearProyectorEstereografico({ espejoEsteOeste: false }),
      });

      expect(celeste.puntosHorizonte).toHaveLength(invertido.puntosHorizonte.length);
      // Azimut 90° (índice 6 con paso 15°): simetría exacta en X respecto al centro (300)
      expect(celeste.puntosHorizonte[6].x + invertido.puntosHorizonte[6].x).toBeCloseTo(600, 6);
      expect(celeste.puntosHorizonte[6].y).toBeCloseTo(invertido.puntosHorizonte[6].y, 6);

      // Proyector con puntos nulos y NaN defensivos
      const conNulos = calcularPoligonoHorizonteCarta({
        perfilHorizonte: perfilAsimetrico,
        pasoGrados: 15,
        proyectar: (punto) => {
          if (Math.round(punto.azimutGrados) === 90) return null;
          if (Math.round(punto.azimutGrados) === 180) return { x: Number.NaN, y: 120 };
          return crearProyectorEstereografico()(punto);
        },
      });

      expect(conNulos.activo).toBe(true);
      expect(conNulos.puntosHorizonte).toHaveLength(conNulos.puntosBordeExterior.length);
      expect(conNulos.puntosHorizonte.length).toBeLessThan(celeste.puntosHorizonte.length);
      expect(conNulos.puntosHorizonte[0]).toEqual(
        conNulos.puntosHorizonte[conNulos.puntosHorizonte.length - 1]
      );
    });
  });

  describe('generarClaveMemoCartaObservabilidad', () => {
    const base = {
      claveDiaCivil: '2026-11-28',
      zonaHorariaIana: 'Europe/Madrid',
      latitud: 40.4168,
      longitud: -3.7038,
      escalaBortle: 4,
      iluminacionLunarPorcentaje: 24,
      aperturaMm: 200,
      firmaPerfilHorizonte: 'despejado',
    } as const;

    it('permanece idéntica dentro del mismo día civil y pequeñas variaciones por debajo del redondeo', () => {
      const claveInstanteA = generarClaveMemoCartaObservabilidad(base);
      const claveInstanteB = generarClaveMemoCartaObservabilidad({
        ...base,
        latitud: 40.419,
        longitud: -3.701,
        iluminacionLunarPorcentaje: 26, // 24 y 26 redondean ambos a 25%
      });

      expect(claveInstanteA).toBe(claveInstanteB);
      expect(claveInstanteA).not.toContain(':');
    });

    it('cambia ante variaciones de día civil, horizonte, Bortle, iluminación lunar (±10%) o apertura', () => {
      const claveBase = generarClaveMemoCartaObservabilidad(base);

      expect(
        generarClaveMemoCartaObservabilidad({ ...base, claveDiaCivil: '2026-11-29' })
      ).not.toBe(claveBase);
      expect(
        generarClaveMemoCartaObservabilidad({
          ...base,
          firmaPerfilHorizonte: '0:30|90:10|180:5|270:10',
        })
      ).not.toBe(claveBase);
      expect(generarClaveMemoCartaObservabilidad({ ...base, escalaBortle: 6 })).not.toBe(
        claveBase
      );
      expect(
        generarClaveMemoCartaObservabilidad({ ...base, iluminacionLunarPorcentaje: 35 })
      ).not.toBe(claveBase);
      expect(generarClaveMemoCartaObservabilidad({ ...base, aperturaMm: 130 })).not.toBe(
        claveBase
      );

      const claveVistaNull = generarClaveMemoCartaObservabilidad({ ...base, aperturaMm: null });
      const claveVista7mm = generarClaveMemoCartaObservabilidad({ ...base, aperturaMm: 7 });
      expect(claveVistaNull).toBe(claveVista7mm);
      expect(claveVistaNull).toContain('|avista|');
    });
  });

  describe('filtrarYEnriquecerObjetosCarta', () => {
    it('recorre el tamaño real de Messier (110) + NGC/IC (78), aplica los 5 filtros y degrada IDs ausentes a sin_datos', () => {
      expect(CATALOGO_MESSIER).toHaveLength(110);
      expect(CATALOGO_NGC_IC_CURADO).toHaveLength(78);

      const estadosCiclo: readonly EstadoObservabilidadReal[] = [
        'facil',
        'moderada',
        'reto_cielo_equipo',
        'parcial_horizonte',
        'oculta_horizonte',
        'no_alcanza_horizonte',
      ];

      const evalMessier: Record<string, EvaluacionObservabilidadObjeto> = {};
      CATALOGO_MESSIER.forEach((obj, idx) => {
        // Omitimos intencionalmente el último objeto (M110) para verificar degradación a sin_datos
        if (idx === CATALOGO_MESSIER.length - 1) return;
        const estado = estadosCiclo[idx % estadosCiclo.length];
        evalMessier[obj.id] = crearEvaluacionSintetica(obj.id, 'messier', estado);
      });

      const evalNgcIc: EvaluacionObservabilidadObjeto[] = CATALOGO_NGC_IC_CURADO.slice(
        0,
        CATALOGO_NGC_IC_CURADO.length - 1
      ).map((obj, idx) =>
        crearEvaluacionSintetica(obj.id, 'ngc_ic', estadosCiclo[idx % estadosCiclo.length])
      );

      const totalEsperado = CATALOGO_MESSIER.length + CATALOGO_NGC_IC_CURADO.length;
      const todos = filtrarYEnriquecerObjetosCarta({
        objetosMessier: CATALOGO_MESSIER,
        objetosNgcIc: CATALOGO_NGC_IC_CURADO,
        evaluacionesMessier: evalMessier,
        evaluacionesNgcIc: evalNgcIc,
        filtro: 'todos',
        aperturaMm: null,
      });

      expect(todos.resumen.totalCatalogo).toBe(totalEsperado);
      expect(todos.resumen.totalVisibles).toBe(totalEsperado);
      expect(todos.resumen.totalOcultosPorFiltro).toBe(0);
      expect(todos.resumen.modoSimpleVista).toBe(true);

      const m110 = todos.visibles.find((item) => item.id === 'M110');
      expect(m110).toBeDefined();
      expect(m110?.estadoObservabilidad).toBe('sin_datos');
      expect(m110?.observableEstaNoche).toBe(false);
      expect(m110?.etiquetaCorta).toBe(ETIQUETA_ESTADO_OBSERVABILIDAD.sin_datos);

      const filtrosRestantes: readonly FiltroObservabilidadCatalogo[] = [
        'observables_noche',
        'facil_o_moderada',
        'reto_apertura',
        'bloqueados_horizonte',
      ];

      for (const filtro of filtrosRestantes) {
        const resultado = filtrarYEnriquecerObjetosCarta({
          objetosMessier: CATALOGO_MESSIER,
          objetosNgcIc: CATALOGO_NGC_IC_CURADO,
          evaluacionesMessier: evalMessier,
          evaluacionesNgcIc: evalNgcIc,
          filtro,
          aperturaMm: 200,
        });

        expect(resultado.resumen.filtroAplicado).toBe(filtro);
        expect(resultado.resumen.totalCatalogo).toBe(totalEsperado);
        expect(resultado.resumen.totalVisibles + resultado.resumen.totalOcultosPorFiltro).toBe(
          totalEsperado
        );
        expect(resultado.resumen.modoSimpleVista).toBe(false);
        expect(resultado.visibles.length).toBeGreaterThan(0);

        if (filtro === 'observables_noche') {
          expect(resultado.visibles.every((item) => item.observableEstaNoche)).toBe(true);
        } else if (filtro === 'facil_o_moderada') {
          expect(
            resultado.visibles.every(
              (item) =>
                item.estadoObservabilidad === 'facil' || item.estadoObservabilidad === 'moderada'
            )
          ).toBe(true);
        } else if (filtro === 'reto_apertura') {
          expect(
            resultado.visibles.every((item) => item.estadoObservabilidad === 'reto_cielo_equipo')
          ).toBe(true);
        } else if (filtro === 'bloqueados_horizonte') {
          expect(resultado.visibles.every((item) => item.ocultoPorHorizonte)).toBe(true);
          expect(resultado.visibles).toHaveLength(resultado.resumen.totalBloqueadosHorizonte);
        }
      }
    });

    it('marca modoSimpleVista=true para aperturaMm <= 7 y false para aperturaMm > 7', () => {
      const con7 = filtrarYEnriquecerObjetosCarta({
        objetosMessier: CATALOGO_MESSIER.slice(0, 2),
        objetosNgcIc: [],
        evaluacionesMessier: {},
        evaluacionesNgcIc: {},
        filtro: 'todos',
        aperturaMm: 7,
      });
      const con80 = filtrarYEnriquecerObjetosCarta({
        objetosMessier: CATALOGO_MESSIER.slice(0, 2),
        objetosNgcIc: [],
        evaluacionesMessier: {},
        evaluacionesNgcIc: {},
        filtro: 'todos',
        aperturaMm: 80,
      });

      expect(con7.resumen.modoSimpleVista).toBe(true);
      expect(con80.resumen.modoSimpleVista).toBe(false);
    });
  });

  describe('construirPaletaCartaEstelar', () => {
    it('blinda el modo rojo con fondo #000000 y canales estrictamente G === 0 y B === 0', () => {
      const paletaRoja = construirPaletaCartaEstelar('rojo');

      expect(paletaRoja.fondoLienzo).toBe('#000000');
      expect(paletaRoja.fondoCupula).toBe('#000000');
      expect(paletaRoja.esAhorroTinta).toBe(false);

      const valoresColor = [
        paletaRoja.fondoLienzo,
        paletaRoja.fondoCupula,
        paletaRoja.bordeCupula,
        paletaRoja.rejillaPrincipal,
        paletaRoja.rejillaSecundaria,
        paletaRoja.lineaHorizonteRelleno,
        paletaRoja.lineaHorizonteTrazo,
        paletaRoja.estrellaColor,
        paletaRoja.constelacionTrazo,
        paletaRoja.dsoVisibleTrazo,
        paletaRoja.dsoRetoTrazo,
        paletaRoja.etiquetaTexto,
        paletaRoja.etiquetaFondo,
        paletaRoja.cardinalTexto,
      ];

      for (const color of valoresColor) {
        expect(color.toLowerCase()).not.toContain('#fff');
        const { g, b } = extraerCanalesRgb(color);
        expect(g).toBe(0);
        expect(b).toBe(0);
      }
    });

    it('configura impresion_a4 con fondo blanco puro #ffffff y ahorro de tinta activo', () => {
      const paletaA4 = construirPaletaCartaEstelar('impresion_a4');

      expect(paletaA4.modo).toBe('impresion_a4');
      expect(paletaA4.fondoLienzo).toBe('#ffffff');
      expect(paletaA4.fondoCupula).toBe('#ffffff');
      expect(paletaA4.esAhorroTinta).toBe(true);
      expect(construirPaletaCartaEstelar('oscuro').esAhorroTinta).toBe(false);
      expect(construirPaletaCartaEstelar('claro').esAhorroTinta).toBe(false);
    });
  });
});

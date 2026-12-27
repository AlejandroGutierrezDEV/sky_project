import type {
  EstadisticasCuaderno,
  RegistroObservacion,
  ResumenCategoriaCuaderno,
} from '../types/astronomy';
import { ETIQUETA_CATEGORIA_CUADERNO } from './exportarSesion';
import {
  normalizarTextoBusqueda,
  obtenerClaveDiaRegistroEnZona,
} from './filtrosCuaderno';

export type { EstadisticasCuaderno, ResumenCategoriaCuaderno };

const ORDEN_PRIORIDAD_CATEGORIAS: Readonly<Record<string, number>> = {
  messier: 0,
  planeta: 1,
  luna: 2,
  estrella: 3,
  constelacion: 4,
};

function resolverEtiquetaCategoria(categoria: string): string {
  if (categoria in ETIQUETA_CATEGORIA_CUADERNO) {
    return ETIQUETA_CATEGORIA_CUADERNO[
      categoria as RegistroObservacion['categoriaAstro']
    ];
  }
  const limpia = categoria.trim();
  if (limpia.length === 0) return 'Otra';
  return `${limpia[0].toUpperCase()}${limpia.slice(1)}`;
}

/**
 * Calcula estadísticas agregadas del Cuaderno de Campo de forma pura y defensiva:
 * - Cero `NaN` ni divisiones por cero sobre colecciones vacías.
 * - Noches únicas (`YYYY-MM-DD`) evaluadas estrictamente en la zona horaria IANA explícita.
 * - `seeingMedio` calculado exclusivamente sobre registros con valoración numérica válida (`1..5`).
 * - Distribución de categorías ordenada por frecuencia descendente.
 */
export function calcularEstadisticasCuaderno(
  registros: readonly Partial<RegistroObservacion>[],
  zonaHorariaIana?: string
): EstadisticasCuaderno {
  const totalRegistros = registros.length;

  if (totalRegistros === 0) {
    return {
      totalRegistros: 0,
      nochesRegistradas: 0,
      seeingMedio: null,
      categoriaPrincipal: null,
      distribucionCategorias: [],
      astrosUnicos: 0,
    };
  }

  const nochesUnicas = new Set<string>();
  const astrosUnicos = new Set<string>();
  const conteoCategorias = new Map<string, number>();

  let sumaSeeing = 0;
  let totalConSeeingValido = 0;

  for (const registro of registros) {
    const claveDia = obtenerClaveDiaRegistroEnZona(registro, zonaHorariaIana);
    if (claveDia) {
      nochesUnicas.add(claveDia);
    }

    const claveAstroCruda =
      typeof registro.astroId === 'string' && registro.astroId.trim().length > 0
        ? registro.astroId
        : typeof registro.nombreAstro === 'string'
          ? registro.nombreAstro
          : '';
    const claveAstro = normalizarTextoBusqueda(claveAstroCruda);
    if (claveAstro.length > 0) {
      astrosUnicos.add(claveAstro);
    }

    if (
      typeof registro.seeing === 'number' &&
      Number.isFinite(registro.seeing) &&
      registro.seeing >= 1 &&
      registro.seeing <= 5
    ) {
      sumaSeeing += registro.seeing;
      totalConSeeingValido += 1;
    }

    if (
      typeof registro.categoriaAstro === 'string' &&
      registro.categoriaAstro.trim().length > 0
    ) {
      const cat = normalizarTextoBusqueda(registro.categoriaAstro);
      if (cat.length > 0) {
        conteoCategorias.set(cat, (conteoCategorias.get(cat) ?? 0) + 1);
      }
    }
  }

  const seeingMedio =
    totalConSeeingValido > 0
      ? Number((sumaSeeing / totalConSeeingValido).toFixed(2))
      : null;

  const distribucionCategorias: ResumenCategoriaCuaderno[] = Array.from(
    conteoCategorias.entries()
  )
    .map(([categoria, cantidad]) => ({
      categoria,
      etiqueta: resolverEtiquetaCategoria(categoria),
      cantidad,
      porcentaje: Number(((cantidad / totalRegistros) * 100).toFixed(1)),
    }))
    .sort((a, b) => {
      if (b.cantidad !== a.cantidad) return b.cantidad - a.cantidad;
      const prioA = ORDEN_PRIORIDAD_CATEGORIAS[a.categoria] ?? 99;
      const prioB = ORDEN_PRIORIDAD_CATEGORIAS[b.categoria] ?? 99;
      if (prioA !== prioB) return prioA - prioB;
      return a.categoria.localeCompare(b.categoria, 'es');
    });

  return {
    totalRegistros,
    nochesRegistradas: nochesUnicas.size,
    seeingMedio,
    categoriaPrincipal: distribucionCategorias[0]?.categoria ?? null,
    distribucionCategorias,
    astrosUnicos: astrosUnicos.size,
  };
}

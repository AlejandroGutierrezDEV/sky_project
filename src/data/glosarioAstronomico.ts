/**
 * Única Fuente de Verdad (SSOT) del glosario astronómico para principiantes de SkyProject.
 * Redactado en español claro y directo para observadores que empiezan sin equipo previo.
 */

export type CategoriaGlosario =
  | 'basico'
  | 'cielo_y_calidad'
  | 'optica_y_equipo'
  | 'astrofotografia';

export interface TerminoGlosarioAstronomico {
  id: string;
  termino: string;
  categoria: CategoriaGlosario;
  resumenSimple: string;
  comoTeAfectaHoy: string;
  ejemploPractico?: string;
}

export const ETIQUETAS_CATEGORIA_GLOSARIO: Readonly<Record<CategoriaGlosario, string>> = {
  basico: 'Básico',
  cielo_y_calidad: 'Cielo',
  optica_y_equipo: 'Óptica',
  astrofotografia: 'Astrofoto',
};

export const GLOSARIO_ASTRONOMICO: ReadonlyArray<TerminoGlosarioAstronomico> = [
  {
    id: 'magnitud-aparente',
    termino: 'Magnitud aparente',
    categoria: 'basico',
    resumenSimple:
      'Es la escala que mide cuánto brilla un astro visto desde la Tierra. Funciona al revés: cuanto menor o más negativo es el número, más brillante se ve.',
    comoTeAfectaHoy:
      'Te dice al instante si podrás ver un objeto a simple vista (hasta +4 en ciudad o +6,5 en campo oscuro) o si necesitarás prismáticos o telescopio.',
    ejemploPractico: 'Venus (-4,4) y Sirio (-1,46) brillan muchísimo; la galaxia de Andrómeda (+3,4) requiere cielo oscuro o prismáticos.',
  },
  {
    id: 'altitud-y-acimut',
    termino: 'Altitud y acimut',
    categoria: 'basico',
    resumenSimple:
      'Son las dos coordenadas para localizar cualquier astro en el cielo: el acimut indica hacia qué punto cardinal mirar (0° Norte, 90° Este, 180° Sur, 270° Oeste) y la altitud cuánto levantar la vista (0° horizonte, 90° cenit).',
    comoTeAfectaHoy:
      'Por debajo de 10° de altitud hay demasiada atmósfera y el objeto se ve borroso; espera a que suba por encima de 20°–30° para verlo nítido.',
    ejemploPractico: 'Un planeta en Az 180° y Alt 45° está exactamente hacia el Sur, a media altura entre el horizonte y tu cabeza.',
  },
  {
    id: 'culminacion',
    termino: 'Culminación',
    categoria: 'basico',
    resumenSimple:
      'Es el momento exacto de la noche en que un planeta, estrella o galaxia alcanza su punto más alto en el cielo al cruzar el meridiano Sur o Norte.',
    comoTeAfectaHoy:
      'Es la mejor hora para observar o fotografiar ese objeto, porque su luz atraviesa la menor capa de aire posible y el Planificador ordena tus objetivos en torno a ella.',
  },
  {
    id: 'elongacion',
    termino: 'Elongación',
    categoria: 'basico',
    resumenSimple:
      'Es la separación angular en grados entre un planeta y el Sol vistos desde la Tierra. Se usa sobre todo para Mercurio y Venus.',
    comoTeAfectaHoy:
      'Cuando Mercurio o Venus llegan a su máxima elongación están lo más alejados posible del resplandor solar y se distinguen con comodidad al anochecer o al amanecer.',
  },
  {
    id: 'eclipse-y-contactos',
    termino: 'Eclipse y contactos (P1–P4 / C1–C4)',
    categoria: 'basico',
    resumenSimple:
      'Un eclipse ocurre cuando la Luna oculta al Sol (solar) o entra en la sombra de la Tierra (lunar). Los contactos marcan el inicio, la totalidad y el final de cada fase.',
    comoTeAfectaHoy:
      'En el Simulador de Eclipses puedes adelantar cada contacto en tu hora local IANA; recuerda que los eclipses solares exigen siempre filtro homologado ISO 12312-2.',
  },
  {
    id: 'star-hopping',
    termino: 'Star-hopping (salto de estrellas)',
    categoria: 'basico',
    resumenSimple:
      'Técnica clásica para encontrar galaxias y nebulosas tenues saltando de una estrella brillante fácil de ver a otra más cercana al objetivo.',
    comoTeAfectaHoy:
      'Al tocar un objeto Messier en la Bóveda Celeste, ConSidera Astro dibuja automáticamente la ruta discontinua con flechas y grados para que lo localices sin montura robotizada.',
    ejemploPractico: 'Desde Alpheratz salta a Mirach y sube unos grados para dar con la galaxia de Andrómeda (M31).',
  },
  {
    id: 'escala-bortle',
    termino: 'Escala Bortle (1–9)',
    categoria: 'cielo_y_calidad',
    resumenSimple:
      'Mide la contaminación lumínica de tu lugar de observación en 9 niveles: 1 es un cielo rural prístino con la Vía Láctea deslumbrante y 9 es el centro iluminado de una gran ciudad.',
    comoTeAfectaHoy:
      'Ajustar tu clase Bortle en la barra superior adapta el Índice nocturno (0–100), la Sesión Guiada y las recomendaciones para no frustrarte buscando galaxias invisibles desde ciudad.',
  },
  {
    id: 'nelm',
    termino: 'NELM (magnitud límite visual)',
    categoria: 'cielo_y_calidad',
    resumenSimple:
      'Indica cuál es la estrella más débil que puedes distinguir a simple vista en tu cielo actual, combinando tu escala Bortle y el brillo de la Luna.',
    comoTeAfectaHoy:
      'Si tu NELM es 4,5, cualquier objeto más débil requerirá prismáticos o telescopio; en noches sin Luna y Bortle 3 tu NELM sube por encima de 6,5.',
  },
  {
    id: 'seeing',
    termino: 'Seeing atmosférico',
    categoria: 'cielo_y_calidad',
    resumenSimple:
      'Describe la estabilidad del aire en altura. Cuando hay turbulencia atmosférica, las estrellas parpadean mucho y los planetas bailan al mirarlos con aumento.',
    comoTeAfectaHoy:
      'Con mal seeing conviene bajar aumentos o priorizar cúmulos abiertos; cuando el aire está calmo (seeing 4–5 en el Cuaderno) puedes exprimir detalle en la Luna, Júpiter y Saturno.',
  },
  {
    id: 'crepusculo-y-filtro-rojo',
    termino: 'Crepúsculo astronómico y Filtro Rojo',
    categoria: 'cielo_y_calidad',
    resumenSimple:
      'La noche astronómica total empieza cuando el Sol baja más de 18° bajo el horizonte. El Filtro Rojo usa solo luz roja sobre negro puro para no deslumbrar tus ojos adaptados a la oscuridad.',
    comoTeAfectaHoy:
      'Tus pupilas tardan 20 minutos en adaptarse a la oscuridad y un solo destello blanco lo reinicia; activa el Filtro Rojo antes de salir al campo y espera al inicio de la noche astronómica.',
  },
  {
    id: 'apertura-y-focal',
    termino: 'Apertura y distancia focal',
    categoria: 'optica_y_equipo',
    resumenSimple:
      'La apertura es el diámetro del espejo o lente principal (cuanta más apertura, más luz recoge). La distancia focal es el recorrido interno de la luz y determina el aumento.',
    comoTeAfectaHoy:
      'Dividir la focal del telescopio entre la del ocular da los aumentos reales: un tubo de 1000 mm con un ocular de 25 mm ofrece 40×, ideal para empezar sin perder el objeto.',
  },
  {
    id: 'pupila-de-salida',
    termino: 'Pupila de salida',
    categoria: 'optica_y_equipo',
    resumenSimple:
      'Es el diámetro en milímetros del haz de luz que sale del ocular hacia tu ojo. Se calcula dividiendo la apertura del telescopio entre el aumento.',
    comoTeAfectaHoy:
      'El rango cómodo está entre 0,5 mm y 7 mm: por encima de 7 mm pierdes luz fuera de tu pupila y por debajo de 0,5 mm la imagen se oscurece demasiado. El Simulador te avisa si te sales.',
  },
  {
    id: 'campo-real-fov',
    termino: 'Campo real (FOV)',
    categoria: 'optica_y_equipo',
    resumenSimple:
      'Es la porción real de cielo (en grados o minutos de arco) que abarca tu ocular o el sensor de tu cámara de un extremo al otro.',
    comoTeAfectaHoy:
      'Te permite comprobar antes de salir si la Luna llena (0,5°) o las Pléyades caben enteras en tu ocular o en tu foto, usando el Simulador de Telescopio o el Estudio de Astrofotografía.',
  },
  {
    id: 'barlow-y-dawes',
    termino: 'Lente de Barlow y límite de Dawes',
    categoria: 'optica_y_equipo',
    resumenSimple:
      'Una lente de Barlow (2× o 3×) multiplica la focal y los aumentos de cualquier ocular. El límite de Dawes marca el detalle mínimo teórico que puede resolver tu apertura.',
    comoTeAfectaHoy:
      'Usa la Barlow en Luna y planetas cuando el seeing acompañe, pero recuerda que más aumento nunca supera el límite físico de resolución que impone el diámetro de tu telescopio.',
  },
  {
    id: 'regla-npf-500',
    termino: 'Regla NPF y Regla del 500',
    categoria: 'astrofotografia',
    resumenSimple:
      'Fórmulas para calcular cuántos segundos puedes dejar abierto el obturador en trípode fijo antes de que las estrellas salgan movidas como trazos por la rotación terrestre.',
    comoTeAfectaHoy:
      'La Regla NPF es mucho más precisa que la clásica Regla del 500 porque tiene en cuenta el tamaño de píxel de tu sensor, la apertura y la declinación real del objetivo en el cielo.',
  },
  {
    id: 'escala-de-placa',
    termino: 'Escala de placa y muestreo',
    categoria: 'astrofotografia',
    resumenSimple:
      'Mide cuántos segundos de arco de cielo captura cada píxel de tu cámara ("/px). Relaciona el detalle de tu sensor con la estabilidad atmosférica (seeing).',
    comoTeAfectaHoy:
      'En el Estudio de Astrofotografía te indica si tu equipo está bien muestreado, submuestreado (estrellas cuadradas) o sobremuestreado (más exigente con el guiado sin ganar detalle).',
  },
  {
    id: 'mosaico-solapamiento',
    termino: 'Mosaico y solapamiento',
    categoria: 'astrofotografia',
    resumenSimple:
      'Cuando una nebulosa o galaxia es más grande que tu encuadre, se fotografía por paneles (por ejemplo 2×2) dejando un margen común o solapamiento (15 %–25 %) para coserlos luego.',
    comoTeAfectaHoy:
      'Puedes diseñar mosaicos hasta 3×3 en el Estudio de Astrofotografía y proyectar la retícula exacta sobre la Bóveda Celeste para planificar cada panel.',
  },
  {
    id: 'tomas-calibracion',
    termino: 'Lights, Darks, Flats y Bias',
    categoria: 'astrofotografia',
    resumenSimple:
      'Las tomas Lights son las fotos del cielo; Darks, Flats y Bias son tomas rápidas de calibración que eliminan ruido térmico, viñeteo, motas de polvo y ruido electrónico al apilar.',
    comoTeAfectaHoy:
      'Con unos minutos extra de calibración al final de la sesión obtendrás cielos mucho más limpios y podrás estirar el brillo de nebulosas débiles sin sacar manchas ni bandas.',
  },
];

/**
 * Busca un término exacto por su identificador único dentro del catálogo SSOT `GLOSARIO_ASTRONOMICO`.
 */
export function obtenerTerminoGlosario(
  terminoId: string
): TerminoGlosarioAstronomico | undefined {
  const idNormalizado = terminoId.trim();
  if (!idNormalizado) {
    return undefined;
  }
  return GLOSARIO_ASTRONOMICO.find((item) => item.id === idNormalizado);
}

/**
 * Normaliza cadenas para búsqueda tolerante: minúsculas, sin tildes/diacríticos y guiones como espacio.
 */
export function normalizarTextoBusquedaGlosario(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–—_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Filtra los términos del glosario por categoría y consulta textual insensible a mayúsculas, tildes y guiones.
 */
export function filtrarTerminosGlosario(
  terminos: ReadonlyArray<TerminoGlosarioAstronomico>,
  consulta: string,
  categoria: CategoriaGlosario | 'todas' = 'todas'
): ReadonlyArray<TerminoGlosarioAstronomico> {
  const consultaNormalizada = normalizarTextoBusquedaGlosario(consulta);

  return terminos.filter((item) => {
    if (categoria !== 'todas' && item.categoria !== categoria) {
      return false;
    }

    if (!consultaNormalizada) {
      return true;
    }

    const textoBuscable = normalizarTextoBusquedaGlosario(
      [
        item.termino,
        ETIQUETAS_CATEGORIA_GLOSARIO[item.categoria],
        item.resumenSimple,
        item.comoTeAfectaHoy,
        item.ejemploPractico ?? '',
      ].join(' ')
    );

    return textoBuscable.includes(consultaNormalizada);
  });
}

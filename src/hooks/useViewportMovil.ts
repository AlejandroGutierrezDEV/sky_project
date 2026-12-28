import { useEffect, useRef, useState } from 'react';

export interface EstadoViewportMovil {
  altoVisiblePx: number;
  tecladoVirtualAbierto: boolean;
  offsetSuperiorPx: number;
  enOrientacionHorizontal: boolean;
}

export const UMBRAL_TECLADO_VIRTUAL_PX = 140;
export const VAR_CSS_ALTO_VIEWPORT_VISIBLE = '--alto-viewport-visible';
export const VAR_CSS_OFFSET_TECLADO_MOVIL = '--offset-teclado-movil';

const TIPOS_INPUT_NO_TEXTO = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

/** Conteo compartido de consumidores activos para restaurar las variables CSS al desmontar el último. */
let consumidoresActivosViewport = 0;
let valorPrevioAltoViewport: string | null = null;
let valorPrevioOffsetTeclado: string | null = null;
let ultimoAltoCssAplicado: string | null = null;
let ultimoOffsetCssAplicado: string | null = null;

function esElementoEditableActivo(elemento: Element | null): boolean {
  if (!elemento) return false;
  const etiqueta = elemento.tagName.toUpperCase();
  if (etiqueta === 'TEXTAREA' || etiqueta === 'SELECT') return true;
  if (etiqueta === 'INPUT') {
    const tipo = (elemento.getAttribute('type') ?? 'text').toLowerCase();
    return !TIPOS_INPUT_NO_TEXTO.has(tipo);
  }
  if (elemento instanceof HTMLElement) {
    if (elemento.isContentEditable) return true;
    const attrEditable = elemento.getAttribute('contenteditable');
    return attrEditable === '' || attrEditable === 'true';
  }
  return false;
}

interface LecturaViewport {
  estado: EstadoViewportMovil;
  offsetTecladoPx: number;
  anchoVisiblePx: number;
}

function leerDimensionesIniciales(): EstadoViewportMovil {
  if (typeof window === 'undefined') {
    return {
      altoVisiblePx: 0,
      tecladoVirtualAbierto: false,
      offsetSuperiorPx: 0,
      enOrientacionHorizontal: false,
    };
  }

  const vv = window.visualViewport;
  const altoVentana = Number.isFinite(window.innerHeight) ? window.innerHeight : 0;
  const anchoVentana = Number.isFinite(window.innerWidth) ? window.innerWidth : 0;
  const altoVisiblePx = Math.max(
    0,
    Math.round(vv && Number.isFinite(vv.height) ? vv.height : altoVentana)
  );
  const anchoVisiblePx = Math.max(
    0,
    Math.round(vv && Number.isFinite(vv.width) ? vv.width : anchoVentana)
  );
  const offsetSuperiorPx = Math.max(
    0,
    Math.round(vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0)
  );

  return {
    altoVisiblePx,
    tecladoVirtualAbierto: false,
    offsetSuperiorPx,
    enOrientacionHorizontal: anchoVisiblePx > altoVisiblePx && anchoVisiblePx > 0,
  };
}

function actualizarVariablesCssViewport(altoVisiblePx: number, offsetTecladoPx: number): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const estilo = document.documentElement.style;
  const nuevoAlto = altoVisiblePx > 0 ? `${altoVisiblePx}px` : '100dvh';
  const nuevoOffset = `${Math.max(0, Math.round(offsetTecladoPx))}px`;

  if (ultimoAltoCssAplicado !== nuevoAlto) {
    estilo.setProperty(VAR_CSS_ALTO_VIEWPORT_VISIBLE, nuevoAlto);
    ultimoAltoCssAplicado = nuevoAlto;
  }
  if (ultimoOffsetCssAplicado !== nuevoOffset) {
    estilo.setProperty(VAR_CSS_OFFSET_TECLADO_MOVIL, nuevoOffset);
    ultimoOffsetCssAplicado = nuevoOffset;
  }
}

function registrarConsumidorCssViewport(): void {
  if (typeof document === 'undefined' || !document.documentElement) return;
  if (consumidoresActivosViewport === 0) {
    const estilo = document.documentElement.style;
    valorPrevioAltoViewport = estilo.getPropertyValue(VAR_CSS_ALTO_VIEWPORT_VISIBLE);
    valorPrevioOffsetTeclado = estilo.getPropertyValue(VAR_CSS_OFFSET_TECLADO_MOVIL);
    ultimoAltoCssAplicado = null;
    ultimoOffsetCssAplicado = null;
  }
  consumidoresActivosViewport += 1;
}

function liberarConsumidorCssViewport(): void {
  if (consumidoresActivosViewport <= 0) return;
  consumidoresActivosViewport -= 1;
  if (consumidoresActivosViewport > 0) return;
  if (typeof document === 'undefined' || !document.documentElement) return;

  const estilo = document.documentElement.style;
  if (valorPrevioAltoViewport) {
    estilo.setProperty(VAR_CSS_ALTO_VIEWPORT_VISIBLE, valorPrevioAltoViewport);
  } else {
    estilo.removeProperty(VAR_CSS_ALTO_VIEWPORT_VISIBLE);
  }
  if (valorPrevioOffsetTeclado) {
    estilo.setProperty(VAR_CSS_OFFSET_TECLADO_MOVIL, valorPrevioOffsetTeclado);
  } else {
    estilo.removeProperty(VAR_CSS_OFFSET_TECLADO_MOVIL);
  }

  valorPrevioAltoViewport = null;
  valorPrevioOffsetTeclado = null;
  ultimoAltoCssAplicado = null;
  ultimoOffsetCssAplicado = null;
}

/**
 * Observa `window.visualViewport` (con respaldo limpio a `window.innerHeight` cuando
 * no existe, en SSR o en `jsdom`) mediante coalescencia `requestAnimationFrame`.
 * Sincroniza `--alto-viewport-visible` y `--offset-teclado-movil` en `document.documentElement`
 * y detecta la apertura del teclado virtual solo cuando la reducción de altura supera
 * `UMBRAL_TECLADO_VIRTUAL_PX` (140 px) con un campo editable enfocado.
 */
export function useViewportMovil(): EstadoViewportMovil {
  const [estado, setEstado] = useState<EstadoViewportMovil>(leerDimensionesIniciales);
  const altoMaximoPorAnchoRef = useRef<{ ancho: number; altoMaximo: number }>({
    ancho: 0,
    altoMaximo: 0,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    registrarConsumidorCssViewport();

    let rafPendiente: number | null = null;
    let ejecutandoRafSincrono = false;
    let desmontado = false;

    const calcularLecturaActual = (): LecturaViewport => {
      const vv = window.visualViewport;
      const altoVentana = Number.isFinite(window.innerHeight) ? window.innerHeight : 0;
      const anchoVentana = Number.isFinite(window.innerWidth) ? window.innerWidth : 0;

      const altoVisiblePx = Math.max(
        0,
        Math.round(vv && Number.isFinite(vv.height) ? vv.height : altoVentana)
      );
      const anchoVisiblePx = Math.max(
        0,
        Math.round(vv && Number.isFinite(vv.width) ? vv.width : anchoVentana)
      );
      const offsetSuperiorPx = Math.max(
        0,
        Math.round(vv && Number.isFinite(vv.offsetTop) ? vv.offsetTop : 0)
      );

      // Reinicia el techo de altura al cambiar el ancho (p. ej. giro vertical ↔ horizontal)
      if (Math.abs(anchoVisiblePx - altoMaximoPorAnchoRef.current.ancho) > 20) {
        altoMaximoPorAnchoRef.current = {
          ancho: anchoVisiblePx,
          altoMaximo: Math.max(altoVentana, altoVisiblePx),
        };
      } else {
        altoMaximoPorAnchoRef.current.altoMaximo = Math.max(
          altoMaximoPorAnchoRef.current.altoMaximo,
          altoVentana,
          altoVisiblePx
        );
      }

      const alturaReferencia = Math.max(altoVentana, altoMaximoPorAnchoRef.current.altoMaximo);
      const reduccionAlturaPx = vv ? Math.max(0, alturaReferencia - altoVisiblePx) : 0;
      const campoEditableEnfocado =
        typeof document !== 'undefined' && esElementoEditableActivo(document.activeElement);

      const tecladoVirtualAbierto =
        Boolean(vv) &&
        reduccionAlturaPx >= UMBRAL_TECLADO_VIRTUAL_PX &&
        campoEditableEnfocado;

      const offsetTecladoPx = tecladoVirtualAbierto
        ? Math.max(0, Math.round(reduccionAlturaPx))
        : 0;

      // En orientación horizontal evaluamos con la altura de referencia para evitar falsos
      // positivos de modo apaisado cuando el teclado virtual recorta la altura en vertical.
      const altoParaOrientacion = tecladoVirtualAbierto ? alturaReferencia : altoVisiblePx;
      const enOrientacionHorizontal =
        anchoVisiblePx > altoParaOrientacion && anchoVisiblePx > 0;

      return {
        estado: {
          altoVisiblePx,
          tecladoVirtualAbierto,
          offsetSuperiorPx,
          enOrientacionHorizontal,
        },
        offsetTecladoPx,
        anchoVisiblePx,
      };
    };

    const aplicarLectura = () => {
      rafPendiente = null;
      ejecutandoRafSincrono = false;
      if (desmontado) return;

      const lectura = calcularLecturaActual();
      actualizarVariablesCssViewport(lectura.estado.altoVisiblePx, lectura.offsetTecladoPx);

      setEstado((previo) => {
        if (
          previo.altoVisiblePx === lectura.estado.altoVisiblePx &&
          previo.tecladoVirtualAbierto === lectura.estado.tecladoVirtualAbierto &&
          previo.offsetSuperiorPx === lectura.estado.offsetSuperiorPx &&
          previo.enOrientacionHorizontal === lectura.estado.enOrientacionHorizontal
        ) {
          return previo;
        }
        return lectura.estado;
      });
    };

    const programarActualizacion = () => {
      if (desmontado || rafPendiente !== null) return;
      if (typeof window.requestAnimationFrame === 'function') {
        ejecutandoRafSincrono = true;
        const id = window.requestAnimationFrame(aplicarLectura);
        if (ejecutandoRafSincrono) {
          rafPendiente = id;
          ejecutandoRafSincrono = false;
        }
      } else {
        aplicarLectura();
      }
    };

    // Sincronización inicial inmediata
    aplicarLectura();

    const vv = window.visualViewport;
    if (vv && typeof vv.addEventListener === 'function') {
      vv.addEventListener('resize', programarActualizacion);
      vv.addEventListener('scroll', programarActualizacion);
    }
    window.addEventListener('resize', programarActualizacion);
    window.addEventListener('orientationchange', programarActualizacion);
    if (typeof document !== 'undefined') {
      document.addEventListener('focusin', programarActualizacion);
      document.addEventListener('focusout', programarActualizacion);
    }

    return () => {
      desmontado = true;
      if (rafPendiente !== null && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafPendiente);
        rafPendiente = null;
      }
      if (vv && typeof vv.removeEventListener === 'function') {
        vv.removeEventListener('resize', programarActualizacion);
        vv.removeEventListener('scroll', programarActualizacion);
      }
      window.removeEventListener('resize', programarActualizacion);
      window.removeEventListener('orientationchange', programarActualizacion);
      if (typeof document !== 'undefined') {
        document.removeEventListener('focusin', programarActualizacion);
        document.removeEventListener('focusout', programarActualizacion);
      }
      liberarConsumidorCssViewport();
    };
  }, []);

  return estado;
}

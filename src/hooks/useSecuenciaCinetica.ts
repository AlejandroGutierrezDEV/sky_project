import { useEffect, useState, type RefObject } from 'react';
import { detectarMovimientoReducido } from '../utils/movimientoCinetico';

export interface OpcionesSecuenciaCinetica {
  /** Si es true, no espera a la intersección para mostrarse */
  inmediata?: boolean;
  /** Umbral de IntersectionObserver (0..1) */
  umbral?: number;
}

export interface ResultadoSecuenciaCinetica {
  /** Indica si la secuencia ya se disparó y el contenido debe estar en estado visible */
  activa: boolean;
  /** true cuando el sistema o navegador solicita movimiento reducido */
  movimientoReducido: boolean;
}

function sanitizarUmbral(umbral: number | undefined): number {
  if (umbral === undefined || !Number.isFinite(umbral)) {
    return 0.1;
  }
  return Math.max(0, Math.min(1, umbral));
}

/**
 * Hook SSOT que gestiona el disparo único de animaciones de entrada (al montar o al
 * entrar en viewport mediante `IntersectionObserver` defensivo).
 *
 * Garantiza visibilidad inmediata (`activa: true`) cuando `prefers-reduced-motion: reduce`
 * está activo, cuando `inmediata` es `true`, o cuando `IntersectionObserver` no existe
 * (SSR / jsdom), evitando que ningún elemento quede atrapado en `opacity: 0`.
 */
export function useSecuenciaCinetica(
  refElemento?: RefObject<Element | null>,
  opciones: Readonly<OpcionesSecuenciaCinetica> = {}
): ResultadoSecuenciaCinetica {
  const { inmediata = false, umbral } = opciones;
  const umbralSeguro = sanitizarUmbral(umbral);

  const [movimientoReducido, setMovimientoReducido] = useState<boolean>(() =>
    detectarMovimientoReducido()
  );
  const [activadaPorObservador, setActivadaPorObservador] = useState<boolean>(false);

  // Escucha cambios en tiempo real en la preferencia del sistema de movimiento reducido
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }

    let consulta: MediaQueryList | undefined;
    try {
      consulta = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return undefined;
    }

    if (!consulta) {
      return undefined;
    }

    const manejarCambio = (evento: MediaQueryListEvent) => {
      setMovimientoReducido(evento.matches);
    };

    if (typeof consulta.addEventListener === 'function') {
      consulta.addEventListener('change', manejarCambio);
      return () => {
        consulta?.removeEventListener('change', manejarCambio);
      };
    }

    return undefined;
  }, []);

  const sinSoporteObservador =
    typeof window === 'undefined' || typeof IntersectionObserver === 'undefined';

  const activa = Boolean(
    inmediata || movimientoReducido || sinSoporteObservador || !refElemento || activadaPorObservador
  );

  // Disparo único por intersección cuando corresponde observar el viewport
  useEffect(() => {
    if (activa || sinSoporteObservador) {
      return undefined;
    }

    const nodo = refElemento?.current;
    if (!nodo) {
      return undefined;
    }

    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((entrada) => entrada.isIntersecting || entrada.intersectionRatio > 0)) {
          setActivadaPorObservador(true);
          observador.disconnect();
        }
      },
      { threshold: umbralSeguro }
    );

    observador.observe(nodo);

    return () => {
      observador.disconnect();
    };
  }, [activa, refElemento, sinSoporteObservador, umbralSeguro]);

  return {
    activa,
    movimientoReducido,
  };
}

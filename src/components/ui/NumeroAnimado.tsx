import { useEffect, useRef, useState } from 'react';

export interface NumeroAnimadoProps {
  /** Valor numérico objetivo. */
  valor: number;
  /** Decimales mostrados al formatear (por defecto 0). */
  decimales?: number;
  /** Duración aproximada en milisegundos (por defecto 420). */
  duracionMs?: number;
  /** Sufijo opcional (ej. '%', '°', ' mag'). */
  sufijo?: string;
  /** Clases adicionales (incluye .dato-tabular por defecto). */
  className?: string;
}

function prefiereMovimientoReducido(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function formatearNumero(valor: number, decimales: number, sufijo: string): string {
  const decimalesSeguros = Math.max(0, Math.min(6, Math.trunc(decimales)));
  return `${valor.toFixed(decimalesSeguros)}${sufijo}`;
}

/**
 * Renderiza una cifra astronómica tabular con transición suave `ease-out`
 * mediante `requestAnimationFrame` y degradación inmediata ante `prefers-reduced-motion`.
 */
export function NumeroAnimado({
  valor,
  decimales = 0,
  duracionMs = 420,
  sufijo = '',
  className = '',
}: Readonly<NumeroAnimadoProps>) {
  const esFinito = Number.isFinite(valor);
  const reducirMovimiento = prefiereMovimientoReducido();

  const [valorMostrado, setValorMostrado] = useState<number>(() => (esFinito ? valor : 0));
  const valorActualRef = useRef<number>(esFinito ? valor : 0);

  useEffect(() => {
    if (!esFinito || reducirMovimiento) {
      if (esFinito) {
        valorActualRef.current = valor;
      }
      return undefined;
    }

    const valorOrigen = valorActualRef.current;
    if (valorOrigen === valor || duracionMs <= 0) {
      valorActualRef.current = valor;
      return undefined;
    }

    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      valorActualRef.current = valor;
      return undefined;
    }

    let idFotograma = 0;
    let tiempoInicio: number | null = null;
    const diferencia = valor - valorOrigen;

    const paso = (marcaTiempo: number) => {
      if (tiempoInicio === null) {
        tiempoInicio = marcaTiempo;
      }
      const transcurrido = marcaTiempo - tiempoInicio;
      const progreso = Math.min(1, transcurrido / duracionMs);
      // Curva ease-out cúbica suave
      const factorSuave = 1 - Math.pow(1 - progreso, 3);
      const siguiente = progreso >= 1 ? valor : valorOrigen + diferencia * factorSuave;

      valorActualRef.current = siguiente;
      setValorMostrado(siguiente);

      if (progreso < 1) {
        idFotograma = window.requestAnimationFrame(paso);
      }
    };

    idFotograma = window.requestAnimationFrame(paso);

    return () => {
      window.cancelAnimationFrame(idFotograma);
    };
  }, [valor, duracionMs, esFinito, reducirMovimiento]);

  const textoFinal = !esFinito
    ? '—'
    : formatearNumero(reducirMovimiento ? valor : valorMostrado, decimales, sufijo);

  const clasesCombinadas = ['dato-tabular', className].filter(Boolean).join(' ');

  return <span className={clasesCombinadas}>{textoFinal}</span>;
}

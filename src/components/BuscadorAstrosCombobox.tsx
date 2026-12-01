import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';
import { useObservatorio } from '../context/ObservatoryContext';
import { useBuscadorAstros } from '../hooks/useBuscadorAstros';
import type { ItemResultadoBuscadorAstros, TemaVisual } from '../types/astronomy';

function obtenerClaseDesplegableBusqueda(tema: TemaVisual): string {
  if (tema === 'rojo') {
    return 'bg-black border-red-700 text-red-500 shadow-lg shadow-black/80';
  }
  if (tema === 'claro') {
    return 'bg-slate-50/95 border-slate-300 text-slate-900 shadow-lg shadow-slate-900/12 backdrop-blur-md';
  }
  return 'bg-slate-950/95 border-slate-700 text-slate-100 shadow-xl shadow-black/60 backdrop-blur-md';
}

function obtenerClaseItemBusqueda(tema: TemaVisual, activo: boolean): string {
  if (!activo) return 'hover:bg-current/10';
  if (tema === 'rojo') return 'bg-red-950/80 text-red-400';
  if (tema === 'claro') return 'bg-sky-100 text-slate-900';
  return 'bg-sky-500/20 text-sky-100';
}

function obtenerClaseInsigniaHorizonte(tema: TemaVisual, sobreHorizonte: boolean): string {
  if (!sobreHorizonte) return 'border-current/25 opacity-75';
  if (tema === 'rojo') return 'border-red-600/80 bg-red-950/50 text-red-400';
  if (tema === 'claro') return 'border-emerald-400 bg-emerald-50 text-emerald-800';
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
}

interface BuscadorAstrosComboboxProps {
  className?: string;
}

export function BuscadorAstrosCombobox({ className }: BuscadorAstrosComboboxProps = {}) {
  const {
    tema,
    cuerpos,
    estrellasCompletas,
    messierCompletos,
    constelacionesCompletas,
    messier,
    preferencias,
    toggleCapa,
    resetearFiltrosCatalogo,
    seleccionarAstro,
  } = useObservatorio();

  const idListaResultados = useId();
  const idBaseOpcion = useId();
  const [busquedaAstro, setBusquedaAstro] = useState('');
  const [buscadorAbierto, setBuscadorAbierto] = useState(false);
  const [indiceResultadoActivo, setIndiceResultadoActivo] = useState(0);
  const buscadorRef = useRef<HTMLDivElement | null>(null);

  const { resultados, tieneConsulta } = useBuscadorAstros(busquedaAstro, {
    cuerpos,
    estrellasCalculadas: estrellasCompletas,
    messierCalculados: messierCompletos,
    constelacionesCalculadas: constelacionesCompletas,
  });

  useEffect(() => {
    if (!buscadorAbierto) return;
    const manejarClickExterior = (evento: globalThis.PointerEvent) => {
      if (buscadorRef.current && !buscadorRef.current.contains(evento.target as Node)) {
        setBuscadorAbierto(false);
      }
    };
    document.addEventListener('pointerdown', manejarClickExterior);
    return () => {
      document.removeEventListener('pointerdown', manejarClickExterior);
    };
  }, [buscadorAbierto]);

  const seleccionarResultado = (resultado: ItemResultadoBuscadorAstros) => {
    if (resultado.categoria === 'messier') {
      if (!preferencias.capas.messier) {
        toggleCapa('messier', true);
      }
      const visibleConFiltroActual = messier.some((m) => m.id === resultado.id);
      if (!visibleConFiltroActual) {
        resetearFiltrosCatalogo();
      }
    } else if (resultado.categoria === 'estrella' && !preferencias.capas.estrellas) {
      toggleCapa('estrellas', true);
    } else if (
      resultado.categoria === 'constelacion' &&
      !preferencias.capas.constelaciones
    ) {
      toggleCapa('constelaciones', true);
    }

    seleccionarAstro(resultado.id);
    setBusquedaAstro(resultado.nombre);
    setBuscadorAbierto(false);
    setIndiceResultadoActivo(0);
  };

  const manejarTeclaBuscador = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (!buscadorAbierto || resultados.length === 0) {
      if (evento.key === 'Escape') {
        setBuscadorAbierto(false);
      }
      return;
    }

    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      setIndiceResultadoActivo((prev) => (prev + 1) % resultados.length);
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      setIndiceResultadoActivo(
        (prev) => (prev - 1 + resultados.length) % resultados.length
      );
    } else if (evento.key === 'Enter') {
      evento.preventDefault();
      const indiceSeguro = Math.min(indiceResultadoActivo, resultados.length - 1);
      const elegido = resultados[indiceSeguro];
      if (elegido) {
        seleccionarResultado(elegido);
      }
    } else if (evento.key === 'Escape') {
      evento.stopPropagation();
      setBuscadorAbierto(false);
    }
  };

  const claseEsquemaInput = tema !== 'claro' ? '[color-scheme:dark]' : '';
  const opcionActiva = buscadorAbierto ? resultados[indiceResultadoActivo] : undefined;

  return (
    <div ref={buscadorRef} className={`relative ${className ?? 'w-full sm:w-72'}`}>
      <div className="relative flex items-center">
        <Search
          className="w-3.5 h-3.5 opacity-60 absolute left-2.5 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="text"
          role="combobox"
          aria-label="Buscar astro en el catálogo"
          aria-expanded={buscadorAbierto && tieneConsulta}
          aria-controls={idListaResultados}
          aria-autocomplete="list"
          aria-activedescendant={
            opcionActiva
              ? `${idBaseOpcion}-${opcionActiva.categoria}-${opcionActiva.id}`
              : undefined
          }
          value={busquedaAstro}
          onFocus={() => {
            if (tieneConsulta) setBuscadorAbierto(true);
          }}
          onChange={(e) => {
            const nuevoTexto = e.target.value;
            setBusquedaAstro(nuevoTexto);
            setBuscadorAbierto(nuevoTexto.trim().length > 0);
            setIndiceResultadoActivo(0);
          }}
          onKeyDown={manejarTeclaBuscador}
          placeholder="Buscar planeta, estrella, M31, Orión..."
          className={`w-full min-h-11 sm:min-h-9 pl-8 pr-8 py-1.5 rounded-xl border border-current/25 bg-transparent text-xs focus:outline-none focus:border-current/60 ${claseEsquemaInput}`}
        />
        {busquedaAstro && (
          <button
            type="button"
            onClick={() => {
              setBusquedaAstro('');
              setBuscadorAbierto(false);
              setIndiceResultadoActivo(0);
            }}
            aria-label="Limpiar búsqueda de astros"
            className="absolute right-1 grid place-items-center min-w-9 min-h-9 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {buscadorAbierto && tieneConsulta && (
        <ul
          id={idListaResultados}
          role="listbox"
          aria-label="Resultados de búsqueda de astros"
          className={`absolute z-30 mt-1.5 w-full rounded-xl border overflow-hidden ${obtenerClaseDesplegableBusqueda(
            tema
          )}`}
        >
          {resultados.length === 0 ? (
            <li className="px-3 py-2.5 text-xs opacity-70">
              Sin coincidencias en el catálogo.
            </li>
          ) : (
            resultados.map((item, indice) => {
              const activo = indice === indiceResultadoActivo;
              return (
                <li
                  key={`${item.categoria}-${item.id}`}
                  id={`${idBaseOpcion}-${item.categoria}-${item.id}`}
                  role="option"
                  aria-selected={activo}
                >
                  <button
                    type="button"
                    onMouseEnter={() => setIndiceResultadoActivo(indice)}
                    onClick={() => seleccionarResultado(item)}
                    className={`w-full min-h-11 px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors motion-reduce:transition-none ${obtenerClaseItemBusqueda(
                      tema,
                      activo
                    )}`}
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold truncate">
                        {item.nombre}
                      </span>
                      <span className="block text-[11px] opacity-70 truncate">
                        {item.subtitulo}
                      </span>
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${obtenerClaseInsigniaHorizonte(
                        tema,
                        item.sobreHorizonte
                      )}`}
                    >
                      {item.sobreHorizonte ? 'Sobre' : 'Bajo'} · Alt {item.altitud}°
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

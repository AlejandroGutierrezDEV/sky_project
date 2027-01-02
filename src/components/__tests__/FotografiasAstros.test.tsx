// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

vi.mock('@capacitor/geolocation', () => ({
  Geolocation: {
    checkPermissions: vi.fn(),
    requestPermissions: vi.fn(),
    getCurrentPosition: vi.fn(),
  },
}));

vi.mock('@capacitor/haptics', () => ({
  ImpactStyle: { Heavy: 'HEAVY', Medium: 'MEDIUM', Light: 'LIGHT' },
  Haptics: { impact: vi.fn(async () => undefined) },
}));

vi.mock('@capacitor-community/keep-awake', () => ({
  KeepAwake: {
    isSupported: vi.fn(async () => ({ isSupported: false })),
    keepAwake: vi.fn(async () => undefined),
    allowSleep: vi.fn(async () => undefined),
  },
}));

import { ObservatoryProvider } from '../../context/ObservatoryContext';
import { MoonPhase3D } from '../MoonPhase3D';
import { PanelSistemaSolar } from '../PanelSistemaSolar';
import { SimuladorTelescopio } from '../SimuladorTelescopio';
import type { CuerpoCeleste } from '../../types/astronomy';

const CUERPOS_PRUEBA: readonly CuerpoCeleste[] = [
  {
    id: 'Moon',
    nombre: 'Luna',
    tipo: 'luna',
    altitud: 45,
    acimut: 180,
    direccion: 'S',
    magnitud: -12.4,
    visible: true,
    color: '#e2e8f0',
  },
  {
    id: 'Saturn',
    nombre: 'Saturno',
    tipo: 'planeta',
    altitud: 32,
    acimut: 210,
    direccion: 'SO',
    magnitud: 0.6,
    visible: true,
    color: '#fde047',
  },
];

describe('Integración offline de fotografías astronómicas (/astros/*.jpg)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('PanelSistemaSolar muestra miniaturas locales de planetas, mantiene MoonPhase3D y degrada en error', () => {
    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <PanelSistemaSolar claseTarjeta="" claseHoverTarjeta="" />
      </ObservatoryProvider>
    );

    const imgSaturno = screen.getByRole('img', { name: 'Fotografía real de Saturno' });
    expect(imgSaturno.getAttribute('src')).toBe('/astros/saturn.jpg');

    const imgJupiter = screen.getByRole('img', { name: 'Fotografía real de Júpiter' });
    expect(imgJupiter.getAttribute('src')).toBe('/astros/jupiter.jpg');

    // La Luna conserva su fase 3D dinámica en lugar de una miniatura estática
    expect(screen.queryByRole('img', { name: 'Fotografía real de Luna' })).toBeNull();
    expect(container.querySelector('svg[role="img"]')).toBeTruthy();

    // Cada planeta recibe un resplandor radial acorde a su tono natural en tema oscuro
    const auraSaturno = container.querySelector('[data-aura-planeta="Saturn"]') as HTMLElement | null;
    const auraNeptuno = container.querySelector('[data-aura-planeta="Neptune"]') as HTMLElement | null;
    expect(auraSaturno?.style.backgroundImage).toContain('radial-gradient');
    expect(auraNeptuno?.style.backgroundImage).toContain('radial-gradient');
    expect(auraSaturno?.style.backgroundImage).not.toBe(auraNeptuno?.style.backgroundImage);

    // Si una miniatura falla, degrada al marcador de color sin romper la tarjeta
    fireEvent.error(imgSaturno);
    expect(screen.queryByRole('img', { name: 'Fotografía real de Saturno' })).toBeNull();
  }, 15_000);

  it('PanelSistemaSolar aplica filtro SVG monocromático rojo cuando tema="rojo"', () => {
    window.localStorage.setItem('skyproject_tema', 'rojo');
    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <PanelSistemaSolar claseTarjeta="" claseHoverTarjeta="" />
      </ObservatoryProvider>
    );

    expect(container.querySelector('filter#filtro-rojo-astronomico')).toBeTruthy();
    const imgMarte = screen.getByRole('img', { name: 'Fotografía real de Marte' }) as HTMLImageElement;
    expect(imgMarte.getAttribute('src')).toBe('/astros/mars.jpg');
    expect(imgMarte.style.filter).toMatch(/^url\(["']?#filtro-rojo-astronomico["']?\)$/);

    // El aura óptica planetaria en tema rojo usa estrictamente rgba(220, 38, 38, 0.22)
    const auraMarte = container.querySelector('[data-aura-planeta="Mars"]') as HTMLElement | null;
    const auraNeptuno = container.querySelector('[data-aura-planeta="Neptune"]') as HTMLElement | null;
    expect(auraMarte).toBeTruthy();
    expect(auraMarte?.style.backgroundImage).toContain('rgba(220, 38, 38, 0.22)');
    expect(auraNeptuno?.style.backgroundImage).toContain('rgba(220, 38, 38, 0.22)');
  });

  it('SimuladorTelescopio renderiza la foto real escalada según radioPx, cambia con ocular/Barlow, soporta tema rojo y degrada en error', () => {
    const { container, rerender } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SimuladorTelescopio
          tema="oscuro"
          cuerpos={CUERPOS_PRUEBA}
          astroSeleccionado={null}
        />
      </ObservatoryProvider>
    );

    const fotoInicial = container.querySelector('image[data-foto-ocular="/astros/moon.jpg"]');
    expect(fotoInicial).toBeTruthy();
    const ancho25mm = Number(fotoInicial?.getAttribute('width') ?? '0');
    expect(ancho25mm).toBeGreaterThan(20);

    // Cambiar a ocular de 10 mm amplía la fotografía dentro del ocular
    fireEvent.click(screen.getByRole('button', { name: '10 mm' }));
    const foto10mm = container.querySelector('image[data-foto-ocular="/astros/moon.jpg"]');
    const ancho10mm = Number(foto10mm?.getAttribute('width') ?? '0');
    expect(ancho10mm).toBeGreaterThan(ancho25mm);

    // Activar Barlow 2× vuelve a ampliar la escala angular
    fireEvent.click(screen.getByRole('button', { name: '2×' }));
    const fotoBarlow = container.querySelector('image[data-foto-ocular="/astros/moon.jpg"]');
    const anchoBarlow = Number(fotoBarlow?.getAttribute('width') ?? '0');
    expect(anchoBarlow).toBeGreaterThan(ancho10mm);

    // En tema rojo aplica el filtro monocromático rojo estricto
    rerender(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SimuladorTelescopio
          tema="rojo"
          cuerpos={CUERPOS_PRUEBA}
          astroSeleccionado={null}
        />
      </ObservatoryProvider>
    );
    expect(container.querySelector('filter#filtro-rojo-astronomico')).toBeTruthy();
    const fotoRoja = container.querySelector('image[data-foto-ocular="/astros/moon.jpg"]');
    expect(fotoRoja?.getAttribute('filter')).toBe('url(#filtro-rojo-astronomico)');

    // En estrellas sin foto local utiliza el render vectorial SVG
    rerender(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SimuladorTelescopio
          tema="oscuro"
          cuerpos={CUERPOS_PRUEBA}
          astroSeleccionado={{ id: 'Alp UMi', nombre: 'Polaris', categoria: 'estrella' }}
        />
      </ObservatoryProvider>
    );
    expect(container.querySelector('image[data-foto-ocular]')).toBeNull();
  }, 15_000);

  it('SimuladorTelescopio permite filtrar por categoría, buscar M31 y muestra alerta solar al elegir Sol', () => {
    render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SimuladorTelescopio
          tema="oscuro"
          cuerpos={CUERPOS_PRUEBA}
          astroSeleccionado={null}
        />
      </ObservatoryProvider>
    );

    expect(screen.getByRole('button', { name: /Todos \(\d+\)/ })).toBeTruthy();

    // Buscar M31 / Andrómeda en el buscador rápido
    const buscador = screen.getByRole('searchbox', {
      name: 'Buscar objetivo en el simulador de telescopio',
    });
    fireEvent.change(buscador, { target: { value: 'Andromeda' } });
    const botonM31 = screen.getByRole('button', { name: /M31 · Galaxia de Andrómeda/i });
    fireEvent.click(botonM31);
    expect(botonM31.getAttribute('aria-pressed')).toBe('true');

    // Filtrar por Sistema Solar y seleccionar el Sol muestra advertencia de seguridad solar
    fireEvent.change(buscador, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sistema Solar' }));
    fireEvent.click(screen.getByRole('button', { name: /^Sol\b/i }));
    expect(screen.getByRole('alert').textContent).toMatch(/filtro solar homologado/i);
  }, 30_000);

  it('MoonPhase3D renderiza la fotografía real con terminador SVG suave, filtro rojo y degradación limpia ante onError', () => {
    const { container, rerender } = render(
      <MoonPhase3D
        iluminacion={50}
        faseLunar="Cuarto Creciente"
        latitud={40.42}
        tema="oscuro"
      />
    );

    const imgLuna = container.querySelector('image[data-foto-luna="/astros/moon.jpg"]');
    expect(imgLuna).toBeTruthy();
    expect(container.querySelector('feGaussianBlur')).toBeTruthy();
    expect(container.querySelector('[data-terminador-lunar="sombra"]')).toBeTruthy();
    expect(container.querySelector('[data-respaldo-vectorial="luna"]')).toBeNull();

    // En tema rojo sella la fotografía con url(#filtro-rojo-astronomico)
    rerender(
      <MoonPhase3D
        iluminacion={50}
        faseLunar="Cuarto Creciente"
        latitud={40.42}
        tema="rojo"
      />
    );
    expect(container.querySelector('filter#filtro-rojo-astronomico')).toBeTruthy();
    const imgLunaRoja = container.querySelector('image[data-foto-luna="/astros/moon.jpg"]');
    expect(imgLunaRoja?.getAttribute('filter')).toBe('url(#filtro-rojo-astronomico)');

    // Al fallar la carga de la imagen degrada limpiamente al respaldo vectorial
    expect(imgLunaRoja).toBeTruthy();
    fireEvent.error(imgLunaRoja!);
    expect(container.querySelector('image[data-foto-luna="/astros/moon.jpg"]')).toBeNull();
    expect(container.querySelector('[data-respaldo-vectorial="luna"]')).toBeTruthy();
  });

  it('SimuladorTelescopio renderiza viñeteado, escala arcmin y alterna Retícula de centrado y Simular seeing con accesibilidad', () => {
    const { container } = render(
      <ObservatoryProvider fechaInicial={new Date('2026-12-01T21:00:00Z')}>
        <SimuladorTelescopio
          tema="oscuro"
          cuerpos={CUERPOS_PRUEBA}
          astroSeleccionado={null}
        />
      </ObservatoryProvider>
    );

    // Viñeteado óptico periférico, anillo graduado y barra de escala en arcmin presentes en el ocular
    expect(container.querySelector('[data-vineteo-ocular="activo"]')).toBeTruthy();
    expect(container.querySelector('[data-anillo-graduado="ocular"]')).toBeTruthy();
    const escalaArcmin = container.querySelector('[data-escala-ocular="arcmin"]');
    expect(escalaArcmin?.textContent).toMatch(/arcmin/i);

    // Controles ópticos accesibles con aria-pressed
    const btnReticula = screen.getByRole('button', { name: 'Retícula de centrado' });
    const btnSeeing = screen.getByRole('button', { name: 'Simular seeing' });

    expect(btnReticula.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-reticula-ocular="activa"]')).toBeTruthy();

    fireEvent.click(btnReticula);
    expect(btnReticula.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('[data-reticula-ocular="activa"]')).toBeNull();

    expect(btnSeeing.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('[data-seeing-ocular="inactivo"]')).toBeTruthy();

    fireEvent.click(btnSeeing);
    expect(btnSeeing.getAttribute('aria-pressed')).toBe('true');
    const capaSeeingActiva = container.querySelector('[data-seeing-ocular="activo"]');
    expect(capaSeeingActiva).toBeTruthy();
    expect(capaSeeingActiva?.getAttribute('class')).toContain('ocular-seeing-activo');
  }, 15_000);
});

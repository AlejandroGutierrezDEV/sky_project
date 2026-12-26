import type {
  EstadoReglaAngularBoveda,
  PuntoMedicionAngular,
  ResultadoMedicionAngular,
} from '../types/astronomy';
import { clamp, normalizeDegrees } from './skyProjection';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const UMBRAL_VECTOR_DEGENERADO = 1e-12;

export const ESTADO_REGLA_ANGULAR_INICIAL: EstadoReglaAngularBoveda = {
  activa: false,
  origen: null,
  destino: null,
};

function sanitizarPunto(punto: Readonly<PuntoMedicionAngular>): PuntoMedicionAngular {
  const altitudDeg = Number.isFinite(punto.altitudDeg) ? clamp(punto.altitudDeg, -90, 90) : 0;
  const azimutDeg = Number.isFinite(punto.azimutDeg) ? normalizeDegrees(punto.azimutDeg) : 0;
  return punto.etiqueta !== undefined
    ? { altitudDeg, azimutDeg, etiqueta: punto.etiqueta }
    : { altitudDeg, azimutDeg };
}

function horizontalAVectorUnitario(altitudDeg: number, azimutDeg: number): readonly [number, number, number] {
  const altRad = altitudDeg * DEG_TO_RAD;
  const azRad = azimutDeg * DEG_TO_RAD;
  const cosAlt = Math.cos(altRad);
  return [cosAlt * Math.sin(azRad), cosAlt * Math.cos(azRad), Math.sin(altRad)];
}

function vectorUnitarioAHorizontal(x: number, y: number, z: number): PuntoMedicionAngular {
  const norma = Math.hypot(x, y, z);
  if (!(norma > UMBRAL_VECTOR_DEGENERADO)) {
    return { altitudDeg: 0, azimutDeg: 0 };
  }
  const ux = x / norma;
  const uy = y / norma;
  const uz = z / norma;
  const altitudDeg = clamp(Math.asin(clamp(uz, -1, 1)) * RAD_TO_DEG, -90, 90);
  const azimutDeg = normalizeDegrees(Math.atan2(ux, uy) * RAD_TO_DEG);
  return { altitudDeg, azimutDeg };
}

/**
 * Calcula la separación angular exacta en la esfera celeste entre dos puntos horizontales
 * mediante la fórmula de Haversine (inmune a cancelación en ángulos pequeños y protegida
 * frente a `NaN` en coincidencias exactas o antípodas) y el ángulo de posición inicial `[0°, 360°)`.
 */
export function calcularMedicionAngular(
  origenRaw: Readonly<PuntoMedicionAngular>,
  destinoRaw: Readonly<PuntoMedicionAngular>
): ResultadoMedicionAngular {
  const origen = sanitizarPunto(origenRaw);
  const destino = sanitizarPunto(destinoRaw);

  const phi1 = origen.altitudDeg * DEG_TO_RAD;
  const phi2 = destino.altitudDeg * DEG_TO_RAD;
  const dPhi = phi2 - phi1;
  const dLambda = (destino.azimutDeg - origen.azimutDeg) * DEG_TO_RAD;

  const sinHalfPhi = Math.sin(dPhi / 2);
  const sinHalfLambda = Math.sin(dLambda / 2);
  const haversineA = clamp(
    sinHalfPhi * sinHalfPhi + Math.cos(phi1) * Math.cos(phi2) * sinHalfLambda * sinHalfLambda,
    0,
    1
  );

  const separacionRad = 2 * Math.atan2(Math.sqrt(haversineA), Math.sqrt(Math.max(0, 1 - haversineA)));
  const separacionGrados = Number.isFinite(separacionRad)
    ? clamp(separacionRad * RAD_TO_DEG, 0, 180)
    : 0;
  const separacionArcmin = separacionGrados * 60;

  // Ángulo de posición inicial (0° = hacia el cenit / meridiano Norte local, 90° = Este horario)
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  const anguloPosicionDeg =
    Math.hypot(x, y) < UMBRAL_VECTOR_DEGENERADO
      ? 0
      : normalizeDegrees(Math.atan2(y, x) * RAD_TO_DEG);

  return {
    separacionGrados,
    separacionArcmin,
    anguloPosicionDeg,
  };
}

/**
 * Genera los puntos intermedios de un arco geodésico (círculo máximo) sobre la esfera celeste
 * entre `origen` y `destino` mediante interpolación esférica (SLERP), permitiendo trazar
 * fielmente la regla angular tanto en proyección 2D cenital como en bóveda 3D.
 */
export function interpolarArcoGeodesico(
  origenRaw: Readonly<PuntoMedicionAngular>,
  destinoRaw: Readonly<PuntoMedicionAngular>,
  segmentos = 28
): PuntoMedicionAngular[] {
  const origen = sanitizarPunto(origenRaw);
  const destino = sanitizarPunto(destinoRaw);
  const pasos = Math.max(2, Math.min(128, Math.round(Number.isFinite(segmentos) ? segmentos : 28)));

  const [x1, y1, z1] = horizontalAVectorUnitario(origen.altitudDeg, origen.azimutDeg);
  const [x2, y2, z2] = horizontalAVectorUnitario(destino.altitudDeg, destino.azimutDeg);

  const dot = clamp(x1 * x2 + y1 * y2 + z1 * z2, -1, 1);
  const omega = Math.acos(dot);

  if (omega < 1e-6) {
    return [origen, destino];
  }

  // Caso antípoda (~180°): elegir un eje ortogonal determinista para recorrer un semicírculo máximo limpio
  if (Math.abs(Math.PI - omega) < 1e-5) {
    const ref: readonly [number, number, number] = Math.abs(z1) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    // Producto cruzado v1 × ref normalizado
    const ox = y1 * ref[2] - z1 * ref[1];
    const oy = z1 * ref[0] - x1 * ref[2];
    const oz = x1 * ref[1] - y1 * ref[0];
    const normaOrt = Math.hypot(ox, oy, oz) || 1;
    const ux = ox / normaOrt;
    const uy = oy / normaOrt;
    const uz = oz / normaOrt;

    const puntos: PuntoMedicionAngular[] = [origen];
    for (let i = 1; i < pasos; i += 1) {
      const angulo = (i / pasos) * Math.PI;
      const cosA = Math.cos(angulo);
      const sinA = Math.sin(angulo);
      puntos.push(
        vectorUnitarioAHorizontal(
          x1 * cosA + ux * sinA,
          y1 * cosA + uy * sinA,
          z1 * cosA + uz * sinA
        )
      );
    }
    puntos.push(destino);
    return puntos;
  }

  const sinOmega = Math.sin(omega);
  const puntos: PuntoMedicionAngular[] = [origen];
  for (let i = 1; i < pasos; i += 1) {
    const t = i / pasos;
    const peso1 = Math.sin((1 - t) * omega) / sinOmega;
    const peso2 = Math.sin(t * omega) / sinOmega;
    puntos.push(
      vectorUnitarioAHorizontal(
        x1 * peso1 + x2 * peso2,
        y1 * peso1 + y2 * peso2,
        z1 * peso1 + z2 * peso2
      )
    );
  }
  puntos.push(destino);
  return puntos;
}

/**
 * Formatea una medición angular en lectura compacta tabular (`°` y `'`) para el lienzo y el HUD.
 */
export function formatearLecturaMedicionAngular(
  resultado: Readonly<ResultadoMedicionAngular>
): string {
  const grados = Number.isFinite(resultado.separacionGrados) ? resultado.separacionGrados : 0;
  const arcmin = Number.isFinite(resultado.separacionArcmin) ? resultado.separacionArcmin : 0;
  if (grados < 1) {
    return `${grados.toFixed(2)}° · ${arcmin.toFixed(1)}'`;
  }
  if (grados < 10) {
    return `${grados.toFixed(2)}° · ${Math.round(arcmin)}'`;
  }
  return `${grados.toFixed(1)}° · ${Math.round(arcmin)}'`;
}
